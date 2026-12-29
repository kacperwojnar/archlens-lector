import { describe, expect, it } from 'vitest'
import { aboutOf } from './about'

const list = [{ key: 'a', name: 'webshop' }, { key: 'b', name: 'weather-station' }], state = { list, picked: null, guess: { q: '', key: '' } }
const name = (text: string) => aboutOf(text, state)?.name ?? null

describe('the project that a question is about', () => {
  it('is not guessed from the name of a kind of knowledge', () => {
    for (const q of ['Wzorzec projektowy Strategia w C#. Po co mi to?', 'Jakie są wzorce projektowe w Javie?', 'Zasady projektowania baz danych', 'Design patterns in C#', 'Big-O: sześć klas złożoności'])
      expect(name(q), q).toBeNull()
  })
  it('is the one that was worked in last when they say so, or the one that they name', () => {
    for (const q of ['jak ogólnie działa ten projekt?', 'Jaki wzorzec projektowy jest w moim projekcie?', 'jak jest zrobione logowanie w tej aplikacji?', 'how does this project work?']) expect(name(q), q).toBe('webshop')
    expect(name('po co w weather-station jest kolejka?')).toBe('weather-station')
  })
})
