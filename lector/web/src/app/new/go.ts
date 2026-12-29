import { nwKind, tkParse } from 'lector:new'
import { Aim } from '../../shared/engines'
import { lessons } from '../../shared/lesson/ports'
import { textsNow } from '../../shared/texts'
import { note } from '../../shared/ui/toast'
import { short } from '../../shared/words'
import { pasteTalk, type Turn } from '../../features/conversations'
import { asksBefore, digInto, explain, lesson, makeSlides, whenRead } from '../../features/explain'
import { about, aboutOf, guessNow, pick, type About } from './about'
import { NEW } from './texts'

/* What was pasted or typed becomes a conversation like any other, and its first explanation begins at once. */
export type Way = '' | 'lesson' | 'dig' | 'slides' | 'keep' | 'real' | 'short'
export const MOST = 60_000 // letters
const one = (role: Turn['role'], text: string): Turn[] => [{ id: 't0', n: 0, role, text, tools: [] } as Turn]
const titleOf = (q: string) => short(q.split('\n')[0].replace(/[:;,\s]+$/, '') || q, 90)
const nameOfCode = (source: string): string => {
  const files = [...source.matchAll(/^\/\/ File: (.+)$/gm)].map((m) => m[1].trim()), first = (source.split('\n').find((l) => l.trim()) ?? '').trim()
  return files.length ? files.slice(0, 3).join(', ') + (files.length > 3 ? ' …' : '') : short(first, 50)
}

export function askTopic(q: string, home: About | null, way: Way = ''): void {
  if (way === 'slides' && !home) { asksBefore(q); return }
  pasteTalk(one('user', q), { title: titleOf(q), kind: 'topic', about: home })
  whenRead(() => {
    if (way === 'slides') makeSlides({ whole: true })
    else if (way === 'dig') digInto(q)
    else if (way === 'lesson') lesson({ q })
    else if (way === 'short') explain({ q })
    else explain({ q, topic: true, ...(way ? { want: way } : {}) })
  })
}
/** false when there is nothing to begin with. */
export async function begin(text: string, way: Way): Promise<boolean> {
  const s = text.trim(), kind = nwKind(s)
  if (!kind || s.length > MOST) return false
  if (kind === 'topic' && !aboutOf(s, about.get())) await guessNow(s)
  const home = aboutOf(s, about.get()), want = way === 'real' || way === 'keep' ? way : (kind === 'reply' || kind === 'topic') && Aim.read(s).want === 'keep' ? 'keep' : ''
  pick(null)
  if (kind === 'topic') { askTopic(s, home, want || way); return true }
  if (kind === 'diff') { lessons.code({ source: s, mode: 'diff' }); return true }
  if (kind === 'code') pasteTalk(one('assistant', `\`\`\`\n${s}\n\`\`\``), { title: nameOfCode(s), kind, about: home })
  else pasteTalk(tkParse(s) as unknown as Turn[], { about: home })
  whenRead(() => {
    const whole = kind === 'talk' && tkParse(s).length > 1
    explain({ ...(whole ? { whole: true } : { turn: undefined }), ...(want && (want === 'real' || !whole) ? { want } : {}) })
  })
  return true
}

/** Files that were dropped here, one after another in the field. */
export async function readFiles(files: File[], had: string): Promise<string> {
  const t = textsNow(NEW)
  let out = had
  for (const f of files) {
    if (f.size > 400_000) { note(t.tooBig(f.name)); continue }
    const text = await f.text().catch(() => '')
    if (text.includes('\u0000')) { note(t.binary(f.name)); continue }
    out += `${out && !out.endsWith('\n') ? '\n' : ''}${nwKind(text) === 'diff' ? '' : `// File: ${f.name}\n`}${text.replace(/\s+$/, '')}\n`
  }
  return out
}
