import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Deck } from 'lector:engine'
import { DeckForms, dw, type Drawn } from 'lector:forms'
import { Press, Stage, type Frame, type Term } from '../../../shared/engines'
import { choose, settings, useSettings } from '../../../shared/settings/settings'
import { textsNow, useTexts } from '../../../shared/texts'
import { short } from '../../../shared/words'
import { kolaz } from './bridge'
import { sentences } from './blocks'
import { SourceLine } from './Topics'
import { Form } from './Form'
import { jobName, want } from './make'
import { scenesOf } from '../ways/scenes'
import { WAYS } from '../ways/texts'
import { cardsOf, depthOf, faceOf, isDeck, isLesson, jobsOf, making, stopsOf } from './nodes'
import { Art, BigPicture, Drawing, picData } from './Pictures'
import { goTo } from './player'
import { coded, explained, Paragraphs, Rich } from './Text'
import { CARDS } from './texts'
import { isWalk, More, WalkWords } from './Walk'
import type { CardStop, DeckCard, DeckNode } from './types'

/** The story of a lesson: what each of its names stands for, at hand in every chapter. */
export function storyOf(n: DeckNode): { say: string; items: Term[] } | null {
  const c = cardsOf(n).cards.find((x) => x.story)
  if (!c) return null
  const items: Term[] = [], say = faceOf(n, c).say.split('\n').filter((l) => {
    const m = /^- \*\*(.+?)\*\*: (.+)$/.exec(l)
    if (m) items.push({ w: m[1], is: m[2] })
    return !m
  })
  return { say: say.join('\n').trim(), items }
}
export const termsOf = (n: DeckNode): Term[] => [...cardsOf(n).words, ...(storyOf(n)?.items ?? [])]

export function CardHead({ n, c }: { n: DeckNode; c: DeckCard }) {
  const { cards } = cardsOf(n)
  if (c.story) return <p className="dk-k dk-part">{dw('storyK')}</p>
  if (c.rich && !c.re) { const list = cards.filter((x) => x.rich && !x.re && !x.story); return <p className="dk-k dk-part">{dw('part', list.indexOf(c) + 1,
    making.has(n.id) ? 0 : list.length)}</p> }
  const a = c.re ? cards.find((x) => x.id === c.re)?.a ?? c.a : c.a
  return <p className="dk-k"><Art name={Deck.ANGLES[a]} size={34} /><span>{c.own ? short(c.own,
    60) : dw(a)}</span>{c.re && <i>{dw(c.a === a ? 'another' : c.a).toLowerCase()}</i>}</p>
}
/** What can be done with this very card; the answer comes in right behind it. */
export function CardActs({ n, c }: { n: DeckNode; c: DeckCard }) {
  if (c.story || c.grows) return <div className="dk-acts" />
  const act = (how: string, a?: string) => <button key={how} type="button" className="dk-act" title={dw(`${how}T`)} onClick={() => want({ re: c.id, how,
    ...(a ? { a } : {}) })}>{dw(how)}</button>
  return <div className="dk-acts">{isLesson(n) && act('simple')}{act('another')}{act('ex', 'example')}{act('draw', 'picture')}{act('whyQ', 'why')}</div>
}
/** This depth is not written yet: said on the card, and shown as soon as it comes. */
export function Missing({ n, c }: { n: DeckNode; c: DeckCard }) {
  if (faceOf(n, c).has) return null
  const level = depthOf(n), busy = making.has(n.id) || jobsOf(n).some((j) => j.level === level && !j.err)
  return <p className="dk-miss">{dw(busy ? 'levelWait' : 'levelNone')} {!busy && <button type="button" className="tk-link" onClick={() => want({ level })}>{dw('levelMake')}</button>}</p>
}
export const Soon = () => <div className="dk-r"><p className="dk-soon">{dw('making')}…</p></div>

