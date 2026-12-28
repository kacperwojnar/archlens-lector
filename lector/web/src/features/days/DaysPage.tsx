import { useEffect } from 'react'
import { go } from '../../shared/navigation'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { dateOf, nearDay } from '../../shared/words'
import { DayHead } from './DayHead'
import { DayMapView } from './DayMapView'
import { DayTalks } from './DayTalks'
import { days, followDays, mapNow, showDay } from './store'
import { DAYS } from './texts'
import type { DayRow } from './types'
import './days.css'

function DayButton({ row, now }: { row: DayRow; now: boolean }) {
  const t = useTexts(DAYS), all = t.talks(row.talks)
  return (
    <button type="button" className={row.made ? 'dy-day made' : 'dy-day'} data-day={row.day} aria-current={now || undefined} onClick={() => go({ v: 'days', d: row.day })}>
      <span><b>{Number(row.day.slice(8))}</b><i>{dateOf(row.day, { weekday: 'short' })}</i></span>
      <span>
        <b>{row.title || nearDay(row.day) || row.projects.slice(0, 2).join(', ') || all}</b>
        <small>{[all, row.projects.slice(0, 3).join(', ')].filter(Boolean).join(' · ')}</small>
      </span>
    </button>
  )
}

function DayList({ rows, on }: { rows: DayRow[]; on: string }) {
  const t = useTexts(COMMON), month = (r?: DayRow) => (r ? dateOf(r.day, { month: 'long', year: 'numeric' }) : '')
  return (
    <nav className="dy-days" aria-label={t.days}>
      {rows.flatMap((row, i) => [
        ...(month(row) !== month(rows[i - 1]) ? [<h3 key={month(row)}>{month(row)}</h3>] : []),
        <DayButton key={row.day} row={row} now={row.day === on} />,
      ])}
    </nav>
  )
}

/** The days: what was worked on each day in all conversations, and one day as a map of thoughts. */
export function DaysPage({ day }: { day: string }) {
  const s = useStore(days), t = useTexts(DAYS), common = useTexts(COMMON)
  useEffect(followDays, [])
  useEffect(() => showDay(day), [day])

  if (!s.rows.length) {
    return (
      <section className="page" id="daysView">
        <h1 className="pg-h">{common.days}</h1>
        <p className="pg-none">{s.left ? t.left(s.left) : s.got ? t.none : t.looking}</p>
      </section>
    )
  }
  const map = mapNow(s), asMap = !!map && s.face === 'map'
  return (
    <section className={asMap ? 'page days asmap' : 'page days'} id="daysView">
      <DayList rows={s.rows} on={s.on} />
      <div className="dy-main" id="dyMain">
        <DayHead s={s} map={map} />
        {asMap ? <DayMapView map={map} s={s} /> : <DayTalks view={s.day} />}
      </div>
    </section>
  )
}
