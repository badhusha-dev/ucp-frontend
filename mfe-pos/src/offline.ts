// Offline mode: what the till keeps on this device so it can keep selling when the network or the server drops.
//  - the last start-up data (me: settings, shift, registers), so the till opens after a page refresh while offline
//  - the products seen recently, so they can be searched and priced
//  - the sales rung up offline, sent to the server (oldest first) as soon as it can be reached
// Nothing secret is stored: no tokens, no card numbers (only the last 4 digits the cashier typed).
import { useSyncExternalStore } from 'react';
import { PosApiError, posApi, type Me, type SaleRequest } from './api';
import { syncOutcome, type CatalogItem, type OfflineSale } from './posModel';

const ME_KEY = 'ucp.pos.lastMe';
const queueKey = (tenantId: string) => `ucp.pos.offlineQueue.${tenantId}`;
const catalogKey = (tenantId: string) => `ucp.pos.catalog.${tenantId}`;
const MAX_PRODUCTS = 1000;

function read<T>(key: string, fallback: T): T {
  try {
    const text = localStorage.getItem(key);
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;   // storage full or blocked: the till still works online
  }
}

// ---- Start-up data and products -----------------------------------------------------------------------------------

export function cacheMe(me: Me) { write(ME_KEY, me); }
export function cachedMe(): Me | null { return read<Me | null>(ME_KEY, null); }

export function cacheProducts(tenantId: string, items: CatalogItem[]) {
  if (items.length === 0) return;
  const current = read<CatalogItem[]>(catalogKey(tenantId), []);
  const byId = new Map(current.map((item) => [item.id, item]));
  for (const item of items) { byId.delete(item.id); byId.set(item.id, item); }   // most recent last
  write(catalogKey(tenantId), [...byId.values()].slice(-MAX_PRODUCTS));
}

export function cachedProducts(tenantId: string): CatalogItem[] {
  return read<CatalogItem[]>(catalogKey(tenantId), []).slice().reverse();
}

// ---- Offline sales queue ---------------------------------------------------------------------------------------

const listeners = new Set<() => void>();
const snapshots = new Map<string, { text: string; value: OfflineSale[] }>();
const emit = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  // Another tab of the same till changed the queue.
  window.addEventListener('storage', (event) => { if (event.key?.startsWith('ucp.pos.offlineQueue.')) emit(); });
}

export function readQueue(tenantId: string): OfflineSale[] {
  return read<OfflineSale[]>(queueKey(tenantId), []);
}

function writeQueue(tenantId: string, queue: OfflineSale[]): boolean {
  const ok = write(queueKey(tenantId), queue);
  emit();
  return ok;
}

/** Saves a sale rung up offline. False when the device storage is full (the sale was not kept). */
export function enqueueSale(tenantId: string, entry: OfflineSale): boolean {
  const queue = readQueue(tenantId).filter((q) => q.key !== entry.key);
  queue.push(entry);
  return writeQueue(tenantId, queue);
}

export function updateQueued(tenantId: string, key: string, patch: Partial<OfflineSale>) {
  writeQueue(tenantId, readQueue(tenantId).map((q) => (q.key === key ? { ...q, ...patch } : q)));
}

export function removeQueued(tenantId: string, key: string) {
  writeQueue(tenantId, readQueue(tenantId).filter((q) => q.key !== key));
}

/** The queue, re-rendering when it changes (in this tab or another). */
export function useOfflineQueue(tenantId: string | undefined): OfflineSale[] {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    () => {
      if (!tenantId) return EMPTY;
      let text = '[]';
      try { text = localStorage.getItem(queueKey(tenantId)) ?? '[]'; } catch { /* blocked */ }
      const cached = snapshots.get(tenantId);
      if (cached && cached.text === text) return cached.value;
      let value: OfflineSale[] = [];
      try { value = JSON.parse(text) as OfflineSale[]; } catch { value = []; }
      snapshots.set(tenantId, { text, value });
      return value;
    },
    () => EMPTY,
  );
}
const EMPTY: OfflineSale[] = [];

let syncing = false;

/**
 * Sends waiting sales to the server, oldest first. Stops at the first sign the server is still unreachable; a sale the
 * server refuses (for example prices changed) is kept as FAILED for a manager to retry or discard.
 */
export async function syncOfflineSales(tenantId: string): Promise<{ synced: number; failed: number }> {
  if (syncing) return { synced: 0, failed: 0 };
  syncing = true;
  let synced = 0, failed = 0;
  try {
    for (const entry of readQueue(tenantId).filter((q) => q.status === 'PENDING')) {
      try {
        await posApi.sell(entry.request as unknown as SaleRequest);
        removeQueued(tenantId, entry.key);
        synced++;
      } catch (cause) {
        const status = cause instanceof PosApiError ? cause.status : 0;
        const body = cause instanceof PosApiError ? cause.body : null;
        const outcome = syncOutcome(status, body);
        if (outcome === 'retry' || outcome === 'stop') {
          updateQueued(tenantId, entry.key, { attempts: entry.attempts + 1 });
          break;
        }
        const priceChanged = body && typeof body === 'object' && (body as { code?: string }).code === 'PRICE_CHANGED';
        updateQueued(tenantId, entry.key, { status: 'FAILED', attempts: entry.attempts + 1,
          error: cause instanceof Error ? cause.message : 'The server refused this sale.',
          currentTotal: priceChanged ? Number((body as { currentTotal?: number }).currentTotal) : undefined });
        failed++;
      }
    }
  } finally {
    syncing = false;
  }
  return { synced, failed };
}

/** Sends a refused sale again (for example after a price was put back). */
export function retryQueued(tenantId: string, key: string) {
  updateQueued(tenantId, key, { status: 'PENDING', error: undefined, currentTotal: undefined });
}
