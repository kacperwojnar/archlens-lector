import { expect, test } from 'vitest'
import { itemsOf, picked, type Item, type Wanted } from './items'
import type { Row } from './rows'

const NAMES = { pasted: 'Wklejone', none: 'Bez projektu', lessons: 'Lekcje', untitled: 'Bez nazwy' }
const row = (x: Partial<Row>): Row => ({ id: 'a', topic: 'Skąd drugi zwrot', at: '2026-01-02T10:00:00Z', rootId: 'r', shape: [], dues: [], ...x }) as unknown as Row
const ROWS = [
  row({ chat: { source: 'claude', id: '1', title: 'Skąd drugi zwrot', project: 'sklep' } as never, shape: [
    ['r', null, 'Skąd drugi zwrot', 'show', 'back', 10, 1], ['n1', 'r', 'Numer zamówienia', 'shot', '', 30, 1], ['n2', 'r', 'Tylko pytanie', 'show', '', 40, 0]] as never }),
  row({ id: 'b', topic: 'Kolejki', at: '2026-01-05T10:00:00Z', shape: [] }),
]
const FOLDERS = [{ id: 'f1', name: 'sklep' }] as never
const items = () => itemsOf(ROWS, FOLDERS, NAMES)
const want = (x: Partial<Wanted>): string[] => picked(items(), { only: 'all', from: '', words: [], order: { by: 'title', down: false }, ...x }, (k) => k).map((i: Item) => i.title)

test('everything that can be opened is one line, and what was never written is none', () => {
  expect(items().map((x) => [x.title, x.kind, x.about])).toEqual([
    ['Skąd drugi zwrot', 'told', ''], ['Numer zamówienia', 'short', 'Skąd drugi zwrot'], ['Kolejki', 'lesson', ''], ['sklep', 'folder', '']])
  expect(items()[1]).toMatchObject({ node: 'n1', from: 'sklep', at: 30 })
})

test('it is found by its kind, by its mark and by any words of it or its topic, whatever their accents', () => {
  expect(want({ only: 'short' })).toEqual(['Numer zamówienia'])
  expect(want({ only: 'back' })).toEqual(['Skąd drugi zwrot'])
  expect(want({ only: 'map' })).toEqual(['sklep']) // a folder is a map too
  expect(want({ words: ['skad'] })).toEqual(['Numer zamówienia', 'Skąd drugi zwrot'])
  expect(want({ from: 'sklep', only: 'told' })).toEqual(['Skąd drugi zwrot'])
})

test('it stands in the order that was asked for', () => {
  expect(want({})).toEqual(['Kolejki', 'Numer zamówienia', 'Skąd drugi zwrot', 'sklep'].sort((a, b) => a.localeCompare(b)))
  expect(want({ order: { by: 'at', down: true } })[0]).toBe('Kolejki')
  expect(want({ order: { by: 'at', down: false } })[0]).toBe('sklep')
})
