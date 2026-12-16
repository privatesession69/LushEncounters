import { useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Dumbbell, MapPin } from 'lucide-react';
import { LIVE, canCancel, cancelBooking, expireStale, login, useDb, useReady } from './backend';
import { signOut } from './live';
import { fmt } from './lib/availability';
import { idr } from './lib/pricing';
import type { Booking, Role, Trainer } from './types';

export const wrap = 'max-w-6xl mx-auto px-4 py-6';
export const card = 'rounded-2xl bg-white p-4 shadow-sm border border-neutral-200';
export const btn = 'inline-flex items-center justify-center rounded-xl bg-lime-400 text-neutral-900 font-semibold px-4 py-2.5 min-h-11 hover:bg-lime-300 transition disabled:opacity-40 disabled:cursor-not-allowed';
export const btn2 = 'inline-flex items-center justify-center rounded-xl border border-neutral-300 bg-white font-medium px-4 py-2.5 min-h-11 hover:bg-neutral-100 transition disabled:opacity-40';
export const input = 'w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 min-h-11';

export function Layout() {
  const d = useDb(), nav = useNavigate(), loc = useLocation(), role = d.session?.role ?? '';
  const ready = useReady();
  useEffect(() => { if (LIVE) return; expireStale(); const i = setInterval(expireStale, 3000); return () => clearInterval(i); }, []);
  const change = (v: Role | '') => { login(v || null); if (!/^\/(book|pay)\//.test(loc.pathname)) nav(v ? `/${v}/dashboard` : '/'); };
  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-neutral-900">
      <header className="bg-neutral-900 text-white sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link to="/" className="flex items-center gap-2 font-bold"><img src="/Twin Glossy Lush Encounters Logos.png" alt="Lush Encounters" className="h-8 w-auto" /></Link>
          <nav className="flex gap-4 text-sm"><Link to="/trainers">Trainers</Link>{role && <Link to={`/${role}/dashboard`}>Dashboard</Link>}</nav>
          {LIVE ? (d.session ? <div className="ml-auto flex items-center gap-3 text-sm"><Link to="/account" className="text-neutral-300 hover:underline">{d.session.name} <span className="text-xs text-lime-400">({d.session.role})</span></Link><button className="rounded-lg border border-neutral-600 px-3 py-2" onClick={async () => { await signOut(); nav('/'); }}>Log out</button></div> : <Link to="/login" className="ml-auto rounded-lg bg-lime-400 text-neutral-900 font-semibold px-4 py-2 text-sm">Log in</Link>) : <label className="ml-auto flex items-center gap-2 text-xs">
            <span className="bg-lime-400 text-neutral-900 font-bold px-2 py-0.5 rounded">DEMO</span>
            <select aria-label="Demo account selector" value={role} onChange={e => change(e.target.value as Role | '')} className="bg-neutral-800 rounded-lg px-2 py-2 text-sm">
              <option value="">Guest (logged out)</option><option value="customer">Customer Demo</option><option value="trainer">Trainer Demo</option><option value="admin">Admin Demo</option>
            </select>
          </label>}
        </div>
      </header>
      <main className="flex-1">{ready ? <Outlet /> : <p className="p-8 text-center text-neutral-500">Loading…</p>}</main>
      {!loc.pathname.startsWith('/book') && <nav aria-label="Mobile navigation" className="md:hidden fixed bottom-0 inset-x-0 z-20 grid grid-cols-3 bg-neutral-900 text-white text-xs border-t border-neutral-700"><Link to="/" className="py-3.5 text-center">Home</Link><Link to="/trainers" className="py-3.5 text-center">Trainers</Link>{role ? <Link to={`/${role}/dashboard`} className="py-3.5 text-center text-lime-400">Dashboard</Link> : LIVE ? <Link to="/login" className="py-3.5 text-center text-lime-400">Log in</Link> : <button className="py-3.5 text-lime-400" onClick={() => change('customer')}>Demo login</button>}</nav>}
      <footer className="bg-neutral-900 text-neutral-400 text-xs px-4 pt-6 pb-20 md:pb-6 text-center">{LIVE ? 'Payments are verified manually by the administrator after you upload proof.' : 'Demo prototype. No real payments, no real Telegram messages, demo login is not secure authentication.'}</footer>
    </div>
  );
}

const C: Record<string, string> = { CONFIRMED: 'bg-lime-200 text-lime-900', VERIFIED: 'bg-lime-200 text-lime-900', AVAILABLE: 'bg-lime-200 text-lime-900', COMPLETED: 'bg-emerald-100 text-emerald-800', PENDING_PAYMENT: 'bg-amber-100 text-amber-800', UNPAID: 'bg-amber-100 text-amber-800', PAYMENT_SUBMITTED: 'bg-sky-100 text-sky-800', SUBMITTED: 'bg-sky-100 text-sky-800', REJECTED: 'bg-red-100 text-red-800', REFUNDED: 'bg-purple-100 text-purple-800', CANCELLED: 'bg-neutral-200 text-neutral-600', EXPIRED: 'bg-neutral-200 text-neutral-600', UNAVAILABLE: 'bg-red-100 text-red-800' };
export const Badge = ({ s }: { s: string }) => <span className={`px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${C[s] ?? ''}`}>{s.replaceAll('_', ' ')}</span>;
export const Avatar = ({ name, size = 64, src }: { name: string; size?: number; src?: string }) => src ? <img src={src} alt={name} className="rounded-2xl object-cover shrink-0" style={{ width: size, height: size }} /> : <div aria-hidden className="rounded-2xl bg-neutral-900 text-lime-400 grid place-items-center font-bold shrink-0" style={{ width: size, height: size, fontSize: size / 3 }}>{name.split(' ').map(w => w[0]).slice(0, 2).join('')}</div>;

export function SectionNav({ items, side }: { items: [string, string][]; side?: boolean }) {
  return <nav aria-label="Sections" className={`flex gap-2 overflow-x-auto pb-2 ${side ? 'lg:flex-col lg:sticky lg:top-20 lg:self-start lg:overflow-visible' : ''}`}>{items.map(([id, l]) => <button key={id} className="whitespace-nowrap rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-sm hover:bg-lime-100 lg:rounded-xl lg:text-left" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })}>{l}</button>)}</nav>;
}

