import type { Block, DeckCard, Depth, Hook, Offer, Stop } from 'lector:engine'
import type { Frame, Term } from '../../../shared/engines'
import type { Brief, Deal, Source, Topic } from 'lector:texts'
import type { Turn } from '../../conversations'
import type { Actor, Every } from 'lector:ways'
import type { Frac } from 'lector:fractal'

/* An explanation made of cards, as it lies in the tree: a node whose world has a stage. The names are those of the saved trees. */
export type { Block, DeckCard, Depth, Offer }
export type Way = 'on' | 'deeper' | 'side'
/** How it is told: with cards, one by one, in an imagined place, or as a fractal that is gone into. */
export type Tell = 'show' | 'all' | 'world' | 'fractal'
export interface Deck {
  /** the way of explaining it was made in: '' for the usual one, 'learn' for a lesson */
  lean: string
  cards: DeckCard[]
  base: string
  offer: Offer[]
  came: { k: string; t: string; q: string }[]
  words: Term[]
  rule: string
  not: string
  /** what keeps it in the memory: a picture in words, and the engraving that shows it */
  hook?: Hook | null
  made: string[]
  /** for whom it was written, and where the person has moved it */
  who?: Depth
  at?: Depth
  field?: string
  whom?: string
  /** what the person came for, as it was understood; they can put it right */
  got?: string
  /** the picture that stands with the answer, before all parts */
  key?: Block | null
  /** of a show of a whole field: the topics that lie further, its sources, and when it was looked up, or up to when it is remembered */
  map?: Topic[]; src?: Source[]; seen?: string; mem?: string
  ways?: Partial<Record<Way, { q: string; why: string }>>
  [more: string]: unknown
}
export interface World { kick: string; title: string; gist: string; todo: string; place: string;
  links: { to: string; how: string }[]; next: string[]; stage?: Deck
  /** told one by one */
  every?: Every
  /** told as a fractal: its parts, each under its address */
  frac?: Frac
  /** told in an imagined place: who stands there for whom, its question, and where the picture stops being true */
  cast?: Actor[]; pull?: string; open?: string; limit?: string
  [more: string]: unknown }
export interface DeckNode {
  id: string; parent: string | null; title: string; kind: string; label: string; frag: string; turn: string; at: number; size: number; world: World | null
  /** the scenes of an imagined place, as they were saved */
  slides?: unknown
  /** the same told in the other ways; one that is only being made, or looked for, is a node of its own until then (of: whose it is) */
  alts?: Partial<Record<Tell, { world: World | null; slides: unknown }>>; of?: string; tell?: Tell
  named?: number; all?: number; lang?: string; lean?: string; joins?: string[]; brief?: Brief | null; [more: string]: unknown
  /** the versions before the last remark, those that were taken back, and what was said about it */
  was?: Version[]; then?: Version[]; notes?: { t: string; p: string }[]; redone?: number
}
export interface Version { world: World | null; slides: unknown; title: string; note: string; at: number }
/** Something more that was asked for: an angle (a), another way to say one card (re, how), a depth (level), a wish in own words. */
export interface Job {
  id: string; a?: string; t?: string; re?: string; how?: string; wish?: string; level?: Depth
  cards?: DeckCard[]; first?: string; got?: number; err?: string; stop?: AbortController; snap?: Version
  /** something that was agreed and is missing: it is written without a word, and stands after this card */
  quiet?: boolean; after?: string
}
export type CardStop = Stop<Frame, Job>

/** What is asked for. The files of lector/web/deck read and write this object, so its names are theirs. */
export interface Want {
  q?: string; turn?: Turn; frag?: string; whole?: boolean; parent?: string; lean?: string; exact?: boolean; plain?: boolean; short?: string
  /** the short answer in pictures that they come from: the page begins with it */
  strip?: { h: string; pic: object }
  tell?: Tell; brief?: DeckNode['brief']; depth?: Depth; job?: Job; whom?: { who?: string; field?: string; whom?: string; got?: string }
  /** what the remark comes to, settled before anything is written */
  deal?: Deal
  /** only what came after this message; what is before it was explained already */
  more?: number
  /** a question about everything that was explained; two explanations whose connection is asked for; where a slip of the map stood */
  tree?: boolean; joins?: string[]; near?: { x: number; y: number }
  /** this one is written again after a remark (refine), or by another brief (brow); old is what it was, stood the card on the screen */
  node?: DeckNode; refine?: string; brow?: boolean; stood?: string; old?: Version; back?: Partial<DeckNode>
  /** made again: in another place, more exactly, or as another way of the same */
  again?: { place: string }; deep?: boolean; swap?: DeckNode
  /** it is written for the one page: the answer with its picture first, no depths ahead of time */
  page?: boolean
  /** the choice before a lesson is not asked for */
  now?: boolean
  /** slides with a voice about a typed topic */
  slides?: boolean; topic?: boolean
  /** how often the web was searched for it: only what was really looked up counts as looked up */
  looked?: number
  /** which of its proposed ways led here */
  way?: string
  past?: string[]; made?: DeckCard[]; grows?: DeckCard | null; grewKey?: string;
  chapters?: { k: string; c: DeckCard }[]; told?: boolean; ended?: boolean; grasp?: string; noted?: boolean
}
