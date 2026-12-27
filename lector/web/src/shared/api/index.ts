import { createStore, useStore } from '../store'
import { claudeHost, emptyHost, runtime } from './claude'
import { serverHost } from './server'
import type { Config, Host } from './types'

export type { Answer, AskOptions, Host, Local, TreeFile, Usage } from './types'
export { NAMES } from './server'
export { providerFor } from './choice'

/** undefined while the page does not know yet where it runs. */
export const host = createStore<Host | undefined>(undefined)
export const useHost = (): Host | undefined => useStore(host)

async function find(): Promise<Host> {
  const config = await fetch('api/config', { cache: 'no-store' }).then((r) => (r.ok ? (r.json() as Promise<Config>) : null)).catch(() => null)
  if (config?.ok === true) return serverHost(config)
  const claude = runtime()
  return claude ? claudeHost(claude) : emptyHost
}

let asked: Promise<Host> | null = null
/** The place the page runs in. It is looked for once; whoever asks later gets the same answer. */
export function connected(): Promise<Host> {
  return (asked ??= find().then((it) => { host.set(it); return it }))
}
