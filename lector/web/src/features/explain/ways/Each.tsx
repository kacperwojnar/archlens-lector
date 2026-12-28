import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { evKind, type EachItem, type Every, type Wire } from 'lector:ways'
import { Plate } from '../../../shared/engines'
import { useSettings } from '../../../shared/settings/settings'
import { useTexts } from '../../../shared/texts'
import { BigPicture, Art } from '../cards/Pictures'
import { homeOf, making, turnOfNode } from '../cards/nodes'
import type { Panel } from '../cards/player'
import { coded } from '../cards/Text'
import type { DeckNode } from '../cards/types'
import { EachMap } from './EachMap'
import { WAYS } from './texts'
import { explainAs } from './write'

/* Each one of them on one page. On the left the services and the ways of the messages between them, always in sight; on the right the
   list, service by service. What is being read lights up on the left, so that every one is seen in its place. */

function Side({ n, e, gen }: { n: DeckNode; e: Every; gen: boolean }) {
  const t = useTexts(WAYS), kick = n.world!.kick || n.title, solo = alone(e), groups = solo ? 0 : groupsOf(e).filter(Boolean).length, many = e.items.length
  const about = [e.code ? `${e.count} ${evKind(e.kind, e.count)}` : many ? t.evNamed(many) : '', groups > 1 ? t.evIn(groups) : '', e.where && e.total > e.count ? t.evOf(e.total) : '']
  return (
    <div className="ev-head">
      <p className="wo-kick">{about.filter(Boolean).join(' · ')}</p>
      <h1 className="kick" style={{ '--n': kick.length } as object} aria-busy={gen}>{coded(kick)}</h1>
      {many > 0 && <p className="ev-src">{e.code ? t.evCode : t.evTalk}</p>}
    </div>
  )
}
const groupsOf = (e: Every): string[] => [...new Set(e.items.map((x) => x.s))]
/** Services themselves: then no headline says each name twice. */
const alone = (e: Every): boolean => e.items.length > 1 && e.items.every((x) => x.s === x.n)

/** What reaches it, or what it hands on, and to whom. */
function Wires({ e, x, wires, into, go }: { e: Every; x: EachItem; wires: Wire[]; into: boolean; go: (i: number) => void }) {
  const t = useTexts(WAYS), at = e.items.indexOf(x)
  const who = (b: { n: string; s: string }) => {
    const i = e.items.findIndex((y) => y.n === b.n || b.n.startsWith(`${y.n}.`)), name = (b.s && b.s !== b.n ? `${b.s} · ` : '') + b.n
    return i < 0 || i === at ? <span className="ev-w">{name}</span> : <button type="button" className="ev-w to" title={t.evGo(b.n)} onClick={() => go(i)}>{name}</button>
  }
  return wires.map((f, k) => (
    <p key={k}>
      {f.m !== x.n && <b className={f.by ? 'ev-m' : ''}>{f.m}</b>}{f.m !== x.n && f.by && <i>{into ? '←' : '→'}</i>}
      {f.by?.map((b, j) => <span key={j}>{who(b)}{j < f.by!.length - 1 && ','}</span>)}{f.by?.length === 0 && <em>{into ? t.evNoFrom : t.evNoTo}</em>}
      {f.via && <small>{t.evVia(f.via)}</small>}
    </p>
  ))
}
/** A long name may break where its words begin. */
const soft = (name: string) => name.replace(/([a-z\d])(?=[A-Z])/g, '$1\u200b')

