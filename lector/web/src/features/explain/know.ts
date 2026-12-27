import { Aim, Shot, type Request, type ShotPlace } from '../../shared/engines'
import { connected } from '../../shared/api'
import { short, withoutSecrets } from '../../shared/words'
import { answerOf, noteKeyOf, type Chat, type Turn } from '../conversations'
import { codeAbout, isTopic, projectOf, wholeProject } from './facts'
import { cardText, nodeOf } from './cards/nodes'
import { stopNow } from './cards/player'
import { readerLine } from './reader'
import { tell, tellAround, tellWhole } from './say'
import type { Tree } from './tree'

/** The conversation that an answer belongs to; it goes on being told apart when another one is opened. */
export interface Session { key: string; chat: Chat; turns: Turn[]; tree: Tree }
/** What the code said, by the question. */
export type Facts = Map<string, { text: string; wait: Promise<void> }>

const WAIT = 1300 // what comes later serves the next question
const WHOLE = 'They ask about the whole conversation. The first line says what it was for and how far it has come, and nothing repeats it. Then: what is done, the plan that was agreed '
  + 'with its steps in their order, each with how large it is when that is known (how many files, how long), and what waits for them. A thing is called ready only when nothing of it is '
  + 'left to do. What was decided later goes before what was said earlier. None of these may be missing, so points are better here than paragraphs, and 160 words are allowed; what a thing '
  + 'is called in the code is left out, unless they have to look for it. That a result is known only from what the agent said is not worth a word, unless it goes against something.'

/** What was typed may be about any part of the conversation, and not about the message that happens to be the last one. */
export const isLoose = (d: ShotPlace, turn: Turn | undefined, turns: Turn[]): boolean =>
  !d.frag && (!!d.ask || (!!turn && turn === turns.findLast((t) => t.role === 'assistant')))

/** The next question names other things, so it is looked up anew; what was found for the last one stays beside it. */
async function factsFor(all: Facts, q: string, find: () => Promise<string>): Promise<string> {
  let it = all.get(q)
  if (!it) {
    const one = { text: '', wait: Promise.resolve() }
    one.wait = find().then((text) => { one.text = text }, () => {})
    it = one
  }
  all.delete(q)
  all.set(q, it)
  await Promise.race([it.wait, new Promise((done) => setTimeout(done, WAIT))])
  const last = [...all.values()].filter((x) => x !== it && x.text && x.text !== it.text).at(-1)
  if (!last) return it.text
  return it.text ? `${it.text.slice(0, 3600)}\n${last.text.slice(0, 1300)}` : last.text
}

/** What the model has to know before it answers here. */
export async function material(s: Session, d: ShotPlace, r: Request, facts: Facts): Promise<object> {
  const m = await gathered(s, d, r, facts), key = noteKeyOf(s.turns), { note } = s.tree.doc
  const about = [m.about, readerLine()].filter(Boolean).join('\n')
  /* what was understood of the conversation is asked for once, and again when it has gone on */
  return { ...m, about, ...(m.talk ? { note: note ?? null, grasp: key && note?.key !== key ? key : '' } : {}) }
}

async function gathered(s: Session, d: ShotPlace, r: Request, facts: Facts): Promise<{ talk: string; about: string; [more: string]: unknown }> {
  const { chat, turns, tree } = s, turn = turns.find((t) => t.id === d.turn), q = r.q || r.of || d.q, look = !!(await connected()).local && !!projectOf(chat)
  if (isTopic(turns)) {
    const typed = answerOf(turn ?? turns[0]), said = r.q ? '' : ` They typed: ${withoutSecrets(typed).slice(0, 1500)}`
    if (!projectOf(chat)) {
      return { talk: '', typed: r.q ? '' : typed.slice(0, 600), about: `There is no conversation: they typed only this, perhaps as one bare word. Answer from what is widely known, and say what you are not sure of.${said}` }
    }
    const words = q || turns[0].text
    const [found, project] = await Promise.all([factsFor(facts, words, () => codeAbout({ chat, turns, q: words, frag: '', whole: false })), wholeProject(chat, words, false)])
    return { talk: '', look, facts: found, project, room: 100, here: '', about: `There is no conversation with an agent here: they ask about their project ${chat.project ?? ''}, and it is read for you below.${said}` }
  }
  const whole = !!d.whole, title = `Title: ${chat.title || tree.doc.topic}\nProject: ${chat.project || 'unknown'}\n\n`, { goal, note } = tree.doc
  /* a question that was typed may be about the project itself, whatever the last message was about */
  const [found, project] = await Promise.all([
    factsFor(facts, q, () => codeAbout({ chat, turns, turn: whole ? undefined : turn, q, frag: d.frag, whole })), q ? wholeProject(chat, q, true) : '',
  ])
  const message = turn ? tell(turn, d.frag ? 3600 : 5600) : ''
  const around = () => (goal && !note ? `What they are after, as noted earlier: ${goal}\n\n` : '') + tellAround(turns, turn, q, (x) => Aim.norm(x))
  const node = nodeOf(s, d.node ?? '')
  if (node) {
    const behind = turn ? `\n\nThe message that the explanation is about:\n${tell(turn, 3000)}` : ''
    return {
      look, facts: found, project, talk: withoutSecrets(title + around() + behind), here: withoutSecrets(cardText(node, stopNow(node.id)) || message),
      about: 'They are reading an explanation that was made for them, and asked this about the card that is open. <looking_at> is that card, and a short word in the question points at it.',
    }
  }
  const about = whole ? WHOLE : r.q && isLoose(d, turn, turns) ? 'They typed the question. It may be about any part of the conversation; <looking_at> is only the last message.' : ''
  return {
    look, facts: found, project, about, marked: !!d.frag, points: d.points ?? 0,
    talk: withoutSecrets(title + (whole ? tellWhole(turns, 14500 - title.length) : around())),
    frag: withoutSecrets(d.frag || (turn && !r.q ? answerOf(turn) : '')),
    here: withoutSecrets(whole ? '' : d.frag ? `They marked these words:\n«${d.frag}»\n\nin this message:\n${message}` : message),
  }
}

/** The first sentence about a whole conversation says where it stands: it is noted for the list and for the line above the messages. */
export function stands(s: Session, d: ShotPlace): { now: string; todo: string; seen: number } | null {
  const c = d.whole ? d.cards.find((x) => x.h && !x.q) : undefined, last = s.turns.at(-1)?.n ?? -1, { now, seen, todo } = s.tree.doc
  if (!c || d.end !== s.turns.length || now === c.h || (seen === last && todo)) return null
  return { now: short(c.h, 300), seen: last, todo: seen === last ? todo ?? '' : '' }
}

export const wordOf = (lang: string, key: string): string => Shot.word(lang, key)
