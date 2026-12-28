import { Aim, Shot } from '../../shared/engines'
import { choose, settings, type Settings } from '../../shared/settings/settings'

/** "From now on always …": it is kept, and what it says about the page itself is done at once. Gives back how to undo it; null when
 *  nothing was to be kept. */
export function always(q: string): (() => void) | null {
  if (!Aim.read(q).always) return null
  const now = settings.get(), s = Aim.norm(q), next: Partial<Settings> = {}, says = (re: RegExp) => re.test(s)
  if (Aim.read(q).size !== 'wide' && !isBrief() && says(/krotk|krocej|szybk|zwiezl|short|brief|quick/)) next.tell = 'aim'
  if (says(/po angielsku|in english/)) next.lang = 'en'
  else if (says(/po polsku|in polish/)) next.lang = 'pl'
  if (says(/bez glosu|nie czytaj|without (?:a |the )?voice|no voice/)) next.sound = false
  for (const k of Object.keys(next)) if (now[k] === next[k]) delete next[k]
  if (!Object.keys(next).length || s.split(' ').length > 6) {
    const wish = Shot.ever(now.wish, q)
    if (wish) next.wish = wish
  }
  const names = Object.keys(next)
  if (!names.length) return null
  const was = names.map((k): [string, unknown] => [k, now[k]])
  names.forEach((k) => choose(k, next[k]))
  return () => was.forEach(([k, v]) => choose(k, v))
}

/** Whether explanations are short ones; the other ways are decks and worlds, and those are on the old page. */
export const isBrief = (): boolean => ['aim', 'quick', 'real'].includes(String(settings.get().tell))

/** The way of explaining that was chosen for everything, as cards know it: '' is the usual one. */
export const leanNow = (): string => { const way = String(settings.get().tell); return ['aim', 'show', 'world', 'slides'].includes(way) ? '' : way }

/** Concretes: asked for by name in the question, or chosen for every question that does not say what else it wants. */
export function wantsReal(q: string): boolean {
  const a = Aim.read(q), small = a.size !== 'wide' && !a.as
  return small && (a.want === 'real' || (settings.get().tell === 'real' && !a.want && !a.always))
}

const CARDS = /slajd|prezentacj|\bkart(y|ach|ami)?\b|slides?\b|\bcards\b/i
/** Whether somebody asks for cards or slides by name. */
export const asksCards = (q: string): boolean => CARDS.test(q)

/** Which cards a big question opens: a lesson, unless somebody has chosen cards or asks for them. */
export function cardsFor(q: string, a: { want: string; plain?: boolean; as?: string }, learns?: boolean): { lean: string; plain?: boolean } {
  const learn = learns ?? (settings.get().wide !== 'cards' && !asksCards(q))
  const lean = learns ? 'learn' : a.want === 'remind' ? 'recall' : a.plain && !learn ? 'easy' : a.want === 'numbers' ? 'facts' : a.want === 'show' ? 'see' : learn ? 'learn' : ''
  return { lean, plain: a.plain }
}
