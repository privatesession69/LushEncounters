/** Chooses the data layer at build time: demo (LocalStorage, default) or live (Worker API, `--mode live`). */
import { useEffect, useState } from 'react';
import * as demo from './services';
import * as live from './live';
import { useDb as useDemoDb } from './store';
import { freeStarts } from './lib/availability';
import type { PkgId, Trainer } from './types';

export const LIVE = import.meta.env.VITE_LIVE === '1';
type Actions = Pick<typeof demo, 'createBooking' | 'submitProof' | 'cancelBooking' | 'reviewPayment' | 'updateTrainer' | 'updateSettings' | 'addTrainer' | 'applyDefaultPrices' | 'setDefaultPrice' | 'qrisAdd' | 'qrisSetActive' | 'qrisRemove'>;
const m: Actions = LIVE ? live : demo;
export const { createBooking, submitProof, cancelBooking, reviewPayment, updateTrainer, updateSettings, addTrainer, applyDefaultPrices, setDefaultPrice, qrisAdd, qrisSetActive, qrisRemove } = m;
export { canCancel, login, resetDemo, expireStale } from './services';
export const useDb = LIVE ? live.useDb : useDemoDb;
export const useReady = LIVE ? live.useReady : () => true;

/** Free start times. Demo computes locally; live asks the server (customers cannot see other people's bookings). null = loading. */
export function useSlots(t: Trainer | undefined, pkg: PkgId, date: string): number[] | null {
  const d = useDb();
  const key = `${t?.id}|${pkg}|${date}`;
  const [res, setRes] = useState<{ key: string; slots: number[] } | null>(null);
  useEffect(() => {
    if (!LIVE || !t) return;
    let on = true;
    void live.fetchSlots(t.id, date, pkg).then(slots => { if (on) setRes({ key, slots }); });
    return () => { on = false; };
  }, [key, d.bookings]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return [];
  if (!LIVE) return freeStarts(t, d.bookings, date, d.settings.packages[pkg].hours, d.settings.intervalMin);
  return res?.key === key ? res.slots : null;
}
