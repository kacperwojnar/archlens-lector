import { expect, test } from 'vitest'
import { readSettings } from '../../shared/settings/settings'
import { wordsShow } from './captions'

/* The words under a slide: a choice of the person, but never silence without words. */
test.each([
  ['read aloud, and the words stand there too', true, true, 'pl', true, true],
  ['turned off: the voice is enough', false, true, 'pl', true, false],
  ['nobody reads', false, false, 'pl', true, true],
  ['this browser has no voice for the language', false, true, 'pl', false, true],
  ['a lesson in another language than the page', false, true, 'en', true, true],
])('%s', (_, chosen, sound, lesson, voice, shown) => {
  expect(wordsShow({ chosen, sound, lesson, page: 'pl', voice })).toBe(shown)
})
test('the words are there until somebody turns them off', () => {
  localStorage.clear()
  expect(readSettings().cc).toBe(true)
})
