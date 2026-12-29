import { afterEach, expect, test } from 'vitest'
import { Deck } from 'lector:engine'
import { settings } from '../../../shared/settings/settings'
import type { Block, DeckNode, Want } from '../cards/types'
import { cardsOf } from '../cards/nodes'
import { grown, takeCards, type Writing } from '../cards/write'
import { cardsFor } from '../ever'
import { acts, pictures, pieces, shapeOf, walked } from './shape'

const step = (h: string, lines: number[] | null, more: object = {}) => ({ h, say: `${h}.`, ...(lines ? { lines } : {}), ...more })
const code = (n: number) => ({ lang: 'C#', at: 'a.cs', text: Array.from({ length: n }, (_, i) => `var x${i} = ${i};`).join('\n') })
const made = (b: object) => walked(Deck.form({ block: 'walk', ...b }) as Block)
const cells = { id: 'c', k: 'cells', n: 'sto pozycji', cells: 100, cols: 20, at: [0, 0] }
const box = (id: string, x: number) => ({ id, k: 'box', n: id, at: [x, 0] })

afterEach(() => settings.set((x) => ({ ...x, cards: false, long: 'page' })))

test('how a part is laid out follows from what it holds', () => {
  expect(shapeOf(made({ code: code(4), steps: [step('raz', [1, 2])] }))).toBe('code')
  expect(shapeOf(made({ scene: { items: [cells] }, steps: [step('raz', null, { show: ['c'] })] }))).toBe('states')
  const joined = { items: [box('a', 0), box('b', 1)], links: [{ id: 'l', from: 'a', to: 'b', t: 'pyta' }] }
  expect(shapeOf(made({ scene: joined, steps: [step('raz', null, { show: ['a', 'b', 'l'] })] }))).toBe('scene')
  expect(shapeOf(made({ code: code(4), scene: joined, steps: [step('raz', [1, 2], { show: ['a', 'b', 'l'] })] }))).toBe('code')
})

test('the code is cut where the next words begin, and no line is lost or shown twice', () => {
  const b = made({ code: code(9), steps: [step('raz', [2, 3]), step('dwa', [5, 5]), step('trzy', [5, 6]), step('cztery', [8, 9])] }), got = pieces(b)
  expect(got).toEqual([{ steps: [0], from: 1, to: 4 }, { steps: [1, 2], from: 5, to: 7 }, { steps: [3], from: 8, to: 9 }])
  /* who goes through the code in another order than it stands there gets the lines of each step */
  expect(pieces(made({ code: code(9), steps: [step('raz', [7, 8]), step('dwa', [1, 2])] }))).toEqual([{ steps: [0], from: 7, to: 8 }, { steps: [1], from: 1, to: 2 }])
})

test('steps that change nothing on the picture share one', () => {
  const b = made({ scene: { items: [cells] }, steps: [step('raz', null, { show: ['c'], set: { c: { on: ['49'] } } }), step('dwa', null), step('trzy', null, { set: { c: { on: ['74'], off: ['0-49'] } } })] })
  expect(pictures(b)).toEqual([{ from: 0, to: 1 }, { from: 2, to: 2 }])
})

test('a drawing that takes something away is drawn once for before and once for after', () => {
  const items = [box('a', 0), box('b', 1), box('c', 2)], links = [{ id: 'l', from: 'a', to: 'b' }]
  const b = made({ scene: { items, links }, steps: [step('raz', null, { show: ['a'] }), step('dwa', null, { show: ['b', 'l'] }), step('trzy', null, { show: ['c'], hide: ['a', 'l'] })] })
  expect(acts(b)).toEqual([{ from: 0, to: 1 }, { from: 2, to: 2 }])
  expect(acts(made({ scene: { items, links }, steps: [step('raz', null, { show: ['a', 'b', 'c'] }), step('dwa', null)] }))).toEqual([{ from: 0, to: 1 }])
})

test('the picture of the whole answer comes before the parts, and what closes it at the end', () => {
  const n = { id: 'w1', parent: 'r', title: 'T', kind: 'question', label: 'T', frag: '', turn: '', at: 1, size: 0, world: null } as unknown as DeckNode
  const text = [
    { title: 'Tytuł', kick: 'Kasa tylko pyta.', gist: 'Rabat jest osobną klasą.' }, { key: { block: 'source', at: 'a.cs', text: 'kasa.Policz(200);', marks: [{ q: 'Policz', t: 'pyta' }] } },
    { a: 'how', h: 'Tak to idzie', say: 'Najpierw pyta. Potem liczy.' }, { rule: 'Oddziel to, co się zmienia.', words: [{ w: 'kasa', is: 'ten, kto pyta' }], next: ['A dalej?'] },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n'
  const w: Writing = { n, o: { q: 'T', lean: '', depth: '' as never, page: true } as Want, early: {}, seen: 0, source: '', heard: () => {} }
  takeCards(w, text.slice(0, text.indexOf('{"a"')))
  expect(cardsOf(n).key).toMatchObject({ block: 'source', at: 'a.cs' }) // it is there before the first part is written
  takeCards(w, text)
  grown(w)
  expect(cardsOf(n).cards).toHaveLength(1)
  expect(cardsOf(n)).toMatchObject({ rule: 'Oddziel to, co się zmienia.', words: [{ w: 'kasa' }] })
  expect(n.world).toMatchObject({ kick: 'Kasa tylko pyta.', next: ['A dalej?'] })
})

test('a big question gets one page, and a lesson only who asks for it or has chosen it', () => {
  const lean = (q: string) => cardsFor(q, { want: '' }).lean
  expect(['Wytłumacz dokładnie wzorzec Strategia', 'Jak działa indeks w bazie?'].map(lean)).toEqual(['', ''])
  expect(['Naucz mnie SQL', 'Kolejki od podstaw', 'Teach me regular expressions'].map(lean)).toEqual(['learn', 'learn', 'learn'])
  settings.set((x) => ({ ...x, long: 'lesson' }))
  expect(lean('Jak działa indeks w bazie?')).toBe('learn')
  settings.set((x) => ({ ...x, cards: true, long: 'page' }))
  expect(lean('Jak działa indeks w bazie?')).toBe('learn') // cards go on as before
})
