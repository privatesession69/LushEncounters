import { z } from 'zod';
import { quoteBase } from '../src/lib/pricing';
import { ACTIVE, AREAS, CFG, canCancel, freeStarts, jktParts, startMs, validDate } from './logic';

export interface Env { DB: D1Database; ASSETS: Fetcher; ADMIN_EMAIL?: string; ADMIN_PASSWORD?: string; TELEGRAM_BOT_TOKEN?: string; TELEGRAM_WEBHOOK_SECRET?: string; TELEGRAM_API_BASE?: string }
type User = { id: string; role: 'customer' | 'trainer' | 'admin'; name: string; email: string };
class HttpError extends Error { constructor(public status: number, m: string, public retry = 0) { super(m); } }
function fail(s: number, m: string, retry = 0): never { throw new HttpError(s, m, retry); }
const json = (d: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
const uid = () => hex(crypto.getRandomValues(new Uint8Array(8)));

// ---- crypto: PBKDF2-SHA256 (100k = Workers WebCrypto maximum), random session tokens stored only as SHA-256 hashes
const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map(h => parseInt(h, 16)));
async function hashPw(pw: string, salt: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, k, 256));
}
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
function safeEq(a: string, b: string) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
async function newUser(env: Env, role: User['role'], name: string, email: string, pw: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), id = uid();
  await env.DB.prepare('INSERT INTO users(id,role,name,email,pass_hash,pass_salt,created_at) VALUES(?,?,?,?,?,?,?)').bind(id, role, name, email, await hashPw(pw, salt), hex(salt), Date.now()).run();
  return id;
}
// ---- throttling: fixed windows in D1. Failed logins are counted per (email+IP), per IP and per email, so one attacker cannot lock a victim out from other IPs.
const WIN = 15 * 60e3;
async function blocked(env: Env, key: string, limit: number, win: number): Promise<number> {
  const r = await env.DB.prepare('SELECT count,window_start FROM login_attempts WHERE key=?').bind(key).first<{ count: number; window_start: number }>();
  const left = r ? r.window_start + win - Date.now() : 0;
  return r && left > 0 && r.count >= limit ? Math.ceil(left / 1000) : 0;
}
const recordFail = (env: Env, key: string, win: number) => env.DB.prepare('INSERT INTO login_attempts(key,count,window_start) VALUES(?1,1,?2) ON CONFLICT(key) DO UPDATE SET count = CASE WHEN ?2-window_start >= ?3 THEN 1 ELSE count+1 END, window_start = CASE WHEN ?2-window_start >= ?3 THEN ?2 ELSE window_start END').bind(key, Date.now(), win);
const clearKey = (env: Env, key: string) => env.DB.prepare('DELETE FROM login_attempts WHERE key=?').bind(key).run();
const tooMany = (w: number): never => fail(429, `Too many attempts. Try again in ${Math.ceil(w / 60)} minute(s).`, w);
const sidHash = async (req: Request) => { const c = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.get('cookie') ?? ''); return c ? sha(c[1]) : ''; };
/** Sets a new password and signs the user out everywhere (except `keepSid`, the caller's own session). */
async function setPassword(env: Env, userId: string, pw: string, keepSid = '') {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await env.DB.batch([env.DB.prepare('UPDATE users SET pass_hash=?,pass_salt=? WHERE id=?').bind(await hashPw(pw, salt), hex(salt), userId), env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND id<>?').bind(userId, keepSid)]);
}
async function ensureAdmin(env: Env) {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) return;
  const e = env.ADMIN_EMAIL.trim().toLowerCase();
  if (!(await env.DB.prepare('SELECT 1 FROM users WHERE email=?').bind(e).first())) await newUser(env, 'admin', 'Administrator', e, env.ADMIN_PASSWORD);
}
async function startSession(env: Env, userId: string) {
  const tok = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare('INSERT INTO sessions(id,user_id,expires_at) VALUES(?,?,?)').bind(await sha(tok), userId, Date.now() + 7 * 864e5).run();
  return `sid=${tok}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${7 * 86400}`;
}
async function auth(req: Request, env: Env): Promise<User | null> {
  const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.get('cookie') ?? '');
  if (!m) return null;
  return env.DB.prepare('SELECT u.id,u.role,u.name,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>?').bind(await sha(m[1]), Date.now()).first<User>();
}

