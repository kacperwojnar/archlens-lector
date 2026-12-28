import { useKeys } from '../../../shared/keys'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { Icon } from '../../../shared/ui/Icon'
import { talk, type Turn } from '../../conversations'
import { panel } from '../cards/player'
import { useHasMap, useWhyNot } from './info'
import { showSpots } from './show'
import { CODEMAP } from './texts'

/** Beside the name of the conversation: everything that it has changed, on the map of the code. */
export function CodeMapButton() {
  const t = useTexts(CODEMAP), has = useHasMap(), why = useWhyNot(), { turns } = useStore(talk)
  useKeys((e) => { if (e.key.toLowerCase() !== 'g' || !has || panel.get()) return false; showSpots(); return true })
  if (!turns.length || (!has && !why)) return null
  return <button type="button" className="sm" id="tkMapB" title={`${t.map} (G)`} aria-label={t.map} onClick={() => showSpots()}><Icon name="map" /><span>{t.map}</span></button>
}
/** Under a reply. */
export function OnMap({ turn }: { turn: Turn }) {
  const t = useTexts(CODEMAP), has = useHasMap()
  return has && <button type="button" className="sm tk-map" title={t.onT} onClick={() => showSpots({ turn: turn.id })}>{t.on}</button>
}
/** Under what the agent does right now. */
export function WatchOnMap() {
  const t = useTexts(CODEMAP), has = useHasMap(), open = useStore(panel)
  return has && !open && <button type="button" className="sm tk-map" onClick={() => showSpots()}>{t.live}</button>
}
