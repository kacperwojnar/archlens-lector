import { frOf, type Part } from 'lector:fractal'
import { expect, test } from 'vitest'
import type { DeckNode } from '../cards/types'
import type { Grown } from '../map/thoughts'
import { breath, passing, roomOf, rowOf, SLIP, spotsOf, traveller, wordsAt, type Spot } from './flow'
import { folded, glides, sameBox } from './folding'
import { mover, squaresIn, steppingAt } from './golden'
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
test('what lies in each other never has the same picture', () => {
  const parts = ['cart', 'gateway', 'temple'].map((f, i) => ({ at: `${i + 1}`, h: `Zdanie ${i}`, n: `Część ${i}`, f }) as Part)
  const [, one, ...inside] = thingsOf(grown(node('a', { title: 'Bramka banku', world: world({ kick: 'Sklep prosi bramkę', frac: frOf({ rule: '', parts }) }) })))
  expect(inside.map((x) => x.f)).toEqual(['cart', 'gateway', 'temple'])
  expect(inside.map((x) => x.f)).not.toContain(one.f)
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

const SIZES = [[1384, 790], [390, 700], [820, 1000], [1900, 900]] as const
test('on the living spiral nothing lies on anything else, and all of it in sight', () => {
  for (const [w, h] of SIZES) {
    const room = roomOf(w, h), spots = [...spotsOf(things, '1', room)]
    expect(spots.map(([id]) => id).filter((x) => up(x) === '1')).toHaveLength(4)
    for (const [id, { x, y, r }] of spots) {
      expect(x - r > 0 && x + r < w && y + r < h, `${id} ${w}`).toBe(true)
      for (const [other, q] of spots) if (other !== id) expect(Math.hypot(x - q.x, y - q.y), `${id} ${other} ${w}`).toBeGreaterThan((r + q.r) * 0.98)
    }
  }
})
test('the picture of what is read lies on the rim, and not on the words or on the line above them', () => {
  for (const [w, h] of SIZES) {
    const { big, text, from, seat } = roomOf(w, h), right = big.x + text.w / 2, low = big.y + text.dy + text.h / 2, top = low - text.h
    expect(Math.hypot(seat.x - big.x, seat.y - big.y)).toBeCloseTo(big.r)
    const off = (l: number, t: number, r: number, b: number) => Math.hypot(Math.max(l - seat.x, 0, seat.x - r), Math.max(t - seat.y, 0, seat.y - b))
    expect(off(big.x - from.w / 2, from.y - 38, big.x + from.w / 2, from.y), `${w}`).toBeGreaterThan(seat.r)
    expect(off(big.x - text.w / 2, top, right, low), `${w}`).toBeGreaterThan(seat.r * 0.9)
    expect(from.y, `${w}`).toBeLessThanOrEqual(top)
  }
})
test('the slip that asks for more lies first, and the neighbours stay in sight beside it', () => {
  const room = roomOf(1384, 790), spots = spotsOf(things, '1.1', room, true)
  expect(at(rowOf(things, '1.1'))).toEqual(['1.2', '1.3', '1.4'])
  expect(spots.get(SLIP)!.u).toBeLessThan(spots.get('1.2')!.u)
})

/** Everything that can be seen on the way from one thing to another, a hundred pictures of it. */
function way(was: string, to: string, w = 1384, h = 790) {
  const room = roomOf(w, h), a = spotsOf(things, was, room), b = spotsOf(things, to, room), goes = traveller(a, b, was, to)
  const steps = Array.from({ length: 101 }, (_, i) => new Map([...new Set([...a.keys(), ...b.keys()])].flatMap((id) => { const s = passing(a.get(id), b.get(id), i / 100,
    id === goes); return s ? [[id, s] as const] : [] })))
  return { a, b, goes, steps }
}
const far = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.y - q.y)
test('from one thing to the next only the chosen one travels: on a short way, never fast, and all of it in sight', () => {
  for (const [w, h] of SIZES) for (const [was, to, who] of [['', '1', '1'], ['1', '1.2', '1.2'], ['1.2', '1', '1.2'], ['1', '1.4', '1.4'], ['1', '', '1']]) {
    const { a, b, goes, steps } = way(was, to, w, h), name = `${was} to ${to} at ${w}`, on = steps.map((x) => x.get(who)!)
    expect(goes, name).toBe(who)
    const direct = far(on[0], on[100]), walked = on.slice(1).reduce((sum, s, i) => sum + far(s, on[i]), 0)
    expect(far(on[0], a.get(who)!) + far(on[100], b.get(who)!), name).toBe(0)
    expect(walked, name).toBeLessThan(direct * 1.08)
    on.slice(1).forEach((s, i) => expect(far(s, on[i]), name).toBeLessThan((direct / 100) * 2.1))
    on.forEach((s) => expect(s.o > 0.99 && s.x > 0 && s.y > 0 && s.x < w && s.y < h, name).toBe(true))
    for (const step of steps) for (const [id, s] of step) if (id !== who) expect(Math.min(...[a.get(id), b.get(id)].map((x) => (x ? far(x, s) : Infinity))), `${name}: ${id}`).toBeLessThan(40)
  }
})
test('nobody travels when what was chosen was not in sight, and beside each other only the new one does', () => {
  expect(way('1.2', '').goes).toBe('')
  expect(way('1.1', '1.3').goes).toBe('1.3')
  expect(way('1', '1').goes).toBe('')
})
test('the old words have gone before the new ones come, and a line that belongs to both stays', () => {
  for (let t = 0; t <= 1; t += 0.01) {
    expect(Math.min(wordsAt(1, 0, t), wordsAt(0, 1, t))).toBe(0)
    expect(Math.max(wordsAt(1, 0, t), wordsAt(0, 1, t), wordsAt(0, 1, t, true)), `${t}`).toBeGreaterThan(0.5) // the disc is never empty
  }
  expect([wordsAt(1, 1, 0.4), wordsAt(1, 0, 1), wordsAt(0, 1, 1)]).toEqual([1, 0, 1])
})
test('the ribs only breathe when somebody goes on: a level would be more than a turn', () => {
  expect([breath('1', '1.2'), breath('1.2', '1'), breath('', '1')].every((x) => Math.abs(x) * 360 * 1.25 < 25)).toBe(true)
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
test('from one square to another only one moves, on a straight line, and none of them is ever tilted', () => {
  const it = squaresIn(1384, 790)
  for (const [from, to] of [[1, 2], [2, 1], [1, 5], [5, 0]]) {
    const all = Array.from({ length: 101 }, (_, k) => Array.from({ length: 9 }, (_, i) => steppingAt(it, i, from, to, k / 100))), one = mover(from, to)
    for (const step of all) for (const [i, s] of step.entries()) {
      if (!s) continue
      expect(((s.a * 2) / Math.PI) % 1, `${from} to ${to}`).toBeCloseTo(0)
      if (i !== one && s.o > 0) expect([all[0][i], all[100][i]].some((x) => x && x.x === s.x && x.y === s.y && x.z === s.z), `${from} to ${to}: ${i}`).toBe(true)
    }
    const way = all.map((step) => step[one]!), long = (p: typeof way[0], q: typeof way[0]) => Math.hypot(p.x - q.x, p.y - q.y)
    expect(way.slice(1).reduce((sum, s, k) => sum + long(s, way[k]), 0)).toBeCloseTo(long(way[0], way[100]))
  }
})
test('when a part unfolds only that part glides, and what lies around it', () => {
  const plan = (at: string) => folded(things, at, 1384, 790)
  const move = (was: string, at: string) => things.map((x) => x.at).filter((id) => glides(id, was, at, plan(was), plan(at)) && !sameBox(plan(was).get(id), plan(at).get(id)))
  expect(move('1', '1.2').filter((id) => id !== '1')).toEqual(['1.2'])
  expect(move('1.2', '1').filter((id) => id !== '1')).toEqual(['1.2'])
  expect(move('1.1', '1.3').filter((id) => id !== '1')).toEqual(['1.3'])
})
