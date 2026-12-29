import { useRef, useState, type FormEvent } from 'react'
import { useKeys } from '../../shared/keys'
import { useStore } from '../../shared/store'
import { speakInto } from '../../shared/dictation'
import { useTexts } from '../../shared/texts'
import { Composer } from '../../shared/ui/Write'
import { copyText } from '../../shared/ui/copy'
import { keyOf, talk } from '../conversations'
import { answerKey, concretes, explain } from './shots'
import { useSettings } from '../../shared/settings/settings'
import { news } from './cards/nodes'
import { WayMenu } from './cards/WayPick'
import { isBrief } from './ever'
import { session } from './session'
import { EXPLAIN } from './texts'
import { tellTheWhole, wholeNow } from './whole'

/** Under the messages: all of it in short, or a question about anything in it. */
export function AskBar() {
  const t = useTexts(EXPLAIN), { chat, turns } = useStore(talk), field = useRef<HTMLTextAreaElement>(null), [typed, setTyped] = useState(false)
  const s = useStore(session), now = wholeNow(s)
  useStore(news)
  useSettings()

  useKeys((e) => {
    const key = e.key.toLowerCase()
    if (answerKey(e.key)) return true
    if (key === 'q') { field.current?.focus(); return true }
    if (key === 'v') { if (field.current) speakInto(field.current); return true }
    if (key !== 'e') return false
    const last = turns.findLast((x) => x.role === 'assistant')
    if (last && chat?.state !== 'working' && chat?.state !== 'writing') explain({ turn: last })
    return true
  })

  const take = () => {
    const f = field.current, q = f?.value.trim() ?? ''
    if (f) f.value = ''
    setTyped(false)
    return q
  }
  const ask = (e: FormEvent) => {
    e.preventDefault()
    const q = take()
    if (!q) { field.current?.focus(); return }
    field.current?.blur()
    explain({ q })
  }
  return (
    <div className="tk-foot">
      <Composer form="tkAsk" formClass="tk-ask" onSend={ask} field={field} id="tkQ" label={t.ask} foot draft={chat ? `talk:${keyOf(chat)}` : undefined} onText={(q) => setTyped(!!q.trim())}
        tools={<>
          {turns.some((x) => x.role === 'assistant') && <button type="button" className={typed ? 'sm' : 'btn tk-go'} id="tkWhole" onClick={() => tellTheWhole(s)}>{isBrief() && now.k !== 'wholeBack' ? t.wholeShort : t[now.k]}</button>}
          <WayMenu label={t.wayHow} />
        </>}
        more={<>
          {typed && <button type="button" className="sm" id="tkQcopy" title={t.toAgentAbout} onClick={() => void copyText(take())}>{t.toAgent}</button>}
          <button type="button" className="sm hard" id="tkReal" title={t.realAbout} onClick={() => concretes(take())}>{t.real}</button>
        </>}
        send={<button className={typed ? 'btn' : 'sm hard'} id="tkQgo">{t.askGo}</button>} />
    </div>
  )
}
