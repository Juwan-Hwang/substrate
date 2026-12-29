/**
 * `/api/ingest` — content ingestion endpoint.
 *
 * Accepts an article and either:
 *  - persists it to PostgreSQL via the Drizzle instance (`createDb`),
 *    generates a 1536-dim embedding when an AI key is present (written
 *    via a raw `::vector` update so it is immune to Drizzle pgvector
 *    typing differences across versions), and reports the reindex as
 *    queued; or
 *  - returns a demo success when no `DATABASE_URL` is configured, so the
 *    ingestion flow is always explorable.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { createOpenAI } from '@ai-sdk/openai';
import { embed } from 'ai';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { drizzleDb, rawQuery } from '@/lib/db';
import { hasAI, hasDatabase, ingestToken, openaiApiKey } from '@/lib/env';
import { createArchiveLogger } from '@/lib/logger';
import { articles } from '@/lib/schema';
import type { IngestResponse } from '@/lib/types';

const logger = createArchiveLogger('ingest');

/** Derive a URL-safe slug from a title. */
function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Hard ceiling on the request body, checked before parsing. */
const MAX_BODY_BYTES = 256 * 1024;

const IngestSchema = z.object({
  title: z.string().trim().min(1).max(300),
  slug: z
    .string()
    .trim()
    .max(200)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug must be lowercase kebab-case')
    .optional()
    .or(z.literal('')),
  body: z.string().trim().min(1).max(200_000),
  excerpt: z.string().trim().max(1000).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
});

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/** Constant-time bearer-token check. */
function isAuthorized(req: Request, expected: string): boolean {
  const header = req.headers.get('authorization') ?? '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  return token.length > 0 && timingSafeEqual(digest(token), digest(expected));
}

function error(message: string, status: number): Response {
  return NextResponse.json<IngestResponse>({ status: 'error', message }, { status });
}

export async function POST(req: Request): Promise<Response> {
  const declaredLength = Number(req.headers.get('content-length') ?? '0');
  if (declaredLength > MAX_BODY_BYTES) {
    return error('Payload too large', 413);
  }

  const raw = await req.text().catch(() => '');
  if (raw.length > MAX_BODY_BYTES) {
    return error('Payload too large', 413);
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return error('Request body must be valid JSON', 400);
  }

  const parsed = IngestSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return error(
      issue ? `${issue.path.join('.') || 'body'}: ${issue.message}` : 'Invalid payload',
      400,
    );
  }

  const { title, body: bodyText, tags } = parsed.data;
  const slug = parsed.data.slug || slugify(title);
  if (!slug) {
    return error('Could not derive a slug from the title; provide one explicitly', 400);
  }

  // Demo mode — no database configured.
  if (!hasDatabase()) {
    return NextResponse.json<IngestResponse>({
      status: 'demo',
      id: crypto.randomUUID(),
      message: 'Demo mode (no DATABASE_URL): ingestion simulated. Set DATABASE_URL to persist.',
    });
  }

  // Persisting content is privileged: require a configured bearer token.
  const expectedToken = ingestToken();
  if (!expectedToken) {
    logger.error('INGEST_TOKEN is not set; refusing to persist content');
    return error('Ingestion is disabled: INGEST_TOKEN is not configured on the server.', 503);
  }
  if (!isAuthorized(req, expectedToken)) {
    return NextResponse.json<IngestResponse>(
      { status: 'error', message: 'Unauthorized' },
      { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } },
    );
  }

  try {
    const db = drizzleDb();

    // Insert the row via Drizzle (typed). Embedding is written separately
    // below so we never depend on Drizzle's pgvector insert typing.
    const values: typeof articles.$inferInsert = {
      slug,
      title,
      body: bodyText,
      tags,
      status: 'draft',
    };
    if (parsed.data.excerpt) values.excerpt = parsed.data.excerpt;

    const [inserted] = await db.insert(articles).values(values).returning({ id: articles.id });
    const id = inserted?.id;

    // Optional embedding — requires an AI provider key.
    const key = openaiApiKey();
    if (id && hasAI() && key) {
      const openai = createOpenAI({ apiKey: key });
      const { embedding } = await embed({
        model: openai.embedding('text-embedding-3-small'),
        value: `${title}\n\n${bodyText}`,
      });
      const vecLiteral = `[${embedding.join(',')}]`;
      await rawQuery(
        'UPDATE articles SET embedding = $1::vector, updated_at = now() WHERE id = $2',
        [vecLiteral, id],
      );
    }

    return NextResponse.json<IngestResponse>({
      status: 'success',
      ...(id ? { id } : {}),
      message: 'Article ingested. Reindex queued.',
    });
  } catch (err) {
    logger.error('ingest failed', { error: err });
    return NextResponse.json<IngestResponse>(
      { status: 'error', message: 'Ingestion failed. Check server logs.' },
      { status: 500 },
    );
  }
}
