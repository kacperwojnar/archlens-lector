/* The files that archlens and Lector share, read from archlens/archlens/web (build/shared-files.ts). */
import { Press } from 'archlens:press'
import 'archlens:prints'
import { Aim } from 'archlens:aim'
import { Mind } from 'archlens:mind'
import { Real } from 'archlens:real'
import { Shot } from 'archlens:shot'
import 'archlens:shot.css'

export { Aim, Mind, Press, Real, Shot }
export type { Api, Card, Note, Page, Place as ShotPlace, Request, RunOptions } from 'archlens:shot'
export type { MindMap, Thought, Thread } from 'archlens:mind'

/** The engraving that fits some words. */
export const figureFor = (words: string): string => Press.named(words) || Press.pick(words, null, Press.hash(words))
