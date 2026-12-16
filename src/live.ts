/** Live data layer: same shape as the demo store (DB) but backed by the Worker API. The server is the only source of truth. */
import { useSyncExternalStore } from 'react';
import type { Booking, Customer, DB, Notif, PkgId, Role, Settings, Trainer } from './types';

const EMPTY: Settings = { qris: { activeId: '', items: [] }, surcharge: 0.25, deadlineMin: 30, intervalMin: 30, packages: { short: { label: 'Short Session', hours: 1, price: 750000 }, long: { label: 'Long Session', hours: 3, price: 1000000 }, intense: { label: 'Intense', hours: 6, price: 1500000 } } };
let db: DB = { trainers: [], customers: [], bookings: [], notifs: [], settings: EMPTY, session: null };
let ready = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getDb = () => db;
export const useDb = () => useSyncExternalStore(subscribe, getDb);
export const useReady = () => useSyncExternalStore(subscribe, () => ready);

interface Res<T> { ok: boolean; status: number; data: T }
export async function call<T = unknown>(method: string, path: string, body?: unknown): Promise<Res<T>> {
  try {
    const r = await fetch(path, { method, credentials: 'same-origin', headers: method === 'GET' ? {} : { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
    return { ok: r.ok, status: r.status, data: (await r.json().catch(() => ({}))) as T };
  } catch { return { ok: false, status: 0, data: { error: 'Network error. Check your connection and try again.' } as T }; }
}
const errOf = (r: Res<unknown>) => (r.data as { error?: string })?.error ?? `Request failed (${r.status})`;
const warn = (r: Res<unknown>) => { if (!r.ok && typeof alert === 'function') alert(errOf(r)); };

type ApiBooking = Omit<Booking, 'slots'>;
type Me = { id: string; role: Role; name: string; email: string; trainerId: string | null };
export async function refresh() {
  const me = await call<Me>('GET', '/api/me');
  const u = me.ok ? me.data : null;
  const role = u?.role;
  const [tr, st, bk, nt, cu] = await Promise.all([
    call<Trainer[]>('GET', role === 'admin' ? '/api/trainers?all=1' : '/api/trainers'), call<Settings>('GET', '/api/settings'),
    u ? call<ApiBooking[]>('GET', '/api/bookings') : null, u ? call<{ id: string; event: Notif['event']; text: string; at: number }[]>('GET', '/api/notifications') : null,
    role === 'admin' ? call<Customer[]>('GET', '/api/admin/customers') : null]);
  const settings = st.ok ? st.data : db.settings;
  // For trainers, session.userId is the trainer record id (the dashboards look the trainer up by it).
  db = {
    session: u ? { role: u.role, userId: u.role === 'trainer' ? (u.trainerId ?? u.id) : u.id, name: u.name } : null, settings,
    trainers: tr.ok ? tr.data : db.trainers,
    bookings: bk?.ok ? bk.data.map(b => ({ ...b, slots: (b.end - b.start) / settings.intervalMin })) : [],
    notifs: nt?.ok && u ? nt.data.map(n => ({ ...n, role: u.role })) : [],
    customers: role === 'customer' && u ? [{ id: u.id, name: u.name, email: u.email }] : cu?.ok ? cu.data : [],
  };
  ready = true; emit();
}
export function startLive() {
  void refresh();
  setInterval(() => { if (!document.hidden) void refresh(); }, 8000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
}
const done = async (r: Res<unknown>) => { await refresh(); return r.ok ? null : errOf(r); };

export const signIn = async (email: string, password: string) => done(await call('POST', '/api/auth/login', { email, password }));
export const signUp = async (name: string, email: string, password: string) => done(await call('POST', '/api/auth/register', { name, email, password }));
export const signOut = async () => { await call('POST', '/api/auth/logout'); await refresh(); };
export async function fetchSlots(trainerId: string, date: string, pkg: PkgId): Promise<number[]> {
  const r = await call<{ starts: number[] }>('GET', `/api/trainers/${trainerId}/slots?date=${date}&pkg=${pkg}`);
  return r.ok ? r.data.starts : [];
}

export async function createBooking(i: { trainerId: string; pkg: PkgId; priority: boolean; date: string; start: number; location: string }): Promise<{ error?: string; code?: string }> {
  const r = await call<{ code: string }>('POST', '/api/bookings', i);
  await refresh();
  return r.ok ? { code: r.data.code } : { error: errOf(r) };
}
export const submitProof = async (code: string, file: string, img = '') => done(await call('POST', `/api/bookings/${code}/proof`, { file, img: img || undefined }));
export const cancelBooking = async (code: string) => done(await call('POST', `/api/bookings/${code}/cancel`));
export function reviewPayment(code: string, approve: boolean, note: string) { void call('POST', `/api/bookings/${code}/review`, { approve, note }).then(async r => { await refresh(); warn(r); }); }

/** Optimistic edit: apply to the local copy, send only the changed fields, then reload from the server (reverts on rejection). */
export function updateTrainer(id: string, fn: (t: Trainer) => void) {
  const old = db.trainers.find(x => x.id === id);
  if (!old) return;
  const n = structuredClone(old); fn(n);
  const diff = Object.fromEntries((Object.keys(n) as (keyof Trainer)[]).filter(k => JSON.stringify(n[k]) !== JSON.stringify(old[k])).map(k => [k, n[k]]));
  if (!Object.keys(diff).length) return;
  db = { ...db, trainers: db.trainers.map(x => (x.id === id ? n : x)) }; emit();
  void call('PUT', `/api/trainers/${id}`, diff).then(async r => { await refresh(); warn(r); });
}
const saveSettings = (p: object) => { void call('PUT', '/api/admin/settings', p).then(async r => { await refresh(); warn(r); }); };
export const updateSettings = (p: Partial<Settings>) => saveSettings({ surcharge: p.surcharge, deadlineMin: p.deadlineMin, intervalMin: p.intervalMin });
export const setDefaultPrice = (k: PkgId, v: number) => saveSettings({ prices: { short: db.settings.packages.short.price, long: db.settings.packages.long.price, intense: db.settings.packages.intense.price, [k]: Math.max(0, Math.round(v)) } });
export const applyDefaultPrices = () => { void call('POST', '/api/admin/trainers/apply-default-prices').then(async r => { await refresh(); warn(r); }); };
export const qrisAdd = (name: string, image: string) => { void call('POST', '/api/admin/qris', { name, image }).then(async r => { await refresh(); warn(r); }); };
export const qrisSetActive = (id: string) => { void call('PUT', '/api/admin/qris/active', { id }).then(refresh); };
export const qrisRemove = (id: string) => { void call('DELETE', `/api/admin/qris/${id}`).then(refresh); };
export async function addTrainer(i: { name: string; email?: string; password?: string }): Promise<{ id?: string; error?: string }> {
  const r = await call<{ id: string }>('POST', '/api/admin/trainers', { name: i.name, email: i.email, password: i.password, bio: 'New trainer. Edit the profile to add a biography.', expertise: ['Weight Loss'], areas: ['Jakarta Selatan'], mode: 'Both', gyms: ['Studio TBD'] });
  await refresh();
  return r.ok ? { id: r.data.id } : { error: errOf(r) };
}

export const changePassword = async (current: string, next: string): Promise<string | null> => { const r = await call('POST', '/api/auth/password', { current, next }); return r.ok ? null : errOf(r); };
export const resetPassword = async (kind: 'customers' | 'trainers', id: string, password: string): Promise<string | null> => { const r = await call('POST', `/api/admin/${kind}/${id}/password`, { password }); return r.ok ? null : errOf(r); };
