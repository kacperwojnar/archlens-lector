import { connected, providerFor, type AskOptions } from '../../shared/api'
import { spent } from '../../shared/api/usage'
import { Real } from '../../shared/engines'
import { settings } from '../../shared/settings/settings'
import type { Lesson } from '../../shared/lesson/types'

/** asked: the words that somebody typed; a name in them that the model does not know is looked up on the web, instead of being handed back. */
export type Ask = Omit<AskOptions, 'kind' | 'web'> & { kind?: AskOptions['kind']; asked?: string }

/** Asks the model for a lesson, and counts what it has used. Without a kind the usual model answers. */
export async function askAI(t: Lesson, prompt: string, { asked, kind = 'each', ...o }: Ask = {}): Promise<string> {
  const it = await connected(), { plan, web, lang } = settings.get()
  const search = !!asked && web !== false && !!it.local && providerFor(o.src, plan, it.ready) === 'claude', text = search ? prompt + Real.lookup({ asked, lang }) : prompt
  const got = await it.ask(text, { ...o, kind, ...(search ? { web: true } : {}) })
  const { usage, tokens } = spent({ usage: t.usage ?? undefined, tokens: t.tokens }, got, text)
  t.usage = usage ?? null
  t.tokens = tokens ?? 0
  return got.text
}