/** The words of one step of a case that runs. */
export function RunWords({ n, c, f, value }: { n: DeckNode; c: DeckCard; f: Frame; value: unknown }) {
  const t = useTexts(CARDS), { s } = f, x = faceOf(n, c), fill = (text: string) => Stage.fill(text, value), whole = depthOf(n) !== c.base && x.has
  const first = f.j === 0 && f.c === (x.b!.cases as { id: string }[])[0].id, over = x.say && (whole || first) ? sentences(x.say.replace(/\n+/g, ' ')) : []
  return (
    <>
      <h2 style={{ '--n': x.h.length } as object}>{coded(fill(s.title))}</h2>
      <div className="dk-say">
        {(s.when || (s.by && !f.first) || (f.first && !!f.same) || s.guess) && (
          <p className="wo-at">{s.when && <time>{fill(s.when)}</time>}{s.by && !f.first && <b>{t[`by_${s.by}` as 'by_so']}</b>}{f.first && !!f.same && <i>{t.sameStart}</i>}{s.guess && <u>{t.unsure}</u>}</p>
        )}
        <p>{explained(s.lines.map((l) => `${fill(l.t)} `), termsOf(n))}</p>
        {s.code && <pre className="sh-code">{s.code}</pre>}
        {s.at && <p className="wo-loc">{s.at}</p>}
        <div className="dk-over"><b>{coded(x.h)}</b>{over.length > 0 && <p>{coded(over.join(' '))}</p>}</div>
      </div>
    </>
  )
}
/** The stage on which a case runs. It walks to the step that is shown, and says which step somebody has picked on it. */
export function useRun(j: number, picked: (j: number) => void): { drawn: (s: Drawn | null) => void; value: unknown } {
  const stage = useRef<Drawn | null>(null), [value, setValue] = useState<unknown>(null), at = useRef(j), pick = useRef(picked)
  useEffect(() => { at.current = j; pick.current = picked; if (stage.current && at.current !== -1) stage.current.go?.(j, true) }, [j, picked])
  const [drawn] = useState(() => (s: Drawn | null) => {
    stage.current = s
    if (!s) return
    s.say = (_, v) => setValue(v ?? null)
    s.pick = (k) => pick.current(k)
    s.go?.(at.current, false)
  })
  return { drawn, value }
}

