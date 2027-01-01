import { connected, type Answer } from '../api'
import { settings } from '../settings/settings'
import { createStore } from '../store'
import { textsNow } from '../texts'
import { why } from '../texts/errors'
import { langName, withoutSecrets } from '../words'
import { BUBBLE } from './texts'

/* The bubble at words that somebody has marked: two or three sentences at once, and further questions about the same words. It is the same in a conversation,
   on the page of a day, on a slide and in a file; each of them says here what stands around the words. */
export interface Spot {
  /** the same place gives the same answer again, without a model */
  key: string
  /** "a lesson slide" */
  where: string
  lang: string
  /** what a model has to know about the place */
  around: (q: string) => string
  /** it is asked about everything there, in the field below, and not about marked words */
  wide?: boolean
  /** marked in what was said or explained to them: what is not shown there is never guessed */
  guarded?: boolean
  src?: string
  /** what was used for it is counted there; and what happens with the answer */
  counts?: (got: Answer, prompt: string) => void
  told?: (answer: string) => void
  /** what else can be done with the words there; note: what was typed beside them */
  tools?: { title: string; about: string; run: (words: string, note: string) => void }[]
  /** more than a few sentences: about the words (E), or about the last question. */
  more?: { run: (q: string, words: string) => void; last: string; about: string }
}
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
/** Somebody marks an answer to copy it: the words that it is about are not marked any more, and it stays. */
export const holdBubble = (): void => bubble.set((it) => it && { ...it, held: true })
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

const EXACT = 'even when it is general rather than about the fragment'
const WIDE = 'with the names and values of the lesson. "This" and "it" mean what is on the screen now. What the lesson leaves out you answer from what you know of the subject, and you never remark that the lesson does not say it. Only about their own code or project do you say that you cannot see it, when nothing above shows it'
const GUARD = ' What is not shown above you answer from what you know of the subject; about their own code or project never guess, and say in a few words when it cannot be seen here.'

export function quickPrompt({ words, spot, thread }: Pick<Bubble, 'words' | 'spot' | 'thread'>, q: string): string {
  const { wide, where, lang, guarded } = spot, before = thread.slice(-3).map((x) => `${x.q ? `Q: ${x.q}` : 'Q: (explain the fragment)'}\nA: ${x.a}`).join('\n')
  const task = q
    ? `Their question: «${q}»\n\nAnswer exactly this question, ${wide ? WIDE : EXACT}: if it asks what a word means, say what it is in plain words first, then in one sentence how it shows up here. Define any other term you use.${guarded ? GUARD : ''}`
    : '\nSay what it means here, in plain words, and define any term you use.'
  const head = wide ? "Answer the viewer's question, asked in the middle of a narrated lesson," : `${q ? "Answer the viewer's question, asked while looking at" : 'Explain'} a fragment of ${where}`
  return `${head} in 2 or 3 short spoken sentences, in ${langName(lang)}.
The viewer works in software, mostly in .NET; when the lesson is about something else, say nothing about code. Viewer level: ${LEVEL[String(settings.get().level)] ?? LEVEL.beginner}
${spot.around(q)}${wide ? '' : `\nThe viewer ${q ? 'is looking at' : 'selected'}: «${withoutSecrets(words)}»`}
${before ? `\nAlready said in this conversation (do not repeat it):\n${before}\n` : ''}${task} Add one tiny concrete example only if it helps. No preamble, no markdown, no lists, at most 70 words.`
}

export async function askQuick(q: string): Promise<void> {
  const it = bubble.get()
  if (!it) return
  going?.abort()
  const mine = going = new AbortController(), put = (some: Partial<Bubble>) => bubble.set((was) => was && going === mine ? { ...was, ...some } : was)
  const { spot, words, thread } = it, key = [spot.key, spot.wide ? '' : words, q].join('|')
  const done = (a: string) => { put({ thread: [...thread, { q, a }], now: null }); if (going === mine) spot.told?.(a) }
  const old = known.get(key)
  if (old && !thread.length) { done(old); return }
  put({ now: { q, a: '…' } })
  const prompt = quickPrompt(it, q)
  try {
    const got = await (await connected()).ask(prompt, { kind: 'ask', signal: mine.signal, src: spot.src, onText: (text) => put({ now: { q, a: plain(text) } }) })
    spot.counts?.(got, prompt)
    const a = plain(got.text)
    if (!thread.length) known.set(key, a)
    done(a)
  } catch (e) {
    if (!mine.signal.aborted) put({ now: { q, a: textsNow(BUBBLE).noAnswer(why(e)) } })
  }
}
