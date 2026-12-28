import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useTexts } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { Button } from '../../shared/ui/controls'
import { Mic } from '../../shared/ui/Mic'
import type { Found } from './ask'
import { openFile, where } from './store'
import { traceLesson } from './lessons'
import { PROJECTS } from './texts'
import type { Atlas, Project } from './types'

/* What stands on the page of a project, card by card. */
export function Card({ title, about, children }: { title: string; about?: string; children: ReactNode }) {
  return <section className="pj-card"><h3>{title}{about && <small>{about}</small>}</h3>{children}</section>
}
export function Row({ children, path, line, project, more }: { children: ReactNode; more?: ReactNode; path?: string; line?: number; project: Project }) {
  const t = useTexts(PROJECTS), here = !!path && !!project.files?.has(path)
  return <div className="pj-item"><span>{children}</span>{(here || more) && <span className="pj-acts">{more}{here && <Button onClick={() => openFile(path,
    line)}>{t.open}</Button>}</span>}</div>
}
/** The first few, and the others behind one button. */
export function Few({ list, most }: { list: ReactNode[]; most: number }) {
  const t = useTexts(PROJECTS), [all, setAll] = useState(false), cut = !all && list.length > most + 2
  return <><div className="pj-list">{cut ? list.slice(0, most) : list}</div>{cut && <Button onClick={() => setAll(true)}>{t.all(list.length)}</Button>}</>
}

/** Where requests come in: those that the map names first, then the others that stand in the code. */
export function Entries({ p, atlas }: { p: Project; atlas: Atlas | null }) {
  const t = useTexts(PROJECTS), seen = new Set<string>()
  const list = [...(atlas?.entries ?? []), ...p.entries].filter((e) => { const name = e.name.toLowerCase(); return !seen.has(name) && !!seen.add(name) }).slice(0, 24)
  if (!list.length) return null
  return (
    <Card title={t.entries} about={t.entriesAbout}>
      <Few most={8} list={list.map((e) => <Row key={e.name} project={p} path={e.file} line={e.line} more={p.files?.has(e.file) && <Button onClick={() => void traceLesson(p,
        e)}>{t.trace} ▶</Button>}><i className="pj-kind">{e.kind}</i>{e.name}{e.changed && ` · ${e.changed}`}{e.what && <> — {e.what}</>}</Row>)} />
    </Card>
  )
}

export function Where({ p }: { p: Project }) {
  const t = useTexts(PROJECTS), [q, setQ] = useState(''), [found, setFound] = useState<Found | null>(null), [said, setSaid] = useState(''), form = useRef<HTMLFormElement>(null),
    field = useRef<HTMLInputElement>(null)
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (!q.trim() || said === t.searching) return
    setFound(null)
    setSaid(t.searching)
    where(p, q.trim()).then((x) => { setFound(x); setSaid('') }, (x: unknown) => setSaid(t.notFound(why(x))))
  }
  return (
    <Card title={t.where}>
      <form className="pj-ask" ref={form} onSubmit={send}><input id="whereIn" value={q} placeholder={t.whereAbout} aria-label={t.where} autoComplete="off" onChange={(e) => setQ(e.target.value)} ref={field} /><Mic field={field} clear done={() => form.current?.requestSubmit()} /><button className="btn">{t.ask}</button></form>
      {said && <p className="pj-mute" role="status">{said}</p>}
      {found && <div className="pj-list" id="whereRes"><p>{found.answer}</p>{found.places.map((x) => {
        const near = p.files?.get(x.path)?.split('\n').slice(Math.max(0, x.line - 2), x.line + 2).join('\n')
        return <Row key={`${x.path}:${x.line}`} project={p} path={x.path} line={x.line}><b>{x.path}:{x.line}</b>{x.why && ` — ${x.why}`}{near && <code className="pj-snip">{near}</code>}</Row>
      })}</div>}
    </Card>
  )
}
export function Files({ p }: { p: Project }) {
  const t = useTexts(PROJECTS), [q, setQ] = useState(''), list = p.saved.paths.filter((x) => x.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 200),
    field = useRef<HTMLInputElement>(null)
  return (
    <Card title={t.fileList}>
      <div className="pj-ask"><input id="fileQ" value={q} placeholder={t.filter} aria-label={t.filter} autoComplete="off" onChange={(e) => setQ(e.target.value)} ref={field} /><Mic field={field} /></div>
      <div className="pj-list scroll">{list.map((x) => <Row key={x} project={p} path={x}>{x}</Row>)}</div>
    </Card>
  )
}
