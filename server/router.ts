import type { AlertAction } from '../shared/alert.js';
import { AlertService, NotFoundError, SANDBOX_TTL_MS } from './service.js';

/**
 * The API, as a function from a web Request to a Response, so the same code runs on
 * Vercel, in the Vite dev server and in the browser's offline fallback.
 *
 *   GET   /api/health              which store is in use
 *   GET   /api/alerts              the visitor's queue and KPIs (adds any new alerts that are due)
 *   GET   /api/alerts/:id          one alert with its activity timeline
 *   PATCH /api/alerts/:id          { "action": "assign" | "unassign" | "contain" }
 *   POST  /api/reset               start the visitor's sandbox again
 *
 * Each visitor is identified by a random ID in an HttpOnly cookie and only ever sees their own sandbox.
 */

export const SESSION_COOKIE = 'sentinel_sid';
const SESSION_ID = /^[A-Za-z0-9-]{16,64}$/;
const ALERT_ID = /^ALT-\d{1,8}$/;
const ACTIONS: readonly AlertAction[] = ['assign', 'unassign', 'contain'];
const MAX_BODY_BYTES = 1024;

interface Options {
  /** Use this session instead of the cookie (the browser fallback has a single visitor). */
  sessionId?: string;
  now?: Date;
}

function json(status: number, body: unknown, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

const error = (status: number, message: string, headers?: HeadersInit) => json(status, { message }, headers);

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return null;
}

/** The API path without the /api prefix. Vercel's rewrite passes it as ?path=. */
function apiPath(url: URL): string {
  const path = url.searchParams.get('path') ?? url.pathname.replace(/^\/api\/?/, '');
  return path.replace(/^\/+|\/+$/g, '');
}

async function readAction(request: Request): Promise<AlertAction | null> {
  if (!request.headers.get('content-type')?.includes('application/json')) return null;
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    const { action } = JSON.parse(text) as { action?: unknown };
    return ACTIONS.includes(action as AlertAction) ? (action as AlertAction) : null;
  } catch {
    return null;
  }
}

export async function handle(request: Request, service: AlertService, options: Options = {}): Promise<Response> {
  const url = new URL(request.url);
  const path = apiPath(url);
  const method = request.method.toUpperCase();
  const now = options.now ?? new Date();

  // Reuse the visitor's session ID, or start a new one.
  const cookieId = readCookie(request, SESSION_COOKIE);
  const sessionId = options.sessionId ?? (cookieId && SESSION_ID.test(cookieId) ? cookieId : crypto.randomUUID());
  const setCookie: HeadersInit =
    options.sessionId || sessionId === cookieId
      ? {}
      : {
          'set-cookie': `${SESSION_COOKIE}=${sessionId}; Path=/; Max-Age=${SANDBOX_TTL_MS / 1000}; HttpOnly; SameSite=Lax${
            url.protocol === 'https:' ? '; Secure' : ''
          }`,
        };

  const allow = (methods: string) => error(405, `Use ${methods}.`, { allow: methods });

  try {
    if (path === 'health') {
      return method === 'GET' ? json(200, { ok: true, store: service.source }) : allow('GET');
    }

    if (path === 'alerts') {
      return method === 'GET' ? json(200, await service.list(sessionId, now), setCookie) : allow('GET');
    }

    if (path === 'reset') {
      if (method !== 'POST') return allow('POST');
      return json(200, await service.reset(sessionId, now), setCookie);
    }

    const match = /^alerts\/([^/]+)$/.exec(path);
    if (match) {
      const alertId = decodeURIComponent(match[1]);
      if (!ALERT_ID.test(alertId)) return error(404, 'Alert not found.');
      if (method === 'GET') return json(200, await service.get(sessionId, alertId, now), setCookie);
      if (method === 'PATCH') {
        // Requiring JSON also blocks cross-site form posts, which can't send this content type without CORS.
        const action = await readAction(request);
        if (!action) return error(400, 'Send JSON: { "action": "assign" | "unassign" | "contain" }.');
        return json(200, await service.act(sessionId, alertId, action, now), setCookie);
      }
      return allow('GET, PATCH');
    }

    return error(404, 'Not found.');
  } catch (caught) {
    if (caught instanceof NotFoundError) return error(404, 'Alert not found.', setCookie);
    console.error('[api]', caught);
    return error(500, 'The alert service failed. Try again in a moment.');
  }
}
