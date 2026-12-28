import { answerOf, cleanText, splitTurn, type Turn } from '../conversations'
import { short, withoutSecrets } from '../../shared/words'

/* A conversation in words for a model, in as much room as there is. */
export function clip(s: string, n: number): string {
  const text = s.trim()
  return text.length <= n ? text : `${text.slice(0, Math.round(n * 0.66)).trimEnd()}\n[… ${text.length - n} characters left out …]\n${text.slice(-Math.round(n * 0.34)).trimStart()}`
}

const PERSON = 'PERSON', SUMMARY = 'SUMMARY the agent wrote of everything before', STOPPED = '\n[the person stopped the agent here]'

/** One message, with the steps that led to an answer. */
export function tell(t: Turn, n: number, mark = ''): string {
  if (t.role === 'user') return `#${t.n + 1} ${t.kind === 'summary' ? SUMMARY : PERSON}${mark}:\n${clip(cleanText(t.text), n)}`
  const { way, answer } = splitTurn(t, false), steps = way.filter((p) => p.n).map((p) => p.n + (p.d ? ` ${short(p.d, 90)}` : ''))
  const notes = n > 900 ? way.filter((p) => p.t).map((p) => short(p.t!.trim(), 260)) : []
  return `#${t.n + 1} AGENT${mark}:\n${steps.length ? `[steps taken, ${steps.length}: ${clip(steps.slice(-60).join('; '), Math.min(2600, n))}]\n` : ''}`
    + `${notes.length ? `[notes on the way: ${clip(notes.slice(-8).join(' / '), 1400)}]\n` : ''}${clip(answer || '(no words, only steps)', n)}${t.stopped ? STOPPED : ''}`
}

/** The whole conversation: every thing the person asked for and what came of it, so that nothing between the beginning and the end is
 *  missing, and the last exchange nearly in full. A long one is never cut in the middle. */
export function tellWhole(turns: Turn[], max: number): string {
  const said = (t: Turn) => (t.role === 'user' ? cleanText(t.text) : splitTurn(t, false).answer).trim()
  const one = (t: Turn, n: number) => `#${t.n + 1} ${t.role === 'user' ? (t.kind === 'summary' ? SUMMARY : PERSON) : 'AGENT'}:\n${clip(said(t), n)}${t.stopped ? STOPPED : ''}`
  const all = turns.map((t) => one(t, 1e6)).join('\n\n')
  if (all.length <= max) return withoutSecrets(all)

  const end = Math.max(0, turns.length - 3), out = new Map<number, string>()
  const tail = turns.slice(end).map((t, i, a) => one(t, Math.round(max * (i === a.length - 1 ? 0.24 : 0.08))))
  const summary = turns.slice(0, end).findLastIndex((t) => t.kind === 'summary')
  if (summary >= 0) out.set(summary, one(turns[summary], Math.round(max * 0.2)))
  const long = (i: number) => said(turns[i]).length
  let rows = turns.map((_, i) => i).filter((i) => i < end && turns[i].kind !== 'summary' && long(i) > (turns[i].role === 'user' ? 12 : 30))
  const left = max - tail.join('').length - [...out.values()].join('').length - 300, most = Math.max(4, Math.floor(left / 230)), whole = rows.length
  if (rows.length > most) {
    const keep = new Set(Array.from({ length: most }, (_, k) => Math.round((k * (rows.length - 1)) / (most - 1))))
    rows = rows.filter((_, k) => keep.has(k))
  }
  /* what a short message does not need goes to the long ones */
  const weight = (i: number) => (i === rows[0] ? 2.5 : 1) * (turns[i].role === 'user' ? 1 : 1.25), need = (i: number) => Math.min(long(i), 4000)
  let rest = [...rows], each = 0
  for (let k = 0; k < 6; k++) {
    each = (left - rows.filter((i) => !rest.includes(i)).reduce((a, i) => a + need(i) + 60, 0)) / Math.max(1, rest.reduce((a, i) => a + weight(i), 0))
    const fit = rest.filter((i) => need(i) > each * weight(i) - 60)
    if (fit.length === rest.length) break
    rest = fit
  }
  for (const i of rows) out.set(i, one(turns[i], rest.includes(i) ? Math.max(120, Math.round(each * weight(i)) - 100) : 4000))
  const lines = [...out.keys()].sort((a, b) => a - b).map((i) => out.get(i)!)
  if (whole > rows.length) lines.splice(1, 0, `[${whole - rows.length} messages of ${turns.length} are left out here and there]`)
  return withoutSecrets([...lines, ...tail].join('\n\n'))
}

