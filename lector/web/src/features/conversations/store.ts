import { connected, type Local } from '../../shared/api'
import { go, place } from '../../shared/navigation'
import { settings } from '../../shared/settings/settings'
import { kept } from '../../shared/settings/storage'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { heardExport } from './exportFile'
import { findAgain } from './lost'
import { TALKS } from './texts'
import { merged } from './turns'
import { keyOf, type Chat, type ChatNews, type Cloud, type Export, type Problem, type State, type Turn } from './types'

/** All conversations of this computer. whole: every place has been read once. off: the server is silent. */
export interface ListState { chats: Chat[]; whole: boolean; problems: Problem[]; cloud: Cloud | null; off: boolean }
export const list = createStore<ListState>({ chats: [], whole: false, problems: [], cloud: null, off: false })

/** Settled as soon as all of them are known, or nobody can say, or somebody has waited long enough. */
export const allListed = (most = 2000): Promise<void> => new Promise((done) => {
  const known = () => !local || list.get().whole || list.get().off
  if (known()) { done(); return }
  const end = () => { clearTimeout(late); stop(); done() }, late = setTimeout(end, most), stop = list.subscribe(() => { if (known()) end() })
})

/** The open one. got: its turns have come. gone: it is not on this computer any more. */
export interface TalkState { chat: Chat | null; turns: Turn[]; got: boolean; gone: boolean }
const NOTHING: TalkState = { chat: null, turns: [], got: false, gone: false }
export const talk = createStore<TalkState>(NOTHING)

const patch = (some: Partial<TalkState>) => talk.set((was) => ({ ...was, ...some }))
const openKey = () => { const c = talk.get().chat; return c ? keyOf(c) : '' }

/* ---- pasted ones lie in this browser ---- */
interface Pasted extends Omit<Chat, 'source' | 'turns' | 'state'> { turns: Turn[] }
export const pastedTalks = (): Pasted[] => kept<Pasted[]>('pasted', []).filter((x) => x && Array.isArray(x.turns))
export const pastedChats = (): Chat[] => pastedTalks().map((x) => ({ id: x.id, source: 'paste', title: x.title, project: x.project ?? '', kind: x.kind ?? '', updated: x.updated,
  state: 'done' }))

/* ---- which one is open ----
   The conversation with an agent in which the person wrote last is the one to show. One that was opened by hand stays until the
   person writes to an agent again: paused is the moment up to which nothing newer counts. */
export const isShown = (c: Chat): boolean => c.source === 'paste' || settings.get()[c.source] !== false
const wroteAt = (c: Chat | null): string => c?.asked || c?.updated || ''
const newest = (): Chat | null => list.get().chats.filter((c) => isShown(c) && !c.bare && !c.link).reduce<Chat | null>((a, c) => (!a || wroteAt(c) > wroteAt(a) ? c : a), null)
const NEVER = '~' // later than every date
let paused = place.get()?.v === 'chats' ? place.get()?.p ?? '' : ''

function open(source: string, id: string): void {
  if (openKey() === keyOf({ source, id })) return
  if (source === 'paste') {
    const it = pastedTalks().find((x) => x.id === id)
    talk.set(it ? { chat: { ...it, source, state: 'done', turns: undefined }, turns: it.turns, got: true, gone: false } : { ...NOTHING, chat: { source, id } })
    if (!it) void bringBack(id)
  } else talk.set({ ...NOTHING, chat: list.get().chats.find((c) => keyOf(c) === keyOf({ source, id })) ?? { source, id, state: '' } })
  stream()
}

/** A pasted one that this browser does not hold any more. */
async function bringBack(id: string): Promise<void> {
  const it = await findAgain(id), chat = { source: 'paste', id }
  if (openKey() !== keyOf(chat)) return
  talk.set(it ? { chat: { ...chat, title: it.title, updated: it.updated, state: 'done', lost: it.lost }, turns: it.turns, got: true, gone: false }
    : { ...NOTHING, chat, got: true, gone: true })
}

function follow(): void {
  const next = newest(), at = place.get()
  if (!next || (openKey() && !settings.get().follow) || (paused && wroteAt(next) <= paused)) return
  if (at?.v === 'chats' && (at.s !== next.source || at.c !== next.id || at.p)) go({ v: 'chats', s: next.source, c: next.id,
    ...(at.w && at.s === next.source && at.c === next.id ? { w: at.w } : {}) }, true)
  open(next.source, next.id)
}

/** Opened by hand. at: a message to go to. */
export function openConversation(it: { source: string; id: string; at?: string }): void {
  paused = wroteAt(newest()) || NEVER
  target.set(it.at ? { key: keyOf(it), id: it.at } : null)
  go({ v: 'chats', s: it.source, c: it.id, p: paused })
  open(it.source, it.id)
}

/** Counts up each time somebody begins to read something among the messages: new ones then come without moving the page. */
export const reading = createStore(0)

