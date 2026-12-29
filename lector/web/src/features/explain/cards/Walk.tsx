import { dw } from 'lector:forms'
import type { Frame, Term } from '../../../shared/engines'
import { useSettings } from '../../../shared/settings/settings'
import { coded, explained } from './Text'
import type { Block, DeckCard } from './types'

/* A card that takes code and a drawing apart, one step at a time. The drawing is made by lector/web/deck/walk.js; here are the words. */
export const isWalk = (b: Block | null | undefined): boolean => b?.block === 'walk'

/** What somebody may want to know beyond the card. It waits behind a click, and the voice does not read it. */
export function More({ text }: { text?: string }) {
  if (!text) return null
  return <details className="dk-more"><summary>{dw('moreK')}</summary><div>{text.split(/\n+/).filter((x) => x.trim()).map((x, i) => <p key={i}>{coded(x)}</p>)}</div></details>
}

/** The words of one step. The first step also says why they look at this at all. */
export function WalkWords({ c, x, f, terms }: { c: DeckCard; x: { h: string; say: string; b: Block | null }; f: Frame; terms: Term[] }) {
  useSettings()
  const { s } = f, count = (x.b!.steps as object[]).length, before = !f.j && x.say ? [x.say] : [], said = s.say ?? '', texts = [...before, ...said.split(/\n+/)].filter((t) => t.trim())
  return (
    <>
      <h2 style={{ '--n': s.title.length } as object}>{explained([s.title], terms)}</h2>
      <div className="dk-say" key={`${c.id}|${f.j}`}>
        {explained(texts, terms).map((t, i) => <p key={i} className={i < before.length ? 'wk-why' : undefined}>{t}</p>)}
      </div>
      <More text={s.more} />
      <div className="wk-of"><b>{coded(x.h)}</b><i>{dw('stepK', f.j + 1, count)}</i></div>
    </>
  )
}
