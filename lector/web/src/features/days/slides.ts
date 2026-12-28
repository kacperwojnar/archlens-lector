import type { From, Material } from '../../shared/lesson/types'
import { lessons } from '../../shared/lesson/ports'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { allTrees } from '../../shared/trees'
import { note } from '../../shared/ui/toast'
import { dateOf, withoutSecrets } from '../../shared/words'
import { notesOf } from './notes'
import { days, get, mapNow, type DaysState } from './store'
import { DAYS } from './texts'
import type { DayMap, Material as DayText } from './types'

const PART = 26_000 // letters that are read at once

/** Everything that was said on a day, as the lessons want it. */
export async function dayMaterial(day: string, map: DayMap | null): Promise<Material | null> {
  const got = await get<DayText>(`api/day/text?on=${day}`)
  if (!got.text) return null
  const by: Record<string, number> = {}, title = dateOf(day)
  for (const t of got.talks) by[t.source] = (by[t.source] ?? 0) + (t.turns || 1)
  const src = Object.keys(by).sort((a, b) => by[b] - by[a]).at(0) ?? 'claude', text = withoutSecrets(got.text)
  const from: From = { src: 'day', id: day, tree: '', node: '', at: null, q: '', parent: '', turn: '', whole: 1, title }
  return {
    day, tree: null, src, topic: false, title, q: '', asked: '', says: Array.from({ length: Math.ceil(text.length / PART) }, (_, i) => ({ n: i + 1, text: text.slice(i * PART, (i + 1) * PART) })),
    told: map ? notesOf(map, day) : '', turns: 21, whole: true, turn: '', of: '', parent: '', key: `day|${day}`, facts: null, from,
  }
}
/** The whole day as slides with a voice. The same day is told once, and opened again. */
export async function daySlides(s: DaysState, map: DayMap | null): Promise<void> {
  const old = (await allTrees()).find((x) => { const f = x.from as Partial<From> | undefined; return f?.src === 'day' && f.id === s.on })
  if (old) { await lessons.open(old.id); return }
  try {
    const o = await dayMaterial(s.on, map)
    if (o) lessons.fromMaterial(o); else note(textsNow(DAYS).empty)
  } catch (e) { note(why(e)) }
}
export const dayAgain = (day: string): Promise<Material | null> => dayMaterial(day, days.get().on === day ? mapNow(days.get()) : null).catch(() => null)
