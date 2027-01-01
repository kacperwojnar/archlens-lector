/* The files that archlens and Lector share, read from archlens/archlens/web (build/shared-files.ts). */
import { Plate } from 'archlens:plate'
import { Press } from 'archlens:press'
import 'archlens:prints'
import { Aim } from 'archlens:aim'
import { Kit } from 'archlens:kit'
import { Mind } from 'archlens:mind'
import { Real } from 'archlens:real'
import { Shot } from 'archlens:shot'
import { Guide } from 'archlens:guide'
import { Stage } from 'archlens:stage'
import { Strip } from 'archlens:strip'
import 'archlens:shot.css'

export { Aim, Guide, Kit, Mind, Plate, Press, Real, Shot, Stage, Strip }
export type { GuideTopic, Kept, Own } from 'archlens:guide'
export type { Lights, StripData } from 'archlens:strip'
export type { Api, Card, Marks, Note, Page, Place as ShotPlace, Request, RunOptions } from 'archlens:shot'
export type { Box, Frame, Step, Term } from 'archlens:stage'
export type { MindMap, Point, Thought, Thread, Tool } from 'archlens:mind'

/** The engraving that fits some words. */
export const figureFor = (words: string): string => Press.named(words) || Press.pick(words, null, Press.hash(words))
