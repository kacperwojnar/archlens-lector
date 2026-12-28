import { useTexts } from '../shared/texts'
import { COMMON } from '../shared/texts/common'
import { APP } from './texts'

/** The days are counted by the server of this computer; without it there is only the way to it. */
export function NoServer() {
  const t = useTexts(COMMON), mine = useTexts(APP)
  return <section className="page narrow"><h1 className="pg-h">{t.days}</h1><p className="pg-none">{mine.noServer}</p></section>
}
