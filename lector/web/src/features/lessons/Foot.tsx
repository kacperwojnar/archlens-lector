import { useEffect, useRef, useState, type FormEvent } from 'react'
import { br, BRKEYS, md, type Aimed } from 'lector:texts'
import { bubble } from '../../shared/bubble/quick'
import { choose, RATES, useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { IconButton } from '../../shared/ui/controls'
import { Icon } from '../../shared/ui/Icon'
import { DropMenu } from '../../shared/ui/Menu'
import { Mic } from '../../shared/ui/Mic'
import { short } from '../../shared/words'
import { origins } from '../../shared/lesson/ports'
import type { Lesson, LessonNode, Slide } from '../../shared/lesson/types'
import { aimed, aimOf, send } from './ask'
import { branch, codeLesson, oneMore, restOfSlides, versionStep } from './make'
import { hold, playFrom, step, toggle } from './player'
import { spans } from './prepare'
import { growing, type Play } from './state'
import { LESSONS } from './texts'

const KINDS: Aimed[] = ['ask', 'piece', 'whole']
/** What the typed line is meant for, and the way back to the version before. */
function Aims({ n, now }: { n: LessonNode; now: Aimed }) {
  const was = n.was?.at(-1), then = n.then?.at(-1), last = n.notes?.at(-1)?.t ?? ''
  return (
    <div className="md" id="slAim">
      <div className="seg" role="group" aria-label={md('what')}>{KINDS.map((k) => <button key={k} type="button" title={md(`${k}T`)} aria-pressed={k === now} onClick={() => { aimed.set(k); document.getElementById('q')?.focus({ preventScroll: true }) }}>{md(k)}</button>)}</div>
      {was && <button type="button" className="tk-link" title={md('prevT', short(was.note, 90))} onClick={() => versionStep(-1)}>{md('prev')}</button>}
      {then && <button type="button" className="tk-link" title={md('nextT', short(last, 90))} onClick={() => versionStep(1)}>{md('next')}</button>}
    </div>
  )
}

/** Which messages a slide tells about, and under the last one what did not fit. */
function Sources({ t, s, end }: { t: Lesson; s: Slide; end: boolean }) {
  const w = useTexts(LESSONS), f = t.from, at = f && f.src !== 'day' ? s.msg ?? [] : [], left = f && end ? t.left ?? [] : [], open = (n: number) => { hold(); if (f) origins.message(f, n) }
  if (!at.length && !left.length) return null
  return (
    <span className="doors" id="slFrom">
      {at.length > 0 && <button type="button" className="up" title={w.fromAbout} onClick={() => open(at[0])}>{(at.length > 1 ? w.fromMany : w.from)(spans(at))}</button>}
      {left.length > 0 && <DropMenu id="slMenu" look="" name={`${w.left} · ${left.length}`} items={left.map((x) => ({ title: x.t, about: x.n.length ? w.leftIn(spans(x.n)) : '', run: () => { if (x.n.length) open(x.n[0]) } }))} />}
    </span>
  )
}

function Doors({ t, n, s, p }: { t: Lesson; n: LessonNode; s: Slide; p: Play }) {
  const w = useTexts(LESSONS), last = p.slide === n.slides.length - 1, whole = !growing.has(n), ways = last && whole ? n.ways ?? {} : {}, go = (q: string) => void branch('question', q)
  if (t.sample) return null
  const deeper = t.mode === 'skim' && t.source && t.at === t.rootId && last && whole, here = Object.values(t.nodes)
  return (
    <span className="doors" id="doors">
      {deeper && <button type="button" onClick={() => codeLesson({ source: t.source, focus: t.focus, title: t.topic, projectId: t.projectId })}>▶ {w.lines}</button>}
      {s.next.map((q) => <button key={q} type="button" className="ask" onClick={() => go(q)}>{q}</button>)}
      {(['on', 'deeper', 'side'] as const).map((k) => { const x = ways[k]; return x && !here.some((y) => y.label === x.q) ? <button key={k} type="button" className="ask br-door" title={x.why} onClick={() => go(x.q)}><i>{br(k)}: </i>{x.q}</button> : null })}
    </span>
  )
}

export function Foot({ t, n, s, p }: { t: Lesson; n: LessonNode; s: Slide | undefined; p: Play }) {
  const w = useTexts(LESSONS), { rate, sound, lang } = useSettings(), field = useRef<HTMLInputElement>(null), box = useRef<HTMLElement>(null), [typed, setTyped] = useState(''), held = useStore(aimed)
  const count = n.slides.length, writes = growing.has(n), on = p.playing && !p.paused, whole = count > 0 && !writes && !t.sample, now = whole ? aimOf(typed, held) : 'ask', holder = now === 'ask' ? w.askHere : md(`${now}P`)
  useEffect(() => () => aimed.set(''), [])
  const ask = (e: FormEvent) => {
    e.preventDefault()
    const f = field.current, at = box.current?.getBoundingClientRect()
    if (!f || !at || !send(f.value, at)) return
    f.value = ''
    setTyped('')
    if (!bubble.get()) f.blur()
  }
  return (
    <footer id="foot" className="wo-foot" ref={box}>
      <div className="wo-ctl">
        <button type="button" className="q" id="prev" title={`${w.prev} (←)`} aria-label={w.prev} disabled={p.slide < 1} onClick={() => step(-1)}><Icon name="last" /></button>
        <button type="button" className="q big" id="play" title={on ? w.pause : w.play} aria-label={on ? w.pause : w.play} disabled={!count && !writes} onClick={toggle}><Icon name={on ? 'pause' : 'play'} /></button>
        <button type="button" className="q" id="next" title={`${w.next} (→)`} aria-label={w.next} disabled={p.slide + 1 >= count} onClick={() => step(1)}><Icon name="next" /></button>
        <div className="wo-seg" id="line">
          {n.slides.map((x, i) => <button key={i} type="button" className={`${i < p.slide ? 'past' : i === p.slide ? 'on' : ''}${x.extra ? ' ex' : ''}`} title={x.title} aria-label={w.slide(i + 1)} aria-current={i === p.slide ? 'step' : undefined} onClick={() => void playFrom(i)} />)}
          {writes && <i />}
        </div>
        <span className="wo-count" id="count">{count ? w.count(Math.min(p.slide + 1, count), count) + (writes ? '+' : '') : '…'}</span>
        <button type="button" className="q rateB" title={w.rate} aria-label={`${w.rate}: ${rate}×`} onClick={() => choose('rate', RATES[(RATES.indexOf(rate) + 1) % RATES.length])}>{String(rate).replace('.', lang === 'pl' ? ',' : '.')}×</button>
        <IconButton icon={sound ? 'sound' : 'mute'} className="soundB" label={`${w.sound} (M)`} onClick={() => choose('sound', !sound)} />
      </div>
      <div className="wo-next">
        {s && <Sources t={t} s={s} end={t.at === t.rootId && p.slide === count - 1 && !writes} />}
        <button type="button" className="ask" data-q="simpler" disabled={p.asking || !s} onClick={() => void oneMore('simpler')}>{w.simpler}</button>
        <button type="button" className="ask" data-q="example" disabled={p.asking || !s} onClick={() => void oneMore('example')}>{w.example}</button>
        {whole && <span className="br-turnbox"><DropMenu id="slTurnMenu" button="slTurn" look="ask" title={br('turnT')} name={`${br('turn')} ▾`} items={BRKEYS.map((k) => ({ title: br(k), about: br(`${k}D`), run: () => restOfSlides(k) }))} /></span>}
        {s && <Doors t={t} n={n} s={s} p={p} />}
      </div>
      {whole && <Aims n={n} now={now} />}
      <form className="wo-ask" id="ask" onSubmit={ask}>
        <input id="q" ref={field} autoComplete="off" placeholder={holder} aria-label={holder} onInput={(e) => setTyped(e.currentTarget.value.trim())} />
        <Mic field={field} id="mic" label={w.dictate} lang={t.lang} before={hold} done={() => field.current?.form?.requestSubmit()} />
        <button className="btn" id="askBtn" disabled={p.asking}>{p.asking ? w.wait : now === 'ask' ? w.ask : md('go')}</button>
      </form>
    </footer>
  )
}
