import { useEffect, useRef } from 'react'
import { Mind, type MindMap } from '../../shared/engines'
import { useKeys } from '../../shared/keys'
import { askInNew } from '../../shared/newText'
import { useLook } from '../../shared/settings/look'
import { settings, useSettings } from '../../shared/settings/settings'
import { hush, say } from '../../shared/voice'
import { DaySheet } from './DaySheet'
import { days, placeCards, seeThought, type DaysState } from './store'
import { thoughtsOf, tiedTo } from './thoughts'
import type { DayMap } from './types'

/** Which parts of the map the sheet covers: its right side, or on a phone its lower one. */
function covered(sheet: HTMLElement): { right?: number; bottom?: number } {
  const s = sheet.getBoundingClientRect(), all = sheet.parentElement!.getBoundingClientRect()
  return s.width > all.width * 0.8 ? { bottom: s.height } : { right: s.width + 14, bottom: 56 }
}

/** The map of a day, drawn by mind.js, which archlens uses as well. React gives it the thoughts and hears what was done to them. */
export function DayMapView({ map, s }: { map: DayMap; s: DaysState }) {
  const { lang } = useSettings(), look = useLook(), busy = s.job?.day === s.on
  const host = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), mind = useRef<MindMap | null>(null)
  const shown = useRef({ of: '', see: '' })

  useEffect(() => {
    const open = (id: string) => {
      const part = id.startsWith('in:')
      seeThought(part || id === 'day' || id === days.get().see ? '' : id)
      if (part) mind.current?.select(id)
    }
    const it = Mind.mount(host.current!, {
      lang: () => settings.get().lang, whole: true, open, grow: (slip) => askInNew(slip.q ?? slip.title),
      placed: (at) => placeCards(at, false), moved: (at) => placeCards(at, true),
      speak: async (text, alive) => (await say(text)) && alive(), hush,
    })
    mind.current = it
    shown.current = { of: '', see: '' }
    return () => { it.destroy(); mind.current = null }
  }, [lang]) // its own words are set once

  const of = s.on + (busy ? String(s.job?.startedAt) : map.made ?? ''), see = s.see
  useEffect(() => {
    const it = mind.current, was = shown.current
    if (!it) return
    if (was.of !== of) it.forget()
    it.set(thoughtsOf(map, s.on, see, busy))
    if (was.see !== see) {
      const at = map.thoughts.find((x) => x.id === see)
      if (at && sheet.current) void it.frame([at.id, ...(at.of ?? []), ...tiedTo(map, at.id)], covered(sheet.current))
      else void it.fit()
    }
    shown.current = { of, see }
  }, [map, s.on, see, busy, of, lang, look])

  useKeys((e) => {
    if ((e.key === ' ' || e.key === 'Enter') && e.target instanceof HTMLButtonElement) return false
    if (e.key === 'Escape' && see) { seeThought(''); return true }
    return e.key !== '/' && (mind.current?.key(e) ?? false) // that key looks for a conversation, everywhere
  })

  return (
    <div className="dy-map">
      <div className="dy-mind" ref={host} />
      <DaySheet ref={sheet} map={map} view={s.day} at={map.thoughts.find((x) => x.id === see)} onSee={seeThought} />
    </div>
  )
}
