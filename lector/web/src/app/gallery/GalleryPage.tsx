import { useEffect, useRef, useState } from 'react'
import { FORMS, liveOf, Plates, PRESET_NAMES, presetTitle } from 'lector:live'
import { go } from '../../shared/navigation'
import { lessons } from '../../shared/lesson/ports'
import { useLook } from '../../shared/settings/look'
import { useSettings } from '../../shared/settings/settings'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { allTrees } from '../../shared/trees'
import { Button } from '../../shared/ui/controls'
import { Icon } from '../../shared/ui/Icon'
import { drawLive } from '../../shared/ui/slide'
import { savedProjects } from '../../features/projects'
import { rowOf } from '../trees/rows'
import { patternsOf, type Pattern } from './patterns'
import { GALLERY } from './texts'
import './gallery.css'

const other = () => 1 + Math.floor(Math.random() * 9999)
/** One picture. It is printed when it comes into sight, and rests when it leaves. */
function Picture({ name, v, topic, again }: { name: string; v: Record<string, unknown>; topic: string; again: number }) {
  const t = useTexts(GALLERY), box = useRef<HTMLDivElement>(null), look = useLook(), { lang } = useSettings(), [salt, setSalt] = useState(0), [seen, setSeen] = useState(false), print = look === 'kolaz'
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setSeen(true)
      const svg = box.current?.shadowRoot?.querySelector<SVGSVGElement>('svg.plate')
      if (e.isIntersecting) svg?.unpauseAnimations(); else svg?.pauseAnimations()
    }, { rootMargin: '160px' })
    if (box.current) watch.observe(box.current)
    return () => watch.disconnect()
  }, [])
  useEffect(() => { if (seen && box.current) drawLive(box.current, v, { inks: [], lang, again: again + salt }) }, [seen, v, lang, again, salt, look])
  const words = <h3>{print ? name : name.toUpperCase()}</h3>, picture = <div className="picbox" ref={box} aria-hidden="true" />
  return (
    <div className="atcard">
      {print ? <>{picture}{words}</> : <>{words}{picture}</>}
      <div className="btnrow"><Button look="btn" onClick={() => lessons.topic(topic)}>{t.explain}</Button>{print && <Button onClick={() => setSalt(salt + other())}>{t.another}</Button>}</div>
    </div>
  )
}
const FORM_CARDS = FORMS.map(([name, v]) => ({ name, v, topic: `${name} in software: when it appears and how it works` }))
const SCENES = PRESET_NAMES.map((n) => ({ name: presetTitle(n), v: liveOf({ preset: n }) ?? {}, topic: `${presetTitle(n)}: how it works, why it is used and when to use it` }))

function Found() {
  const t = useTexts(GALLERY), common = useTexts(COMMON), [all, setAll] = useState<Pattern[] | null>(null)
  useEffect(() => {
    let gone = false
    void Promise.all([allTrees().catch(() => []), savedProjects().catch(() => [])]).then(([trees, projects]) => {
      const rows = trees.map(rowOf)
      if (!gone) setAll(patternsOf([
        ...rows.flatMap((x) => x.patterns.map((text) => ({ text, use: { tree: x.id, label: x.topic } }))),
        ...projects.flatMap((p) => (p.atlas?.patterns ?? []).map((text) => ({ text, use: { project: p.id, label: p.atlas?.title || p.name } }))),
      ]))
    })
    return () => { gone = true }
  }, [])
  if (!all) return <p className="atmute">{t.collects}</p>
  if (!all.length) return <p className="atmute">{t.none}</p>
  return all.map((x) => (
    <div key={x.key} className="atcard">
      <h3>{x.name.toUpperCase()}</h3>
      <div className="patuses">{x.uses.slice(0, 8).map((u, i) => (
        <div key={i} className="atitem"><span className="patuse"><b>{u.label}</b>{u.why && ` — ${u.why}`}</span><Button onClick={() => (u.tree ? void lessons.open(u.tree) : go({ v: 'atlas', d: u.project }))}>{t.open}</Button></div>
      ))}</div>
      <Button look="btn" onClick={() => lessons.topic(common.patternTopic(x.name, x.uses.map((u) => u.why).filter(Boolean).slice(0, 3).join('; ')))}>{t.explainPattern}</Button>
    </div>
  ))
}

/** All the forms from which scenes are made, and the patterns that were found in somebody's own code. */
export function GalleryPage() {
  const t = useTexts(GALLERY), { lang } = useSettings(), [found, setFound] = useState(false), [again, setAgain] = useState(0), print = useLook() === 'kolaz', cards = print ? [...FORM_CARDS, ...SCENES] : SCENES
  const says = found ? '' : print ? t.counts(PRESET_NAMES.length, Plates.KINDS.length, (Math.floor(Plates.styles / 5e4) * 5e4).toLocaleString(lang)) : t.ready(PRESET_NAMES.length)
  return (
    <section className="treev" id="patView">
      <div className="treehead">
        <button type="button" className="q backB" title={`${t.back} (Esc)`} aria-label={t.back} onClick={() => go({ v: 'sets', d: 'look' })}><Icon name="back" /></button>
        <b>{t.title}</b><span id="patInfo">{says}</span><button type="button" className="sm" id="patPics" onClick={() => setFound(!found)}>{found ? t.moving : t.fromCode}</button>
      </div>
      <div id="patBox" className="shown">{found ? <Found /> : <>
        {print && <button type="button" className="btn" style={{ gridColumn: '1/-1', justifySelf: 'start' }} onClick={() => setAgain(again + other())}>{t.all}</button>}
        {cards.map((c) => <Picture key={c.name} {...c} again={again} />)}
      </>}</div>
    </section>
  )
}
