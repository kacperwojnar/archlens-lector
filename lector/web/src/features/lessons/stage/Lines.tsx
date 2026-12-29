import { useId, useLayoutEffect, useRef } from 'react'
import type { Piece } from '../../../shared/lesson/types'
import { isA, type End } from './tools'

/* Arrows between elements, and the line from a remark to what it is about. They are measured on the page, because only there is known where a part stands. */
interface Box { x: number; y: number; w: number; h: number }
function boxOf(stage: HTMLElement, end: End): Box | null {
  const el = stage.querySelector<HTMLElement>(`[data-el="${CSS.escape(end.id)}"]`)
  if (!el) return null
  const p = end.p ? CSS.escape(end.p) : '', inside = p && (el.querySelector(`[data-id="${p.toLowerCase()}"],[data-p="${p}"]`) ?? el.querySelector('#vis')?.shadowRoot?.querySelector(`[data-s="${p}"]`))
  const at = (inside || el.querySelector(':scope>.sg-fit>.sg-in') || el).getBoundingClientRect(), of = stage.getBoundingClientRect()
  return at.width ? { x: at.left - of.left, y: at.top - of.top, w: at.width, h: at.height } : null
}
const mid = (a: Box) => [a.x + a.w / 2, a.y + a.h / 2] as const
/** Where the line from the middle of a towards a point leaves its border. */
function edge(a: Box, [tx, ty]: readonly [number, number], gap: number): [number, number] {
  const [cx, cy] = mid(a), dx = tx - cx, dy = ty - cy, k = Math.min((a.w / 2 + gap) / Math.max(Math.abs(dx), 1e-6), (a.h / 2 + gap) / Math.max(Math.abs(dy), 1e-6))
  return [cx + dx * Math.min(1, k), cy + dy * Math.min(1, k)]
}
/** Two boxes that stand side by side are joined by a straight line at a height both of them have; others from border to border. */
export function join(a: Box, b: Box, gap = 7): [number, number, number, number] {
  const top = Math.max(a.y, b.y), low = Math.min(a.y + a.h, b.y + b.h), left = Math.max(a.x, b.x), right = Math.min(a.x + a.w, b.x + b.w)
  if (low - top > 14 && right <= left) { const y = (top + low) / 2, on = a.x < b.x; return [on ? a.x + a.w + gap : a.x - gap, y, on ? b.x - gap : b.x + b.w + gap, y] }
  if (right - left > 14 && low <= top) { const x = (left + right) / 2, on = a.y < b.y; return [x, on ? a.y + a.h + gap : a.y - gap, x, on ? b.y - gap : b.y + b.h + gap] }
  return [...edge(a, mid(b), gap), ...edge(b, mid(a), gap)]
}

export function Lines({ els, hidden, free }: { els: Piece[]; hidden: (id: string) => boolean; free: boolean }) {
  const svg = useRef<SVGSVGElement>(null), id = useId().replace(/\W/g, ''), all = els.filter((x) => isA(x, 'arrow') || isA(x, 'callout'))
  const ends = (x: Piece): [End, End] | null => (isA(x, 'arrow') ? [x.from, x.to] : isA(x, 'callout') ? [{ id: x.id, p: '' }, x.to] : null)
  const away = all.map((x) => hidden(x.id) || ends(x)!.some((e) => hidden(e.id))).join()
  useLayoutEffect(() => {
    const page = svg.current, box = page?.parentElement // the stage; its own ref is not set yet when this runs for the first time
    if (!box || !page || free) return
    const draw = () => {
      for (const x of all) {
        const [from, to] = ends(x)!, a = boxOf(box, from), b = boxOf(box, to), path = page.querySelector<SVGPathElement>(`[data-of="${CSS.escape(x.id)}"]`), name = box.querySelector<HTMLElement>(`[data-name="${CSS.escape(x.id)}"]`)
        if (!path) continue
        const [x1, y1, x2, y2] = a && b ? join(a, b) : [0, 0, 0, 0], long = Math.hypot(x2 - x1, y2 - y1), bend = Math.min(26, long * 0.12)
        const cx = (x1 + x2) / 2 - ((y2 - y1) / (long || 1)) * bend, cy = (y1 + y2) / 2 + ((x2 - x1) / (long || 1)) * bend
        name?.toggleAttribute('hidden', long < 26)
        path.setAttribute('d', long > 14 ? `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}` : '')
        if (name) { name.style.left = `${(x1 + x2) / 4 + cx / 2}px`; name.style.top = `${(y1 + y2) / 4 + cy / 2}px` }
      }
    }
    draw()
    /* the engravings and the letters come a moment later, and what moves has to arrive */
    const later = [setTimeout(draw, 60), setTimeout(draw, 700)], watch = new ResizeObserver(draw)
    watch.observe(box)
    return () => { later.forEach(clearTimeout); watch.disconnect() }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `all` is made of `els`
  }, [els, free])
  if (!all.length || free) return null
  const gone = away.split(',')
  return (
    <>
      <svg className="sg-lines" ref={svg} aria-hidden="true">
        <defs><marker id={id} viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" /></marker></defs>
        {all.map((x, i) => <path key={x.id} data-of={x.id} className={`${x.tool}${gone[i] === 'true' ? ' away' : ''}`} markerEnd={x.tool === 'arrow' ? `url(#${id})` : undefined} />)}
      </svg>
      {all.map((x, i) => isA(x, 'arrow') && x.t && <span key={x.id} data-name={x.id} className={gone[i] === 'true' ? 'sg-name away' : 'sg-name'}>{x.t}</span>)}
    </>
  )
}
