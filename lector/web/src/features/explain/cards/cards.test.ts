import { expect, test } from 'vitest'
import type { Session } from '../know'
import type { TreeDoc } from '../tree'
import { blockOf } from './blocks'
import { objectsIn } from './lines'
import { cardsOf, isDeck, nodeOf } from './nodes'
import type { DeckNode, Want } from './types'
import { grown, takeCards, type Writing } from './write'

test('a line with a slip costs neither itself nor the next one', () => {
  const s = '{"a":1}\n{"b":{"x":2}\n{"c":3},\n{"d":{"e":4}}\n{"half":'
  expect(objectsIn(s, 0).out).toEqual([{ a: 1 }, { b: { x: 2 } }, { c: 3 }, { d: { e: 4 } }])
  expect(s.slice(objectsIn(s, 0).end).trim()).toBe('{"half":')
})

const node = (): DeckNode => ({ id: 'w1', parent: 'r', title: 'Pytanie', kind: 'question', label: 'Pytanie', frag: '', turn: '', at: 1, size: 0, world: null })
const LINES = [
  { kick: 'Bramka pamięta numer.', for: { who: 'mid', field: 'Płatności', t: 'Dla kogoś z zespołu' } },
  { title: 'Zwrot', gist: 'Numer trafia do zbioru.', came: [{ k: 'you', t: 'Zdecyduj, gdzie go trzymać.' }], words: [], offer: [] },
  { a: 'core', h: 'Bramka pyta siebie', say: 'Najpierw sprawdza. Potem wysyła.' },
  { a: 'numbers', h: 'Ile kosztuje powtórka', say: 'Dwa razy tyle.', block: 'bars', items: [{ l: 'bez', v: 500 }, { l: 'z', v: 250 }] },
  { card: 1, level: 'easy', h: 'Prościej', say: 'Kasa pamięta paragon.' },
  { rule: 'Zapisz, zanim wyślesz.', next: ['A po restarcie?'] },
].map((x) => JSON.stringify(x)).join('\n') + '\n'

test('cards are there while they are written, and in the end they are the same however they came', () => {
  const make = (size: number) => {
    const n = node(), o: Want = { q: 'Pytanie', lean: '', depth: '' as never }, w: Writing = { n, o, early: {}, seen: 0, source: '', heard: () => {} }
    for (let i = size; i < LINES.length + size; i += size) takeCards(w, LINES.slice(0, i))
    grown(w)
    return n
  }
  const whole = make(1e6), slow = make(7)
  if (!isDeck(whole) || !isDeck(slow)) throw new Error('no cards')
  const plain = (n: DeckNode) => cardsOf(n).cards.map((c) => ({ ...c, id: '', grows: undefined }))
  expect(plain(slow)).toEqual(plain(whole))
  expect(cardsOf(slow).cards.map((c) => Object.keys(c.lv))).toEqual([['mid', 'easy'], ['mid']])
  expect(cardsOf(slow)).toMatchObject({ rule: 'Zapisz, zanim wyślesz.', who: 'mid', field: 'płatności' })
  expect(slow.world).toMatchObject({ todo: 'Zdecyduj, gdzie go trzymać', next: ['A po restarcie?'] })
})

test('a form that cannot be drawn honestly is no form', () => {
  expect(blockOf({ block: 'bars', items: [{ l: 'jedno', v: 1 }] })).toBeNull()
  expect(blockOf({ block: 'map', parts: [{ n: 'A' }, { n: 'B' }], links: [{ from: 'A', to: 'C' }] })).toBeNull()
  expect(blockOf({ block: 'constructor' })).toBeNull()
  expect(blockOf({ block: 'live', v: { pipe: { stages: ['a', 'b'] } } })).toMatchObject({ block: 'live', v: { pipe: { stages: ['a', 'b'] } } })
})

test('an older explanation, one run on a stage, opens as a card', () => {
  const stage = {
    parts: [{ id: 'a', n: 'sklep', is: 'prosi', f: 'shop', at: [0, 0] }, { id: 'b', n: 'bank', is: 'oddaje', f: 'coins', at: [2, 0] }], cases: [{ id: 'x', l: 'bez klucza', end: 'dwa zwroty', ok: false }],
    steps: [{ title: 'Sklep prosi', lines: [{ t: 'Raz.' }], in: ['x'], do: [{ go: ['a', 'b'], t: 'zwrot' }] }],
  }
  const doc = { id: 't', topic: 'T', rootId: 'r', nodes: { r: { id: 'r' }, w1: { ...node(), world: { gist: 'Zwrot.', stage } } } } as unknown as TreeDoc
  const s = { key: 'k', chat: { source: 'claude', id: '1' }, turns: [], tree: { doc, places: [], gone: new Set(), waits: [], queued: false } } as Session, n = nodeOf(s, 'w1')!
  expect(cardsOf(n).cards).toHaveLength(1)
  expect(cardsOf(n).cards[0].lv.mid).toMatchObject({ h: 'Bez klucza', b: { block: 'run' } })
})

test('an explanation from before the cards opens as cards, and what nobody can draw keeps its words', () => {
  const blocks = [{ block: 'text', h: 'Po co to', t: 'Regułę zmieniasz raz.' }, { block: 'steps', h: 'Jak', items: [{ t: 'Zapisz.', code: '', ok: '' }] }, { block: 'wymyślony' }]
  const stage = {
    blocks, parts: [{ id: 'a', n: 'sklep', is: 'prosi', f: 'stall', at: [0, 0] }, { id: 'b', n: 'bank', is: 'oddaje', f: 'bank', at: [1, 0] }], cases: [{ id: 'x', l: 'dziś', end: 'raz', ok: true }],
    steps: [{ title: 'Sklep prosi', lines: [{ t: 'Bank oddaje.', s: 0 }], do: [{ go: ['a', 'b'], t: 'zwrot' }], in: ['x'] }],
  }
  const doc = { id: 't', topic: 'T', rootId: 'r', nodes: { r: { id: 'r' }, w1: { ...node(), world: { gist: 'Zwrot.', stage } } } } as unknown as TreeDoc
  const s = { key: 'k', chat: { source: 'claude', id: '1' }, turns: [], tree: { doc, places: [], gone: new Set(), waits: [], queued: false } } as Session, { cards } = cardsOf(nodeOf(s, 'w1')!)
  expect(cards.map((c) => [c.a, c.lv.mid!.b?.block ?? null])).toEqual([['core', null], ['do', 'steps'], ['how', 'run']])
  expect([cards[0].lv.mid!.h, cards[0].lv.mid!.say, cards[1].lv.mid!.h]).toEqual(['Po co to', 'Regułę zmieniasz raz.', 'Jak'])
})
