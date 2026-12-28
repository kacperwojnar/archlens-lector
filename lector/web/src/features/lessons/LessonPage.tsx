import { useEffect, useRef, type ReactNode } from 'react'
import { providerFor, NAMES, useHost } from '../../shared/api'
import { useNow } from '../../shared/clock'
import { openBubble } from '../../shared/bubble/quick'
import { Quick } from '../../shared/bubble/Quick'
import { closeBubble, bubble } from '../../shared/bubble/quick'
import { useKeys } from '../../shared/keys'
import { choose, settings, useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { Choice, IconButton } from '../../shared/ui/controls'
import { showNotes } from '../../shared/ui/export'
import { Icon } from '../../shared/ui/Icon'
import { Menu } from '../../shared/ui/Menu'
import { note } from '../../shared/ui/toast'
import { fileName, short } from '../../shared/words'
import { origins } from '../../shared/lesson/ports'
import { CREW } from '../../shared/lesson/texts'
import type { Lesson, LessonNode, Slide } from '../../shared/lesson/types'
import { close, openMap, removeBranch, removeLesson, returnTo } from './actions'
import { askAloud, atSlide } from './ask'
import { asked } from './coach'
import { CoachView } from './CoachView'
import { Foot } from './Foot'
import { full, setFull, useFull } from './full'
import { LessonMap } from './LessonMap'
import { codeLesson, stopJob } from './make'
import { lessonNotes } from './notes'
import { goUp, hold, openNode, step, toggle } from './player'
import { again } from './prepare'
import { inkVars, Message, SlideView } from './SlideView'
import { changed, growing, job, play, type Play } from './state'
import { LESSONS } from './texts'
import './lessons.css'
import './coach.css'

function chainOf(t: Lesson): LessonNode[] {
  const out: LessonNode[] = []
  for (let n: LessonNode | undefined = t.nodes[t.at]; n && !out.includes(n); n = t.nodes[n.parent ?? '']) out.unshift(n)
  return out
}
function Crumbs({ t }: { t: Lesson }) {
  const w = useTexts(LESSONS), all = chainOf(t)
  if (all.length < 2) return null
  return (
    <nav className="crumbs" id="crumbs" aria-label={w.path}>
      {all.map((n, i) => (i === all.length - 1 ? <b key={n.id}>{short(n.title, 40)}</b> : <span key={n.id}><button type="button" onClick={() => openNode(n.id, Math.max(0,
        all[i + 1].from))}>{short(n.title, 30)}</button> ›</span>))}
      {!t.sample && !growing.has(all.at(-1)!) && <button type="button" className="del" title={w.removeBranchAbout} onClick={removeBranch}>{w.removeBranch}</button>}
    </nav>
  )
}
/** Over a slide: the whole answer on the first one, on the others the word that joins it with the one before. */
function Tag({ t, n, s, p }: { t: Lesson; n: LessonNode; s: Slide; p: Play }) {
  const w = useTexts(LESSONS), kick = p.slide === 0 && !t.sample ? (n.id === t.rootId ? t.plan?.kick : n.kick) ?? '' : ''
  const text = [t.sample && w.sample, n.id !== t.rootId && (n.kind === 'question' ? w.question : w.zoom), s.extra && w.followUp,
    s.checkNote && w.unchecked(s.checkNote)].filter(Boolean).join(' · ')
  return <p className={kick ? 'tag lede' : 'tag'} id="tag">{s.by && p.slide > 0 && <><b className="by">{w[`by_${s.by}` as 'by_but']}</b> </>}{kick || text}</p>
}

/** What goes on, and beside it the choice how the slides are prepared, as long as there is none yet. */
function How({ t }: { t: Lesson }) {
  const w = useTexts(CREW)
  const turn = (v: string) => { if ((v === 'crew') === !!t.crew || !t.from) return; choose('crew', v === 'crew'); void again(t, t.from) }
  return (
    <div className="sl-how" id="slHow">
      <Choice label={w.how} now={t.crew ? 'crew' : 'now'} options={[['now', w.now], ['crew', w.crew]]} onChoose={turn} /><p>{t.crew ? w.crewAbout : w.nowAbout}</p>
      <ol className="sl-steps">{(t.steps ?? []).map((s) => <li key={s.k} className={s.on} aria-current={s.on === 'on' ? 'step' : undefined}>{s.t}</li>)}</ol>
    </div>
  )
}
function useWaiting(t: Lesson, n: LessonNode): string {
  const w = useTexts(LESSONS), here = useHost(), now = useNow(1000), { plan } = useSettings(), x = n.wait
  if (!x) return w.soon
  const who = NAMES[providerFor(t.from?.src, plan, here?.ready ?? (() => true))], s = Math.max(0, Math.round((now - x.at) / 1000))
  const says = x.on === 'write' ? w.first : x.on === 'think' ? w.thinks(who) : x.on === 'search' ? w.searches(String(x.n || '')) : x.on === 'look' ? w.looks(String(x.n || '')) : x.on === 'retry' ? w.busy(who) + (Number(x.n) > 1 ? ` (${x.n})` : '') : w.starts(who)
  return says + (s > 2 ? ` · ${s} s` : '…')
}
function Waiting({ t, n, crumbs }: { t: Lesson; n: LessonNode; crumbs: ReactNode }) {
  const w = useTexts(LESSONS), says = useWaiting(t, n), top = n.id === t.rootId, p = top ? t.plan : null,
    kick = p?.kick || (top && t.short) || p?.answer || p?.does || p?.goal || n.kick
  return <Message t={t} waits title={top ? w.preparing(t.topic) : n.title} points={[kick,
    p?.puzzle ?? ''].filter(Boolean)} about={says} crumbs={crumbs} under={top && t.from && t.from.made === undefined && <How t={t} />} />
}

function JobBar() {
  const j = useStore(job), w = useTexts(LESSONS), some = !!j?.node?.slides.length
  if (!j) return null
  return (
    <div className="inbox genbar" id="genBar">
      <span id="genKind">{j.kind === 'lesson' ? w.writesLesson : j.kind === 'branch' ? w.writesBranch : w.writesSlide}</span><b id="genTitle">{j.title}</b>
      {some && <button type="button" className="sm" id="genKeep" onClick={() => stopJob(true)}>{w.stopHere}</button>}<button type="button" className="sm" id="genCancel" title={w.cancelAbout} onClick={() => stopJob()}>{some ? w.discard : w.cancel}</button>
    </div>
  )
}
function Head({ t, p }: { t: Lesson; p: Play }) {
  const w = useTexts(LESSONS), common = useTexts(COMMON), whole = !growing.has(t.nodes[t.rootId]), f = t.from
  return (
    <div className="wo-top" id="lsTop">
      {f && <button type="button" className="q" id="lsFrom" title={w.backAbout(f.title)} aria-label={w.backAbout(f.title)} onClick={() => { hold(); origins.back(f) }}><Icon name="back" /><span>{w.back}</span></button>}
      <div className="seg" role="group" id="lsFaces">
        <button type="button" id="lsB" aria-pressed={!p.map} onClick={() => changed({ map: false })}><i className="star" /><span>{w.lesson}</span></button>
        <button type="button" id="treeBtn" aria-pressed={p.map} onClick={() => { hold(); void openMap() }}><Icon name="tree" /><span>{w.map(Object.keys(t.nodes).length)}</span></button>
      </div>
      <p className="wo-place" id="lsTitle">{t.topic}</p>
      <Menu id="lsMore" list="lsMenu" label={w.more} items={[
        { title: common.notes, about: w.notesAbout, run: () => showNotes(lessonNotes(t), fileName(t.topic, 'lekcja')) },
        ...(f && whole ? [{ title: w.again, about: w.againAbout, run: () => void again(t, f) }] : []),
        ...(t.source && t.mode !== 'line' && !growing.has(t.nodes[t.at]) ? [{ title: w.lines, about: w.linesAbout, run: () => codeLesson({ source: t.source, focus: t.focus,
          title: t.topic, projectId: t.projectId }) }] : []),
        ...(!t.sample && whole ? [{ title: w.remove, about: w.removeAbout, run: () => void removeLesson(t.id, t.topic), danger: true }] : []),
      ]} />
      <Full />
      <IconButton icon="close" id="lsClose" label={`${common.close} (Esc)`} onClick={close} />
    </div>
  )
}
function Full() { const on = useStore(full),
  w = useTexts(LESSONS); return <button type="button" className="q" id="fs" title={`${on ? w.small : w.full} (F)`} aria-label={on ? w.small : w.full} onClick={() => setFull(!on)}><Icon name={on ? 'small' : 'full'} /></button> }

function useLessonKeys(p: Play, voice: React.RefObject<HTMLInputElement | null>): void {
  const w = useTexts(LESSONS)
  useKeys((e) => {
    const k = e.key.toLowerCase(), onButton = !!(e.target as Element).closest('button,.tn')
    if (k === 'escape') {
      const j = job.get()
      if (p.map) changed({ map: false }); else if (j && !j.node?.slides.length) stopJob(); else if (full.get()) setFull(false); else close()
    } else if (k === 't') { if (p.map) changed({ map: false }); else { hold(); void openMap() } } else if (k === 'v') askAloud(voice.current)
    else if (k === 'f') setFull(!full.get())
    else if (k === 'b' || k === 'backspace') goUp()
    else if (p.map) return false
    else if (k === ' ') { if (onButton) return false; toggle() } else if (k === 'arrowright') step(1)
    else if (k === 'arrowleft') step(-1)
    else if (k === 'q') document.getElementById('q')?.focus()
    else if (k === 'c') { const on = settings.get().cc === false; choose('cc', on); note(on ? w.ccOn : w.ccOff) } else return false
    return true
  })
}
/** Marked words on a slide get the same bubble as everywhere. */
function useMarking(t: Lesson | null, s: Slide | undefined): void {
  useEffect(() => {
    if (!t || !s) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = () => {
      if (document.getElementById('explain')?.contains(document.activeElement)) return
      const m = getSelection(), at = m && !m.isCollapsed && m.rangeCount ? m.getRangeAt(0) : null,
        e = at && (at.startContainer instanceof Element ? at.startContainer : at.startContainer.parentElement)
      if (at && String(m).trim() && e?.closest('.slide,#cap')) { hold(); openBubble(at.getBoundingClientRect(), String(m), atSlide(t,
        s)) } else if (!bubble.get()?.held) closeBubble()
    }
    const heard = () => { clearTimeout(timer); timer = setTimeout(look, 180) }
    document.addEventListener('selectionchange', heard)
    return () => { clearTimeout(timer); document.removeEventListener('selectionchange', heard); closeBubble() }
  }, [t, s])
}

/** A lesson: slides with a voice, their branches, and what was asked on the way. */
export function LessonPage({ id }: { id: string }) {
  const p = useStore(play), on = useStore(full), asks = useStore(asked), voice = useRef<HTMLInputElement>(null), t = p.lesson, n = t?.nodes[t.at],
    s = n?.slides[p.slide] as Slide | undefined
  useEffect(() => { void returnTo(id) }, [id])
  useEffect(() => () => { hold(); setFull(false) }, [])
  useFull(on)
  useLessonKeys(p, voice)
  useMarking(p.map ? null : t, s)
  if (!t || !n) return null
  const crumbs = <Crumbs t={t} />, body = p.map ? <LessonMap t={t} tick={p.tick} />
    : p.message && !s ? <Message t={t} title={p.message.title} points={[]} about={p.message.about} waits={growing.has(n)} under={null} crumbs={crumbs} />
    : !s ? <Waiting t={t} n={n} crumbs={crumbs} />
    : <SlideView key={`${t.id}|${t.at}|${p.slide}|${s.title}`} t={t} s={s} p={p} crumbs={crumbs} tag={<Tag t={t} n={n} s={s} p={p} />} under={asks && <CoachView />} />
  return (
    <>
      <Head t={t} p={p} />
      <div className={p.veil ? 'ls-main ls-veil' : 'ls-main'} style={inkVars(t, p.slide)}>
        <JobBar />
        {body}
        <input id="vq" ref={voice} hidden />
      </div>
      {!p.map && <Foot t={t} n={n} s={s} p={p} />}
      <Quick />
    </>
  )
}
