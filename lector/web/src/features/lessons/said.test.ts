import { describe, expect, test } from 'vitest'
import type { Line, Slide } from '../../shared/lesson/types'
import { lineFor, lineOfMarked, pointedAt, rowsOf } from './said'

/* Whoever clicks something on a slide, or marks words there, is led to the sentence about it. A model leaves parts out, and still nothing may lead nowhere. */
const line = (t: string, e = '', p = 0, more: Partial<Line> = {}): Line => ({ t, s: 0, ...(e ? { e } : {}), ...(p ? { p } : {}), ...more })
const slide = (more: Partial<Slide>): Slide => ({ title: 'Droga zwrotu', points: [], svg: '', lines: [], code: '', code0: 0, file: '', ref: null, next: [], bet: null, betDone: 0, check: null, pre: '', srs: null, by: '',
  aha: false, extra: false, at: '', ...more })

describe('on a stage', () => {
  const s = slide({
    els: [{ id: 'head', tool: 'title' }, { id: 'way', tool: 'graph' }, { id: 'note', tool: 'callout' }, { id: 'sum', tool: 'points' }, { id: 'code', tool: 'code', code0: 40 }, { id: 'last', tool: 'text' }],
    lines: [line('Sklep prosi o zwrot.', 'way', 1), line('Bramka pilnuje numeru.', 'way', 2), line('Za pierwszym razem prośba idzie do banku.', 'way', 6), line('Bank dostaje jedną prośbę.', 'sum', 1),
      line('Cała metoda.', 'code', 0, { c: [40, 45] }), line('Najpierw sprawdzenie.', 'code', 0, { c: [41, 42] }), line('Potem zapis.', 'code', 0, { c: [44, 44] })],
  })
  test.each([
    ['a part that is spoken about', { el: 'way', part: 2, words: 'PaymentGateway' }, 1],
    ['one that is not, by its name in another case', { el: 'way', part: 3, words: 'Bank oddaje 250 zł' }, 2],
    ['one without any word in common: what came before it', { el: 'way', part: 4, words: 'done' }, 1],
    ['the element itself', { el: 'way' }, 0],
    ['the headline is the whole slide', { el: 'head', words: 'Droga zwrotu do banku' }, 0],
    ['words that were marked in the headline', { el: 'head', words: 'do banku', marked: true }, 2],
    ['an element that nobody speaks about, by its words', { el: 'note', words: 'numer jest pilnowany' }, 1],
    ['and without them: what stands before it', { el: 'last', words: '…' }, 4],
    ['a line of the code: the sentence with the fewest lines around it', { el: 'code', row: 3 }, 5],
    ['another one', { el: 'code', row: 5 }, 6],
    ['one between two of them', { el: 'code', row: 4 }, 4],
  ])('%s', (_, at, i) => { expect(lineFor(s, at)).toBe(i) })
  test('every place leads to a sentence that is there', () => {
    for (const el of [...s.els!.map((x) => x.id), 'gone', '']) for (const part of [0, 1, 9]) for (const row of [0, 1, 99]) for (const marked of [true, false]) {
      expect(s.lines[lineFor(s, { el, part, row, words: 'xyz', marked })]).toBeDefined()
    }
  })
})

test('on a slide of before: its bullets, its headline and its code', () => {
  const s = slide({ points: ['Sklep prosi', 'Bank płaci', 'Raz'], code: 'a\nb\nc\nd', lines: [{ t: 'Wstęp.', s: 0 }, { t: 'Sklep prosi.', s: 1 }, { t: 'Bank płaci.', s: 2, c: [2, 3] }] })
  expect([1, 2, 3].map((part) => lineFor(s, { part, words: s.points[part - 1] }))).toEqual([1, 2, 2])
  expect(lineFor(s, { words: s.title })).toBe(0)
  expect(lineFor(s, { row: 3 })).toBe(2)
})
test('the lines of the code are counted from where the piece begins', () => {
  expect(rowsOf(line('x', '', 0, { c: [41, 42] }), 40)).toEqual([2, 3])
  expect(rowsOf(line('x', '', 0, { c: [2, 3] }), 0)).toEqual([2, 3])
})
test('a place on the page', () => {
  const page = new DOMParser().parseFromString('<section><h1 id="st">A</h1><div id="crumbs">x</div><ul id="pts"><li>one</li><li>two <mark>b</mark></li></ul><div data-el="g"><div data-p="3"><b>Bank</b><small>oddaje 250 zł</small></div></div></section><p id="cap"><span>Raz. </span><span>Dwa. </span></p>', 'text/html')
  const at = (q: string) => page.querySelector(q)!, s = slide({ lines: [line('Raz.'), line('Dwa.')] })
  expect(pointedAt(at('#pts mark'))).toMatchObject({ part: 2, words: 'two  b' })
  expect(pointedAt(at('[data-p]'))).toMatchObject({ el: 'g', part: 3, words: 'Bank oddaje 250 zł' })
  expect(pointedAt(at('#st'))).toMatchObject({ part: 0, row: 0 })
  expect(pointedAt(at('#crumbs'))).toBeNull()
  expect(lineOfMarked(s, at('#cap span:last-child'), 'Dwa')).toBe(1)
})
