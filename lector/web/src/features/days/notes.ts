import { textsNow } from '../../shared/texts'
import { clock, dateOf } from '../../shared/words'
import { PARTS } from './parts'
import { DAYS, kindOf } from './texts'
import type { DayMap, Talk } from './types'

/** "09:10–11:40" of a conversation. */
export function spanOf(talk: Talk): string {
  if (talk.rough) return textsNow(DAYS).rough
  const from = clock(talk.from), to = clock(talk.to)
  return from && to && to !== from ? `${from}–${to}` : from
}

/** The map as Markdown, to keep beside the code. */
export function notesOf(map: DayMap, day: string): string {
  const t = textsNow(DAYS), name = (id: string) => map.thoughts.find((x) => x.id === id)?.h ?? ''
  const md = [`# ${map.title || dateOf(day)}`, '', dateOf(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), '', map.gist, '']
  for (const part of PARTS) {
    const mine = map.thoughts.filter((x) => x.in === part.id)
    if (!mine.length) continue
    md.push(`## ${t[part.id]}`, '')
    for (const x of mine) {
      md.push(`- **${x.h}** (${kindOf(t, x.k)})${x.say ? `: ${x.say}` : ''}`)
      if (x.of) md.push(`  - ${t.of}: ${x.of.map(name).join('; ')}`)
      for (const l of map.links) if (l.a === x.id) md.push(`  - ${t.ties}: ${name(l.b)} (${l.how})`)
    }
    md.push('')
  }
  if (map.next.length) md.push(`## ${t.next}`, '', ...map.next.map((q) => `- ${q}`), '')
  if (map.talks.length) md.push(`## ${t.list}`, '', ...map.talks.map((x) => `- ${[spanOf(x), x.title, x.project].filter(Boolean).join(' · ')}`))
  return md.join('\n') + '\n'
}
