import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isDiff } from 'lector:slides'
import { pieces } from '../../shared/code'
import { useLook } from '../../shared/settings/look'
import { useTexts } from '../../shared/texts'
import { drawArt, drawLive, drawPicture, inksAt, lightPart, lightWords, zoomTo } from '../../shared/ui/slide'
import type { Lesson, Line, Slide } from '../../shared/lesson/types'
import { openBubble } from '../../shared/bubble/quick'
import { atSlide } from './ask'
import { hold, startPart } from './player'
import type { Play } from './state'
import { LESSONS } from './texts'
import { useCalm } from './calm'

/* What stands on slides of both kinds: a drawing of the model, the small picture of one sentence, and code whose lines are lit. */
export const seedOf = (t: Lesson): string => `${t.topic}|${t.at}`
/** Which parts were told since this slide began. */
export const seenIn = (s: Slide, p: Play) => new Set(s.lines.slice(p.from, p.line + 1).map((l) => l.s))
export const isMarking = () => { const s = getSelection(); return !!s && !s.isCollapsed && !!String(s).trim() }

/** The large drawing. near: it comes nearer to the part that is spoken about. */
export function Drawing({ t, s, p, svg, part, seen, words, near = false, start = startPart }: {
  t: Lesson; s: Slide; p: Play; svg: string; part: number; seen: ReadonlySet<number>; words: string; near?: boolean
  /** a click on one part of it */
  start?: (part: number) => void }) {
  const look = useLook(), box = useRef<HTMLDivElement>(null), told = [...seen].join()
  useLayoutEffect(() => { if (box.current) drawPicture(box.current, svg, { inks: inksAt(seedOf(t), p.slide), seed: s.title || 'lector' }) }, [t, s, svg, p.slide, look])
  useEffect(() => {
    const e = box.current
    if (!e) return
    lightPart(e, part, new Set(told.split(',').map(Number)))
    lightWords(e, words)
    if (near) zoomTo(e, part)
  }, [part, words, near, told, s, svg, look])
  const click = (e: React.MouseEvent) => {
    const at = e.nativeEvent.composedPath().find((x): x is Element => x instanceof Element), text = at?.closest('text'), group = at?.closest('[data-s]')
    if (text?.textContent?.trim()) { hold(); openBubble(text.getBoundingClientRect(), text.textContent, atSlide(t, s), true); return }
    if (group) start(Number(group.getAttribute('data-s')))
  }
  return <div className="vwrap"><div id="vis" ref={box} onClick={click} /></div>
}

/** One small picture for each sentence that has one. In Collage an engraving stands there until the first one comes. */
export function Live({ t, s, p, always = false }: { t: Lesson; s: Slide; p: Play; always?: boolean }) {
  const look = useLook(), box = useRef<HTMLDivElement>(null), words = useTexts(LESSONS), [again, setAgain] = useState(0)
  const at = s.lines.findLastIndex((l, i) => !!l.v && i <= Math.max(p.line, 0)), i = at >= 0 ? at : s.lines.findIndex((l) => l.v), v = i >= 0 ? s.lines[i].v : undefined,
    art = !v && (always || (look === 'kolaz' && !!s.svg && !s.code))
  useLayoutEffect(() => {
    if (!box.current) return
    if (v) drawLive(box.current, v, { inks: inksAt(seedOf(t), p.slide, 1 + i), lang: t.lang, again })
    else if (art) drawArt(box.current, `${s.title} ${s.points.join(' ')}`, inksAt(seedOf(t), p.slide, 2))
  }, [t, s, v, i, art, again, look, p.slide])
  if (!v && !art) return null
  return <div className="live" id="live"><div className="ls-print" ref={box} />{v && !v.svg && look === 'kolaz' && <button type="button" className="ls-re" onClick={() => setAgain(again + 1)}>{words.anotherPrint}</button>}</div>
}

/** The lines that the sentence is about stand out, with a short note at the last of them. */
export function Code({ t, s, p }: { t: Lesson; s: Slide; p: Play }) {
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
