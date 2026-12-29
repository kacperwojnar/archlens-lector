import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { SlideKit } from 'lector:slidekit'
import type { At, Lesson, Piece, Slide } from '../../../shared/lesson/types'
import { useTexts } from '../../../shared/texts'
import { useCalm } from '../calm'
import { Code, Drawing, isMarking, Live } from '../parts'
import { startAt } from '../player'
import type { Play } from '../state'
import { Fit } from './Fit'
import { Graph } from './Graph'
import { Lines } from './Lines'
import { Chart, Figures, Files, Layers, OneFigure, Timeline } from './Pictures'
import { STAGE } from './texts'
import { Theirs } from './Theirs'
import { QUIET, type Is, type Tell } from './tools'
import { Points, Quotes, Said, Statement, Term, Text, Title } from './Words'
import './stage.css'

const media = matchMedia('(max-width: 820px)')
const listen = (f: () => void) => { media.addEventListener('change', f); return () => media.removeEventListener('change', f) }
/** On a narrow screen the elements stand one under another. */
const useNarrow = () => useSyncExternalStore(listen, () => media.matches)

/** How much larger than written something may become; a sentence more than a table. */
const MOST: Record<string, number> = {
  title: 3.4, statement: 3.2, points: 1.9, text: 1.6, term: 1.9, said: 1.8, figures: 2,
  layers: 1.9, chart: 1.6, timeline: 1.8, tree: 1.7, graph: 1.7, callout: 1.4, number: 2.4, path: 1.8, chain: 1.6,
}
const FILLS = ['drawing', 'live', 'code', 'frame'], WIDTH = ['graph', 'figure']

/** What the narrator says about one element right now. */
function tellOf(x: Piece, s: Slide, p: Play): Tell {
  const line = p.lit ? s.lines[p.line] : undefined
  if (line?.e !== x.id) return QUIET
  return { on: true, part: line.p ?? 0, words: line.k ?? '', seen: new Set(s.lines.slice(p.from, p.line).filter((l) => l.e === x.id).map((l) => l.p ?? 0)) }
}

/** The narrator goes on where this element, or this part of it, is spoken about first. */
function start(s: Slide, id: string, part: number): void {
  const exact = part ? s.lines.findIndex((l) => l.e === id && l.p === part) : -1, i = exact >= 0 ? exact : s.lines.findIndex((l) => l.e === id)
  if (i >= 0) startAt(i)
}

/** How long and how many the lines of the code are, with the notes behind them: stage.css sets it as large as its place allows. */
function sizeOf(x: Is<'code'>, s: Slide): Record<string, number> {
  const rows = x.code.split('\n'), notes = s.lines.flatMap((l) => (l.e === x.id && l.c && l.n ? [{ at: l.c[1] - (x.code0 > 1 ? x.code0 - 1 : 0) - 1, long: l.n.length + 5 }] : []))
  return { '--rows': rows.length + (x.file ? 1.3 : 0), '--long': Math.max(24, ...rows.map((r, i) => r.length + Math.max(0, ...notes.map((n) => (n.at === i ? n.long : 0))))) + (x.code0 ? 7 : 0) }
}
const over = (a: At, b: At) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]

function Inside({ x, t, s, p, tell, free }: { x: Piece; t: Lesson; s: Slide; p: Play; tell: Tell; free: boolean }): ReactNode {
  const w = useTexts(STAGE), [, , wide, high] = x.at ?? [0, 0, 12, 9]
  switch (x.tool) {
    case 'title': return <Title x={x as Is<'title'>} title={s.title} tell={tell.on ? tell : { ...QUIET, words: p.lit && !s.lines[p.line]?.e ? s.lines[p.line]?.k ?? '' : '' }} />
    case 'statement': return <Statement x={x as Is<'statement'>} tell={tell} />
    case 'points': return <Points x={x as Is<'points'>} tell={tell} />
    case 'text': return <Text x={x as Is<'text'>} tell={tell} />
    case 'term': return <Term x={x as Is<'term'>} tell={tell} not={w.not} />
    case 'said': return <Quotes x={x as Is<'said'>} tell={tell} />
    case 'code': { const c = x as Is<'code'>; return <Code t={t} s={{ ...s, code: c.code, code0: c.code0, file: c.file }} p={p} /> }
    case 'drawing': return <Drawing t={t} s={s} p={p} svg={(x as Is<'drawing'>).svg} part={tell.part} seen={tell.seen} words={tell.words} start={(n) => start(s, x.id, n)} />
    case 'live': return <Live t={t} s={s} p={p} always />
    case 'figure': return <OneFigure x={x as Is<'figure'>} tell={tell} />
    case 'figures': return <Figures x={x as Is<'figures'>} tell={tell} />
    case 'graph': return <Graph x={x as Is<'graph'>} tell={tell} wide={!free && wide * 1.35 > high * 1.15} />
    case 'layers': return <Layers x={x as Is<'layers'>} tell={tell} />
    case 'chart': { const c = x as Is<'chart'>; return <Chart x={c} tell={tell} lang={t.lang} from={c.from && w[`from_${c.from}` as 'from_talk']} /> }
    case 'timeline': return <Timeline x={x as Is<'timeline'>} tell={tell} />
    case 'tree': return <Files x={x as Is<'tree'>} tell={tell} signs={{ new: w.fileNew, changed: w.fileChanged, gone: w.fileGone }} />
    case 'callout': return <p className="sg-note"><Said text={(x as Is<'callout'>).t} tell={tell} /></p>
    case 'frame': return (x as Is<'frame'>).t && <b>{(x as Is<'frame'>).t}</b>
    default: return <Theirs x={x} tell={tell} lang={t.lang} />
  }
}

