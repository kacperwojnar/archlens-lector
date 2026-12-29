import { textsNow } from '../../../shared/texts'
import { copyText } from '../../../shared/ui/copy'
import type { MenuItem } from '../../../shared/ui/Menu'
import { want } from '../cards/make'
import { faceOf, isLesson } from '../cards/nodes'
import { cardNotes, once } from '../cards/notes'
import type { DeckCard, DeckNode } from '../cards/types'
import { addMark, mendHere, mendWords, movePart, placeOf, removePart } from './edit'
import { cardNow } from './state'
import { READ } from './texts'

/** What can be done with one part: say it differently in its place, add something under it, or put it in order by hand. */
export function toolsOf(n: DeckNode, c: DeckCard): { fast: MenuItem[]; all: MenuItem[] } {
  const t = textsNow(READ), change = t.toChange, add = t.toAdd, order = t.toOrder, { first, last } = placeOf(n, c), { b } = faceOf(n, c)
  const say = (title: string, about: string, wish: string): MenuItem => ({ title, about, group: change, run: () => mendHere(n, c, wish) })
  const more = (title: string, about: string, how: string, a?: string): MenuItem => ({ title, about, group: add, run: () => want({ re: c.re || c.id, how, ...(a ? { a } : {}) }) })
  const simpler = say(t.simpler, t.simplerD, t.simplerQ), example = more(t.example, t.exampleD, 'ex', 'example')
  return {
    fast: [simpler, example],
    all: [
      simpler, say(t.exact, t.exactD, t.exactQ), say(t.otherCase, t.otherCaseD, t.otherCaseQ),
      ...(b?.block === 'walk' && b.code ? [] : [say(t.onCode, t.onCodeD, t.onCodeQ)]), say(t.asPicture, t.asPictureD, t.asPictureQ), say(t.shorter, t.shorterD, t.shorterQ),
      example, more(t.why, t.whyD, 'whyQ', 'why'), more(t.checkPart, t.checkPartD, 'check', 'check'),
      ...(!c.re && !first ? [{ title: t.up, about: '', group: order, run: () => movePart(n, c, -1) }] : []), ...(!c.re && !last ? [{ title: t.down, about: '', group: order, run: () => movePart(n, c, 1) }] : []),
      { title: t.copy, about: '', group: order, run: () => void copyText(once(cardNotes(n, c))) },
      ...(isLesson(n) && c.story ? [] : [{ title: t.remove, about: '', group: order, danger: true, run: () => removePart(n, c) }]),
    ],
  }
}
/** What can be done with words that were marked on the page. */
export function wordTools(n: DeckNode): { title: string; about: string; run: (words: string, note: string) => void }[] {
  const t = textsNow(READ), at = (getSelection()?.anchorNode?.parentElement?.closest<HTMLElement>('.dk-sec')?.dataset.id) ?? cardNow(n)?.id ?? 'cover'
  return [{ title: t.mark, about: t.markD, run: (words, note) => addMark(n, at, words, note) }, { title: t.mend, about: t.mendD, run: (words) => mendWords(words) }]
}
