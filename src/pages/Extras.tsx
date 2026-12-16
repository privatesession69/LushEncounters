import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Avatar, Badge, BookingCards, btn, btn2, card, input } from '../components';
import { LIVE, addTrainer, applyDefaultPrices, qrisAdd, qrisRemove, qrisSetActive, setDefaultPrice, updateTrainer, useDb } from '../backend';
import { AREAS } from '../data';
import { resetPassword } from '../live';
import { readImage } from '../lib/image';
import { trainerSchema } from '../lib/validation';
import { fmt, todayStr } from '../lib/availability';
import { idr } from '../lib/pricing';
import type { PkgId } from '../types';

type F = { name: string; bio: string; expertise: string; gyms: string };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function TrainerEditor({ id }: { id: string }) {
  const t = useDb().trainers.find(x => x.id === id), [msg, setMsg] = useState('');
  const { register, handleSubmit, setError, formState: { errors } } = useForm<F>({ defaultValues: t ? { name: t.name, bio: t.bio, expertise: t.expertise.join(', '), gyms: t.gyms.join(', ') } : undefined });
  if (!t) return null;
  const save = (v: F) => {
    const r = trainerSchema.safeParse(v);
    if (!r.success) { r.error.issues.forEach(i => setError(i.path[0] as keyof F, { message: i.message })); return; }
    if (t.mode !== 'Home only' && !r.data.gyms.length) { setError('gyms', { message: 'Add at least one gym, or set mode to Home only' }); return; }
    updateTrainer(id, x => { x.name = r.data.name; x.bio = r.data.bio; x.expertise = r.data.expertise; x.gyms = r.data.gyms; });
    setMsg('Profile saved.');
  };
  const photo = async (f?: File) => { if (!f) return; try { const img = await readImage(f); updateTrainer(id, x => { x.photo = img; }); setMsg('Photo updated.'); } catch { setMsg('Please choose an image file.'); } };
  const gallery = async (files: FileList | null) => {
    if (!files) return;
    const room = 3 - t.gallery.length, imgs: string[] = [];
    for (const f of Array.from(files).slice(0, Math.max(0, room))) { try { imgs.push(await readImage(f)); } catch { /* skip non-images */ } }
    if (imgs.length) updateTrainer(id, x => { x.gallery = [...x.gallery, ...imgs].slice(0, 3); });
    setMsg(files.length > room ? 'Gallery is limited to 3 photos; extra files were ignored.' : imgs.length ? 'Gallery updated.' : 'No valid images selected.');
  };
  const err = (k: keyof F) => errors[k] && <p role="alert" className="text-xs text-red-700">{errors[k]?.message}</p>;
  return (
    <form className={`${card} grid gap-3`} onSubmit={handleSubmit(save)} noValidate>
      <h2 className="font-bold">Profile</h2>
      <div className="flex items-center gap-3"><Avatar name={t.name} src={t.photo} /><label className="text-sm">Profile photo<input type="file" accept="image/*" aria-label="Profile photo" className={input} onChange={e => photo(e.target.files?.[0])} /></label></div>
      <div><label className="text-sm">Name<input className={input} {...register('name')} /></label>{err('name')}</div>
      <div><label className="text-sm">Biography<textarea rows={3} className={input} {...register('bio')} /></label>{err('bio')}</div>
      <div><label className="text-sm">Expertise (comma separated)<input className={input} {...register('expertise')} /></label>{err('expertise')}</div>
      <div><label className="text-sm">Gym locations (comma separated)<input className={input} {...register('gyms')} /></label>{err('gyms')}</div>
      <fieldset><legend className="text-sm">Service areas</legend><div className="flex flex-wrap gap-3">{AREAS.map(a => <label key={a} className="text-sm flex items-center gap-1 min-h-11"><input type="checkbox" checked={t.areas.includes(a)} onChange={e => updateTrainer(id, x => { const n = e.target.checked ? [...x.areas, a] : x.areas.filter(v => v !== a); if (n.length) x.areas = n; })} />{a}</label>)}</div></fieldset>
      <label className="text-sm">Service mode<select className={input} value={t.mode} onChange={e => updateTrainer(id, x => { x.mode = e.target.value as typeof x.mode; })}><option>Both</option><option>Home only</option><option>Gym only</option></select></label>
      <div><p className="text-sm">Gallery ({t.gallery.length}/3)</p><div className="grid grid-cols-3 gap-2 my-2">{t.gallery.map((g, i) => <div key={i} className="relative"><img src={g} alt={`Gallery ${i + 1}`} className="aspect-square w-full rounded-xl object-cover" /><button type="button" aria-label={`Remove gallery photo ${i + 1}`} className="absolute top-1 right-1 bg-white/90 rounded-full w-7 h-7" onClick={() => updateTrainer(id, x => { x.gallery = x.gallery.filter((_, j) => j !== i); })}>✕</button></div>)}</div>
        <input type="file" accept="image/*" multiple aria-label="Add gallery photos" className={input} disabled={t.gallery.length >= 3} onChange={e => { gallery(e.target.files); e.target.value = ''; }} /></div>
      {msg && <p role="status" className="text-sm text-neutral-600">{msg}</p>}
      <button className={btn}>Save profile</button>
    </form>
  );
}

