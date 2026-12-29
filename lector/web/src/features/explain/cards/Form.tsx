import { useEffect, useLayoutEffect, useRef } from 'react'
import { DeckForms, type Drawn } from 'lector:forms'
import { useLook } from '../../../shared/settings/look'
import { useSettings } from '../../../shared/settings/settings'
import { useTexts } from '../../../shared/texts'
import { isOldForm, OldForm } from './OldForms'
import { CARDS } from './texts'
import type { Block } from './types'

/** Forms that measure their own place; the others are made larger or smaller until the card is used. */
const OWN = new Set(['walk', 'pic', 'run', 'map', 'live', 'cycle', 'quad'])

/** One thing to look at or to try. drawn: called with the section when the form can do something by itself (a case that runs). */
export function Form({ b, fit = false, drawn }: { b: Block; fit?: boolean; drawn?: (s: Drawn | null) => void }) {
  const t = useTexts(CARDS), { lang } = useSettings(), look = useLook(), box = useRef<HTMLElement>(null), old = isOldForm(b), tell = useRef(drawn), text = JSON.stringify(b)
  useEffect(() => { tell.current = drawn })
  useLayoutEffect(() => {
    const s = box.current as Drawn | null
    if (!s || old) return
    s.replaceChildren()
    DeckForms.DRAW[b.block]?.(s, JSON.parse(text) as Block)
    tell.current?.(s)
    return () => tell.current?.(null)
  }, [b.block, text, old, lang, look])
  useEffect(() => {
    const s = box.current, room = s?.parentElement
    if (!s || !room || !fit || OWN.has(b.block)) return
    let was = ''
    const size = () => {
      const now = `${room.clientWidth}x${room.clientHeight}`
      if (!room.clientHeight || now === was) return
      was = now
      s.style.zoom = ''
      if (getComputedStyle(room).overflowY === 'visible') return
      for (const z of [1.34, 1.26, 1.18, 1.1, 1, 0.94, 0.88]) {
        s.style.zoom = String(z)
        if (room.scrollHeight <= room.clientHeight + 1 && s.scrollWidth <= s.clientWidth + 1) return
      }
      s.style.zoom = ''
    }
    const watch = new ResizeObserver(size)
    watch.observe(room)
    return () => watch.disconnect()
  }, [b.block, fit, text])
  /* .talk is the whole screen of a conversation */
  const name = `bk ${b.block === 'talk' ? 'says' : b.block}`, from = b.from ? <p className={`bk-from${b.from === 'memory' ? ' memory' : ''}`}>{t[`from_${b.from}` as 'from_talk']}</p> : null
  return old ? <section className={name} ref={box}><OldForm b={b} />{from}</section> : <><section key={lang} className={name} ref={box} />{from}</>
}
