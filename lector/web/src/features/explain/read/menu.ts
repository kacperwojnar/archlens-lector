import { Deck } from 'lector:engine'
import { dw } from 'lector:forms'
import { md } from 'lector:texts'
import { choose } from '../../../shared/settings/settings'
import { textsNow } from '../../../shared/texts'
import type { MenuItem } from '../../../shared/ui/Menu'
import { short } from '../../../shared/words'
import { hasMap } from '../codemap/info'
import { CODEMAP } from '../codemap/texts'
import { toMap } from '../codemap/turn'
import { toldCount } from '../map/change'
import { mapState } from '../map/state'
import { MAP } from '../map/texts'
import { makeSlides } from '../slides'
import { SLIDES } from '../slides-texts'
import { enterSpace } from '../space/place'
import { turnTo } from '../ways/tell'
import { WAYS } from '../ways/texts'
import { another } from '../cards/make'
import { menuOf } from '../cards/menu'
import { deepen } from '../cards/Bar'
import { depthOf, isDeck, isLesson, making } from '../cards/nodes'
import type { Panel } from '../cards/player'
import { CARDS } from '../cards/texts'
import type { DeckNode } from '../cards/types'
import { lastOf, lastRemark, step } from '../cards/versions'
import { READ } from './texts'

const LEANS = ['learn', 'see', 'real', 'recall', 'deep'] as const
/** What can be done with all of an explanation, in three groups: tell it differently, show it elsewhere, and keep it. */
export function readMenu(p: Panel, n: DeckNode): MenuItem[] {
  const t = textsNow(READ), cards = textsNow(CARDS), ways = textsNow(WAYS), map = textsNow(MAP), code = textsNow(CODEMAP), slides = textsNow(SLIDES), { s } = p
  const made = isDeck(n) && !making.has(n.id), lean = n.world?.stage?.lean ?? '', was = lastOf(n, 'was'), then = lastOf(n, 'then'), many = toldCount(s)
  const slid = Array.isArray(n.slides) && n.slides.length > 0, rest = menuOf(p, n), again = made ? rest.slice(0, 2) : []
  const others = (made ? rest.slice(2) : rest).filter(({ title }) => title !== slides.voice && (title !== slides.again || slid))
  const now = isDeck(n) && depthOf(n)
  return [
    ...(isDeck(n) && !isLesson(n) && innerWidth <= 900 ? Deck.DEPTHS.map((d) => ({ title: dw(d), about: dw(`${d}T`), group: t.level, on: d === now, run: () => deepen(d) })) : []),
    ...again.map((x) => ({ ...x, group: t.tellAnew })),
    ...(made ? LEANS.filter((w) => w !== lean).map((w) => ({ title: cards[`way_${w}`], about: cards[`wayD_${w}`], group: t.tellAnew, run: () => another(n, w) })) : []),
    ...(made ? [
      { title: ways.allK, about: t.allD, group: t.elsewhere, run: () => turnTo('all') }, { title: ways.worldK, about: cards.wayD_world, group: t.elsewhere, run: () => turnTo('world') },
      { title: ways.fracK, about: cards.wayD_fractal, group: t.elsewhere, run: enterSpace },
      { title: slides.slides, about: cards.wayD_slides, group: t.elsewhere, run: () => makeSlides({ node: n }) },
      ...(hasMap() ? [{ title: code.map, about: code.on, group: t.elsewhere, run: () => toMap(s, n) }] : []),
      { title: t.oneByOne, about: t.oneByOneD, group: t.elsewhere, run: () => choose('cards', true) },
    ] : []),
    ...(many ? [{ title: map.mapN(many), about: '', group: t.keepIt, run: () => mapState.set((x) => ({ ...x, on: true })) }] : []),
    ...(made && was ? [{ title: md('prev'), about: md('prevT', short(was.note, 90)), group: t.keepIt, run: () => step(s, n, -1) }] : []),
    ...(made && then ? [{ title: md('next'), about: md('nextT', short(lastRemark(n), 90)), group: t.keepIt, run: () => step(s, n, 1) }] : []),
    ...others.map((x) => ({ ...x, group: t.keepIt })),
  ]
}
