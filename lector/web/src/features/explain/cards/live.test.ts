import { flatLive, liveOf, plate } from 'lector:live'
import { expect, test } from 'vitest'
import { blockOf } from './blocks'

const PIPE = { pipe: { stages: ['sklep', 'bramka', 'bank'], item: 'zwrot' } }

test('a moving picture is drawn from words, and never from markup', () => {
  const bad = liveOf({ pipe: { stages: ['<img src=x onerror=hurt()>', 'b'], item: '"><script>' } })!
  const drawn = new DOMParser().parseFromString(flatLive(bad), 'text/html')
  expect(drawn.querySelector('img,script')).toBeNull()
  expect(liveOf({ pipe: { stages: ['a'] } })).toBeNull()
  expect(typeof plate).toBe('function')
})
test('a card keeps only what can be drawn', () => {
  expect(blockOf({ block: 'live', v: PIPE })).toMatchObject({ block: 'live', v: PIPE })
  expect(blockOf({ block: 'live', v: { svg: '<svg onload="hurt()"><script>1</script></svg>' } })).toBeNull()
  expect(blockOf({ block: 'live', v: { pipe: { stages: ['a'] } } })).toBeNull()
})
