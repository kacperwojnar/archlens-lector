import { beforeEach, expect, test, vi } from 'vitest'

/* What somebody has changed is kept at once: the page may be loaded again before the server has heard of it. */
const files = new Map<string, { id: string; updatedAt?: string; topic?: string }>(), posts: string[] = []
let slow: Promise<void> = Promise.resolve()
vi.mock('./api', () => ({
  connected: async () => ({
    local: {
      get: async (url: string) => (url === 'api/trees' ? { trees: [...files.values()], gone: {} } : { tree: files.get(new URL(url, 'http://x').searchParams.get('id') ?? '') ?? null }),
      post: async (_: string, d: { id: string; tree: { id: string } }) => { await slow; posts.push(d.id); files.set(d.id, d.tree) },
    },
  }),
}))
const page = async () => { vi.resetModules(); return import('./trees') }
const OLD = { id: 'a', updatedAt: '2026-01-01T10:00:00Z', topic: 'przed', nodes: { r: { id: 'r' } } }

beforeEach(() => { localStorage.clear(); files.clear(); posts.length = 0; slow = Promise.resolve(); files.set('a', OLD) })

test('a change that was not sent before the page went is there on the next one, and is sent then', async () => {
  const first = await page()
  await first.newest('a')
  first.keepSoon('talks', { ...OLD, topic: 'po' })
  const next = await page()
  expect(await next.newest('a')).toMatchObject({ topic: 'po' })
  expect((await next.allTrees()).map((t) => t.topic)).toEqual(['po'])
  await vi.waitFor(() => expect(files.get('a')).toMatchObject({ topic: 'po' }))
  expect(String(files.get('a')?.updatedAt) > OLD.updatedAt).toBe(true)
  const third = await page()
  await third.allTrees()
  expect(posts).toEqual(['a']) // once
})

test('what another page has written since counts more', async () => {
  const first = await page()
  await first.newest('a')
  first.keepSoon('talks', { ...OLD, topic: 'po' })
  files.set('a', { ...OLD, updatedAt: '2026-01-02T10:00:00Z', topic: 'gdzie indziej' })
  const next = await page()
  expect(await next.newest('a')).toMatchObject({ topic: 'gdzie indziej' })
  expect((await next.allTrees()).map((t) => t.topic)).toEqual(['gdzie indziej'])
  expect(posts).toEqual([])
})

test('a change made while an earlier one is on its way keeps its mark', async () => {
  const it = await page()
  await it.newest('a')
  let go = () => {}
  slow = new Promise((r) => { go = r })
  it.keepSoon('talks', { ...OLD, topic: 'raz' })
  const way = it.writeTree('talks', { ...OLD, updatedAt: '2026-01-03T10:00:00Z', topic: 'raz' })
  await Promise.resolve()
  it.keepSoon('talks', { ...OLD, updatedAt: '2026-01-03T10:00:00Z', topic: 'dwa' })
  go()
  await way
  expect((await (await page()).allTrees()).map((t) => t.topic)).toEqual(['dwa'])
})
