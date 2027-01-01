import { useState } from 'react'
import { Deck } from 'lector:engine'
import { dw } from 'lector:forms'
import { choose, RATES, useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { COMMON } from '../../../shared/texts/common'
import { IconButton } from '../../../shared/ui/controls'
import { Icon } from '../../../shared/ui/Icon'
import { DropMenu, Menu } from '../../../shared/ui/Menu'
import { MAP } from '../map/texts'
import { reading, toggleReading } from '../cards/aloud'
import { deepen } from '../cards/Bar'
import { depthOf, isDeck, isLesson } from '../cards/nodes'
import { closePanel, setFull, type Panel } from '../cards/player'
import { Road } from '../cards/Road'
import { CARDS } from '../cards/texts'
import { isTopic } from '../facts'
import type { DeckNode } from '../cards/types'
import { readMenu } from './menu'
import { enterSpace } from '../space/place'
import { SPACE } from '../space/texts'
import { skim } from './state'
import { READ } from './texts'

/** The only bar over an explanation: where one is, how exactly it is told, all of it at a glance, and the voice. The rest waits behind the dots. */
export function Top({ p, n, name }: { p: Panel; n: DeckNode | undefined; name: string }) {
  const t = useTexts(READ), cards = useTexts(CARDS), space = useTexts(SPACE), map = useTexts(MAP), common = useTexts(COMMON)
  const { rate, sound, lang } = useSettings(), aloud = useStore(reading), brief = useStore(skim)
  const deck = isDeck(n) ? n : null, now = deck && depthOf(deck), [spoke, setSpoke] = useState(false), menu = n ? readMenu(p, n) : []
  /* a typed topic with nothing above it has no way back to show */
  const { rootId } = p.s.tree.doc, alone = !n || (isTopic(p.s.turns) && (n.id === rootId || (n.parent === rootId && !p.s.tree.doc.nodes[rootId]?.world)))
  return (
    <div className="wo-top rd-top">
      {alone ? <p className="wo-place" id="woPlace" title={name}><span>{name}</span></p> : <Road p={p} n={n} name={name} next={null} />}
      {deck && !isLesson(deck) && now && <DropMenu look="rd-b lvl" button="rdLevel" title={t.level} label={`${t.level}: ${dw(now)}`} name={<><span>{dw(now)}</span> <i>▾</i></>}
        items={Deck.DEPTHS.map((d) => ({ title: dw(d), about: dw(`${d}T`), on: d === now, run: () => deepen(d) }))} />}
      {deck && <button type="button" className="rd-b" id="rdSkim" aria-pressed={brief} title={t.skimD} onClick={() => skim.set(!brief)}><Icon name="filter" /><span>{t.skim}</span></button>}
      {deck && !isLesson(deck) && <button type="button" className="rd-b" id="rdSpace" title={space.nameD} onClick={enterSpace}><Icon name="shell" /><span>{space.name}</span></button>}
      {deck && <button type="button" className="rd-b play" id="woPlay" title={`${aloud ? cards.pause : cards.play} (${cards.space})`} aria-pressed={aloud} onClick={() => { setSpoke(true); toggleReading() }}><Icon name={aloud ? 'pause' : 'play'} /><span>{aloud ? cards.pause : t.listen}</span></button>}
      {deck && (aloud || spoke) && <>
        <button type="button" className="q rateB" title={cards.rate} aria-label={`${cards.rate}: ${rate}×`} onClick={() => choose('rate', RATES[(RATES.indexOf(rate) + 1) % RATES.length])}>{String(rate).replace('.', lang === 'pl' ? ',' : '.')}×</button>
        <button type="button" className="q soundB" title={`${cards.sound} (M)`} aria-label={cards.sound} aria-pressed={sound} onClick={() => choose('sound', !sound)}><Icon name={sound ? 'sound' : 'mute'} /></button>
      </>}
      {menu.length > 0 && <Menu id="woMore" list="woMenu" label={map.more} items={menu} />}
      <IconButton icon="full" className="wo-full" id="woFull" label={cards.full} onClick={() => setFull(!p.full)} />
      <IconButton icon="close" id="woClose" label={common.close} onClick={closePanel} />
    </div>
  )
}
