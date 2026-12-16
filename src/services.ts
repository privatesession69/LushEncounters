import { commit, getDb, replace } from './store';
import { seed } from './data';
import { quote } from './lib/pricing';
import { freeStarts } from './lib/availability';
import { canCancel as cancelRule } from '../worker/logic';
import type { Booking, DB, NotifEvent, PkgId, Role, Settings, Trainer } from './types';
const uid = () => Math.random().toString(36).slice(2, 10);
const IDS: Record<Role, string> = { customer: 'c1', trainer: 't1', admin: 'a1' };
/** Notification engine. Trainer notifications are shown as TELEGRAM DEMO; swap this for a Telegram Bot API call later. */
function notify(d: DB, role: Role, userId: string | undefined, event: NotifEvent, text: string) { d.notifs.unshift({ id: uid(), role, userId, event, text, at: Date.now() }); }
export const login = (role: Role | null) => commit(d => { d.session = role ? { role, userId: IDS[role] } : null; });
export const resetDemo = () => { const s = getDb().session; const n = seed(); n.session = s; replace(n); };

export function expireStale() {
  const now = Date.now();
  if (!getDb().bookings.some(b => b.status === 'PENDING_PAYMENT' && b.deadline < now)) return;
  commit(d => d.bookings.forEach(b => {
    if (b.status !== 'PENDING_PAYMENT' || b.deadline >= now) return;
    b.status = 'EXPIRED';
    notify(d, 'trainer', b.trainerId, 'BOOKING_EXPIRED', `${b.code} expired: unpaid after deadline.`);
    notify(d, 'customer', b.customerId, 'BOOKING_EXPIRED', `${b.code} expired: payment not received in time.`);
  }));
}

export async function createBooking(i: { trainerId: string; pkg: PkgId; priority: boolean; date: string; start: number; location: string }): Promise<{ error?: string; code?: string }> {
  expireStale();
  const d = getDb(), s = d.session, t = d.trainers.find(x => x.id === i.trainerId);
  if (!s || s.role !== 'customer') return { error: 'Please log in as a customer first.' };
  if (!t || !t.active || !t.available) return { error: 'This trainer cannot receive new bookings.' };
  const pk = d.settings.packages[i.pkg], iv = d.settings.intervalMin;
  if (!freeStarts(t, d.bookings, i.date, pk.hours, iv).includes(i.start)) return { error: 'That slot is no longer available. Please pick another.' };
  const code = 'PTB-' + Math.random().toString(36).slice(2, 8).toUpperCase(), now = Date.now();
  const b: Booking = { id: uid(), code, customerId: s.userId, trainerId: t.id, pkg: i.pkg, priority: i.priority, date: i.date, start: i.start, end: i.start + pk.hours * 60, slots: (pk.hours * 60) / iv, location: i.location, ...quote(t, i.pkg, i.priority, d.settings.surcharge), status: 'PENDING_PAYMENT', payStatus: 'UNPAID', createdAt: now, deadline: now + d.settings.deadlineMin * 6e4 };
  commit(n => {
    n.bookings.unshift(b);
    notify(n, 'trainer', t.id, 'BOOKING_CREATED', `New booking ${code} (${pk.label}, ${i.date}). Awaiting payment.`);
    notify(n, 'customer', s.userId, 'BOOKING_CREATED', `Booking ${code} created. Pay within ${n.settings.deadlineMin} minutes.`);
  });
  return { code };
}

export async function submitProof(code: string, file: string, img = ''): Promise<string | null> {
  expireStale();
  const b = getDb().bookings.find(x => x.code === code);
  if (!b || b.status !== 'PENDING_PAYMENT') return 'This booking can no longer accept payment.';
  if (!file) return 'Please attach a payment proof file.';
  commit(d => { const x = d.bookings.find(y => y.code === code)!; x.status = 'PAYMENT_SUBMITTED'; x.payStatus = 'SUBMITTED'; x.proof = file; x.proofImg = img; notify(d, 'admin', undefined, 'PAYMENT_SUBMITTED', `${code} submitted payment proof (${file}). Review required.`); });
  return null;
}

