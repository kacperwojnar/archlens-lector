import { useLayoutEffect, useMemo, useRef } from 'react'
import { useTexts } from '../../shared/texts'
import { Button } from '../../shared/ui/controls'
import { useKeys } from '../../shared/keys'
import { pieces } from '../../shared/code'
import { fileLesson } from './lessons'
import { closeFile, openName } from './store'
import { PROJECTS } from './texts'
import type { Place, Project } from './types'

/** One file of the project. A click on a name goes to where it is defined. */
export function FileView({ p, at }: { p: Project; at: Place }) {
  const t = useTexts(PROJECTS), box = useRef<HTMLPreElement>(null), text = p.files?.get(at.path) ?? '', lines = useMemo(() => text.split('\n').map(pieces), [text])
  useKeys((e) => { if (e.key !== 'Escape') return false; closeFile(); return true })
  useLayoutEffect(() => {
    const it = box.current, line = it?.children[at.line - 1] as HTMLElement | undefined
    if (it && line) it.scrollTop = Math.max(0, line.offsetTop - it.clientHeight / 3)
    it?.focus({ preventScroll: true })
  }, [at])
  return (
    <section className="pj-file" id="fileView">
      <div className="treehead"><Button onClick={closeFile}>← {t.back}</Button><b>{at.path}</b><span>{t.lines(lines.length)}</span><Button onClick={() => fileLesson(p, at.path, 'line')}>{t.lineByLine}</Button><Button onClick={() => fileLesson(p, at.path, 'skim')}>{t.skim}</Button></div>
      <pre id="fvCode" ref={box} tabIndex={0} aria-label={at.path}>
        {lines.map((line, i) => (
          <span key={i} className={i + 1 === at.line ? 'ln on' : 'ln'} data-n={i + 1}><span className="lc">{line.length ? line.map((x, k) => {
            if (!x.as) return x.text
            const known = (x.as === 't' || x.as === 'id') && p.defs.has(x.text)
            return known ? <button key={k} type="button" className={`${x.as} to`} tabIndex={-1} onClick={() => openName(x.text)}>{x.text}</button> : <span key={k} className={x.as}>{x.text}</span>
          }) : '\u200b'}</span></span>
        ))}
      </pre>
    </section>
  )
}