/* where everything stood on the slide before: what comes back moves from there */
let before: { of: string; at: Map<string, { tool: string; r: DOMRect }> } = { of: '', at: new Map() }
function useMoves(stage: React.RefObject<HTMLDivElement | null>, of: string, s: Slide): void {
  const calm = useCalm()
  useLayoutEffect(() => {
    const box = stage.current
    if (!box) return
    const all = () => [...box.querySelectorAll<HTMLElement>('[data-el]')], root = box.getBoundingClientRect(), was = before.of === of ? before.at : new Map<string, { tool: string; r: DOMRect }>()
    if (!calm) all().forEach((e, i) => {
      const old = was.get(e.dataset.el!), r = e.getBoundingClientRect()
      if (old && old.tool === e.dataset.tool && r.width && old.r.width) {
        const [dx, dy] = [old.r.left - (r.left - root.left), old.r.top - (r.top - root.top)]
        if (Math.abs(dx) + Math.abs(dy) + Math.abs(old.r.width - r.width) + Math.abs(old.r.height - r.height) > 4) {
          e.animate([{ transformOrigin: '0 0', transform: `translate(${dx}px,${dy}px) scale(${old.r.width / r.width},${old.r.height / r.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.3,.7,.2,1)' })
        }
      } else e.animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], { duration: 340, delay: Math.min(i, 6) * 55, easing: 'ease-out', fill: 'backwards' })
    })
    return () => {
      const now = box.getBoundingClientRect()
      before = { of, at: new Map(all().map((e) => {
        const r = e.getBoundingClientRect()
        return [e.dataset.el!, { tool: e.dataset.tool!, r: new DOMRect(r.left - now.left, r.top - now.top, r.width, r.height) }]
      })) }
    }
  }, [stage, of, s, calm])
}

/** A slide as it was composed: every element in its own place, with the weight and at the moment that were chosen for it. */
export function Stage({ t, s, p }: { t: Lesson; s: Slide; p: Play }) {
  const stage = useRef<HTMLDivElement>(null), free = useNarrow(), els = s.els ?? [], line = p.lit ? s.lines[p.line] : undefined, runs = p.playing || p.paused
  useMoves(stage, `${t.id}|${t.at}`, s)
  /* what lies in a field keeps away from its border */
  const fields = els.filter((x) => x.tool === 'frame' && x.at), framed = (x: Piece) => x.tool !== 'frame' && !!x.at && fields.some((f) => over(f.at!, x.at!))
  /* what comes with its sentence is not there before; whoever only turns the pages sees all of it */
  const away = (id: string) => {
    const x = els.find((e) => e.id === id), at = s.lines.findIndex((l) => l.e === id)
    return !!x && x.when === 'said' && runs && at >= 0 && p.line < at
  }
  const press = (x: Piece) => (e: React.MouseEvent) => {
    const on = e.target as Element
    if (!isMarking() && !on.closest('button,input,a,label,#vis,#code .id,#code .t')) start(s, x.id, Number(on.closest<HTMLElement>('[data-p]')?.dataset.p ?? 0))
  }
  return (
    <div className={['sg-stage', free && 'free', line?.e && 'telling'].filter(Boolean).join(' ')} ref={stage}>
      {els.filter((x) => !SlideKit.free(x)).map((x) => {
        const tell = tellOf(x, s, p), [c, r, w, h] = x.at ?? [0, 0, SlideKit.COLS, SlideKit.ROWS], inside = <Inside x={x} t={t} s={s} p={p} tell={tell} free={free} />
        return (
          <div key={x.id} data-el={x.id} data-tool={x.tool} className={['sg-el', `t-${x.tool}`, x.tone, tell.on && 'on', framed(x) && 'framed', x.tool === 'frame' && (x as Is<'frame'>).k, away(x.id) && 'away'].filter(Boolean).join(' ')} aria-hidden={away(x.id) || undefined}
            style={{ gridColumn: `${c + 1} / span ${w}`, gridRow: `${r + 1} / span ${h}`, ...(x.tool === 'code' ? sizeOf(x as Is<'code'>, s) : {}) }} onClick={press(x)}>
            {FILLS.includes(x.tool) ? inside : <Fit of={x} free={free} own={WIDTH.includes(x.tool) || (x.tool === 'chart' && x.as === 'line')} most={MOST[x.tool] ?? 1.5} least={x.tool === 'graph' ? 0.36 : 0.5}>{inside}</Fit>}
          </div>
        )
      })}
      <Lines els={els} hidden={away} free={free} />
    </div>
  )
}
