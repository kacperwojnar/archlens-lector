import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Press } from '../../shared/engines'
import { useLook } from '../../shared/settings/look'
import { useSettings } from '../../shared/settings/settings'
import { useTexts } from '../../shared/texts'
import { drawPicture, drawWaiting, inksAt } from '../../shared/ui/slide'
import { hasVoice } from '../../shared/voice'
import type { Lesson, Line, Slide } from '../../shared/lesson/types'
import { wordsShow } from './captions'
import { startAt, startPart, unveil } from './player'
import { Stage } from './stage/Stage'
import type { Play } from './state'
import { LESSONS } from './texts'
import { useCalm } from './calm'
import { Code, Drawing, isMarking, Live, seedOf, seenIn } from './parts'

/** The words that are being said are marked where they stand first: in their own bullet, in another one, or in the title. */
function placeOf(line: Line | undefined, s: Slide): { in: number; at: number } | null {
  const words = line?.k?.trim().toLowerCase()
  if (!line || !words) return null
  const own = line.s > 0 && s.points[line.s - 1] ? [line.s - 1] : [], all = s.points.map((_, i) => i), order = own.length ? [...own, ...all, -1] : [-1, ...all]
  for (const i of order) { const at = (i < 0 ? s.title : s.points[i]).toLowerCase().indexOf(words); if (at >= 0) return { in: i, at } }
  return null
}
const marked = (text: string, at: number, n: number): ReactNode => <>{text.slice(0, at)}<mark>{text.slice(at, at + n)}</mark>{text.slice(at + n)}</>

/** What the narrator says. It is on the screen when somebody wants it, and always when nobody reads it aloud. */
export function Caption({ t, s, p }: { t: Lesson; s: Slide; p: Play }) {
  const { cc, sound, lang, capk } = useSettings(), look = useLook(), box = useRef<HTMLParagraphElement>(null),
    shown = wordsShow({ chosen: cc !== false, sound, lesson: t.lang, page: lang, voice: hasVoice(t.lang) })
  useEffect(() => {
    const e = box.current, now = e?.children[p.line] as HTMLElement | undefined
    if (!e || !now || look !== 'kolaz') return
    const row = parseFloat(getComputedStyle(now).lineHeight)
    e.scrollTop = Math.max(0, now.offsetTop - e.offsetTop * (getComputedStyle(e).position === 'static' ? 1 : 0) - (e.clientHeight < row * 2.6 ? 0 : row * 0.9)) // two lines have room for the spoken sentence only
  }, [p.line, look])
  return (
    <p id="cap" ref={box} className={shown || p.head ? undefined : 'capoff'} style={{ '--capk': Number(capk) || 1 } as React.CSSProperties}>
      {p.head || s.lines.map((l, i) => <span key={i} className={i < p.line ? 'done' : i === p.line ? 'on' : undefined} onClick={() => { if (!isMarking()) startAt(i) }}>{`${l.t} `}</span>)}
    </p>
  )
}

/** The question stands alone over the slide until the sentence comes that answers it. */
function Veil({ ask, torn }: { ask: string; torn: boolean }) {
  const t = useTexts(LESSONS), box = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (!torn) return
    const how = { duration: 760, easing: 'steps(9)', fill: 'forwards' } as const, [a, b] = box.current?.children ?? []
    a?.animate([{ transform: 'none' }, { transform: 'translate(-112%,3%) rotate(-7deg)' }], how)
    b?.animate([{ transform: 'none' }, { transform: 'translate(112%,-2%) rotate(6deg)' }], how)
  }, [torn])
  const half = (c: string) => <span className={`half ${c}`} aria-hidden={c === 'b' || undefined}><i>{t.riddle}</i><b>{ask}</b></span>
  return <button type="button" className={torn ? 'wo-veil torn' : 'wo-veil'} ref={box} disabled={torn} title={t.unveil} onClick={unveil}>{half('a')}{half('b')}</button>
}

