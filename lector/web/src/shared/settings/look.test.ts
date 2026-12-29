import { beforeEach, expect, test, vi } from 'vitest'

/** The look as it is when a page opens with these choices kept. */
async function opened(kept: Record<string, unknown>) {
  vi.resetModules()
  localStorage.clear()
  for (const [k, v] of Object.entries(kept)) localStorage.setItem(`lector.v1.${k}`, JSON.stringify(v))
  return import('./look')
}
beforeEach(() => { delete document.documentElement.dataset.look })

test('collage is the look when nothing was chosen, or a look that is gone', async () => {
  expect((await opened({})).look.get()).toBe('kolaz')
  expect((await opened({ look: 'gone' })).look.get()).toBe('kolaz')
  expect((await opened({ look: 'current' })).look.get()).toBe('kolaz') // it was the first one once, and nobody had picked it
  expect((await opened({ look: 'current', lookPicked: true })).look.get()).toBe('current')
  const { chooseLook, look } = await opened({ look: 'grafit' })
  expect(look.get()).toBe('grafit')
  chooseLook('constructor')
  expect([look.get(), document.documentElement.dataset.look]).toEqual(['kolaz', 'kolaz'])
})
