import type { Booking, Trainer } from '../types';
export const ACTIVE = ['PENDING_PAYMENT', 'PAYMENT_SUBMITTED', 'CONFIRMED'];
const pad = (n: number) => String(n).padStart(2, '0');
export const fmt = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const todayStr = () => new Date().toLocaleDateString('sv-SE');
/** Valid start times (minutes from midnight) for a trainer on a date; excludes overlaps, past times, off-days. */
export function freeStarts(t: Trainer, bk: Booking[], date: string, hours: number, interval: number, now = new Date()): number[] {
  if (date < todayStr() || !t.weekly.includes(new Date(date + 'T00:00:00').getDay()) || t.blocked.includes(date)) return [];
  const len = hours * 60;
  const busy = bk.filter(b => b.trainerId === t.id && b.date === date && ACTIVE.includes(b.status));
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const out: number[] = [];
  for (let s = t.startHour * 60; s + len <= t.endHour * 60; s += interval) {
    if (date === todayStr() && s <= nowMin) continue;
    if (busy.some(b => s < b.end && b.start < s + len)) continue;
    out.push(s);
  }
  return out;
}
