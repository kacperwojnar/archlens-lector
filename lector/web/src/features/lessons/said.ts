import type { Line, Slide } from '../../shared/lesson/types'
import { fold } from '../../shared/words'

/* Where the narrator speaks about something on a slide. A model ties its sentences to the parts it has in mind, and hardly ever to all of them. Whoever points at one that
   was left out is led to the sentence that comes closest: a click or marked words always lead somewhere. */
export interface Pointed {
  /** the element of a stage, and which part of it, from 1; on a slide without a stage the bullet */
  el?: string; part?: number
  /** a line of the code, from 1 as it stands there */
  row?: number
  /** what is written there; marked: somebody has chosen these very words */
  words?: string; marked?: boolean
}

/** The lines of the code that a sentence is about, counted as they stand on the slide. */
export function rowsOf(line: Line | undefined, code0: number): [from: number, to: number] {
  const [a, b] = line?.c ?? [0, 0], shift = code0 > 1 && a >= code0 ? code0 - 1 : 0
  return [a - shift, b - shift]
}

const wordsOf = (s: string): string[] => fold(s).match(/[\p{L}_]{4,}|\p{N}{2,}/gu) ?? []
/** The same word with another ending: "bank" and "banku", "numer" and "numery". */
function alike(a: string, b: string): boolean {
  const n = Math.min(a.length, b.length), stem = Math.max(4, n - 2)
  return a === b || (n >= 4 && Math.abs(a.length - b.length) < 4 && a.slice(0, stem) === b.slice(0, stem))
}
/** The first of these sentences that says most of the words, and at least so many of them; -1 when none does. */
function best(lines: Line[], among: number[], words: string, least = 1): number {
  const want = [...new Set(wordsOf(words))]
  let top = least - 1, at = -1
  for (const i of among) {
    const said = wordsOf(`${lines[i].t} ${lines[i].k ?? ''}`), n = want.filter((w) => said.some((x) => alike(w, x))).length
    if (n > top) { top = n; at = i }
  }
  return at
}
const found = (...all: number[]): number => all.find((i) => i >= 0) ?? 0

/** The sentence from which the narrator goes on. */
export function lineFor(s: Slide, { el = '', part = 0, row = 0, words = '', marked = false }: Pointed): number {
  const { lines } = s, all = [...lines.keys()], numberOf = (l: Line) => (el ? l.p ?? 0 : l.s)
  if (row) {
    const code0 = Number(s.els?.find((x) => x.id === el)?.code0 ?? s.code0) || 0
    const told = all.filter((i) => lines[i].c && (!el || lines[i].e === el)).map((i) => { const [from, to] = rowsOf(lines[i], code0); return { i, from, to } })
    /* the one that is about the fewest lines says most about this one; between two of them it is the one above */
    const inside = told.filter((x) => x.from <= row && row <= x.to).sort((a, b) => a.to - a.from - (b.to - b.from))
    const above = told.filter((x) => x.to < row).sort((a, b) => b.to - a.to)
    const at = [...inside, ...above, ...told].at(0)
    if (at) return at.i
  }
  const own = all.filter((i) => (el ? lines[i].e === el : part > 0 && lines[i].s > 0)), exact = part ? own.filter((i) => numberOf(lines[i]) === part) : own
  if (exact.length) return found(marked ? best(lines, exact, words) : -1, exact[0])
  /* the part itself is not spoken about: what is said of its words, or of the part before it */
  if (own.length) return found(best(lines, own, words), best(lines, all, words, 2), own.findLast((i) => numberOf(lines[i]) < part) ?? own[0])
  /* nothing is said about the element: a headline is the whole slide, anything else goes with what stands before it */
  const i = s.els?.findIndex((x) => x.id === el) ?? -1, head = !marked && (i < 0 || s.els![i].tool === 'title')
  if (head) return 0
  const before = s.els?.slice(0, Math.max(0, i)).findLast((x) => lines.some((l) => l.e === x.id))
  return found(best(lines, all, words), before ? lines.findIndex((l) => l.e === before.id) : -1)
}

/** Its words, with a space between two that stand beside each other: a name and what is said under it are not one word. */
const textOf = (n: Node): string => (n.nodeType === 3 ? n.nodeValue ?? '' : [...n.childNodes].map(textOf).join(' '))
const placeIn = (e: Element | null) => (e?.parentElement ? [...e.parentElement.children].indexOf(e) + 1 : 0)
/** What stands on a slide at this place; null beside everything that is told there. */
export function pointedAt(on: Element): Pointed | null {
  const box = on.closest<HTMLElement>('[data-el]'), row = on.closest('#code .ln'), li = on.closest('#pts li'), p = on.closest<HTMLElement>('[data-p]'), whole = p ?? li
  if (!box && !row && !li && !on.closest('#st')) return null
  return { el: box?.dataset.el, part: Number(p?.dataset.p) || placeIn(li), row: placeIn(row), words: whole ? textOf(whole) : on.childElementCount ? '' : textOf(on) }
}
/** The sentence that belongs to words which somebody has marked, on the slide or in what the narrator says. */
export function lineOfMarked(s: Slide, on: Element, words: string): number {
  const said = on.closest('#cap span')
  return said ? placeIn(said) - 1 : lineFor(s, { ...pointedAt(on), words, marked: true })
}
