import { useRef, useState, type FormEvent } from 'react'
import { dw } from 'lector:forms'
import { useSettings } from '../../../shared/settings/settings'
import { useTexts } from '../../../shared/texts'
import { Write } from '../../../shared/ui/Write'
import { mendWhole } from './again'
import { cardsOf, making } from './nodes'
import type { Panel } from './player'
import { coded } from './Text'
import { CARDS } from './texts'
import type { DeckNode } from './types'

/** How their wish was understood. Who meant something else puts it right here, and the explanation is made again from that. */
export function Got({ n, p }: { n: DeckNode; p: Panel }) {
  const t = useTexts(CARDS), { got } = cardsOf(n), [open, setOpen] = useState(false), field = useRef<HTMLTextAreaElement>(null)
  useSettings()
  if (!got) return null
  const send = (e: FormEvent) => {
    e.preventDefault()
    const now = field.current?.value.trim()
    setOpen(false)
    if (now && now !== got) mendWhole(p.s, n, t.gotSay(got, now))
  }
  return (
    <div className="dk-got">
      {open ? (
        <form onSubmit={send}>
          <label htmlFor="dkGot">{dw('gotP')}</label>
          <Write id="dkGot" field={field} label={dw('gotP')} lines={3} most={500} text={got} focus onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }} />
          <div><button className="btn">{dw('gotGo')}</button><button type="button" className="tk-link" onClick={() => setOpen(false)}>{dw('cancel')}</button></div>
        </form>
      ) : <p><b>{dw('gotK')}:</b> <span>{coded(got)}</span>{!making.has(n.id) && <> <button type="button" className="tk-link" title={dw('gotT')} onClick={() => setOpen(true)}>{dw('gotNo')}</button></>}</p>}
    </div>
  )
}
