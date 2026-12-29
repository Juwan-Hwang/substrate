/**
 * `/api/chat` — RAG endpoint.
 *
 * Receives `{ messages, context }`. The client performs retrieval via
 * `/api/search` and ships the grounded context here, so this Edge
 * function never touches a database — it only generates.
 *
 * - `OPENAI_API_KEY` set → stream a live, citation-grounded answer with
 *   the Vercel AI SDK.
 * - otherwise → stream a demo answer built from the provided context,
 *   so the UX is identical in degraded mode.
 */

import { createOpenAI } from '@ai-sdk/openai';
import { streamText } from 'ai';
import { NextResponse } from 'next/server';
import { hasAI, openaiApiKey } from '@/lib/env';
import { buildRagPrompt } from '@/lib/rag';
import type { ChatMessage, SearchResult } from '@/lib/types';

type ChatRequest = {
  messages: ChatMessage[];
  context: SearchResult[];
};

const MODEL = 'gpt-4o-mini';

/** Abuse limits: the endpoint is public, and every call spends model tokens. */
const MAX_MESSAGES = 50;
const MAX_QUESTION_CHARS = 4000;
const MAX_CONTEXT_ITEMS = 10;
const MAX_CONTEXT_FIELD_CHARS = 2000;

function truncate(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/** Keep only well-formed context items, trimmed to bounded sizes. */
function sanitizeContext(raw: unknown): SearchResult[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_CONTEXT_ITEMS).flatMap((item): SearchResult[] => {
    if (typeof item !== 'object' || item === null) return [];
    const r = item as Partial<SearchResult>;
    if (typeof r.title !== 'string' || typeof r.slug !== 'string') return [];
    return [
      {
        id: truncate(r.id, 200),
        slug: truncate(r.slug, 200),
        title: truncate(r.title, 300),
        excerpt: truncate(r.excerpt, MAX_CONTEXT_FIELD_CHARS),
        score: typeof r.score === 'number' && Number.isFinite(r.score) ? r.score : 0,
        source: r.source === 'postgres' ? 'postgres' : 'orama',
        citation: { type: 'article', ref: truncate(r.citation?.ref, 300) },
      },
    ];
  });
}

export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => null)) as Partial<ChatRequest> | null;
  const messages = Array.isArray(body?.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
  const context = sanitizeContext(body?.context);

  const lastUser = [...messages]
    .reverse()
    .find((m) => m && m.role === 'user' && typeof m.content === 'string');
  const question = truncate(lastUser?.content, MAX_QUESTION_CHARS).trim();

  if (!question) {
    return NextResponse.json({ error: 'A user message is required' }, { status: 400 });
  }

  const system = buildRagPrompt(question, context);

  // Live streaming generation.
  const key = openaiApiKey();
  if (hasAI() && key) {
    try {
      const openai = createOpenAI({ apiKey: key });
      const result = streamText({
        model: openai(MODEL),
        system,
        prompt: question,
        maxOutputTokens: 1024,
        abortSignal: req.signal,
      });
      return result.toTextStreamResponse();
    } catch {
      return NextResponse.json({ error: 'Failed to generate chat response' }, { status: 500 });
    }
  }

  // Demo mode: stream a synthesised, citation-stamped answer.
  return demoResponse(question, context);
}

/** Build and stream a demo answer word-by-word (no API key required). */
function demoResponse(question: string, context: SearchResult[]): Response {
  const answer = demoAnswer(question, context);
  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const words = answer.split(/(\s+)/);
      for (const w of words) {
        controller.enqueue(encoder.encode(w));
      }
      controller.close();
    },
  });

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Mode': 'demo',
    },
  });
}

/** Compose a canned answer that references the retrieved sources. */
function demoAnswer(question: string, context: SearchResult[]): string {
  if (context.length === 0) {
    return [
      'Demo mode (no OPENAI_API_KEY).',
      '',
      `I have no retrieved context for: “${question}”.`,
      'Ask about RAG, hybrid search, pgvector, embeddings, or RRF to see a cited demo answer.',
    ].join('\n');
  }

  const lines = context.map((r, i) => `[${i + 1}] ${r.title} — ${r.excerpt}`);
  return [
    `Demo mode (no OPENAI_API_KEY). Based on ${context.length} retrieved source(s), here is a synthesised answer to: “${question}”.`,
    '',
    ...lines,
    '',
    'Set OPENAI_API_KEY to get a real LLM-generated, citation-grounded answer.',
  ].join('\n');
}
