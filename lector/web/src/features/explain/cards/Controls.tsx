import { choose, RATES, useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { IconButton } from '../../../shared/ui/controls'
import { Icon } from '../../../shared/ui/Icon'
import { scenesOf, spotFigure } from '../ways/scenes'
import { reading, toggleReading } from './aloud'
import { nameOf } from './Card'
import { isMap, isPlace, making } from './nodes'
import { Art } from './Pictures'
import { goTo, type Panel } from './player'
import { CARDS } from './texts'
import type { CardStop, DeckNode } from './types'

/** From stop to stop, by hand or read aloud. */
export function Controls({ p, n, list }: { p: Panel; n: DeckNode; list: CardStop[] }) {
  const t = useTexts(CARDS), aloud = useStore(reading), { rate, sound, lang } = useSettings()
  const story = (isPlace(n) || isMap(n)) && !!n.world!.kick && innerWidth > 640, first = isMap(n) ? 0 : 1 // a story begins with its place, a map with its first step
  return (
    <div className="wo-ctl">
      <IconButton icon="last" className="wo-back" id="woPrev" off={p.i < 1} label={t.prev} onClick={() => goTo(p.i - 1)} />
      <button type="button" className="q big" id="woPlay" title={`${aloud ? t.pause : t.play} (${t.space})`} aria-label={aloud ? t.pause : t.play} onClick={toggleReading}><Icon name={aloud ? 'pause' : 'play'} /></button>
      <div className="wo-seg" id="woSeg">
        {list.map((x, i) => <button key={`${x.id}|${x.j}`} type="button" className={`${i < p.i ? 'past' : i === p.i ? 'on' : ''}${x.j || (x.k === 'part' && x.id.includes('.')) ? ' sub' : ''}`} aria-label={`${i + 1}: ${nameOf(n, x)}`} title={nameOf(n, x)} aria-current={i === p.i ? 'step' : undefined} onClick={() => goTo(i)}>{story && x.k !== 'cover' && <Art name={x.k === 'end' ? 'contour' : spotFigure(n, scenesOf(n)[i - first])} size={30} />}</button>)}
        {making.has(n.id) && <i />}
      </div>
      <span className="wo-count" id="woCount">{t.count(p.i + 1, list.length)}</span>
      <IconButton icon="next" className="wo-on" id="woNextB" off={p.i + 1 >= list.length} label={t.next} onClick={() => goTo(p.i + 1)} />
      {aloud && <button type="button" className="q rateB" title={t.rate} aria-label={`${t.rate}: ${rate}×`} onClick={() => choose('rate',
        RATES[(RATES.indexOf(rate) + 1) % RATES.length])}>{String(rate).replace('.', lang === 'pl' ? ',' : '.')}×</button>}
      <button type="button" className="q soundB" title={`${t.sound} (M)`} aria-label={t.sound} aria-pressed={sound} onClick={() => choose('sound',
        !sound)}><Icon name={sound ? 'sound' : 'mute'} /></button>
    </div>
  )
}
