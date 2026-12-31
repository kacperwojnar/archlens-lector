import { frOf, type Part } from 'lector:fractal'
import { expect, test } from 'vitest'
import { between, colourAt, layout, LEVEL, middle, NUDGE, placeIn, ribs, SMALLER, wayTo } from './shell'

const { parts } = frOf({ parts: ['1', '2', '3', '2.1', '2.2', '2.2.1', '2.2.2'].map((at) => ({ at, h: `Zdanie ${at}` }) as Part) })
const near = (span: readonly [number, number] | undefined, a: number, b: number) => { expect(span![0]).toBeCloseTo(a); expect(span![1]).toBeCloseTo(b) }

test('the parts share the stretch of the thing they make, and those inside lie one level further in', () => {
  const all = layout(parts, '')
  near(all.get('1'), 0, 1 / 3)
  near(all.get('3'), 2 / 3, 1)
  near(all.get('2.1'), 1 + 1 / 3, 1.5)
  near(all.get(''), -1, 0)
})
test('whoever goes into a part finds it as large as the whole was, and the whole outside', () => {
  const all = layout(parts, '2')
  near(all.get('2.1'), 0, 0.5)
  near(all.get('2.2.2'), 1.75, 2)
  near(all.get('2'), -1, 0)
  expect(all.get('1')![1] - all.get('1')![0]).toBe(0)
  expect([wayTo(parts, '', '2'), wayTo(parts, '2', ''), wayTo(parts, '1', '3'), wayTo(parts, '2', '2')]).toEqual([1, -1, 1, 0])
})
test('it begins at one picture and ends at the other, also when a part has only just been written', () => {
  const from = layout(parts.filter((x) => x.at.length < 5), ''), to = layout(parts, '2')
  for (const [at, x] of from) near(between(from, to, 1, 0).spans.get(at), ...x)
  for (const [at, x] of to) near(between(from, to, 1, 1).spans.get(at), ...x)
  expect([0, 0.4, 1].map((t) => between(from, to, 1, t).much)).toEqual([1, 0, 1])
})
test('on the way nothing turns further than a little, and one picture has gone before the other comes', () => {
  const from = layout(parts, ''), to = layout(parts, '2'), HALF_A_QUARTER = 1 / 8
  for (const turn of [1, -1]) for (let t = 0; t <= 1; t += 0.02) {
    const { spans, much } = between(from, to, turn, t), one = t < 0.4 ? from : to
    for (const [at, [a, b]] of spans) {
      expect(Math.abs(a - one.get(at)![0]) * LEVEL).toBeLessThan(HALF_A_QUARTER) // in turns
      expect(b - a).toBeCloseTo(one.get(at)![1] - one.get(at)![0])
    }
    if (Math.abs(t - 0.4) < 0.03) expect(much).toBeLessThan(0.1)
  }
})
test('one level further in all is the same and smaller, so after a full turn the ribs stand where they stood', () => {
  const p = placeIn(500, 560), colours = { inks: ['#d98a62', '#34aa45', '#d9b32f'], many: 3, own: '' }
  expect(middle(p, 0, 1 / 3).r / middle(p, 1, 4 / 3).r).toBeCloseTo(SMALLER, 1)
  const at = (t: number, turn: number) => ribs(p, 375, colours, colours, turn, t, 96).map((r) => r.d)
  expect(at(1, 1)).toEqual(at(0, 1))
  expect(at(1, -1)).toEqual(at(0, 1))
  expect(at(1, NUDGE)).toEqual(at(0, NUDGE)) // and after a small one too
  expect(at(0.5, 1).join('')).not.toMatch(/NaN|Infinity/)
})
test('each part has its own colour in its middle', () => {
  const colours = { inks: ['#d98a62', '#34aa45'], many: 2, own: '#5b8fd6' }
  expect([0.25, 0.75, 1.25, -0.4].map((x) => colourAt(colours, x))).toEqual(['#d98a62', '#34aa45', '#d98a62', '#5b8fd6'])
})