// ---- Telegram (outbox pattern): every notification is a row; a flusher sends rows for users who linked a chat and retries failures up to 3 times.
const tgOn = (env: Env) => !!env.TELEGRAM_BOT_TOKEN && !!env.TELEGRAM_WEBHOOK_SECRET;
async function tg(env: Env, method: string, payload: object = {}): Promise<{ ok: boolean; result?: Record<string, unknown>; description?: string }> {
  try {
    const r = await fetch(`${env.TELEGRAM_API_BASE ?? 'https://api.telegram.org'}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) });
    return (await r.json()) as { ok: boolean; result?: Record<string, unknown>; description?: string };
  } catch { return { ok: false, description: 'Could not reach Telegram' }; }
}
async function flushTelegram(env: Env) {
  if (!tgOn(env)) return;
  const rows = (await env.DB.prepare("UPDATE notifications SET tg_state=2 WHERE id IN (SELECT n.id FROM notifications n JOIN users u ON u.id=n.user_id WHERE n.tg_state=0 AND n.tg_tries<3 AND n.created_at>? AND u.telegram_chat_id IS NOT NULL ORDER BY n.created_at LIMIT 10) RETURNING id,user_id,text").bind(Date.now() - 10 * 60e3).all<{ id: string; user_id: string; text: string }>()).results;
  for (const n of rows) {
    const c = await env.DB.prepare('SELECT telegram_chat_id AS c FROM users WHERE id=?').bind(n.user_id).first<{ c: string | null }>();
    const r = c?.c ? await tg(env, 'sendMessage', { chat_id: c.c, text: `PT Booking\n${n.text}` }) : { ok: false };
    await env.DB.prepare('UPDATE notifications SET tg_state=?, tg_tries=tg_tries+? WHERE id=?').bind(r.ok ? 1 : 0, r.ok ? 0 : 1, n.id).run();
  }
}
const LINK_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newLinkCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => LINK_ALPHABET[b % LINK_ALPHABET.length]).join('');

// ---- settings (single JSON row; admin-only writes)
interface SettingsRaw { surcharge: number; deadlineMin: number; intervalMin: number; prices: { short: number; long: number; intense: number }; qris: { activeId: string; items: { id: string; name: string; image: string }[] } }
const DEF: SettingsRaw = { surcharge: 0.25, deadlineMin: 30, intervalMin: 30, prices: { short: CFG.packages.short.price, long: CFG.packages.long.price, intense: CFG.packages.intense.price }, qris: { activeId: '', items: [] } };
async function loadSettings(env: Env): Promise<SettingsRaw> {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key='app'").first<{ value: string }>();
  return r ? { ...DEF, ...JSON.parse(r.value) } : DEF;
}
const saveSettings = (env: Env, s: SettingsRaw) => env.DB.prepare("INSERT INTO settings(key,value) VALUES('app',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(s)).run();
const pubSettings = (s: SettingsRaw, withQris: boolean) => ({ surcharge: s.surcharge, deadlineMin: s.deadlineMin, intervalMin: s.intervalMin,
  packages: Object.fromEntries((Object.keys(CFG.packages) as (keyof typeof CFG.packages)[]).map(k => [k, { label: CFG.packages[k].label, hours: CFG.packages[k].hours, price: s.prices[k] }])),
  qris: withQris ? s.qris : { activeId: '', items: [] } });
const defined = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

// ---- validation
const email = z.string().trim().toLowerCase().email().max(120);
const pw = z.string().min(8, 'Password must be at least 8 characters').max(100);
const Register = z.object({ name: z.string().trim().min(2).max(80), email, password: pw });
const ChangePw = z.object({ current: z.string().max(100), next: pw });
const Login = z.object({ email, password: z.string().max(100) });
const BookingIn = z.object({ trainerId: z.string().max(40), pkg: z.enum(['short', 'long', 'intense']), priority: z.boolean(), date: z.string(), start: z.number().int().min(0).max(1439), location: z.string().trim().min(3).max(300) });
const Proof = z.object({ file: z.string().trim().min(1).max(200), img: z.string().max(400000).optional() });
const Prices = z.object({ short: z.number().int().min(0), long: z.number().int().min(0), intense: z.number().int().min(0) });
const SettingsIn = z.object({ surcharge: z.number().min(0).max(1).optional(), deadlineMin: z.number().int().min(1).max(1440).optional(), intervalMin: z.union([z.literal(30), z.literal(60)]).optional(), prices: Prices.optional() });
const QrisIn = z.object({ name: z.string().trim().min(1).max(80), image: z.string().startsWith('data:image/').max(700000) });
const img = z.string().max(250000).refine(v => v === '' || v.startsWith('data:image/'), 'Invalid image');
const TrainerPatch = z.object({ name: z.string().trim().min(3).max(80).optional(), bio: z.string().trim().min(10).max(1000).optional(), expertise: z.array(z.string().trim().min(1)).min(1).optional(), areas: z.array(z.enum(AREAS)).min(1).optional(),
  mode: z.enum(['Both', 'Home only', 'Gym only']).optional(), available: z.boolean().optional(), active: z.boolean().optional(), gyms: z.array(z.string().trim().min(1)).optional(), prices: Prices.optional(),
  weekly: z.array(z.number().int().min(0).max(6)).optional(), startHour: z.number().int().min(0).max(22).optional(), endHour: z.number().int().min(1).max(24).optional(),
  blocked: z.array(z.string().refine(validDate, 'Invalid date')).optional(), photo: img.optional(), gallery: z.array(img).max(3, 'Gallery is limited to 3 photos').optional() });
const Review = z.object({ approve: z.boolean(), note: z.string().max(300).default('') });
const NewTrainer = z.object({ name: z.string().trim().min(3).max(80), email, password: pw, bio: z.string().trim().min(10).max(1000), expertise: z.array(z.string().trim().min(1)).min(1), areas: z.array(z.enum(AREAS)).min(1), mode: z.enum(['Both', 'Home only', 'Gym only']), gyms: z.array(z.string().trim().min(1)).default([]),
  prices: z.object({ short: z.number().int().min(0), long: z.number().int().min(0), intense: z.number().int().min(0) }).optional() });
async function body<T extends z.ZodTypeAny>(req: Request, s: T): Promise<z.infer<T>> { return s.parse(await req.json().catch(() => fail(400, 'Invalid JSON'))); }

// ---- rows
interface TRow { id: string; user_id: string; name: string; bio: string; expertise: string; areas: string; mode: string; available: number; active: number; gyms: string; prices: string; weekly: string; start_hour: number; end_hour: number; blocked: string; photo: string; gallery: string }
const TSEL = 'SELECT t.*, u.name FROM trainers t JOIN users u ON u.id=t.user_id';
const tJson = (r: TRow) => ({ id: r.id, name: r.name, bio: r.bio, expertise: JSON.parse(r.expertise), areas: JSON.parse(r.areas), mode: r.mode, available: !!r.available, active: !!r.active, gyms: JSON.parse(r.gyms), prices: JSON.parse(r.prices), weekly: JSON.parse(r.weekly), startHour: r.start_hour, endHour: r.end_hour, blocked: JSON.parse(r.blocked), photo: r.photo, gallery: JSON.parse(r.gallery) });
interface BRow { id: string; code: string; customer_id: string; trainer_id: string; trainer_user_id: string; pkg: string; priority: number; date: string; start_min: number; end_min: number; location: string; base: number; surcharge: number; total: number; status: string; pay_status: string; created_at: number; deadline: number; proof: string | null; proof_img: string | null; note: string | null; customer_name: string; trainer_name: string }
const BSEL = 'SELECT b.*, t.user_id AS trainer_user_id, cu.name AS customer_name, tu.name AS trainer_name FROM bookings b JOIN users cu ON cu.id=b.customer_id JOIN trainers t ON t.id=b.trainer_id JOIN users tu ON tu.id=t.user_id';
const bJson = (r: BRow) => ({ id: r.id, code: r.code, customerId: r.customer_id, customerName: r.customer_name, trainerId: r.trainer_id, trainerName: r.trainer_name, pkg: r.pkg, priority: !!r.priority, date: r.date, start: r.start_min, end: r.end_min, location: r.location, base: r.base, surcharge: r.surcharge, total: r.total, status: r.status, payStatus: r.pay_status, createdAt: r.created_at, deadline: r.deadline, proof: r.proof, proofImg: r.proof_img, note: r.note });
const note = (env: Env, userId: string, event: string, text: string) => env.DB.prepare('INSERT INTO notifications(id,user_id,event,text,created_at) VALUES(?,?,?,?,?)').bind(uid(), userId, event, text, Date.now());
const noteAdmins = (env: Env, event: string, text: string) => env.DB.prepare("INSERT INTO notifications(id,user_id,event,text,created_at) SELECT lower(hex(randomblob(8))),id,?,?,? FROM users WHERE role='admin'").bind(event, text, Date.now());
const getBooking = (env: Env, code: string) => env.DB.prepare(`${BSEL} WHERE b.code=?`).bind(code).first<BRow>();
const canSee = (u: User, b: BRow) => u.role === 'admin' || b.customer_id === u.id || b.trainer_user_id === u.id;

/** Atomic expiry: UPDATE ... RETURNING means each booking expires (and notifies) exactly once, even with concurrent requests/cron. */
async function expireStale(env: Env) {
  const r = await env.DB.prepare("UPDATE bookings SET status='EXPIRED' WHERE status='PENDING_PAYMENT' AND deadline<? RETURNING code,customer_id,trainer_id").bind(Date.now()).all<{ code: string; customer_id: string; trainer_id: string }>();
  if (!r.results.length) return;
  const tu = new Map((await env.DB.prepare('SELECT id,user_id FROM trainers').all<{ id: string; user_id: string }>()).results.map(x => [x.id, x.user_id]));
  await env.DB.batch(r.results.flatMap(b => [note(env, b.customer_id, 'BOOKING_EXPIRED', `${b.code} expired: payment not received in time.`), note(env, tu.get(b.trainer_id) ?? '', 'BOOKING_EXPIRED', `${b.code} expired unpaid.`)]));
}

async function route(req: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname, m = req.method, ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
  if (m !== 'GET') {
    if (!(req.headers.get('content-type') ?? '').includes('application/json')) fail(415, 'Content-Type must be application/json');
    const o = req.headers.get('origin');
    if (o && new URL(o).host !== url.host) fail(403, 'Cross-origin request blocked');
  }
  const u = await auth(req, env);
  const need = (...roles: User['role'][]): User => { if (!u) fail(401, 'Login required'); if (roles.length && !roles.includes(u.role)) fail(403, 'Forbidden'); return u; };
  let x: RegExpExecArray | null;

  if (m === 'POST' && p === '/api/auth/register') {
    const i = await body(req, Register);
    const rw = await blocked(env, `reg:${ip}`, 10, 3600e3); if (rw) tooMany(rw);
    await recordFail(env, `reg:${ip}`, 3600e3).run();
    if (await env.DB.prepare('SELECT 1 FROM users WHERE email=?').bind(i.email).first()) fail(409, 'Email is already registered');
    const id = await newUser(env, 'customer', i.name, i.email, i.password);
    return json({ id, role: 'customer', name: i.name, email: i.email }, 201, { 'set-cookie': await startSession(env, id) });
  }
  if (m === 'POST' && p === '/api/auth/login') {
    await ensureAdmin(env);
    const i = await body(req, Login);
    const keys: [string, number][] = [[`ei:${i.email}|${ip}`, 5], [`ip:${ip}`, 30], [`e:${i.email}`, 50]];
    for (const [k, lim] of keys) { const w = await blocked(env, k, lim, WIN); if (w) tooMany(w); }
    const r = await env.DB.prepare('SELECT id,role,name,email,pass_hash,pass_salt FROM users WHERE email=?').bind(i.email).first<User & { pass_hash: string; pass_salt: string }>();
    const h = await hashPw(i.password, r ? unhex(r.pass_salt) : new Uint8Array(16)); // always hash: equal timing for unknown emails
    if (!r || !safeEq(h, r.pass_hash)) { await env.DB.batch(keys.map(([k]) => recordFail(env, k, WIN))); fail(401, 'Invalid email or password'); }
    await clearKey(env, keys[0][0]);
    return json({ id: r.id, role: r.role, name: r.name, email: r.email }, 200, { 'set-cookie': await startSession(env, r.id) });
  }
  if (m === 'POST' && p === '/api/auth/password') {
    const me = need(), i = await body(req, ChangePw), k = `pw:${me.id}`;
    const w = await blocked(env, k, 5, WIN); if (w) tooMany(w);
    const r = await env.DB.prepare('SELECT pass_hash,pass_salt FROM users WHERE id=?').bind(me.id).first<{ pass_hash: string; pass_salt: string }>();
    if (!r || !safeEq(await hashPw(i.current, unhex(r.pass_salt)), r.pass_hash)) { await recordFail(env, k, WIN).run(); fail(401, 'Current password is incorrect'); }
    if (i.next === i.current) fail(400, 'New password must be different from the current one');
    await setPassword(env, me.id, i.next, await sidHash(req));
    await clearKey(env, k);
    return json({ ok: true });
  }
  let rx: RegExpExecArray | null;
  if (m === 'POST' && (rx = /^\/api\/admin\/(customers|trainers)\/([\w-]+)\/password$/.exec(p))) {
    need('admin');
    const i = await body(req, z.object({ password: pw }));
    const row = rx[1] === 'customers' ? await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='customer'").bind(rx[2]).first<{ id: string }>() : await env.DB.prepare('SELECT user_id AS id FROM trainers WHERE id=?').bind(rx[2]).first<{ id: string }>();
    if (!row) fail(404, 'Account not found');
    await setPassword(env, row.id, i.password);
    return json({ ok: true });
  }
  if (m === 'POST' && p === '/api/auth/logout') {
    const c = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.get('cookie') ?? '');
    if (c) await env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(await sha(c[1])).run();
    return json({ ok: true }, 200, { 'set-cookie': 'sid=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0' });
  }
  if (m === 'GET' && p === '/api/me') {
    const me = need();
    const t = me.role === 'trainer' ? await env.DB.prepare('SELECT id FROM trainers WHERE user_id=?').bind(me.id).first<{ id: string }>() : null;
    return json({ ...me, trainerId: t?.id ?? null });
  }

  if (m === 'GET' && p === '/api/trainers') return json((await env.DB.prepare(`${TSEL} ${u?.role === 'admin' && url.searchParams.get('all') === '1' ? '' : 'WHERE t.active=1'} ORDER BY u.name`).all<TRow>()).results.map(tJson));
  if (m === 'GET' && (x = /^\/api\/trainers\/([\w-]+)$/.exec(p))) {
    const r = await env.DB.prepare(`${TSEL} WHERE t.id=? AND t.active=1`).bind(x[1]).first<TRow>();
    return r ? json(tJson(r)) : fail(404, 'Trainer not found');
  }
  if (m === 'GET' && (x = /^\/api\/trainers\/([\w-]+)\/slots$/.exec(p))) {
    const date = url.searchParams.get('date') ?? '', pkg = url.searchParams.get('pkg') ?? '';
    if (!validDate(date) || !(pkg in CFG.packages)) fail(400, 'date (YYYY-MM-DD) and pkg are required');
    const r = await env.DB.prepare(`${TSEL} WHERE t.id=? AND t.active=1`).bind(x[1]).first<TRow>();
    if (!r) fail(404, 'Trainer not found');
    await expireStale(env);
    const iv = (await loadSettings(env)).intervalMin;
    const busy = (await env.DB.prepare(`SELECT start_min AS start, end_min AS end FROM bookings WHERE trainer_id=? AND date=? AND status IN (${ACTIVE.map(() => '?').join(',')})`).bind(r.id, date, ...ACTIVE).all<{ start: number; end: number }>()).results;
    const t = tJson(r);
    return json({ date, starts: r.available ? freeStarts(t, busy, date, CFG.packages[pkg as keyof typeof CFG.packages].hours, iv, Date.now()) : [] });
  }
  if (m === 'PUT' && (x = /^\/api\/trainers\/([\w-]+)$/.exec(p))) {
    const me = need('trainer', 'admin');
    const r = await env.DB.prepare(`${TSEL} WHERE t.id=?`).bind(x[1]).first<TRow>();
    if (!r) fail(404, 'Trainer not found');
    if (me.role === 'trainer' && r.user_id !== me.id) fail(403, 'You can only edit your own profile');
    const i = defined(await body(req, TrainerPatch)), cur = tJson(r), n = { ...cur, ...i };
    if (me.role !== 'admin') { n.active = cur.active; n.prices = cur.prices; } // trainers cannot change their own visibility or prices
    if (n.mode !== 'Home only' && !n.gyms.length) fail(400, 'Add at least one gym, or set mode to Home only');
    if (n.endHour <= n.startHour) fail(400, 'End hour must be after start hour');
    await env.DB.batch([
      env.DB.prepare('UPDATE trainers SET bio=?,expertise=?,areas=?,mode=?,available=?,active=?,gyms=?,prices=?,weekly=?,start_hour=?,end_hour=?,blocked=?,photo=?,gallery=? WHERE id=?').bind(n.bio, JSON.stringify(n.expertise), JSON.stringify(n.areas), n.mode, n.available ? 1 : 0, n.active ? 1 : 0, JSON.stringify(n.gyms), JSON.stringify(n.prices), JSON.stringify([...new Set(n.weekly)].sort()), n.startHour, n.endHour, JSON.stringify([...new Set(n.blocked)].sort()), n.photo, JSON.stringify(n.gallery), r.id),
      env.DB.prepare('UPDATE users SET name=? WHERE id=?').bind(n.name, r.user_id)]);
    return json(tJson((await env.DB.prepare(`${TSEL} WHERE t.id=?`).bind(r.id).first<TRow>())!));
  }
  if (m === 'GET' && p === '/api/settings') return json(pubSettings(await loadSettings(env), !!u));
  if (m === 'PUT' && p === '/api/admin/settings') {
    need('admin');
    const i = defined(await body(req, SettingsIn)), s = await loadSettings(env);
    await saveSettings(env, { ...s, ...i });
    return json(pubSettings(await loadSettings(env), true));
  }
  if (m === 'POST' && p === '/api/admin/trainers/apply-default-prices') {
    need('admin');
    await env.DB.prepare('UPDATE trainers SET prices=?').bind(JSON.stringify((await loadSettings(env)).prices)).run();
    return json({ ok: true });
  }
  if (m === 'POST' && p === '/api/admin/qris') {
    need('admin');
    const i = await body(req, QrisIn), s = await loadSettings(env);
    if (s.qris.items.length >= 10) fail(400, 'At most 10 QRIS images');
    const id = uid(); s.qris.items.push({ id, name: i.name, image: i.image }); if (!s.qris.activeId) s.qris.activeId = id;
    await saveSettings(env, s);
    return json(pubSettings(s, true), 201);
  }
  if (m === 'PUT' && p === '/api/admin/qris/active') {
    need('admin');
    const i = await body(req, z.object({ id: z.string() })), s = await loadSettings(env);
    if (!s.qris.items.some(q => q.id === i.id)) fail(404, 'QRIS not found');
    s.qris.activeId = i.id; await saveSettings(env, s);
    return json(pubSettings(s, true));
  }
  if (m === 'DELETE' && (x = /^\/api\/admin\/qris\/(\w+)$/.exec(p))) {
    need('admin');
    const s = await loadSettings(env);
    s.qris.items = s.qris.items.filter(q => q.id !== x![1]); if (s.qris.activeId === x[1]) s.qris.activeId = s.qris.items[0]?.id ?? '';
    await saveSettings(env, s);
    return json(pubSettings(s, true));
  }
  if (m === 'GET' && p === '/api/admin/customers') {
    need('admin');
    return json((await env.DB.prepare("SELECT id,name,email FROM users WHERE role='customer' ORDER BY created_at DESC LIMIT 500").all()).results);
  }
  if (m === 'POST' && p === '/api/admin/trainers') {
    need('admin');
    const i = await body(req, NewTrainer);
    if (await env.DB.prepare('SELECT 1 FROM users WHERE email=?').bind(i.email).first()) fail(409, 'Email is already registered');
    if (i.mode !== 'Home only' && !i.gyms.length) fail(400, 'Add at least one gym, or set mode to Home only');
    const userId = await newUser(env, 'trainer', i.name, i.email, i.password), id = uid();
    await env.DB.prepare('INSERT INTO trainers(id,user_id,bio,expertise,areas,mode,gyms,prices) VALUES(?,?,?,?,?,?,?,?)').bind(id, userId, i.bio, JSON.stringify(i.expertise), JSON.stringify(i.areas), i.mode, JSON.stringify(i.gyms), JSON.stringify(i.prices ?? (await loadSettings(env)).prices)).run();
    return json({ id, userId }, 201);
  }

  if (m === 'POST' && p === '/api/bookings') {
    const me = need('customer'), i = await body(req, BookingIn);
    await expireStale(env);
    const st = await loadSettings(env), iv = st.intervalMin;
    const r = await env.DB.prepare(`${TSEL} WHERE t.id=?`).bind(i.trainerId).first<TRow>();
    if (!r || !r.active || !r.available) fail(409, 'This trainer cannot receive new bookings');
    const t = tJson(r), hours = CFG.packages[i.pkg].hours, end = i.start + hours * 60;
    const busy = (await env.DB.prepare(`SELECT start_min AS start, end_min AS end FROM bookings WHERE trainer_id=? AND date=? AND status IN (${ACTIVE.map(() => '?').join(',')})`).bind(t.id, i.date, ...ACTIVE).all<{ start: number; end: number }>()).results;
    if (!freeStarts(t, busy, i.date, hours, iv, Date.now()).includes(i.start)) fail(409, 'That slot is no longer available');
    if (t.mode === 'Gym only' && !t.gyms.includes(i.location)) fail(400, 'This trainer only works at their listed gyms');
    if (t.mode === 'Home only' && t.gyms.includes(i.location)) fail(400, 'This trainer only offers home sessions');
    const q = quoteBase(t.prices[i.pkg], i.priority, st.surcharge), code = 'PTB-' + hex(crypto.getRandomValues(new Uint8Array(4))).toUpperCase().slice(0, 6), now = Date.now();
    // Atomic double-booking guard: the row is inserted only if no active booking overlaps, in one statement.
    const ins = await env.DB.prepare(`INSERT INTO bookings(id,code,customer_id,trainer_id,pkg,priority,date,start_min,end_min,location,base,surcharge,total,status,pay_status,created_at,deadline)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,'PENDING_PAYMENT','UNPAID',?,? WHERE NOT EXISTS (SELECT 1 FROM bookings WHERE trainer_id=? AND date=? AND status IN (${ACTIVE.map(() => '?').join(',')}) AND ?<end_min AND start_min<?)`)
      .bind(uid(), code, me.id, t.id, i.pkg, i.priority ? 1 : 0, i.date, i.start, end, i.location, q.base, q.surcharge, q.total, now, now + st.deadlineMin * 6e4, t.id, i.date, ...ACTIVE, i.start, end).run();
    if (ins.meta.changes !== 1) fail(409, 'That slot was just taken. Please pick another');
    await env.DB.batch([note(env, r.user_id, 'BOOKING_CREATED', `New booking ${code} (${CFG.packages[i.pkg].label}, ${i.date}). Awaiting payment.`), note(env, me.id, 'BOOKING_CREATED', `Booking ${code} created. Pay within ${st.deadlineMin} minutes.`)]);
    return json(bJson((await getBooking(env, code))!), 201);
  }
  if (m === 'GET' && p === '/api/bookings') {
    const me = need();
    await expireStale(env);
    const [w, arg] = me.role === 'customer' ? ['WHERE b.customer_id=?', me.id] : me.role === 'trainer' ? ['WHERE t.user_id=?', me.id] : ['', ''];
    const st = env.DB.prepare(`${BSEL} ${w} ORDER BY b.created_at DESC LIMIT 200`);
    return json((await (w ? st.bind(arg) : st).all<BRow>()).results.map(bJson));
  }
  if ((x = /^\/api\/bookings\/(PTB-[A-Z0-9]+)(?:\/(proof|review|cancel))?$/.exec(p))) {
    const me = need();
    await expireStale(env);
    const b = await getBooking(env, x[1]);
    if (!b || !canSee(me, b)) fail(404, 'Booking not found'); // 404 (not 403) so codes cannot be probed
    if (m === 'GET' && !x[2]) return json(bJson(b));
    if (m === 'POST' && x[2] === 'proof') {
      if (me.id !== b.customer_id) fail(403, 'Only the booking owner can submit proof');
      const i = await body(req, Proof);
      const r = await env.DB.prepare("UPDATE bookings SET status='PAYMENT_SUBMITTED', pay_status='SUBMITTED', proof=?, proof_img=? WHERE code=? AND status='PENDING_PAYMENT' AND deadline>=?").bind(i.file, i.img ?? null, b.code, Date.now()).run();
      if (r.meta.changes !== 1) fail(409, 'This booking can no longer accept payment');
      await noteAdmins(env, 'PAYMENT_SUBMITTED', `${b.code} submitted payment proof (${i.file}). Review required.`).run();
      return json(bJson((await getBooking(env, b.code))!));
    }
    if (m === 'POST' && x[2] === 'review') {
      need('admin');
      const i = await body(req, Review);
      const r = await env.DB.prepare(i.approve ? "UPDATE bookings SET status='CONFIRMED', pay_status='VERIFIED', note=? WHERE code=? AND status='PAYMENT_SUBMITTED'" : "UPDATE bookings SET status='PENDING_PAYMENT', pay_status='REJECTED', note=? WHERE code=? AND status='PAYMENT_SUBMITTED'").bind(i.note, b.code).run();
      if (r.meta.changes !== 1) fail(409, 'This payment is not awaiting review');
      await env.DB.batch(i.approve
        ? [note(env, b.customer_id, 'PAYMENT_VERIFIED', `Payment for ${b.code} verified.`), note(env, b.customer_id, 'BOOKING_CONFIRMED', `${b.code} is confirmed for ${b.date}.`), note(env, b.trainer_user_id, 'PAYMENT_VERIFIED', `${b.code} payment verified. Session on ${b.date} is officially confirmed.`)]
        : [note(env, b.customer_id, 'PAYMENT_REJECTED', `Payment proof for ${b.code} rejected${i.note ? ': ' + i.note : ''}. Upload a new proof before the deadline.`)]);
      return json(bJson((await getBooking(env, b.code))!));
    }
    if (m === 'POST' && x[2] === 'cancel') {
      if (me.role === 'trainer') fail(403, 'Trainers cannot cancel bookings');
      if (!canCancel({ status: b.status, date: b.date, start: b.start_min }, Date.now())) fail(409, 'This booking can no longer be cancelled');
      const r = await env.DB.prepare("UPDATE bookings SET status='CANCELLED', pay_status=CASE WHEN pay_status='VERIFIED' THEN 'REFUNDED' ELSE pay_status END WHERE code=? AND status=?").bind(b.code, b.status).run();
      if (r.meta.changes !== 1) fail(409, 'This booking changed; please reload');
      await env.DB.batch([note(env, b.trainer_user_id, 'BOOKING_CANCELLED', `${b.code} was cancelled.`), note(env, b.customer_id, 'BOOKING_CANCELLED', `${b.code} was cancelled.`), noteAdmins(env, 'BOOKING_CANCELLED', `${b.code} was cancelled.`)]);
      return json(bJson((await getBooking(env, b.code))!));
    }
  }
  if (m === 'POST' && p === '/api/telegram/webhook') {
    if (!tgOn(env)) fail(404, 'Not found');
    if (!safeEq(req.headers.get('x-telegram-bot-api-secret-token') ?? '', env.TELEGRAM_WEBHOOK_SECRET!)) fail(403, 'Forbidden');
    const upd = (await req.json().catch(() => null)) as { message?: { text?: string; chat?: { id: number; type: string } } } | null;
    const chat = upd?.message?.chat, text = (upd?.message?.text ?? '').trim();
    if (!chat || chat.type !== 'private') return json({ ok: true });
    const say = (t: string) => tg(env, 'sendMessage', { chat_id: chat.id, text: t });
    const st = /^\/start(?:@\w+)?\s+([A-Za-z0-9]{8})$/.exec(text);
    if (st) {
      const row = await env.DB.prepare('SELECT l.user_id,u.name FROM telegram_links l JOIN users u ON u.id=l.user_id WHERE l.code=? AND l.expires_at>?').bind(st[1].toUpperCase(), Date.now()).first<{ user_id: string; name: string }>();
      if (!row) await say('This link code is invalid or expired. Open your dashboard and press Connect Telegram to get a new one.');
      else {
        await env.DB.batch([env.DB.prepare('UPDATE users SET telegram_chat_id=? WHERE id=?').bind(String(chat.id), row.user_id), env.DB.prepare('DELETE FROM telegram_links WHERE user_id=?').bind(row.user_id)]);
        await say(`Connected. ${row.name}, you will now receive PT Booking notifications here. Send /stop to turn them off.`);
      }
    } else if (/^\/stop(?:@\w+)?$/.test(text)) {
      await env.DB.prepare('UPDATE users SET telegram_chat_id=NULL WHERE telegram_chat_id=?').bind(String(chat.id)).run();
      await say('Notifications turned off. Reconnect any time from your dashboard.');
    } else if (/^\/start/.test(text)) await say('Open your PT Booking dashboard and press Connect Telegram to get your personal link.');
    return json({ ok: true });
  }
  if (p.startsWith('/api/telegram') && !p.endsWith('/webhook')) {
    const me = need('trainer', 'admin');
    const row = await env.DB.prepare('SELECT telegram_chat_id AS c FROM users WHERE id=?').bind(me.id).first<{ c: string | null }>();
    if (m === 'GET' && p === '/api/telegram') return json({ enabled: tgOn(env), linked: !!row?.c });
    if (!tgOn(env)) fail(400, 'Telegram is not configured on the server yet');
    if (m === 'POST' && p === '/api/telegram/link') {
      const k = `tl:${me.id}`, w = await blocked(env, k, 10, 3600e3); if (w) tooMany(w);
      await recordFail(env, k, 3600e3).run();
      const bot = await tg(env, 'getMe'); const uname = bot.result?.username;
      if (!bot.ok || typeof uname !== 'string') fail(502, `Telegram rejected the bot token: ${bot.description ?? 'unknown error'}`);
      const code = newLinkCode();
      await env.DB.batch([env.DB.prepare('DELETE FROM telegram_links WHERE user_id=?').bind(me.id), env.DB.prepare('INSERT INTO telegram_links(code,user_id,expires_at) VALUES(?,?,?)').bind(code, me.id, Date.now() + 15 * 60e3)]);
      return json({ url: `https://t.me/${uname}?start=${code}`, code, bot: uname, expiresInMin: 15 });
    }
    if (m === 'POST' && p === '/api/telegram/test') {
      if (!row?.c) fail(400, 'Connect Telegram first');
      const r = await tg(env, 'sendMessage', { chat_id: row.c, text: 'PT Booking: test notification. Telegram is working.' });
      return r.ok ? json({ ok: true }) : fail(502, `Telegram error: ${r.description ?? 'unknown'}`);
    }
    if (m === 'POST' && p === '/api/telegram/unlink') { await env.DB.prepare('UPDATE users SET telegram_chat_id=NULL WHERE id=?').bind(me.id).run(); return json({ ok: true }); }
  }
  if (m === 'GET' && p === '/api/admin/telegram/status') {
    need('admin');
    if (!tgOn(env)) return json({ enabled: false });
    const [bot, hook] = await Promise.all([tg(env, 'getMe'), tg(env, 'getWebhookInfo')]);
    return json({ enabled: true, tokenValid: bot.ok, bot: bot.result?.username ?? null, error: bot.ok ? null : bot.description, webhookUrl: hook.result?.url ?? '', pending: hook.result?.pending_update_count ?? 0, lastError: hook.result?.last_error_message ?? null });
  }
  if (m === 'POST' && p === '/api/admin/telegram/setup') {
    need('admin');
    if (!tgOn(env)) fail(400, 'Add the TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET secrets first, then redeploy');
    if (url.protocol !== 'https:' && !env.TELEGRAM_API_BASE) fail(400, 'Telegram webhooks require https. Open the admin dashboard from your https site address');
    const r = await tg(env, 'setWebhook', { url: `${url.origin}/api/telegram/webhook`, secret_token: env.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ['message'], drop_pending_updates: true });
    return r.ok ? json({ ok: true, url: `${url.origin}/api/telegram/webhook` }) : fail(502, `Telegram error: ${r.description ?? 'unknown'}`);
  }
  if (m === 'GET' && p === '/api/notifications') {
    const me = need();
    return json((await env.DB.prepare('SELECT id,event,text,created_at AS at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 30').bind(me.id).all()).results);
  }
  return fail(404, 'Not found');
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { const res = await route(req, env, url); if (req.method !== 'GET' && res.status < 500) ctx.waitUntil(flushTelegram(env)); return res; }
    catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status, e.retry ? { 'retry-after': String(e.retry) } : {});
      if (e instanceof z.ZodError) return json({ error: e.issues[0]?.message ?? 'Invalid input' }, 400);
      console.error(e);
      return json({ error: 'Internal error' }, 500);
    }
  },
  async scheduled(_e: ScheduledController, env: Env) {
    await expireStale(env);
    await env.DB.prepare('UPDATE notifications SET tg_state=0 WHERE tg_state=2 AND created_at<?').bind(Date.now() - 5 * 60e3).run();
    await flushTelegram(env);
    await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE expires_at<?').bind(Date.now()), env.DB.prepare('DELETE FROM login_attempts WHERE window_start<?').bind(Date.now() - 864e5)]);
  },
};
void jktParts; void startMs;
