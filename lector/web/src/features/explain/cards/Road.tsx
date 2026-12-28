import { br } from 'lector:texts'
import { useTexts } from '../../../shared/texts'
import { Menu } from '../../../shared/ui/Menu'
import { short } from '../../../shared/words'
import { mapState } from '../map/state'
import { wayUp, making } from './nodes'
import { openNode, type Panel } from './player'
import { CARDS } from './texts'
import type { DeckNode } from './types'

/** What led here, where somebody is, and what comes next. A conversation that was never explained itself is no step of a longer road. */
export function Road({ p, n, name, next }: { p: Panel; n: DeckNode | undefined; name: string; next: { t: string; why?: string; go: () => void } | null }) {
  const t = useTexts(CARDS), { rootId, topic } = p.s.tree.doc, isRoot = (x: DeckNode) => x.id === rootId, told = (x: DeckNode) => !!x.world || making.has(x.id)
  const all = n ? wayUp(p.s, n) : [], up = all.length > 1 && isRoot(all[0]) && !told(all[0]) ? all.slice(1) : all, far = up.length > 3
  const nameOf = (x: DeckNode) => (isRoot(x) ? t.mainT : x.title)
  const open = (x: DeckNode) => { if (isRoot(x) && !told(x)) mapState.set((was) => ({ ...was, on: true })); else openNode(x.id) }
  const step = (x: DeckNode) => (
    <span key={x.id} style={{ display: 'contents' }}><button type="button" className="wo-up" title={br('roadT') + (isRoot(x) ? p.s.chat.title || topic : x.title)} onClick={() => open(x)}>{isRoot(x) ? t.mainT : short(x.title, 34)}</button><i>›</i></span>
  )
  const between = far && <><Menu id="woFar" list="woFarMenu" label={br('roadAll')} items={all.filter((x) => told(x) || isRoot(x)).map((x) => ({ title: nameOf(x),
    about: x.world?.kick ?? '', run: () => open(x) }))} /><i>›</i></>
  return (
    <p className={up.length || next ? 'wo-place way' : 'wo-place'} id="woPlace" aria-label={up.length || next ? br('road') : undefined} title={name}>
      {far ? <>{step(up[0])}{between}{up.slice(-2).map(step)}</> : up.map(step)}
      <span>{name}</span>
      {next && <><i>›</i><button type="button" className="wo-up wo-ahead" title={next.why || next.t} onClick={next.go}><i>{br('nextK')} </i>{short(next.t, 44)}</button></>}
    </p>
  )
}
