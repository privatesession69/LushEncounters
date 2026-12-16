import { useState, type FormEvent } from 'react';
import { LIVE, useDb } from '../backend';
import { changePassword } from '../live';
import { Login, btn, card, input, wrap } from '../components';

export function Account() {
  const d = useDb(), [cur, setCur] = useState(''), [nw, setNw] = useState(''), [cf, setCf] = useState(''), [msg, setMsg] = useState(''), [err, setErr] = useState('');
  if (!LIVE) return <div className={wrap}><p className={card}>Accounts are only available in the live version.</p></div>;
  if (!d.session) return <Login role="customer" />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setMsg(''); setErr('');
    if (nw.length < 8) { setErr('New password must be at least 8 characters'); return; }
    if (nw !== cf) { setErr('New password and confirmation do not match'); return; }
    const e1 = await changePassword(cur, nw);
    if (e1) { setErr(e1); return; }
    setMsg('Password changed. Your other devices were signed out.'); setCur(''); setNw(''); setCf('');
  };
  return (
    <div className={wrap}><form onSubmit={submit} className={`${card} max-w-md mx-auto grid gap-3`} noValidate>
      <h1 className="text-xl font-bold">My account</h1>
      <p className="text-sm text-neutral-600">{d.session.name} · {d.session.role}</p>
      <label className="text-sm">Current password<input type="password" autoComplete="current-password" className={input} value={cur} onChange={e => setCur(e.target.value)} /></label>
      <label className="text-sm">New password (at least 8 characters)<input type="password" autoComplete="new-password" className={input} value={nw} onChange={e => setNw(e.target.value)} /></label>
      <label className="text-sm">Confirm new password<input type="password" autoComplete="new-password" className={input} value={cf} onChange={e => setCf(e.target.value)} /></label>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      {msg && <p role="status" className="text-sm text-lime-800">{msg}</p>}
      <button className={btn}>Change password</button>
    </form></div>
  );
}