export function AvailabilityEditor({ id }: { id: string }) {
  const t = useDb().trainers.find(x => x.id === id), [bd, setBd] = useState('');
  if (!t) return null;
  return (
    <div className={card}><h2 className="font-bold mb-2">Availability</h2>
      <label className="flex items-center gap-2 min-h-11"><input type="checkbox" checked={t.available} onChange={e => updateTrainer(id, x => { x.available = e.target.checked; })} />General availability: <Badge s={t.available ? 'AVAILABLE' : 'UNAVAILABLE'} /></label>
      <p className="text-sm mt-2 mb-1">Weekly working days</p><div className="flex flex-wrap gap-2">{DAYS.map((n, i) => <button key={n} aria-pressed={t.weekly.includes(i)} className={t.weekly.includes(i) ? btn : btn2} onClick={() => updateTrainer(id, x => { x.weekly = x.weekly.includes(i) ? x.weekly.filter(v => v !== i) : [...x.weekly, i]; })}>{n}</button>)}</div>
      <div className="grid grid-cols-2 gap-2 mt-3 max-w-xs">
        <label className="text-sm">From hour<input type="number" min={0} max={22} className={input} value={t.startHour} onChange={e => updateTrainer(id, x => { x.startHour = Math.min(22, Math.max(0, Number(e.target.value) || 0)); x.endHour = Math.max(x.endHour, x.startHour + 1); })} /></label>
        <label className="text-sm">To hour<input type="number" min={1} max={24} className={input} value={t.endHour} onChange={e => updateTrainer(id, x => { x.endHour = Math.min(24, Math.max(x.startHour + 1, Number(e.target.value) || 24)); })} /></label></div>
      <p className="text-sm mt-3 mb-1">Block dates <span className="text-neutral-500">(existing bookings are not affected)</span></p>
      <div className="flex gap-2"><input type="date" aria-label="Date to block" min={todayStr()} className={input} value={bd} onChange={e => setBd(e.target.value)} /><button className={btn} disabled={!bd || t.blocked.includes(bd)} onClick={() => { updateTrainer(id, x => { x.blocked = [...x.blocked, bd].sort(); }); setBd(''); }}>Block</button></div>
      <div className="flex flex-wrap gap-2 mt-2">{t.blocked.map(b => <button key={b} className={btn2} aria-label={`Unblock ${b}`} onClick={() => updateTrainer(id, x => { x.blocked = x.blocked.filter(v => v !== b); })}>{b} ✕</button>)}</div>
    </div>
  );
}

export function Calendar({ id }: { id: string }) {
  const d = useDb(), t = d.trainers.find(x => x.id === id);
  if (!t) return null;
  const days = Array.from({ length: 14 }, (_, i) => { const x = new Date(); x.setDate(x.getDate() + i); return x; });
  return (
    <div className={card}><h2 className="font-bold mb-2">Calendar (next 14 days)</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">{days.map(x => {
        const ds = x.toLocaleDateString('sv-SE'), blocked = t.blocked.includes(ds), off = blocked || !t.weekly.includes(x.getDay());
        const bs = d.bookings.filter(b => b.trainerId === id && b.date === ds && ['CONFIRMED', 'PENDING_PAYMENT', 'PAYMENT_SUBMITTED'].includes(b.status));
        return <div key={ds} className={`rounded-xl border p-2 text-xs min-h-20 ${off ? 'bg-neutral-100 text-neutral-400' : 'bg-white'}`}><div className="font-semibold">{x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</div>{off && <div>{blocked ? 'Blocked' : 'Day off'}</div>}{bs.map(b => <div key={b.id} className={`mt-1 rounded px-1 ${b.status === 'CONFIRMED' ? 'bg-lime-200' : 'bg-amber-100'}`}>{fmt(b.start)} {b.status === 'CONFIRMED' ? 'confirmed' : 'unpaid'}</div>)}</div>;
      })}</div>
    </div>
  );
}

