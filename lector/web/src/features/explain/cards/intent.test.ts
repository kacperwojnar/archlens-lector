import { mdDeal, mdLacks, mdSettle } from 'lector:texts'
import { expect, test } from 'vitest'

/* What somebody means by a remark, as a model has settled it. */
const DEAL = { got: 'Chcesz zobaczyć każdą klasę osobno.', who: 'easy', lean: '', len: 'long', goal: 'nie wiadomo', must: ['O(1) na kodzie', '', 7, 'O(n) na kodzie'], drop: ['historia'], parts: ['O(1)', 'O(n)'] }

test('what was understood changes what was chosen before', () => {
  const deal = mdDeal(`Najpierw słowo.\n\`\`\`json\n${JSON.stringify(DEAL)}\n\`\`\``)
  expect(deal).toMatchObject({ must: ['O(1) na kodzie', 'O(n) na kodzie'], goal: '', parts: ['O(1)', 'O(n)'] })
  const o = { refine: 'x', lean: 'deep', depth: 'deep', brief: { who: 'deep', len: 'short', own: 'krótko', plan: [{ t: 'stary plan' }] } }
  mdSettle(o, deal)
  expect(o).toMatchObject({ depth: 'easy', lean: '', brief: { who: 'easy', len: 'long' } })
  expect([!!o.brief.plan, !!o.brief.own]).toEqual([false, false])
})
test('a lesson stays a lesson, and words that say nothing change nothing', () => {
  const lesson = { lean: 'learn' }, old = { lean: 'deep', depth: 'mid' }
  mdSettle(lesson, mdDeal(JSON.stringify(DEAL)))
  mdSettle(old, null)
  expect([lesson.lean, old]).toEqual(['learn', { lean: 'deep', depth: 'mid' }])
  expect(['Nie wiem.', '', '{"got":""}', '[1]'].map(mdDeal)).toEqual([null, null, null, null])
})
test('only what is missing comes back, and never more than two', () => {
  const lacks = [{ what: '', after: 1 }, { what: 'co po restarcie', after: '2' }, { what: 'koszt', after: null }, { what: 'trzecie', after: 1 }]
  expect(mdLacks(JSON.stringify({ lacks }))).toEqual([{ what: 'co po restarcie', after: 2 }, { what: 'koszt', after: 0 }])
  expect([mdLacks('Nic nie brakuje.'), mdLacks('{"lacks":[]}')]).toEqual([[], []])
})
