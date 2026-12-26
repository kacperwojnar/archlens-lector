import { settings } from './settings/settings'
import { textsNow } from './texts'
import { COMMON } from './texts/common'

/* Small helpers for text, the same as on the old page. */
export const short = (s: string, n: number): string => (s.length > n ? s.slice(0, n - 1) + '…' : s)
/** Without case and accents, for comparing. */
export const fold = (s: string): string => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0142/g, 'l')
/** Without the marks of Markdown, for one quiet line. */
export const bare = (s: string): string => s.replace(/[*`#>|_]{1,3}/g, '')
export const langName = (lang: string): string => (lang === 'en' ? 'English' : 'Polish')
export const fileName = (s: string, other: string): string =>
  (s.replace(/[^\p{L}\p{N} _.-]+/gu, '').trim().slice(0, 60) || other) + '.md'

const locale = () => (settings.get().lang === 'pl' ? 'pl-PL' : 'en-GB')
/** "2026-12-24" in words. Noon, so that no time zone moves it to another day. */
export const dateOf = (day: string, how: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string =>
  new Date(day + 'T12:00').toLocaleDateString(locale(), how)
export function clock(iso?: string): string {
  const at = Date.parse(iso ?? '')
  return at ? new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) : ''
}
/** "Dzisiaj", "Wczoraj", or nothing. */
export function nearDay(day: string, now = new Date()): string {
  const t = textsNow(COMMON), on = new Date(day + 'T12:00').toDateString(), before = new Date(now)
  before.setDate(before.getDate() - 1)
  return on === now.toDateString() ? t.today : on === before.toDateString() ? t.yesterday : ''
}

/** Recognisable keys and passwords are taken out before anything goes to a model (docs/security.md). */
export const withoutSecrets = (s: string): string => s
  .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '<secret>')
  .replace(new RegExp('\\b(?:sk-[\\w-]{16,}|gh[pousr]_\\w{20,}|github_pat_\\w{20,}|glpat-[\\w-]{16,}|xox[abprs]-[\\w-]{10,}|AKIA[0-9A-Z]{16}|'
    + 'AIza[\\w-]{30,}|npm_\\w{30,}|eyJ[\\w-]{10,}\\.[\\w-]{10,}\\.[\\w-]{5,})', 'g'), '<secret>')
  .replace(/\b(Bearer\s+)[\w.~+/-]{16,}=*/gi, '$1<secret>')
  .replace(/((?:api[_-]?key|access[_-]?key|token|secret|password|passwd|pwd|hasło)["']?\s*[:=]\s*["']?)(?=[^\s"',;]*\d)[^\s"',;<]{8,}/gi, '$1<secret>')
  .replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:)[^\s@/]+@/gi, '$1<secret>@')

/** One line of an answer as an object. A model sometimes ends a good line with a comma, or with a bracket too many or too few;
 *  such a line is still good. null when it cannot be read. */
export function lineOf(line: string): Record<string, unknown> | null {
  let s = line.trim()
  if (!s.startsWith('{')) return null
  const read = () => { try { return JSON.parse(s) as Record<string, unknown> } catch { return null } }
  for (let round = 0; round < 5; round++) {
    const good = read()
    if (good) return good
    const open: string[] = []
    let inText = false, end = -1
    for (let i = 0; i < s.length && end < 0; i++) {
      const c = s[i]
      if (inText) { if (c === '\\') i++; else if (c === '"') inText = false }
      else if (c === '"') inText = true
      else if (c === '{' || c === '[') open.push(c === '{' ? '}' : ']')
      else if (c === '}' || c === ']') { if (open.pop() !== c) return null; if (!open.length) end = i }
    }
    if (end < 0) { if (inText || open.length > 2) return null; s = s.replace(/,+$/, '') + open.reverse().join('') }
    else s = /^[\s,}\]]*$/.test(s.slice(end + 1)) ? s.slice(0, end + 1) : s.slice(0, end) + s.slice(end + 1)
  }
  return null
}
