import { useState, type FormEvent } from 'react'
import { dw } from 'lector:forms'
import { useSettings } from '../../../shared/settings/settings'
import { useTexts } from '../../../shared/texts'
import { mendWhole } from './again'
import { cardsOf, making } from './nodes'
import type { Panel } from './player'
import { coded } from './Text'
import { CARDS } from './texts'
import type { DeckNode } from './types'

/** How their wish was understood. Who meant something else puts it right here, and the explanation is made again from that. */
export function Got({ n, p }: { n: DeckNode; p: Panel }) {
  const t = useTexts(CARDS), { got } = cardsOf(n), [open, setOpen] = useState(false)
  useSettings()
  if (!got) return null
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const now = String(new FormData(e.currentTarget).get('got') ?? '').trim()
    setOpen(false)
    if (now && now !== got) mendWhole(p.s, n, t.gotSay(got, now))
  }
  return (
    <div className="dk-got">
      {open ? (
        <form onSubmit={send}>
          <label htmlFor="dkGot">{dw('gotP')}</label>
          <textarea id="dkGot" name="got" rows={3} maxLength={500} defaultValue={got} autoFocus onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }} />
          <div><button className="btn">{dw('gotGo')}</button><button type="button" className="tk-link" onClick={() => setOpen(false)}>{dw('cancel')}</button></div>
        </form>
      ) : <p><b>{dw('gotK')}:</b> <span>{coded(got)}</span>{!making.has(n.id) && <> <button type="button" className="tk-link" title={dw('gotT')} onClick={() => setOpen(true)}>{dw('gotNo')}</button></>}</p>}
    </div>
  )
}
