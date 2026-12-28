import { useEffect, useState } from 'react'
import { cardDue, fsrs } from 'lector:slides'
import { go } from '../../shared/navigation'
import { settings } from '../../shared/settings/settings'
import { useTexts, textsNow } from '../../shared/texts'
import { allTrees } from '../../shared/trees'
import { Icon } from '../../shared/ui/Icon'
import { hush } from '../../shared/voice'
import type { Lesson, LessonNode, Slide } from '../../shared/lesson/types'
import { openLesson } from './actions'
import { asked, question, reply } from './coach'
import { COACH } from './coach-texts'
import { CoachView } from './CoachView'
import { loadLesson, saveLesson } from './keep'
import { hold, openNode } from './player'

const DAY = 864e5, MOST = 40, LESSONS_MOST = 12, TRIES = 2
interface Item { t: Lesson; n: LessonNode; s: Slide }
function whenText(at: number): string {
  const t = textsNow(COACH), days = Math.round((at - Date.now()) / DAY)
  if (days <= 0) return t.today
  return days === 1 ? t.tomorrow : t.inDays(days, new Date(at).toLocaleDateString(settings.get().lang === 'pl' ? 'pl-PL' : 'en-GB', { day: 'numeric', month: 'short' }))
}
/** Questions of every lesson whose time has come. What was missed comes back until it is recalled. */
async function review(tell: (s: string) => void, gone: () => boolean): Promise<void> {
  const t = textsNow(COACH), now = Date.now(), all: Item[] = []
  tell(t.looks)
  const list = (await allTrees()).filter((x) => !x.chat && Array.isArray(x.dues) && (x.dues as unknown[]).some((d) => Number(d) <= now)).slice(0, LESSONS_MOST)
  for (const x of list) {
    const lesson = await loadLesson(x.id)
    if (lesson) for (const n of Object.values(lesson.nodes)) for (const s of n.slides) if (s.check && cardDue(s, n) <= now) all.push({ t: lesson, n, s })
  }
  if (gone()) return
  const queue = all.sort((a, b) => cardDue(a.s, a.n) - cardDue(b.s, b.n)).slice(0, MOST), tries = new Map<Slide, number>(), seen = new Set<Slide>()
  let done = 0, total = queue.length, missed = 0
  if (!total) { tell(t.none); return }
  for (let it = queue.shift(); it; it = queue.shift()) {
    tell(`${done + 1} / ${total} · ${it.t.topic} › ${it.n.title}`)
    const r = await question({ mode: 'review', q: it.s.check!.q, a: it.s.check!.a, tree: it.t }), { n, s } = it
    if (gone() || r.action === 'cancel') return
    if (r.action === 'open') { await openLesson(it.t.id); openNode(n.id, Math.max(0, n.slides.indexOf(s))); return }
    if (r.rating) {
      s.srs = fsrs(s.srs, r.rating, Date.now())
      seen.add(s)
      saveLesson(it.t)
      const before = tries.get(s) ?? 0
      if (r.rating === 1) { missed++; if (before < TRIES) { tries.set(s, before + 1); queue.push(it); total++ } }
    }
    done++
  }
  const next = [...seen].map((s) => s.srs!.due).filter((d) => d > Date.now() + 6e4).sort((a, b) => a - b).at(0)
  tell(t.finished(done) + (missed ? t.relearn(missed) : '') + (next ? t.nextTime(whenText(next)) : '.'))
}

export function ReviewPage() {
  const t = useTexts(COACH), [says, setSays] = useState(t.looks)
  useEffect(() => {
    let gone = false
    hold()
    void review((s) => { if (!gone) setSays(s) }, () => gone)
    return () => { gone = true; hush(); if (asked.get()?.mode === 'review') reply({ action: 'cancel' }) }
  }, [])
  return (
    <section className="treev" id="reviewView">
      <div className="treehead"><button type="button" className="q backB" title={`${t.back} (Esc)`} aria-label={t.back} onClick={() => go({ v: 'trees' })}><Icon name="back" /></button><b>{t.review}</b><span id="rvInfo" role="status">{says}</span></div>
      <div id="rvBox"><CoachView /></div>
    </section>
  )
}
