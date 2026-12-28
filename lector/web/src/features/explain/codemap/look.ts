import type { Session } from '../know'
import { changed, draftOf, dropDraft, isMap, newId, nodeOf, putDraft } from '../cards/nodes'
import { here, nodeNow } from '../cards/player'
import type { DeckNode } from '../cards/types'
import type { Drawing, Spots, Wish } from './types'

/* What this page knows of a map that is open and does not keep: the places that light up, how far the agent is, what went wrong. */
export interface Look {
  /** null: they are still looked for */
  spots?: Spots | null
  /** a drawing that somebody has made in archlens; own: it is on the map already */
  lens?: string
  /** the agent is still at it, and what it does; checked: the code still confirms it; torn: the riddle is out */
  draft?: boolean; doing?: string; checked?: boolean; torn?: boolean
  err?: string; signedOut?: boolean; wish?: Wish
}
const looks = new Map<string, Look>()
export const lookOf = (n: DeckNode): Look => looks.get(n.id) ?? looks.set(n.id, {}).get(n.id)!
export function amend(n: DeckNode, more: Look): void { Object.assign(lookOf(n), more); changed() }
export const drawingOf = (n: DeckNode): Drawing | null => (n.d as Drawing | null | undefined) ?? null

/** What is only looked at is no part of the tree. Its place there is the one from which it was opened. */
const TEMP = 'look*'
export const isTemp = (n: DeckNode): boolean => n.id.startsWith(TEMP)
let last = ''
export function temp(s: Session, more: Partial<DeckNode>, look: Look = {}): DeckNode {
  if (last && draftOf(s, 'look', last as 'show')) dropDraft(s, TEMP + last)
  looks.delete(TEMP + last)
  last = newId('')
  const n: DeckNode = { id: TEMP + last, parent: s.tree.doc.rootId, title: '', kind: 'map', label: '', frag: '', turn: '', at: Date.now(), size: 0, world: null, ...more }
  looks.set(n.id, look)
  putDraft(s, n)
  return n
}
/** From where something new grows: the map that is open, or what it was opened from. */
export const homeOn = (s: Session, n: DeckNode | undefined): string => (n && !isTemp(n) && nodeOf(s, n.id) ? n.id : n?.parent) || s.tree.doc.rootId
export const mapNow = (): DeckNode | undefined => { const n = nodeNow(); return here() && isMap(n) ? n : undefined }
