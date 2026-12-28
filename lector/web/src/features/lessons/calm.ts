import { useSyncExternalStore } from 'react'

const media = matchMedia('(prefers-reduced-motion: reduce)')
const listen = (f: () => void) => { media.addEventListener('change', f); return () => media.removeEventListener('change', f) }
/** Whether somebody wants no movement on the page. */
export const useCalm = (): boolean => useSyncExternalStore(listen, () => media.matches)
