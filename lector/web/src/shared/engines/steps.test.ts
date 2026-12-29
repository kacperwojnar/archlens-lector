import { DeckForms, type Drawn } from 'lector:forms'
import { Deck } from 'lector:engine'
import { expect, test } from 'vitest'
import { Kit } from './index'

/* Whoever clicks "Next" reads what that step says: a number without a word is a riddle. */
const TOOLS = [
  { tool: 'trace', code: 'done = set()\ndone.add(1042)\nprint(1042 in done)', steps: [{ l: 1, v: { done: '{}' }, t: 'pusty zbiór', out: '' }, { l: 2, v: { done: '{1042}' }, t: '', out: '' }, { l: 3, v: {}, t: 'numer znany', out: 'True' }] },
  { tool: 'build', steps: [{ code: 'refund(1042)', t: 'Najprościej: jedno wywołanie.' }, { code: 'if 1042 not in done:\n    refund(1042)', t: 'Najpierw sprawdzenie.' }] },
  { tool: 'lanes', who: ['Prośba A', 'Prośba B'], items: [{ w: 0, t: 'pyta o 1042', at: '1 ms', k: '' }, { w: 1, t: 'pyta o 1042', at: '2 ms', k: 'bad' }, { w: 0, t: 'wysyła 250 zł', at: '3 ms', k: '' }] },
]
test.each(TOOLS)('$tool says at every step what happens there', (given) => {
  const box = document.createElement('div'), x = Kit.clean(given)!
  Kit.draw(box, x, { lang: 'pl' })
  const next = [...box.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Dalej'))!, whole = given.tool === 'lanes', seen: string[] = []
  for (let i = 0; i < 3 && next.textContent?.startsWith('Dalej'); i++) {
    if (i || !whole) seen.push(box.querySelector('.kt-what')!.textContent!)
    else expect(box.textContent).toContain('Całość')
    next.click()
  }
  seen.push(box.querySelector('.kt-what')!.textContent!)
  expect(seen.length).toBeGreaterThan(1)
  expect(seen.every((t) => t.trim().length > 3)).toBe(true)
  expect(new Set(seen).size).toBe(seen.length)
})

const FORMS = [
  { block: 'time', u: 'ms', ev: [{ who: 'sklep', t: 0, to: 2, l: 'prosi o zwrot' }, { who: 'bank', t: 2, to: 5, l: 'oddaje 250 zł' }] },
  { block: 'layers', items: [{ n: 'OrderService', is: 'prosi o zwrot' }, { n: 'PaymentGateway', is: 'pilnuje numeru' }] },
  { block: 'cycle', items: [{ n: 'Prośba', is: 'z numerem' }, { n: 'Zapis', is: '' }, { n: 'Wypłata', is: 'tylko raz' }] },
  { block: 'chain', items: [{ t: 'Klient klika drugi raz.', by: '' }, { t: 'Numer jest już zapisany.', by: 'but' }, { t: 'Bank nic nie dostaje.', by: 'so' }] },
]
test.each(FORMS)('$block says at every step what happens there', (given) => {
  const box = document.createElement('section') as unknown as Drawn, b = Deck.form(given)!
  expect(b).not.toBeNull()
  DeckForms.DRAW[given.block]!(box, b)
  const next = box.querySelector<HTMLButtonElement>('.df-n')!, seen: string[] = []
  expect(box.querySelector<HTMLElement>('.df-now')!.hidden).toBe(true) // all of it at once has nothing to say yet
  for (let i = 0; i < (given.ev ?? given.items)!.length; i++) { next.click(); seen.push(box.querySelector('.df-now')!.textContent!) }
  expect(seen.every((t) => t.trim().length > 3)).toBe(true)
  expect(new Set(seen).size).toBe(seen.length)
})
