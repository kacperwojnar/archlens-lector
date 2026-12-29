import { mdCheckAsk, mdDeal, mdDealAsk, mdLacks, mdSettle } from 'lector:texts'
import { textsNow } from '../../../shared/texts'
import type { Session } from '../know'
import { askModel } from '../model'
import { CODE, type TreeView } from './ask'
import { cardsOf, changed, faceOf, isDeck } from './nodes'
import { formNotes } from './notes'
import { early, speakOf } from './player'
import { CARDS } from './texts'
import type { DeckNode, Want } from './types'

/* What somebody means by a remark. It is settled first and by itself, from the question they began with, from what they have read and from all
   that they have said about it, and only then is anything written. When it is written, somebody looks whether all of it is there. */

/** Settles it, and changes the request by it: the level, the way and the length that were chosen earlier give way. Without an answer that can
 *  be read everything stays as it was asked for. */
export async function meant(s: Session, t: TreeView, n: DeckNode, o: Want, code: string, signal: AbortSignal): Promise<void> {
  if (!o.refine || o.brow || o.deal) return
  early.set((was) => ({ ...was, [n.id]: { eye: textsNow(CARDS).reads } }))
  try {
    speakOf(s, n, o.depth)
    const deal = mdDeal(await askModel(s, mdDealAsk(t, n, o).split(CODE).join(code), { kind: 'clear', signal }))
    if (!deal) return
    mdSettle(o, deal)
    if (o.brief) n.brief = o.brief
    if (o.tell === 'show') n.lean = o.lean
    early.set((was) => ({ ...was, [n.id]: { got: deal.got } }))
    changed()
  } catch { /* the explanation is made as it would be without it */ }
}

/** What was agreed and is not there, each with the card after which it belongs. */
export async function lacking(s: Session, n: DeckNode, o: Want, signal: AbortSignal): Promise<{ what: string; after?: string }[]> {
  const { deal } = o
  if (!deal || !isDeck(n) || !(deal.must.length || deal.parts.length > 1)) return []
  const { cards } = cardsOf(n), told = cards.map((c, i) => { const x = faceOf(n, c); return `${i + 1}. ${x.h}\n${x.say}${x.b ? `\n${formNotes(x.b).join('\n')}` : ''}${x.more ? `\n${x.more}` : ''}` })
  try {
    return mdLacks(await askModel(s, mdCheckAsk(told.join('\n\n'), deal, o.refine ?? ''), { kind: 'each', signal }))
      .map(({ what, after }) => ({ what, after: (cards[after - 1] ?? cards.at(-1))?.id }))
  } catch { return [] }
}
