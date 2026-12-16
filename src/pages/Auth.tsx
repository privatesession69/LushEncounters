import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LIVE } from '../backend';
import { getDb, signIn, signUp } from '../live';
import { btn, btn2, card, input, wrap } from '../components';

export function Auth() {
  const [mode, setMode] = useState<'login' | 'register'>('login'), [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), nav = useNavigate(), [sp] = useSearchParams();
  if (!LIVE) return <div className={wrap}><p className={card}>Demo mode uses the DEMO account selector in the header.</p></div>;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    const e1 = mode === 'login' ? await signIn(email, password) : await signUp(name, email, password);
    setBusy(false);
    if (e1) { setErr(e1); return; }
    const next = sp.get('next'), role = getDb().session?.role;
    nav(next && next.startsWith('/') && !next.startsWith('//') ? next : role ? `/${role}/dashboard` : '/');
  };
  return (
    <div className={wrap}><form onSubmit={submit} className={`${card} max-w-md mx-auto grid gap-3`} noValidate>
      <h1 className="text-xl font-bold">{mode === 'login' ? 'Log in' : 'Create a customer account'}</h1>
      {mode === 'register' && <label className="text-sm">Full name<input className={input} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>}
      <label className="text-sm">Email<input type="email" className={input} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="text-sm">Password{mode === 'register' && <span className="text-neutral-500"> (at least 8 characters)</span>}<input type="password" className={input} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} /></label>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <button className={btn} disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Register'}</button>
      <button type="button" className={btn2} onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }}>{mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}</button>
      <p className="text-xs text-neutral-500">Trainer accounts are created by the administrator.</p>
    </form></div>
  );
}
