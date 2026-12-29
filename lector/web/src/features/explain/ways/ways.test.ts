import type { Every } from 'lector:ways'
import { expect, test } from 'vitest'
import type { DeckNode } from '../cards/types'
import { graphOf, placed } from './graph'
import { keepPicture, sceneFrom, scenesOf } from './scenes'

const LINE = { h: 'Kwit wraca', say: 'Kwit wraca drugi raz. Wieszak jest pusty.', r: 'To samo żądanie.', k: 'Powtórka', by: 'But', aha: true, who: [0, 'x', 99], v: { svg: '<svg onload="hurt()"></svg>' } }

test('a scene is kept in the form that saved ones have, without a drawing that a model wrote itself', () => {
  const raw = sceneFrom(LINE)!, n = { slides: [raw, { title: 'bez słów' }, null] } as unknown as DeckNode
  expect(raw).toMatchObject({ title: 'Kwit wraca', points: ['To samo żądanie.'], real: 'Powtórka', by: 'but', aha: true, who: [0], lines: [{ t: 'Kwit wraca drugi raz.', s: 0 }, { t: 'Wieszak jest pusty.', s: 0 }] })
  expect(sceneFrom({ h: 'Nic' })).toBeNull()
  expect(scenesOf(n)).toHaveLength(1)
  expect(scenesOf(n)[0].lines[0].v).toBeUndefined()
  keepPicture(n, 0, '<svg/>', 'wieszak')
  expect(scenesOf(n)[0]).toMatchObject({ pic: '<svg/>', seen: 'wieszak', title: 'Kwit wraca' })
})
test('services stand in the order of the messages, also when they answer each other', () => {
  const item = (n: string, s: string, to: string) => ({ n, s, from: [], to: [{ m: 'Sent', by: [{ n: 'x', s: to }] }] })
  const graph = graphOf({ items: [item('a', 'Shop', 'Bank'), item('b', 'Bank', 'Mail'), item('c', 'Mail', 'Shop')] } as unknown as Every)
  expect(graph.nodes.map((x) => x.s).sort()).toEqual(['Bank', 'Mail', 'Shop'])
  expect(new Set(graph.nodes.map((x) => x.at)).size).toBe(3)
  expect(graph.wires).toHaveLength(3)
  expect(placed(graph, 400, 300).boxes.size).toBe(3)
})
