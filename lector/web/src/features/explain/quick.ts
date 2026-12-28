import { spent } from '../../shared/api/usage'
import type { Spot } from '../../shared/bubble/quick'
import { Aim, Press } from '../../shared/engines'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { short, withoutSecrets } from '../../shared/words'
import { keyOf, talk, type Turn } from '../conversations'
import { tell, tellAround } from './say'
import { askInside, explain, treeNow } from './shots'
import { EXPLAIN } from './texts'
import { saveTree } from './tree'

/* What stands around words that somebody has marked in a conversation, or on the page of a day; the bubble at them is the one of the whole page. */
export const atDay = (text: string): Spot => ({
  key: `day|${Press.hash(text)}`, where: 'a page about their days of work', lang: settings.get().lang, guarded: true,
  around: () => withoutSecrets(`A page that says what they worked on, day by day. The part they are reading:\n${text.slice(0, 5000)}`),
})

/** near: the short answer in which the words stand. text: what is on the screen around them. */
export function atTalk({ turn, near, text }: { turn: Turn; near: string; text: string }): Spot {
  const { chat, turns } = talk.get(), tree = treeNow(), t = textsNow(EXPLAIN)
  return {
    key: ['talk', chat && keyOf(chat), turn.id, Press.hash(text)].join('|'), where: 'a conversation with a coding agent', lang: settings.get().lang, guarded: true, src: chat?.source,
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
