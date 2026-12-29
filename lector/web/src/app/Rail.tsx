import { ConversationList } from '../features/conversations'
import { Fresh } from 'archlens:fresh'
import { useHost } from '../shared/api'
import { planOut } from '../shared/api/usage'
import { useNow } from '../shared/clock'
import { go, type View } from '../shared/navigation'
import { useStore } from '../shared/store'
import { useTexts } from '../shared/texts'
import { COMMON } from '../shared/texts/common'
import { Icon, type IconName } from '../shared/ui/Icon'
import { inbox } from './new/inbox'
import { openDays } from './open'
import { TREES } from './trees/texts'
import { version } from './settings/version'
import { useWaits } from './trees/TreesPage'

const HALF_AN_HOUR = 18e5

interface Props { at?: View; slim: boolean; drawer: boolean; setDrawer: (on: boolean) => void }

/** The column on the left: the conversations, and the way to every other place. Beside a day it is narrow, and the whole of it is a drawer. */
export function Rail({ at, slim, drawer, setDrawer }: Props) {
  const t = useTexts(COMMON), here = useHost(), out = useStore(planOut), now = useNow(6e4), shut = () => setDrawer(false)
  const place = (v: View, id: string, icon: IconName, name: string, key: string, mark = '', look?: string, d?: string) => (
    <button type="button" id={id} className={look || undefined} title={key ? `${name} (${key})` : name} aria-label={name} aria-current={at === v || (v === 'chats' && at === 'full') || (v === 'trees' && (at === 'atlas' || at === 'review')) || (v === 'sets' && at === 'patterns') ? 'page' : undefined}
      onClick={() => { shut(); if (v === 'days') openDays(); else go(d ? { v, d } : { v }) }}>
      <Icon name={icon} /><span>{name}</span>{mark && <em className={v === 'sets' ? 'red' : v === 'new' ? 'sd-dot' : undefined}>{mark}</em>}
    </button>
  )
  useStore(version)
  const waits = useWaits(), sent = useStore(inbox).length, trees = useTexts(TREES)
  const nobody = here?.local && !here.ready('claude') && !here.ready('cursor')
  const mark = out && now - out < HALF_AN_HOUR ? t.limit : nobody ? t.connect : ''
  return (
    <nav className="side" id="side" aria-label={t.places}>
      <div className="sd-top">
        <button type="button" className="sd-logo" id="homeB" title={t.talks} aria-label={`Lector: ${t.talks}`} onClick={() => (slim ? setDrawer(!drawer) : go({ v: 'chats' }))}>
          <i /><span>Lector</span>
        </button>
        {place('new', 'newB', 'plus', t.fresh, 'N', sent ? String(sent) : '')}
      </div>
      <ConversationList onOpen={shut} />
      <div className="sd-nav">
        {place('chats', 'talkB', 'chat', t.talks, '')}
        {here?.local && place('days', 'daysB', 'days', t.days, 'D')}
        {place('trees', 'treesB', 'tree', t.trees, 'P', waits ? trees.backN(waits) : '')}
        {place('sets', 'setsB', 'sets', t.settings, ',', mark, Fresh.due() ? 'due' : '', mark ? 'model' : Fresh.due() ? 'version' : undefined)}
      </div>
    </nav>
  )
}
