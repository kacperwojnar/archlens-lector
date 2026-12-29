import { settings } from '../../shared/settings/settings'
import { createStore } from '../../shared/store'
import { answerOf, keyOf, talk, type Turn } from '../conversations'
import type { Session } from './know'
import { loadTree } from './tree'

/* The open conversation together with what lies with it. One in which something is still being written stays as it is when another one
   is opened, and is found again. */
export const session = createStore<Session | null>(null)
const busy: ((s: Session) => boolean)[] = []
/** Who still writes into a conversation says so here. */
export const keepWhile = (test: (s: Session) => boolean): void => { busy.push(test) }
const kept = new Set<Session>()
/** Something is still being written into it. */
export const works = (s: Session) => busy.some((test) => test(s))
/** One that is open, or in which something is still being written. */
export const heldSession = (key: string): Session | undefined => [session.get(), ...kept].find((s) => s?.key === key) ?? undefined
let wanted = '', entering: Promise<void> = Promise.resolve()

/** Asked for while what lies with the conversation is still being read: it waits, and is not lost. */
export function whenRead(run: () => void): void {
  const key = wanted
  if (session.get()) run()
  else void entering.then(() => { if (session.get()?.key === key) run() })
}

async function enter(key: string): Promise<void> {
  const was = session.get()
  if (was) kept.add(was)
  for (const s of kept) if (!works(s)) kept.delete(s)
  wanted = key
  const old = [...kept].find((s) => s.key === key), { chat, turns } = talk.get()
  session.set(old ?? null)
  if (!chat || old) return
  const tree = await loadTree(chat).catch(() => null)
  if (!tree || wanted !== key) return
  const now = talk.get()
  session.set({ key, chat: now.chat ?? chat, turns: now.turns.length ? now.turns : turns, tree })
}

/** Listens as long as the page is open. finished: the agent has just ended a longer reply, and the settings ask for its point. */
export function followSession(finished: (turn: Turn) => void): () => void {
  let state: string | undefined
  const writes = (x?: string) => x === 'working' || x === 'writing'
  const heard = () => {
    const { chat, turns, got } = talk.get(), key = chat ? keyOf(chat) : ''
    if (!got) { if (key !== wanted && wanted) { wanted = ''; const s = session.get(); if (s) kept.add(s); session.set(null) } return }
    if (key !== wanted) { state = chat?.state; entering = enter(key); return }
    const s = session.get()
    if (!s || !chat) return
    s.chat = chat
    s.turns = turns
    const was = state, last = turns.at(-1)
    state = chat.state
    if (settings.get().selfShot && writes(was) && !writes(state) && last?.role === 'assistant' && answerOf(last).length > 420) finished(last)
  }
  heard()
  return talk.subscribe(heard)
}
