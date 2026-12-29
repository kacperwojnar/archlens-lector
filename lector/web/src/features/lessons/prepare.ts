import { lineJ, MAXSRC, SLCODE, slCount, slLeft, slNums, slParts, SLPLAN, SLREAD, slSize, SLWHOLE, slWrite } from 'lector:slides'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { note } from '../../shared/ui/toast'
import { go, place } from '../../shared/navigation'
import { short } from '../../shared/words'
import { madeOf, slLast } from '../../shared/lesson/open'
import type { From, Lesson, Material } from '../../shared/lesson/types'
import { origins } from '../../shared/lesson/ports'
import { saveLesson } from './keep'
import { begin } from './make'
import type { Step } from 'lector:slides'
import { askAI } from './model'
import { changed, job, open } from './state'
import { LESSONS } from './texts'

/* Slides from something that is there already: an explanation, a conversation, a day. A big one is read in parts first. Who wants agents gets them: they read all of it, check in
   the
   code what is true, and an editor settles the order, before a slide is written. */
interface Fact { n: number[]; w: number; k: string; t: string }
const read = new Map<string, { facts: Fact[]; seen: string }>() // what was read once is not read again when only the way of making the slides is changed
const AT_ONCE = 4, MANY = 110

async function each<T, R>(list: T[], f: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  let next = 0
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, list.length) }, async () => { while (next < list.length) { const i = next++; out[i] = await f(list[i], i) } }))
  return out
}
const objects = (text: string) => text.split('\n').map(lineJ).filter((x) => !!x)

function step(t: Lesson, k: 'read' | 'code' | 'plan' | 'stage' | 'write', on: 'on' | 'done', text = ''): void {
  const steps = (t.steps ??= []), old = steps.find((x) => x.k === k), words = textsNow(LESSONS)
  if (old) Object.assign(old, { on, t: text || old.t }); else steps.push({ k, on, t: text || words[k] })
  changed()
}

async function prepare(o: Material, t: Lesson, lang: string, stop: AbortSignal): Promise<(b: Step) => string> {
  const n = slCount(o), big = slSize(o) > SLWHOLE, crew = !!t.crew, ask = (p: string, kind?: 'clear') => askAI(t, p, { signal: stop, src: o.src, kind })
  const facts = o.facts ? await o.facts().catch(() => '') : ''
  /* lines of the code can be shown on a slide word for word, so the changed files are the source of this lesson */
  const diff = /<<<CODE\n([\s\S]*?)\nCODE>>>/.exec(facts), rest = diff ? facts.replace(diff[0], '') : facts
  if (diff) t.source = diff[1].slice(0, MAXSRC)
  let notes = '', plan = ''
  if (big || (crew && o.says.length)) {
    const parts = slParts(o.says), key = [o.key, o.says.length, slSize(o), lang].join('|'), words = textsNow(LESSONS)
    let done = 0
    const tell = () => step(t, 'read', done < parts.length ? 'on' : 'done', parts.length > 1 ? words.readParts(done, parts.length) : '')
    tell()
    if (!read.has(key)) {
      const check = crew && facts ? (step(t, 'code', 'on'), ask(SLCODE(o, facts)).catch((e: unknown) => { if (stop.aborted) throw e; return '' }).finally(() => step(t, 'code',
        'done'))) : Promise.resolve('')
      check.catch(() => { /* heard below */ })
      const got = await each(parts, async (p, i) => { const text = await ask(SLREAD(o, p, i, parts.length)); done++; tell(); return text })
      const list = got.flatMap(objects).filter((x) => typeof x.t === 'string').map((x) => ({ n: slNums(x.n), w: Number(x.w) || 2, k: String(x.k ?? ''), t: String(x.t).slice(0,
        400) }))
      if (!list.length) throw new Error(words.nothing)
      const seen = objects(await check).filter((x) => typeof x.t === 'string').map((x) => `${String(x.is)}: ${String(x.t)}`).join('\n')
      read.set(key, { facts: list, seen })
    }
    done = parts.length
    tell()
    const { facts: list, seen } = read.get(key)!
    o.checked = seen
    notes = (list.length > MANY ? list.filter((x) => x.w > 1) : list).map((x) => JSON.stringify(x)).join('\n')
    o.notes = list
    o.tail = o.says.slice(-2).map((x) => x.text).join('\n\n').slice(-5000)
    if (crew) {
      step(t, 'plan', 'on')
      plan = objects(await ask(SLPLAN(o, notes, n),
        'clear')).map((x) => { if (Array.isArray(x.left)) { t.left = slLeft(x.left); return '' } return typeof x.s === 'string' ? JSON.stringify(x) : '' }).filter(Boolean).join('\n')
      step(t, 'plan', 'done')
    }
  }
  return (b) => {
    if (b === 'plan') step(t, 'stage', 'on'); else { step(t, 'stage', 'done'); step(t, 'write', 'on') }
    return slWrite(o, t, lang, n, notes, plan, rest, b)
  }
}

/** They are there: what nobody put on a slide and nobody named as left out is named by the page itself, and a branch leads to them from where they came. */
function ready(t: Lesson, o: Material): void {
  const root = t.nodes[t.rootId], left = slLeft([...(t.left ?? []), ...(t.plan?.left ?? [])]), on = new Set([...root.slides.flatMap((s) => s.msg ?? []),
    ...left.flatMap((x) => x.n)])
  if (on.size && !o.day) {
    const lost = (o.notes ?? []).filter((x) => x.w > 2 && x.n.length && !x.n.some((n) => on.has(n) || on.has(n - 1) || on.has(n + 1)))
    for (const x of lost.slice(0, 8 - left.length)) { left.push({ t: short(x.t, 150), n: x.n }); x.n.forEach((n) => on.add(n)) }
  }
  t.left = left
  if (t.from) t.from.made = 1
  delete t.steps
  saveLesson(t)
  o.ready?.(t, t.plan?.kick ?? '')
  changed()
  const words = textsNow(LESSONS)
  if (open() !== t || place.get()?.v !== 'slides') note(words.ready(short(t.topic, 60)), { label: words.open, run: () => go({ v: 'slides', d: t.id }) })
}
export function slidesFrom(o: Material): void {
  madeOf(o)
  const crew = !!settings.get().crew
  void begin(o.title, (lang, t, stop) => prepare(o, t, lang, stop), { from: o.from, crew, naming: true, src: o.src, brief: o.brief, done: (t) => ready(t, o) })
}

/** The same slides once more, for instance with agents. What was gathered is still at hand, or it is gathered again. */
export async function again(t: Lesson, from: From): Promise<void> {
  const same = slLast && (slLast.day ? slLast.day === from.id : slLast.from.tree === from.tree && slLast.of === from.node && slLast.turn === from.turn) ? slLast : null
  const o = same ?? (await origins.again(from)), now = job.get()
  if (!o) { note(textsNow(LESSONS).cannotOpen); return }
  if (now?.t === t) now.stop.abort()
  slidesFrom(o)
}
/** The numbers of messages as people write them: 3–5, 9. */
export function spans(list: number[]): string {
  const out: [number, number][] = []
  for (const n of [...list].sort((a, b) => a - b)) { const last = out.at(-1); if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]) }
  return out.map(([a, b]) => (a === b ? String(a) : `${a}–${b}`)).join(', ')
}
