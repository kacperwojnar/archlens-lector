import type { ReactNode } from 'react'
import { useTexts } from '../../../shared/texts'
import type { Session } from '../know'
import { setMark } from './change'
import { MAP } from './texts'
import type { Any } from './thoughts'

/** Whether it is clear now, or something to come back to. */
export function Marks({ s, n, children }: { s: Session; n: Any; children?: ReactNode }) {
  const t = useTexts(MAP)
  return (
    <div className="marks">
      {([['ok', t.clear], ['back', t.again]] as const).map(([mark, name]) => <button key={mark} type="button" className={mark} aria-pressed={n.mark === mark} onClick={() => setMark(s, n, mark)}>{name}</button>)}
      {children}
    </div>
  )
}
