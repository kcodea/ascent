// GET /api/ancients: see src/server/handler.ts (Access JWT check, then the analytics_ancients RPC with a 60 s cache).
// The Balance tab's Ancient selections per hero (owner 2026-12-01).
import { handleApi, type DashEnv } from '../../src/server/handler';

export const onRequest = (ctx: { request: Request; env: DashEnv }): Promise<Response> => handleApi(ctx.request, ctx.env, 'ancients');
