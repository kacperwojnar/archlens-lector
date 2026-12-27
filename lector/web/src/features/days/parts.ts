import type { Part } from './types'

/* The four parts of a day: facts on the left, what was made of them on the right. Their place never changes, as the parts of a
   brain keep theirs, so the eye knows where to look. The first kind of each is the one that claims least. */
export const PARTS: { id: Part; figure: string; x: number; y: number; kinds: string[] }[] = [
  { id: 'done', figure: 'trophy', x: -430, y: -190, kinds: ['said', 'checked'] },
  { id: 'think', figure: 'bulb', x: 430, y: -190, kinds: ['idea', 'decision', 'learned', 'doubt'] },
  { id: 'open', figure: 'door', x: -430, y: 210, kinds: ['unfinished', 'problem', 'question', 'waiting'] },
  { id: 'sum', figure: 'knot', x: 430, y: 210, kinds: ['guess', 'seen'] },
]
