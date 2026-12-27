import { settings } from '../../shared/settings/settings'

/* For whom an answer is written: the level that somebody has chosen for everything, or for the field that the matter belongs to. */
const DEPTH = {
  easy: 'EASY: for somebody who hears of it for the first time. No term of the trade, or the thing first and its name after it. Fewer facts than the others, each one with its reason, never childish',
  mid: 'NORMAL: for somebody who works in the field but does not know this very thing. Their usual words; a new term is clear from the sentence in which it stands',
  deep: 'EXACT: for somebody who works with it daily, will build on it or has to decide. They know what it is and what it is for. Exact conditions, limits, order, exceptions, what happens underneath, names from the code. More knowledge, not longer words',
  top: 'EXPERT: for somebody who knows it better than most of their colleagues. No definition, no purpose, no common advice: what the documentation does not say, how it is built inside and what follows from that, where good people disagree and why, what breaks at the edge, and by which numbers one decides'
} as const
type Depth = keyof typeof DEPTH
const isDepth = (x: unknown): x is Depth => typeof x === 'string' && x in DEPTH

interface Field { who?: string; by?: number; read?: string[] }
function fields(): [string, Field][] {
  const all = settings.get().fields
  return all && typeof all === 'object' && !Array.isArray(all) ? Object.entries(all as Record<string, Field>) : []
}
const fieldLine = ([name, f]: [string, Field]) =>
  `  "${name}": ${f.who ? `"${f.who}"${f.by ? ', chosen by them' : ', as it was guessed before'}` : 'level not known'}${f.read?.length ? `; has read here about: ${f.read.join(', ')}` : ''}`

export function readerLine(): string {
  const { who } = settings.get(), known = fields()
  if (isDepth(who)) return `THE READER of this answer: ${DEPTH[who]}.${who === 'easy' ? '' : ' What such a reader surely knows is not explained.'}`
  if (!known.some(([, f]) => f.by)) return ''
  return `THE READER of this answer, by the fields of knowledge they have spoken of:\n${known.slice(0, 14).map(fieldLine).join('\n')}\n`
    + 'Take the level of the field that this belongs to: "easy" has never met it, "mid" knows the basics, "deep" works with it daily, "top" is an expert. '
    + 'What such a reader surely knows is not explained. When the field is not there, leave this aside.'
}
