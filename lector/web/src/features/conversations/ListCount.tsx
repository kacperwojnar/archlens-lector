import { useState } from 'react'
import { useHost } from '../../shared/api'
import { go } from '../../shared/navigation'
import { choose, useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { Button } from '../../shared/ui/controls'
import { cloudBusy, cloudSays } from './cloudSays'
import { file, fileSays, isBusy } from './exportFile'
import { found } from './search'
import { isShown, list } from './store'
import { TALKS } from './texts'
import type { Chat } from './types'

const PLACES: [string | null, (c: Chat) => boolean][] = [
  ['Claude Code', (c) => c.source === 'claude' && !c.link && !c.there],
  [null, (c) => !!c.there],
  ['claude.ai', (c) => !!c.link],
  ['Cursor', (c) => c.source === 'cursor'],
]
const toClaude = () => go({ v: 'full' })

/** How many there are and from where, what is left out, and what could not be read: nothing goes missing in silence. */
export function ListCount({ shown, cut, pasted }: { shown: number; cut: boolean; pasted: number }) {
  useSettings() // which places are shown is a setting
  const t = useTexts(TALKS), common = useTexts(COMMON), s = useStore(list), f = useStore(found), exported = useStore(file), [why, setWhy] = useState(false)
  const sending = !!exported.now?.can && isBusy(exported)
  if (!s.chats.length && !s.problems.length && !sending) return null
  const seen = s.chats.filter(isShown).length, hidden = s.chats.length - seen
  const by = PLACES.map(([name, is]) => [name ?? common.inCloud, s.chats.filter(is).length] as const).filter(([, n]) => n)
  const more = f.on ? (f.left ? t.findLeft(f.left) : t.findOn) : s.whole ? '' : t.stillReading
  return (
    <div className="tk-count">
      <p>{[cut ? t.shownOf(shown, seen + pasted) : t.nTalks(seen), more].filter(Boolean).join(' · ')}</p>
      <p>{by.map(([name, n]) => `${name} ${n}`).join(' · ')}</p>
      {cloudBusy(s.cloud) && <Button look="tk-link" onClick={toClaude}>{cloudSays(s.cloud)}</Button>}
      {sending && <Button look="tk-link" onClick={toClaude}>{fileSays(exported)}</Button>}
      {hidden > 0 && <Button look="tk-link" onClick={() => go({ v: 'sets', d: 'talks' })}>{t.hiddenN(hidden)}</Button>}
      {s.problems.length > 0 && <Button look="tk-link" onClick={() => setWhy(!why)}>{t.troubleN(s.problems.length)}</Button>}
      {why && <ul>{s.problems.slice(0, 20).map((p, i) => <li key={i}>{[p.source, p.place].filter(Boolean).join(' · ')} — {p.why}</li>)}</ul>}
    </div>
  )
}

/** What lies at Claude is not here yet; said until somebody adds it or does not want it. */
export function ListMissing() {
  const t = useTexts(TALKS), { cloud } = useStore(list), here = useHost(), { alone } = useSettings()
  if (!here?.local || !cloud?.can || cloud.ever || alone) return null
  return (
    <div className="tk-miss">
      <p>{t.clMiss}</p>
      <div><Button onClick={toClaude}>{t.clJoin}</Button><Button look="tk-link" onClick={() => choose('alone', true)}>{t.clLater}</Button></div>
    </div>
  )
}