const NONE: ReadonlySet<number> = new Set()
export function SlideView({ t, s, p, tag, crumbs, under }: { t: Lesson; s: Slide; p: Play; tag: ReactNode; crumbs: ReactNode; under: ReactNode }) {
  const print = useLook() === 'kolaz', calm = useCalm(), title = useRef<HTMLHeadingElement>(null),
    line = p.lit ? s.lines[p.line] as Line | undefined : undefined, part = line?.s ?? 0
  const place = placeOf(line, s), n = line?.k?.trim().length ?? 0, seen = part ? seenIn(s, p) : null, [gone, setGone] = useState(''), torn = p.torn && !calm && gone !== p.torn
  useEffect(() => {
    if (!p.torn || calm) return
    title.current?.animate([{ opacity: 0, transform: 'scale(1.25) rotate(-2deg)' }, { opacity: 1, transform: 'scale(.985)' }, { transform: 'none' }], { duration: 420,
      easing: 'steps(5)' })
    const timer = setTimeout(() => setGone(p.torn), 780)
    return () => clearTimeout(timer)
  }, [p.torn, calm])
  if (s.els?.length) return (
    <>
      <section className="slide sg">
        {crumbs}{tag}
        {!s.els.some((x) => x.tool === 'title') && <h1 id="st" className="sg-hid">{s.title}</h1>}
        <Stage t={t} s={s} p={p} />
        {(p.veil || torn) && <Veil key={p.veil || p.torn} ask={p.veil || p.torn} torn={!p.veil} />}
      </section>
      {under}
      <Caption t={t} s={s} p={p} />
    </>
  )
  const drawing = <Drawing t={t} s={s} p={p} svg={s.svg} part={part} seen={seen ?? NONE} words={line?.k ?? ''} near={!s.code} />, live = <Live t={t} s={s} p={p} />, cap = <Caption t={t} s={s} p={p} />
  return (
    <>
      <section className={s.code ? 'slide hascode' : 'slide'}>
        <div className="lcol" id="lcol">{s.code ? <><Code t={t} s={s} p={p} />{live}</> : drawing}{!s.code && print && cap}</div>
        <div id="rcol">
          {crumbs}{tag}
          <h1 id="st" ref={title} style={{ '--n': Math.min(90, s.title.length) } as React.CSSProperties}>{place?.in === -1 ? marked(s.title, place.at, n) : s.title}</h1>
          <ul id="pts">
            {s.points.map((x, i) => (
              <li key={i} className={!part ? undefined : i + 1 === part ? 'on' : seen?.has(i + 1) ? 'past' : 'fut'} onClick={() => { if (!isMarking()) startPart(i + 1) }}>{place?.in === i ? marked(x, place.at, n) : x}</li>
            ))}
          </ul>
          {s.code ? drawing : live}
        </div>
        {(p.veil || torn) && <Veil key={p.veil || p.torn} ask={p.veil || p.torn} torn={!p.veil} />}
      </section>
      {under}
      {(s.code || !print) && cap}
    </>
  )
}

/** In the place of a slide: what is being prepared, or why nothing came. */
export function Message({ t, title, points, about, waits, under,
  crumbs }: { t: Lesson; title: string; points: string[]; about: string; waits: boolean; under: ReactNode; crumbs: ReactNode }) {
  const print = useLook() === 'kolaz', box = useRef<HTMLDivElement>(null), look = useLook(), cap = <p id="cap" role="status">{about}</p>
  useLayoutEffect(() => {
    if (!box.current) return
    if (waits) drawWaiting(box.current, inksAt(seedOf(t), 0, 3)); else drawPicture(box.current, '', { inks: inksAt(seedOf(t), 0), seed: title || 'lector' })
  }, [t, title, waits, look])
  return (
    <>
      <section className="slide">
        <div className="lcol" id="lcol"><div className="vwrap"><div id="vis" ref={box} /></div>{print && cap}</div>
        <div id="rcol">{crumbs}<p className="tag" id="tag">Lector</p><h1 id="st" style={{ '--n': Math.min(90,
          title.length) } as React.CSSProperties}>{title}</h1><ul id="pts">{points.map((x, i) => <li key={x} className={i ? 'ask' : undefined}>{x}</li>)}</ul></div>
      </section>
      {under}
      {!print && cap}
    </>
  )
}
/** The page borrows the inks of the slide for the star of the bullet and the marked words. */
export function inkVars(t: Lesson, slide: number): React.CSSProperties {
  const [a, b] = inksAt(seedOf(t), slide)
  return { '--ia': `url(${Press.tile(a)})`, '--ib': `url(${Press.tile(b)})` } as React.CSSProperties
}
