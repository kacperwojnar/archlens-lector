import { md } from 'lector:texts'
import { textsNow } from '../../../shared/texts'
import { isDeck, isLesson } from '../cards/nodes'
import { MAP } from './texts'
import { isSmall, type Any } from './thoughts'

/** What a branch is called. */
export const nameOf = {
  kind(n: Any): string {
    const t = textsNow(MAP)
    if (isSmall(n)) return t.shotN
    if (n.lesson) return t.slides
    if (isLesson(n)) return t.lesK
    if (n.kind === 'map') return n.label ? t.qMap : t.mapK
    if (n.world?.every) return t.eachK
    if (n.world?.frac) return t.fracK
    const asked = n.kind === 'question', whole = n.kind === 'root'
    if (isDeck(n)) return asked ? t.qShow : whole ? t.wholeS : n.frag ? t.fragS : t.showK
    return asked ? t.qWorld : whole ? t.wholeW : n.frag ? t.fragW : t.world
  },
  /** the word on its card on the map */
  note(n: Any, making: boolean, stale = false): string {
    const t = textsNow(MAP)
    if (making) return t.making
    if (stale) return md('stale')
    if (n.mark) return n.mark === 'ok' ? t.clear : t.again
    if (isSmall(n)) return ''
    return n.kind === 'map' ? t.mapK : n.lesson ? t.slides : isLesson(n) ? t.lesK : ''
  },
}
