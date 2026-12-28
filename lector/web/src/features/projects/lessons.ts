import { lessons } from '../../shared/lesson/ports'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { note } from '../../shared/ui/toast'
import { objectIn, tracePrompt } from './ask'
import { ask } from './store'
import { PROJECTS } from './texts'
import type { Area, Changes, Entry, Project } from './types'

/* Lessons from the code of a project: an area, a file, a change, or one request on its way through several files. Here only the code is chosen. */
const MOST = 60_000 // letters of code in one lesson
const head = (path: string, from = 0) => `// File: ${path}${from ? ` (from line ${from + 1})` : ''}\n`
function together(p: Project, files: string[], part: (lines: string[], path: string) => { from: number; most: number }): string {
  let out = ''
  for (const f of files) {
    const text = p.files?.get(f)
    if (text == null) continue
    const lines = text.split('\n'), { from, most } = part(lines, f), block = `${head(f, from)}${lines.slice(from, from + most).join('\n')}\n`
    if (out.length + block.length > MOST) break
    out += block
  }
  return out
}
export function areaLesson(p: Project, a: Area, mode: 'skim' | 'line'): void {
  lessons.code({ source: together(p, a.files, () => ({ from: 0, most: 600 })), focus: `${a.name}: ${a.role}`, title: a.name, mode, projectId: p.saved.id })
}
export function fileLesson(p: Project, path: string, mode: 'skim' | 'line'): void {
  lessons.code({ source: together(p, [path], () => ({ from: 0, most: 700 })), title: path.split('/').pop(), mode, projectId: p.saved.id })
}
export function changeLesson(p: Project, c: Changes): void {
  if (c.material) lessons.code({ source: c.material, focus: c.brief?.goal || c.summary || '', title: `Change: ${c.title || c.label || p.saved.name}`, projectId: p.saved.id })
}
/** Follows one request: the way that archlens has found, or the files that a model picks from the outline. */
export async function traceLesson(p: Project, e: Entry): Promise<void> {
  const t = textsNow(PROJECTS), { files } = p
  if (!files) { note(t.addAgain); return }
  let list = e.trace ?? [], story = e.story ?? ''
  note(list.length ? t.follows : t.findsWay)
  if (!list.length) {
    try {
      const o = objectIn(await ask(tracePrompt(e, p.outline, settings.get().lang), 'ask'))
      list = Array.isArray(o?.files) ? o.files.filter((f): f is string => typeof f === 'string') : []
      story = typeof o?.story === 'string' ? o.story : ''
    } catch (err) { note(t.noTrace(why(err))); return }
  }
  const way = [...new Set([e.file, ...list])].filter((f) => files.has(f)).slice(0, 8)
  if (!way.length) { note(t.noWay); return }
  const source = together(p, way, (lines, f) => ({ from: f === e.file && lines.length > 500 ? Math.max(0, e.line - 150) : 0, most: 500 }))
  lessons.code({ source, focus: `Follow ${e.name} end to end, through all these files. Main character: ${story || e.name}`, title: `Trace: ${e.name}`, projectId: p.saved.id })
}