const plays = () => !matchMedia('(prefers-reduced-motion: reduce)').matches
/** A layer of the stage: the next card comes from the side to which somebody goes. */
export function Layer({ name, move, children, scrolls }: { name: string; move: string; children: ReactNode; scrolls?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const from = { left: 'translateX(-34px)', right: 'translateX(34px)', up: 'translateY(-22px)', down: 'translateY(22px)' }[move]
    if (from && plays()) box.current?.animate([{ transform: from, opacity: 0.15 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.2,.7,.2,1)' })
  }, [move])
  return <div className={`wo-sc dk ${name}`} data-card={scrolls} ref={box}>{children}</div>
}

/** One card on the whole stage. */
export function Slide({ n, s, move }: { n: DeckNode; s: CardStop; move: string }) {
  useSettings()
  const c = s.c!, x = faceOf(n, c)
  return c.rich || picData(c, x.b) ? <Read n={n} c={c} move={move} /> : <Sides n={n} s={s} move={move} />
}

function Sides({ n, s, move }: { n: DeckNode; s: CardStop; move: string }) {
  const c = s.c!, x = faceOf(n, c), { b } = x, soon = !b && c.grows, f = s.f, terms = termsOf(n), list = stopsOf(n), run = b?.block === 'run' && f, walk = isWalk(b) && f, steps = run || walk
  const { drawn, value } = useRun(steps ? s.j : -1, (j) => { const i = list.findIndex((q) => q.id === c.id && q.j === j); if (i >= 0) goTo(i) })
  const over = isLesson(n) || (b ? DeckForms.over(b) : DeckForms.WIDE.has(soon || '')) || (run && Math.max(...(b.parts as { at: number[] }[]).map((p) => p.at[0])) > 2)
  const look = [!b && !soon ? 'ds-only' : over ? 'ds-over' : 'ds-side', b && `f-${b.block}`, isWalk(b) && b!.code && b!.scene ? 'two' : '', c.grows && 'grows',
    Object.keys(Deck.ANGLES).indexOf(c.a) % 2 ? 'gb' : 'ga'].filter(Boolean).join(' ')
  return (
    <Layer name={look} move={steps && s.j ? '' : move} scrolls={c.id}>
      <div className="dk-l">
        <CardHead n={n} c={c} />
        <div className="dk-t">
          {run ? <RunWords n={n} c={c} f={f} value={value} /> : walk ? <WalkWords c={c} x={x} f={f} terms={terms} /> : <><h2 style={{ '--n': x.h.length } as object}>{explained([x.h],
            terms)}</h2>{x.say && <Paragraphs text={x.say} terms={terms} />}<More text={x.more} /></>}
          <Missing n={n} c={c} />
        </div>
        <div className="dk-foot">{c.at && <p className="wo-loc">{c.at}</p>}<CardActs n={n} c={c} /></div>
      </div>
      {b ? <div className="dk-r"><Form b={b} fit={!c.grows} drawn={steps ? drawn : undefined} /></div> : soon ? <Soon />
        : kolaz() ? <div className="dk-art"><Art name={Press.named(x.h) || Press.pick(x.h, null, Press.hash(c.id))} size={260} ink={1} moves /></div> : null}
    </Layer>
  )
}

function Legend({ n }: { n: DeckNode }) {
  const story = storyOf(n), [open, setOpen] = useState(!!settings.get().legend)
  if (!story?.items.length) return null
  return (
    <details className="dk-legend" open={open} onToggle={(e) => { const it = e.currentTarget.open; if (it !== open) { setOpen(it); choose('legend', it) } }}>
      <summary title={dw('legendT')}><b>{dw('legend')}</b><span>{story.items.map((x) => x.w).join(' · ')}</span></summary>
      {story.say && <Rich text={story.say} look="dk-tale" />}
      <dl>{story.items.map((x, i) => <div key={i} style={{ display: 'contents' }}><dt>{coded(x.w)}</dt><dd>{coded(x.is)}</dd></div>)}</dl>
    </details>
  )
}
/** A chapter is read like a page: the headline, its picture, the text in its parts. What is still being written grows where it stands. */
function Read({ n, c, move }: { n: DeckNode; c: DeckCard; move: string }) {
  const x = faceOf(n, c), list = stopsOf(n), k = list.findIndex((s) => s.id === c.id), next = list[k + 1] as CardStop | undefined, data = picData(c, x.b)
  return (
    <Layer name={`ds-read ${cardsOf(n).cards.indexOf(c) % 2 ? 'gb' : 'ga'}`} move={move} scrolls={c.id}>
      <div className={data || c.inking ? 'dk-l pl' : 'dk-l'}>
        <CardHead n={n} c={c} />
        <div className="dk-t">
          <h2 style={{ '--n': x.h.length } as object}>{explained([x.h], termsOf(n))}</h2>
          {c.rich && !c.story && <Legend n={n} />}
          <BigPicture data={data} waits={!!c.inking} />
          {isWalk(x.b) && <div className="dk-walk"><Form b={{ ...x.b!, alone: true }} /></div>}
          <Rich text={x.say} />
          <More text={x.more} />
          {!c.rich && <Missing n={n} c={c} />}
          <Drawing c={c} />
          <SourceLine n={n} c={c} />
          {c.grows && <p className="dk-soon">{dw('making')}…</p>}
        </div>
        <div className="dk-foot">
          {c.at && <p className="wo-loc">{c.at}</p>}
          <CardActs n={n} c={c} />
          {!c.grows && next && isLesson(n) && <button type="button" className="btn dk-next" onClick={() => goTo(k + 1)}><b>{dw('nextOne')}</b><span>{coded(nameOf(n,
            next))}</span></button>}
        </div>
      </div>
    </Layer>
  )
}
/** What a stop is called, for the row of them and for the one that comes next. */
export function nameOf(n: DeckNode, s: CardStop): string {
  if (s.k === 'cover') return n.world!.kick || n.title
  if (s.k === 'scene') return scenesOf(n)[Number(s.id) - 1]?.title ?? ''
  if (s.k === 'part') { const x = n.world!.frac?.parts.find((y) => y.at === s.id); return x ? `${x.at} ${x.h}` : '' }
  if (s.k === 'end') return isDeck(n) ? dw('stays') : textsNow(WAYS).wholeLook
  return s.k === 'wait' ? dw('makingA', jobName(s.job!)) : s.f ? Stage.fill(s.f.s.title, null) : faceOf(n, s.c!).h
}
