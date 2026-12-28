import { nrSlides, slAsks, slSays, slSubject } from 'lector:slides'
import { Aim, Shot, type Card, type ShotPlace } from '../../shared/engines'
import { lessons } from '../../shared/lesson/ports'
import type { From, Lesson, Material } from '../../shared/lesson/types'
import { go, place } from '../../shared/navigation'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { bare, short } from '../../shared/words'
import { answerOf, openConversation, showTurn, talk, type Turn } from '../conversations'
import { note } from '../../shared/ui/toast'
import { readNotes } from './cards/notes'
import { allNodes, changed, dropNode, keepNodes, nodeOf, turnOfNode } from './cards/nodes'
import { closePanel, here, openNode } from './cards/player'
import type { DeckNode } from './cards/types'
import { codeAbout, isTopic, projectOf } from './facts'
import type { Session } from './know'
import { current } from './live'
import { SLIDES } from './slides-texts'
import { session, whenRead } from './session'
import { saveTree } from './tree'

/* Slides with a voice from what is on the screen: a short answer, an explanation, one reply, the whole conversation. Here is only what they are made of; how they are made and
   shown is
   the matter of the lessons (shared/lesson/ports.ts). In the map of the conversation they are a branch, with a way back. */
export interface Where { node?: DeckNode; shot?: ShotPlace; card?: Card; turn?: Turn | null; whole?: boolean; q?: string; frag?: string; again?: boolean }
const smallParent = (s: Session, id: string) => id.startsWith('nr:') && s.tree.places.some((d) => id === `nr:${d.id}` || id.startsWith(`nr:${d.id}:`))

function gather(s: Session, w: Where): Material {
  const { doc } = s.tree, topic = isTopic(s.turns), { node: n, shot: d } = w, first = s.turns.at(0)?.text ?? ''
  const whole = !!w.whole || (!!w.q && !w.turn && !n && !d) || n?.id === doc.rootId || !!d?.whole, turn = whole ? null : w.turn ?? (n ? turnOfNode(s,
    n) : d ? s.turns.find((t) => t.id === d.turn) : null) ?? null
  const card = d && (w.card ?? d.cards.find((c) => c.key === d.now) ?? d.cards.at(0))
  const q = w.q || (n ? (n.kind === 'question' || topic ? n.label || (topic ? first : '') : n.frag || '') : d ? card?.q || d.q || d.frag || '' : w.frag || '') || (topic ? first : '')
  const at = turn ? s.turns.indexOf(turn) : -1, before = turn?.role === 'assistant' ? s.turns.slice(0, at).findLast((t) => t.role === 'user') : undefined,
    list = topic ? [] : whole ? s.turns : [before, turn].filter((t): t is Turn => !!t)
  const title = short(w.q || (n && n.id !== doc.rootId ? n.title : card?.h || (turn ? short(bare(answerOf(turn)).replace(/\s+/g, ' ').trim(), 70) : s.chat.title || doc.topic)),
    90), home = projectOf(s.chat)
  const of = (n?.id ?? d?.id ?? '') + (w.q || w.frag ? `?${short(w.q || w.frag || '', 60)}` : ''), parent = n ? n.id : d ? `nr:${d.id}` : doc.rootId
  const from: From = { src: s.chat.source, id: s.chat.id, tree: doc.id, node: of, at: home, q: w.q ?? '', parent, turn: turn?.id ?? '', whole: whole ? 1 : 0,
    title: s.chat.title || title }
  return {
    title, q: short(q, 1200), asked: w.q ?? '', src: s.chat.source, topic, says: slSays(list), told: n ? (n.world || n.d ? readNotes(n) : '') : card ? Shot.said(card) : '',
      turns: list.length, whole, turn: turn?.id ?? '', of, parent, from,
    key: [doc.id, turn?.id ?? '', whole ? 'w' : ''].join('|'), tree: { id: doc.id }, facts: topic && !home ? null : () => codeAbout({ chat: s.chat, turns: s.turns,
      turn: turn ?? undefined, whole, q, frag: n?.frag ?? '' }),
    ready: (t, kick) => rooted(s, t, kick, { of, parent, turn: turn?.id ?? '', size: list.length }),
  }
}
/** A branch leads to them. */
function rooted(s: Session, t: Lesson, kick: string, o: { of: string; parent: string; turn: string; size: number }): void {
  const { nodes, rootId } = s.tree.doc, parent = Object.hasOwn(nodes, o.parent) || smallParent(s, o.parent) ? o.parent : rootId
  const n = {
    id: `s${Math.random().toString(36).slice(2, 10)}`, parent, title: t.topic, label: '', frag: '', named: 1, guess: '', explained: 0, kind: 'slides', lesson: t.id, of: o.of,
      kick, from: -1, at: Date.now(), turn: o.turn, size: o.size,
    ...(t.crew ? { crew: 1 } : {}), mark: '', world: null, slides: [],
  }
  keepNodes(s, n)
  changed()
}
/** Slides that were made of the same place and are still about all of it. Who has chosen the agents since then gets new ones. */
function madeOf(s: Session, o: Pick<Material, 'of' | 'turn' | 'whole' | 'turns'>): DeckNode | undefined {
  const crew = !!settings.get().crew
  return allNodes(s).filter((n) => n.kind === 'slides' && n.of === o.of && n.turn === o.turn && (!o.whole || n.size >= o.turns) && (!crew || n.crew)).sort((a,
    b) => b.at - a.at).at(0)
}
export function hasSlides(s: Session, w: { node?: DeckNode; turn?: Turn; whole?: boolean }): boolean {
  return !!madeOf(s, { of: w.node?.id ?? '', turn: w.whole ? '' : w.turn?.id ?? w.node?.turn ?? '', whole: !!w.whole, turns: s.turns.length })
}

