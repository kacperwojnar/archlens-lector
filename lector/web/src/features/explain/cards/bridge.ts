import type { Block, DeckCard } from 'lector:engine'
import { Deck } from 'lector:engine'
import { Press } from '../../../shared/engines'
import { look } from '../../../shared/settings/look'
import { choose, settings } from '../../../shared/settings/settings'
import { textsNow } from '../../../shared/texts'
import { drawFigure } from '../../../shared/ui/figure'
import { langName, short, withoutSecrets } from '../../../shared/words'
import { list, type Chat, type Turn } from '../../conversations'
import { isTopic, projectOf } from '../facts'
import { asksAll, KIND as EVCODE, words as evWords } from '../kinds'
import { canSearch } from '../model'
import { clip, tell } from '../say'
import { session } from '../session'
import { woAsk } from './ask'
import { objectsIn } from './lines'
import { now } from './context'
import { isLesson } from './nodes'
import { readNotes } from './notes'
import { WAYS } from '../ways/texts'
import { CARDS } from './texts'
import { showTerm } from './term'
import type { DeckNode } from './types'

/* What the files of lector/web/deck take of the page, under the names they know. Nothing else imports this. */
export { asksAll, EVCODE, evWords, langName, objectsIn as jsonRun, short, woAsk }
/** What somebody has read, for a model that is to write it again. */
export const slTold = (_: unknown, n: DeckNode | null): string => (n && (n.world || n.d) ? readNotes(n) : '')
export const cfg = new Proxy({}, { get: (_, name) => settings.get()[String(name)] }) as Record<string, unknown>
export const setCfg = (name: string, value: unknown): void => choose(name, value)

export function el(tag: string, className?: string, text?: unknown): HTMLElement {
  const e = document.createElement(tag)
  if (className) e.className = className
  if (text != null) e.textContent = String(text)
  return e
}
export function btn(text: string, run: () => void, className = 'sm'): HTMLButtonElement {
  const b = el('button', className, text) as HTMLButtonElement
  b.type = 'button'
  b.onclick = run
  return b
}
/** `names` between backticks are set as code. */
export function codeIn(e: HTMLElement, text: string): HTMLElement {
  String(text).split('`').forEach((x, i) => { if (x) e.append(i % 2 ? el('code', '', x) : x) })
  return e
}
export const tt = (key: string, ...a: string[]): string => {
  const it = ({ ...textsNow(WAYS), ...textsNow(CARDS) } as unknown as Record<string, string | ((...a: string[]) => string)>)[key]
  return typeof it === 'function' ? it(...a) : it ?? key
}
/** What this browser keeps for the page: the places of the imagined worlds. */
export { keep as put, kept as get } from '../../../shared/settings/storage'
export const reduceMo = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches
export const kolaz = (): boolean => look.get() === 'kolaz'
export const quiet = (run: () => void): void => { try { run() } catch { /* a drawing that fails leaves its place empty */ } }
/** The two inks of a conversation, so that it is recognised at a glance. */
export const tkInks = (): string[] => Press.SETS[Press.hash((now.session ?? session.get())?.tree.doc.id ?? '') % Press.SETS.length]
export function figEl(name: string, { size = 64, move = false, color }: { size?: number; move?: boolean; color?: string } = {}): HTMLElement {
  const box = el('div', 'fg')
  box.dataset.f = name
  box.setAttribute('aria-hidden', 'true')
  drawFigure(box, name, { size, moves: move, color: color ?? (kolaz() ? tkInks()[0] : undefined) })
  return box
}
export const shTip = (at: Element, name: string, text: string, ask?: string): void => showTerm(at.getBoundingClientRect(), name, text, ask)
export const wo = { get t() { return { lang: settings.get().lang } } }

/** Whether the model may search the web in this conversation. */
export const canLook = (): boolean => !!now.session && canSearch(now.session)
export const tk = {
  /* what somebody has been working on: a topic that helps there is worth more to them */
  get chats(): Chat[] { return list.get().chats },
  get src(): string { return now.session?.chat.source ?? '' },
  get turns(): Turn[] { return now.session?.turns ?? [] }, get chat() { return now.session?.chat }, get tree() { return now.session?.tree.doc } }
export const tkTopic = (): boolean => isTopic(tk.turns)
/** A topic that belongs to no project: there is nothing to list from. */
export const tkLone = (): boolean => tkTopic() && !!tk.chat && !projectOf(tk.chat)
export const tkSafe = (text: unknown): string => withoutSecrets(String(text ?? ''))
export const tkClip = clip
export { tell as tkTell }
export const woDeck = (n: DeckNode | undefined): boolean => !!n?.world?.stage
export const dkOf = (n: DeckNode) => n.world!.stage!
export const dkAt = (c: DeckCard) => Deck.at(c, now.depth)
export const dkLearns = isLesson
/** What a step of an imagined scene says in real terms. */
export const woSaid = (s: { do?: unknown; lines?: { t: string }[]; points?: string[] }): string => (s.do ? s.lines ?? [] : []).map((l) => l.t).join(' ') || (s.points ?? []).join(' ')

const PLANS: Record<string, { len: string; angles?: string[] }> = {
  recall: { len: 'mid', angles: ['sheet', 'compare', 'asked'] }, quick: { len: 'short' }, facts: { len: 'mid', angles: ['numbers'] }, deep: { len: 'long' },
}
/** How long it is and with which angles it begins, by the way that was chosen. */
export function dkPlan(lean: string): { len: string; angles: string[] } {
  if (lean !== 'own') return { len: PLANS[lean]?.len ?? 'mid', angles: PLANS[lean]?.angles ?? [] }
  const mix = (settings.get().mix ?? {}) as { len?: string; angles?: string[] }
  return { len: ['short', 'mid', 'long'].includes(mix.len ?? '') ? mix.len! : 'mid', angles: (Array.isArray(mix.angles) ? mix.angles : []).filter((a) => Deck.ANGLES[a] && a !== 'own').slice(0, 5) }
}
/** The names of the figures, for a model that is to choose one. */
export function WOFIG(): string {
  const first = (s: string) => s.split(/, (?!.*,)/)[0].replace(/^an? /, ''), icons = Object.entries(Press.ICON), taken = new Set(Object.values(Press.ICON))
  return [
    ...icons.filter(([, f], i) => icons.findIndex((x) => x[1] === f) === i).map(([k, f]) => `${f} (${k})`), ...Object.entries(Press.PLACE).map(([n, d]) => `${n} (${first(d)})`),
    ...Press.NAMES.filter((n) => !taken.has(n) && !Press.PLACE[n]).map((n) => `${n} (${Press.ART[n][0].split(/[,:]/)[0]})`),
  ].join(', ')
}
export type { Block }
