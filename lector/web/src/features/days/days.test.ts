import { expect, test } from 'vitest'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { notesOf } from './notes'
import { dayPrompt } from './prompt'
import { PARTS } from './parts'
import { cleaned, emptyMap, withLines } from './read'
import { DAYS } from './texts'
import type { DayMap, DayThought, Material } from './types'

/* The snapshots were taken from the page that was here before this one: a day that was mapped there opens here as the same map. */
const DAY = '2026-12-24'
const ref = (n: number) => ({ source: 'claude', chat: 'c1', id: `m${n}`, n, role: 'user', at: `2026-12-24T1${n}:00:00Z`, q: `words ${n}` })
const refs = Object.fromEntries([1, 2, 3].map((n) => [`1.${n}`, ref(n)]))
const ANSWER = `Sure, here is the map:
{"gist":"One refund for one order","title":"Refund once"}
{"id":"a1","in":"done","k":"checked","h":"The gate knows a repeat","say":"It keeps the number.","from":["[1.1]","1.9","1.1"]}
{"id":"a2","in":"think","k":"nonsense","h":"The key belongs in the store","say":"Memory is gone after a restart.","from":["1.2"]},
{"id":"a1","in":"done","h":"twice the same id","from":["1.1"]}
{"id":"a3","in":"open","h":"nothing behind it","from":["7.7"]}
{"id":"a4","in":"__proto__","h":"no such part","from":["1.1"]}
{"id":"a5","in":"open","k":"question","h":"Where to keep it?","say":"","from":["1.3"]}
{"a":"a1","b":"a2","how":"where the key lives"}
{"a":"a2","b":"a1","how":"the same thread"}
{"a":"a1","b":"zz","how":"to nowhere"}
{"id":"c1","in":"sum","k":"guess","h":"It must go to disk","say":"Both say so.","of":["a1","a2","c1"]}
{"id":"c2","in":"sum","h":"from one thought","of":["a1"]}
{"next":["Which table?","","Who cleans it?","When?","And?"]}`

const at = { a1: [10, 20] as [number, number] }
const talks = [{ source: 'claude', id: 'c1', title: 'Refunds', project: 'webshop', from: '2026-12-24T09:10:00Z', to: '2026-12-24T11:40:00Z' }]

test.each(['pl', 'en'] as const)('what is asked about a day, what is read out of the answer, and what is written down (%s)', (lang) => {
  settings.set({ ...settings.get(), lang })
  const prompt = dayPrompt({ text: '[1.1] PERSON: password=hunter2hunter2', refs } as unknown as Material, lang)
  expect(prompt).not.toContain('hunter2')
  expect(prompt).toMatchSnapshot()

  const map = withLines(emptyMap({ at, talks }), ANSWER.split('\n'), refs)
  expect(map).toMatchSnapshot()
  expect(map.thoughts.map((t) => t.id)).toEqual(['a1', 'a2', 'a5', 'c1'])
  expect(map.links).toHaveLength(1)

  const kept = JSON.parse(JSON.stringify({ ...map, v: 1, day: DAY, usage: { inputTokens: 1, outputTokens: 2, cost: 0 }, later: 'kept' })) as DayMap
  expect(cleaned(kept)).toEqual(kept)
  expect(notesOf(map, DAY)).toMatchSnapshot()
})

/* ---- what gets onto the map: only what rests on something that was said that day ---- */
const thought = (id: string, more: object = {}) => ({ id, in: 'done', k: 'checked', h: `H ${id}`, say: 'S', from: ['1.1'], ...more })
const read = (...rows: unknown[]): DayMap => withLines(emptyMap(), rows.map((x) => JSON.stringify(x)), refs)
const names = (map: DayMap) => map.thoughts.map((t: DayThought) => t.id)

test('a thought without a message behind it is left out', () => {
  const map = read(thought('a'), thought('b', { from: ['7.7'] }), thought('c', { from: [] }), thought('d', { from: '1.1' }), thought('e', { from: ['[1.2]', '7.7', '1.2'] }))
  expect(names(map)).toEqual(['a', 'e'])
  expect(map.thoughts[1].from?.map((r) => r.id)).toEqual(['m2'])
})
test('a conclusion rests on two thoughts and never on another conclusion', () => {
  const end = { in: 'sum', k: 'seen', h: 'End' }, on = (id: string, ...of: string[]) => ({ id, ...end, of })
  expect(names(read(thought('a'), thought('b'), on('s1', 'a', 'b'), on('s2', 'a', 's1'), on('s3', 'a', 'a'), on('s4', 'a', 'zz')))).toEqual(['a', 'b', 's1'])
})
test('a thread needs two ends and a reason', () => {
  const how = (a: string, b: string, why?: string) => ({ a, b, how: why })
  expect(read(thought('a'), thought('b'), how('a', 'b', 'one cause'), how('b', 'a', 'again'), how('a', 'a', 'itself'), how('a', 'zz', 'nowhere'), how('a', 'b')).links)
    .toEqual([{ a: 'a', b: 'b', how: 'one cause' }])
})
test('what nobody knows is never called checked', () => {
  expect(read(thought('a', { k: 'proven' }), thought('b', { k: null }), { id: 's', in: 'sum', k: 'sure', h: 'End', of: ['a', 'b'] }).thoughts.map((t) => t.k)).toEqual(['said', 'said', 'guess'])
})
test('rubbish does no harm', () => {
  const map = read(null, 5, 'x', [], {}, { id: 'a' }, { in: 'constructor', id: 'a', h: 'x', from: ['1.1'] }, thought('<b>'), thought('a'), thought('a'), { next: ['Q?', 3, ''] })
  expect([names(map), map.next]).toEqual([['a'], ['Q?']])
})
test('a map read from the disk is the map that was kept', () => {
  const map = read({ gist: 'G', title: 'T' }, thought('a'), thought('b', { in: 'open', k: 'problem' }), { a: 'a', b: 'b', how: 'why' }, { id: 's', in: 'sum', k: 'seen', h: 'End', say: '', of: ['a', 'b'] }, { next: ['Q?'] })
  expect(names(map)).toEqual(['a', 'b', 's'])
  expect(cleaned(JSON.parse(JSON.stringify(map)) as DayMap)).toEqual(map)
})
test('every kind of a thought has a word in both languages', () => {
  for (const lang of ['pl', 'en'] as const) {
    settings.set({ ...settings.get(), lang })
    const w = textsNow(DAYS) as unknown as Record<string, unknown>
    for (const p of PARTS) for (const k of p.kinds) expect([k, JSON.stringify(w).includes(`"${k}":`)]).toEqual([k, true])
  }
})

test('a file that somebody has broken by hand opens as an empty map', () => {
  const broken = { title: 5, thoughts: [null, { id: 'x', in: 'done', h: 'no source' }], links: 'no', next: null, at: 3, talks: {} } as unknown as DayMap
  expect(cleaned(broken)).toMatchObject({ title: '', thoughts: [], links: [], next: [], at: {}, talks: [] })
})
