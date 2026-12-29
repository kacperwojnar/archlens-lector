import { figureFor, Press } from '../../shared/engines'
import { useLook } from '../../shared/settings/look'
import { useTexts } from '../../shared/texts'
import { Figure } from '../../shared/ui/FigureBox'
import { short } from '../../shared/words'
import { PROJECTS } from './texts'
import type { Atlas } from './types'

const W = 230, H = 96, GAP_X = 140, GAP_Y = 70, PAD = 20
interface Spot { x: number; y: number }

/** Two lines of a sentence, as wide as a box. */
function twoLines(text: string): string[] {
  const out: string[] = []
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const last = out.at(-1)
    if (last !== undefined && `${last} ${w}`.length <= 30) out[out.length - 1] = `${last} ${w}`
    else out.push(w)
  }
  return out.slice(0, 2).map((t, i) => short(i === 1 && out.length > 2 ? `${t} …` : t, 32))
}
/** The line between two middles, from edge to edge. */
function between(a: Spot, b: Spot): [Spot, Spot] {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.min(W / 2 / Math.abs(dx || 1e-9), H / 2 / Math.abs(dy || 1e-9))
  return [{ x: a.x + dx * t, y: a.y + dy * t }, { x: b.x - dx * t, y: b.y - dy * t }]
}

/** The areas of a project and what goes between them. */
export function AreaMap({ atlas, on, pick }: { atlas: Atlas; on: string; pick: (id: string) => void }) {
  const t = useTexts(PROJECTS), print = useLook() === 'kolaz', { areas, flows } = atlas, cols = Math.min(3, areas.length), rows = Math.ceil(areas.length / cols)
  const wide = cols * W + (cols - 1) * GAP_X + PAD * 2, high = rows * H + (rows - 1) * GAP_Y + PAD * 2, ink = Press.SETS[Press.hash(atlas.title || 'map') % Press.SETS.length][0]
  const at = new Map(areas.map((a, i) => [a.id, { x: PAD + (i % cols) * (W + GAP_X), y: PAD + Math.floor(i / cols) * (H + GAP_Y) }]))
  const middle = (id: string) => { const p = at.get(id)!; return { x: p.x + W / 2, y: p.y + H / 2 } }
  const lines = flows.map((f) => {
    const [a, b] = between(middle(f.from), middle(f.to)), bend = { x: (a.y - b.y) * 0.1, y: (b.x - a.x) * 0.1 },
      q = { x: (a.x + b.x) / 2 + bend.x, y: (a.y + b.y) / 2 + bend.y }, word = short(f.label, 22)
    return { d: `M${a.x} ${a.y}Q${q.x} ${q.y} ${b.x} ${b.y}`, x: (a.x + b.x) / 4 + q.x / 2, y: (a.y + b.y) / 4 + q.y / 2, word, w: Math.min(170, word.length * 7.4 + 14) }
  })
  return (
    <div className="pj-map">
      <svg viewBox={`-10 -30 ${wide + 20} ${high + 44}`} role="group" aria-label={t.map}>
        <defs>
          <marker id="pjA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" /></marker>
          <pattern id="pjInk" patternUnits="userSpaceOnUse" width="170" height="170"><image href={Press.tile(ink)} width="170" height="170" /></pattern>
        </defs>
        {lines.map((l, i) => <path key={i} className="pj-flow" d={l.d} markerEnd="url(#pjA)" />)}
        {areas.map((a) => {
          const p = at.get(a.id)!
          return (
            <g key={a.id} className={a.id === on ? 'ar sel' : 'ar'} tabIndex={0} role="button" aria-label={a.name} aria-pressed={a.id === on}
              onClick={() => pick(a.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick(a.id) } }}>
              {print && <rect x={p.x - 4} y={p.y - 3} width={W} height={H} fill="url(#pjInk)" />}
              <rect className="pj-box" x={p.x} y={p.y} width={W} height={H} rx={print ? 0 : 14} />
              {print && <foreignObject x={p.x + W - 58} y={p.y - 30} width="62" height="62"><Figure name={figureFor(`${a.name} ${a.role}`)} size={62} /></foreignObject>}
              <text className="pj-name" x={p.x + 14} y={p.y + 28}>{short(a.name, 22)}</text>
              {twoLines(a.role).map((line, i) => <text key={i} x={p.x + 14} y={p.y + 52 + i * 19}>{line}</text>)}
            </g>
          )
        })}
        {lines.map((l, i) => l.word && (
          <g key={i} className="pj-word"><rect x={l.x - l.w / 2} y={l.y - 11} width={l.w} height="22" rx={print ? 0 : 6} /><text x={l.x} y={l.y + 5} textAnchor="middle">{l.word}</text></g>
        ))}
      </svg>
    </div>
  )
}
