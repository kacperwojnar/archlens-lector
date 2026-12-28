import { useEffect, useRef } from 'react'
import { useLook } from '../../shared/settings/look'
import { useTexts } from '../../shared/texts'
import { drawArt } from '../../shared/ui/slide'
import type { Shape } from './rows'
import { TREES } from './texts'

/** One engraving on a block of ink, from the words of a topic. */
export function Cover({ words }: { words: string }) {
  const box = useRef<HTMLDivElement>(null), look = useLook()
  useEffect(() => { if (box.current) drawArt(box.current, words, [], { w: 400, h: 240, size: 262, res: 1.2, still: true }) }, [words, look])
  return <div className="cover" ref={box} aria-hidden="true" />
}

const STEP = 56, ROW = 22, PAD = 14
/** A topic as a small tree; in Collage it has a cover instead. */
function MiniTree({ shape, rootId }: { shape: Shape[]; rootId: string }) {
  const t = useTexts(TREES), root = shape.find((n) => n[0] === rootId) ?? shape.find((n) => n[1] == null), at = new Map<string, { d: number; y: number }>()
  let row = 0, deep = 0
  const lay = (n: Shape, d: number): void => {
    if (at.has(n[0])) return
    at.set(n[0], { d, y: 0 })
    deep = Math.max(deep, d)
    const kids = shape.filter((k) => k[1] === n[0] && !at.has(k[0]))
    kids.forEach((k) => lay(k, d + 1))
    const ys = kids.map((k) => at.get(k[0])!.y)
    at.set(n[0], { d, y: ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : row++ })
  }
  if (root) lay(root, 0)
  const w = deep * STEP + PAD * 2, h = Math.max(row - 1, 0) * ROW + PAD * 2, wide = Math.max(w, 240), high = Math.max(h, 110)
  const x = (id: string) => (wide - w) / 2 + PAD + at.get(id)!.d * STEP, y = (id: string) => (high - h) / 2 + PAD + at.get(id)!.y * ROW, there = shape.filter((n) => at.has(n[0]))
  return (
    <svg className="tr-mini" role="img" aria-label={t.tree(shape.length)} viewBox={`0 0 ${wide} ${high}`} preserveAspectRatio="xMidYMid meet">
      {there.filter((n) => n[1] != null && at.has(n[1])).map((n) => {
        const a = [x(n[1]!), y(n[1]!)], b = [x(n[0]), y(n[0])], mid = (a[0] + b[0]) / 2
        return <path key={n[0]} d={`M${a.join(' ')}C${mid} ${a[1]} ${mid} ${b[1]} ${b.join(' ')}`} />
      })}
      {there.map((n) => <circle key={n[0]} cx={x(n[0])} cy={y(n[0])} r={n[0] === root![0] ? 8 : 6} className={n[0] === root![0] ? 'root' : n[3] === 'question' ? 'asked' : undefined} />)}
    </svg>
  )
}

export interface Card {
  key: string; title: string; about: string; open: () => void; /** how many places in it wait for a second look */ back?: number
  words?: string; shape?: Shape[]; rootId?: string; bare?: boolean; now?: boolean
}
export function Poster({ c }: { c: Card }) {
  const t = useTexts(TREES), print = useLook() === 'kolaz', root = c.shape?.find((n) => n[0] === c.rootId)
  return (
    <button type="button" className={`poster${c.now ? ' cur' : ''}${c.bare ? ' bare' : ''}`} onClick={c.open}>
      {c.shape && !print ? <MiniTree shape={c.shape} rootId={c.rootId ?? ''} /> : <Cover words={c.words ?? root?.[2] ?? c.title} />}
      <b>{c.title}</b><span>{c.about}</span>{!!c.back && <em>{t.backN(c.back)}</em>}
    </button>
  )
}
