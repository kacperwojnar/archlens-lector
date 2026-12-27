import { afterEach, expect, test, vi } from 'vitest'
import { claudeHost, type Runtime } from './claude'
import { providerFor, tierFor } from './choice'
import { serverHost } from './server'
import { AnswerStream } from './stream'
import type { Wait } from './types'

afterEach(() => vi.unstubAllGlobals())

const cut = (s: string, n: number) => s.match(new RegExp(`[\\s\\S]{1,${n}}`, 'g')) ?? []
const WHOLE = '@@WAIT {"on":"start"}\n@@WAIT {"on":"think","turn":1}\nfirst\nsecond\n@@USAGE {"inputTokens":3,"outputTokens":5,"cost":0.1}\n'

test.each([1, 2, 7, 19, 500])('an answer is the same in pieces of %i letters, and its marks are never shown', (n) => {
  const waits: Wait[] = [], shown: string[] = [], stream = new AnswerStream((w) => waits.push(w))
  for (const piece of cut(WHOLE, n)) { const text = stream.add(piece); if (text !== null) shown.push(text) }
  expect(stream.end()).toEqual({ text: 'first\nsecond', usage: { inputTokens: 3, outputTokens: 5, cost: 0.1 }, error: null })
  expect(waits.map((w) => w.on)).toEqual(['start', 'think'])
  if (n < 100) expect(shown.filter((s) => s.includes('@@USAGE') || s.includes('@@WAIT'))).toEqual([])
})

test('an answer that begins again drops what was there, and one that broke off says why', () => {
  const stream = new AnswerStream()
  stream.add('wrong\n@@ANEW {"on":"retry"}\nright')
  stream.add('\n@@ERROR {"error":"Usage limit reached."}\n')
  expect(stream.end()).toEqual({ text: 'right', usage: null, error: 'Usage limit reached.' })
})

test('the plan of the conversation pays, and the other one steps in only when nobody chose', () => {
  const only = (name: string) => (p: string) => p === name
  expect(providerFor('cursor', 'talk', () => true)).toBe('cursor')
  expect(providerFor('cursor', 'talk', only('claude'))).toBe('claude')
  expect(providerFor('claude', 'cursor', only('claude'))).toBe('cursor')
  expect([tierFor('whole', 'auto'), tierFor('whole', 'fast'), tierFor('ask', 'best'), tierFor('clear', 'auto')]).toEqual(['best', 'standard', 'best', 'clear'])
})

const signedIn = { ok: true as const, providers: { claude: { available: true } } }

test('the server is asked with the plan and the model, and its answer comes as it is written', async () => {
  const body = new ReadableStream({
    start(c) { for (const piece of cut(WHOLE, 60)) c.enqueue(new TextEncoder().encode(piece)); c.close() },
  })
  const fetched = vi.fn(async () => new Response(body))
  vi.stubGlobal('fetch', fetched)
  const heard: string[] = []
  const answer = await serverHost(signedIn).ask('Why?', { kind: 'whole', src: 'claude', onText: (t) => heard.push(t) })
  const [url, init] = fetched.mock.calls[0] as unknown as [string, RequestInit]
  expect(url).toBe('api/generate')
  expect(JSON.parse(String(init.body))).toEqual({ prompt: 'Why?', provider: 'claude', tier: 'best' })
  expect(answer).toMatchObject({ text: 'first\nsecond', by: 'claude' })
  expect(heard[0]).toMatch(/^first/)
})

test('a refusal of the server is said in its own words, and nobody is asked who is not signed in', async () => {
  vi.stubGlobal('fetch', async () => new Response('{"error":"Usage limit reached."}', { status: 502 }))
  await expect(serverHost(signedIn).ask('Why?', { kind: 'ask' })).rejects.toThrow('Usage limit reached.')
  vi.stubGlobal('fetch', async () => new Response('{"providers":{}}'))
  await expect(serverHost({ ok: true }).ask('Why?', { kind: 'ask' })).rejects.toThrow('Claude')
})

test('on claude.ai the same question goes to sample, and what was not given is simply not there', async () => {
  const sample = vi.fn(async () => ({ text: 'yes', modelTierApplied: 'default' }))
  const from: Runtime = { use: async (name) => { if (name === 'sample') return sample; throw new Error('not granted') } }
  const here = await claudeHost(from)
  expect(await here.ask('Why?', { kind: 'whole' })).toEqual({ text: 'yes', usage: null, by: 'claude', otherModel: true })
  expect(sample.mock.calls[0]).toMatchObject(['Why?', { modelTier: 'complex' }])
  expect([here.mode, here.local, here.tts, here.saveFile, here.ready('claude'), here.ready('cursor')]).toEqual(['claude', null, null, null, true, false])
})
