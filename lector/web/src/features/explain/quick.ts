import { spent } from '../../shared/api/usage'
import type { Spot } from '../../shared/bubble/quick'
import { BUBBLE } from '../../shared/bubble/texts'
import { Aim, Press } from '../../shared/engines'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { short, withoutSecrets } from '../../shared/words'
import { keyOf, talk, type Turn } from '../conversations'
import { drawOnMap } from './codemap/draw'
import { homeOn } from './codemap/look'
import { canRead, readFrom } from './cards/aloud'
import { cardText, homeOf, isDeck, isEach, isMap, nodeOf, tellOf, turnOfNode } from './cards/nodes'
import { here, nodeNow, stopNow } from './cards/player'
import { cardsFor } from './ever'
import { explainAs } from './ways/write'
import { tell, tellAround } from './say'
import { askHere } from './read/edit'
import { wordTools } from './read/tools'
import { onePage } from './ever'
import { askInside, explain, treeNow } from './shots'
import { EXPLAIN } from './texts'
import { saveTree } from './tree'

/* What stands around words that somebody has marked in a conversation, or on the page of a day; the bubble at them is the one of the whole page. */
export const atDay = (text: string): Spot => ({
  key: `day|${Press.hash(text)}`, where: 'a page about their days of work', lang: settings.get().lang, guarded: true,
  around: () => withoutSecrets(`A page that says what they worked on, day by day. The part they are reading:\n${text.slice(0, 5000)}`),
})

/** Words in the explanation that is open beside the conversation, or in a short answer over it. words: where they stand. */
export function atCard(text: string, words: Range): Spot | null {
  const p = here(), n = nodeNow(), t = textsNow(EXPLAIN), bubbles = textsNow(BUBBLE)
  if (!p || !n) return null
  const { s } = p, turn = turnOfNode(s, n), title = s.chat.title || s.tree.doc.topic, card = isMap(n) ? '' : cardText(n, stopNow(n.id)).slice(0, 5000)
  return {
    key: ['world', n.id, Press.hash(text)].join('|'), where: 'an explanation', lang: settings.get().lang, guarded: true, src: s.chat.source,
    around: () => withoutSecrets(`An explanation that was made for them: ${title}${n.title && n.title !== title ? ` › ${n.title}` : ''}\nThe place they are reading:\n${text}\n\nThe card that is open: ${card}`
      + (turn ? `\n\nThe message of the conversation that it is about:\n${tell(turn, 1800)}` : '')),
    counts: (got, prompt) => saveTree(s.tree, (doc) => ({ ...doc, ...spent({ usage: doc.usage, tokens: doc.tokens }, got, prompt) })),
    tools: [...(canRead(words) ? [{ title: bubbles.from, about: bubbles.fromD, run: () => readFrom(words) }] : []), ...(isDeck(n) && onePage() ? wordTools(n) : [])],
    more: {
      last: t.atLength, about: t.atLengthAbout,
      run(q, words) {
        const about = short(words, q ? 140 : 300), ask = q ? `${q} („${about}”)` : t.means(about), way = n.world && !isEach(n) ? tellOf(n) : 'show', parent = homeOn(s, nodeOf(s,
          homeOf(n.id)) ?? n)
        if (isDeck(n) && onePage()) { askHere(n, ask); return }
        if (isMap(n)) drawOnMap({ q: ask, parent, start: n.d ? n.id : '', turn })
        else explainAs({ q: ask, parent, turn, tell: way, ...(way === 'show' ? { lean: isDeck(n) ? n.world.stage.lean : cardsFor(ask, { want: '' }).lean } : {}) })
      },
    },
  }
}

/** near: the short answer in which the words stand. text: what is on the screen around them. */
export function atTalk({ turn, near, text }: { turn: Turn; near: string; text: string }): Spot {
  const { chat, turns } = talk.get(), tree = treeNow(), t = textsNow(EXPLAIN)
  return {
    key: ['talk', chat && keyOf(chat), turn.id, Press.hash(text)].join('|'), where: 'a conversation with a coding agent', lang: settings.get().lang, guarded: true,
      src: chat?.source,
    around: (q) => withoutSecrets(`Their conversation with a coding agent: ${chat?.title ?? ''}${text ? `\n\nThe explanation on their screen:\n${text.slice(0, 4000)}` : ''}`
      + `\n\nThe message of the conversation that it is about:\n${tell(turn, text ? 1800 : 4200)}\n\nWhat was said around it:\n${tellAround(turns, turn, q, (x) => Aim.norm(x)).slice(0, 6000)}`),
    counts: (got, prompt) => { if (tree) saveTree(tree, (doc) => ({ ...doc, ...spent({ usage: doc.usage, tokens: doc.tokens }, got, prompt) })) },
    more: {
      last: t.atLength, about: t.atLengthAbout,
      run(q, words) {
        const about = short(words, q ? 140 : 300), ask = q ? `${q} („${about}”)` : t.means(about)
        if (near) askInside(near, ask)
        else explain(q ? { turn, q: ask } : { turn, frag: words })
      },
    },
  }
}
