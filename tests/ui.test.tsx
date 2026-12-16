import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../src/lib/image', () => ({ readImage: async (f: File) => { if (!f.type.startsWith('image/')) throw new Error('x'); return 'data:image/png;base64,AAAA'; } }));
import App from '../src/App';
import { getDb } from '../src/store';
import { login, resetDemo } from '../src/services';

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
beforeEach(() => { resetDemo(); login(null); });
afterEach(cleanup);
const click = (name: string | RegExp, role = 'button') => fireEvent.click(screen.getByRole(role, { name }));
const future = () => { const d = new Date(); d.setDate(d.getDate() + 10); while (d.getDay() === 0) d.setDate(d.getDate() + 1); return d.toLocaleDateString('sv-SE'); };

describe('demo selector', () => {
  it('opens the matching dashboard when a role is chosen from the home page', () => {
    at('/');
    fireEvent.change(screen.getByLabelText('Demo account selector'), { target: { value: 'trainer' } });
    expect(screen.getByText('Upcoming schedule')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Demo account selector'), { target: { value: 'admin' } });
    expect(screen.getByText('Payments to review (1)')).toBeTruthy();
  });
});

describe('public', () => {
  it('home and trainer filters work', () => {
    at('/'); expect(screen.getByText(/Book a personal trainer/)).toBeTruthy();
    cleanup(); at('/trainers?area=Jakarta%20Selatan');
    expect(screen.getByText('Raka Pratama')).toBeTruthy(); expect(screen.queryByText('Bagas Wicaksono')).toBeNull();
    fireEvent.change(screen.getByLabelText('Search by name'), { target: { value: 'nadia' } });
    expect(screen.queryByText('Raka Pratama')).toBeNull();
  });
  it('unavailable trainer cannot be booked', () => { at('/trainers/t9'); expect((screen.getByRole('button', { name: 'Unavailable' }) as HTMLButtonElement).disabled).toBe(true); });
  it('booking requires login', () => { at('/book/t1'); expect(screen.getByText('Login required')).toBeTruthy(); });
});

describe('end to end', () => {
  it('customer books with priority, pays, admin approves, trainer sees notification', async () => {
    login('customer'); at('/book/t1');
    fireEvent.click(screen.getByText(/Long Session/)); click('Next');
    fireEvent.click(screen.getByText(/Priority \(\+25%\)/)); expect(screen.getAllByText(/Rp1\.250\.000/).length).toBeGreaterThan(0); click('Next');
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: future() } }); click(/^10:00$/); click('Next');
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'Jl. Sudirman 10' } }); click('Next');
    expect(screen.getAllByText('Rp1.250.000').length).toBeGreaterThan(0);
    click(/Confirm booking/);
    expect(await screen.findByText('DEMO QRIS')).toBeTruthy();
    const b = getDb().bookings[0]; const code = b.code; expect(b.status).toBe('PENDING_PAYMENT'); expect(b.total).toBe(1250000);
    fireEvent.change(screen.getByLabelText('Payment proof'), { target: { files: [new File(['x'], 'proof.png', { type: 'image/png' })] } });
    await waitFor(() => expect((screen.getByRole('button', { name: /Submit payment proof/ }) as HTMLButtonElement).disabled).toBe(false));
    click(/Submit payment proof/); expect(getDb().bookings[0].status).toBe('PAYMENT_SUBMITTED');
    cleanup(); login('admin'); at('/admin/dashboard'); const card = within(document.getElementById('a-payments')!).getByText(code).parentElement!; fireEvent.click(within(card).getByRole('button', { name: 'Approve' }));
    expect(getDb().bookings.find(x => x.code === code)).toMatchObject({ status: 'CONFIRMED', payStatus: 'VERIFIED' });
    cleanup(); login('trainer'); at('/trainer/dashboard');
    expect(screen.getAllByText('TELEGRAM DEMO NOTIFICATION').length).toBeGreaterThan(0);
    expect(screen.getAllByText(new RegExp(b.code)).length).toBeGreaterThan(0);
  });
  it('slot taken by someone else is rejected at the final step', async () => {
    login('customer'); at('/book/t1'); click('Next'); click('Next');
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: future() } }); click(/^09:00$/); click('Next');
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'Jl. Sudirman 10' } }); click('Next');
    const t = getDb().trainers[0]; // simulate a competing booking made meanwhile
    getDb().bookings.unshift({ ...getDb().bookings[0], id: 'zz', code: 'PTB-ZZ', trainerId: t.id, date: future(), start: 540, end: 600, status: 'CONFIRMED' });
    click(/Confirm booking/); expect((await screen.findByRole('alert')).textContent).toMatch(/no longer available/);
  });
});

describe('trainer and admin management', () => {
  it('gallery is capped at 3 photos', async () => {
    login('trainer'); at('/trainer/dashboard');
    const files = Array.from({ length: 5 }, (_, i) => new File(['x'], `p${i}.png`, { type: 'image/png' }));
    fireEvent.change(screen.getByLabelText('Add gallery photos'), { target: { files } });
    await waitFor(() => expect(getDb().trainers[0].gallery.length).toBe(3));
    expect(await screen.findByText(/limited to 3 photos/)).toBeTruthy();
  });
  it('profile form validates and saves', async () => {
    login('trainer'); at('/trainer/dashboard');
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ra' } }); click('Save profile');
    expect(await screen.findByText(/at least 3 characters/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Raka P.' } }); click('Save profile');
    await waitFor(() => expect(getDb().trainers[0].name).toBe('Raka P.'));
  });
  it('blocked date removes slots', () => {
    login('trainer'); at('/trainer/dashboard'); const d = future();
    fireEvent.change(screen.getByLabelText('Date to block'), { target: { value: d } }); click('Block');
    expect(getDb().trainers[0].blocked).toContain(d);
  });
  it('admin can add trainer, edit price, and add QRIS used on payment page', async () => {
    login('admin'); at('/admin/dashboard');
    fireEvent.change(screen.getByLabelText('New trainer name'), { target: { value: 'Tester Baru' } }); click('Add trainer');
    expect(getDb().trainers.at(-1)!.name).toBe('Tester Baru');
    fireEvent.change(screen.getAllByLabelText(/Short Session/)[0], { target: { value: '800000' } });
    expect(getDb().trainers[0].prices.short).toBe(800000);
    fireEvent.change(screen.getByLabelText('Upload QRIS placeholder'), { target: { files: [new File(['x'], 'q.png', { type: 'image/png' })] } });
    await waitFor(() => expect(getDb().settings.qris.items.length).toBe(1));
    expect(screen.getByRole('heading', { name: 'Customers' })).toBeTruthy();
  });
});
