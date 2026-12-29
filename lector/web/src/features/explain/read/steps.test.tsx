import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test } from 'vitest'
import { Deck } from 'lector:engine'
import type { Block } from '../cards/types'
import { Steps } from './Steps'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const STEPS = [
  { h: 'Najpierw środek', say: 'Pierwsze pytanie.', show: ['t', 'n'], set: { t: { on: ['4'] }, n: '1' } },
  { h: 'Potem połowa połowy', say: 'Drugie pytanie.', set: { t: { on: ['7'], off: ['0-4'] }, n: '2' } },
  { h: 'I już jest', say: 'Trzecie.', set: { t: { good: ['6'], off: ['0-5', '7-9'] }, n: '3' } },
]
const block = (steps: object[]) => Deck.form({ block: 'walk', steps, scene: { items: [
  { id: 't', k: 'cells', n: 'numery', cells: 10, cols: 10, at: [0, 0] }, { id: 'n', k: 'value', n: 'pytania', t: '0', at: [0, 1] }] } }) as Block
const states = (box: Element) => [...box.querySelectorAll('.rd-frame')].map((f) =>
  [[...f.querySelectorAll('.wk-cells i')].map((c, i) => (c.className ? `${i}${c.className}` : '')).filter(Boolean).filter((x) => !x.endsWith('off')).join(), f.querySelector('.k-value strong')?.textContent])

test('each picture shows its own step, also when it was drawn while the words were still coming', () => {
  const box = document.createElement('div'), root = createRoot(box), show = (steps: object[]) => act(() => { root.render(<Steps id="c1" b={block(steps)} now={-1} chosen={false} terms={[]} />) })
  document.body.append(box)
  const half = { ...STEPS[1], set: undefined }
  show(STEPS.slice(0, 1))
  show([STEPS[0], half])
  show([...STEPS.slice(0, 2)])
  show(STEPS)
  expect(states(box)).toEqual([['4on', '1'], ['7on', '2'], ['6good', '3']])
  act(() => root.unmount())
})

test('a remark on some lines stands beside the number of its step, and under the lines when there are no numbers', () => {
  const box = document.createElement('div'), root = createRoot(box), code = { lang: 'C#', text: 'var a = 1;\nvar b = 2;\nvar c = 3;\nvar d = 4;' }
  const lines = STEPS.slice(0, 2).map((s, i) => ({ ...s, lines: [i * 2 + 1, i * 2 + 2], note: `uwaga ${i + 1}` }))
  const scene = { items: [{ id: 't', k: 'cells', n: 'numery', cells: 10, cols: 10 }, { id: 'n', k: 'value', n: 'pytania', t: '0' }] }
  const show = (steps: object[]) => act(() => { root.render(<Steps id="c1" b={Deck.form({ block: 'walk', code, scene, steps }) as Block} now={-1} chosen={false} terms={[]} />) })
  const notes = () => [...box.querySelectorAll('.rd-code li')].flatMap((l, i) => (l.querySelector('.rd-note') ? [[i + 1, !!l.querySelector('.rd-no')]] : []))
  show(lines)
  expect(notes()).toEqual([[1, true], [3, true]])
  show(lines.slice(0, 1))
  expect(notes()).toEqual([[2, false]])
  act(() => root.unmount())
})
