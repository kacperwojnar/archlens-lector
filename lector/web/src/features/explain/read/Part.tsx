import { useState } from 'react'
import { dw } from 'lector:forms'
import { Stage } from '../../../shared/engines'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { Icon } from '../../../shared/ui/Icon'
import { DropMenu } from '../../../shared/ui/Menu'
import { Missing, RunWords, termsOf, useRun } from '../cards/Card'
import { Form } from '../cards/Form'
import { drop, jobName, retry } from '../cards/make'
import { faceOf, jobsOf, making, stopsOf } from '../cards/nodes'
import { BigPicture, Drawing, picData } from '../cards/Pictures'
import { coded, explained, Paragraphs, Rich } from '../cards/Text'
import { SourceLine } from '../cards/Topics'
import type { DeckCard, DeckNode, Job } from '../cards/types'
import { isWalk, More } from '../cards/Walk'
import { Into } from './Frames'
import { Notes } from './marks'
import { picked, spotName } from './state'
import { Steps } from './Steps'
import { READ } from './texts'
import { toolsOf } from './tools'

/** A case that runs on a stage: its words, and the buttons that lead through it. */
function Run({ n, c }: { n: DeckNode; c: DeckCard }) {
  const x = faceOf(n, c), frames = stopsOf(n).filter((s) => s.id === c.id && s.f), [j, setJ] = useState(0), f = frames.at(j)?.f, { drawn, value } = useRun(f ? j : -1, setJ)
  if (!f || !x.b) return null
  return (
    <>
      <RunWords n={n} c={c} f={f} value={value} />
      <Form b={x.b} drawn={drawn} />
      <p className="df-now" aria-live="polite"><b>{coded(Stage.fill(f.s.title, value))}</b></p>
      <div className="df-steps"><button type="button" className="df-b" aria-label={dw('prevOne')} disabled={!j} onClick={() => setJ(j - 1)}>‹</button><button type="button" className="df-n" disabled={j + 1 >= frames.length} onClick={() => setJ(j + 1)}>{dw('nextOne')}</button><span>{dw('stepOf', j + 1, frames.length)}</span></div>
    </>
  )
}

/** What this part holds, in the form that it needs. */
function Body({ n, c, now, chosen }: { n: DeckNode; c: DeckCard; now: number; chosen: boolean }) {
  const x = faceOf(n, c), { b } = x, terms = termsOf(n), aloud = spotName(c.id, 0)
  if (b?.block === 'run') return <Run n={n} c={c} />
  const say = x.rich ? <Rich text={x.say} /> : x.say && <Paragraphs text={x.say} terms={terms} />
  return (
    <>
      <BigPicture data={picData(c, b)} waits={!!c.inking} />
      {say && <div className="rd-say" data-aloud={aloud}>{say}</div>}
      {b && isWalk(b) ? <Steps id={c.id} b={b} now={now} chosen={chosen} terms={terms} /> : b && b.block !== 'pic' && <div className="rd-form"><Form b={b} /></div>}
      <More text={x.more} />
    </>
  )
}

/** One part: its headline says the thing itself, then comes what shows it. What was asked about it stands under it. */
export function Part({ n, c, no, now, on }: { n: DeckNode; c: DeckCard; no: number; /** the step at which somebody is */ now: number; on: boolean }) {
  useSettings()
  const t = useTexts(READ), x = faceOf(n, c), at = useStore(picked), chosen = at.startsWith(`${c.id}|`), terms = termsOf(n), items = toolsOf(n, c),
    busy = jobsOf(n).some((j) => j.re === c.id && j.how === 'mend' && !j.err)
  const name = spotName(c.id, 0)
  return (
    <section className={`dk-sec ds-card rd-part${c.re ? ' ds-sub' : ''}${on ? ' on' : ''}${c.grows ? ' grows' : ''}`} data-id={c.id} data-stop={name} aria-busy={busy}>
      <header className="rd-h">
        {no > 0 && <span className="rd-n" aria-hidden="true">{no}</span>}
        <div>
          {c.re && <p className="rd-k">{c.own ? <><i>{t.youAsked}</i> {c.own}</> : dw(c.a)}</p>}
          {!c.re && <Into n={n} c={c} />}
          <h2 data-aloud={name}>{explained([x.h], terms)}</h2>
        </div>
        {!c.grows && <div className="rd-tools">
          {items.fast.map((i) => <button key={i.title} type="button" className="rd-t" title={i.about} disabled={busy} onClick={i.run}>{i.title}</button>)}
          <DropMenu look="q" label={t.tools} title={t.tools} name={<Icon name="more" />} items={items.all} />
        </div>}
      </header>
      {busy && <p className="rd-busy">{t.mending}</p>}
      <Body n={n} c={c} now={now} chosen={chosen} />
      <Missing n={n} c={c} />
      <Drawing c={c} />
      <SourceLine n={n} c={c} />
      {c.at && <p className="wo-loc on">{c.at}</p>}
      <Notes n={n} c={c} />
      {c.grows && making.has(n.id) && <p className="dk-soon">{dw('making')}…</p>}
    </section>
  )
}

/** Something was asked for and is being written: it is said where it will stand. */
export function Coming({ n, j }: { n: DeckNode; j: Job }) {
  const t = useTexts(READ)
  return (
    <section className={`dk-sec rd-part rd-coming${j.re ? ' ds-sub' : ''}`} data-id={j.id} data-stop={spotName(j.id, 0)} role="status">
      <p><i>{j.err ? dw('failed') : j.wish ? t.answering : dw('makingA', jobName(j))}</i> {j.wish && <b>{j.wish}</b>}</p>
      {j.err && <p>{j.err}</p>}
      <div>{j.err ? <><button type="button" className="btn" onClick={() => retry(n, j)}>{dw('again')}</button><button type="button" className="sm" onClick={() => drop(n, j)}>{dw('dropIt')}</button></> : <button type="button" className="sm" onClick={() => drop(n, j)}>{dw('cancel')}</button>}</div>
    </section>
  )
}
