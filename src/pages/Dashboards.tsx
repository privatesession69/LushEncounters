import { useState } from 'react';
import { BookingCards, Guard, NotifList, SectionNav, btn, btn2, card, input, wrap, Badge } from '../components';
import { AdminTelegram, TelegramPanel } from './Telegram';
import { AdminTrainers, AvailabilityEditor, Calendar, CustomersPanel, DefaultPrices, QrisPanel, TrainerEditor } from './Extras';
import { LIVE, resetDemo, reviewPayment, updateSettings, useDb } from '../backend';
import { fmt, todayStr } from '../lib/availability';
import { idr } from '../lib/pricing';

const Stat = ({ l, v }: { l: string; v: string | number }) => <div className={card}><div className="text-xs text-neutral-500">{l}</div><div className="text-2xl font-bold">{v}</div></div>;
const ST = ['PENDING_PAYMENT', 'PAYMENT_SUBMITTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED'];

export function CustomerDash() {
  const d = useDb(), me = d.customers.find(c => c.id === d.session?.userId), [f, setF] = useState('all');
  const mine = d.bookings.filter(b => b.customerId === me?.id).sort((a, b) => b.createdAt - a.createdAt);
  const up = (b: typeof mine[0]) => b.date >= todayStr() && ['PENDING_PAYMENT', 'PAYMENT_SUBMITTED', 'CONFIRMED'].includes(b.status);
  const list = mine.filter(b => f === 'all' || (f === 'upcoming' ? up(b) : f === 'cancelled' ? ['CANCELLED', 'EXPIRED'].includes(b.status) : b.status === f));
  return <Guard role="customer"><div className={`${wrap} grid gap-4 lg:grid-cols-3`}>
    <div className="lg:col-span-2 grid gap-4"><div className={card}><h1 className="text-xl font-bold">{me?.name}</h1><p className="text-sm text-neutral-500">{me?.email}</p></div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3"><Stat l="Upcoming" v={mine.filter(up).length} /><Stat l="Pending payment" v={mine.filter(b => b.status === 'PENDING_PAYMENT').length} /><Stat l="Confirmed" v={mine.filter(b => b.status === 'CONFIRMED').length} /><Stat l="Cancelled" v={mine.filter(b => b.status === 'CANCELLED').length} /></div>
      <select aria-label="Filter bookings" className={input} value={f} onChange={e => setF(e.target.value)}><option value="all">All bookings</option><option value="upcoming">Upcoming</option><option value="PENDING_PAYMENT">Pending payment</option><option value="CONFIRMED">Confirmed</option><option value="cancelled">Cancelled / expired</option></select>
      <BookingCards list={list} view="customer" /></div>
    <NotifList role="customer" userId={me?.id} /></div></Guard>;
}

export function TrainerDash() {
  const d = useDb(), t = d.trainers.find(x => x.id === d.session?.userId);
  const mine = d.bookings.filter(b => b.trainerId === t?.id).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const upcoming = mine.filter(b => b.date >= todayStr() && ['CONFIRMED', 'PENDING_PAYMENT', 'PAYMENT_SUBMITTED'].includes(b.status));
  return <Guard role="trainer">{t && <div className={`${wrap} grid gap-4`}>
    <h1 className="text-xl font-bold">{t.name}</h1>
    <SectionNav items={[['t-overview', 'Overview'], ['t-calendar', 'Calendar'], ['t-availability', 'Availability'], ['t-bookings', 'Bookings'], ['t-profile', 'Profile'], ...(LIVE ? [['t-telegram', 'Telegram']] : []), ['t-notif', 'Notifications']] as [string, string][]} />
    <div className="grid gap-4 lg:grid-cols-3"><div className="lg:col-span-2 grid gap-4">
      <div id="t-overview" className="grid grid-cols-2 sm:grid-cols-4 gap-3"><Stat l="Total bookings" v={mine.length} /><Stat l="Pending payment" v={mine.filter(b => b.status === 'PENDING_PAYMENT').length} /><Stat l="Confirmed" v={mine.filter(b => b.status === 'CONFIRMED').length} /><Stat l="Completed" v={mine.filter(b => b.status === 'COMPLETED').length} /></div>
      <div id="t-calendar" className="grid gap-4"><Calendar id={t.id} /><div className={card}><h2 className="font-bold mb-2">Upcoming schedule</h2>{upcoming.length ? upcoming.map(b => <p key={b.id} className="text-sm py-1">{b.date} {fmt(b.start)}–{fmt(b.end)} · <span className="font-mono">{b.code}</span> {b.status === 'CONFIRMED' ? <Badge s="CONFIRMED" /> : <span className="text-amber-700 text-xs font-semibold">RESERVED, UNPAID</span>}</p>) : <p className="text-sm text-neutral-500">Nothing scheduled.</p>}</div></div>
      <div id="t-availability"><AvailabilityEditor id={t.id} /></div>
      <div id="t-bookings"><h2 className="font-bold mb-2">Bookings</h2><BookingCards list={mine} view="trainer" /></div>
      <div id="t-profile"><TrainerEditor id={t.id} /></div>{LIVE && <div id="t-telegram"><TelegramPanel /></div>}</div>
    <div id="t-notif"><NotifList role="trainer" userId={t.id} /></div></div></div>}</Guard>;
}

