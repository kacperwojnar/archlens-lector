import { useEffect, useRef, type FormEvent } from 'react'
import { md } from 'lector:texts'
import { Shot } from '../../../shared/engines'
import { speakInto } from '../../../shared/dictation'
import { useKeys } from '../../../shared/keys'
import { useTexts } from '../../../shared/texts'
import { Mic } from '../../../shared/ui/Mic'
import { short } from '../../../shared/words'
import { stopReading, toggleReading } from '../cards/aloud'
import { Clear } from '../cards/Clear'
import { Controls } from '../cards/Controls'
import { making, nodeOf, turnOfNode } from '../cards/nodes'
import { kidsOf, openNode, type Panel } from '../cards/player'
import { CARDS } from '../cards/texts'
import type { CardStop, DeckNode } from '../cards/types'
import { isStale } from '../cards/versions'
import { Answer } from '../Answer'
import { places } from '../live'
import { explain, overCards } from '../shots'
import { EXPLAIN } from '../texts'
import { useStore } from '../../../shared/store'
import { drawAnew, drawOnMap } from './draw'
import { homeOn, isTemp, lookOf } from './look'
import { CODEMAP } from './texts'

/** Under the map: its steps, what has grown from here, and a question about these places. */
export function MapFoot({ p, n, list }: { p: Panel; n: DeckNode; list: CardStop[] }) {
  const t = useTexts(CODEMAP), cards = useTexts(CARDS), shot = useTexts(EXPLAIN), field = useRef<HTMLTextAreaElement>(null), { s } = p, busy = making.has(n.id), kept = !isTemp(n)
  useStore(places)
  const over = overCards(homeOn(s, n))
  useEffect(() => { if (field.current) Shot.grows(field.current) }, [])
  useKeys((e) => {
    const key = e.key.toLowerCase()
    if (key === ' ' && list.length && !(e.target as Element).closest('button,a')) { toggleReading(); return true }
    if (key === 'v') { if (field.current) speakInto(field.current); return true }
    if (key !== 'q') return false
    field.current?.focus()
    return true
  })
  const ask = (q: string) => { stopReading(); drawOnMap({ q, parent: homeOn(s, n), start: n.d ? lookOf(n).lens ?? n.id : '', turn: turnOfNode(s, n) }) }
  const send = (e: FormEvent) => {
    e.preventDefault()
    const f = field.current, q = f?.value.trim()
    if (!f || !q) return
    f.value = ''
    ask(q)
  }
  const concretes = () => { const f = field.current, q = f?.value.trim() ?? ''; if (f) f.value = ''; stopReading(); explain({ q, node: homeOn(s, n), turn: turnOfNode(s, n),
    want: 'real' }) }
  const kids = kept ? kidsOf(s, n.id) : [], up = nodeOf(s, n.parent), end = p.i + 1 >= list.length
  return (
    <div className="wo-foot">
      {over && <div className="wo-near" id="woNear"><Answer key={over.id} id={over.id} /></div>}
      {list.length > 0 && <Controls p={p} n={n} list={list} />}
      <div className="wo-next" id="woNext">
        {kept && !busy && isStale(s, n) && <button type="button" className="more" title={md('staleT')} onClick={() => drawAnew(s, n)}>↻ {md('fresh')}</button>}
        {(up?.world || !!up?.d) && <button type="button" className="up" onClick={() => openNode(up.id)}>↑ {up.id === s.tree.doc.rootId ? cards.rootH : short(up.title,
          60)}</button>}
        {kept && !busy && n.d != null && (end || !!n.mark) && <Clear p={p} n={n} />}
        {(n.world?.next ?? []).filter((q) => !kids.some((x) => x.label === q)).map((q) => <button key={q} type="button" className="ask" onClick={() => ask(q)}>{q}</button>)}
        {kids.map((x) => <button key={x.id} type="button" className="kid" onClick={() => openNode(x.id)}>{short(x.title, 60)}</button>)}
      </div>
      <form className="wo-ask" id="woAsk" onSubmit={send}>
        <textarea id="woQ" ref={field} rows={1} placeholder={t.ask} aria-label={t.ask} />
        <Mic field={field} />
        <button type="button" className="sm hard" id="woReal" title={shot.realAbout} onClick={concretes}>{shot.real}</button>
        <button className="btn" id="woQgo">{cards.askMore}</button>
      </form>
    </div>
  )
}
