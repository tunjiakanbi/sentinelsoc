import { handle } from '../../server/router';
import { AlertService } from '../../server/service';
import { MemoryStore } from '../../server/store/memory';

/** The real API, running in the browser with in-memory storage, for when /api can't be reached. */
export function createOfflineApi() {
  const service = new AlertService(new MemoryStore(), 'offline');
  return (request: Request) => handle(request, service, { sessionId: 'offline-browser-session' });
}
