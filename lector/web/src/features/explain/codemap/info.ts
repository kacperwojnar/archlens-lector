import { connected, type Local } from '../../../shared/api'
import { createStore, useStore } from '../../../shared/store'
import { keyOf, talk } from '../../conversations'
import { editsOf, projectOf } from '../facts'
import type { MapInfo } from './types'

/* Whether the open conversation has a map of its code. The server says it for a conversation, and what was changed since. */
interface Known { key: string; info: MapInfo | null }
export const codeMap = createStore<Known | null>(null)
const now = (x: Known | null, key: string) => (x?.key === key ? x.info : null)
const can = (it: MapInfo | null) => !!it && (it.ok || it.why === 'parsers')
const keyNow = () => { const { chat } = talk.get(); return chat ? keyOf(chat) : '' }
export const infoNow = (): MapInfo | null => now(codeMap.get(), keyNow())
export const hasMap = (): boolean => can(infoNow())
export function useHasMap(): boolean {
  const { chat } = useStore(talk)
  return can(now(useStore(codeMap), chat ? keyOf(chat) : ''))
}
/** Code was changed here, yet there is no map: the button stays and says why. */
export function useWhyNot(): boolean {
  const { chat, turns } = useStore(talk), it = now(useStore(codeMap), chat ? keyOf(chat) : '')
  return !!it && !it.ok && turns.some((t) => editsOf(t).length)
}
export async function withServer<T>(run: (local: Local) => Promise<T>): Promise<T | null> {
  const { local } = await connected()
  return local ? run(local).catch(() => null) : null
}
export async function askInfo(): Promise<MapInfo | null> {
  const { chat } = talk.get(), key = keyNow(), at = chat && projectOf(chat)
  if (!at) return null
  const info = await withServer((local) => local.get<MapInfo>(`api/map?${new URLSearchParams(at)}`))
  if (keyNow() !== key) return null
  codeMap.set({ key, info })
  return info
}
