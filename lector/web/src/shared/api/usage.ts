import { note } from '../ui/toast'
import { textsNow } from '../texts'
import { ERRORS, isLimit, why } from '../texts/errors'
import { createStore } from '../store'
import { NAMES } from './server'
import type { Answer } from './types'

const LETTERS = 3.2 // of one token, about

/** When the plan last said that it is used up; 0 when it never did. */
export const planOut = createStore(0)
export function noticeLimit(e: unknown): void { if (isLimit(e)) planOut.set(Date.now()) }

export interface Spent { usage?: { inputTokens: number; outputTokens: number; cost: number }; tokens?: number }

/** What was used for it so far, together with this answer. Says so when the answer is not all that was asked for. */
export function spent(was: Spent, answer: Answer, prompt: string): Spent {
  const t = textsNow(ERRORS), u = answer.usage
  if (answer.otherModel) note(t.standardModel)
  if (u?.error) { noticeLimit({ message: u.error }); note(t.stoppedEarly(NAMES[answer.by], why({ message: u.error }))) }
  else if (u?.stop === 'max_tokens') note(t.tooLong)
  if (!u) return { ...was, tokens: (was.tokens ?? 0) + Math.round((prompt.length + answer.text.length) / LETTERS) }
  const old = was.usage ?? { inputTokens: 0, outputTokens: 0, cost: 0 }
  const usage = { inputTokens: old.inputTokens + (u.inputTokens || 0), outputTokens: old.outputTokens + (u.outputTokens || 0), cost: old.cost + (u.cost || 0) }
  return { ...was, usage }
}
