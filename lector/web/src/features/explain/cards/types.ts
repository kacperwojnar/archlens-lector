import type { Block, DeckCard, Depth, Offer, Stop } from 'lector:engine'
import type { Frame, Term } from '../../../shared/engines'
import type { Turn } from '../../conversations'

/* An explanation made of cards, as it lies in the tree: a node whose world has a stage. The names are those of the old page. */
export type { Block, DeckCard, Depth, Offer }
export type Way = 'on' | 'deeper' | 'side'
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
  made: string[]
  /** for whom it was written, and where the person has moved it */
  who?: Depth
  at?: Depth
  field?: string
  whom?: string
  ways?: Partial<Record<Way, { q: string; why: string }>>
  [more: string]: unknown
}
export interface World { kick: string; title: string; gist: string; todo: string; place: string;
  links: { to: string; how: string }[]; next: string[]; stage?: Deck; [more: string]: unknown }
export interface DeckNode {
  id: string; parent: string | null; title: string; kind: string; label: string; frag: string; turn: string; at: number; size: number; world: World | null
  named?: number; all?: number; lang?: string; lean?: string; joins?: string[]; brief?: { who?: Depth; [more: string]: unknown }; [more: string]: unknown
}
/** Something more that was asked for: an angle (a), another way to say one card (re, how), a depth (level), a wish in own words. */
export interface Job {
  id: string; a?: string; t?: string; re?: string; how?: string; wish?: string; level?: Depth
  cards?: DeckCard[]; first?: string; got?: number; err?: string; stop?: AbortController
}
export type CardStop = Stop<Frame, Job>

/** What is asked for. The words of lector/deck read and write this object, so its names are theirs. */
export interface Want {
  q?: string; turn?: Turn; frag?: string; whole?: boolean; parent?: string; lean?: string; exact?: boolean; plain?: boolean; short?: string
  tell?: 'show'; brief?: DeckNode['brief']; depth?: Depth; job?: Job; whom?: { who?: string; field?: string; whom?: string }
  /** a question about everything that was explained; two explanations whose connection is asked for; where a slip of the map stood */
  tree?: boolean; joins?: string[]; near?: { x: number; y: number }
  /** which of its proposed ways led here */
  way?: string
  past?: string[]; made?: DeckCard[]; grows?: DeckCard | null; grewKey?: string;
  chapters?: { k: string; c: DeckCard }[]; told?: boolean; ended?: boolean; grasp?: string; noted?: boolean
}
