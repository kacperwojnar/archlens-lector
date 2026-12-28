import { useTexts } from '../../../shared/texts'
import { toldCount } from '../map/change'
import { Marks } from '../map/Marks'
import { mapState } from '../map/state'
import { MAP } from '../map/texts'
import type { Panel } from './player'
import type { DeckNode } from './types'

/** Whether it is clear now, and where it stands among the others: asked when somebody has come to the end. */
export function Clear({ p, n }: { p: Panel; n: DeckNode }) {
  const t = useTexts(MAP)
  return (
    <>
      <span className="markq">{t.isClear}</span><Marks s={p.s} n={n} />
      {toldCount(p.s) > 1 && <button type="button" className="more" onClick={() => mapState.set((was) => ({ ...was, on: true }))}>{t.onMap}</button>}
    </>
  )
}
