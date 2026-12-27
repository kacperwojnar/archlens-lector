import { useEffect, useState } from 'react'
import { openOld } from '../../shared/navigation'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { Button, Choice } from '../../shared/ui/controls'
import { showNotes } from '../../shared/ui/export'
import { Figure } from '../../shared/ui/Figure'
import { Icon } from '../../shared/ui/Icon'
import { Menu } from '../../shared/ui/Menu'
import { clock, dateOf, fileName, nearDay } from '../../shared/words'
import { notesOf } from './notes'
import { dropMap, makeMap, showFace, whoReads, type DaysState, type Job } from './store'
import { DAYS } from './texts'
import type { DayMap, Talk } from './types'

function Busy({ job }: { job: Job }) {
  const t = useTexts(DAYS), [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const tick = () => setSeconds(Math.round((Date.now() - job.startedAt) / 1000)), timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [job.startedAt])
  return (
    <div className="dy-bar">
      <span id="dyBusy" role="status">{job.on === 'write' ? t.writes(job.who, seconds) : t.reads(job.who, seconds)}</span>
      <Button onClick={job.stop}>{t.stop}</Button>
    </div>
  )
}

/** What can be made of the day now: nothing yet, a first map, or a newer one. */
function Offer({ s, map, said }: { s: DaysState; map: DayMap | null; said: Talk[] }) {
  const t = useTexts(DAYS)
  if (!said.length) return null
  if (map) return s.day?.news ? <div className="dy-bar"><span>{t.news(s.day.news)}</span><Button onClick={() => void makeMap()}>{t.again}</Button></div> : null
  return (
    <div className="dy-call">
      <Figure name="knot" size={104} />
      <p>{t.makeAbout(whoReads(said), said.length)}</p>
      <Button look="btn" onClick={() => void makeMap()}>{t.make}</Button>
    </div>
  )
}

export function DayHead({ s, map }: { s: DaysState; map: DayMap | null }) {
  const t = useTexts(DAYS), common = useTexts(COMMON), near = nearDay(s.on), row = s.rows.find((r) => r.day === s.on)
  const talks = s.day?.talks ?? [], said = talks.filter((x) => x.turns && !x.gone), busy = s.job?.day === s.on ? s.job : null
  const facts = [t.talks(row?.talks || talks.length), row?.from && `${clock(row.from)}–${clock(row.to)}`, s.left ? t.left(s.left) : '']
  return (
    <div className="dy-head">
      <div className="pg-top">
        <div className="dy-t">
          <h1 className="pg-h">{near && `${near}, `}{dateOf(s.on)}</h1>
          <p>{facts.filter(Boolean).join(' · ')}</p>
        </div>
        {map && !busy && <Choice label={common.show} now={s.face} options={[['map', t.map], ['talks', t.list]]} onChoose={showFace} />}
        {map && !busy && (
          <Menu label={common.more} items={[
            { title: common.notes, about: `${t.map} · Markdown`, run: () => showNotes(notesOf(map, s.on), fileName(`${s.on} ${map.title}`, t.fileName)) },
            ...(said.length ? [{ title: t.again, about: t.makeAbout(whoReads(said), said.length), run: () => void makeMap() }] : []),
            { title: t.drop, about: dateOf(s.on), run: () => void dropMap(), danger: true },
          ]} />
        )}
        {said.length > 0 && !busy && <Button title={t.slidesAbout} onClick={() => openOld({ v: 'days', d: s.on })}><Icon name="play" />{t.slides}</Button>}
      </div>
      {map?.gist && <p className="dy-gist">{map.gist}</p>}
      {busy ? <Busy job={busy} /> : <Offer s={s} map={map} said={said} />}
      {s.err && <p className="dy-err" role="alert">{s.err}</p>}
      {map && !busy && s.face === 'map' && !!map.out && <p className="dy-out">{t.out(map.out)}</p>}
    </div>
  )
}
