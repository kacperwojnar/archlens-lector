import { useLayoutEffect, useRef } from 'react'
import { Strip, type Lights, type StripData } from '../../../shared/engines'
import { look } from '../../../shared/settings/look'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { cardsOf } from '../cards/nodes'
import { goToCard } from '../cards/player'
import type { DeckCard, DeckNode } from '../cards/types'
import { READ } from './texts'

/** The small pictures with which the page begins, when the answer is told in them. */
export function stripOf(n: DeckNode): StripData | null {
  const pic = cardsOf(n).key?.pic as StripData | undefined
  return pic?.kind === 'strip' ? pic : null
}
const flash = (e: Element | undefined) => {
  if (!e) return
  e.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  e.classList.add('now')
  setTimeout(() => e.classList.remove('now'), 1800)
}

/** The same pictures as under the message, with the same numbers at the same words: whoever opens the page has not left the conversation. */
export function Frames({ n, strip }: { n: DeckNode; strip: StripData }) {
  const box = useRef<HTMLDivElement>(null), { lang } = useSettings(), kind = useStore(look), text = JSON.stringify(strip)
  /* which part goes into which picture, as a text, so that the pictures are drawn again only when it changes */
  const parts = JSON.stringify(cardsOf(n).cards.flatMap((c) => (c.of && !c.re && !c.grows ? [[c.of, c.id]] : [])))
  useLayoutEffect(() => {
    const it = box.current, turns = document.getElementById('tkTurns'), all = turns?.parentElement
    if (!it) return
    let lit: Lights | null = null
    const data = JSON.parse(text) as StripData, beside = !!all && innerWidth > 900
    const more = new Map((JSON.parse(parts) as [number, string][]).reverse()), into = (i: number) => { const id = more.get(i + 1); if (id) goToCard(id) }
    it.replaceChildren()
    Strip.draw(it, data, { lang, touch: (i, on) => lit?.on(i, on), go: beside ? (i) => lit?.see(i) : null, has: (i) => more.has(i + 1), into })
    if (beside) lit = Strip.light('page', all, n.turn ? turns.querySelector<HTMLElement>(`:scope>[data-id="${CSS.escape(n.turn)}"]`) : null, data.panels.map((p) => p.q), (i) => flash(it.querySelectorAll('.cs-p')[i]))
    return () => Strip.dim('page')
  }, [text, parts, lang, kind, n.turn])
  return <div className="sx-plate rd-frames" data-aloud="cover|0" ref={box} />
}

/** Which of the pictures this part goes into, with its headline; it leads back up to it. */
export function Into({ n, c }: { n: DeckNode; c: DeckCard }) {
  const t = useTexts(READ), panel = c.of ? stripOf(n)?.panels.at(c.of - 1) : undefined
  if (!panel || !c.of) return null
  const no = c.of
  return <button type="button" className={`rd-into ${panel.x}`} title={t.intoD} onClick={(e) => flash(e.currentTarget.closest('.rd-col')?.querySelectorAll('.rd-frames .cs-p')[no - 1])}><b className="cs-n">{no}</b> {panel.h || t.toPicture(no)}</button>
}
