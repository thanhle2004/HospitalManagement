import { useSyncExternalStore } from 'react';
const subscribe = (callback: () => void) => { window.addEventListener('popstate', callback); return () => window.removeEventListener('popstate', callback); };
const snapshot = () => {
  const id = new URLSearchParams(window.location.search).get('run');
  return id && /^[0-9a-f-]{36}$/.test(id) ? id : null;
};
export const useRunLocation = () => useSyncExternalStore(subscribe, snapshot, () => null);
const subscribeNetwork = (callback: () => void) => {
  window.addEventListener('online', callback); window.addEventListener('offline', callback);
  return () => { window.removeEventListener('online', callback); window.removeEventListener('offline', callback); };
};
export const useBrowserOnline = () => useSyncExternalStore(subscribeNetwork, () => navigator.onLine, () => true);
export function setRunLocation(id: string) {
  const url = new URL(window.location.href); url.searchParams.set('run', id);
  window.history.replaceState(null, '', url); window.dispatchEvent(new Event('popstate'));
}