const LISTED = /^\s*(?:[-*]|\d+[.)])\s[^]*\n\s*(?:[-*]|\d+[.)])\s/m
const POINTS = /\b(pierwsz|drug|trzeci|czwart|ostatni|opcj|wariant|sposob|punkt|krok|first|second|third|last|option|other one|point|step)/

/** What was said around a message, for a question about it: less than all, so that the first sentence of the answer comes at once. */
export function tellAround(turns: Turn[], turn: Turn | undefined, q: string, norm: (s: string) => string): string {
  const at = turn ? turns.indexOf(turn) : turns.length, got = new Map<number, number>(), text = turns.map((t) => answerOf(t).slice(0, 6000))
  const add = (i: number, n: number) => { if (turns[i] && i !== at && (got.get(i) ?? 0) < n) got.set(i, n) }
  for (let i = at - 1; i >= Math.max(0, at - 4); i--) add(i, 1300)
  add(at + 1, 420)
  add(at + 2, 420)
  add(turns.findIndex((t) => t.role === 'user' && t.kind !== 'summary'), 900)
  /* older messages that speak of what the question names */
  const ask = norm(q), words = [...new Set(ask.split(' ').filter((w) => w.length > 3).map((w) => w.slice(0, 6)))].slice(0, 12)
  if (words.length) {
    text.map((x, i): [number, number] => { const s = i === at ? '' : norm(x); return [i, words.filter((w) => s.includes(w)).length] })
      .filter((x) => x[1]).sort((a, b) => b[1] - a[1] || b[0] - a[0]).slice(0, 3).forEach(([i]) => add(i, 1500))
  }
  /* "the second option" names nothing that could be searched for: it is on a list that somebody has written */
  if (POINTS.test(ask)) text.map((x, i) => (i !== at && LISTED.test(x) ? i : -1)).filter((i) => i >= 0).slice(-3).forEach((i) => add(i, 1900))
  /* and a little of all the others, the newest first, so that nothing that was said is unknown */
  let left = 13000 - [...got].reduce((n, [i, m]) => n + Math.min(m, text[i].length), 0)
  for (let i = turns.length - 1; i >= 0 && left > 0; i--) if (i !== at && !got.has(i)) { add(i, 380); left -= Math.min(380, text[i].length) }
  return [...got].sort((a, b) => a[0] - b[0]).map(([i, n]) => tell(turns[i], n)).join('\n\n')
}

/** The conversation around one message for a longer explanation: the message whole, its neighbours well, the rest as far as there is room.
 *  since: the first message that nobody has explained yet; what follows it is marked as new. */
export function tellFor(turns: Turn[], turn: Turn | undefined, since = Infinity): string {
  if (!turn && since === Infinity && turns.length > 10) return tellWhole(turns, 34000)
  const ix = turn ? turns.indexOf(turn) : -1, at = ix < 0 ? turns.length : ix, first = turns.findIndex((t) => t.role === 'user' && t.kind !== 'summary'), out: string[] = []
  let left = 15000, skipped = 0, summed = false
  for (let i = Math.min(turns.length, at + 5) - 1; i > at; i--) out.unshift(tell(turns[i], 600, ' (later)'))
  if (ix >= 0) out.unshift(tell(turns[ix], 22000, ' (THE MESSAGE TO EXPLAIN)'))
  for (let i = at - 1; i >= 0; i--) {
    const t = turns[i], mine = t.role === 'user', near = at - i <= (ix < 0 ? 6 : 4), sum = t.kind === 'summary'
    const room = near ? (mine ? 3000 : 4600) : t.n >= since ? 1100 : i === first ? 2400 : sum && !summed ? 6000 : mine ? 420 : 340, text = tell(t, room,
      t.n >= since ? ' (NEW)' : '')
    if (sum) summed = true
    if (!near && i !== first && left - text.length < 0) { skipped++; continue }
    if (skipped && i === first) { out.unshift(`[${skipped} messages in between left out]`); skipped = 0 }
    if (!near) left -= text.length
    out.unshift(text)
  }
  if (skipped) out.unshift(`[${skipped} earlier messages left out]`)
  return withoutSecrets(out.join('\n\n'))
}
