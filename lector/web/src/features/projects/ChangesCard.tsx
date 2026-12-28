import { useEffect, useRef } from 'react'
import { liveOf } from 'lector:live'
import { Press } from '../../shared/engines'
import { useLook } from '../../shared/settings/look'
import { useTexts } from '../../shared/texts'
import { settings } from '../../shared/settings/settings'
import { Button } from '../../shared/ui/controls'
import { drawMoving } from '../../shared/ui/moving'
import { Card, Few, Row } from './Cards'
import { changeLesson } from './lessons'
import { PROJECTS } from './texts'
import type { Changes, Project } from './types'

/** The small moving picture that a step names. */
function Picture({ name, words }: { name: string; words: string }) {
  const box = useRef<HTMLDivElement>(null), look = useLook(), v = liveOf({ preset: name }), known = !!v
  useEffect(() => {
    const it = box.current, now = liveOf({ preset: name })
    if (!it || !now) return
    drawMoving(it.shadowRoot ?? it.attachShadow({ mode: 'open' }), now, { inks: Press.SETS[Press.hash(words) % Press.SETS.length], bleed: false, lang: settings.get().lang, own: [] }, it)
  }, [name, words, look])
  return known ? <div className="pj-pic" ref={box} aria-hidden="true" /> : null
}
const list = <T,>(x: T[] | undefined): T[] => (Array.isArray(x) ? x : [])

/** The change that archlens has found, step by step. */
export function ChangesCard({ p, c }: { p: Project; c: Changes }) {
  const t = useTexts(PROJECTS), { brief } = c, name = (c.title || c.label || '') + (c.title && c.label ? ` (${c.label})` : ''), about = (x: { before?: string; after?: string }) => <>{x.before && <small>{t.before(x.before)}</small>}{x.after && <small>{t.after(x.after)}</small>}</>
  return (
    <Card title={`${t.changes} · ${name}`}>
      {(brief?.goal || c.summary) && <p>{brief?.goal || c.summary}</p>}
      {brief && !brief.explained && <p className="pj-mute">{t.bare}</p>}
      {list(brief?.problems).length > 0 && <p className="pj-mute">{t.check(list(brief?.problems).join(' '))}</p>}
      {list(brief?.steps).length > 0 && <ol className="pj-steps">{list(brief?.steps).slice(0, 6).map((s) => <li key={s.n}>{s.picture && <Picture name={s.picture} words={s.title} />}<div><b>{s.n}. {s.title}</b>{s.text && <small>{s.text}</small>}{about(s)}</div></li>)}</ol>}
      {c.material && <div><Button look="btn" onClick={() => changeLesson(p, c)}>{t.changeLesson} ▶</Button></div>}
      <Few most={5} list={list(c.notes).map((n) => (
        <Row key={n.n} project={p} path={n.file} line={n.line}>
          <i className="pj-kind">{n.kind || 'change'}</i><b>{n.n}. {n.title}</b>{n.where && ` (${n.where})`}{n.text && <small>{n.text}</small>}{about(n)}
          {list(n.code).length > 0 && <code className="pj-snip">{list(n.code).slice(0, 2).join('\n')}</code>}{n.why && <small>{t.because(n.why)}</small>}
        </Row>
      ))} />
    </Card>
  )
}