interface Shown { e: Every; i: number; fig: string; gen: boolean; on: boolean; go: (i: number) => void; how: () => void }
function Item({ e, i, fig, gen, on, go, how }: Shown) {
  const t = useTexts(WAYS), x = e.items[i], own = e.kind === 'message', place = x.line ? `:${x.line}` : ''
  const rows: [string, ReactNode, string?][] = []
  if (x.of) rows.push([t.evWhere, x.of])
  if (x.from.length) rows.push([own ? t.evSentBy : t.evTakes, <Wires key="in" e={e} x={x} wires={x.from} into go={go} />])
  if (x.to.length) rows.push([own ? t.evGotBy : t.evGives, <Wires key="out" e={e} x={x} wires={x.to} into={false} go={go} />])
  x.facts.forEach(([name, value]) => rows.push([name, <span key="is">{coded(value)}</span>]))
  if (x.owns) rows.push([t.evOwns, <span key="owns">{coded(x.owns)}</span>, 'own'])
  if (x.care) rows.push([t.evCare, <span key="care">{coded(x.care)}</span>, 'care'])
  return (
    <article className={on ? 'ev-i on' : 'ev-i'} tabIndex={-1} data-i={i}>
      {fig && <div className="ev-f"><Art name={fig} size={84} ink={i % 2} /></div>}
      <header><span className="ev-n">{i + 1}</span><h3>{soft(x.n)}</h3>{x.path && <span className="ev-p" title={x.path + place}>{x.path.split('/').pop()}{place}</span>}</header>
      {x.does ? <p className="ev-does">{coded(x.does)}</p> : <p className={gen ? 'ev-does wait' : 'ev-does none'}>{gen ? t.evReads : t.evNone}</p>}
      {rows.length > 0 && <dl>{rows.map(([name, value, look], k) => <div key={k} style={{ display: 'contents' }}><dt>{name}</dt><dd className={look}>{value}</dd></div>)}</dl>}
      {x.does && <button type="button" className="tk-link ev-how" onClick={how}>{t.evHow}</button>}
    </article>
  )
}
/** What shows only when all of them are on one page; the loose ends are counted, not guessed. */
function End({ e }: { e: Every }) {
  const t = useTexts(WAYS), loose = (side: 'from' | 'to') => (e.code ? [...new Set(e.items.flatMap((x) => x[side].filter((f) => f.by?.length === 0).map((f) => f.m)))].join(', ') : '')
  const to = loose('to'), from = loose('from')
  if (!e.odd.length && !to && !from) return null
  return (
    <section className="ev-end">
      <h2>{t.evAll}</h2>
      {e.odd.map((x) => <p key={x} className="ev-odd">{coded(x)}</p>)}
      {to && <p><i>{t.evLooseTo}</i><span>{to}</span></p>}{from && <p><i>{t.evLooseFrom}</i><span>{from}</span></p>}
    </section>
  )
}
/** A figure for each of them, the same one never twice. */
function figures(e: Every): string[] {
  const used: string[] = []
  return e.items.map((x) => {
    const f = x.does ? Plate.figure(x.f, x.n, x.does, used, '') : ''
    if (!f || f.startsWith("'")) return ''
    used.push(f)
    return f
  })
}

export function Each({ n, p }: { n: DeckNode; p: Panel }) {
  const { draw } = useSettings(), e = n.world!.every!, gen = making.has(n.id), many = e.items.length, solo = alone(e), figs = draw === false ? [] : figures(e)
  const page = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null)
  const over = useRef<number | null>(null), due = useRef(0), [on, setOn] = useState(-1)
  const read = () => {
    due.current = 0
    const it = list.current, room = it && (it.scrollHeight > it.clientHeight + 4 ? it : page.current)?.getBoundingClientRect()
    if (!it || !room || over.current !== null) return
    const line = room.top + Math.min(150, room.height * 0.24)
    let best = -1, far = Infinity
    it.querySelectorAll<HTMLElement>('.ev-i').forEach((c) => {
      const r = c.getBoundingClientRect(), d = line < r.top ? r.top - line : line > r.bottom ? line - r.bottom : 0
      if (d < far) { far = d; best = Number(c.dataset.i) }
    })
    if (best >= 0) setOn(best)
  }
  const soon = () => { due.current ||= requestAnimationFrame(read) }
  useLayoutEffect(soon)
  useEffect(() => () => cancelAnimationFrame(due.current), [])
  const at = (x: EventTarget) => { const c = (x as Element).closest<HTMLElement>('.ev-i'); return c ? Number(c.dataset.i) : null }
  const go = (i: number) => {
    const c = list.current?.querySelector<HTMLElement>(`.ev-i[data-i="${i}"]`)
    c?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    c?.focus({ preventScroll: true })
  }
  const how = (q: string) => explainAs({ q, parent: homeOf(n.id), turn: turnOfNode(p.s, n), tell: 'show' })
  const t = useTexts(WAYS)
  return (
    <div className="wo-sc all" ref={page} onScroll={soon}>
      <div className="ev" onScroll={soon}>
        <div className="ev-side">
          <Side n={n} e={e} gen={gen} />
          <EachMap e={e} on={on} go={go} />
          {e.pic && draw !== false && <div className="ev-plate"><BigPicture data={e.pic} waits={false} /></div>}
        </div>
        <div className="ev-list" ref={list} onScroll={soon}
          onPointerOver={(ev) => { const i = ev.pointerType === 'mouse' ? at(ev.target) : null; if (i !== null) { over.current = i; setOn(i) } }}
          onPointerLeave={() => { over.current = null; soon() }} onFocus={(ev) => { const i = at(ev.target); if (i !== null) setOn(i) }}>
          {groupsOf(e).map((s) => (
            <section key={s} className="ev-g">
              {s && !solo && <header className="ev-gh"><h2>{s}</h2><p>{e.is[s] ?? ''}</p></header>}
              {e.items.map((x, i) => x.s === s && <Item key={i} e={e} i={i} fig={figs[i] ?? ''} gen={gen} on={i === on} go={go} how={() => how(t.evHowQ(x.n))} />)}
            </section>
          ))}
          {!gen && many > 0 && <End e={e} />}
        </div>
      </div>
    </div>
  )
}
