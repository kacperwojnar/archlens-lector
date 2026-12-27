import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from 'vitest'
import { settings } from '../../shared/settings/settings'
import { lineOf, withoutSecrets } from '../../shared/words'
import { notesOf } from './notes'
import { dayPrompt } from './prompt'
import { cleaned, emptyMap, withLines } from './read'
import type { DayMap, Material } from './types'

/* While both pages are here, they must ask a model the same thing and read the same map out of the same answer: a map made on
   one is opened on the other. This test goes away together with lector/day/day.js. */
interface Old {
  dyPrompt(m: unknown): string
  dyLine(map: DayMap, x: unknown, refs: unknown): void
  dyClean(m: unknown): DayMap
  dyNotes(m: DayMap): string
}
function oldPage(lang: 'pl' | 'en'): Old {
  const code = readFileSync(resolve(import.meta.dirname, '../../../../day/day.js'), 'utf8'), cfg = { lang }
  const clock = (iso: string) => (Date.parse(iso) ? new Date(iso).toLocaleTimeString(lang === 'pl' ? 'pl-PL' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : '')
  const make = new Function('cfg', 'langName', 'tkSafe', 'tkClock', 'on', `const tt=(k,...a)=>{const v=DYWORDS[cfg.lang][k];return typeof v==='function'?v(...a):v};
    ${code}; dy.on=on; return {dyPrompt,dyLine,dyClean,dyNotes}`)
  return make(cfg, (l: string) => (l === 'en' ? 'English' : 'Polish'), withoutSecrets, clock, DAY) as Old
}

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

test.each(['pl', 'en'] as const)('both pages make the same of a day (%s)', (lang) => {
  settings.set({ ...settings.get(), lang })
  const old = oldPage(lang), day = { text: '[1.1] PERSON: password=hunter2hunter2', refs } as unknown as Material
  expect(dayPrompt(day, lang)).toBe(old.dyPrompt(day))

  const theirs = emptyMap({ at, talks })
  for (const line of ANSWER.split('\n')) old.dyLine(theirs, lineOf(line), refs)
  const ours = withLines(emptyMap({ at, talks }), ANSWER.split('\n'), refs)
  expect(ours).toEqual(theirs)
  expect(ours.thoughts.map((t) => t.id)).toEqual(['a1', 'a2', 'a5', 'c1'])
  expect(ours.links).toHaveLength(1)

  const kept = JSON.parse(JSON.stringify({ ...ours, v: 1, day: DAY, usage: { inputTokens: 1, outputTokens: 2, cost: 0 }, later: 'kept' })) as DayMap
  expect(cleaned(kept)).toEqual(old.dyClean(kept))
  expect(notesOf(ours, DAY)).toBe(old.dyNotes(ours))
})

test('a file that somebody has broken by hand opens as an empty map', () => {
  const broken = { title: 5, thoughts: [null, { id: 'x', in: 'done', h: 'no source' }], links: 'no', next: null, at: 3, talks: {} } as unknown as DayMap
  expect(cleaned(broken)).toMatchObject({ title: '', thoughts: [], links: [], next: [], at: {}, talks: [] })
})
