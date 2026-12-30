import { Deck } from 'lector:engine'
import { frOf } from 'lector:fractal'
import { liveOf } from 'lector:live'
import { castOf, everyOf } from 'lector:ways'
import { Plate, Stage, type Step } from '../../../shared/engines'
import type { Block, World } from './types'

/* What a model wrote for a card, made safe to draw. The newer forms are in lector/web/deck/engine.js; here are the older ones. */
const S = (x: unknown, n: number): string => Deck.S(x, n)
type Loose = Record<string, unknown>
const list = (x: unknown): Loose[] => (Array.isArray(x) ? (x as unknown[]).filter((y): y is Loose => !!y && typeof y === 'object') : [])
const words = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
const mark = (x: unknown): string => (['good', 'bad', 'open'].includes(String(x)) ? String(x) : '')
const isNumber = (v: unknown): boolean => v !== null && v !== '' && Number.isFinite(Number(v))
const text = (x: unknown, n: number): string => (typeof x === 'string' ? x.replace(/^\n+|\s+$/g, '').slice(0, n) : '')

export const sentences = (t: string): string[] => (t.match(/\S[\s\S]*?(?:[.!?…]+["”»)]*(?=\s|$)|$)\s*/g) ?? [t]).map((x) => x.trim()).filter(Boolean)

const OLDER: Record<string, (b: Loose) => Loose | null> = {
  table(b) {
    const cols = words(b.cols).map((x) => S(x, 60)).filter(Boolean).slice(0, 4)
    const rows = list(b.rows).filter((r) => S(r.l, 90) && Array.isArray(r.c)).slice(0, 9).map((r) => ({
      l: S(r.l, 90), c: cols.map((_, i) =>
        { const c = (r.c as unknown[])[i]; return c && typeof c === 'object' ? { t: S((c as Loose).t, 170), k: mark((c as Loose).k) } : { t: S(c, 170), k: '' } }),
    }))
    const pick = Number.isInteger(b.pick) && Number(b.pick) >= 0 && Number(b.pick) < cols.length ? b.pick : -1
    return cols.length > 1 && rows.length ? { cols, rows, pick, why: S(b.why, 260) } : null
  },
  list(b) {
    const items = list(b.items).filter((x) => S(x.n, 120)).slice(0, 40).map((x) => ({ n: S(x.n, 120), in: S(x.in, 60), t: S(x.t, 420), at: S(x.at, 160), k: mark(x.k) }))
    return items.length ? { items } : null
  },
  steps(b) {
    const items = list(b.items).filter((x) => S(x.t, 300)).slice(0, 12).map((x) => ({ t: S(x.t, 300), code: typeof x.code === 'string' ? x.code.replace(/\s+$/, '').slice(0, 900) : '', ok: S(x.ok, 200) }))
    return items.length ? { items } : null
  },
  map(b) {
    const parts = list(b.parts).filter((x) => S(x.n, 40)).slice(0, 9).map((x) => ({ n: S(x.n, 40), is: S(x.is, 70) })), known = (x: unknown) => parts.some((p) => p.n === S(x, 40))
    const links = list(b.links).filter((x) => known(x.from) && known(x.to) && S(x.from, 40) !== S(x.to, 40))
      .slice(0, 14).map((x) => ({ from: S(x.from, 40), to: S(x.to, 40), t: S(x.t, 40) }))
    return parts.length > 1 && links.length ? { parts, links } : null
  },
  bars(b) {
    const items = list(b.items).filter((x) => S(x.l, 60) && Number.isFinite(Number(x.v)) && Number(x.v) >= 0)
      .slice(0, 8).map((x) => ({ l: S(x.l, 60), v: Number(x.v), k: mark(x.k) }))
    return items.length > 1 && items.some((x) => x.v > 0) ? { u: S(b.u, 60), items } : null
  },
  pair(b) {
    const sides = list(b.sides).filter((x) => S(x.n, 60) && typeof x.text === 'string' && x.text.trim()).slice(0, 2).map((x) => {
      const it = text(x.text, 1200)
      return { n: S(x.n, 60), text: it, marks: words(x.marks).filter((m): m is string => typeof m === 'string' && !!m.trim() && it.includes(m)).slice(0, 6), end: S(x.end, 160), k: mark(x.k) }
    })
    return sides.length === 2 ? { task: S(b.task, 140), sides } : null
  },
  line(b) {
    const s = list(b.s).filter((x) => S(x.n, 40)).slice(0, 3).map((x) => ({
      n: S(x.n, 40),
      p: words(x.p).filter((q): q is unknown[] => Array.isArray(q) && q.length > 1 && isNumber(q[0]) && isNumber(q[1]))
        .slice(0, 40).map((q) => [Number(q[0]), Number(q[1])]).sort((u, v) => u[0] - v[0]),
    })).filter((x) => x.p.length > 1 && x.p[0][0] < x.p[x.p.length - 1][0])
    const at = b.at as Loose | null, spot = at && typeof at === 'object' && Number.isFinite(Number(at.x)) && S(at.t, 60) ? { x: Number(at.x), t: S(at.t, 60) } : null
    return s.length ? { x: S(b.x, 50), u: S(b.u, 60), s, at: spot } : null
  },
  source(b) {
    const it = text(b.text, 1800), marks = list(b.marks).filter((x) => S(x.q, 200) && S(x.t, 300) && it.includes(S(x.q, 200)))
      .slice(0, 8).map((x) => ({ q: S(x.q, 200), t: S(x.t, 300) }))
    return it && marks.length ? { at: S(b.at, 160), text: it, marks } : null
  },
  text(b) { const t = S(b.t, 900); return t ? { t } : null },
  /* a drawing that a model has written itself is no such picture */
  live(b) { const v = liveOf(b.v); return v && !v.svg ? { v } : null },
}

/** One step of a case that runs. */
export function stepOf(x: Loose): Step | null {
  const lines = (Array.isArray(x.lines) ? list(x.lines).map((l) => l.t) : typeof x.say === 'string' ? sentences(x.say) : []).filter((t): t is string => typeof t === 'string' && !!t.trim())
  if (typeof x.title !== 'string' || !lines.length) return null
  const by = String(x.by ?? '').trim().toLowerCase()
  return {
    title: x.title.slice(0, 120), lines: lines.slice(0, 14).map((t) => ({ t: t.trim().slice(0, 600), s: 0 })), q: S(x.q, 400), at: S(x.at, 160), by: ['but', 'so', 'because', 'then'].includes(by) ? by : '',
    code: typeof x.code === 'string' ? x.code.slice(0, 1500) : '', in: words(x.in).map(String).slice(0, 4), do: (words(x.do) as object[]).slice(0, 6), when: S(x.when, 30), guess: x.guess === true,
  }
}

function run(b: Loose, h: string): Block | null {
  const it = Stage.clean(b, (f, x) => Plate.figure(String(f ?? '').trim(), x))
  if (!it || it.parts.length < 2) return null
  const steps = list(b.steps).map(stepOf).filter((s): s is Step => !!s).slice(0, 14)
  return { block: 'run', h, ...it, steps: steps.map((s) => ({ ...s, do: Stage.doing(s.do, it) })) }
}

/** Any form; null when it cannot be drawn honestly. */
export function blockOf(x: unknown): Block | null {
  if (!x || typeof x !== 'object') return null
  const b = x as Loose, name = String(b.block), h = S(b.h, 120)
  if (name === 'run') return run(b, h)
  const newer = Deck.form(b)
  if (newer) return newer
  const it = Object.hasOwn(OLDER, name) ? OLDER[name](b) : null, from = ['talk', 'code', 'sum', 'memory', 'made'].includes(String(b.from)) ? String(b.from) : ''
  return it && { block: name, h, ...it, from }
}

/** The head of an explanation. */
export function worldOf(w: Loose): World | null {
  if (!S(w.gist, 400) && !S(w.place, 90)) return null
  const links = list(w.links).filter((x) => typeof x.to === 'string' && x.to).slice(0, 4).map((x) => ({ to: S(x.to, 60), how: S(x.how, 60) }))
  const next = words(w.next).filter((q): q is string => typeof q === 'string' && !!q.trim()).map((q) => q.trim().slice(0, 120)).slice(0, 4)
  const place = S(w.place, 90).replace(/^\p{Ll}/u, (c) => c.toUpperCase()), every = w.every && typeof w.every === 'object' ? { every: everyOf(w.every) } : {}, frac = w.frac && typeof w.frac === 'object' ? { frac: frOf(w.frac) } : {}
  return {
    ...w, kick: S(w.kick, 200), title: S(w.title, 70), place, gist: S(w.gist, 700), todo: S(w.todo, 300), links, next, ...every, ...frac,
    pull: S(w.pull, 200), limit: S(w.limit, 260), open: S(w.open, 400), cast: castOf(w.cast),
  } as World
}
