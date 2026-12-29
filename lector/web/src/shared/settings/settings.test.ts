import { beforeEach, expect, test } from 'vitest'
import { choose, readSettings, settings } from './settings'

beforeEach(() => localStorage.clear())
const lies = () => JSON.parse(localStorage.getItem('lector.v1.cfg') ?? 'null')

test('a choice keeps everything that an older version has written, also what this one does not know', () => {
  localStorage.setItem('lector.v1.cfg', JSON.stringify({ aim: 1, lang: 'en', tell: 'deep', worlds: ['port'], somethingNew: { a: 1 }, voice: { pl: 'x' } }))
  choose('sound', false)
  expect(lies()).toMatchObject({ aim: 1, lang: 'en', tell: 'deep', worlds: ['port'], somethingNew: { a: 1 }, voice: { pl: 'x', en: '' }, sound: false })
  expect(settings.get().sound).toBe(false)
})

test('a choice made in another tab meanwhile is not undone', () => {
  choose('lang', 'pl')
  localStorage.setItem('lector.v1.cfg', JSON.stringify({ ...lies(), lang: 'en' }))
  choose('sound', false)
  expect(lies()).toMatchObject({ lang: 'en', sound: false })
})

test('what was chosen in the first versions is still chosen', () => {
  localStorage.setItem('lector.v1.set', JSON.stringify({ rate: 1.3, provider: 'cursor', tier: 'complex', lang: 'pl', voice: 'v' }))
  localStorage.setItem('lector.v1.learn', JSON.stringify({ cc: 'off' }))
  localStorage.setItem('lector.v1.talkSound', 'false')
  expect(readSettings()).toMatchObject({ rate: 1.25, plan: 'cursor', quality: 'best', voice: { pl: 'v', en: '' }, cc: false, sound: false })
})

test('something broken in the storage does not break the page', () => {
  localStorage.setItem('lector.v1.cfg', '{oops')
  expect(readSettings()).toMatchObject({ lang: 'pl', plan: 'talk' })
})
