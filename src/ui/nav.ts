import { useSyncExternalStore } from 'react';
/** Screens live in the hash, so the tablet's back button and gesture work. */
export const go = (to: string) => { location.hash = to; };
/** For an on-screen Back: the tablet's own back button must not return to the screen just left. */
export const goBack = (to: string) => { location.replace('#' + to); };
export const useRoute = () => useSyncExternalStore((f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, () => location.hash.replace(/^#\/?/, ''));
