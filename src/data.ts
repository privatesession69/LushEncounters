import type { Area, Booking, BStatus, DB, PStatus, PkgId, Trainer } from './types';
import { quote } from './lib/pricing';
export const AREAS: Area[] = ['Jakarta Selatan', 'Jakarta Barat', 'Jakarta Timur', 'Jakarta Utara', 'Jakarta Pusat'];
const [S, B, T, U, P] = AREAS;
const r = (n: number) => Math.round(n / 10000) * 10000;
const tr = (id: string, name: string, expertise: string[], areas: Area[], mode: Trainer['mode'], gyms: string[], mult: number, bio: string, weekly = [1, 2, 3, 4, 5, 6], startHour = 7, endHour = 20, available = true): Trainer =>
  ({ id, name, bio, expertise, areas, mode, available, active: true, photo: '', gallery: [], blocked: [], gyms, weekly, startHour, endHour, prices: { short: r(750000 * mult), long: r(1000000 * mult), intense: r(1500000 * mult) } });
const trainers = (): Trainer[] => [
  tr('t1', 'Raka Pratama', ['Muscle Building', 'Strength'], [S, P], 'Both', ['Fit Hub Kemang', 'Celebrity Fitness Senayan City'], 1, 'Strength coach with 8 years of experience helping busy professionals build muscle safely.'),
  tr('t2', 'Dewi Anggraini', ['Yoga & Mobility', 'Weight Loss'], [S, T], 'Both', ['Yoga Loft Kebayoran'], 1.1, 'Yoga instructor focused on mobility, posture and sustainable weight loss.'),
  tr('t3', 'Bagas Wicaksono', ['Boxing & HIIT'], [B, P], 'Both', ['Gold Gym Kelapa Gading', 'Boxing Lab Tanah Abang'], 0.9, 'Former amateur boxer teaching fat-burning boxing and HIIT circuits.', [1, 3, 5, 6, 0], 6, 21),
  tr('t4', 'Sari Lestari', ['Weight Loss', 'Prenatal'], [U, B], 'Home only', [], 1.2, 'Certified prenatal and postnatal trainer. Home sessions only.'),
  tr('t5', 'Fajar Nugroho', ['Rehab & Senior Fitness'], [T, S], 'Both', ['Physio Move Cawang'], 1.3, 'Rehab-focused trainer working with injury recovery and senior clients.', [1, 2, 3, 4, 5]),
  tr('t6', 'Maya Putri', ['Yoga & Mobility'], [P, U], 'Gym only', ['Flow Studio Menteng'], 0.95, 'Vinyasa and mobility sessions in a calm studio setting.', [2, 4, 6, 0], 8, 19),
  tr('t7', 'Andi Saputra', ['Muscle Building', 'Boxing & HIIT'], [B, U], 'Both', ['Atlas Gym Puri Indah'], 1.05, 'Hypertrophy and conditioning for intermediate lifters.'),
  tr('t8', 'Rina Kusuma', ['Weight Loss', 'Rehab & Senior Fitness'], [T, P, S], 'Both', ['Fit Hub Cibubur', 'Studio Rina Matraman'], 1, 'Holistic trainer: nutrition basics plus low-impact training.'),
  tr('t9', 'Yoga Firmansyah', ['Strength', 'Muscle Building'], [S], 'Gym only', ['Fitness First Plaza Indonesia'], 1.4, 'Competitive powerlifter and coach. Currently fully booked.', [1, 2, 3, 4, 5], 7, 20, false),
  tr('t10', 'Nadia Rahmawati', ['Prenatal', 'Yoga & Mobility'], [S, B, P], 'Both', ['Mom & Me Studio Pondok Indah'], 1.15, 'Prenatal yoga and gentle strength for mothers-to-be.'),
];
const customers = () => [{ id: 'c1', name: 'Aulia Rahma', email: 'aulia@demo.id' }, { id: 'c2', name: 'Bima Santoso', email: 'bima@demo.id' }];
export function seed(): DB {
  const ts = trainers(), now = Date.now();
  const ds = (o: number) => { const d = new Date(); d.setDate(d.getDate() + o); return d.toLocaleDateString('sv-SE'); };
  const settings = { qris: { activeId: '', items: [] as { id: string; name: string; image: string }[] }, surcharge: 0.25, deadlineMin: 30, intervalMin: 30, packages: { short: { label: 'Short Session', hours: 1, price: 750000 }, long: { label: 'Long Session', hours: 3, price: 1000000 }, intense: { label: 'Intense', hours: 6, price: 1500000 } } };
  let n = 0;
  const mk = (cid: string, tid: string, pkg: PkgId, priority: boolean, off: number, hour: number, status: BStatus, pay: PStatus, deadlineMin: number, proof?: string): Booking => {
    const t = ts.find(x => x.id === tid)!, h = settings.packages[pkg].hours, q = quote(t, pkg, priority, settings.surcharge);
    return { id: 'b' + ++n, code: 'PTB-SEED0' + n, customerId: cid, trainerId: tid, pkg, priority, date: ds(off), start: hour * 60, end: (hour + h) * 60, slots: h * 2, location: t.gyms[0] ?? 'Jl. Demo No. 1, ' + t.areas[0], ...q, status, payStatus: pay, createdAt: now - 36e5, deadline: now + deadlineMin * 6e4, proof };
  };
  const bookings = [
    mk('c1', 't1', 'short', false, 2, 9, 'CONFIRMED', 'VERIFIED', -30, 'proof-1.jpg'),
    mk('c1', 't2', 'long', true, 3, 10, 'PAYMENT_SUBMITTED', 'SUBMITTED', 20, 'transfer.png'),
    mk('c2', 't1', 'short', false, 4, 14, 'PENDING_PAYMENT', 'UNPAID', 25),
    mk('c1', 't3', 'short', false, -5, 9, 'COMPLETED', 'VERIFIED', -9999, 'proof-4.jpg'),
    mk('c2', 't4', 'intense', true, -2, 8, 'CANCELLED', 'UNPAID', -9999),
    mk('c2', 't5', 'long', false, -1, 15, 'EXPIRED', 'UNPAID', -9999),
  ];
  const nt = (role: 'customer' | 'trainer' | 'admin', userId: string | undefined, event: DB['notifs'][0]['event'], text: string) => ({ id: 'n' + ++n, role, userId, event, text, at: now - n * 6e4 });
  return { trainers: ts, customers: customers(), bookings, settings, session: null, notifs: [
    nt('trainer', 't1', 'PAYMENT_VERIFIED', 'PTB-SEED01 payment verified. Session officially confirmed.'),
    nt('admin', undefined, 'PAYMENT_SUBMITTED', 'PTB-SEED02 submitted payment proof. Review required.'),
    nt('customer', 'c1', 'BOOKING_CONFIRMED', 'PTB-SEED01 is confirmed.'),
  ] };
}