function PasswordReset({ kind, id }: { kind: 'customers' | 'trainers'; id: string }) {
  const [pw, setPw] = useState(''), [msg, setMsg] = useState('');
  return <div className="mt-3 flex flex-wrap items-end gap-2"><label className="text-sm">Reset login password<input type="password" aria-label="New login password" autoComplete="new-password" className={input} placeholder="New password (8+)" value={pw} onChange={e => setPw(e.target.value)} /></label><button className={btn2} disabled={pw.length < 8} onClick={async () => { const e = await resetPassword(kind, id, pw); setMsg(e ?? 'Password reset. The user was signed out everywhere.'); if (!e) setPw(''); }}>Reset</button>{msg && <p role="status" className="text-sm w-full">{msg}</p>}</div>;
}

export function AdminTrainers() {
  const d = useDb(), [open, setOpen] = useState(''), [name, setName] = useState(''), [email, setEmail] = useState(''), [pass, setPass] = useState(''), [msg, setMsg] = useState('');
  const pkgs = Object.keys(d.settings.packages) as PkgId[];
  return (
    <section id="a-trainers"><h2 className="font-bold mb-2">Trainers and pricing</h2>
      <div className="grid gap-2 sm:grid-cols-4 mb-3"><input className={input} placeholder="New trainer name" aria-label="New trainer name" value={name} onChange={e => setName(e.target.value)} />{LIVE && <><input type="email" className={input} placeholder="Trainer login email" aria-label="New trainer email" value={email} onChange={e => setEmail(e.target.value)} /><input type="password" className={input} placeholder="Temporary password (8+)" aria-label="New trainer password" value={pass} onChange={e => setPass(e.target.value)} /></>}<button className={`${btn} shrink-0`} disabled={name.trim().length < 3 || (LIVE && (!email.includes('@') || pass.length < 8))} onClick={async () => { const r = await addTrainer({ name: name.trim(), email, password: pass }); if (r.error || !r.id) { setMsg(r.error ?? 'Could not add trainer'); return; } setMsg(''); setOpen(r.id); setName(''); setEmail(''); setPass(''); }}>Add trainer</button>{msg && <p role="alert" className="text-sm text-red-700 sm:col-span-4">{msg}</p>}</div>
      <div className="grid gap-3 md:grid-cols-2">{d.trainers.map(t => (
        <div key={t.id} className={`${card} ${open === t.id ? 'md:col-span-2' : ''}`}>
          <div className="flex justify-between items-center gap-2"><b>{t.name}</b><div className="flex items-center gap-3"><label className="text-sm flex items-center gap-1"><input type="checkbox" checked={t.active} onChange={e => updateTrainer(t.id, x => { x.active = e.target.checked; })} />Active</label><button className={btn2} onClick={() => setOpen(open === t.id ? '' : t.id)}>{open === t.id ? 'Close' : 'Edit'}</button></div></div>
          <div className="grid grid-cols-3 gap-2 mt-2">{pkgs.map(k => <label key={k} className="text-xs">{d.settings.packages[k].label}<input type="number" min={0} step={10000} className={input} value={t.prices[k]} onChange={e => updateTrainer(t.id, x => { x.prices[k] = Math.max(0, Number(e.target.value) || 0); })} /></label>)}</div>
          {open === t.id && <div className="mt-3 border-t pt-3 grid gap-4 lg:grid-cols-2"><TrainerEditor id={t.id} /><AvailabilityEditor id={t.id} />{LIVE && <div className="lg:col-span-2"><PasswordReset kind="trainers" id={t.id} /></div>}</div>}
        </div>))}</div>
    </section>
  );
}

