import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { isDiff } from 'lector:slides'
import { pieces } from '../../shared/code'
import { Press } from '../../shared/engines'
import { useLook } from '../../shared/settings/look'
import { useSettings } from '../../shared/settings/settings'
import { useTexts } from '../../shared/texts'
import { drawArt, drawLive, drawPicture, drawWaiting, inksAt, lightPart, lightWords, zoomTo } from '../../shared/ui/slide'
import { hasVoice } from '../../shared/voice'
import type { Lesson, Line, Slide } from '../../shared/lesson/types'
import { openBubble } from '../../shared/bubble/quick'
import { atSlide } from './ask'
import { wordsShow } from './captions'
import { hold, startAt, startPart, unveil } from './player'
import { play, type Play } from './state'
import { LESSONS } from './texts'
import { useCalm } from './calm'

export const seedOf = (t: Lesson): string => `${t.topic}|${t.at}`
/** Which parts were told since this slide began. */
const seenIn = (s: Slide, p: Play) => new Set(s.lines.slice(p.from, p.line + 1).map((l) => l.s))
const isMarking = () => { const s = getSelection(); return !!s && !s.isCollapsed && !!String(s).trim() }

/** The words that are being said are marked where they stand first: in their own bullet, in another one, or in the title. */
function placeOf(line: Line | undefined, s: Slide): { in: number; at: number } | null {
  const words = line?.k?.trim().toLowerCase()
  if (!line || !words) return null
  const own = line.s > 0 && s.points[line.s - 1] ? [line.s - 1] : [], all = s.points.map((_, i) => i), order = own.length ? [...own, ...all, -1] : [-1, ...all]
  for (const i of order) { const at = (i < 0 ? s.title : s.points[i]).toLowerCase().indexOf(words); if (at >= 0) return { in: i, at } }
  return null
}
const marked = (text: string, at: number, n: number): ReactNode => <>{text.slice(0, at)}<mark>{text.slice(at, at + n)}</mark>{text.slice(at + n)}</>

function Drawing({ t, s, p, box }: { t: Lesson; s: Slide; p: Play; box: RefObject<HTMLDivElement | null> }) {
  const look = useLook(), line = p.lit ? s.lines[p.line] as Line | undefined : undefined, part = line?.s ?? 0, words = line?.k ?? '', live = !s.code
  useLayoutEffect(() => { if (box.current) drawPicture(box.current, s.svg, { inks: inksAt(seedOf(t), p.slide), seed: s.svg ? s.title : s.title || 'lector' }) }, [t, s, p.slide,
    look, box])
  useEffect(() => {
    const e = box.current
    if (!e) return
    lightPart(e, part, seenIn(s, play.get()))
    lightWords(e, words)
    zoomTo(e, live ? part : 0)
  }, [part, words, live, s, look, box])
  const click = (e: React.MouseEvent) => {
    const at = e.nativeEvent.composedPath().find((x): x is Element => x instanceof Element), text = at?.closest('text'), group = at?.closest('[data-s]')
    if (text?.textContent?.trim()) { hold(); openBubble(text.getBoundingClientRect(), text.textContent, atSlide(t, s), true); return }
    if (group) startPart(Number(group.getAttribute('data-s')))
  }
  return <div className="vwrap"><div id="vis" ref={box} onClick={click} /></div>
}

/** One small picture for each sentence that has one. In Collage an engraving stands there until the first one comes. */
function Live({ t, s, p }: { t: Lesson; s: Slide; p: Play }) {
  const look = useLook(), box = useRef<HTMLDivElement>(null), words = useTexts(LESSONS), [again, setAgain] = useState(0)
  const at = s.lines.findLastIndex((l, i) => !!l.v && i <= Math.max(p.line, 0)), i = at >= 0 ? at : s.lines.findIndex((l) => l.v), v = i >= 0 ? s.lines[i].v : undefined,
    art = !v && look === 'kolaz' && !!s.svg && !s.code
  useLayoutEffect(() => {
    if (!box.current) return
    if (v) drawLive(box.current, v, { inks: inksAt(seedOf(t), p.slide, 1 + i), lang: t.lang, again })
    else if (art) drawArt(box.current, `${s.title} ${s.points.join(' ')}`, inksAt(seedOf(t), p.slide, 2))
  }, [t, s, v, i, art, again, look, p.slide])
  if (!v && !art) return null
  return <div className="live" id="live"><div className="ls-print" ref={box} />{v && !v.svg && look === 'kolaz' && <button type="button" className="ls-re" onClick={() => setAgain(again + 1)}>{words.anotherPrint}</button>}</div>
}

