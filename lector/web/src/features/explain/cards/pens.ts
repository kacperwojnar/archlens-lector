import { Shot } from '../../../shared/engines'
import { settings } from '../../../shared/settings/settings'
import { createStore } from '../../../shared/store'
import type { Session } from '../know'
import { askModel } from '../model'
import { cardsOf, changed, isDeck, keepNodes } from './nodes'
import type { CardStop, DeckCard, DeckNode } from './types'

/** The drawings that are being made now, as far as they are, by the card. */
export const pens = createStore<Record<string, string>>({})
export const put = (id: string, svg: string | null) => pens.set((was) => {
  const rest = Object.fromEntries(Object.entries(was).filter(([key]) => key !== id))
  return svg === null ? rest : { ...rest, [id]: svg }
})

/** The picture of a chapter is drawn when somebody comes near it, two at a time, and kept with the lesson. */
export function drawNear(s: Session, n: DeckNode, at: CardStop | undefined): void {
  if (settings.get().draw === false || !isDeck(n)) return
  const { cards } = cardsOf(n), from = at?.c ? Math.max(0, cards.indexOf(at.c)) : 0
  cards.slice(from, from + 3).filter((c) => c.rich && c.draw && !c.pic && !c.svg && !c.grows && !c.nopic && pens.get()[c.id] == null)
    .slice(0, Math.max(0, 2 - Object.keys(pens.get()).length)).forEach((c) => void draw(s, n, c, at))
}
async function draw(s: Session, n: DeckNode, c: DeckCard, at: CardStop | undefined): Promise<void> {
  const face = c.lv[c.base]!, prompt = Shot.drawing({ lang: settings.get().lang, of: c.draw!, about: `${face.h}\n${face.say}` })
  let have = ''
  put(c.id, '')
  try {
    const text = await askModel(s, prompt, {
      kind: 'draw', signal: new AbortController().signal,
      onText(t) { const svg = Shot.svgOf(t); if (svg.length > have.length + 160) { have = svg.slice(0, svg.lastIndexOf('>') + 1); put(c.id, have) } },
    })
    const got = Shot.read(text, {})
    if (got.svg && Shot.picture(document.createElement('div'), got.svg)) { c.svg = got.svg; c.seen = got.h } else c.nopic = true
  } catch { c.nopic = true } // the words stand, and "Draw it" asks again
  put(c.id, null)
  if (c.svg) keepNodes(s, n)
  changed()
  drawNear(s, n, at)
}