export function DefaultPrices() {
  const { settings } = useDb(), pkgs = Object.keys(settings.packages) as PkgId[];
  return (
    <section className={card}><h2 className="font-bold mb-2">Default package prices</h2>
      <div className="grid gap-3 sm:grid-cols-3">{pkgs.map(k => <label key={k} className="text-sm">{settings.packages[k].label} ({settings.packages[k].hours}h)<input type="number" min={0} step={10000} className={input} value={settings.packages[k].price} onChange={e => setDefaultPrice(k, Number(e.target.value) || 0)} /></label>)}</div>
      <button className={`${btn2} mt-3`} onClick={() => { if (confirm('Overwrite every trainer’s prices with these defaults?')) applyDefaultPrices(); }}>Apply defaults to all trainers</button>
    </section>
  );
}

export function QrisPanel() {
  const { settings } = useDb(), [name, setName] = useState(''), [err, setErr] = useState('');
  const up = async (f?: File) => { if (!f) return; try { qrisAdd(name.trim() || f.name, await readImage(f, 600)); setName(''); setErr(''); } catch { setErr('Please choose an image file.'); } };
  return (
    <section id="a-qris" className={card}><h2 className="font-bold mb-1">QRIS management</h2>
      <p className="text-xs text-red-700 mb-3">Demo placeholders only. Never upload a real merchant QRIS into this prototype.</p>
      <div className="grid gap-2 sm:grid-cols-2 mb-3"><input className={input} placeholder="Label (optional)" aria-label="QRIS label" value={name} onChange={e => setName(e.target.value)} /><input type="file" accept="image/*" aria-label="Upload QRIS placeholder" className={input} onChange={e => { up(e.target.files?.[0]); e.target.value = ''; }} /></div>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <div className="grid gap-3 sm:grid-cols-3">{settings.qris.items.map(q => <div key={q.id} className="border rounded-xl p-2 text-center"><img src={q.image} alt={q.name} className="mx-auto h-32 object-contain" /><p className="text-sm break-words">{q.name}</p>{settings.qris.activeId === q.id ? <Badge s="CONFIRMED" /> : <button className={btn2} onClick={() => qrisSetActive(q.id)}>Set active</button>}<button className="block mx-auto text-xs underline mt-1" onClick={() => qrisRemove(q.id)}>Remove</button></div>)}{!settings.qris.items.length && <p className="text-sm text-neutral-500">No QRIS uploaded. Customers see the built-in DEMO placeholder.</p>}</div>
      <h3 className="font-semibold mt-4 text-sm">Payment instructions shown to customers</h3>
      <ol className="text-sm list-decimal pl-5"><li>Open any QRIS-enabled app (simulated).</li><li>Pay the exact total.</li><li>Upload the proof. Admin verifies manually within the deadline of {settings.deadlineMin} minutes.</li></ol>
    </section>
  );
}

export function CustomersPanel() {
  const d = useDb(), [sel, setSel] = useState(''), c = d.customers.find(x => x.id === sel);
  return (
    <section id="a-customers"><h2 className="font-bold mb-2">Customers</h2>
      <div className="grid gap-3 md:grid-cols-3"><div className="grid gap-2 content-start">{d.customers.map(x => <button key={x.id} aria-pressed={sel === x.id} className={`${card} text-left ${sel === x.id ? 'ring-2 ring-lime-400' : ''}`} onClick={() => setSel(x.id)}><b>{x.name}</b><div className="text-xs text-neutral-500">{x.email} · {d.bookings.filter(b => b.customerId === x.id).length} bookings</div></button>)}</div>
        <div className="md:col-span-2">{c ? <><p className="font-semibold mb-2">{c.name} · {c.email} · spent {idr(d.bookings.filter(b => b.customerId === c.id && b.payStatus === 'VERIFIED').reduce((s, b) => s + b.total, 0))}</p>{LIVE && <PasswordReset key={c.id} kind="customers" id={c.id} />}<BookingCards list={d.bookings.filter(b => b.customerId === c.id)} view="admin" /></> : <p className="text-sm text-neutral-500">Select a customer to view details and booking history.</p>}</div></div>
    </section>
  );
}