/** The lines that the sentence is about stand out, with a short note at the last of them. */
function Code({ t, s, p }: { t: Lesson; s: Slide; p: Play }) {
  const box = useRef<HTMLPreElement>(null), diff = t.mode === 'diff' || isDiff(s.code), rows = s.code.split('\n'), calm = useCalm()
  const line = p.lit ? s.lines[p.line] as Line | undefined : undefined, [a = 0, b = 0] = line?.c ?? [], shift = s.code0 > 1 && a >= s.code0 ? s.code0 - 1 : 0, from = a - shift,
    to = Math.min(b - shift, rows.length), on = from > 0 && from <= rows.length
  useEffect(() => {
    const e = box.current, first = on ? e?.children[from - 1] as HTMLElement | undefined : undefined
    if (e && first && e.scrollHeight > e.clientHeight + 4) e.scrollTo({ top: Math.max(0, first.offsetTop - e.clientHeight / 3), behavior: calm ? 'auto' : 'smooth' })
  }, [on, from, calm])
  const kind = (x: string) => (!diff ? '' : /^\+(?!\+\+ )/.test(x) ? ' add' : /^-(?!-- )/.test(x) ? ' del' : x.startsWith('@@') ? ' hunk' : '')
  return (
    <pre id="code" ref={box} className={`${s.code0 ? 'num' : ''}${on ? ' foc' : ''}`} data-file={s.file || undefined}>
      {rows.map((raw, i) => {
        const text = raw.replace(/\t/g, '    '), indent = /^ */.exec(text)![0].length + 2, lit = on && i + 1 >= from && i + 1 <= to
        return (
          <span key={i} className={`ln${kind(text)}${lit ? ' on' : ''}`} data-n={s.code0 ? s.code0 + i : undefined}>
            <span className="lc" style={{ paddingLeft: `${indent}ch`, textIndent: `-${indent}ch` }}>
              {text ? pieces(text).map((x, k) => (x.as ? <span key={k} className={x.as}>{x.text}</span> : <Fragment key={k}>{x.text}</Fragment>)) : '\u200b'}
              {lit && i + 1 === to && line?.n && <span className="note">← {line.n}</span>}
            </span>
          </span>
        )
      })}
    </pre>
  )
}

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

export function SlideView({ t, s, p, tag, crumbs, under }: { t: Lesson; s: Slide; p: Play; tag: ReactNode; crumbs: ReactNode; under: ReactNode }) {
  const print = useLook() === 'kolaz', calm = useCalm(), vis = useRef<HTMLDivElement>(null), title = useRef<HTMLHeadingElement>(null),
    line = p.lit ? s.lines[p.line] as Line | undefined : undefined, part = line?.s ?? 0
  const place = placeOf(line, s), n = line?.k?.trim().length ?? 0, seen = part ? seenIn(s, p) : null, [gone, setGone] = useState(''), torn = p.torn && !calm && gone !== p.torn
  useEffect(() => {
    if (!p.torn || calm) return
    title.current?.animate([{ opacity: 0, transform: 'scale(1.25) rotate(-2deg)' }, { opacity: 1, transform: 'scale(.985)' }, { transform: 'none' }], { duration: 420,
      easing: 'steps(5)' })
    const timer = setTimeout(() => setGone(p.torn), 780)
    return () => clearTimeout(timer)
  }, [p.torn, calm])
  const drawing = <Drawing t={t} s={s} p={p} box={vis} />, live = <Live t={t} s={s} p={p} />, cap = <Caption t={t} s={s} p={p} />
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
