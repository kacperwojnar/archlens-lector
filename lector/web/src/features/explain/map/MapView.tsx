import { useEffect, useRef } from 'react'
import { md } from 'lector:texts'
import { Mind, type MindMap } from '../../../shared/engines'
import { useKeys } from '../../../shared/keys'
import { useLook } from '../../../shared/settings/look'
import { settings, useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { textsNow } from '../../../shared/texts'
import { hush, say } from '../../../shared/voice'
import { refresh } from '../cards/again'
import { cardsOf, isDeck, news } from '../cards/nodes'
import { goToCard, here, openNode } from '../cards/player'
import { isStale } from '../cards/versions'
import type { Session } from '../know'
import { places } from '../live'
import { askHere, setInks } from './here'
import { follow, join, showAnswer } from './ask'
import { branchOf, grownOf, place, setMark, type Mark } from './change'
import { MAP } from './texts'
import { isSmall, isTold, thoughtsOf } from './thoughts'

/** One card of the map has been clicked, or a stop on it. */
function open(s: Session, id: string, stop: number | null): void {
  const n = branchOf(s, id)
  if (!n) return
  if (isSmall(n)) { showAnswer(s, n); return }
  openNode(id)
  const c = stop != null && isDeck(n) ? cardsOf(n).cards.filter((x) => !x.re)[stop] : undefined
  if (c) goToCard(c.id)
}
function tools(s: Session, id: string) {
  const n = branchOf(s, id), t = textsNow(MAP)
  if (!n) return []
  const marks: [Mark, string][] = isTold(n) ? [['ok', t.clear], ['back', t.again]] : []
  return [
    ...(!isSmall(n) && n.lesson ? [] : [{ label: `+ ${t.askHere}`, run: () => { if (isSmall(n)) showAnswer(s, n, true); else askHere(n.id) } }]),
    ...(!isSmall(n) && isDeck(n) && isStale(s, n) ? [{ label: `↻ ${md('fresh')}`, run: () => refresh(s, n) }] : []),
    ...marks.map(([mark, label]) => ({ label, on: n.mark === mark, run: () => setMark(s, branchOf(s, id) ?? n, mark) })),
  ]
}

/** The thoughts of one conversation, drawn by mind.js, which archlens and the days use as well. */
export function MapView({ s, back }: { s: Session; back: boolean }) {
  const { lang } = useSettings(), kind = useLook(), host = useRef<HTMLDivElement>(null), mind = useRef<MindMap | null>(null)
  const now = useStore(news)
  useStore(places)
  useEffect(() => {
    const it = Mind.mount(host.current!, {
      lang: () => settings.get().lang, inks: () => setInks(s), open: (id, stop) => open(s, id, stop),
      grow: (slip, at) => { const n = branchOf(s, slip.parent ?? ''); if (n && !isSmall(n)) follow(s, n, slip.q ?? slip.title, at) },
      tools: (x) => tools(s, x.id), connect: (a, b) => join(s, a, b), placed: (at) => place(s, at, true), moved: (at) => place(s, at),
      speak: async (text, alive) => (settings.get().sound ? (await say(text)) && alive() : false), hush,
    })
    mind.current = it
    return () => { it.destroy(); hush(); mind.current = null }
  }, [s, lang, kind])
  useEffect(() => { mind.current?.set(thoughtsOf(grownOf(s, here()?.id ?? s.tree.doc.rootId), back)) }, [s, back, now, lang, kind])
  useKeys((e) => (e.key === ' ' || e.key === 'Enter') && e.target instanceof HTMLButtonElement ? false : e.key !== '/' && (mind.current?.key(e) ?? false))
  return <div className="tr-mind" ref={host} />
}
