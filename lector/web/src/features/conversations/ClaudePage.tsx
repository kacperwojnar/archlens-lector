import { useEffect, useRef } from 'react'
import { useHost } from '../../shared/api'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { Button } from '../../shared/ui/controls'
import { copyText } from '../../shared/ui/copy'
import { cloudSays } from './cloudSays'
import { file, fileSays, forgetFile, isBusy, sendFiles } from './exportFile'
import { FileDrop } from './FileDrop'
import { list } from './store'
import { TALKS } from './texts'

const PRIVACY = 'https://claude.ai/settings/data-privacy-controls'
const extensions = () => `${/Edg\//.test(navigator.userAgent) ? 'edge' : /OPR\//.test(navigator.userAgent) ? 'opera' : 'chrome'}://extensions`

function Path({ text, onShow }: { text: string; onShow?: () => void }) {
  const t = useTexts(TALKS)
  return <div className="tk-path"><code>{text}</code><Button onClick={() => void copyText(text)}>{t.addCopy}</Button>{onShow && <Button onClick={onShow}>{t.addShow}</Button>}</div>
}

function ByFile() {
  const t = useTexts(TALKS), s = useStore(file), pick = useRef<HTMLInputElement>(null)
  return (
    <details className="tk-file" open={isBusy(s) || !!s.bad || undefined}>
      <summary>{t.fullFile}</summary>
      <p>{t.fullP}</p>
      <ol className="tk-full"><li>{t.full1} <a href={PRIVACY} target="_blank" rel="noopener">{t.full1A}</a></li><li>{t.full2}</li><li>{t.full3}</li></ol>
      <div className="tk-do">
        <Button look="btn" onClick={() => pick.current?.click()}>{t.fullPick}</Button>
        <input ref={pick} type="file" accept=".zip,.json,.jsonl" multiple hidden onChange={(e) => { void sendFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
        <span className={s.bad ? 'tk-exp bad' : 'tk-exp'} role="status">{fileSays(s)}</span>
      </div>
      <p className="tk-fine">{t.fullNext}</p>
    </details>
  )
}

/** The conversations that lie at Claude: the add-on for the browser in three steps, or a file. */
export function ClaudePage() {
  const t = useTexts(TALKS), { cloud } = useStore(list), here = useHost()
  useEffect(forgetFile, [])
  const show = () => { here?.local?.post('api/claude/addon', {}).catch(() => {}) }
  return (
    <FileDrop className="page narrow" id="fullView">
      <h1 className="pg-h">{t.fullH}</h1>
      <div className="tk-none">
        <p>{t.addP}</p>
        <p className={cloud?.here ? 'tk-cloud on' : 'tk-cloud'} role="status">{cloudSays(cloud)}</p>
        <ol className="tk-full" hidden={!!cloud?.here && cloud.on !== 'signin'}>
          <li>{t.add1}<Path text={extensions()} /></li>
          <li>{t.add2}<Path text={cloud?.folder ?? ''} onShow={show} /></li>
          <li>{t.add3} <a href="https://claude.ai/" target="_blank" rel="noopener">claude.ai</a></li>
        </ol>
        <p className="tk-fine">{t.addFine}</p>
        <p className="tk-fine">{t.addRisk}</p>
        <ByFile />
      </div>
    </FileDrop>
  )
}
