// GET /api/tiers: see src/server/handler.ts (Access JWT check, then the analytics_tiers RPC with a 60 s cache).
// The Balance tab's shop tier by round, for all runs, winners, the top 4 and the bottom 4 (owner 2026-12-10).
import { handleApi, type DashEnv } from '../../src/server/handler';

export const onRequest = (ctx: { request: Request; env: DashEnv }): Promise<Response> => handleApi(ctx.request, ctx.env, 'tiers');
