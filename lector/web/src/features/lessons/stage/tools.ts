import type { GraphNode, GraphWay } from 'lector:slidekit'
import type { Piece } from '../../../shared/lesson/types'

/* What each of our own tools holds after deck/slidekit.js has made it safe. */
type Mark = '' | 'good' | 'bad'
export interface End { id: string; p: string }
export interface Own {
  title: { over: string }
  statement: { t: string; sub: string }
  points: { as: 'list' | 'count' | 'check'; items: string[] }
  text: { h: string; t: string }
  term: { w: string; d: string; not: string }
  said: { items: { who: string; t: string; k: Mark }[] }
  code: { code: string; code0: number; file: string }
  drawing: { svg: string }
  figure: { f: string; t: string }
  figures: { by: 'then' | 'and' | 'versus' | 'or'; items: { f: string; n: string; t: string }[] }
  graph: { nodes: GraphNode[]; ways: GraphWay[] }
  layers: { items: { n: string; t: string; k: '' | 'main' | 'bad' }[] }
  chart: { as: 'bars' | 'line'; u: string; items: { l: string; v: number }[]; mark: number; t: string; from: string }
  timeline: { items: { at: string; t: string; k: Mark }[] }
  tree: { items: { p: string; t: string; k: '' | 'new' | 'changed' | 'gone' | 'main' }[] }
  live: object
  callout: { t: string; to: End }
  arrow: { from: End; to: End; t: string }
  frame: { t: string; k: Mark }
}
export type Is<T extends keyof Own> = Piece & Own[T]
export const isA = <T extends keyof Own>(x: Piece, tool: T): x is Is<T> => x.tool === tool

/** What the narrator says about one element right now. part: 0 is all of it; seen: the parts that were told already. */
export interface Tell { on: boolean; part: number; seen: ReadonlySet<number>; words: string }
export const QUIET: Tell = { on: false, part: 0, seen: new Set(), words: '' }
/** The class of its part number i (from 1): it is told, it was told, or it still comes. */
export const partClass = (t: Tell, i: number): string => (!t.on || !t.part ? '' : i === t.part ? 'now' : t.seen.has(i) ? 'past' : 'fut')
