import { useHost } from '../shared/api'
import { planOut } from '../shared/api/usage'
import { go, openOld, type View } from '../shared/navigation'
import { useStore } from '../shared/store'
import { useTexts } from '../shared/texts'
import { COMMON } from '../shared/texts/common'
import { Button } from '../shared/ui/controls'
import { Icon, type IconName } from '../shared/ui/Icon'
import { openDays } from './open'
import { APP } from './texts'

const HALF_AN_HOUR = 18e5

/** The narrow column on the left. It becomes wide when the conversations live here; until then the wide one is a drawer. */
export function Rail({ at, drawer, setDrawer }: { at?: View; drawer: boolean; setDrawer: (on: boolean) => void }) {
  const t = useTexts(COMMON), mine = useTexts(APP), here = useHost(), out = useStore(planOut)
  const place = (v: View, id: string, icon: IconName, name: string, key: string, mark = '') => (
    <button type="button" id={id} title={key ? `${name} (${key})` : name} aria-label={name} aria-current={at === v ? 'page' : undefined}
      onClick={() => { setDrawer(false); if (v === 'days') openDays(); else go({ v }) }}>
      <Icon name={icon} /><span>{name}</span>{mark && <em className="red">{mark}</em>}
    </button>
  )
  const nobody = here?.local && !here.ready('claude') && !here.ready('cursor')
  // eslint-disable-next-line react-hooks/purity -- the mark may stay a little longer than the half hour
  const mark = out && Date.now() - out < HALF_AN_HOUR ? t.limit : nobody ? t.connect : ''
  return (
    <nav className="side" id="side" aria-label={t.places}>
      <div className="sd-top">
        <button type="button" className="sd-logo" id="homeB" title={t.menu} aria-label={`Lector: ${t.menu}`} aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>
          <i /><span>Lector</span>
        </button>
      </div>
      <div className="sd-later">
        <p>{mine.listLater}</p>
        {here?.local && <Button look="tk-link" onClick={() => openOld({ v: 'chats' })}>{t.openOld}</Button>}
      </div>
      <div className="sd-nav">
        {place('chats', 'talkB', 'chat', t.talks, '')}
        {place('new', 'newB', 'plus', t.fresh, 'N')}
        {here?.local && place('days', 'daysB', 'days', t.days, 'D')}
        {place('trees', 'treesB', 'tree', t.trees, 'P')}
        {place('sets', 'setsB', 'sets', t.settings, ',', mark)}
      </div>
    </nav>
  )
}
