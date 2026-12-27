import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { groupOf } from './ConversationList'
import { spotOf } from './forms'
import { lasts } from './LiveNow'
import { markdown } from './Markdown'
import { NO_FILTER, placesOf, shownOf } from './search'
import { gistOf, toldIn } from './told'
import { merged, splitTurn, toolKind } from './turns'
import type { Chat, Turn } from './types'

/* While the old page is here, both read a reply the same way. */
const PAGE = readFileSync(resolve(import.meta.dirname, '../../../../index.html'), 'utf8')
const part = (from: string, to: string) => PAGE.slice(PAGE.indexOf(from), PAGE.indexOf(to, PAGE.indexOf(from)))
const old = new Function(`const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
  ${part('function mdIn(s,box){', '/* change only the blocks')} ${part("const fold=s=>String(s||'')", '/* every tree on one map')}
  return {mdBlocks,spotOf,fold}`)() as { mdBlocks(s: string): Element[]; spotOf(w: string, f: string): number[] | null }

const theirs = (s: string) => { const d = document.createElement('div'); d.append(...old.mdBlocks(s)); d.normalize(); return d.innerHTML }
const ours = (s: string) => { const d = document.createElement('div'), t = document.createElement('template'); t.innerHTML = renderToStaticMarkup(<>{markdown(s)}</>); d.append(t.content); d.normalize(); return d.innerHTML.replace(/<\/?tbody>/g, '') } // eslint-disable-line no-restricted-syntax -- the test reads what React has made safe

const REPLIES = [
  '# One\n## Two\n#### Four ##\n\nText with **bold**, *slanted*, __bold__ and _slanted_, ~~gone~~, `code` and ``a ` b``.\nThe next line.\n---\n***',
  'snake_case_name and 2*3*4 and a*b, \\*not slanted\\*',
  '- one\n- two\n  - under two\n    more of it\n  - next\n\n- after a gap\n\nend',
  '3. three\n4. four\n   ```js\n   let a = 1\n   ```\n5. five\n- [ ] open\n- [x] done **well**',
  '```python\nprint("<b>")\n\n# not a head\n```\nafter',
  '| a | b |\n|---|:-:|\n| 1 | x \\| y |\n| `c` | **d** |\n\nnot | a table',
  '> quoted\n> > twice\n> - item\n\nafter',
  '[page](https://example.com/a_b "t"), [file](src/a.ts:3), ![pic](https://example.com/p.png), https://example.com/x. And <img src=x onerror=alert(1)>',
  '[bad](javascript:alert(1)) <script>alert(1)</script> &amp; &lt;',
  'First:\nsecond line\nthird.\nfourth',
  '~~~\nopen to the end',
  '1) one\n2) two\n\n\n* star\n+ plus\n• dot',
  '- a\n\n  paragraph in it\n- b\n# head\n- c\n| x | y |\n|---|---|\n| 1 | 2 |',
]
test.each(REPLIES)('a reply is read as on the old page: %j', (s) => expect(ours(s)).toBe(theirs(s)))

test('nothing an agent writes becomes markup, and only http is a link', () => {
  const html = ours(REPLIES[7] + '\n\n' + REPLIES[8]), d = document.createElement('div')
  d.append(...new DOMParser().parseFromString(html, 'text/html').body.childNodes)
  expect(d.querySelectorAll('img, script')).toHaveLength(0)
  expect([...d.querySelectorAll('a')].map((a) => a.getAttribute('href')!.split(':')[0])).toEqual(['https', 'https', 'https'])
})

test('a word finds its other forms, by the same rules as on the old page', () => {
  const text = 'czy kolejka wiadomosci ma sens przy zwrocie pieniedzy i zwrotach, readings of orders'
  for (const w of ['zwroty', 'kolejek', 'kolejka', 'wiadomosc', 'pieniadze', 'reading', 'order', 'czujniki', 'xx']) expect([w, spotOf(w, text)]).toEqual([w, old.spotOf(w, text)])
  expect(spotOf('zwroty', text)).toEqual([text.indexOf('zwrocie'), 7])
})

const turn = (n: number, role: Turn['role'], text: string, more: Partial<Turn> = {}): Turn => ({ id: `t${n}`, n, role, text, ...more })

