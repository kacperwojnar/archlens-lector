import type { Provider, Settings } from '../settings/settings'
import type { Kind, Tier } from './types'

/** Whose plan pays. Like the conversation: Cursor explains what was said in Cursor. When that one is not signed in, the other
 *  one steps in; a plan that was chosen by hand is kept to. */
export function providerFor(src: string | undefined, plan: Settings['plan'], ready: (p: Provider) => boolean): Provider {
  if (plan !== 'talk') return plan
  const first: Provider = src === 'cursor' ? 'cursor' : 'claude', other: Provider = first === 'cursor' ? 'claude' : 'cursor'
  return !ready(first) && ready(other) ? other : first
}

/** Which model answers. A short answer has to be easier than the text it is about, so it gets the best one too. */
export function tierFor(kind: Kind, quality: Settings['quality']): Tier {
  if (kind === 'best' || quality === 'best') return 'best'
  if (kind === 'ask') return 'quick'
  if (quality !== 'auto') return 'standard'
  return kind === 'shot' || kind === 'whole' || kind === 'free' ? 'best' : kind === 'clear' ? 'clear' : 'standard'
}
