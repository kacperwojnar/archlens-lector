import { connected } from '../../shared/api'
import { createStore } from '../../shared/store'
import { fold } from '../../shared/words'
import { spotOf } from './forms'
import { isShown, pastedTalks } from './store'
import { cleanText } from './turns'
import { keyOf, type Chat, type Turn } from './types'

/* The field above the list. Titles answer at once, what was said in a conversation a moment later: the server keeps the words of
   all of them (lector/conversations/find.py). */
export interface Hit { n: number; count: number; before: string; match: string; after: string }
export interface Asked { text: string; source: string; project: string; since: string }
export const NO_FILTER: Asked = { text: '', source: '', project: '', since: '' }
export const asked = createStore<Asked>(NO_FILTER)

/** hits belong to the words q. on: the search goes on. left: conversations that are not read yet. */
interface Found { q: string; hits: Record<string, Hit>; left: number; on: boolean }
const NOTHING: Found = { q: '', hits: {}, left: 0, on: false }
export const found = createStore<Found>(NOTHING)

export const wordsOf = (text: string): string => fold(text.trim()).replace(/\s+/g, ' ')
export const hitIn = (f: Found, a: Asked, c: Chat): Hit | null => (f.q && f.q === wordsOf(a.text) ? f.hits[keyOf(c)] ?? null : null)

const warm = async () => { void (await connected()).local?.get('api/find?q=').catch(() => {}) }
/** The reading starts before the first letter. */
export const beginSearch = (): void => void warm()

function inPasted(q: string): Record<string, Hit> {
  const words = q.split(' '), out: Record<string, Hit> = {}
  for (const p of pastedTalks()) {
    const i = p.turns.findLastIndex((t) => { const f = fold(t.text); return words.every((w) => spotOf(w, f)) })
    if (i < 0) continue
    const text = cleanText(p.turns[i].text), f = fold(text), [at, long] = f.includes(q) ? [f.indexOf(q), q.length] : spotOf(words[0], f) ?? [0, 0]
    const before = (at > 60 ? '…' : '') + text.slice(Math.max(0, at - 60), at)
    out[keyOf({ source: 'paste', id: p.id })] = { n: p.turns[i].n ?? i, count: 1, before, match: text.slice(at, at + long), after: text.slice(at + long, at + long + 120) }
  }
  return out
}

let run = 0
let timer: ReturnType<typeof setTimeout> | undefined
async function find(q: string): Promise<void> {
  const mine = ++run, mineHits = inPasted(q), { local } = await connected()
  const got = local ? await local.get<{ found?: Record<string, Hit>; left?: number }>(`api/find?q=${encodeURIComponent(q)}`).catch(() => null) : null
  if (mine !== run) return
  found.set({ q, hits: { ...mineHits, ...got?.found }, left: got?.left ?? 0, on: !!got?.left })
  if (got?.left) timer = setTimeout(() => { if (mine === run) void find(q) }, 400)
}

export function ask(some: Partial<Asked>): void {
  const was = wordsOf(asked.get().text)
  asked.set((now) => ({ ...now, ...some }))
  const q = wordsOf(asked.get().text)
  if (q === was) return
  run++
  clearTimeout(timer)
  if (q.length < 2) { found.set(NOTHING); return }
  found.set((now) => ({ ...now, on: true }))
  timer = setTimeout(() => void find(q), 200)
}

export function shownOf(all: Chat[], a: Asked, f: Found, now = Date.now()): Chat[] {
  const words = wordsOf(a.text).split(' ').filter(Boolean), since = a.since ? now - Number(a.since) * 864e5 : 0
  return all.filter((c) => {
    if (!isShown(c) || (a.project && c.project !== a.project) || (since && Date.parse(c.updated ?? '') < since)) return false
    if (a.source && !(a.source === 'web' ? c.link : c.source === a.source && !c.link)) return false
    const title = fold(`${c.title ?? ''} ${c.project ?? ''}`)
    return words.every((w) => spotOf(w, title)) || !!hitIn(f, a, c)
  }).sort((x, y) => String(y.updated ?? '').localeCompare(String(x.updated ?? '')))
}

/* ---- the places in the open conversation that hold the words, one after another ---- */
export interface Seek { key: string; words: string[]; n: number; step: number }
export const seek = createStore<Seek | null>(null)
export const seekIn = (c: Chat, hit: Hit): void => seek.set({ key: keyOf(c), words: found.get().q.split(' '), n: hit.n, step: 0 })

/** The turns that hold all of the words; when none does, those that hold any. */
export function placesOf(turns: Turn[], words: string[]): Turn[] {
  const folded = turns.map((t) => fold(t.text))
  const all = turns.filter((_, i) => words.every((w) => spotOf(w, folded[i])))
  return all.length ? all : turns.filter((_, i) => words.some((w) => spotOf(w, folded[i])))
}

const MOST = 400
/** The words where they stand on the page. */
export function rangesIn(box: Element, words: string[]): Range[] {
  const acceptNode = (x: Node) => (x.parentElement?.closest('.tk-do,.tk-who') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, { acceptNode })
  const parts: [Text, string][] = [], out: Range[] = []
  /* letter by letter, so that a place in the folded text is the same place in the real one */
  const same = (s: string) => [...s].map((c) => { const f = fold(c); return f.length === c.length ? f : c }).join('')
  while (walk.nextNode()) parts.push([walk.currentNode as Text, same((walk.currentNode as Text).data)])
  const add = (node: Text, at: number, long: number) => { const r = document.createRange(); r.setStart(node, at); r.setEnd(node, at + long); out.push(r) }
  const exact = (what: string) => {
    for (const [node, f] of parts) for (let i = f.indexOf(what); i >= 0 && out.length < MOST; i = f.indexOf(what, i + what.length)) add(node, i, what.length)
  }
  exact(words.join(' '))
  if (!out.length && words.length > 1) words.forEach(exact)
  for (const w of words) {
    if (parts.some(([, f]) => f.includes(w))) continue
    for (const [node, f] of parts) for (const m of spots(w, f)) if (out.length < MOST) add(node, m[0], m[1])
  }
  return out.sort((a, b) => a.compareBoundaryPoints(Range.START_TO_START, b))
}
function* spots(word: string, f: string): Generator<[number, number]> {
  for (let from = 0, s; (s = spotOf(word, f.slice(from)));) { yield [from + s[0], s[1]]; from += s[0] + s[1] }
}
