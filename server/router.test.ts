// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { handle, SESSION_COOKIE } from './router.js';
import { AlertService } from './service.js';
import { MemoryStore } from './store/memory.js';

let service: AlertService;
beforeEach(() => {
  service = new AlertService(new MemoryStore());
});

const call = (path: string, init: RequestInit = {}, base = 'https://sentinel.test') =>
  handle(new Request(`${base}${path}`, init), service);

const patch = (id: string, body: unknown, cookie = '') =>
  call(`/api/alerts/${id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

function sessionCookie(response: Response) {
  const header = response.headers.get('set-cookie') ?? '';
  return header.split(';')[0];
}

describe('API router', () => {
  it('gives a new visitor a secure session cookie and their queue', async () => {
    const response = await call('/api/alerts');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const cookie = response.headers.get('set-cookie')!;
    expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE}=[0-9a-f-]{36}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax; Secure$`));
    const body = await response.json();
    expect(body.alerts).toHaveLength(6);
    expect(body.source).toBe('memory');
  });

  it('keeps the same session when the cookie is sent back', async () => {
    const cookie = sessionCookie(await call('/api/alerts'));
    await patch('ALT-9482', { action: 'contain' }, cookie);

    const again = await call('/api/alerts', { headers: { cookie } });
    expect(again.headers.get('set-cookie')).toBeNull();
    const { alerts } = await again.json();
    expect(alerts.find((a: { id: string }) => a.id === 'ALT-9482').containedAt).not.toBeNull();
  });

  it('replaces a malformed session cookie', async () => {
    const response = await call('/api/alerts', { headers: { cookie: `${SESSION_COOKIE}=../../etc` } });
    expect(response.headers.get('set-cookie')).toMatch(/^sentinel_sid=[0-9a-f-]{36};/);
  });

  it('accepts the path from the Vercel rewrite', async () => {
    const response = await call('/api?path=alerts/ALT-9469');
    expect(response.status).toBe(200);
    expect((await response.json()).id).toBe('ALT-9469');
  });

  it('updates an alert', async () => {
    const response = await patch('ALT-9481', { action: 'assign' });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.alert.assignedTo).toBe('T. Akanbi');
    expect(body.kpis.criticalUnassigned).toBe(13);
  });

  it.each([
    ['an unknown action', { action: 'delete' }],
    ['a missing action', {}],
    ['invalid JSON', '{nope'],
    ['an oversized body', { action: 'assign', padding: 'x'.repeat(2000) }],
  ])('rejects %s', async (_case, body) => {
    expect((await patch('ALT-9481', body)).status).toBe(400);
  });

  it('only accepts JSON for changes, which blocks cross-site form posts', async () => {
    const response = await call('/api/alerts/ALT-9481', {
      method: 'PATCH',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'action=contain',
    });
    expect(response.status).toBe(400);
  });

  it('returns 404 for unknown alerts and routes', async () => {
    expect((await call('/api/alerts/ALT-1')).status).toBe(404);
    expect((await call('/api/alerts/not-an-id')).status).toBe(404);
    expect((await call('/api/nothing')).status).toBe(404);
  });

  it('returns 405 with Allow for the wrong method', async () => {
    const response = await call('/api/alerts', { method: 'DELETE' });
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('GET');
    expect((await call('/api/reset')).headers.get('allow')).toBe('POST');
  });

  it('resets the sandbox', async () => {
    const cookie = sessionCookie(await call('/api/alerts'));
    await patch('ALT-9482', { action: 'contain' }, cookie);
    const response = await call('/api/reset', { method: 'POST', headers: { cookie } });
    const { alerts } = await response.json();
    expect(alerts.every((a: { containedAt: string | null }) => a.containedAt === null)).toBe(true);
  });

  it('reports which store is in use', async () => {
    expect(await (await call('/api/health')).json()).toEqual({ ok: true, store: 'memory' });
  });

  it('omits Secure on plain http (local development)', async () => {
    const response = await call('/api/alerts', {}, 'http://localhost:5173');
    expect(response.headers.get('set-cookie')).not.toMatch(/Secure/);
  });
});
