import { frOf, type Part } from 'lector:fractal'
import { expect, test } from 'vitest'
import type { DeckNode } from '../cards/types'
import type { Grown } from '../map/thoughts'
import { along, between, roomOf, rowOf, SLIP, spotsOf, xyOf } from './flow'
import { folded } from './folding'
import { squaresIn } from './golden'
import { depth, isIn, keyOf, kidsOf, thingsOf, up, type Thing } from './things'
import { flight, planeOf, restAt, slotsOf } from './zooming'

const frac = frOf({ rule: 'Najpierw pytanie', parts: ['1', '2', '3', '2.1', '2.2', '2.2.1'].map((at) => ({ at, h: `Zdanie ${at}`, n: `Część ${at}` }) as Part) })
const node = (id: string, more: Partial<DeckNode>): DeckNode => ({ id, title: id, parent: 'root', at: 0, slides: [], world: null, ...more }) as unknown as DeckNode
const world = (more: object) => ({ kick: 'Całość w jednym zdaniu', title: 'Zwrot', gist: '', todo: '', links: [], next: [], ...more }) as unknown as DeckNode['world']
const grown = (...nodes: DeckNode[]): Grown => ({ topic: 'Dlaczego zwrot idzie dwa razy?', goal: 'Zwrot ma iść raz', rootId: 'root', nodes: [node('root', { parent: null }), ...nodes], places: [], making: new Set(), here: '' })
const told = node('a', { world: world({ frac }), at: 1 })
const things = thingsOf(grown(told, node('b', { world: world({ frac: { rule: '', parts: [] } }), parent: 'a', at: 2 })))
const at = (all: Thing[]) => all.map((x) => x.at)

test('the conversation holds its explanations, and a question lies in what it was asked about', () => {
  expect(at(things)).toEqual(['', '1', '1.1', '1.2', '1.2.1', '1.2.2', '1.2.2.1', '1.3', '1.4'])
  expect(things[0].h).toBe('Zwrot ma iść raz')
  expect(things.map(keyOf)).toEqual(['root|', 'a|', 'a|1', 'a|2', 'a|2.1', 'a|2.2', 'a|2.2.1', 'a|3', 'b|'])
  expect(at(kidsOf(things, '1.2'))).toEqual(['1.2.1', '1.2.2'])
  expect([up('1.2'), up('1'), depth(''), depth('1.2.2')]).toEqual(['1', '', 0, 3])
  expect([isIn('1.2', '1'), isIn('1.2', ''), isIn('1', '1.2'), isIn('1.20', '1.2')]).toEqual([true, true, false, false])
})
test('a typed topic has no conversation around it', () => {
  const alone = thingsOf(grown(told), undefined, true)
  expect(alone[0]).toMatchObject({ at: '', node: 'a', h: 'Całość w jednym zdaniu' })
  expect(at(alone)).toEqual(['', '1', '2', '2.1', '2.2', '2.2.1', '3'])
})
test('more than eight beside each other are put together first, evenly, and nothing is lost', () => {
  const many = thingsOf(grown(...Array.from({ length: 20 }, (_, i) => node(`n${i}`, { world: world({ frac: { rule: '', parts: [] } }), at: i }))))
  expect(kidsOf(many, '').map((x) => kidsOf(many, x.at).length)).toEqual([7, 6, 7])
  expect(many.filter((x) => x.kind === 'told')).toHaveLength(20)
  expect(new Set(many.map(keyOf)).size).toBe(many.length)
})

