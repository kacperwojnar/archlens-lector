import { expect, test } from 'vitest'
import { COMMON } from './texts/common'
import { plural } from './texts'
import { lineOf, nearDay, withoutSecrets } from './words'

test('a line with a bracket too many or too few is still read, and half a text is not', () => {
  expect(lineOf('{"a":[1,2]},')).toEqual({ a: [1, 2] })
  expect(lineOf('{"a":[1,2}')).toBeNull()
  expect(lineOf('{"a":{"b":1}')).toEqual({ a: { b: 1 } })
  expect(lineOf('{"a":1}}')).toEqual({ a: 1 })
  expect(lineOf('{"a":"unfin')).toBeNull()
  expect(lineOf('Here it is:')).toBeNull()
})

test('keys and passwords do not leave the page', () => {
  const told = withoutSecrets(`Bearer ${'a1'.repeat(12)} password=hunter2hunter2 https://me:letmein99@example.com ${'AKIA' + 'A'.repeat(16)} plain words`)
  expect(told).toBe('Bearer <secret> password=<secret> https://me:<secret>@example.com <secret> plain words')
})

test('numbers in Polish, and the days near today', () => {
  expect([1, 2, 5, 12, 22, 112].map((n) => plural(n, 'dzień', 'dni', 'dni!'))).toEqual(['1 dzień', '2 dni', '5 dni!', '12 dni!', '22 dni', '112 dni!'])
  const now = new Date(2026, 0, 1, 9)
  expect([nearDay('2026-01-01', now), nearDay('2025-12-31', now), nearDay('2025-12-30', now)]).toEqual(['Dzisiaj', 'Wczoraj', ''])
})

test('the three Polish texts of the published artifact are here', () => {
  expect(COMMON.pl.ownWords('Kolejka')).toBe('Powiedz własnymi słowami: o co chodzi w „Kolejka”? Wystarczą dwa, trzy zdania.')
  expect(COMMON.pl.simplerAgain).toBe('Wyjaśnij to jeszcze raz, dużo prościej, z analogią z codziennego życia.')
  expect(COMMON.pl.patternTopic('Saga', 'a; b')).toBe('Saga — jak działa, po co i kiedy go używać (na przykładach z moich projektów: a; b)')
})
