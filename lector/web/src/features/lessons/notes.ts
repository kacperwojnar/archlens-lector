import { textsNow } from '../../shared/texts'
import { LESSONS } from './texts'
import type { Lesson, LessonNode } from '../../shared/lesson/types'

/** A lesson in Markdown, to keep beside the code: the same as on the old page. */
export function lessonNotes(t: Lesson): string {
  const w = LESSONS[t.lang], page = textsNow(LESSONS), p = t.plan, out: string[] = [`# ${t.topic}`, ''], pl = t.lang === 'pl', list = (name: string, x: string[] | undefined) => { if (x?.length) out.push(`## ${name}`, '', ...x.map((y) => `- ${y}`), '') }
  if (p?.kick) out.push(`**${p.kick}**`, '')
  const goal = p && (p.answer || p.does || p.goal)
  if (goal) out.push(goal, '')
  if (p?.problem) out.push(`**${w.problem}:** ${p.problem}`, '')
  if (p?.trace) out.push(`**${w.trace}:** ${p.trace}`, '')
  list(w.patterns, p?.patterns)
  list(w.terms, p?.terms)
  const walk = (n: LessonNode, d: number) => {
    out.push(`${'#'.repeat(Math.min(6, d + 1))} ${n.title}${n.kind === 'question' && n.label ? ` — ${n.label}` : ''}`, '')
    if (n.mark) out.push(`*${n.mark === 'ok' ? page.ok : page.toRepeat}*`, '')
    if (n.kick) out.push(`**${n.kick}**`, '')
    for (const s of n.slides) {
      out.push(`**${s.title}**`, ...s.points.map((x) => `- ${x}`))
      if (s.code) out.push(s.code0 ? `- ${pl ? 'Kod' : 'Code'}: \`${s.file || w.material}\` ${w.linesOf} ${s.code0}–${s.code0 + s.code.split('\n').length - 1}` : '', '```', s.code, '```')
      out.push('')
    }
    Object.values(t.nodes).filter((k) => k.parent === n.id).sort((a, b) => a.at - b.at).forEach((k) => walk(k, d + 1))
  }
  walk(t.nodes[t.rootId], 1)
  const checks = Object.values(t.nodes).flatMap((n) => n.slides).flatMap((s) => (s.check ? [`- **${s.check.q}**`, `  ${s.check.a}`] : []))
  if (checks.length) out.push(`## ${w.questions}`, '', ...checks, '')
  return out.filter((x, i, all) => !(x === '' && all[i - 1] === '')).join('\n')
}
