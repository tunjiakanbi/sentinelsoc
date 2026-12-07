/**
 * Vercel function for every /api/* request (vercel.json rewrites them here).
 * The routes are in server/router.ts; `npm run dev` serves the same handler through vite.config.ts.
 */
import { handle } from '../server/router.js';
import { getService } from '../server/store/index.js';

async function api(request: Request): Promise<Response> {
  try {
    return await handle(request, await getService());
  } catch (error) {
    console.error('[api] could not start', error);
    return new Response(JSON.stringify({ message: 'The alert service is unavailable.' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
}

export const GET = api;
export const POST = api;
export const PATCH = api;
