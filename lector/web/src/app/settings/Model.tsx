import { useEffect, useRef, useState } from 'react'
import { NAMES, useHost } from '../../shared/api'
import { choose, useSettings, type Provider } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { allTrees } from '../../shared/trees'
import { Button, Choice } from '../../shared/ui/controls'
import { Row } from '../../shared/ui/Row'
import { APP } from '../texts'
import { rowOf } from '../trees/rows'
import { saysOf, sendCode, signIn, signing } from './sign'
import { SETS } from './texts'

const BOTH: Provider[] = ['claude', 'cursor']
/** claude-opus-5-1 is Opus 5.1. */
const called = (m = '') => { const x = /^claude-(\w+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(m); return x ? `${x[1][0].toUpperCase()}${x[1].slice(1)} ${x[2]}${x[3] ? `.${x[3]}` : ''}` : m }
const short = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))

function Sign() {
  const t = useTexts(SETS), now = useStore(signing), code = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null), on = !!now
  useEffect(() => { if (on) box.current?.scrollIntoView({ block: 'center' }) }, [on])
  if (!now) return null
  const send = (e: React.FormEvent) => { e.preventDefault(); const f = code.current; if (f) void sendCode(f.value).then((ok) => { if (ok) f.value = '' }) }
  const url = /^https:\/\//.test(now.step.url ?? '') ? now.step.url : undefined
  return (
    <div className="signin" id="signBox" ref={box} role="status">
      <p id="signText">{saysOf(now.step)}</p>{url && <p><a id="signLink" href={url} target="_blank" rel="noopener">{t.openSign}</a></p>}
      {now.step.needsCode && <form id="signCode" onSubmit={send}><input id="signCodeIn" ref={code} autoComplete="off" placeholder={t.pasteCode} aria-label={t.pasteCode} /><button className="btn">{t.sendCode}</button></form>}
    </div>
  )
}

interface Used { inputTokens?: number; outputTokens?: number; cost?: number }
/** What was explained, and what it took. */
function Usage() {
  const t = useTexts(SETS), app = useTexts(APP), here = useHost(), [open, setOpen] = useState(false), [count, setCount] = useState<[number, number] | null>(null), [took,
    setTook] = useState<string[]>([])
  useEffect(() => {
    let gone = false
    void allTrees().then((all) => {
      const day = new Date().setHours(0, 0, 0, 0), month = new Date(new Date(day).setDate(1)).getTime(),
        at = all.flatMap((d) => rowOf(d).shape).filter((n) => n[6] !== 0).map((n) => Number(n[5]) || 0).filter((x) => x >= month)
      if (!gone) setCount([at.filter((x) => x >= day).length, at.length])
    })
    return () => { gone = true }
  }, [])
  useEffect(() => {
    const local = here?.local
    if (!open || !local) return
    let gone = false
    const line = (x: Used = {}) => short((x.inputTokens || 0) + (x.outputTokens || 0)) + (x.cost ? ` ($${x.cost.toFixed(2)})` : '')
    void Promise.all(BOTH.map((p) => local.get<{ today?: Used; month?: Used }>(`api/usage?provider=${p}`).then((u) => t.tokens(NAMES[p], line(u.today), line(u.month)),
      () => ''))).then((all) => { if (!gone) setTook(all.filter(Boolean)) })
    return () => { gone = true }
  }, [open, here, t])
  return (
    <>
      <Row title={t.sUse} about={count ? t.used(...count) : t.counts}><Button onClick={() => setOpen(!open)}>{open ? t.less1 : t.details}</Button></Row>
      {open && <div className="st-use">{here?.local ? took.map((x) => <p key={x}>{x}</p>) : <p>{app.byClaude}</p>}</div>}
    </>
  )
}

/** Whose plan pays, which model answers, and the accounts. */
export function Model() {
  const t = useTexts(SETS), app = useTexts(APP), { plan, quality, tell } = useSettings(), here = useHost(), local = !!here?.local, m = here?.config?.models ?? {},
    cursor = here?.config?.providers?.cursor?.label ?? ''
  const on = BOTH.filter((p) => here?.ready(p)),
    says = local ? `${BOTH.map((p) => `${NAMES[p]}: ${here?.ready(p) ? app.on : app.off}`).join('. ')}.` : here?.mode === 'claude' ? app.byClaude : app.noModel
  const names = { quick: called(m.quick) || 'Haiku', standard: called(m.standard) || 'Sonnet', best: called(m.best) || 'Opus' }, brief = ['aim', 'quick', 'real',
    'show'].includes(String(tell))
  const about = plan === 'cursor' ? t.oneModel(cursor) : quality === 'auto' && brief ? t.shortFirst(names.standard, names.best) : app[`quality_${quality}`]
  return (
    <section className="st-sec">
      <h2>{app.model}</h2>
      {local && <Row title={app.plan} about={app[`plan_${plan}`]} wide><Choice label={app.plan} now={plan} options={[['talk', app.planTalk], ['claude', 'Claude'], ['cursor',
        'Cursor']]} onChoose={(v) => choose('plan', v)} /></Row>}
      <Row title={app.quality} about={about} wide><Choice label={app.quality} now={quality} options={[['fast', app.fast], ['auto', app.auto], ['best',
        app.best]]} onChoose={(v) => choose('quality', v)} /></Row>
      <Row title={app.accounts} about={says}>
        {local && on.length < 2 && <div className="st-ctl wrap">{BOTH.filter((p) => !on.includes(p)).map((p) => <Button key={p} look={on.length ? 'sm' : 'btn'} onClick={() => void signIn(p)}>{p === 'claude' ? t.connect_claude : t.connect_cursor}</Button>)}</div>}
      </Row>
      <Sign />
      {here && here.mode !== 'none' && <Usage />}
    </section>
  )
}
