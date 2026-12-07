/** "just now", "2m ago", "1h ago", "3d ago". */
export function timeAgo(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** 258 → "4m 18s". */
export function duration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${sec}s`;
  return `${sec}s`;
}

/** "Synced 4s ago", for the KPI cards. */
export function syncedAgo(syncedAt: number | null, now: number): string {
  if (syncedAt === null) return 'Syncing…';
  const seconds = Math.max(0, Math.round((now - syncedAt) / 1000));
  return seconds < 60 ? `Synced ${seconds}s ago` : `Synced ${Math.floor(seconds / 60)}m ago`;
}

/** 14:32:05, in the viewer's time zone, for the activity timeline. */
export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
