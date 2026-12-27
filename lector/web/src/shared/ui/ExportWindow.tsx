import { useEffect, useRef } from 'react'
import { useHost } from '../api'
import { useKeys } from '../keys'
import { useStore } from '../store'
import { useTexts } from '../texts'
import { COMMON } from '../texts/common'
import { Button } from './controls'
import { note } from './toast'
import { notes } from './export'

export function ExportWindow() {
  const now = useStore(notes), t = useTexts(COMMON), save = useHost()?.saveFile, box = useRef<HTMLTextAreaElement>(null)
  useKeys((e) => { if (e.key === 'Escape') notes.set(null); return e.key === 'Escape' }, !!now)
  useEffect(() => {
    if (!now) return
    box.current?.focus()
    box.current?.setSelectionRange(0, 0)
  }, [now])
  if (!now) return null

  const text = () => box.current?.value ?? now.text
  const copy = () => navigator.clipboard.writeText(text()).then(() => note(t.copied), () => { box.current?.select(); note(t.copyByHand) })
  const download = () => save?.(now.name, text()).catch((e: { code?: string } | null) => {
    if (e?.code !== 'declined') note(e?.code === 'rate_limited' ? t.saveWaits : t.noSaving)
  })
  return (
    <section className="modal" role="dialog" aria-modal="true" aria-label={t.notes}>
      <div className="mbox">
        <div className="treehead">
          <b>{t.notes}</b><span>{t.notesAbout}</span>
          <Button onClick={() => void copy()}>{t.copy}</Button>
          {save && <Button onClick={() => void download()}>{t.download}</Button>}
          <button type="button" className="sm" id="exClose" onClick={() => notes.set(null)}>{t.close}</button>
        </div>
        <textarea id="exText" key={now.name + now.text.length} ref={box} spellCheck={false} aria-label={t.notes} defaultValue={now.text} />
      </div>
    </section>
  )
}
