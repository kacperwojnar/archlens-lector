import { FRDEEP, frAdd, frGrowPrompt, frInside, frKids, frPrompt, type Part } from 'lector:fractal'
import { brOf, mdEnd, mdPart } from 'lector:texts'
import { Shot } from '../../../shared/engines'
import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { stopReading } from '../cards/aloud'
import { CODE, graspAsk, type TreeView } from '../cards/ask'
import { during, giveUp, noted, seenTo, settle } from '../cards/begin'
import { worldOf } from '../cards/blocks'
import { meant } from '../cards/intent'
import { objectsIn } from '../cards/lines'
import { factsOf, looks, origin, typed, viewOfTree } from '../cards/make'
import { changed, jobsOf, keepNodes, making, newId, setJobs } from '../cards/nodes'
import { readNotes } from '../cards/notes'
import { speakOf } from '../cards/player'
import { CARDS } from '../cards/texts'
import type { DeckNode, Job, Want } from '../cards/types'
import type { Session } from '../know'
import { askModel, keepNote } from '../model'
import { kindOf, linksOf, lookSaid, named, questions, S, tellEarly, type Loose } from './common'
import { WAYS } from './texts'

/* A fractal: the whole in one sentence and two sizes of its parts are written at once. What lies further in is written when somebody goes there. */

export async function fractal(s: Session, t: TreeView, n: DeckNode, o: Want, again: () => void): Promise<void> {
  if (o.refine && !o.brow) { await meant(s, t, n, o, await factsOf(s, o), new AbortController().signal); speakOf(s, n) }
  const prompt = frPrompt(t, n, o) + mdEnd(o, mdPart(o)) + graspAsk(s.tree.doc, o), seen = seenTo(s, o)
  let at = 0, kick = '', failed = ''
  const line = (x: Loose) => {
    if (S(x.kick, 200) && !x.whole && !x.h) { kick = S(x.kick, 200); tellEarly(n, { kick }); return }
    const whole = x.whole && typeof x.whole === 'object' ? (x.whole as Loose) : S(x.gist, 700) ? x : null
    if (whole) {
      n.world = worldOf({ ...whole, kick: kick || S(whole.kick, 200), links: linksOf(t, n, o, whole.links), frac: { rule: whole.rule, parts: n.world?.frac?.parts ?? [] } })
      named(s, n)
      if (seen != null && n.world) keepNote(s, { goal: whole.goal, now: whole.now, todo: n.world.todo }, seen)
      return
    }
    if (Array.isArray(x.next)) { if (n.world) n.world.next = questions(x.next); return }
    n.world ??= worldOf({ kick, title: n.title, gist: kick || S(x.h, 200), frac: { parts: [] } }) // the line about the whole was lost
    if (n.world?.frac) frAdd(n.world.frac, x)
  }
  const take = (text: string) => { const r = objectsIn(noted(s, o, text), at); at = r.end; r.out.forEach(line); if (r.out.length) changed() }
  try {
    const code = await factsOf(s, o), look = looks(s, o), full = prompt.split(CODE).join(code) + (look ? `\n${Shot.looks}` : '')
    take(`${await askModel(s, full, { kind: kindOf(o), signal: new AbortController().signal, asked: typed(s, o), look, onText: take, ...lookSaid(n) })}\n`)
  } catch (e) { failed = e instanceof Error ? e.message : ' ' }
  making.delete(n.id)
  if (!n.world?.frac?.parts.length || failed) { giveUp(s, n, o, failed.trim(), again); return }
  settle(s, n, o, textsNow(WAYS).readyF)
}

/** What is being written inside this part. */
export const growing = (n: DeckNode, at: string): Job | undefined => jobsOf(n).find((j) => j.how === 'grow' && j.after === at)
/** Whether there is anything to ask for inside this part. */
export const canGrow = (n: DeckNode, x: Part): boolean => !x.end && x.at.split('.').length < FRDEEP && !n.of && !making.has(n.id) && !frKids(n.world!.frac!.parts, x.at).length

/** Goes into a part that has nothing inside yet: its parts are written, and come one by one. */
export async function growAt(s: Session, n: DeckNode, part: Part): Promise<void> {
  const before = n.world?.frac, stop = new AbortController()
  if (!before) return
  if (making.has(n.id) || jobsOf(n).length) { note(textsNow(CARDS).waitOther); return }
  const o: Want = { ...origin(s, n), depth: brOf(n)?.who }
  const put = (text: string) => { const lines = objectsIn(text, 0).out; if (lines.length) { n.world!.frac = frInside(before, part.at, lines); changed() } }
  stopReading()
  setJobs(n, [{ id: newId('j'), how: 'grow', after: part.at, stop }])
  await during(s, n, async () => {
    try {
      const code = await factsOf(s, o), look = looks(s, o, true)
      speakOf(s, n)
      const prompt = frGrowPrompt(viewOfTree(s), n, o, part, readNotes(n)).split(CODE).join(code) + (look ? `\n${Shot.looks}` : '')
      put(`${await askModel(s, prompt, { kind: 'clear', signal: stop.signal, asked: [typed(s, o), part.h].filter(Boolean).join('\n'), look, onText: put })}\n`)
      const { parts } = n.world!.frac!
      if (!frKids(parts, part.at).length && !parts.find((x) => x.at === part.at)?.end) throw new Error(textsNow(WAYS).noFrac0)
      keepNodes(s, n)
    } catch (e) {
      n.world!.frac = before
      if (!stop.signal.aborted) note(`${textsNow(CARDS).failed}: ${e instanceof Error ? e.message : ''}`)
    }
  })
  setJobs(n, [])
}
