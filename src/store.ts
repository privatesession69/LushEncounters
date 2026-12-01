import { useSyncExternalStore } from 'react';
import type { DB } from './types';
import { seed } from './data';
const KEY = 'ptb.v2';
function load(): DB {
  try { const r = localStorage.getItem(KEY); if (r) return JSON.parse(r) as DB; } catch { /* corrupt or blocked storage: fall back to seed */ }
  return seed();
}
let db: DB = load();
const subs = new Set<() => void>();
export const getDb = () => db;
export function replace(next: DB) {
  db = next;
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage full or blocked */ }
  subs.forEach(f => f());
}
export function commit(fn: (d: DB) => void) { const n = structuredClone(db); fn(n); replace(n); }
export const useDb = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, getDb);
