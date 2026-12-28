import { useEffect, useRef, useState, type FormEvent } from 'react'
import { dw } from 'lector:forms'
import { md, mdGuess, type Aimed } from 'lector:texts'
import { Shot } from '../../../shared/engines'
import { useKeys } from '../../../shared/keys'
import { choose, RATES, useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { textsNow, useTexts } from '../../../shared/texts'
import { IconButton } from '../../../shared/ui/controls'
import { Icon } from '../../../shared/ui/Icon'
import { short } from '../../../shared/words'
import { Answer } from '../Answer'
import { places } from '../live'
import { toldCount } from '../map/change'
import { Marks } from '../map/Marks'
import { mapState } from '../map/state'
import { MAP } from '../map/texts'
import { askOver, explain, overCards } from '../shots'
import { EXPLAIN } from '../texts'
import { isTopic } from '../facts'
import type { Session } from '../know'
import { scenesOf, spotFigure } from '../ways/scenes'
import { WAYS } from '../ways/texts'
import { aimed, mend, refresh, spotOf } from './again'
import { reading, stopReading, toggleReading } from './aloud'
import { nameOf } from './Card'
import { Art } from './Pictures'
import { want } from './make'
import { homeOf, isDeck, isEach, isLesson, isPlace, jobsOf, making } from './nodes'
import { goTo, kidsOf, openNode, type Panel as Open } from './player'
import { CARDS } from './texts'
import { hasPlace } from '../ways/piece'
import type { CardStop, DeckNode, Job } from './types'
import { isStale, lastOf, lastRemark, step } from './versions'

/** Whether it is clear now, and where it stands among the others: asked when somebody has come to the end. */
function Clear({ p, n }: { p: Open; n: DeckNode }) {
  const t = useTexts(MAP)
  return (
    <>
      <span className="markq">{t.isClear}</span><Marks s={p.s} n={n} />
      {toldCount(p.s) > 1 && <button type="button" className="more" onClick={() => mapState.set((was) => ({ ...was, on: true }))}>{t.onMap}</button>}
    </>
  )
}

/** What to do with the words that are typed below: answer them, or put this place or all of it right. */
function Aims({ p, n, now, spot, busy }: { p: Open; n: DeckNode; now: Aimed; spot: boolean; busy?: Job }) {
  const kinds: Aimed[] = spot ? ['ask', 'piece', 'whole'] : ['ask', 'whole'], was = lastOf(n, 'was'), then = lastOf(n, 'then'), mending = making.has(n.id) || jobsOf(n).some((j) => j.how === 'mend' && !j.err)
  if (busy) return <div className="md" id="woAim"><span className="md-say">{md('doing')}</span><button type="button" className="tk-link" onClick={() => busy.stop?.abort()}>{md('stop')}</button></div>
  return (
    <div className="md" id="woAim">
      <div className="seg" role="group" aria-label={md('what')}>
        {kinds.map((k) => <button key={k} type="button" title={md(`${k}T`)} aria-pressed={k === now} onClick={() => { aimed.set(k); document.getElementById('woQ')?.focus({ preventScroll: true }) }}>{md(k)}</button>)}
      </div>
      {!mending && was && <button type="button" className="tk-link" title={md('prevT', short(was.note, 90))} onClick={() => step(p.s, n, -1)}>{md('prev')}</button>}
      {!mending && then && <button type="button" className="tk-link" title={md('nextT', short(lastRemark(n), 90))} onClick={() => step(p.s, n, 1)}>{md('next')}</button>}
    </div>
  )
}

/** What is asked about a story more often than anything else. */
function simpler(s: Session): [string, string][] {
  const t = textsNow(WAYS)
  return [[t.simpler, t.simplerQ], [t.example, isTopic(s.turns) ? t.exampleQ0 : t.exampleQ]]
}

/** Things on a card can be pointed at, so that "this" in a question is known. */
function useMarker(go: (q: string) => void) {
  const { lang } = useSettings(), say = useRef(go)
  const button = useRef<HTMLSpanElement>(null), bar = useRef<HTMLDivElement>(null), marker = useRef<ReturnType<typeof Shot.marker> | null>(null)
  useEffect(() => { say.current = go })
  useEffect(() => {
    const it = Shot.marker({ word: (k) => Shot.word(lang, k), hosts: () => { const stage = document.getElementById('woStage'); return stage ? [stage] : [] }, go: (q) => say.current(q) })
    marker.current = it
    button.current?.replaceChildren(it.button)
    bar.current?.replaceChildren(it.bar)
    return () => { it.drop(); marker.current = null }
  }, [lang])
  return { button, bar, marker }
}

export function Foot({ p, n, list, wish, setWish }: { p: Open; n: DeckNode; list: CardStop[]; wish: boolean; setWish: (on: boolean) => void }) {
  const shot = useTexts(EXPLAIN), t = useTexts(CARDS), field = useRef<HTMLTextAreaElement>(null), [typed, setTyped] = useState(''), held = useStore(aimed)
  const aloud = useStore(reading), { rate, sound, lang } = useSettings()
  const s = list[p.i] as CardStop | undefined, home = homeOf(n.id), kids = kidsOf(p.s, home), { next } = n.world!, spot = !!spotOf(s)
  const piece = spot || hasPlace(n, s), busy = isDeck(n) ? undefined : jobsOf(n).at(0)
  const { button, bar, marker } = useMarker((q) => askOver(home, q))
  useStore(places)
  const over = overCards(home), aim = (q: string): Aimed => (held && (held !== 'piece' || piece) ? held : mdGuess(q, piece, 'wo')), now = aim(typed)
  useEffect(() => { if (field.current) Shot.grows(field.current); return () => aimed.set('') }, [])
  useEffect(() => { if (wish) field.current?.focus() }, [wish])
  useKeys((e) => {
    if (e.key === 'Escape' && marker.current?.on) { marker.current.clear(); return true }
    if (e.key === ' ' && !(e.target as Element).closest('button,a,summary')) { toggleReading(); return true }
    if (e.key.toLowerCase() !== 'q') return false
    field.current?.focus()
    return true
  })
  const take = () => {
    const f = field.current, q = f?.value.trim() ?? ''
    if (f) f.value = ''
    setTyped('')
    return q
  }
  const send = (e: FormEvent) => {
    e.preventDefault()
    const typedNow = take(), q = marker.current?.take(typedNow) ?? typedNow
    if (!q) return
    stopReading()
    if (wish) { setWish(false); want({ a: 'own', wish: q }); return }
    const how = aim(typedNow)
    if (how === 'ask') askOver(home, q)
    else if (!mend(p.s, n, s, how, q)) { if (field.current) field.current.value = q; setTyped(q); return }
    aimed.set('')
  }
  const concretes = () => { const q = take(); explain({ q: marker.current?.take(q) ?? q, node: home, want: 'real' }) }
  const plain = !isDeck(n) || s?.k === 'cover' || s?.k === 'end', each = isEach(n), clear = !making.has(n.id) && !n.of && (s?.k === 'end' || each || !!n.mark), stale = isStale(p.s, n)
  const story = isPlace(n) && !!n.world!.kick && innerWidth > 640
  const holder = wish ? dw('wish') : now === 'ask' ? (innerWidth < 700 ? t.askHereS : t.askHereQ) : md(`${now}P`)
  return (
    <div className="wo-foot">
      {over && <div className="wo-near" id="woNear"><Answer key={over.id} id={over.id} /></div>}
      {!each && <div className="wo-ctl">
        <IconButton icon="up" className="wo-back" id="woPrev" label={t.prev} onClick={() => goTo(p.i - 1)} />
        <button type="button" className="q big" id="woPlay" title={`${aloud ? t.pause : t.play} (${t.space})`} aria-label={aloud ? t.pause : t.play} onClick={toggleReading}><Icon name={aloud ? 'pause' : 'play'} /></button>
        <div className="wo-seg" id="woSeg">
          {list.map((x, i) => <button key={`${x.id}|${x.j}`} type="button" className={`${i < p.i ? 'past' : i === p.i ? 'on' : ''}${x.j ? ' sub' : ''}`} aria-label={`${i + 1}: ${nameOf(n, x)}`} title={nameOf(n, x)} aria-current={i === p.i ? 'step' : undefined} onClick={() => goTo(i)}>{story && x.k !== 'cover' && <Art name={x.k === 'end' ? 'contour' : spotFigure(n, scenesOf(n)[i - 1])} size={30} />}</button>)}
          {making.has(n.id) && <i />}
        </div>
        <span className="wo-count" id="woCount">{t.count(p.i + 1, list.length)}</span>
        <IconButton icon="down" className="wo-on" id="woNextB" label={t.next} onClick={() => goTo(p.i + 1)} />
        {aloud && <button type="button" className="q rateB" title={t.rate} aria-label={`${t.rate}: ${rate}×`} onClick={() => choose('rate', RATES[(RATES.indexOf(rate) + 1) % RATES.length])}>{String(rate).replace('.', lang === 'pl' ? ',' : '.')}×</button>}
        <button type="button" className="q soundB" title={`${t.sound} (M)`} aria-label={t.sound} aria-pressed={sound} onClick={() => choose('sound', !sound)}><Icon name={sound ? 'sound' : 'mute'} /></button>
      </div>}
      <div className="wo-next" id="woNext">
        {plain && <>
          {stale && <button type="button" className="more" title={md('staleT')} onClick={() => refresh(p.s, n)}>↻ {md('fresh')}</button>}
          {clear && <Clear p={p} n={n} />}
          {isPlace(n) && !making.has(n.id) && simpler(p.s).filter(([, q]) => !kids.some((x) => x.label === q)).map(([name, q]) => <button key={q} type="button" className="ask" onClick={() => askOver(home, q)}>{name}</button>)}
          {!isLesson(n) && next.filter((q) => !kids.some((x) => x.label === q)).map((q) => <button key={q} type="button" className="ask" onClick={() => askOver(home, q)}>{q}</button>)}
          {kids.map((x) => <button key={x.id} type="button" className="kid" onClick={() => openNode(x.id)}>{short(x.title, 60)}</button>)}
        </>}
      </div>
      {!wish && !n.of && <Aims p={p} n={n} now={now} spot={piece} busy={busy} />}
      <div ref={bar} />
      <form className="wo-ask" id="woAsk" onSubmit={send}>
        <span className="wo-mark" ref={button} />
        <textarea id="woQ" ref={field} rows={1} placeholder={holder} aria-label={holder} onInput={(e) => setTyped(e.currentTarget.value.trim())} onKeyDown={(e) => { if (e.key === 'Escape') setWish(false) }} />
        {!wish && now === 'ask' && <button type="button" className="sm hard" id="woReal" title={shot.realAbout} onClick={concretes}>{shot.real}</button>}
        <button className="btn" id="woQgo">{wish ? dw('wishGo') : now === 'ask' ? t.askMore : md('go')}</button>
      </form>
    </div>
  )
}
