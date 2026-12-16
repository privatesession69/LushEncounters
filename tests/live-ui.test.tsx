// End-to-end: the real React app in LIVE mode talking to a running local Worker.
// Run: LIVE_BASE=http://localhost:8787 npx vitest run --mode live tests/live-ui.test.tsx   (see LIVE_GUIDE.md)
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { call, refresh, signIn, signOut } from '../src/live';

const BASE = process.env.LIVE_BASE, realFetch = globalThis.fetch;
let sid = '';
const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const d = new Date(Date.now() + 12 * 864e5); while (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
const date = d.toISOString().slice(0, 10);

describe.skipIf(!BASE)('LIVE mode UI against the real API', () => {
  beforeAll(() => {
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const h = new Headers(init.headers); if (sid) h.set('cookie', `sid=${sid}`);
      const r = await realFetch(BASE + url, { ...init, headers: h });
      const sc = r.headers.getSetCookie?.()[0]; if (sc) sid = /sid=([a-f0-9]*)/.exec(sc)?.[1] ?? '';
      return r;
    });
  });
  afterEach(cleanup);
  afterAll(() => { vi.unstubAllGlobals(); });
  let tid = '', code = '';

  it('admin (from secrets) creates a trainer through the real API', async () => {
    expect(await signIn('admin@test.local', 'Adm1n-Test-Pass!')).toBeNull();
    const r = await call<{ id: string }>('POST', '/api/admin/trainers', { name: 'Raka Pratama', email: 'raka@ui.local', password: 'trainer-pass-1', bio: 'Strength coach with years of experience.', expertise: ['Muscle Building'], areas: ['Jakarta Selatan'], mode: 'Both', gyms: ['Fit Hub Kemang'] });
    expect(r.ok).toBe(true); tid = r.data.id;
    await signOut();
  });
  it('guest is sent to log in when booking, then lands back on the booking page after registering', async () => {
    await refresh(); at(`/book/${tid}`);
    expect(await screen.findByText('Login required')).toBeTruthy();
    cleanup(); await refresh();
    at(`/login?next=${encodeURIComponent('/book/' + tid)}`);
    fireEvent.click(screen.getByRole('button', { name: /Create an account/ }));
    type('Full name', 'Aulia Rahma'); type('Email', 'aulia@ui.local'); type(/^Password/, 'password123'); click('Register');
    expect(await screen.findByText('Book Raka Pratama')).toBeTruthy();
  });
  it('customer books through the UI with priority, sees the QRIS page, submits proof', async () => {
    at(`/book/${tid}`);
    fireEvent.click(await screen.findByText(/Long Session/)); click('Next');
    fireEvent.click(screen.getByText(/Priority \(\+25%\)/)); click('Next');
    type('Date', date);
    fireEvent.click(await screen.findByRole('button', { name: /^10:00$/, pressed: false })); click('Next');
    type('Address', 'Jl. Sudirman 10'); click('Next');
    expect(screen.getAllByText('Rp1.250.000').length).toBeGreaterThan(0);
    click(/Confirm booking/);
    expect(await screen.findByText('DEMO QRIS')).toBeTruthy();
    const mine = await call<{ code: string; total: number; status: string }[]>('GET', '/api/bookings');
    expect(mine.data[0]).toMatchObject({ total: 1250000, status: 'PENDING_PAYMENT' }); code = mine.data[0].code;
    fireEvent.change(screen.getByLabelText('Payment proof'), { target: { files: [new File(['x'], 'proof.pdf', { type: 'application/pdf' })] } });
    await waitFor(() => expect((screen.getByRole('button', { name: /Submit payment proof/ }) as HTMLButtonElement).disabled).toBe(false));
    click(/Submit payment proof/);
    expect(await screen.findByText(/Waiting for admin verification/)).toBeTruthy();
  });
  it('the taken slot is no longer offered to another customer', async () => {
    await signOut(); await call('POST', '/api/auth/register', { name: 'Bima', email: 'bima@ui.local', password: 'password123' }); await refresh();
    at(`/book/${tid}`);
    fireEvent.click(await screen.findByText(/Long Session/)); click('Next'); click('Next'); type('Date', date);
    await screen.findByRole('button', { name: /^13:00$/ });
    expect(screen.queryByRole('button', { name: /^10:00$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^11:00$/ })).toBeNull();
  });
  it('admin approves in the UI; customer and trainer see the result', async () => {
    await signOut(); expect(await signIn('admin@test.local', 'Adm1n-Test-Pass!')).toBeNull();
    at('/admin/dashboard');
    const queue = within(await screen.findByRole('heading', { name: /Payments to review \(1\)/ }).then(h => h.parentElement!));
    fireEvent.click(queue.getByRole('button', { name: 'Approve' }));
    await waitFor(async () => expect((await call<{ code: string; status: string }[]>('GET', '/api/bookings')).data.find(b => b.code === code)?.status).toBe('CONFIRMED'));
    cleanup(); await signOut(); expect(await signIn('raka@ui.local', 'trainer-pass-1')).toBeNull();
    at('/trainer/dashboard');
    expect((await screen.findAllByText(new RegExp(code))).length).toBeGreaterThan(0);
    expect(screen.queryByText('TELEGRAM DEMO NOTIFICATION')).toBeNull(); // the demo label only exists in demo mode
    expect(screen.queryByText('Reset demo data')).toBeNull();
  });
  it('trainer edits availability through the UI and it persists on the server', async () => {
    at('/trainer/dashboard');
    fireEvent.click(await screen.findByLabelText(/General availability/));
    await waitFor(async () => expect((await call<{ available: boolean }>('GET', `/api/trainers/${tid}`)).data.available).toBe(false));
  });
  it('trainer dashboard offers the real Telegram connection', async () => {
    at('/trainer/dashboard');
    expect(await screen.findByRole('button', { name: 'Connect Telegram' })).toBeTruthy();
  });
  it('customer role cannot open the admin dashboard', async () => {
    await signOut(); expect(await signIn('aulia@ui.local', 'password123')).toBeNull();
    at('/admin/dashboard');
    expect(await screen.findByText(/This area is for admin accounts/)).toBeTruthy();
  });
  it('customer changes password on the Account page and signs in with the new one', async () => {
    at('/account');
    type('Current password', 'password123'); type(/^New password/, 'new-password-9'); type('Confirm new password', 'new-password-9'); click('Change password');
    expect(await screen.findByText(/Password changed/)).toBeTruthy();
    cleanup(); await signOut();
    expect(await signIn('aulia@ui.local', 'password123')).not.toBeNull();
    expect(await signIn('aulia@ui.local', 'new-password-9')).toBeNull();
  });
});
