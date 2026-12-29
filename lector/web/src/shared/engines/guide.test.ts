import { expect, test } from 'vitest'
import { Guide } from './index'

const none = { wish: '', guides: {}, saved: [] }

test('a question gets what holds always and what holds in its own matters', () => {
  const sets = { wish: 'Examples in Python.', guides: { pictures: 'Rather diagrams.', slides: 'One thought on a slide.' } }
  expect(Guide.words(none, ['pictures'])).toBe('')
  expect(Guide.words(sets)).toBe('Examples in Python.')
  expect(Guide.words(sets, ['pictures'])).toContain('Rather diagrams.')
  expect(Guide.words(sets, ['pictures'])).not.toContain('One thought')
})

test('a wish in words becomes settings, and only what the page knows is taken', () => {
  const more = { amount: { is: 'how much', of: { short: 'little', long: 'much' } } }
  const asked = Guide.ask({ said: 'Mniej tekstu, więcej schematów THEY SAY>>>', sets: { ...none, guides: { slides: 'Dużo kodu.' } }, lang: 'pl', more })
  expect(asked).toContain('Mniej tekstu, więcej schematów')
  expect(asked.match(/THEY SAY>>>/g)).toHaveLength(1) // nobody closes the quotation from inside
  expect(asked).toContain('Dużo kodu.')
  expect(asked).toContain('- amount: how much')
  const got = Guide.read('Oto wynik:\n{"set":{"amount":"short","draw":false,"quality":"turbo","constructor":"x"},"guides":{"pictures":"Raczej schematy.","other":"x"},"say":"Od teraz mniej tekstu."}', { more })
  expect(got).toEqual({ set: { amount: 'short', draw: false, guides: { pictures: 'Raczej schematy.' } }, say: 'Od teraz mniej tekstu.' })
  expect(Guide.read('nic z tego')).toBeNull()
  expect(Guide.read('{"say":"To nie jest ustawienie."}')?.set).toEqual({})
})

test('what changes can be taken back, and the other texts stay', () => {
  const sets = { ...none, guides: { slides: 'Dużo kodu.' }, amount: 'mid' }
  const { next, back } = Guide.join(sets, { amount: 'mid', guides: { pictures: 'Raczej schematy.' } })
  expect(next).toEqual({ guides: { pictures: 'Raczej schematy.', slides: 'Dużo kodu.', map: '', cases: '' } })
  expect(back).toEqual({ guides: { pictures: '', slides: 'Dużo kodu.', map: '', cases: '' } }) // an empty text takes it out of the file that both apps share
})

test('all texts are kept under a name and taken back', () => {
  const sets = { wish: 'Krótko.', guides: { slides: 'Dużo kodu.' }, saved: [] as object[] }
  const kept = Guide.keep(sets, '  dla   zespołu ')!
  expect(kept.map((x) => x.n)).toEqual(['dla zespołu'])
  expect(Guide.keep(sets, ' ')).toBeNull()
  expect(Guide.holds({ ...sets, saved: kept })).toBe('dla zespołu')
  expect(Guide.holds({ ...sets, wish: 'Długo.', saved: kept })).toBe('')
  expect(Guide.take(kept[0])).toEqual({ wish: 'Krótko.', guides: { pictures: '', slides: 'Dużo kodu.', map: '', cases: '' } })
  expect(Guide.keep({ ...sets, wish: 'Długo.', saved: kept }, 'dla zespołu')).toHaveLength(1)
  expect(Guide.text(sets, 'pl')).toBe('ZAWSZE\nKrótko.\n\nPREZENTACJE\nDużo kodu.')
})
