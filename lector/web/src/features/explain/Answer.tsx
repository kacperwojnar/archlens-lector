import { useLayoutEffect, useRef } from 'react'
import { useSettings } from '../../shared/settings/settings'
import { useTexts } from '../../shared/texts'
import type { Turn } from '../conversations'
import { Stamps } from './cards/Made'
import { explain, liveOf } from './shots'
import { OnMap } from './codemap/Buttons'
import { ReplySlides } from './SlidesButton'
import { EXPLAIN } from './texts'

/** One short answer in its place. shot.js draws it; here it is only put where it belongs, and taken along when that place moves. */
export function Answer({ id }: { id: string }) {
  const box = useRef<HTMLDivElement>(null), { lang } = useSettings()
  useLayoutEffect(() => {
    const it = liveOf(id)
    if (it) box.current?.replaceChildren(it.api.root)
  }, [id, lang])
  return <div className="nr" data-id={id} ref={box} />
}

/** Under a reply. */
export function Actions({ turn, frag }: { turn: Turn; frag?: string }) {
  const t = useTexts(EXPLAIN)
  return <><button type="button" className="btn tk-go" onClick={() => explain({ turn,
    frag })}>{t.explain}</button>{!frag && <><Stamps turn={turn} /><ReplySlides turn={turn} /><OnMap turn={turn} /></>}</>
}
