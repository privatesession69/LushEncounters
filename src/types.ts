export type Area = 'Jakarta Selatan' | 'Jakarta Barat' | 'Jakarta Timur' | 'Jakarta Utara' | 'Jakarta Pusat';
export type PkgId = 'short' | 'long' | 'intense';
export type Role = 'customer' | 'trainer' | 'admin';
export type BStatus = 'PENDING_PAYMENT' | 'PAYMENT_SUBMITTED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';
export type PStatus = 'UNPAID' | 'SUBMITTED' | 'VERIFIED' | 'REJECTED' | 'REFUNDED';
export type NotifEvent = 'BOOKING_CREATED' | 'PAYMENT_SUBMITTED' | 'PAYMENT_VERIFIED' | 'PAYMENT_REJECTED' | 'BOOKING_CONFIRMED' | 'BOOKING_CANCELLED' | 'BOOKING_EXPIRED';
export interface Trainer { id: string; name: string; bio: string; expertise: string[]; areas: Area[]; mode: 'Both' | 'Home only' | 'Gym only'; available: boolean; active: boolean; photo: string; gallery: string[]; blocked: string[]; gyms: string[]; prices: Record<PkgId, number>; weekly: number[]; startHour: number; endHour: number }
export interface Customer { id: string; name: string; email: string }
export interface Booking { id: string; code: string; customerId: string; trainerId: string; pkg: PkgId; priority: boolean; date: string; start: number; end: number; slots: number; location: string; base: number; surcharge: number; total: number; status: BStatus; payStatus: PStatus; createdAt: number; deadline: number; proof?: string; proofImg?: string; customerName?: string; trainerName?: string; note?: string }
export interface Notif { id: string; role: Role; userId?: string; event: NotifEvent; text: string; at: number }
export interface Settings { qris: { activeId: string; items: { id: string; name: string; image: string }[] }; surcharge: number; deadlineMin: number; intervalMin: number; packages: Record<PkgId, { label: string; hours: number; price: number }> }
export interface Session { role: Role; userId: string; name?: string }
export interface DB { trainers: Trainer[]; customers: Customer[]; bookings: Booking[]; notifs: Notif[]; settings: Settings; session: Session | null }
