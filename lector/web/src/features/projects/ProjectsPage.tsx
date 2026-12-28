import { useEffect, useRef, useState, type ReactNode } from 'react'
import { go } from '../../shared/navigation'
import { useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { Button } from '../../shared/ui/controls'
import { showNotes } from '../../shared/ui/export'
import { fileName } from '../../shared/words'
import { AreaMap } from './AreaMap'
import { Card, Entries, Few, Files, Row, Where } from './Cards'
import { ChangesCard } from './ChangesCard'
import { FileView } from './FileView'
import { dropped, picked } from './folder'
import { areaLesson } from './lessons'
import { atlasNotes } from './notes'
import { add, makeMap, projects, remove, show } from './store'
import { PROJECTS } from './texts'
import type { Atlas, Project } from './types'
import './projects.css'

function DropZone() {
  const t = useTexts(PROJECTS), [over, setOver] = useState(false), field = useRef<HTMLInputElement>(null)
  return (
    <div className={over ? 'pj-drop over' : 'pj-drop'} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void dropped(e.dataTransfer).then(add) }}>
      <b>{t.drop}</b><span>{t.dropAbout}</span><Button look="btn" onClick={() => field.current?.click()}>{t.choose}</Button>
      <input ref={(e) => { field.current = e; e?.setAttribute('webkitdirectory',
        '') }} type="file" multiple hidden onChange={(e) => { if (e.target.files) void add(picked(e.target.files)); e.target.value = '' }} />
    </div>
  )
}

function List({ beside }: { beside: ReactNode }) {
  const t = useTexts(PROJECTS), { list, got } = useStore(projects)
  return (
    <>
      <h1 className="pg-h">{t.folders}</h1>
      <DropZone />
      {beside}
      {!got && <p className="pg-none">{t.looking}</p>}
      {list.length > 0 && <Card title={t.yours}><div className="pj-list">{list.map((x) => (
        <div className="pj-item" key={x.id}><span><b>{x.atlas?.title || x.name}</b> <small>{t.files(x.fileCount || 0)}</small></span><span className="pj-acts"><Button onClick={() => go({ v: 'atlas', d: x.id })}>{t.open}</Button><Button onClick={() => void remove(x)}>{t.remove}</Button></span></div>
      ))}</div></Card>}
    </>
  )
}

function Area({ p, atlas }: { p: Project; atlas: Atlas }) {
  const t = useTexts(PROJECTS), [on, setOn] = useState(''), area = atlas.areas.find((a) => a.id === on)
  if (!atlas.areas.length) return null
  return (
    <>
      <Card title={t.map} about={t.mapAbout}><AreaMap atlas={atlas} on={on} pick={(id) => setOn(id === on ? '' : id)} /></Card>
      {area && <Card key={area.id} title={area.name}><p>{area.role}</p>{area.files.some((f) => p.files?.has(f)) && <div className="pj-acts"><Button look="btn" onClick={() => areaLesson(p, area, 'skim')}>{t.skim}</Button><Button onClick={() => areaLesson(p, area, 'line')}>{t.lines1}</Button></div>}<Few most={10} list={area.files.map((f) => <Row key={f} project={p} path={f}>{f}</Row>)} /></Card>}
    </>
  )
}

function Overview({ p }: { p: Project }) {
  const t = useTexts(PROJECTS), { lang } = useSettings(), written = useStore(projects).making[p.saved.id] as number | undefined
  const { atlas, changes, source, paths, lines, name } = p.saved
  return (
    <>
      <div className="treehead">
        <b>{atlas?.title || name}</b><span>{t.size(paths.length, lines.toLocaleString(lang))}{source === 'archlens' && ` · ${t.exact}`}</span>
        <Button onClick={() => go({ v: 'atlas' })}>{t.others}</Button><Button onClick={() => showNotes(atlasNotes(name, atlas), fileName(`${name}-map`,
          'project-map'))}>{t.notes}</Button>
        {atlas && written == null && p.files && source !== 'archlens' && <Button onClick={() => void makeMap(p)}>{t.rebuild}</Button>}
      </div>
      {(written != null || !atlas) && <p className="pj-mute" role="status">{written == null ? t.none : written ? t.written(written) : t.making}</p>}
      {written == null && !atlas && p.files && <Button look="btn" onClick={() => void makeMap(p)}>{t.make}</Button>}
      {!p.files && <DropZone />}
      {atlas?.summary && <p className="pj-sum">{atlas.summary}</p>}
      {!!changes?.notes?.length && <ChangesCard p={p} c={changes} />}
      <div className="pj-grid">
        <div>{atlas && <Area p={p} atlas={atlas} />}<Entries p={p} atlas={atlas} /></div>
        <div>
          {p.files && <Where p={p} />}
          {!!atlas?.terms.length && (
            <Card title={t.glossary}><Few most={8} list={atlas.terms.map((x) => <Row key={x.term} project={p} path={x.file}><b>{x.term}</b> — {x.meaning}</Row>)} /></Card>
          )}
          {!!atlas?.patterns.length && <Card title={t.patterns}><ul className="pj-plain">{atlas.patterns.map((x) => <li key={x}>{x}</li>)}</ul></Card>}
          {p.files && <Files p={p} />}
        </div>
      </div>
    </>
  )
}

/** The folders that somebody has added by hand, and the map of one of them. */
export function ProjectsPage({ id, beside }: { id: string; /** what else can be opened here */ beside?: ReactNode }) {
  const t = useTexts(PROJECTS), { open, file, got } = useStore(projects), mine = open?.saved.id === id ? open : null
  useEffect(() => { void show(id) }, [id])
  if (mine && file) return <FileView p={mine} at={file} />
  return <section className="page pj" id="atlasView">{mine ? <Overview p={mine} /> : <>{id && got && <p className="pg-none">{t.gone}</p>}<List beside={beside} /></>}</section>
}
