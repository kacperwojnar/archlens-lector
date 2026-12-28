import { useLayoutEffect, useMemo, useRef } from 'react'
import { useTexts } from '../../shared/texts'
import { Button } from '../../shared/ui/controls'
import { useMarkedWords } from '../../shared/bubble/marked'
import { askQuick, openBubble, type Spot } from '../../shared/bubble/quick'
import { canSpeak, speakInto } from '../../shared/dictation'
import { settings } from '../../shared/settings/settings'
import { note } from '../../shared/ui/toast'
import { withoutSecrets } from '../../shared/words'
import { useKeys } from '../../shared/keys'
import { pieces } from '../../shared/code'
import { fileLesson } from './lessons'
import { closeFile, openName } from './store'
import { PROJECTS } from './texts'
import type { Place, Project } from './types'

const lineOf = (e: Element): number => Number(e.closest<HTMLElement>('.ln')?.dataset.n) || 0
/** What a model is told about words in a file: the lines around them. */
const inFile = (path: string, text: string, line: number): Spot => {
  const lines = text.split('\n'), from = Math.max(0, line - 16)
  const near = lines.slice(from, line + 15).map((l, i) => `${String(from + i + 1).padStart(4, ' ')}| ${l}`).join('\n')
  return { key: `file|${path}|${line}`, where: 'a code file', lang: settings.get().lang, around: () => withoutSecrets(`File: ${path}\nThe code around it:\n${near}`) }
}

/** One file of the project. A click on a name goes to where it is defined. */
export function FileView({ p, at }: { p: Project; at: Place }) {
  const t = useTexts(PROJECTS), box = useRef<HTMLPreElement>(null), heard = useRef<HTMLInputElement>(null), text = p.files?.get(at.path) ?? '',
    lines = useMemo(() => text.split('\n').map(pieces), [text])
  useMarkedWords('#fvCode', (_, e) => inFile(at.path, text, lineOf(e) || at.line))
  const aloud = () => {
    const line = box.current?.querySelector('.ln.on') ?? box.current?.querySelector('.ln'), f = heard.current
    if (!line || !f || !canSpeak.get()) return
    f.value = ''
    speakInto(f, { done: (q) => { openBubble(line.getBoundingClientRect(), line.textContent?.trim() || '—', inFile(at.path, text, lineOf(line)), true); void askQuick(q) } })
    note(t.listens)
  }
  useKeys((e) => {
    const key = e.key.toLowerCase()
    if (key === 'v') aloud()
    else if (key === 'escape') closeFile()
    else return false
    return true
  })
  useLayoutEffect(() => {
    const it = box.current, line = it?.children[at.line - 1] as HTMLElement | undefined
    if (it && line) it.scrollTop = Math.max(0, line.offsetTop - it.clientHeight / 3)
    it?.focus({ preventScroll: true })
  }, [at])
  return (
    <section className="pj-file" id="fileView">
      <div className="treehead"><Button onClick={closeFile}>← {t.back}</Button><b>{at.path}</b><span>{t.lines(lines.length)}</span><Button onClick={() => fileLesson(p, at.path,
        'line')}>{t.lineByLine}</Button><Button onClick={() => fileLesson(p, at.path, 'skim')}>{t.skim}</Button></div>
      <input ref={heard} hidden />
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
