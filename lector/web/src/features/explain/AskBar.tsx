import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Shot } from '../../shared/engines'
import { useKeys } from '../../shared/keys'
import { useStore } from '../../shared/store'
import { speakInto } from '../../shared/dictation'
import { useTexts } from '../../shared/texts'
import { Mic } from '../../shared/ui/Mic'
import { copyText } from '../../shared/ui/copy'
import { talk } from '../conversations'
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
  useEffect(() => { if (field.current) Shot.grows(field.current) }, [])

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
    <form className="tk-ask" id="tkAsk" onSubmit={ask}>
      {turns.some((x) => x.role === 'assistant') && <button type="button" className="btn tk-go" id="tkWhole" onClick={() => tellTheWhole(s)}>{isBrief() && now.k !== 'wholeBack' ? t.wholeShort : t[now.k]}</button>}
      <WayMenu label={t.wayHow} />
      <textarea id="tkQ" rows={1} ref={field} placeholder={t.ask} aria-label={t.ask} onInput={(e) => setTyped(!!e.currentTarget.value.trim())} />
      <Mic field={field} />
      {typed && <button type="button" className="sm" id="tkQcopy" title={t.toAgentAbout} onClick={() => void copyText(take())}>{t.toAgent}</button>}
      <button type="button" className="sm hard" id="tkReal" title={t.realAbout} onClick={() => concretes(take())}>{t.real}</button>
      <button className="sm" id="tkQgo">{t.askGo}</button>
    </form>
  )
}