export function Countdown({ to }: { to: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const s = Math.max(0, Math.floor((to - now) / 1000));
  return <span className="font-mono font-bold">{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>;
}

export function Login({ role }: { role: Role }) {
  const loc = useLocation();
  if (LIVE) return <div className={wrap}><div className={`${card} max-w-md mx-auto text-center`}><h1 className="text-xl font-bold">Login required</h1><p className="text-sm text-neutral-600 my-3">Please log in to continue.</p><Link className={btn} to={`/login?next=${encodeURIComponent(loc.pathname)}`}>Log in or register</Link></div></div>;
  return <div className={wrap}><div className={`${card} max-w-md mx-auto text-center`}><h1 className="text-xl font-bold">Login required</h1><p className="text-sm text-neutral-600 my-3">This is a DEMO login, not real authentication.</p><button className={btn} onClick={() => login(role)}>Continue as {role[0].toUpperCase() + role.slice(1)} Demo</button></div></div>;
}
export function Guard({ role, children }: { role: Role; children: ReactNode }) {
  const s = useDb().session;
  if (s?.role === role) return <>{children}</>;
  if (LIVE && s) return <div className={wrap}><p className={card}>This area is for {role} accounts. You are signed in as {s.role}.</p></div>;
  return <Login role={role} />;
}

export function TrainerCard({ t }: { t: Trainer }) {
  return (
    <div className={`${card} flex flex-col gap-3 hover:shadow-md transition`}>
      <div className="flex gap-3"><Avatar name={t.name} src={t.photo} /><div className="min-w-0"><h3 className="font-bold">{t.name}</h3><p className="text-xs text-neutral-500">{t.expertise.join(' · ')}</p><Badge s={t.available ? 'AVAILABLE' : 'UNAVAILABLE'} /></div></div>
      <p className="text-xs text-neutral-600 flex gap-1"><MapPin size={14} className="shrink-0" />{t.areas.join(', ')}</p>
      <div className="mt-auto flex items-end justify-between"><div><div className="text-xs text-neutral-500">Starting from</div><div className="text-lg font-bold">{idr(t.prices.short)}</div></div><Link className={btn} to={`/trainers/${t.id}`}>View Profile</Link></div>
    </div>
  );
}

export function NotifList({ role, userId }: { role: Role; userId?: string }) {
  const list = useDb().notifs.filter(n => n.role === role && (!n.userId || n.userId === userId)).slice(0, 8);
  return (
    <div className={card}><h2 className="font-bold mb-2">Notifications</h2>{!list.length && <p className="text-sm text-neutral-500">No notifications yet.</p>}
      <ul className="grid gap-2">{list.map(n => <li key={n.id} className="text-sm border-l-4 border-lime-400 pl-3">{role === 'trainer' && !LIVE && <div className="text-[10px] font-bold tracking-wide text-neutral-500">TELEGRAM DEMO NOTIFICATION</div>}{n.text}<div className="text-xs text-neutral-400">{new Date(n.at).toLocaleString('id-ID')}</div></li>)}</ul></div>
  );
}

export function BookingCards({ list, view }: { list: Booking[]; view: Role }) {
  const d = useDb();
  if (!list.length) return <p className="text-sm text-neutral-500">No bookings to show.</p>;
  return (
    <div className="grid gap-3">{list.map(b => {
      const t = d.trainers.find(x => x.id === b.trainerId), c = d.customers.find(x => x.id === b.customerId), pk = d.settings.packages[b.pkg];
      return (
        <div key={b.id} className={card}>
          <div className="flex flex-wrap items-center gap-2"><b className="font-mono">{b.code}</b><Badge s={b.status} /><Badge s={b.payStatus} />{b.priority && <span className="text-xs bg-neutral-900 text-lime-400 px-2 py-0.5 rounded-full">PRIORITY</span>}</div>
          <p className="mt-2 text-sm">{view === 'customer' ? (b.trainerName ?? t?.name) : (b.customerName ?? c?.name)}{view === 'admin' && ` with ${b.trainerName ?? t?.name}`} · {pk.label} ({pk.hours}h)</p>
          <p className="text-sm text-neutral-600 break-words">{b.date} {fmt(b.start)}–{fmt(b.end)} · {b.location}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2"><b>{idr(b.total)}</b>
            {view === 'customer' && <Link className={b.status === 'PENDING_PAYMENT' ? btn : btn2} to={`/pay/${b.code}`}>{b.status === 'PENDING_PAYMENT' ? 'Pay now' : 'Details'}</Link>}
            {view !== 'trainer' && canCancel(b) && <button className={btn2} onClick={async () => { if (confirm(`Cancel ${b.code}?`)) { const e = await cancelBooking(b.code); if (e) alert(e); } }}>Cancel</button>}
          </div>
        </div>
      );
    })}</div>
  );
}
