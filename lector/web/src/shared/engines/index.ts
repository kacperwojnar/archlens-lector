/* The files that archlens and Lector share, read from archlens/archlens/web (build/shared-files.ts). */
import { Press } from 'archlens:press'
import 'archlens:prints'
import { Mind } from 'archlens:mind'

export { Mind, Press }
export type { MindMap, Thought, Thread } from 'archlens:mind'

/** The engraving that fits some words. */
export const figureFor = (words: string): string => Press.named(words) || Press.pick(words, null, Press.hash(words))
