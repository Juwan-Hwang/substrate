/**
 * drizzle-zod — auto-generated Zod schemas from Drizzle table definitions.
 *
 * These schemas are used for:
 *  - Input validation in Server Actions and tRPC procedures
 *  - Type-safe form validation with @hookform/resolvers/zod
 *  - API request/response validation
 *
 * Application-specific table schemas are defined by the application,
 * not by the platform.
 *
 * ```ts
 * import { insertEntitySchema, selectEntitySchema } from '@substrate-platform/db';
 * const parsed = insertEntitySchema.parse(formData);
 * ```
 */
import { createInsertSchema, createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { casObjects, entities, entityIndexes, snapshots } from './tables';

// ── Insert schemas (for creating new records) ───────────────────────

export const insertEntitySchema = createInsertSchema(entities).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertSnapshotSchema = createInsertSchema(snapshots).omit({
  id: true,
  createdAt: true,
});

export const insertCasObjectSchema = createInsertSchema(casObjects);

export const insertEntityIndexSchema = createInsertSchema(entityIndexes);

// ── Select schemas (for API responses) ──────────────────────────────

export const selectEntitySchema = createSelectSchema(entities);

export const selectSnapshotSchema = createSelectSchema(snapshots);

export const selectCasObjectSchema = createSelectSchema(casObjects);

export const selectEntityIndexSchema = createSelectSchema(entityIndexes);

// ── Update schemas (for partial updates) ────────────────────────────

export const updateEntitySchema = z.object({
  type: z.string().optional(),
  lifecycleState: z.string().optional(),
  visibility: z.string().optional(),
  ownerId: z.string().nullable().optional(),
  deletedAt: z.date().nullable().optional(),
});

// ── Query schemas (for list endpoints) ──────────────────────────────

export const listEntitiesQuerySchema = z.object({
  type: z.string().optional(),
  lifecycleState: z.string().optional(),
  visibility: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
});
