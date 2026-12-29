import { createStore, useStore } from '../store'
import { keep, kept } from './storage'

/* The look of what is shown: explanations, lessons, maps. The program around them has its own (theme.ts). Collage is the first one;
   the others are kept for those who chose them, and "current" are the AR glasses. */
const LOOKS = ['kolaz', 'porcelana', 'grafit', 'tusze', 'current'] as const
export type Look = (typeof LOOKS)[number]

const isLook = (name: unknown): name is Look => (LOOKS as readonly unknown[]).includes(name)

function first(): Look {
  const name = kept<unknown>('look', '')
  return !isLook(name) || (name === 'current' && !kept('lookPicked', false)) ? 'kolaz' : name
}

export const look = createStore<Look>(first())
export const useLook = (): Look => useStore(look)

export function showLook(name: Look): void {
  const page = document.documentElement
  if (name === 'current') delete page.dataset.look
  else page.dataset.look = name
}

export function chooseLook(name: unknown): void {
  const next = isLook(name) ? name : 'kolaz'
  keep('lookPicked', true)
  keep('look', next)
  showLook(next)
  look.set(next)
}