export function reviewPayment(code: string, approve: boolean, note: string) {
  commit(d => {
    const b = d.bookings.find(x => x.code === code);
    if (!b || b.status !== 'PAYMENT_SUBMITTED') return;
    b.note = note;
    if (approve) {
      b.status = 'CONFIRMED'; b.payStatus = 'VERIFIED';
      notify(d, 'customer', b.customerId, 'PAYMENT_VERIFIED', `Payment for ${code} verified.`);
      notify(d, 'customer', b.customerId, 'BOOKING_CONFIRMED', `${code} is confirmed for ${b.date}.`);
      notify(d, 'trainer', b.trainerId, 'PAYMENT_VERIFIED', `${code} payment verified. Session on ${b.date} is officially confirmed.`);
    } else {
      b.status = 'PENDING_PAYMENT'; b.payStatus = 'REJECTED';
      notify(d, 'customer', b.customerId, 'PAYMENT_REJECTED', `Payment proof for ${code} rejected${note ? ': ' + note : ''}. Upload a new proof before the deadline.`);
    }
  });
}

/** Cancellation policy: free until payment is verified; confirmed bookings only 24h or more before start. */
/** Cancellation policy: free until payment verified; confirmed bookings only 24h or more before start (Jakarta time). */
export const canCancel = (b: Booking, now = Date.now()) => cancelRule({ status: b.status, date: b.date, start: b.start }, now);
export async function cancelBooking(code: string): Promise<string | null> {
  const b = getDb().bookings.find(x => x.code === code);
  if (!b || !canCancel(b)) return 'This booking can no longer be cancelled.';
  commit(d => {
    const x = d.bookings.find(y => y.code === code)!;
    x.status = 'CANCELLED'; if (x.payStatus === 'VERIFIED') x.payStatus = 'REFUNDED';
    notify(d, 'trainer', x.trainerId, 'BOOKING_CANCELLED', `${code} was cancelled.`);
    notify(d, 'customer', x.customerId, 'BOOKING_CANCELLED', `${code} was cancelled.`);
    notify(d, 'admin', undefined, 'BOOKING_CANCELLED', `${code} was cancelled.`);
  });
  return null;
}
export const updateTrainer = (id: string, fn: (t: Trainer) => void) => commit(d => { const t = d.trainers.find(x => x.id === id); if (t) fn(t); });
export const updateSettings = (p: Partial<Settings>) => commit(d => { Object.assign(d.settings, p); });

export async function addTrainer(i: { name: string; email?: string; password?: string }): Promise<{ id?: string; error?: string }> {
  const name = i.name, id = 't' + uid();
  commit(d => { const p = d.settings.packages; d.trainers.push({ id, name, bio: 'New trainer. Edit the profile to add a biography.', expertise: ['Weight Loss'], areas: ['Jakarta Selatan'], mode: 'Both', available: true, active: true, photo: '', gallery: [], blocked: [], gyms: ['Studio TBD'], weekly: [1, 2, 3, 4, 5], startHour: 7, endHour: 20, prices: { short: p.short.price, long: p.long.price, intense: p.intense.price } }); });
  return { id };
}
export const applyDefaultPrices = () => commit(d => d.trainers.forEach(t => (Object.keys(d.settings.packages) as PkgId[]).forEach(k => { t.prices[k] = d.settings.packages[k].price; })));
export const setDefaultPrice = (k: PkgId, v: number) => commit(d => { d.settings.packages[k].price = Math.max(0, v); });
export const qrisAdd = (name: string, image: string) => commit(d => { const id = uid(); d.settings.qris.items.push({ id, name, image }); if (!d.settings.qris.activeId) d.settings.qris.activeId = id; });
export const qrisSetActive = (id: string) => commit(d => { d.settings.qris.activeId = id; });
export const qrisRemove = (id: string) => commit(d => { const q = d.settings.qris; q.items = q.items.filter(x => x.id !== id); if (q.activeId === id) q.activeId = q.items[0]?.id ?? ''; });
