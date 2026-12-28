import { useEffect, useRef, type FormEvent } from 'react'
import { Shot } from '../../../shared/engines'
import { useKeys } from '../../../shared/keys'
import { useTexts } from '../../../shared/texts'
import { Mic } from '../../../shared/ui/Mic'
import { askOver, explain } from '../shots'
import { EXPLAIN } from '../texts'
import { homeOf, nodeOf } from './nodes'
import type { Panel } from './player'
import { CARDS } from './texts'
import type { DeckNode } from './types'

/** Under a page that nobody has made yet a question can be asked all the same. It is about the explanation that is there. */
export function LooseFoot({ p, n }: { p: Panel; n: DeckNode }) {
  const t = useTexts(CARDS), shot = useTexts(EXPLAIN), field = useRef<HTMLTextAreaElement>(null), home = nodeOf(p.s, homeOf(n.id)) ?? nodeOf(p.s, n.parent),
    holder = innerWidth < 700 ? t.askHereS : t.askHereQ
  useEffect(() => { if (field.current) Shot.grows(field.current) }, [])
  useKeys((e) => { if (e.key.toLowerCase() !== 'q') return false; field.current?.focus(); return true })
  if (!home?.world) return null
  const take = () => { const f = field.current, q = f?.value.trim() ?? ''; if (f) f.value = ''; return q }
  const send = (e: FormEvent) => {
    e.preventDefault()
    const q = take()
    if (q) askOver(home.id, q)
  }
  return (
    <div className="wo-foot">
      <form className="wo-ask" id="woAsk" onSubmit={send}>
        <textarea id="woQ" ref={field} rows={1} placeholder={holder} aria-label={holder} /><Mic field={field} />
        <button type="button" className="sm hard" id="woReal" title={shot.realAbout} onClick={() => explain({ q: take(), node: home.id, want: 'real' })}>{shot.real}</button><button className="btn" id="woQgo">{t.askMore}</button>
      </form>
    </div>
  )
}
