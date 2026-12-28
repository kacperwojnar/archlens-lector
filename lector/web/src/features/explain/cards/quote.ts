import { showTerm } from './term'

/** The words of a quote in a message, although the message may set some of them as code or in bold. */
export function findWords(root: Element, quote: string): Range | null {
  const plain = (s: string) => s.replace(/[`*_\s]+/g, ''), want = plain(quote)
  if (want.length < 4) return null
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), at: [Text, number][] = []
  let text = ''
  for (let t = walk.nextNode() as Text | null; t; t = walk.nextNode() as Text | null) {
    if (t.parentElement?.closest('.nr,.tk-do,.tk-who,button')) continue
    for (let i = 0; i < t.data.length; i++) if (plain(t.data[i])) { text += t.data[i]; at.push([t, i]) }
  }
  const i = text.toLowerCase().indexOf(want.toLowerCase())
  if (i < 0) return null
  const range = document.createRange(), [from, a] = at[i], [to, b] = at[i + want.length - 1]
  range.setStart(from, a)
  range.setEnd(to, b + 1)
  return range
}
const messageOf = (id: string) => [...document.querySelectorAll<HTMLElement>('#tkTurns .tk-t')].find((e) => e.dataset.id === id)

/** Lights up the words that a card is about, and brings them to the eyes when they are out of sight. */
export function lightUp(turnId: string | undefined, quote: string, move: boolean): void {
  const marks = 'highlights' in CSS ? CSS.highlights : null, message = turnId ? messageOf(turnId) : undefined, room = document.getElementById('tkScroll')
  /* a question that was typed belongs to no message: its words are looked for from the last one up */
  const all = message ? [message] : [...document.querySelectorAll<HTMLElement>('#tkTurns .tk-t')].reverse()
  const range = quote ? all.map((e) => findWords(e, quote)).find((r) => r) : null
  marks?.delete('woq')
  if (!range || !room) return
  marks?.set('woq', new Highlight(range))
  const r = range.getBoundingClientRect(), b = room.getBoundingClientRect()
  if (move && (r.top < b.top + 30 || r.bottom > b.bottom - 60)) room.scrollBy({ top: r.top - b.top - b.height * 0.34, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
/** The message that something is about comes to the top, unless words of it are lit up already. */
export function showMessage(turnId: string): void {
  const message = messageOf(turnId), room = document.getElementById('tkScroll')
  if (message && room && !('highlights' in CSS && CSS.highlights.has('woq'))) room.scrollTo({ top: Math.max(0, message.offsetTop - 12) })
}
/** On a phone the message lies under the cards, so its words come up where they were asked for. */
export function showWords(turnId: string, quote: string, by: Element): void {
  if (innerWidth <= 900) showTerm(by.getBoundingClientRect(), '', `„${quote}”`)
  else lightUp(turnId, quote, true)
}