export function makeSlides(w: Where): void {
  const s = session.get()
  if (!s) { whenRead(() => makeSlides(w)); return }
  const o = gather(s, w), old = w.again ? undefined : madeOf(s, o)
  if (!o.says.length && !o.told && !o.q) { note(textsNow(SLIDES).none); return }
  if (old) void openSlides(s, old); else lessons.fromMaterial(o)
}
export async function openSlides(s: Session, n: DeckNode): Promise<void> {
  if (await lessons.open(String(n.lesson))) return
  dropNode(s, n.id)
  saveTree(s.tree, (doc) => { const { [n.id]: _gone, ...nodes } = doc.nodes; void _gone; return { ...doc, nodes, shape: doc.shape?.filter((r) => r[0] !== n.id) } })
  changed()
  note(textsNow(SLIDES).gone)
}

/** A question that asks for slides, or everything for who has chosen them: true when it was taken. */
export function takesSlides(o: { q?: string; turn?: Turn; frag?: string; whole?: boolean; want?: string; node?: string }): boolean {
  const s = session.get(), q0 = o.q ?? '', asks = slAsks(q0)
  if (!s || o.want || (!asks && settings.get().tell !== 'slides')) return false
  const each = asks && !!Aim.each(q0), q = each || !asks ? q0 : slSubject(q0), at = here(), node = nodeOf(s, o.node ?? (asks ? at?.id ?? null : null)),
    open = node?.world || node?.d ? node : undefined
  if (asks && !q) { makeSlides(open ? { node: open } : o.turn && !isTopic(s.turns) ? { turn: o.turn } : { whole: true }); return true }
  const seen = each && !o.turn ? current() : null
  if (seen?.api.card) { makeSlides({ shot: seen.d, card: seen.api.card, q }); return true } // the things they speak of stand in the short answer before their eyes
  if (isTopic(s.turns)) makeSlides({ whole: true, ...(q && q !== s.turns[0].text ? { q } : {}) })
  else makeSlides({ turn: o.turn, whole: o.whole, ...(q ? { q } : {}), ...(o.frag ? { frag: o.frag } : {}) })
  return true
}
export { nrSlides as namesSlides }

/* ---- the way back ---- */
/** Opens the conversation, and runs when what lies with it has been read. */
export function inside(from: Pick<From, 'src' | 'id' | 'tree'>, run: (s: Session) => void): void {
  const { chat } = talk.get()
  if (chat?.source === from.src && chat.id === from.id) go({ v: 'chats', s: from.src, c: from.id, p: '~' }); else openConversation({ source: from.src, id: from.id })
  const ready = () => { const s = session.get(); if (!s || s.tree.doc.id !== from.tree) return false; run(s); return true }
  if (ready()) return
  const end = session.subscribe(() => { if (ready() || place.get()?.v !== 'chats') end() })
}
const idOf = (from: From) => from.node.split('?')[0]
export const backTo = (from: From): void => inside(from, (s) => {
  const id = idOf(from), n = nodeOf(s, id), d = s.tree.places.find((x) => x.id === id)
  if (n) { openNode(n.id); return }
  if (d?.node) { openNode(d.node); return }
  closePanel()
  if (from.turn || d) showTurn(from.turn || d!.turn)
})
export const messageOf = (from: From, n: number): void => inside(from, (s) => { closePanel(); const t = s.turns.find((x) => x.n === n - 1); if (t) showTurn(t.id) })
/** Gathers the same once more, for new slides. */
export function gatherAgain(from: From): Promise<Material | null> {
  return new Promise((done) => {
    const late = setTimeout(() => done(null), 15_000)
    inside(from, (s) => {
      clearTimeout(late)
      const id = idOf(from), n = nodeOf(s, id), d = s.tree.places.find((x) => x.id === id), q = from.q ? { q: from.q } : {}
      done(gather(s, n ? { node: n, ...q } : d ? { shot: d, ...q } : from.whole ? { whole: true, ...q } : { turn: s.turns.find((t) => t.id === from.turn), ...q }))
    })
  })
}
