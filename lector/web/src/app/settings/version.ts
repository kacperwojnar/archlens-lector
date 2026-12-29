import { Fresh } from 'archlens:fresh'
import { connected } from '../../shared/api'
import { go, place } from '../../shared/navigation'
import { settings } from '../../shared/settings/settings'
import { createStore } from '../../shared/store'
import { note } from '../../shared/ui/toast'

/* Which version runs, and the way to the newest one: fresh.js of archlens asks the server and says it in words. It counts here each time something is new. */
export const version = createStore(0)
export async function followVersion(): Promise<void> {
  const { local } = await connected()
  if (!local) return
  Fresh.start({
    lang: () => settings.get().lang, changed: () => version.set((n) => n + 1),
    tell: (says, name) => { if (place.get()?.v !== 'sets') note(says, name ? { label: name, run: () => { go({ v: 'sets', d: 'version' }); Fresh.act() } } : undefined) },
  })
}
