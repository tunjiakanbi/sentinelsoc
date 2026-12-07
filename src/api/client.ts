import type { AlertAction, AlertDetail, AlertsResponse, AlertUpdateResponse } from '../../shared/alert';

/**
 * Talks to /api. If the API can't be reached at all (no server, or a static host that
 * serves the page but not the API), it switches to an in-browser copy of the same API
 * for the rest of the visit, so the console always works. That copy is loaded only when needed.
 */

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let offline: Promise<(request: Request) => Promise<Response>> | null = null;

function offlineApi() {
  offline ??= import('./offline').then((m) => m.createOfflineApi());
  return offline;
}

/** True when the response came from our API rather than, say, an HTML 404 page. */
const isApiResponse = (response: Response) =>
  response.headers.get('content-type')?.includes('application/json') ?? false;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `/api/${path}`;
  let response: Response | null = null;

  if (!offline) {
    try {
      response = await fetch(url, { ...init, credentials: 'same-origin' });
      if (!isApiResponse(response)) response = null;
    } catch {
      response = null;
    }
  }

  // Only switch to the offline copy if the API is missing, not when it returns a real error.
  if (!response) {
    const api = await offlineApi();
    response = await api(new Request(new URL(url, window.location.origin), init));
  }

  const body = (await response.json().catch(() => ({}))) as T & { message?: string };
  if (!response.ok) throw new ApiError(body.message ?? `Request failed (${response.status}).`, response.status);
  return body;
}

const jsonBody = (body: unknown): RequestInit => ({
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  listAlerts: () => request<AlertsResponse>('alerts'),
  getAlert: (id: string) => request<AlertDetail>(`alerts/${encodeURIComponent(id)}`),
  act: (id: string, action: AlertAction) =>
    request<AlertUpdateResponse>(`alerts/${encodeURIComponent(id)}`, { method: 'PATCH', ...jsonBody({ action }) }),
  reset: () => request<AlertsResponse>('reset', { method: 'POST' }),
};

/** For tests: forget that the offline copy was used. */
export function resetClientForTests() {
  offline = null;
}
