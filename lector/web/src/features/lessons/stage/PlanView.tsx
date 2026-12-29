import { useRef, type ReactNode } from 'react'
import { SlideKit } from 'lector:slidekit'
import type { BoardSlide, Lesson, LessonNode } from '../../../shared/lesson/types'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { Composer } from '../../../shared/ui/Write'
import { mendSlides } from '../make'
import { plansOf } from '../direct'
import { leavePlan } from '../player'
import { changed, growing, job, type Play } from '../state'
import { STAGE } from './texts'

/** One slide, small: which tools stand on it, and where. */
function Sketch({ row, lang }: { row: BoardSlide; lang: string }) {
  const pc = (v: number, of: number) => `${(v / of) * 100}%`
  return (
    <span className="pv-stage" aria-hidden="true">
      {row.els.filter((x) => x.at && !SlideKit.free(x)).map((x) => {
        const [c, r, w, h] = x.at!
        return <i key={x.id} className={[`t-${x.tool}`, x.tone].filter(Boolean).join(' ')} title={x.has} style={{ left: pc(c, 12), top: pc(r, 9), width: pc(w, 12), height: pc(h, 9) }}><span>{x.tool === 'title' ? row.title : SlideKit.title(x.tool, lang)}</span></i>
      })}
    </span>
  )
}

/** The plan of the slides: while they are made, and later whenever somebody wants to see all of them at once. What they say about it settles it anew. */
export function PlanView({ t, n, p, says, crumbs }: { t: Lesson; n: LessonNode; p: Play; says: string; crumbs: ReactNode }) {
  const w = useTexts(STAGE), field = useRef<HTMLTextAreaElement>(null), j = useStore(job), own = n.slides.filter((x) => !x.extra)
  const some = n.slides.length > 0, busy = growing.has(n), kick = n.id === t.rootId ? t.plan?.kick : n.kick
  const rows = [...plansOf(n.slides, n.board), ...(busy ? n.board?.slides.slice(own.length) ?? [] : [])]
  const send = (e: React.FormEvent) => {
    e.preventDefault()
    const q = field.current?.value.trim() ?? ''
    if (!q || !field.current) return
    field.current.value = ''
    changed({ plan: false })
    if (j?.replan) j.replan(q); else if (!busy) void mendSlides(q)
  }
  return (
    <section className="slide sg pv" id="planView">
      {crumbs}
      <header>
        <div><p className="tag">{w.plan}</p><h1 id="st">{n.id === t.rootId ? t.topic : n.title}</h1>{kick && <p className="pv-kick">{kick}</p>}</div>
        {p.plan && some && <button type="button" className="btn" id="planGo" onClick={() => leavePlan()}>{p.waiting ? w.watch : w.back}</button>}
      </header>
      {n.board?.thread && <p className="pv-thread"><i>{w.thread}:</i> {n.board.thread}</p>}
      <ol className="pv-list">
        {rows.map((r, i) => (
          <li key={i} className={i < own.length ? 'there' : 'soon'}>
            <button type="button" disabled={i >= own.length} onClick={() => leavePlan(n.slides.indexOf(own[i]))} title={r.why || undefined}>
              <Sketch row={r} lang={t.lang} /><b>{i + 1}. {r.title}</b><span className="s">{r.s}</span>
            </button>
          </li>
        ))}
      </ol>
      {(j?.replan ?? !busy) && !t.sample && <Composer form="planForm" formClass="pv-say" onSend={send} field={field} id="planQ" label={w.say} hint={w.sayP} lines={1}
        onText={(q) => { if (busy && q.trim() && !p.plan) changed({ plan: true }) }} send={<button className="btn">{w.change}</button>} />}
      <p id="cap" role="status">{p.plan && busy && some ? w.holds : says}</p>
    </section>
  )
}
