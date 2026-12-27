import { connected } from '../../shared/api'
import { spent } from '../../shared/api/usage'
import { Aim, Press } from '../../shared/engines'
import { settings } from '../../shared/settings/settings'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { langName, withoutSecrets } from '../../shared/words'
import { keyOf, talk, type Turn } from '../conversations'
import { tell, tellAround } from './say'
import { treeNow } from './shots'
import { EXPLAIN } from './texts'
import { saveTree } from './tree'

/* The bubble at words that somebody has marked: two or three sentences at once, and further questions about the same words. */
/** near: the short answer in which the words stand. text: what is on the screen around them. */
export type Spot = { kind: 'talk'; turn: Turn; near: string; text: string } | { kind: 'day'; text: string }
export interface Said { q: string; a: string }
export interface Bubble { at: DOMRect; words: string; spot: Spot; thread: Said[]; /** what is being written */ now: Said | null; held: boolean }
export const bubble = createStore<Bubble | null>(null)

let going: AbortController | null = null
const known = new Map<string, string>()

/** held: it was opened for a question, and stays although the words are no longer marked. */
export function openBubble(at: DOMRect, words: string, spot: Spot, held = false): void {
  going?.abort()
  going = null
  const text = words.replace(/\s+/g, ' ').trim().slice(0, 300)
  bubble.set(text ? { at, words: text, spot, thread: [], now: null, held } : null)
}
export function closeBubble(): void {
  going?.abort()
  going = null
  bubble.set(null)
}

const LEVEL: Record<string, string> = {
  beginner: 'new to this topic: explain its terms, and any maths, from zero',
  intermediate: 'has met this topic in practice; wants the mechanism and patterns that can be used',
  advanced: 'works with this topic every day: go deep into internals, trade-offs, how to measure, cost and performance',
}
const plain = (s: string) => s.replace(/\*\*|__|`/g, '').replace(/^\s*[-•*]\s+/gm, '').replace(/\s+/g, ' ').trim()

function around(spot: Spot, q: string): string {
  if (spot.kind === 'day') return withoutSecrets(`A page that says what they worked on, day by day. The part they are reading:\n${spot.text.slice(0, 5000)}`)
  const { chat, turns } = talk.get(), { turn, text } = spot
  return withoutSecrets(`Their conversation with a coding agent: ${chat?.title ?? ''}${text ? `\n\nThe explanation on their screen:\n${text.slice(0, 4000)}` : ''}`
    + `\n\nThe message of the conversation that it is about:\n${tell(turn, text ? 1800 : 4200)}\n\nWhat was said around it:\n${tellAround(turns, turn, q, (x) => Aim.norm(x)).slice(0, 6000)}`)
}

export function quickPrompt({ words, spot, thread }: Pick<Bubble, 'words' | 'spot' | 'thread'>, q: string): string {
  const { lang, level } = settings.get(), where = spot.kind === 'day' ? 'a page about their days of work' : 'a conversation with a coding agent'
  const before = thread.slice(-3).map((x) => `${x.q ? `Q: ${x.q}` : 'Q: (explain the fragment)'}\nA: ${x.a}`).join('\n')
  const task = q
    ? `Their question: «${q}»\n\nAnswer exactly this question, even when it is general rather than about the fragment: if it asks what a word means, say what it is in plain words first, then in one sentence how it shows up here. Define any other term you use. What is not shown above you answer from what you know of the subject; about their own code or project never guess, and say in a few words when it cannot be seen here.`
    : '\nSay what it means here, in plain words, and define any term you use.'
  return `${q ? "Answer the viewer's question, asked while looking at" : 'Explain'} a fragment of ${where} in 2 or 3 short spoken sentences, in ${langName(lang)}.
The viewer works in software, mostly in .NET; when the lesson is about something else, say nothing about code. Viewer level: ${LEVEL[String(level)] ?? LEVEL.beginner}
${around(spot, q)}
The viewer ${q ? 'is looking at' : 'selected'}: «${withoutSecrets(words)}»
${before ? `\nAlready said in this conversation (do not repeat it):\n${before}\n` : ''}${task} Add one tiny concrete example only if it helps. No preamble, no markdown, no lists, at most 70 words.`
}

export async function askQuick(q: string): Promise<void> {
  const it = bubble.get()
  if (!it) return
  going?.abort()
  const mine = going = new AbortController(), put = (some: Partial<Bubble>) => bubble.set((was) => was && going === mine ? { ...was, ...some } : was)
  const { spot, words, thread } = it, { chat } = talk.get(), day = spot.kind === 'day'
  const key = [spot.kind, day || !chat ? '' : keyOf(chat), day ? '' : spot.turn.id, Press.hash(spot.text), words, q].join('|')
  const done = (a: string) => put({ thread: [...thread, { q, a }], now: null })
  const old = known.get(key)
  if (old && !thread.length) { done(old); return }
  put({ now: { q, a: '…' } })
  const prompt = quickPrompt(it, q), tree = day ? null : treeNow()
  try {
    const got = await (await connected()).ask(prompt, {
      kind: 'ask', signal: mine.signal, src: day ? undefined : chat?.source, onText: (text) => put({ now: { q, a: plain(text) } }),
    })
    if (tree) saveTree(tree, (doc) => ({ ...doc, ...spent({ usage: doc.usage, tokens: doc.tokens }, got, prompt) }))
    const a = plain(got.text)
    if (!thread.length) known.set(key, a)
    done(a)
  } catch (e) {
    if (!mine.signal.aborted) put({ now: { q, a: textsNow(EXPLAIN).noAnswer(why(e)) } })
  }
}