test('news replace the turns from their number on, and what the server has let go goes', () => {
  const have = [0, 1, 2, 3].map((n) => turn(n, 'user', `old ${n}`)), now = merged(have, { first: 1, from: 3, turns: [turn(3, 'user', 'new 3'), turn(4, 'user', 'new 4')] }, false)
  expect(now.map((t) => t.text)).toEqual(['old 1', 'old 2', 'new 3', 'new 4'])
  expect(now[0]).toBe(have[1])
  expect(merged(have, { first: 0, from: -1, turns: [] }, false)).toBe(have)
})

test('the answer is what comes after the last step', () => {
  const parts = [{ t: 'I look.' }, { n: 'Read', d: 'a.ts' }, { t: 'Done.' }, { t: 'Really.' }]
  expect(splitTurn(turn(1, 'assistant', '', { parts }), false)).toEqual({ way: parts.slice(0, 2), answer: 'Done.\n\nReally.', note: '' })
  expect(splitTurn(turn(1, 'assistant', '', { parts: parts.slice(0, 2) }), true)).toMatchObject({ answer: '', note: 'I look.' })
  expect(splitTurn(turn(1, 'assistant', '', { parts: parts.slice(0, 2) }), false)).toMatchObject({ answer: 'I look.', way: [parts[1]] })
  expect(['Read', 'WebSearch', 'Grep', 'Bash', 'AskUserQuestion', 'mystery'].map((n) => toolKind(n).kind)).toEqual(['read', 'web', 'find', 'run', 'asks', 'other'])
})

const NOW = Date.parse('2026-12-24T15:00:00')
const chat = (id: string, hours: number, more: Partial<Chat> = {}): Chat => ({ source: 'claude', id, title: id, updated: new Date(NOW - hours * 36e5).toISOString(), ...more })

test('the list: groups, filters, titles in any form of a word', () => {
  expect([chat('a', 0.1), chat('b', 3), chat('c', 20), chat('d', 70), chat('e', 900), chat('f', 900, { state: 'asks' })].map((c) => groupOf(c, NOW))).toEqual(['now', 'today', 'yesterday', 'week', 'older', 'now'])
  const all = [chat('Kolejka wiadomości', 5, { project: 'shop' }), chat('Zwroty', 1), chat('Web', 2, { link: 'https://claude.ai/x' }), chat('Old', 24 * 20, { source: 'cursor' })]
  const ids = (some: Partial<typeof NO_FILTER>) => shownOf(all, { ...NO_FILTER, ...some }, { q: '', hits: {}, left: 0, on: false }, NOW).map((c) => c.id)
  expect(ids({})).toEqual(['Zwroty', 'Web', 'Kolejka wiadomości', 'Old'])
  expect([ids({ text: 'kolejek' }), ids({ source: 'web' }), ids({ source: 'claude' }), ids({ project: 'shop' }), ids({ since: '7' })]).toEqual([
    ['Kolejka wiadomości'], ['Web'], ['Zwroty', 'Kolejka wiadomości'], ['Kolejka wiadomości'], ['Zwroty', 'Web', 'Kolejka wiadomości']])
})

test('the places of the words: all of them together first, else any', () => {
  const turns = [turn(0, 'user', 'one refund'), turn(1, 'assistant', 'refund and key'), turn(2, 'user', 'key')]
  expect(placesOf(turns, ['refund', 'key']).map((t) => t.n)).toEqual([1])
  expect(placesOf(turns, ['one', 'key']).map((t) => t.n)).toEqual([0, 1, 2])
})

test('what waits in a conversation is said only while it is true', () => {
  const head = { id: 'x', now: 'at the gate', todo: 'choose a table', seen: 5, shape: [['r', null, '', '', '', 0, 0], ['a', 'r', '', '', '', 0, 1]] }
  expect(gistOf(head, chat('a', 1, { turns: 6 }))).toEqual({ todo: true, text: 'choose a table' })
  expect(gistOf(head, chat('a', 1, { turns: 9 }))).toBeNull()
  expect([toldIn(head), toldIn(undefined), lasts(65_000), lasts(3_725_000)]).toEqual([1, 0, '1:05', '1:02:05'])
})