export function AdminDash() {
  const d = useDb(), [notes, setNotes] = useState<Record<string, string>>({}), [fs, setFs] = useState(''), [ft, setFt] = useState(''), [fd, setFd] = useState('');
  const bk = d.bookings.filter(b => (!fs || b.status === fs) && (!ft || b.trainerId === ft) && (!fd || b.date === fd));
  const rev = d.bookings.filter(b => b.payStatus === 'VERIFIED').reduce((s, b) => s + b.total, 0);
  const subs = d.bookings.filter(b => b.status === 'PAYMENT_SUBMITTED');
  return <Guard role="admin"><div className={`${wrap} lg:grid lg:grid-cols-[11rem_1fr] gap-6`}><SectionNav side items={[['a-overview', 'Overview'], ['a-payments', 'Payments'], ['a-bookings', 'Bookings'], ['a-trainers', 'Trainers'], ['a-settings', 'Settings'], ['a-qris', 'QRIS'], ...(LIVE ? [['a-telegram', 'Telegram']] : []), ['a-customers', 'Customers'], ['a-notif', 'Notifications']] as [string, string][]} /><div className="grid gap-6 min-w-0">
    <div className="flex items-center justify-between"><h1 className="text-xl font-bold">Admin</h1>{!LIVE && <button className={btn2} onClick={() => { if (confirm('Reset all demo data?')) resetDemo(); }}>Reset demo data</button>}</div>
    <div id="a-overview" className="grid grid-cols-2 lg:grid-cols-6 gap-3"><Stat l="Trainers" v={d.trainers.length} /><Stat l="Customers" v={d.customers.length} /><Stat l="Bookings" v={d.bookings.length} /><Stat l="Confirmed" v={d.bookings.filter(b => b.status === 'CONFIRMED').length} /><Stat l="Pending payments" v={d.bookings.filter(b => b.status === 'PENDING_PAYMENT').length} /><Stat l="Revenue (simulated)" v={idr(rev)} /></div>
    <section id="a-payments"><h2 className="font-bold mb-2">Payments to review ({subs.length})</h2><div className="grid gap-3 md:grid-cols-2">{subs.map(b => <div key={b.id} className={card}><b className="font-mono">{b.code}</b> · {idr(b.total)}<p className="text-sm">Proof file: {b.proof}</p>{b.proofImg && <img src={b.proofImg} alt="Payment proof" className="max-h-40 rounded-xl my-1" />}<input className={`${input} my-2`} placeholder="Internal note" aria-label="Internal note" value={notes[b.code] ?? ''} onChange={e => setNotes({ ...notes, [b.code]: e.target.value })} /><div className="flex gap-2"><button className={btn} onClick={() => reviewPayment(b.code, true, notes[b.code] ?? '')}>Approve</button><button className={btn2} onClick={() => reviewPayment(b.code, false, notes[b.code] ?? '')}>Reject</button></div></div>)}{!subs.length && <p className="text-sm text-neutral-500">No submissions waiting.</p>}</div></section>
    <section id="a-bookings"><h2 className="font-bold mb-2">All bookings</h2><div className="grid gap-2 sm:grid-cols-3 mb-3">
      <select aria-label="Status" className={input} value={fs} onChange={e => setFs(e.target.value)}><option value="">All statuses</option>{ST.map(s => <option key={s}>{s}</option>)}</select>
      <select aria-label="Trainer" className={input} value={ft} onChange={e => setFt(e.target.value)}><option value="">All trainers</option>{d.trainers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      <input type="date" aria-label="Date" className={input} value={fd} onChange={e => setFd(e.target.value)} /></div><BookingCards list={bk} view="admin" /></section>
    <AdminTrainers />
    <section id="a-settings" className={card}><h2 className="font-bold mb-2">System settings</h2><div className="grid gap-3 sm:grid-cols-3">
      <label className="text-sm">Priority surcharge (%)<input type="number" min={0} max={100} className={input} value={Math.round(d.settings.surcharge * 100)} onChange={e => updateSettings({ surcharge: Math.min(100, Math.max(0, Number(e.target.value) || 0)) / 100 })} /></label>
      <label className="text-sm">Payment deadline (minutes)<input type="number" min={1} className={input} value={d.settings.deadlineMin} onChange={e => updateSettings({ deadlineMin: Math.max(1, Number(e.target.value) || 30) })} /></label>
      <label className="text-sm">Booking interval<select className={input} value={d.settings.intervalMin} onChange={e => updateSettings({ intervalMin: Number(e.target.value) })}><option value={30}>30 minutes</option><option value={60}>60 minutes</option></select></label></div></section>
    <DefaultPrices />
    <QrisPanel />
    {LIVE && <section id="a-telegram" className="grid gap-4"><AdminTelegram /><TelegramPanel /></section>}
    <CustomersPanel />
    <div id="a-notif"><NotifList role="admin" /></div>
  </div></div></Guard>;
}
