import { createHealthHandler } from '@substrate-platform/observability/health';

// Reads the incoming Request, so it is always rendered per request
// (no `dynamic` segment config — incompatible with cacheComponents).
const handler = createHealthHandler({ serviceId: 'northstar' });

export const GET = handler;
export const HEAD = handler;
