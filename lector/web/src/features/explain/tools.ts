import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { Deck, type Block } from 'lector:engine'
import { DeckForms } from 'lector:forms'
import { NRMORE } from 'lector:near'
import { dkForms } from 'lector:texts'
import { isOldForm, OldForm } from './cards/OldForms'
import { blockOf } from './cards/blocks'

/* The forms of the cards are tools of a short answer too: it may take one of them, and it is drawn as on a card. */
export interface Tool { for: string[]; spec: string; clean: (b: object) => object | null; draw: (s: HTMLElement, b: Block) => void }
let all: Record<string, Tool> | null = null
export function moreTools(): Record<string, Tool> {
  if (all) return all
  all = {}
  const said = dkForms().split('\n- ').map((x) => x.replace(/^- /, ''))
  for (const [name, wants] of Object.entries(NRMORE)) {
    const x = said.find((y) => y.startsWith(`"${name}":`))
    if (!x) continue
    all[name] = {
      for: wants, spec: x.slice(name.length + 3).trim().replace(`"block":"${name}",`, ''),
      clean(b) { const r = Deck.form({ ...b, block: name }) ?? blockOf({ ...b, block: name }); return r ? { ...r, block: name, tool: name } : null },
      draw(s, b) {
        s.classList.add('bk', name)
        if (isOldForm({ ...b, block: name })) createRoot(s).render(createElement(OldForm, { b: { ...b, block: name } }))
        else DeckForms.DRAW[name]?.(s, b)
      },
    }
  }
  return all
}
