import { connected } from '../shared/api'
import { go, place } from '../shared/navigation'

/** D may be pressed before it is known whether there is a server; without one there are no days. */
export function openDays(): void {
  void connected().then((it) => { if (it.local && place.get()?.v !== 'days') go({ v: 'days' }) })
}
