// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateAlert, templateIndex } from './simulator.js';

const SESSIONS = ['visitor-aaaaaaaaaaaa', 'visitor-bbbbbbbbbbbb', '4f0c1d2e-0000-4000-8000-000000000000'];
const at = new Date('2026-12-06T15:00:00.000Z');

describe('alert simulator', () => {
  it.each(SESSIONS)('uses all ten templates before repeating any (%s)', (sid) => {
    for (let round = 0; round < 5; round++) {
      const titles = Array.from({ length: 10 }, (_, i) => generateAlert(sid, round * 10 + i, at).title);
      expect(new Set(titles).size).toBe(10);
    }
  });

  it.each(SESSIONS)('never shows the same template twice in a row (%s)', (sid) => {
    const order = Array.from({ length: 100 }, (_, i) => templateIndex(sid, i));
    order.slice(1).forEach((t, i) => expect(t).not.toBe(order[i]));
  });

  it('gives different sessions different orders, and each session the same one every time', () => {
    const orderFor = (sid: string) => Array.from({ length: 10 }, (_, i) => templateIndex(sid, i));
    expect(orderFor(SESSIONS[0])).toEqual(orderFor(SESSIONS[0]));
    expect(orderFor(SESSIONS[0])).not.toEqual(orderFor(SESSIONS[1]));
  });

  it('numbers alerts from ALT-9483', () => {
    expect(generateAlert(SESSIONS[0], 0, at).id).toBe('ALT-9483');
    expect(generateAlert(SESSIONS[0], 12, at).id).toBe('ALT-9495');
  });
});
