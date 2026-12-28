import { settings } from '../settings/settings'
import { AskError } from '../texts/errors'
import { tierFor } from './choice'
import { inboxIn, projectsIn, treesIn, type Database } from './database'
import type { Desktop, Dictation, Host, Tier, Tts } from './types'

/* The page as an artifact on claude.ai: no server, everything goes through claude.use(name). A capability that the page was not
   given is null, and what needs it is then not offered. */
type Sample = (prompt: string, o: { signal?: AbortSignal; modelTier: string; onText?: (e: { text: string }) => void }) =>
  Promise<{ text?: string; modelTierApplied?: string } | null>
interface Downloads { save(file: { filename: string; data: string }): Promise<unknown> }
export interface Runtime { use(name: string): Promise<unknown> }

declare global { interface Window { claude?: Partial<Runtime> } }

const MODEL: Record<Tier, string> = { quick: 'quick', standard: 'default', clear: 'complex', best: 'complex' }

export const runtime = (): Runtime | null => (typeof window.claude?.use === 'function' ? (window.claude as Runtime) : null)

export async function claudeHost(from: Runtime): Promise<Host> {
  const given = async <T>(name: string): Promise<T | null> => { try { return ((await from.use(name)) as T) ?? null } catch { return null } }
  const [sample, tts, downloads, db, dictation, desktop] = await Promise.all([given<Sample>('sample'), given<Tts>('tts'), given<Downloads>('downloads'), given<Database>('db'),
    given<Dictation>('dictation'), given<Desktop>('desktop')])
  return {
    mode: 'claude', config: null, local: null, tts, trees: db && treesIn(db), projects: db && projectsIn(db), inbox: db && inboxIn(db), dictation, desktop,
    ready: (p) => p === 'claude' && !!sample,
    async ask(prompt, o) {
      if (!sample) throw new AskError('', 'no_ai')
      const tier = tierFor(o.kind, settings.get().quality)
      const got = await sample(prompt, { signal: o.signal, modelTier: MODEL[tier], onText: (e) => o.onText?.(e.text) })
      const other = MODEL[tier] === 'complex' && !!got?.modelTierApplied && got.modelTierApplied !== 'complex'
      return { text: got?.text ?? '', usage: null, by: 'claude', otherModel: other }
    },
    saveFile: downloads && (async (filename, data) => { await downloads.save({ filename, data }) }),
  }
}

/** Neither a server nor Claude: the page can be read, nothing can be asked. */
export const emptyHost: Host = {
  mode: 'none', config: null, local: null, tts: null, trees: null, projects: null, inbox: null, dictation: null, desktop: null, saveFile: null, ready: () => false,
  ask: () => Promise.reject(new AskError('', 'no_ai')),
}
