import { useEffect, useRef, useState, type FormEvent } from 'react'
import { NWEX, nwKind } from 'lector:new'
import { dg } from 'lector:texts'
import { figureFor, Shot } from '../../shared/engines'
import { useHost } from '../../shared/api'
import { go as goTo } from '../../shared/navigation'
import { useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { IconButton } from '../../shared/ui/controls'
import { Figure } from '../../shared/ui/FigureBox'
import { Mic } from '../../shared/ui/Mic'
import { ago } from '../../features/conversations'
import { onePage, WayNow } from '../../features/explain'
import { pick, useAbout, type About } from './about'
import { askTopic, begin, MOST, readFiles, type Way } from './go'
import { inbox, remove, start, type Waiting } from './inbox'
import { newText } from '../../shared/newText'
import { NEW } from './texts'
import './new.css'

const EXAMPLES = ['talk', 'code', 'diff', 'topic'] as const, FEW = 5

function Projects({ list, now, picked, ask }: { list: About[]; now: About | null; picked: About | false | null; ask: (q: string, p: About) => void }) {
  const t = useTexts(NEW), [open, setOpen] = useState(false), all = picked && !list.some((p) => p.key === picked.key) ? [picked, ...list] : list
  if (!all.length) return null
  const first = all.slice(0, FEW), some = open || all.length < FEW + 2 ? all : now && !first.some((p) => p.key === now.key) ? [...first, now] : first
  return (
    <div className="nw-pj" id="nwPj">
      <div className="nw-ex"><span>{t.about}</span>
        {some.map((p) => <button key={p.key} type="button" className="dash" aria-pressed={p.key === now?.key} onClick={() => pick(p.key === now?.key ? false : p)}>{p.name}</button>)}
        {some.length < all.length && <button type="button" className="tk-link" onClick={() => setOpen(true)}>{t.moreOf(all.length - some.length)}</button>}
      </div>
      {now && <div className="nw-ex"><span>{t.askNow}</span>{t.asks.map((q) => <button key={q} type="button" className="dash" onClick={() => ask(q, now)}>{q}</button>)}</div>}
    </div>
  )
}

function Item({ x }: { x: Waiting }) {
  const t = useTexts(NEW)
  return (
    <div className="nw-item">
      <Figure name={figureFor(x.title)} size={58} />
      <div><b>{x.title}</b><p>{[x.pack ? t.fromMap : t.fromTalk, ago(x.at)].filter(Boolean).join(' · ')}</p></div>
      <div><button type="button" className="sm tk-go" onClick={() => void start(x)}>{t.go}</button><IconButton icon="close" label={t.remove} onClick={() => void remove(x)} /></div>
    </div>
  )
}

/** Whatever is pasted is recognised, and a topic can be typed. */
export function NewPage() {
  const t = useTexts(NEW), { lang } = useSettings(), here = useHost(), waits = useStore(inbox), form = useRef<HTMLFormElement>(null), field = useRef<HTMLTextAreaElement>(null),
    way = useRef<Way>('')
  const [text, setText] = useState(newText.get), [over, setOver] = useState(false), kind = nwKind(text), long = text.length > MOST, project = useAbout(text),
    topic = kind === 'topic', plain = topic || kind === 'reply'
  useEffect(() => newText.set(''), [])
  useEffect(() => { if (!matchMedia('(pointer:coarse)').matches) field.current?.focus() }, [])
  const send = (e: FormEvent) => {
    e.preventDefault()
    const how = way.current
    way.current = ''
    void begin(text, how).then((ok) => { if (!ok) field.current?.focus() })
  }
  const as = (how: Way) => { way.current = how; form.current?.requestSubmit() }
  const drop = async (files: File[]) => {
    if (here?.local && files.some((f) => /\.zip$/i.test(f.name))) { goTo({ v: 'full' }); return } // the whole export of claude.ai has a place of its own
    setText(await readFiles(files, text))
  }
  return (
    <section className="page narrow" id="newView">
      <h1 className="pg-h" id="nwH">{t.title}</h1><label htmlFor="nwIn" className="pg-sub" id="nwSub">{t.sub}</label>
      <form className={over ? 'nw-box drag' : 'nw-box'} id="nwForm" ref={form} onSubmit={send} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { setOver(false); if (e.dataTransfer.files.length) { e.preventDefault(); void drop([...e.dataTransfer.files]) } }}>
        <textarea id="nwIn" ref={field} rows={6} spellCheck={false} value={text} placeholder={project.picked ? t.pasteAbout(project.picked.name) : ''} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (!e.shiftKey && topic && !text.includes('\n')))) { e.preventDefault(); form.current?.requestSubmit() } }} />
        <Mic field={field} />
        <div className="nw-bar">
          <p aria-live="polite"><strong id="nwKind">{long ? t.tooLong(MOST.toLocaleString(lang)) : topic && project.now ? t.isAbout(project.now.name) : kind && t[`k_${kind}`]}</strong> <span id="nwWhat">{long ? '' : topic && onePage() ? t.d_page : t[`d_${kind || 'none'}`]}</span></p>
          <button className="btn tk-go" id="nwGo" disabled={!kind || long}>{t.go}</button>
        </div>
        {(plain || kind === 'talk') && !long && <div className="nw-or"><span>{t.orElse}</span>
          {topic && onePage() && <button type="button" className="sm" id="nwShort" title={t.briefAbout} onClick={() => as('short')}>{t.brief}</button>}
          {(plain || kind === 'talk') && <button type="button" className="sm" id="nwReal" title={t.realAbout} onClick={() => as('real')}>{t.real}</button>}
          {topic && <button type="button" className="sm" id="nwLesson" title={t.lessonAbout} onClick={() => as('lesson')}>{t.lesson}</button>}
          {topic && <button type="button" className="sm" id="nwDig" title={dg('goT')} onClick={() => as('dig')}>{dg('go')}</button>}
          {topic && <button type="button" className="sm" id="nwSlides" title={t.slidesAbout} onClick={() => as('slides')}>{t.slides}</button>}
          {plain && text.trim().length >= 25 && text.length <= 6000 && <button type="button" className="sm" id="nwKeep" title={t.keepAbout} onClick={() => as('keep')}>{Shot.word(lang, 'keep')}</button>}
        </div>}
      </form>
      <Projects {...project} ask={(q, p) => askTopic(q, p)} />
      {kind !== 'diff' && <div className="nw-way" id="nwWay"><WayNow how={t.how} change={t.change} /></div>}
      <div className="nw-ex" id="nwEx"><span>{t.see}</span>{EXAMPLES.map((k) => <button key={k} type="button" className="dash" onClick={() => setText(NWEX[lang][k])}>{t[`x_${k}`]}</button>)}</div>
      {waits.length > 0 && <section id="nwWait"><div className="pg-sec"><h2>{t.waits}</h2><p>{t.waitsAbout}</p></div>{waits.map((x) => <Item key={x.id} x={x} />)}</section>}
    </section>
  )
}
