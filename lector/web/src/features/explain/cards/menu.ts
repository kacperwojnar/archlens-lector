import { lessons } from '../../../shared/lesson/ports'
import { choose } from '../../../shared/settings/settings'
import { textsNow } from '../../../shared/texts'
import { showNotes } from '../../../shared/ui/export'
import type { MenuItem } from '../../../shared/ui/Menu'
import { fileName } from '../../../shared/words'
import { drawAnew } from '../codemap/draw'
import { isTemp } from '../codemap/look'
import { CODEMAP } from '../codemap/texts'
import { onePage } from '../ever'
import { isTopic } from '../facts'
import { remove, toldCount } from '../map/change'
import { treeNotes } from '../map/notes'
import { MAP } from '../map/texts'
import { makeSlides } from '../slides'
import { SLIDES } from '../slides-texts'
import { againItems } from '../ways/Faces'
import { isDeck, isMap, making } from './nodes'
import type { Panel } from './player'
import { CARDS } from './texts'
import type { DeckNode } from './types'

/** What stands behind the three dots over an explanation. */
export function menuOf({ s }: Panel, n: DeckNode): MenuItem[] {
  const t = textsNow(MAP), slides = textsNow(SLIDES), code = textsNow(CODEMAP), { doc } = s.tree, first = s.turns.at(0),
    made = !making.has(n.id) && !n.of && !isTemp(n) && !!(n.world || n.d), words = made && !isMap(n)
  return [
    ...(!made ? [] : isMap(n) ? [{ title: code.again, about: code.againD, run: () => drawAnew(s, n) }] : againItems(s, n)),
    ...(s.chat.kind === 'code' && first ? [{ title: slides.lines, about: slides.linesAbout, run: () => lessons.code({ source: first.text.replace(/^```\w*\n|\n```$/g, ''),
      mode: 'line' }) }] : []),
    ...(words && isTopic(s.turns) && first ? [{ title: slides.voice, about: slides.voiceAbout, run: () => lessons.topic(n.label || first.text) }] : []),
    ...(words ? [{ title: slides.again, about: slides.make, run: () => makeSlides({ node: n, again: true }) }] : []),
    ...(isDeck(n) && !onePage() ? [{ title: textsNow(CARDS).wayName_page, about: textsNow(CARDS).toPage, run: () => choose('cards', false) }] : []),
    ...(toldCount(s) ? [{ title: t.notes, about: t.notesD, run: () => showNotes(treeNotes(s), fileName(doc.topic, 'rozmowa')) }] : []),
    ...(made && n.id !== doc.rootId ? [{ title: t.del, about: t.delD, run: () => remove(s, n), danger: true }] : []),
  ]
}
