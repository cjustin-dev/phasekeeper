import { useSyncExternalStore } from 'react';
/** Screens live in the hash, so the tablet's back button and gesture work. */
export const go = (to: string) => { location.hash = to; };
export const useRoute = () => useSyncExternalStore((f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, () => location.hash.replace(/^#\/?/, ''));
