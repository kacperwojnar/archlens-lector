import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from 'vitest'
import type { ShotPlace } from '../../shared/engines'
import type { Turn } from '../conversations'
import { itemLine, namesAKind } from './kinds'
import { tell, tellWhole } from './say'
import { written, type Tree, type TreeDoc } from './tree'

const turn = (n: number, role: Turn['role'], text: string): Turn => ({ id: `t${n}`, n, role, text })
const long = Array.from({ length: 90 }, (_, n) => turn(n, n % 2 ? 'assistant' : 'user', `Wiadomość ${n}. ${'Zdanie o kolejce i zwrotach. '.repeat(3 + (n * 7) % 60)}`))

/** The functions of the old page itself, cut out of it. */
function old(): { tkTell: (t: Turn, n: number) => string; tkWhole: (max: number) => string } {
  const page = readFileSync(resolve('../index.html'), 'utf8')
  const cut = (a: string, b: string) => { const i = page.indexOf(a); return page.slice(i, page.indexOf(b, i)) }
  const code = `const short=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;\n${cut('const tkClean=', 'const tkTool=')}\n${cut('const tkSafe=', 'function tkContext')}`
  return new Function('tk', `${code}\nreturn {tkTell,tkWhole}`)({ turns: long }) as ReturnType<typeof old>
}

test('a conversation is told to the model as the old page tells it', () => {
  const { tkTell, tkWhole } = old()
  for (const t of long.slice(0, 12)) expect(tell(t, 700)).toBe(tkTell(t, 700))
  for (const room of [6000, 14500, 1e6]) expect(tellWhole(long, room)).toBe(tkWhole(room))
})

test('keys and passwords do not go to the model', () => {
  expect(tellWhole([turn(0, 'user', 'token: abc123def456'), turn(1, 'assistant', `ghp_${'x1'.repeat(12)}`)], 9000)).not.toMatch(/abc123|ghp_/)
})

test('a question about all of a kind is known by its words', () => {
  expect(namesAKind('które serwisy wysyłają najwięcej?')).toBe(true)
  expect(namesAKind('dlaczego tak?')).toBe(false)
  expect(itemLine({ n: 'Pay', s: 'shop', path: 'a.cs', line: 3 }, 0)).toBe('1. Pay [shop] a.cs:3')
})

const card = (key: string, more = {}) => ({ key, h: `Zdanie ${key}`, say: '', ...more })
const place = (id: string, more = {}): ShotPlace => ({ id, turn: 't1', frag: '', q: '', at: 1, now: 'point', shut: true, cards: [card('point')], ...more })

test('what this page does not know stays in the tree', () => {
  const over = place('over', { node: 'n2' }), tool = { tool: 'decide', raw: 1 }
  const doc = {
    id: 'chat-claude-1', topic: 'Zwroty', rootId: 'n1', nodes: { n1: { id: 'n1' }, n2: { id: 'n2', world: { stage: 1 } } }, later: { any: 'thing' },
    shots: [over, place('mine', { cards: [card('point', { tool })] }), place('gone')], shape: [['n1', null, 'Zwroty', 'root', '', 0, 0], ['nr:gone', 'n1', 'x', 'shot', '', 1, 1]],
  } as unknown as TreeDoc
  const tree: Tree = { doc, places: [place('mine')], gone: new Set(['gone']), waits: [], queued: false }, out = written(tree)
  expect(out.nodes).toBe(doc.nodes)
  expect(out.later).toEqual({ any: 'thing' })
  expect(out.shots?.map((x) => x.id).sort()).toEqual(['mine', 'over'])
  expect(out.shots).toContain(over)
  expect(out.shots?.find((x) => x.id === 'mine')?.cards[0].tool).toEqual(tool)
  expect(out.shape?.map((r) => r[0])).toEqual(['n1', 'nr:over', 'nr:mine'])
})
