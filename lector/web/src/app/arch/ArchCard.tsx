import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { Button } from '../../shared/ui/controls'
import { allow, bridge, install } from './bridge'
import { ARCH } from './texts'

/** How a place on the map of archlens becomes a lesson here. */
export function ArchCard() {
  const t = useTexts(ARCH), now = useStore(bridge), asks = now === 'prompt' || now === 'denied'
  return (
    <section className="pj-card" id="archCard">
      <h3>archlens</h3><p>{asks ? t.ask : t[now as 'server']}</p>
      {asks && <Button look="btn" onClick={() => void allow()}>{now === 'denied' ? t.permissions : t.connect}</Button>}
      {now === 'browser' && <Button look="btn" onClick={() => void install()}>{t.install}</Button>}
    </section>
  )
}
