// Whether the till can reach pos-service. The browser's navigator.onLine says only that a network is up, so every API
// call reports here too: a failed fetch marks the server unreachable, any answer marks it reachable again.
import { useSyncExternalStore } from 'react';

let reachable = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (next === reachable) return;
  reachable = next;
  listeners.forEach((listener) => listener());
}

export const markReachable = () => set(true);
export const markUnreachable = () => set(false);
export const isReachable = () => reachable;

if (typeof window !== 'undefined') {
  window.addEventListener('offline', markUnreachable);
  window.addEventListener('online', markReachable);
}

export function subscribeConnection(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True while the till can reach the server. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeConnection, isReachable, () => true);
}
