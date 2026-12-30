import { useEffect } from 'react'
import { useLook } from '../../../shared/settings/look'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import type { DeckNode } from '../cards/types'
import type { Panel } from '../cards/player'
import { dress, dropFrame, frame, loaded, mapPage } from './frame'
import { lookOf } from './look'
import { showMap } from './show'
import { Tale } from './Tale'
import './codemap.css'

/** The map of the code beside the conversation. It stays where it is while something else of the same conversation is read. n: what is
 *  on it now; nothing while another explanation lies over it. */
export function CodeMap({ p, n }: { p: Panel; n: DeckNode | undefined }) {
  const it = useStore(frame), kind = useLook(), { lang, theme } = useSettings(), { s, i } = p
  useEffect(() => dropFrame, [])
  useEffect(() => { if (n) void showMap(s, n) }, [s, n])
  /* the step that is told is the one that the map shows */
  useEffect(() => {
    if (n?.d) void mapPage().then((page) => { if (page?.board.open && !lookOf(n).draft && page.board.state.step !== i) page.board.go(i, false) })
  }, [n, i])
  useEffect(() => { void dress() }, [kind, lang, theme])
  return (
    <div className={n ? 'wo-map' : 'wo-map off'} id="woMap">
      {it && <iframe key={it.key} className="wo-frame" title="archlens" src={it.src} onLoad={(e) => void loaded(e.currentTarget)} />}
      {n && <Tale s={s} n={n} i={i} />}
    </div>
  )
}
