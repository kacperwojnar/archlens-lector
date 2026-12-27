import { lineOf } from '../../../shared/words'

/** The objects of an answer that is still coming. A line with a slip in its brackets is read with care, so it costs neither itself nor
 *  the next one. from: up to where the text has been read already. */
export function objectsIn(s: string, from: number): { out: Record<string, unknown>[]; end: number } {
  const out: Record<string, unknown>[] = []
  let i = from, end = from
  while ((i = s.indexOf('{', i)) >= 0) {
    const at = closing(s, i)
    if (at === 'open') break
    if (at !== 'cut') {
      const whole = parsed(s.slice(i, at + 1))
      if (whole) {
        /* closed too early: the rest of the line still belongs to it */
        const nl = s.indexOf('\n', at), rest = nl < 0 ? '' : s.slice(at + 1, nl), more = /^\s*,\s*"/.test(rest) ? lineOf(s.slice(i, nl)) : null
        out.push(more ?? whole)
        end = i = more ? nl : at + 1
        continue
      }
    }
    const nl = s.indexOf('\n', i)
    if (nl < 0) break
    const mended = lineOf(s.slice(i, nl))
    if (mended) { out.push(mended); end = i = nl } else end = ++i
  }
  return { out, end }
}
/** Where the object that begins at i ends; 'open' while it is still being written, 'cut' when the next line begins inside it. */
function closing(s: string, i: number): number | 'open' | 'cut' {
  let deep = 0, inText = false
  for (let k = i; k < s.length; k++) {
    const c = s[k]
    if (inText) { if (c === '\\') k++; else if (c === '"') inText = false }
    else if (c === '"') inText = true
    else if (c === '{') deep++
    else if (c === '}' && !--deep) return k
    else if (c === '\n' && s[k + 1] === '{') return 'cut'
  }
  return 'open'
}
function parsed(s: string): Record<string, unknown> | null {
  try { return JSON.parse(s) as Record<string, unknown> } catch { return null }
}
