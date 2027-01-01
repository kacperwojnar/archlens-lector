import { connected, host, providerFor, type AskOptions, type Host } from '../../shared/api'
import { spent } from '../../shared/api/usage'
import { Real, type Marks, type RunOptions } from '../../shared/engines'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { projectOf } from './facts'
import type { Session } from './know'
import { EXPLAIN } from './texts'
import { saveTree } from './tree'

/** Whether the model may search the web: only the program on this computer can. */
export const canSearch = (s: Session, it: Host | undefined = host.get()): boolean =>
  settings.get().web !== false && !!it?.local && providerFor(s.chat.source, settings.get().plan, it.ready) === 'claude'

/** Whether the model can be shown a picture. Cursor takes words only, and so does claude.ai. */
export const canSee = (s: Session, it: Host | undefined = host.get()): boolean => !!it?.local && providerFor(s.chat.source, settings.get().plan, it.ready) === 'claude'

/** What was learned about drawing lies on this computer, and archlens uses it too. */
export const marksOf = (it: Host | undefined = host.get()) => it?.local ? {
  get: () => it.local!.get<{ marks: Marks }>('api/marks').then((r) => r.marks),
  put: (item: object) => it.local!.post<{ marks: Marks }>('api/marks', item).then((r) => r.marks),
} : undefined

/** Asks the model for an explanation in this conversation, and counts what it has used. */
export async function askModel(s: Session, prompt: string, o: Omit<RunOptions, 'kind'> & { kind: AskOptions['kind'] }): Promise<string> {
  const it = await connected()
  let saw = false, text = prompt, { web } = o
  /* a name in the question that the model does not know is looked up, instead of being handed back */
  if (o.asked && !web && canSearch(s, it)) { web = true; text += Real.lookup({ asked: o.asked, lang: settings.get().lang }) }
  try {
    const got = await it.ask(text, {
      signal: o.signal, src: s.chat.source, kind: o.kind, web, pictures: o.pictures, look: (o.look && projectOf(s.chat)) || undefined, onText: o.onText,
      onWait(w) {
        if (w.on === 'look') { saw = true; o.onSee?.(w.q ?? '') }
        else if (w.on === 'search') o.onLook?.(w.q ?? '')
        else if (w.on === 'retry') o.onWait?.(textsNow(EXPLAIN).retry)
        else if (!web && !saw) o.onWait?.('')
      },
    })
    saveTree(s.tree, (doc) => ({ ...doc, ...spent({ usage: doc.usage, tokens: doc.tokens }, got, text) }))
    if (got.usage) o.onRead?.(got.usage.read)
    return got.text
  } catch (e) {
    if (o.signal.aborted) throw new DOMException('', 'AbortError')
    throw new Error(why(e), { cause: e })
  }
}

/** What was understood of the conversation is kept with it. */
export function keepNote(s: Session, it: { goal?: unknown; now?: unknown; todo?: unknown }, seen: number, more: object = {}): void {
  const line = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, 300) : '')
  saveTree(s.tree, (doc) => ({ ...doc, ...more, goal: line(it.goal) || doc.goal, now: line(it.now) || doc.now, todo: line(it.todo), seen }))
}
