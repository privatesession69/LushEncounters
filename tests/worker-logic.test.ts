import { describe, expect, it } from 'vitest';
import { canCancel, freeStarts, jktParts, startMs, validDate } from '../worker/logic';
const t = { weekly: [1, 2, 3, 4, 5, 6], blocked: ['2026-12-10'], startHour: 7, endHour: 20 };
describe('Jakarta time rules (Workers run in UTC)', () => {
  it('converts UTC to Jakarta date and minute', () => { expect(jktParts(Date.parse('2026-12-02T16:30:00Z'))).toEqual({ date: '2026-12-02', min: 23 * 60 + 30 }); expect(jktParts(Date.parse('2026-12-02T17:00:00Z')).date).toBe('2026-12-03'); });
  it('late evening Jakarta leaves no slots today but full day tomorrow', () => {
    const now = Date.parse('2026-12-02T16:30:00Z');
    expect(freeStarts(t, [], '2026-12-02', 1, 30, now)).toEqual([]);
    expect(freeStarts(t, [], '2026-12-03', 1, 30, now)[0]).toBe(420);
  });
  it('hides slots at or before now, in Jakarta time', () => { expect(freeStarts(t, [], '2026-12-02', 1, 30, Date.parse('2026-12-02T03:00:00Z'))[0]).toBe(10 * 60 + 30); });
  it('skips Sundays, blocked dates, bad dates and past dates', () => {
    const now = Date.parse('2026-12-01T00:00:00Z');
    expect(freeStarts(t, [], '2026-12-06', 1, 30, now)).toEqual([]); // Sunday
    expect(freeStarts(t, [], '2026-12-10', 1, 30, now)).toEqual([]);
    expect(freeStarts(t, [], '2026-02-31', 1, 30, now)).toEqual([]); expect(validDate('2026-02-31')).toBe(false);
    expect(freeStarts(t, [], '2026-11-30', 1, 30, now)).toEqual([]);
  });
  it('overlap and adjacency', () => {
    const now = Date.parse('2026-12-01T00:00:00Z'), s = freeStarts(t, [{ start: 600, end: 780 }], '2026-12-03', 3, 30, now);
    expect(s).not.toContain(480); expect(s).not.toContain(600); expect(s).not.toContain(720); expect(s).toContain(420); expect(s).toContain(780);
  });
  it('cancellation window is 24h for confirmed bookings', () => {
    const b = { status: 'CONFIRMED', date: '2026-12-05', start: 600 }, s = startMs('2026-12-05', 600);
    expect(canCancel(b, s - 25 * 36e5)).toBe(true); expect(canCancel(b, s - 23 * 36e5)).toBe(false);
    expect(canCancel({ ...b, status: 'PENDING_PAYMENT' }, s)).toBe(true); expect(canCancel({ ...b, status: 'COMPLETED' }, 0)).toBe(false);
  });
});
