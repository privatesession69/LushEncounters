import { useCallback, useEffect, useState } from 'react';
import { call } from '../live';
import { btn, btn2, card } from '../components';

type St = { enabled: boolean; linked: boolean };
const errOf = (d: unknown) => (d as { error?: string })?.error ?? 'Something went wrong';

/** Lets the signed-in trainer/admin connect their own Telegram chat (private chat with the bot). */
export function TelegramPanel() {
  const [st, setSt] = useState<St | null>(null), [link, setLink] = useState<{ url: string; code: string } | null>(null), [msg, setMsg] = useState('');
  const load = useCallback(async () => { const r = await call<St>('GET', '/api/telegram'); if (r.ok) setSt(r.data); }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!link || st?.linked) return; const i = setInterval(() => { void load(); }, 3000); return () => clearInterval(i); }, [link, st?.linked, load]);
  const connect = async () => { setMsg(''); const r = await call<{ url: string; code: string }>('POST', '/api/telegram/link'); if (r.ok) setLink(r.data); else setMsg(errOf(r.data)); };
  const test = async () => { const r = await call('POST', '/api/telegram/test'); setMsg(r.ok ? 'Test message sent. Check Telegram.' : errOf(r.data)); };
  const unlink = async () => { await call('POST', '/api/telegram/unlink'); setLink(null); setMsg('Telegram disconnected.'); await load(); };
  return (
    <div className={card}><h2 className="font-bold mb-1">Telegram notifications</h2>
      {!st ? <p className="text-sm text-neutral-500">Loading…</p> : !st.enabled ? <p className="text-sm text-neutral-600">Telegram is not set up on this site yet. The administrator needs to configure the bot first.</p>
        : st.linked ? <div className="grid gap-2"><p className="text-sm text-lime-800">Connected. New bookings, payments and cancellations are sent to your Telegram.</p><div className="flex flex-wrap gap-2"><button className={btn2} onClick={test}>Send test message</button><button className={btn2} onClick={unlink}>Disconnect</button></div></div>
        : <div className="grid gap-2"><p className="text-sm text-neutral-600">Get booking alerts in Telegram. Press the button, open the link, then press <b>Start</b> in Telegram.</p>
          {link ? <div className="grid gap-2"><a className={btn} href={link.url} target="_blank" rel="noreferrer">Open Telegram and press Start</a><p className="text-xs text-neutral-500">Link code {link.code}, valid for 15 minutes. This page updates when you are connected.</p></div> : <button className={btn} onClick={connect}>Connect Telegram</button>}</div>}
      {msg && <p role="status" className="text-sm mt-2">{msg}</p>}
    </div>
  );
}

/** Admin-only: shows bot/webhook health and registers the webhook for this site's https address. */
export function AdminTelegram() {
  const [s, setS] = useState<{ enabled: boolean; tokenValid?: boolean; bot?: string | null; error?: string | null; webhookUrl?: string; pending?: number; lastError?: string | null } | null>(null), [msg, setMsg] = useState('');
  const load = useCallback(async () => { const r = await call<NonNullable<typeof s>>('GET', '/api/admin/telegram/status'); if (r.ok) setS(r.data); }, []);
  useEffect(() => { void load(); }, [load]);
  const setup = async () => { setMsg(''); const r = await call<{ url: string }>('POST', '/api/admin/telegram/setup'); setMsg(r.ok ? `Webhook registered: ${r.data.url}` : errOf(r.data)); await load(); };
  return (
    <div className={card}><h2 className="font-bold mb-1">Telegram bot setup</h2>
      {!s ? <p className="text-sm text-neutral-500">Loading…</p> : !s.enabled ? <p className="text-sm text-neutral-600">Not configured. Add the secrets <code>TELEGRAM_BOT_TOKEN</code> and <code>TELEGRAM_WEBHOOK_SECRET</code> in Cloudflare, redeploy, then reload this page.</p>
        : <div className="grid gap-1 text-sm"><p>Bot token: <b>{s.tokenValid ? `valid (@${s.bot})` : `rejected by Telegram (${s.error ?? 'unknown'})`}</b></p>
          <p>Webhook: <b>{s.webhookUrl ? s.webhookUrl : 'not registered yet'}</b>{s.webhookUrl && !s.webhookUrl.startsWith(window.location.origin) && <span className="text-red-700"> (points to a different address than this site)</span>}</p>
          <p>Waiting updates: {s.pending ?? 0}{s.lastError && <span className="text-red-700"> · last Telegram error: {s.lastError}</span>}</p>
          <div className="flex gap-2 mt-1"><button className={btn} onClick={setup} disabled={!s.tokenValid}>Register webhook for this site</button><button className={btn2} onClick={load}>Refresh status</button></div></div>}
      {msg && <p role="status" className="text-sm mt-2 break-words">{msg}</p>}
    </div>
  );
}
