import type { PkgId, Trainer } from '../types';
export const idr = (n: number) => 'Rp' + n.toLocaleString('id-ID');
/** Single source of truth for price calculation (Priority = standard x (1 + surcharge)). */
export function quoteBase(base: number, priority: boolean, pct: number) {
  const surcharge = priority ? Math.round(base * pct) : 0;
  return { base, surcharge, total: base + surcharge };
}
export const quote = (t: Trainer, pkg: PkgId, priority: boolean, pct: number) => quoteBase(t.prices[pkg], priority, pct);
