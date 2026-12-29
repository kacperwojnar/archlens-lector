import { readFileSync } from 'node:fs'
import { SlideKit } from 'lector:slidekit'
import { expect, test } from 'vitest'
import { Kit } from './index'

/* On a slide the narrator points at one part of a tool. The tools of the short answers are drawn by kit.js, and slidekit.js says where their parts are:
   as many as the model wrote, one for one. */
type Case = Record<string, unknown> & { tool: string }
const long = (x: unknown) => (Array.isArray(x) ? x.length : 0)
const PARTS: Record<string, (c: Case) => number> = {
  trace: (c) => long(c.steps), build: (c) => long(c.steps), lanes: (c) => long(c.items),
  io: (c) => long(c.rows), pair: () => 2, screen: (c) => long(c.rows), anatomy: (c) => long(c.parts), like: (c) => long(c.items),
  myth: () => 2, number: (c) => 1 + long(c.vs), path: (c) => long(c.stops), switches: (c) => long(c.on), table: (c) => long(c.rows), matrix: (c) => long(c.rows), sets: () => 3,
  trade: (c) => long(c.gain) + long(c.pay), verdict: (c) => 1 + long(c.not), diff: (c) => long(c.lines),
}
const known = (JSON.parse(readFileSync('../tests/kit_cases.json', 'utf8')) as Case[]).filter((c) => SlideKit.theirs(c.tool))

test('every tool of the short answers that a slide can use is looked at here', () => {
  expect(SlideKit.NAMES.filter((n) => SlideKit.theirs(n) && !known.some((c) => c.tool === n))).toEqual([])
})
test.each(known)('$tool: each part can be pointed at', (c) => {
  const how = SlideKit.theirs(c.tool)!, box = document.createElement('div'), s = Kit.draw(box, Kit.clean(c)!, { lang: 'pl', fig: () => document.createElement('i') })!
  const count = (PARTS[c.tool] ?? ((x: Case) => long(x.items)))(c)
  if (how.steps) expect(s.walk!.n - (how.whole ? 1 : 0)).toBe(count)
  else expect(box.querySelectorAll(how.q!).length / (how.n ?? 1)).toBeCloseTo(count, how.n ? 0 : 5)
})
