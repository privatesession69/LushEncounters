import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Countdown, Login, btn, btn2, card, input, wrap } from '../components';
import { createBooking, submitProof, useDb, useSlots } from '../backend';
import { AREAS } from '../data';
import { idr, quote } from '../lib/pricing';
import { fmt, todayStr } from '../lib/availability';
import { readImage } from '../lib/image';
import { locationSchema } from '../lib/validation';
import type { Area, PkgId } from '../types';

const Opt = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) =>
  <button type="button" aria-pressed={on} onClick={onClick} className={`w-full text-left rounded-2xl border-2 p-4 transition ${on ? 'border-lime-400 bg-lime-50' : 'border-neutral-200 bg-white hover:border-neutral-400'}`}>{children}</button>;

export function Book() {
  const { id } = useParams(), d = useDb(), nav = useNavigate(), t = d.trainers.find(x => x.id === id && x.active);
  const [step, setStep] = useState(1), [pkg, setPkg] = useState<PkgId>('short'), [prio, setPrio] = useState(false), [date, setDate] = useState(todayStr()), [start, setStart] = useState<number | null>(null);
  const [mode, setMode] = useState<'home' | 'gym'>('home'), [addr, setAddr] = useState(''), [area, setArea] = useState<Area>(AREAS[0]), [notes, setNotes] = useState(''), [gym, setGym] = useState(''), [err, setErr] = useState('');
  const slots = useSlots(t, pkg, date);
  if (!t) return <p className="p-8 text-center">Trainer not found.</p>;
  if (d.session?.role !== 'customer') return <Login role="customer" />;
  if (!t.available) return <div className={wrap}><p className={card}>This trainer is currently unavailable and cannot receive new bookings. <Link className="underline" to="/trainers">Back to trainers</Link></p></div>;
  const pk = d.settings.packages[pkg], q = quote(t, pkg, prio, d.settings.surcharge);
  const homeOk = t.mode !== 'Gym only', gymOk = t.mode !== 'Home only' && t.gyms.length > 0;
  const location = mode === 'home' ? `${addr.trim()}, ${area}${notes.trim() ? ` (${notes.trim()})` : ''}` : gym;
  const valid = step === 3 ? start !== null : step === 4 ? (mode === 'home' ? locationSchema.safeParse({ address: addr }).success : gym !== '') : true;
  const submit = async () => { const r = await createBooking({ trainerId: t.id, pkg, priority: prio, date, start: start!, location }); if (r.error) { setErr(r.error); setStep(3); setStart(null); } else nav(`/pay/${r.code}`); };
  return (
    <div className={`${wrap} max-w-2xl pb-28`}>
      <h1 className="text-xl font-bold">Book {t.name}</h1><p className="text-sm text-neutral-500 mb-4">Step {step} of 5</p>
      {err && <p role="alert" className="mb-3 rounded-xl bg-red-100 text-red-800 p-3 text-sm">{err}</p>}
      {step === 1 && <div className="grid gap-3">{(Object.keys(d.settings.packages) as PkgId[]).map(k => <Opt key={k} on={pkg === k} onClick={() => { setPkg(k); setStart(null); }}><b>{d.settings.packages[k].label}</b> · {d.settings.packages[k].hours}h<div className="text-lg font-bold">{idr(t.prices[k])}</div></Opt>)}</div>}
      {step === 2 && <div className="grid gap-3"><Opt on={!prio} onClick={() => setPrio(false)}><b>Standard</b><div>{idr(quote(t, pkg, false, d.settings.surcharge).total)}</div></Opt><Opt on={prio} onClick={() => setPrio(true)}><b>Priority (+{Math.round(d.settings.surcharge * 100)}%)</b><div>{idr(quote(t, pkg, true, d.settings.surcharge).total)} <span className="text-xs text-neutral-500">(+{idr(quote(t, pkg, true, d.settings.surcharge).surcharge)})</span></div></Opt></div>}
      {step === 3 && <div><label className="text-sm font-medium">Date<input type="date" className={`${input} mt-1`} min={todayStr()} value={date} onChange={e => { setDate(e.target.value); setStart(null); }} /></label>
        <p className="text-sm font-medium mt-4 mb-2">Available start times ({d.settings.intervalMin}-minute intervals)</p>
        {slots === null ? <p className="text-sm text-neutral-500">Loading available times…</p> : slots.length ? <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">{slots.map(s => <button key={s} type="button" aria-pressed={start === s} onClick={() => setStart(s)} className={`min-h-12 rounded-xl border-2 font-medium ${start === s ? 'border-lime-400 bg-lime-100' : 'border-neutral-200 bg-white'}`}>{fmt(s)}</button>)}</div> : <p className="text-sm text-neutral-500">No free slots on this date. Try another day.</p>}</div>}
      {step === 4 && <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-2"><button className={mode === 'home' ? btn : btn2} disabled={!homeOk} onClick={() => setMode('home')}>My location</button><button className={mode === 'gym' ? btn : btn2} disabled={!gymOk} onClick={() => setMode('gym')}>Trainer gym</button></div>
        {mode === 'home' ? <><input className={input} placeholder="Address" aria-label="Address" value={addr} onChange={e => setAddr(e.target.value)} /><select className={input} aria-label="Jakarta area" value={area} onChange={e => setArea(e.target.value as Area)}>{t.areas.map(a => <option key={a}>{a}</option>)}</select><input className={input} placeholder="Location notes (optional)" aria-label="Location notes" value={notes} onChange={e => setNotes(e.target.value)} /></>
          : <select className={input} aria-label="Gym" value={gym} onChange={e => setGym(e.target.value)}><option value="">Select a gym</option>{t.gyms.map(g => <option key={g}>{g}</option>)}</select>}</div>}
      {step === 5 && <div className={card}><h2 className="font-bold mb-2">Booking summary</h2>
        {([['Trainer', t.name], ['Session', pk.label], ['Duration', `${pk.hours} hour(s)`], ['Date', date], ['Time', `${fmt(start!)}–${fmt(start! + pk.hours * 60)}`], ['Location', location], ['Standard price', idr(q.base)], [`Priority surcharge (${Math.round(d.settings.surcharge * 100)}%)`, idr(q.surcharge)]] as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4 text-sm py-1"><span className="text-neutral-500">{k}</span><span className="text-right break-words">{v}</span></div>)}
        <div className="flex justify-between font-bold text-lg border-t mt-2 pt-2"><span>Total</span><span>{idr(q.total)}</span></div></div>}
      <div className="fixed bottom-0 inset-x-0 bg-white border-t p-3 z-10"><div className="max-w-2xl mx-auto flex gap-2">
        <button className={btn2} disabled={step === 1} onClick={() => { setErr(''); setStep(step - 1); }}>Back</button>
        {step < 5 ? <button className={`${btn} flex-1`} disabled={!valid} onClick={() => { setErr(''); setStep(step + 1); }}>Next</button> : <button className={`${btn} flex-1`} onClick={submit}>Confirm booking · {idr(q.total)}</button>}
      </div></div>
    </div>
  );
}

export function Pay() {
  const { code } = useParams(), d = useDb(), s = d.session, [file, setFile] = useState(''), [img, setImg] = useState(''), [err, setErr] = useState('');
  const b = d.bookings.find(x => x.code === code);
  if (!s || (s.role === 'trainer')) return <Login role="customer" />;
  if (!b || (s.role === 'customer' && b.customerId !== s.userId)) return <p className="p-8 text-center">Booking not found.</p>;
  const t = d.trainers.find(x => x.id === b.trainerId), pk = d.settings.packages[b.pkg];
  return (
    <div className={`${wrap} max-w-xl grid gap-4`}>
      <div className={card}><p className="text-xs text-neutral-500">Booking code</p><h1 className="text-2xl font-mono font-bold">{b.code}</h1>
        <div className="flex gap-2 my-2"><Badge s={b.status} /><Badge s={b.payStatus} /></div>
        <p className="text-sm">{t?.name} · {pk.label} · {b.date} {fmt(b.start)}–{fmt(b.end)}</p><p className="text-sm text-neutral-600 break-words">{b.location}</p>
        <p className="text-xl font-bold mt-2">{idr(b.total)}</p>{b.priority && <p className="text-xs text-neutral-500">Includes priority surcharge of {idr(b.surcharge)}</p>}</div>
      {b.status === 'PENDING_PAYMENT' && <div className={card}>
        <p className="text-sm">Pay within <Countdown to={b.deadline} /> or the booking expires.</p>
        {(() => { const q = d.settings.qris.items.find(x => x.id === d.settings.qris.activeId); return q ? <div className="my-4 text-center"><img src={q.image} alt="DEMO QRIS" className="mx-auto w-56 aspect-square object-contain rounded-2xl border" /><p className="text-xs font-bold text-red-700 mt-1">DEMO QRIS · not a real payment</p></div> : <div className="my-4 mx-auto w-56 aspect-square grid place-items-center border-2 border-dashed border-neutral-400 rounded-2xl text-center text-sm p-3"><div><b>DEMO QRIS</b><br />PLACEHOLDER<br /><span className="text-xs text-red-700">Not a real payment</span></div></div>; })()}
        <ol className="text-sm list-decimal pl-5 mb-3"><li>Open any QRIS-enabled app (simulated).</li><li>Pay {idr(b.total)}.</li><li>Upload the proof below. Admin will verify manually.</li></ol>
        {b.payStatus === 'REJECTED' && <p className="text-sm text-red-700 mb-2">Previous proof was rejected{b.note ? `: ${b.note}` : ''}. Please upload a new one.</p>}
        <input type="file" accept="image/*,.pdf" aria-label="Payment proof" className={input} onChange={async e => { const f = e.target.files?.[0]; setFile(f?.name ?? ''); setImg(''); if (f) { try { setImg(await readImage(f)); } catch { /* not an image, keep file name only */ } } }} />
        {img && <img src={img} alt="Payment proof preview" className="mt-2 max-h-40 rounded-xl" />}
        {err && <p role="alert" className="text-sm text-red-700 mt-2">{err}</p>}
        <button className={`${btn} w-full mt-3`} disabled={!file} onClick={async () => setErr((await submitProof(b.code, file, img)) ?? '')}>Submit payment proof (simulated)</button></div>}
      {b.status === 'PAYMENT_SUBMITTED' && <p className={card}>Proof “{b.proof}” submitted.{b.proofImg && <img src={b.proofImg} alt="Submitted proof" className="mt-2 max-h-40 rounded-xl" />}  Waiting for admin verification.</p>}
      {b.status === 'CONFIRMED' && <p className={card}>Payment verified. Your session is confirmed.</p>}
      <Link className={btn2} to={s.role === 'admin' ? '/admin/dashboard' : '/customer/dashboard'}>Go to dashboard</Link>
    </div>
  );
}
