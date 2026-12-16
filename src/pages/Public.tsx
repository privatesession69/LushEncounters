import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Avatar, Badge, TrainerCard, btn, card, input, wrap } from '../components';
import { useDb } from '../backend';
import { AREAS } from '../data';
import { idr, quote } from '../lib/pricing';
import type { Area } from '../types';

export function Home() {
  const d = useDb(), feat = d.trainers.filter(t => t.active && t.available).slice(0, 3);
  return (
    <>
      <section className="bg-neutral-900 text-white"><div className={`${wrap} py-16`}>
        <h1 className="text-4xl sm:text-5xl font-extrabold max-w-2xl leading-tight">Book a personal trainer in <span className="text-lime-400">Jakarta</span>, in minutes.</h1>
        <p className="mt-4 text-neutral-300 max-w-xl">Pick your area, choose a verified trainer, and reserve your session with a clear price upfront.</p>
        <Link to="/trainers" className={`${btn} mt-6`}>Search Trainers</Link>
        <div className="mt-8"><p className="text-sm text-neutral-400 mb-2">Choose your service area</p><div className="flex flex-wrap gap-2">{AREAS.map(a => <Link key={a} to={`/trainers?area=${encodeURIComponent(a)}`} className="rounded-full border border-neutral-600 px-4 py-2 text-sm hover:bg-lime-400 hover:text-neutral-900 transition">{a}</Link>)}</div></div>
      </div></section>
      <section className={wrap}><h2 className="text-2xl font-bold mb-4">Featured trainers</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{feat.map(t => <TrainerCard key={t.id} t={t} />)}</div></section>
      <section className={wrap}><h2 className="text-2xl font-bold mb-4">Session packages</h2><div className="grid gap-4 sm:grid-cols-3">{Object.values(d.settings.packages).map(p => <div key={p.label} className={card}><h3 className="font-bold">{p.label}</h3><p className="text-sm text-neutral-500">{p.hours} hour{p.hours > 1 ? 's' : ''}</p><p className="text-2xl font-bold mt-2">{idr(p.price)}</p><p className="text-xs text-neutral-500">Default price. Each trainer sets their own rate.</p></div>)}</div></section>
      <section className={wrap}><h2 className="text-2xl font-bold mb-4">How it works</h2><div className="grid gap-4 sm:grid-cols-4">{['Choose area & trainer', 'Pick package, date and time', 'Pay via QRIS within the deadline', 'Admin verifies, session confirmed'].map((s, i) => <div key={s} className={card}><div className="text-lime-600 font-extrabold text-2xl">0{i + 1}</div><p className="text-sm mt-1">{s}</p></div>)}</div></section>
      <section className={wrap}><h2 className="text-2xl font-bold mb-4">Why book here</h2><div className="grid gap-4 sm:grid-cols-3">{['Transparent pricing, Priority Booking is just +' + Math.round(d.settings.surcharge * 100) + '%', 'Trainers matched to your Jakarta area', 'Home service or trainer gym, your choice'].map(s => <div key={s} className={card}>{s}</div>)}</div></section>
    </>
  );
}

export function Trainers() {
  const d = useDb(), [sp, setSp] = useSearchParams(), area = sp.get('area') ?? '';
  const [q, setQ] = useState(''), [exp, setExp] = useState(''), [av, setAv] = useState(false), [sort, setSort] = useState('asc');
  const exps = Array.from(new Set(d.trainers.flatMap(t => t.expertise))).sort();
  const list = d.trainers.filter(t => t.active && (!area || t.areas.includes(area as Area)) && (!exp || t.expertise.includes(exp)) && (!av || t.available) && t.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => (a.prices.short - b.prices.short) * (sort === 'asc' ? 1 : -1));
  return (
    <div className={wrap}><h1 className="text-2xl font-bold mb-4">Find a trainer</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 mb-6">
        <input className={input} placeholder="Search by name" aria-label="Search by name" value={q} onChange={e => setQ(e.target.value)} />
        <select className={input} aria-label="Area" value={area} onChange={e => setSp(e.target.value ? { area: e.target.value } : {})}><option value="">All areas</option>{AREAS.map(a => <option key={a}>{a}</option>)}</select>
        <select className={input} aria-label="Expertise" value={exp} onChange={e => setExp(e.target.value)}><option value="">All expertise</option>{exps.map(x => <option key={x}>{x}</option>)}</select>
        <select className={input} aria-label="Sort by price" value={sort} onChange={e => setSort(e.target.value)}><option value="asc">Price: low to high</option><option value="desc">Price: high to low</option></select>
        <label className="flex items-center gap-2 min-h-11"><input type="checkbox" checked={av} onChange={e => setAv(e.target.checked)} />Available only</label>
      </div>
      {list.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map(t => <TrainerCard key={t.id} t={t} />)}</div> : <p className={`${card} text-center text-neutral-500`}>No trainers match your filters.</p>}
    </div>
  );
}

export function Profile() {
  const { id } = useParams(), d = useDb(), t = d.trainers.find(x => x.id === id && x.active);
  if (!t) return <p className="p-8 text-center">Trainer not found.</p>;
  return (
    <div className={wrap}><div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2 grid gap-4">
        <div className={`${card} flex gap-4`}><Avatar name={t.name} src={t.photo} size={96} /><div><h1 className="text-2xl font-bold">{t.name}</h1><div className="my-1"><Badge s={t.available ? 'AVAILABLE' : 'UNAVAILABLE'} /></div><p className="text-sm text-neutral-600">{t.expertise.join(' · ')}</p></div></div>
        <div className={card}><h2 className="font-bold mb-1">About</h2><p className="text-sm">{t.bio}</p><p className="text-sm mt-3"><b>Service areas:</b> {t.areas.join(', ')}</p><p className="text-sm"><b>Service mode:</b> {t.mode}{t.gyms.length > 0 && ` · Gyms: ${t.gyms.join(', ')}`}</p></div>
        <div className={card}><h2 className="font-bold mb-2">Gallery</h2>{t.gallery.length ? <div className="grid grid-cols-3 gap-2">{t.gallery.map((g, i) => <img key={i} src={g} alt={`${t.name} gallery ${i + 1}`} className="aspect-square w-full rounded-xl object-cover" />)}</div> : <p className="text-sm text-neutral-500">No gallery photos yet.</p>}</div>
      </div>
      <aside className={`${card} h-fit lg:sticky lg:top-20`}><h2 className="font-bold mb-2">Session pricing</h2>
        {(Object.keys(d.settings.packages) as (keyof typeof d.settings.packages)[]).map(k => <div key={k} className="flex justify-between text-sm py-1.5 border-b border-neutral-100"><span>{d.settings.packages[k].label} ({d.settings.packages[k].hours}h)</span><b>{idr(t.prices[k])}</b></div>)}
        <p className="text-xs text-neutral-500 my-3">Priority Booking: +{Math.round(d.settings.surcharge * 100)}%, e.g. Short Session = {idr(quote(t, 'short', true, d.settings.surcharge).total)}.</p>
        {t.available ? <Link to={`/book/${t.id}`} className={`${btn} w-full`}>Book Now</Link> : <button className={`${btn} w-full`} disabled>Unavailable</button>}
      </aside>
    </div></div>
  );
}