test('on the living spiral nothing lies on anything else, and all of it in sight', () => {
  for (const [w, h] of [[1384, 790], [390, 700], [820, 1000], [1900, 900]] as const) {
    const room = roomOf(w, h), spots = [...spotsOf(things, '1', room)].map(([id, s]) => ({ id, at: xyOf(room.shell, s) }))
    expect(spots.map((x) => x.id).filter((x) => up(x) === '1')).toHaveLength(4)
    for (const { id, at: [x, y, r] } of spots) {
      if (id === '1') continue
      expect(x - r > 0 && x + r < w && y + r < h, `${id} ${w}`).toBe(true)
      for (const { id: other, at: [a, b, q] } of spots) if (other !== id && other !== '1') expect(Math.hypot(x - a, y - b), `${id} ${other} ${w}`).toBeGreaterThan((r + q) * 0.98)
    }
  }
})
test('the slip that asks for more lies first, and the neighbours stay in sight beside it', () => {
  const room = roomOf(1384, 790), spots = spotsOf(things, '1.1', room, true)
  expect(at(rowOf(things, '1.1'))).toEqual(['1.2', '1.3', '1.4'])
  expect(along(spots.get(SLIP)!)).toBeLessThan(along(spots.get('1.2')!))
})
test('half way between two places is a place on the spiral, not on the straight line', () => {
  const a = { a: 0, l: Math.log(100), r: 0, o: 1 }, b = { a: 0.5, l: Math.log(400), r: 2, o: 0 }
  const [x, y] = xyOf({ cx: 0, cy: 0, r: 1 }, between(a, b, 0.5))
  expect(x).toBeCloseTo(0)
  expect(y).toBeCloseTo(200)
})

test('a page lies whole inside the one it belongs to, and beside its words', () => {
  for (const [w, h] of [[1384, 790], [390, 700]] as const) {
    const plane = planeOf(things, w, h)
    for (const x of things.slice(1)) {
      const p = plane.pages.get(x.at)!, q = plane.pages.get(up(x.at))!
      expect(p.x >= q.x && p.y >= q.y && p.x + p.a * plane.pw <= q.x + q.a * plane.pw && p.y + p.a * plane.ph <= q.y + q.a * plane.ph, x.at).toBe(true)
    }
    for (let many = 1; many <= 8; many++) {
      const { at: slots, text, size } = slotsOf(many, plane.narrow)
      for (const [l, t] of slots) {
        expect(l >= text[0] + text[2] || t >= text[1] + text[3], `${many}`).toBe(true)
        expect(l >= 0 && t >= 0 && l + size <= 1 && t + size <= 1, `${many}`).toBe(true)
        for (const [a, b] of slots) if (a !== l || b !== t) expect(Math.max(Math.abs(a - l), Math.abs(b - t)), `${many}`).toBeGreaterThan(size)
      }
      expect(size * plane.pw, `${many}`).toBeGreaterThan(plane.narrow ? 70 : 240) // a name can be read in it
    }
  }
})
test('the way from one page to another begins and ends where it should', () => {
  const plane = planeOf(things, 1384, 790), a = restAt(plane, '1.1'), b = restAt(plane, '1.3'), way = flight(a, b)
  for (const [t, x] of [[0, a], [1, b]] as const) { expect(way.at(t).x).toBeCloseTo(x.x, 3); expect(way.at(t).y).toBeCloseTo(x.y, 3); expect(way.at(t).w).toBeCloseTo(x.w, 3) }
  expect(way.at(0.5).w).toBeGreaterThan(Math.max(a.w, b.w)) // it goes out first, so one sees where one is
})
test('the first square of the golden spiral and the second one fill the screen together', () => {
  const { side, first, pole } = squaresIn(1384, 790)
  expect(first[0] - side / 2).toBeGreaterThan(0)
  expect(pole[0]).toBeGreaterThan(first[0] + side / 2)
})
test('what unfolds keeps its place: the open one gets the most room, and nothing leaves the one around it', () => {
  for (const [w, h] of [[1384, 790], [390, 700]] as const) {
    const all = folded(things, '1.2', w, h), open = all.get('1.2')!
    expect(open.as).toBe('main')
    for (const x of ['1.1', '1.3', '1.4']) expect(all.get(x)!.w * all.get(x)!.h).toBeLessThan((open.w * open.h) / 2)
    for (const x of things.slice(1)) {
      const p = all.get(x.at)!, q = all.get(up(x.at))!
      expect(p.l >= q.l && p.t >= q.t && p.l + p.w <= q.l + q.w + 0.01 && p.t + p.h <= q.t + q.h + 0.01, x.at).toBe(true)
    }
  }
})
