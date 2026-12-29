import { useEffect, useRef, useState, type FormEvent } from 'react'
import { md, mdGuess, type Aimed } from 'lector:texts'
import { Shot } from '../../../shared/engines'
import { speakInto } from '../../../shared/dictation'
import { useKeys } from '../../../shared/keys'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { Icon } from '../../../shared/ui/Icon'
import { Mic } from '../../../shared/ui/Mic'
import { Answer } from '../Answer'
import { places } from '../live'
import { overCards } from '../shots'
import { aimed, mendWhole, refresh } from '../cards/again'
import { stopReading, toggleReading } from '../cards/aloud'
import { useMarker } from '../cards/marker'
import { cardsOf, faceOf, homeOf, making } from '../cards/nodes'
import type { Panel } from '../cards/player'
import { coded } from '../cards/Text'
import type { DeckNode } from '../cards/types'
import { isStale } from '../cards/versions'
import { askHere, mendHere } from './edit'
import { cardNow } from './state'
import { READ } from './texts'

/** One line for everything: a question is answered under the part that they are reading, a remark changes that part or all of it. Which of them
 *  it is shows as soon as something is typed, and can be corrected there. */
export function Ask({ p, n }: { p: Panel; n: DeckNode }) {
  const t = useTexts(READ), field = useRef<HTMLTextAreaElement>(null), [typed, setTyped] = useState(''), held = useStore(aimed), c = cardNow(n)
  const { button, bar, marker } = useMarker((q) => askHere(n, q)), over = overCards(homeOf(n.id))
  useStore(places)
  const own = cardsOf(n).cards.filter((x) => !x.re), no = c ? own.findIndex((x) => x.id === (c.re || c.id)) + 1 : 0, spot = !!c && !making.has(n.id)
  const aim = (q: string): Aimed => (held && (held !== 'piece' || spot) ? held : mdGuess(q, spot, 'wo')), now = aim(typed)
  useEffect(() => { if (field.current) Shot.grows(field.current); return () => aimed.set('') }, [])
  useKeys((e) => {
    if (e.key === 'Escape' && marker.current?.on) { marker.current.clear(); return true }
    if (e.key === ' ' && !(e.target as Element).closest('button,a,summary')) { toggleReading(); return true }
    if (e.key.toLowerCase() === 'v') { if (field.current) speakInto(field.current); return true }
    if (e.key.toLowerCase() !== 'q') return false
    field.current?.focus()
    return true
  })
  const send = (e: FormEvent) => {
    e.preventDefault()
    const f = field.current, q0 = f?.value.trim() ?? '', q = marker.current?.take(q0) ?? q0
    if (!f || !q) return
    const how = aim(q0)
    if (making.has(n.id) && how === 'piece') return
    f.value = ''
    setTyped('')
    aimed.set('')
    stopReading()
    if (how === 'ask') askHere(n, q)
    else if (how === 'piece' && c) mendHere(n, c, q)
    else mendWhole(p.s, n, q, c ? faceOf(n, c).h : '')
  }
  const kinds: Aimed[] = spot ? ['ask', 'piece', 'whole'] : ['ask', 'whole']
  return (
    <div className="wo-foot rd-foot">
      {over && <div className="wo-near" id="woNear"><Answer key={over.id} id={over.id} /></div>}
      {isStale(p.s, n) && <button type="button" className="rd-go more" title={md('staleT')} onClick={() => refresh(p.s, n)}>↻ {md('fresh')}</button>}
      {typed && <div className="rd-aim" id="woAim" role="group" aria-label={md('what')}>
        {kinds.map((k) => <button key={k} type="button" title={md(`${k}T`)} aria-pressed={k === now} onClick={() => { aimed.set(k); field.current?.focus({ preventScroll: true }) }}>{t[`aim_${k}`](no)}</button>)}
        {c && now !== 'whole' && <span>{coded(faceOf(n, c).h)}</span>}
      </div>}
      <div className="wo-marks" ref={bar} />
      <form className="wo-ask" id="woAsk" onSubmit={send}>
        <span className="wo-mark" ref={button} />
        <textarea id="woQ" ref={field} rows={1} placeholder={innerWidth < 700 ? t.askS : no ? t.askAt(no) : t.askAll} aria-label={t.askAll} onInput={(e) => setTyped(e.currentTarget.value.trim())} />
        <Mic field={field} />
        <button className="btn" id="woQgo" aria-label={t.send} title={t.send}><Icon name="up" /></button>
      </form>
    </div>
  )
}
