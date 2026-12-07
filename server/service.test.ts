// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { GENERATE_INTERVAL_MS, MAX_OPEN_ALERTS } from '../shared/simulator.js';
import { AlertService, NotFoundError, SANDBOX_TTL_MS } from './service.js';
import { MemoryStore } from './store/memory.js';
import { PostgresStore } from './store/postgres.js';
import type { Store } from './store/types.js';

const pg = new PGlite();
afterAll(() => pg.close());

async function postgresStore(): Promise<Store> {
  await pg.exec('DROP TABLE IF EXISTS alert_events, alerts, sessions CASCADE');
  const store = new PostgresStore(async (text, params) => (await pg.query(text, params)).rows as Record<string, unknown>[]);
  await store.ensureSchema();
  return store;
}

const T0 = new Date('2026-12-06T15:00:00.000Z');
const at = (ms: number) => new Date(T0.getTime() + ms);
const SID = 'visitor-aaaaaaaaaaaa';
const OTHER = 'visitor-bbbbbbbbbbbb';

describe.each([
  ['memory', async () => new MemoryStore() as Store],
  ['postgres', postgresStore],
])('AlertService with the %s store', (_name, makeStore) => {
  let service: AlertService;

  beforeEach(async () => {
    service = new AlertService(await makeStore());
  });

  it('seeds a new visitor with the starting queue and the original KPIs', async () => {
    const { alerts, kpis } = await service.list(SID, T0);

    expect(alerts.map((a) => a.id)).toEqual(['ALT-9482', 'ALT-9481', 'ALT-9479', 'ALT-9476', 'ALT-9472', 'ALT-9469']);
    expect(alerts[0].createdAt).toBe(at(-2 * 60_000).toISOString());
    expect(alerts.every((a) => a.assignedTo === null && a.containedAt === null)).toBe(true);
    expect(kpis).toEqual({
      criticalUnassigned: 14,
      criticalLastHour: 3,
      meanTimeToTriageSeconds: 258,
      meanTimeToTriageChangePct: -22,
      contained24h: 39,
      slaMetPct: 100,
    });
  });

  it('keeps each visitor in their own sandbox', async () => {
    await service.list(SID, T0);
    await service.act(SID, 'ALT-9482', 'contain', at(1000));

    const mine = await service.list(SID, at(2000));
    const theirs = await service.list(OTHER, at(2000));
    expect(mine.alerts.find((a) => a.id === 'ALT-9482')!.containedAt).not.toBeNull();
    expect(theirs.alerts.find((a) => a.id === 'ALT-9482')!.containedAt).toBeNull();
  });

  it('assigns, unassigns and contains, recording each step and updating the KPIs', async () => {
    await service.list(SID, T0);

    const assigned = await service.act(SID, 'ALT-9482', 'assign', at(60_000));
    expect(assigned.alert.assignedTo).toBe('T. Akanbi');
    expect(assigned.kpis.criticalUnassigned).toBe(13);
    // Triaged 3 minutes after it was raised: (40 × 258 + 180) / 41 ≈ 256s.
    expect(assigned.kpis.meanTimeToTriageSeconds).toBe(256);

    const unassigned = await service.act(SID, 'ALT-9482', 'unassign', at(120_000));
    expect(unassigned.alert.assignedTo).toBeNull();

    const contained = await service.act(SID, 'ALT-9482', 'contain', at(180_000));
    expect(contained.alert.containedAt).toBe(at(180_000).toISOString());
    expect(contained.kpis.contained24h).toBe(40);
    expect(contained.kpis.slaMetPct).toBe(100);
    expect(contained.alert.events.map((e) => e.type)).toEqual(['created', 'assigned', 'unassigned', 'contained']);
  });

  it('ignores repeated actions', async () => {
    await service.list(SID, T0);
    await service.act(SID, 'ALT-9481', 'contain', at(1000));
    const again = await service.act(SID, 'ALT-9481', 'contain', at(5000));
    expect(again.alert.containedAt).toBe(at(1000).toISOString());
    expect(again.alert.events.filter((e) => e.type === 'contained')).toHaveLength(1);
    expect(again.kpis.contained24h).toBe(40);
  });

  it('counts a missed SLA', async () => {
    await service.list(SID, T0);
    // ALT-9481 is critical (15-minute SLA) and was raised 8 minutes before T0.
    const { kpis } = await service.act(SID, 'ALT-9481', 'contain', at(20 * 60_000));
    expect(kpis.slaMetPct).toBe(97); // 39 of 40
  });

  it('adds new alerts over time, without duplicates from parallel requests', async () => {
    await service.list(SID, T0);
    expect((await service.list(SID, at(GENERATE_INTERVAL_MS - 1))).alerts).toHaveLength(6);

    const later = at(GENERATE_INTERVAL_MS * 5);
    const [a, b] = await Promise.all([service.list(SID, later), service.list(SID, later)]);
    const counts = [a.alerts.length, b.alerts.length].sort();
    expect(counts[1]).toBe(8); // at most two per request
    const ids = (await service.list(SID, later)).alerts.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['ALT-9483', 'ALT-9484']));
  });

  it('stops adding alerts when the queue is full', async () => {
    await service.list(SID, T0);
    let response = await service.list(SID, T0);
    for (let i = 1; i <= 20; i++) response = await service.list(SID, at(i * GENERATE_INTERVAL_MS * 2));
    expect(response.alerts.filter((a) => a.containedAt === null)).toHaveLength(MAX_OPEN_ALERTS);
  });

  it('generates the same alerts for the same session', async () => {
    const other = new AlertService(await makeStore());
    await service.list(SID, T0);
    await other.list(SID, T0);
    const first = await service.list(SID, at(GENERATE_INTERVAL_MS));
    const second = await other.list(SID, at(GENERATE_INTERVAL_MS));
    expect(first.alerts.map((a) => a.title)).toEqual(second.alerts.map((a) => a.title));
  });

  it('resets a sandbox to the starting queue', async () => {
    await service.list(SID, T0);
    await service.act(SID, 'ALT-9482', 'contain', at(1000));
    await service.list(SID, at(GENERATE_INTERVAL_MS * 2));

    const reset = await service.reset(SID, at(GENERATE_INTERVAL_MS * 3));
    expect(reset.alerts).toHaveLength(6);
    expect(reset.alerts.every((a) => a.containedAt === null)).toBe(true);
    expect(reset.kpis.contained24h).toBe(39);
  });

  it('starts a fresh sandbox after 24 hours and removes expired ones', async () => {
    await service.list(SID, T0);
    await service.list(OTHER, T0);
    await service.act(SID, 'ALT-9482', 'contain', at(1000));

    const nextDay = at(SANDBOX_TTL_MS + 1000);
    const fresh = await service.list(SID, nextDay);
    expect(fresh.alerts.find((a) => a.id === 'ALT-9482')!.containedAt).toBeNull();
    expect(fresh.alerts[0].createdAt).toBe(new Date(nextDay.getTime() - 2 * 60_000).toISOString());
  });

  it('returns the activity timeline for one alert', async () => {
    await service.list(SID, T0);
    const detail = await service.get(SID, 'ALT-9469', T0);
    expect(detail.events).toEqual([{ type: 'created', actor: 'Defender XDR', at: at(-60 * 60_000).toISOString() }]);
  });

  it('reports a missing alert', async () => {
    await expect(service.get(SID, 'ALT-1', T0)).rejects.toBeInstanceOf(NotFoundError);
  });
});
