import { createStore, useStore } from '../store'
import { keep, kept } from './storage'

/* Collage is the look of the page. The others are kept for those who chose them; "current" are the AR glasses. */
const COLOURS = { kolaz: '#f7f4ed', porcelana: '#e9ecf0', grafit: '#18191b', tusze: '#eef0f7', current: '#000000' }
export type Look = keyof typeof COLOURS

const isLook = (name: unknown): name is Look => typeof name === 'string' && Object.hasOwn(COLOURS, name)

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
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', COLOURS[name])
}

export function chooseLook(name: unknown): void {
  const next = isLook(name) ? name : 'kolaz'
  keep('lookPicked', true)
  keep('look', next)
  showLook(next)
  look.set(next)
}
