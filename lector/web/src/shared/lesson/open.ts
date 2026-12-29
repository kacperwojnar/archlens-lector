import type { Lesson, Material } from './types'

/* The lesson that is open. The questions to a model (lector/web/deck/slides.js) read it under these names; everything else goes through features/lessons. */
export let L: Lesson | null = null
export let cur = 0
/** What the newest slides were made of: a remark about them is answered from it. */
export let slLast: Material | null = null
export const standAt = (lesson: Lesson | null, slide: number): void => { L = lesson; cur = slide }
export const madeOf = (o: Material | null): void => { slLast = o }
