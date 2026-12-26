import { useEffect, useState } from 'react'
import { DaysPage } from '../features/days'
import { connected, useHost } from '../shared/api'
import { listenToKeys } from '../shared/keys'
import { go, place, usePlace, type Place } from '../shared/navigation'
import { choose, settings, useSettings } from '../shared/settings/settings'
import { textsNow, useTexts } from '../shared/texts'
import { COMMON } from '../shared/texts/common'
import { ExportWindow } from '../shared/ui/ExportWindow'
import { Icon } from '../shared/ui/Icon'
import { note } from '../shared/ui/toast'
import { Toast } from '../shared/ui/Toast'
import { LaterPage } from './LaterPage'
import { openDays } from './open'
import { Rail } from './Rail'
import { SettingsPage } from './SettingsPage'

function placeKey(e: KeyboardEvent): boolean {
  const key = e.key.toLowerCase()
  if (key === 'n') go({ v: 'new' })
  else if (key === 'p') go({ v: 'trees' })
  else if (key === 'd') openDays()
  else if (key === ',') go({ v: 'sets' })
  else if (key === 'm') {
    const on = !settings.get().sound, t = textsNow(COMMON)
    choose('sound', on)
    note(on ? t.soundOn : t.soundOff)
  } else if (key === 'escape' && place.get()?.v !== 'chats') go({ v: 'chats' })
  else return false
  return true
}

function Page({ at }: { at: Place }) {
  const here = useHost()
  if (at.v === 'sets') return <SettingsPage />
  if (at.v === 'days' && here?.local) return <DaysPage day={at.d ?? ''} />
  return here ? <LaterPage view={at.v} /> : null
}

export function App() {
  const at = usePlace(), { lang } = useSettings(), t = useTexts(COMMON)
  const [drawer, setDrawer] = useState(false)

  useEffect(() => { document.documentElement.lang = lang }, [lang])
  useEffect(() => { void connected().then((it) => { if (!place.get()) go({ v: it.local ? 'days' : 'sets' }, true) }) }, [])
  useEffect(() => listenToKeys((e) => {
    if (e.key === 'Escape' && drawer) { setDrawer(false); return true }
    const used = placeKey(e)
    if (used) setDrawer(false)
    return used
  }), [drawer])

  return (
    <div className={drawer ? 'app drawer' : 'app'} onPointerDown={(e) => { if (drawer && !(e.target as Element).closest('#side,#menuB')) setDrawer(false) }}>
      <Rail at={at?.v} drawer={drawer} setDrawer={setDrawer} />
      <header className="mob">
        <button type="button" className="q" id="menuB" title={t.menu} aria-label={t.menu} onClick={() => setDrawer(!drawer)}><Icon name="menu" /></button>
        <span className="sd-logo"><i /><span>Lector</span></span>
        <button type="button" className="q" title={`${t.fresh} (N)`} aria-label={t.fresh} onClick={() => go({ v: 'new' })}><Icon name="plus" /></button>
      </header>
      <main key={at?.v} data-view={at?.v}>{at && <Page at={at} />}</main>
      <ExportWindow />
      <Toast />
    </div>
  )
}
