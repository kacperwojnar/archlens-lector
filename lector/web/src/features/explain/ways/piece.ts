import { frAgain, frMendPrompt } from 'lector:fractal'
import { brOf, md, mdCard, mdCome, mdNotes } from 'lector:texts'
import { woAllPrompt, woPrompt, woTaught } from 'lector:ways'
import { Aim, Shot } from '../../../shared/engines'
import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { withoutSecrets } from '../../../shared/words'
import { CODE, type TreeView } from '../cards/ask'
import { stopReading } from '../cards/aloud'
import { during } from '../cards/begin'
import { objectsIn } from '../cards/lines'
import { factsOf, looks, origin, typed, viewOfTree } from '../cards/make'
import { changed, isEach, isFractal, keepNodes, newId, setJobs } from '../cards/nodes'
import { readNotes } from '../cards/notes'
import { speakOf } from '../cards/player'
import { CARDS } from '../cards/texts'
import type { CardStop, DeckNode, Want } from '../cards/types'
import { keepVersion, snap } from '../cards/versions'
import type { Session } from '../know'
import { askModel } from '../model'
import { rawScene, replaceScene, sceneFrom, scenesOf } from './scenes'

/* One scene of a story, one thing on a list, or one part of a fractal is put right by itself; all the others stay as they are. */
type Loose = Record<string, unknown>
export interface Spot { k: 'item' | 'scene' | 'part'; i: number; t: string }
export const hasPlace = (n: DeckNode, at: CardStop | undefined): boolean => (isEach(n) ? n.world!.every!.items.length > 0 : at?.k === 'scene' || at?.k === 'part')

const partsOf = (n: DeckNode) => n.world!.frac!.parts
/** What a remark is about: the thing that it names, else the one before the eyes. */
export function placeOf(n: DeckNode, at: CardStop | undefined, q: string): Spot | null {
  if (isFractal(n)) { const i = partsOf(n).findIndex((x) => x.at === at?.id); return i < 0 ? null : { k: 'part', i, t: `${partsOf(n)[i].at} ${partsOf(n)[i].n}` } }
  if (!isEach(n)) { const i = at?.k === 'scene' ? Number(at.id) - 1 : -1, s = scenesOf(n).at(i); return i >= 0 && s ? { k: 'scene', i, t: s.title } : null }
  const { items } = n.world!.every!, said = Aim.norm(q), named = items.findIndex((x) => x.n.length > 2 && said.includes(Aim.norm(x.n)))
  const stage = document.getElementById('woStage'), top = stage?.getBoundingClientRect().top ?? 0
  const i = named >= 0 ? named : [...(stage?.querySelectorAll<HTMLElement>('.ev-i') ?? [])].findIndex((c) => c.getBoundingClientRect().bottom > top + 60), it = items.at(i)
  return i >= 0 && it ? { k: 'item', i, t: it.n } : null
}

function promptFor(t: TreeView, n: DeckNode, o: Want, { k, i, t: name }: Spot, q: string): string {
  if (k === 'part') return frMendPrompt(t, n, o, partsOf(n)[i], readNotes(n), withoutSecrets(q))
  const item = k === 'item', each = item ? null : Aim.each(q), scene = scenesOf(n).at(i), before = mdNotes(n)
  const was = item ? (({ n: called, does, owns, care, facts }) => ({ n: called, does, owns, care, facts }))(n.world!.every!.items[i]) : { h: scene!.title, say: scene!.points.join(' ') }
  const whole = each ? `${each.n || 'as many'} lines, one for each thing: each a line for one scene, with its picture`
    : item ? 'ONE line: this one thing, as a line for one thing on the list with its "n"'
      : 'ONE line: this one scene, as a line for one scene, with its picture; only when the remark is about several things on it, one such line for each of them'
  return `${item ? woAllPrompt(t, n, o, null) : woPrompt(t, n, o)}

ALL OF THIS IS WRITTEN ALREADY, and they have read it:
<<<DONE
${withoutSecrets(readNotes(n).slice(0, 14000))}
DONE>>>
They have stopped at ${item ? 'one thing on the list' : `scene ${i + 1}`}, "${withoutSecrets(name)}": ${withoutSecrets(JSON.stringify(was))}
They ${mdCard({ wish: q, one: item }, 'scene')}.
${before ? `What they had said earlier, still true:\n${withoutSecrets(before)}\n` : ''}Your whole output now is ${whole}. No other line, no kick, no world, no next.`
}
function put(n: DeckNode, { k, i }: Spot, lines: Loose[]): void {
  if (k === 'item') {
    const x = lines.find((y) => typeof y.does === 'string' && y.does.trim()), old = n.world!.every!.items[i]
    if (!x) throw new Error(md('none'))
    const got = woTaught(x)
    Object.assign(old, { ...got, f: got.f || old.f, facts: got.facts.length ? got.facts : old.facts })
    return
  }
  if (k === 'part') {
    const made = frAgain(n.world!.frac!, partsOf(n)[i].at, lines)
    if (!made) throw new Error(md('none'))
    n.world!.frac = made
    return
  }
  const old = rawScene(n, i)!, made = mdCome(lines.flatMap((x): Loose[] => { const one = sceneFrom(x); return one ? [one] : [] }), n.slides as Loose[], old)
  if (!made.length) throw new Error(md('none'))
  made.forEach((x, j) => { x.aha = !!old.aha && j === made.length - 1 })
  made[0].by ||= old.by
  replaceScene(n, i, made)
}
export async function mendPlace(s: Session, n: DeckNode, at: Spot, q: string): Promise<void> {
  const t: TreeView = { ...viewOfTree(s), cast: [...((s.tree.doc.cast as unknown[] | undefined) ?? [])] }, stop = new AbortController()
  const o: Want = { ...origin(s, n), depth: brOf(n)?.who, refine: '' }
  stopReading()
  setJobs(n, [{ id: newId('j'), how: 'mend', wish: q, stop }])
  await during(s, n, async () => {
    try {
      const code = await factsOf(s, o), look = looks(s, o, true)
      speakOf(s, n)
      const prompt = promptFor(t, n, o, at, q).split(CODE).join(code) + (look ? `\n${Shot.looks}` : '')
      const text = await askModel(s, prompt, { kind: 'clear', signal: stop.signal, asked: [typed(s, o), q].filter(Boolean).join('\n'), look }), old = snap(n)
      put(n, at, objectsIn(`${text}\n`, 0).out)
      keepVersion(n, old, q, at.t)
      keepNodes(s, n)
      note(md('done'))
    } catch (e) { if (!stop.signal.aborted) note(`${textsNow(CARDS).failed}: ${e instanceof Error ? e.message : ''}`) }
  })
  setJobs(n, [])
  changed()
}
