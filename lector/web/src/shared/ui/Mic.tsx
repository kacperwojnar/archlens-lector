import type { RefObject } from 'react'
import { canSpeak, speakingInto, speakInto } from '../dictation'
import { useStore } from '../store'
import { useTexts } from '../texts'
import { COMMON } from '../texts/common'
import { Icon } from './Icon'

/** A microphone beside a field. done: called with the words as soon as somebody stops, when they are to go at once. */
export function Mic({ field, done, id, label, lang, clear = false, before }: {
  field: RefObject<HTMLInputElement | HTMLTextAreaElement | null>; done?: (text: string) => void; id?: string; label?: string; lang?: string
  clear?: boolean; /** what has to be silent first */ before?: () => void
}) {
  const t = useTexts(COMMON), can = useStore(canSpeak), on = useStore(speakingInto), name = label ?? (done ? t.speakAndGo : t.speakHere)
  if (!can) return null
  const press = () => { const f = field.current; if (!f) return; before?.(); speakInto(f, { done, lang, clear }) }
  return <button type="button" id={id} className="q micb" title={name} aria-label={name} ref={(e) => { e?.classList.toggle('rec',
    !!on && on === field.current) }} onMouseDown={(e) => e.preventDefault()} onClick={press}><Icon name="mic" /></button>
}
