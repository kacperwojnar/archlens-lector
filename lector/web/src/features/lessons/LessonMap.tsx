import { useEffect, useRef } from 'react'
import { figureFor, Mind, Press, type MindMap, type Point, type Thought, type Thread } from '../../shared/engines'
import { useKeys } from '../../shared/keys'
import { useLook } from '../../shared/settings/look'
import { settings, useSettings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { hush, say } from '../../shared/voice'
import { inksAt } from '../../shared/ui/slide'
import type { Lesson, LessonNode } from '../../shared/lesson/types'
import { saveLesson, termsOf } from './keep'
import { branch, type Lies } from './make'
import { openNode, show } from './player'
import { changed, growing, open, play } from './state'
import { LESSONS } from './texts'

const PROPOSALS = 6 // on the whole map
interface Drop extends Thought { q?: string }
const saysOf = (t: Lesson, n: LessonNode) => (n.id === t.rootId ? t.plan?.kick || t.plan?.answer || t.plan?.goal || '' : n.kick || n.slides[0]?.points[0] || '')

/** The lesson as thoughts: every branch with its slides, what they have in common, and what one could ask on. */
export function thoughtsOf(t: Lesson): { nodes: Drop[]; links: Thread[]; on: string } {
  const root = t.nodes[t.rootId], list = Object.values(t.nodes).filter((n) => n !== root).sort((a, b) => a.at - b.at), nodes: Drop[] = [], done = new Set<string>(),
    asked = new Set(list.map((n) => n.label)), terms = termsOf(t)
  const add = (n: LessonNode) => {
    nodes.push({
      id: n.id, parent: n === root ? null : n.parent, title: n === root ? t.topic : n.title, kick: saysOf(t, n), fig: figureFor(n.title),
        note: growing.has(n) ? textsNow(LESSONS).making : n.slides.length ? String(n.slides.length) : '', gen: growing.has(n),
      stops: n.slides.map((s) => ({ t: s.title, f: figureFor(s.title) })), xy: n.xy ? { x: n.xy[0], y: n.xy[1] } : null, near: n.near ?? null,
    })
    done.add(n.id)
  }
  add(root)
  for (let n: LessonNode | undefined = root; n;) { n = list.find((x) => !done.has(x.id) && done.has(x.parent ?? '')); if (n) add(n) }
  Mind.own(nodes, (n) => (n.stops ?? []).map((s) => s.f ?? ''))
  const told: Thread[] = list.flatMap((n) => (n.joins ?? []).map((a) => ({ a, b: n.id, how: '' }))).filter((l) => done.has(l.a) && l.a !== root.id && t.nodes[l.b].parent !== l.a)
  const words = (n: Thought) => { const text = (t.nodes[n.id]?.slides ?? []).map((s) => `${s.title} ${s.points.join(' ')} ${s.lines.map((l) => l.t).join(' ')}`).join(' ').toLowerCase(); return terms.filter((w) => text.includes(w.toLowerCase())) }
  const links = told.concat(Mind.shared(nodes, words, told, 6))
  let room = PROPOSALS
  for (const c of [...nodes].reverse()) for (const q of (t.nodes[c.id].slides.at(-1)?.next ?? []).filter((x) => !asked.has(x)).slice(0,
    2)) if (room-- > 0) nodes.push({ id: `?${c.id}${q}`, parent: c.id, title: q, ghost: true, q })
  return { nodes, links, on: t.at }
}

function askFrom(id: string, q: string, lies: Lies): void {
  const t = open()
  if (play.get().asking || !t?.nodes[id]) return
  t.at = id
  changed({ map: false })
  show(Math.max(0, t.nodes[id].slides.length - 1))
  void branch('question', q, '', lies)
}
function lay(at: Record<string, Point>): void {
  const t = open(), ids = Object.keys(at).filter((id) => t?.nodes[id])
  if (!t || !ids.length) return
  ids.forEach((id) => { t.nodes[id].xy = [at[id].x, at[id].y] })
  if (!growing.size) saveLesson(t)
}

export function LessonMap({ t, tick }: { t: Lesson; tick: number }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<MindMap | null>(null), look = useLook(), { lang } = useSettings()
  useEffect(() => {
    const host = box.current!, it = Mind.mount(host, {
      lang: () => settings.get().lang, inks: () => [...new Set([...inksAt(`${t.topic}|${t.at}`, 0), ...Object.values(Press.INK)])].filter((c) => c !== Press.INK.red),
      open: (id, k) => openNode(id, k ?? 0), grow: (g, at) => askFrom(g.parent ?? t.rootId, (g as Drop).q ?? g.title, { near: at }),
      connect: (a, b) => askFrom(b, textsNow(LESSONS).joins(t.nodes[a].title, t.nodes[b].title), { joins: [a, b] }), placed: lay, moved: lay,
      speak: async (text, alive) => (await say(text)) && alive(), hush,
    })
    map.current = it
    return () => { it.destroy(); hush(); map.current = null }
  }, [t])
  useEffect(() => { map.current?.set(thoughtsOf(t)) }, [t, tick, look, lang])
  useKeys((e) => !((e.target as Element).closest('button') && (e.key === ' ' || e.key === 'Enter')) && !!map.current?.key(e))
  return <section className="treev" id="treeView"><div className="treebox" id="treeBox" ref={box} /></section>
}
