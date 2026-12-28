import { keep, kept, keyOf as storageKey } from '../../shared/settings/storage'
import { short } from '../../shared/words'
import { openConversation, pastedTalks } from './store'
import { cleanText } from './turns'
import type { Turn } from './types'

const MOST = 12
/** A pasted text is a conversation like any other: it stays in this browser. about: the project that it belongs to. Gives back its id. */
export function pasteTalk(turns: Turn[], { title = '', kind = '', about }: { title?: string; kind?: string; about?: { key: string; name: string } | null } = {}): string {
  const first = turns.find((t) => t.role === 'user') ?? turns[0], id = Math.random().toString(36).slice(2, 10), updated = new Date().toISOString()
  const name = title || short(cleanText(first.text).split('\n')[0].replace(/[#*`]/g, ''), 90)
  const one = { id, title: name, updated, turns, ...(kind ? { kind } : {}), ...(about ? { about: about.key, project: about.name } : {}) }
  /* the oldest go first when the browser has no room */
  for (let list = [one, ...pastedTalks()].slice(0, MOST); list.length; list = list.slice(0, -1)) {
    keep('pasted', list)
    if (localStorage.getItem(storageKey('pasted'))?.includes(id) ?? !kept('pasted', null)) break
  }
  openConversation({ source: 'paste', id })
  return id
}
