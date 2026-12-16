/** Pure scheduling rules. All dates and times are Asia/Jakarta wall-clock (UTC+7, no DST); Workers run in UTC. */
export const AREAS = ['Jakarta Selatan', 'Jakarta Barat', 'Jakarta Timur', 'Jakarta Utara', 'Jakarta Pusat'] as const;
export const ACTIVE = ['PENDING_PAYMENT', 'PAYMENT_SUBMITTED', 'CONFIRMED'];
export const CFG = { surcharge: 0.25, deadlineMin: 30, interval: 30, packages: { short: { label: 'Short Session', hours: 1, price: 750000 }, long: { label: 'Long Session', hours: 3, price: 1000000 }, intense: { label: 'Intense', hours: 6, price: 1500000 } } } as const;
export const jktParts = (ms: number) => { const d = new Date(ms + 7 * 36e5); return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; };
export const startMs = (date: string, min: number) => Date.parse(`${date}T00:00:00+07:00`) + min * 6e4;
export const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
export function freeStarts(t: { weekly: number[]; blocked: string[]; startHour: number; endHour: number }, busy: { start: number; end: number }[], date: string, hours: number, interval: number, nowMs: number): number[] {
  const now = jktParts(nowMs);
  if (!validDate(date) || date < now.date || !t.weekly.includes(new Date(`${date}T00:00:00Z`).getUTCDay()) || t.blocked.includes(date)) return [];
  const len = hours * 60, out: number[] = [];
  for (let s = t.startHour * 60; s + len <= t.endHour * 60; s += interval) {
    if (date === now.date && s <= now.min) continue;
    if (busy.some(b => s < b.end && b.start < s + len)) continue;
    out.push(s);
  }
  return out;
}
export const canCancel = (b: { status: string; date: string; start: number }, nowMs: number) =>
  b.status === 'PENDING_PAYMENT' || b.status === 'PAYMENT_SUBMITTED' || (b.status === 'CONFIRMED' && startMs(b.date, b.start) - nowMs >= 864e5);
