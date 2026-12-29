import { describe, expect, test } from 'vitest'
import { refused } from './layers.js'
import { SHARED } from './shared-files.ts'

const SRC = '/web/src', from = (file: string, wanted: string) => refused(SRC, `${SRC}/${file}`, wanted)

test('a feature knows itself, what is shared, and the conversations', () => {
  expect(from('features/days/a.ts', './b')).toBe('')
  expect(from('features/days/a.ts', '../../shared/store')).toBe('')
  expect(from('features/days/a.ts', '../conversations')).toBe('')
  expect(from('features/days/a.ts', 'react')).toBe('')
  expect(from('features/days/a.ts', '../lessons/voice')).toContain('lessons')
  expect(from('features/conversations/a.ts', '../days')).toContain('days')
  expect(from('features/days/a.ts', '../../app/open')).toContain('app')
  expect(from('shared/a.ts', '../features/days')).toContain('shared')
  expect(from('shared/a.ts', '../../../deck/engine.js')).toContain('outside')
  expect(from('app/App.tsx', '../features/days')).toBe('')
  expect(from('main.tsx', './app/App')).toBe('')
})

describe('every shared file of archlens loads as a module', () => {
  test.each(Object.entries(SHARED))('%s', async (name, { gives }) => {
    const module = (await import(/* @vite-ignore */ `archlens:${name}`)) as Record<string, unknown>
    if (gives) expect(module[gives]).toBeTypeOf('object')
  })
})
