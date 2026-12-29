import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { BR, br, brLen, type Point } from 'lector:texts'
import { useKeys } from '../../../shared/keys'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { Icon } from '../../../shared/ui/Icon'
import { Write } from '../../../shared/ui/Write'
import { short } from '../../../shared/words'
import { before, begin, closeBefore, editPlan, inOwnWords, makePlan, neverAsk, settle, topicOf, type Before } from './brief'

const ROWS = ['who', 'goal', 'kind', 'len'] as const
function Choices({ now }: { now: Before }) {
  const told = useRef('') // the plan is made once for the same words
  return (
    <div className="br-l">
      {ROWS.map((k) => {
        const own = now.b[k], auto = own || k === 'len' ? '' : now.got[k]
        return (
          <div key={k} className="br-r"><h3>{br(k)}</h3>
            <div className="br-c" role="group" aria-label={br(k)}>
              {BR[k].map((v) => <button key={v} type="button" className={v === auto ? 'auto' : undefined} aria-pressed={v === own} title={v === auto ? br('picked') : undefined} onClick={() => settle(k, v)}>{k === 'len' ? brLen(v) : br(v)}</button>)}
            </div>
          </div>
        )
      })}
      <label className="br-r"><h3>{br('own')}</h3>
        <Write k="own" label={br('own')} hint={br('ownP')} most={400} text={now.b.own ?? ''} onText={inOwnWords}
          onDone={(words) => { if (!now.touched && words !== told.current) { told.current = words; void makePlan() } }} />
      </label>
      <p className="br-n">{br('auto')}</p>
    </div>
  )
}

function Line({ x, i, last }: { x: Point; i: number; last: boolean }) {
  const field = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const f = field.current
    if (!f) return
    const fit = () => { f.style.height = 'auto'; f.style.height = `${f.scrollHeight}px` }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [x.t])
  const move = (by: number) => editPlan((plan) => { const next = plan.filter((y) => y !== x); next.splice(i + by, 0, x); return next })
  return (
    <li className={x.main ? 'main' : undefined}>
      <textarea ref={field} rows={1} value={x.t} aria-label={`${br('plan')} ${i + 1}`} onChange={(e) => editPlan((plan) => plan.map((y) => (y === x ? { ...x, t: e.target.value } : y)))}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
      <span className="br-a">
        <button type="button" className="q" title={br('mainT')} aria-label={br('main')} aria-pressed={!!x.main} onClick={() => editPlan((plan) => plan.map((y) => (y === x ? { ...x, main: !x.main } : y)))}><i className="star" /></button>
        <button type="button" className="q" title={br('up')} aria-label={br('up')} disabled={!i} onClick={() => move(-1)}>↑</button>
        <button type="button" className="q" title={br('down')} aria-label={br('down')} disabled={last} onClick={() => move(1)}>↓</button>
        <button type="button" className="q" title={br('out')} aria-label={br('out')} onClick={() => editPlan((plan) => plan.filter((y) => y !== x))}><Icon name="close" /></button>
      </span>
    </li>
  )
}
function Plan({ now }: { now: Before }) {
  const [more, setMore] = useState(''), field = useRef<HTMLTextAreaElement>(null), { plan, busy, failed } = now
  const add = (e: FormEvent) => {
    e.preventDefault()
    const t = more.trim()
    if (t) { editPlan((was) => [...was, { t }]); setMore('') }
    field.current?.focus()
  }
  return (
    <div className="br-p">
      <div className="br-ph"><h3>{br('plan')}</h3><p>{br(busy ? 'planning' : failed ? 'noPlan' : 'planS')}</p></div>
      <ol>
        {plan.map((x, i) => <Line key={i} x={x} i={i} last={i === plan.length - 1} />)}
        {busy && Array.from({ length: Math.max(1, 5 - plan.length) }, (_, i) => <li key={`wait${i}`} className="gb" />)}
      </ol>
      {!busy && <form className="br-add" onSubmit={add}><Write id="brAdd" field={field} lines={1} most={160} label={br('add')} hint={br('addP')} text={more} onText={setMore} /><button className="sm">{br('add')}</button></form>}
      {!busy && (failed || now.touched) && <button type="button" className="tk-link" onClick={() => void makePlan()}>{br(failed ? 'retry' : 'redo')}</button>}
    </div>
  )
}

function Box({ now }: { now: Before }) {
  const box = useRef<HTMLDialogElement>(null), start = useRef<HTMLButtonElement>(null), ready = now.plan.length > 0 && !now.busy
  useEffect(() => { box.current?.showModal(); box.current?.scrollTo(0, 0); start.current?.focus({ preventScroll: true }) }, [])
  /* the keys of the page under it do nothing now */
  useKeys((e) => { if (e.key === 'Escape') { closeBefore(); return true } return !['Tab', 'Enter', ' '].includes(e.key) })
  return (
    <dialog className="br" id="brBox" ref={box} aria-label={br('before')} onClose={closeBefore} onClick={(e) => { if (e.target === box.current) closeBefore() }}>
      <div className="br-h">
        <div><p>{br(now.o.node ? 'change' : 'before')}</p><h2>{short(topicOf(now), 110)}</h2></div>
        <button type="button" className="q" title={br('shut')} aria-label={br('shut')} onClick={closeBefore}><Icon name="close" /></button>
      </div>
      <Choices now={now} />
      <Plan now={now} />
      <div className="br-f">
        <button type="button" ref={start} className={ready ? 'sm br-now' : 'btn br-now'} title={br('nowT')} onClick={() => begin(false)}>{br('now')}</button>
        {ready && <button type="button" className="btn br-go" onClick={() => begin(true)}>{br(now.o.slides ? 'goS' : 'go')}</button>}
        {!now.o.node && <button type="button" className="tk-link" title={br('neverT')} onClick={neverAsk}>{br('never')}</button>}
      </div>
    </dialog>
  )
}
/** Whom a lesson is for, what for, and its plan. */
export function BeforeLesson() {
  const now = useStore(before)
  useSettings()
  return now && <Box key={topicOf(now)} now={now} />
}
