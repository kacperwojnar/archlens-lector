import { useEffect, useRef, useState } from 'react'
import { connected } from '../../shared/api'
import { go } from '../../shared/navigation'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { talk } from '../../features/conversations'
import { pick, type About } from './about'
import { askTopic } from './go'
import { NEW } from './texts'

/** The words of the conversation are missing, but the project it was about may be here. Then that can be asked about at once, and whatever is pasted instead belongs to it. */
export function AskProject() {
  const t = useTexts(NEW), { chat } = useStore(talk), field = useRef<HTMLInputElement>(null), key = chat ? `${chat.source}|${chat.id}` : '', [found, setFound] = useState<{ of: string; about: About } | null>(null), title = chat?.title ?? ''
  useEffect(() => {
    const [source, id] = key.split('|')
    if (!id) return
    let gone = false
    void connected().then(({ local }) => local?.get<{ key?: string; name?: string }>(`api/brief?${new URLSearchParams({ source, id, short: '1' })}`)
      .then((d) => { if (!gone && d.key) setFound({ of: key, about: { key: d.key, name: d.name ?? '' } }) }, () => {}))
    return () => { gone = true }
  }, [key])
  const about = found?.of === key ? found.about : null
  if (!about) return <><p>{t.noWords}</p><div className="tk-do"><button type="button" className="btn" onClick={() => go({ v: 'new' })}>{t.paste}</button></div></>
  return (
    <>
      <p>{t.wordless(about.name)}</p>
      <form className="pj-ask" onSubmit={(e) => { e.preventDefault(); askTopic(field.current?.value.trim() || t.asks[0], about) }}><input type="text" ref={field} placeholder={t.ask} aria-label={t.ask} /><button className="btn tk-go">{t.go}</button></form>
      <div className="nw-ex">{[...(title ? [title] : []), ...t.asks].map((q) => <button key={q} type="button" className="dash" onClick={() => askTopic(q, about)}>{q}</button>)}</div>
      <p className="tk-fine">{t.bySelf} <button type="button" className="tk-link" onClick={() => { pick(about); go({ v: 'new' }) }}>{t.haveCopy}</button></p>
    </>
  )
}
