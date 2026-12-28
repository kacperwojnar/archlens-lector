import { connected, host } from './api'
import type { Dictation } from './api/types'
import { settings } from './settings/settings'
import { createStore } from './store'
import { textsNow } from './texts'
import { COMMON } from './texts/common'
import { note } from './ui/toast'

/* Speaking instead of typing: with Claude's dictation, else with the browser's (Chrome, Edge). The words go into a field as they are heard. */
interface Heard { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>; resultIndex: number }
interface Recognition { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void
  onresult: (e: Heard) => void; onstart: () => void; onend: () => void; onerror: (e: { error: string }) => void }
type Field = HTMLInputElement | HTMLTextAreaElement

function ofBrowser(): Dictation | null {
  const w = window as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }, Speech = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Speech) return null
  let one: Recognition | null = null, partial: (x: { text: string }) => void = () => {}, final = partial, state: (x: { state: string; reason?: string }) => void = () => {}
  return {
    start() {
      one = new Speech()
      Object.assign(one, { lang: (spoken ?? settings.get().lang) === 'en' ? 'en-US' : 'pl-PL', interimResults: true, continuous: false })
      one.onresult = (e) => {
        const said = Array.from(e.results).slice(e.resultIndex), of = (f: boolean) => said.filter((r) => r.isFinal === f).map((r) => r[0].transcript).join('')
        if (of(true)) final({ text: of(true).trim() })
        partial({ text: of(false) })
      }
      one.onstart = () => state({ state: 'listening' })
      one.onend = () => state({ state: 'idle', reason: 'stopped' })
      one.onerror = (e) => { if (e.error === 'not-allowed') note(textsNow(COMMON).micBlocked) }
      one.start()
      return Promise.resolve()
    },
    stop() { one?.stop(); return Promise.resolve() },
    onPartial(f) { partial = f }, onFinal(f) { final = f }, onState(f) { state = f },
  }
}

/** Whether somebody can speak here at all, and the field that is being spoken into. */
export const canSpeak = createStore(false), speakingInto = createStore<Field | null>(null)
let it: Dictation | null = null, field: Field | null = null, before = '', ended: ((text: string) => void) | undefined, used = false, spoken: string | undefined

/** React hears a value only when it is put in the way a person would. */
export function writeInto(f: Field, text: string): void {
  Object.getOwnPropertyDescriptor(f instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value')?.set?.call(f, text)
  f.dispatchEvent(new Event('input', { bubbles: true }))
}
export async function followDictation(): Promise<void> {
  await connected()
  it = host.get()?.dictation ?? ofBrowser()
  if (!it) return
  canSpeak.set(true)
  it.onPartial(({ text }) => { if (field && speakingInto.get()) writeInto(field, before + text) })
  it.onFinal(({ text }) => { before += `${text} `; if (field) writeInto(field, before) })
  it.onState(({ state, reason }) => {
    const on = state === 'listening'
    speakingInto.set(on ? field : null)
    if (on || !used) return
    used = false
    const text = field?.value.trim() ?? ''
    if (reason !== 'hidden' && text) ended?.(text)
  })
}
/** Starts to listen, or stops when it listens already. clear: what was written there goes. done: what happens with the words once somebody is silent. */
export function speakInto(f: Field, { done, lang, clear }: { done?: (text: string) => void; lang?: string; clear?: boolean } = {}): void {
  if (!it) return
  if (speakingInto.get()) { void it.stop(); return }
  if (clear) writeInto(f, '')
  field = f
  ended = done
  spoken = lang
  before = f.value.trim() ? `${f.value.trim()} ` : ''
  used = true
  it.start().catch((e: unknown) => { used = false; if ((e as { code?: string } | null)?.code === 'not_granted') canSpeak.set(false) })
}
export function stopSpeaking(): void { if (speakingInto.get()) void it?.stop() }