/** The message that is to be shown as soon as it is here. */
export const target = createStore<{ key: string; id: string } | null>(null)
/** Goes to one message of the open conversation. */
export const showTurn = (id: string): void => { const { chat } = talk.get(); if (chat) target.set({ key: keyOf(chat), id }) }

/* ---- the stream (lector/conversations/live.py) ---- */
let local: Local | null = null
let source: EventSource | null = null
let streamKey: string | null = null
let retry: ReturnType<typeof setTimeout> | undefined

const quiet = (off: boolean) => { if (list.get().off !== off) list.set((was) => ({ ...was, off })) }

function chatsCame(rows: Chat[], whole: boolean, problems: Problem[]): void {
  const was = list.get(), have = new Set(rows.map(keyOf)), states = new Map(was.chats.map((c) => [keyOf(c), c.state]))
  const all = whole ? rows : [...rows, ...was.chats.filter((c) => !have.has(keyOf(c)))] // not all places have been read yet
  list.set({ ...was, chats: all, whole: was.whole || whole, problems })
  for (const c of all) if (c.state === 'asks' && states.has(keyOf(c)) && states.get(keyOf(c)) !== 'asks') ring(c)
  const { chat, got } = talk.get(), mine = all.find((c) => keyOf(c) === openKey())
  if (mine && chat) patch({ chat: { ...mine, behind: chat.behind, state: got ? chat.state : mine.state, title: mine.title || chat.title } })
  follow()
}

function chatCame(news: ChatNews): void {
  const { chat, turns, got } = talk.get()
  if (!chat || keyOf(news) !== keyOf(chat)) return
  const { turns: fresh, first, from, ...about } = news
  patch({
    chat: { ...chat, ...about, title: about.title || chat.title, project: about.project || chat.project },
    turns: merged(turns, { first, from, turns: fresh }, !got), got: true, gone: false,
  })
}

function stream(): void {
  const { chat } = talk.get(), mine = chat && chat.source !== 'paste' ? chat : null, s = settings.get()
  const key = local && (!document.hidden || s.bell) ? `${mine ? keyOf(mine) : ''}|${s.near !== false}` : null
  if (key === streamKey && (source || key === null)) return
  source?.close()
  source = null
  streamKey = key
  clearTimeout(retry)
  if (key === null || !local) return
  const it = local.events(`api/live?source=${encodeURIComponent(mine?.source ?? '')}&id=${encodeURIComponent(mine?.id ?? '')}${s.near === false ? '&far=1' : ''}`)
  source = it
  const on = <T>(name: string, heard: (data: T) => void) => it.addEventListener(name, (e) => {
    if (source !== it) return
    quiet(false)
    heard(JSON.parse((e as MessageEvent<string>).data) as T)
  })
  on<{ chats?: Chat[]; whole?: boolean; problems?: Problem[] }>('chats', (d) => chatsCame(d.chats ?? [], !!d.whole, d.problems ?? []))
  on<ChatNews>('chat', chatCame)
  on<{ state: State }>('state', (d) => { const c = talk.get().chat; if (c) patch({ chat: { ...c, state: d.state } }) })
  on('gone', () => patch({ gone: true, got: true }))
  on<Export>('export', heardExport)
  on<Cloud>('cloud', (cloud) => list.set((was) => ({ ...was, cloud })))
  on('ping', () => {})
  it.onerror = () => {
    if (source !== it) return
    quiet(true)
    if (it.readyState === EventSource.CLOSED) { source = null; streamKey = null; retry = setTimeout(stream, 2500) }
  }
}

/** The agent waits and the person looks elsewhere: the browser says so, a click opens that conversation. */
function ring(c: Chat): void {
  if (!settings.get().bell || !isShown(c) || !('Notification' in window) || Notification.permission !== 'granted' || (!document.hidden && document.hasFocus())) return
  try {
    const n = new Notification(textsNow(TALKS).asks, { body: [c.title, c.project].filter(Boolean).join(' · '), tag: keyOf(c) })
    n.onclick = () => { window.focus(); n.close(); openConversation(c) }
  } catch { /* on a phone only a service worker may do this */ }
}

/** Listens as long as the page is open, whatever is shown: the list stands beside every place. */
export async function followConversations(): Promise<void> {
  local = (await connected()).local
  const arrive = () => {
    const at = place.get()
    if (at?.v !== 'chats') return
    if (at.c && at.s && (at.p || openKey())) {
      if (keyOf({ source: at.s, id: at.c }) !== openKey()) { paused = wroteAt(newest()) || at.p || NEVER; open(at.s, at.c) }
    } else if (openKey()) go({ v: 'chats', s: talk.get().chat!.source, c: talk.get().chat!.id, ...(paused ? { p: paused } : {}) }, true)
    else follow()
  }
  arrive()
  place.subscribe(arrive)
  settings.subscribe(() => { follow(); stream() })
  document.addEventListener('visibilitychange', () => setTimeout(stream, 60))
  stream()
}
