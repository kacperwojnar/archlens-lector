import { useEffect, useLayoutEffect, useRef } from 'react'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { cardsOf } from '../cards/nodes'
import { reading } from '../cards/aloud'
import { goTo, here, type Panel } from '../cards/player'
import type { CardStop, DeckNode } from '../cards/types'
import { Contents, First } from './First'
import { Last } from './Last'
import { useMarks } from './marks'
import { Coming, Part } from './Part'
import { picked, skim, spotName } from './state'
import './read.css'

const clock = () => Date.now()
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** The whole explanation on one page. Scrolling it takes the player along, and who goes on with a key or by listening is taken to the place. */
export function Reading({ n, p, list }: { n: DeckNode; p: Panel; list: CardStop[] }) {
  useSettings()
  const box = useRef<HTMLDivElement>(null), by = useRef(''), quiet = useRef({ till: 0, at: 0 }), due = useRef<ReturnType<typeof setTimeout>>(undefined), brief = useStore(skim)
  const s = list.at(p.i), now = s ? spotName(s.id, s.j) : 'cover|0', id = s?.id ?? 'cover', { cards } = cardsOf(n)
  useMarks(box, n)
  useLayoutEffect(() => {
    const it = box.current, was = by.current
    by.current = ''
    if (!it || was === now) return
    /* what was picked holds until somebody scrolls on: a scroll from before the click is read a moment later, and would take its neighbour instead */
    clearTimeout(due.current)
    quiet.current = { till: clock(), at: it.scrollTop }
    const e = it.querySelector<HTMLElement>(`[data-at="${now}"]`) ?? [...it.querySelectorAll<HTMLElement>('.dk-sec')].find((x) => x.dataset.id === id)
    if (!e) return
    const room = it.getBoundingClientRect(), r = e.getBoundingClientRect(), sec = e.closest<HTMLElement>('.dk-sec')!, first = !e.dataset.at || now.endsWith('|0')
    /* a step that is in sight already stays where it is */
    if (!first && r.top > room.top + 60 && r.bottom < room.bottom - 30) return
    const top = it.scrollTop + (first ? sec.getBoundingClientRect().top - room.top - 10 : r.top - room.top - it.clientHeight * 0.22)
    const to = id === 'cover' ? 0 : Math.max(0, Math.min(top, it.scrollHeight - it.clientHeight))
    quiet.current = { till: clock() + 700, at: to }
    it.scrollTo({ top: to, behavior: calm() ? 'auto' : 'smooth' })
  }, [now, id])
  useEffect(() => () => clearTimeout(due.current), [])
  const read = () => {
    const it = box.current, p = here()
    /* who listens may look around: the voice goes on where it was */
    if (!it || !p || reading.get()) return
    /* the page is on its way to a step by itself; whoever scrolls on meanwhile is followed right after that */
    const { till, at: aim } = quiet.current, rest = till - clock()
    if (rest > 0) { due.current = setTimeout(read, rest + 20); return }
    if (till && Math.abs(it.scrollTop - aim) < 6) return
    quiet.current.till = 0
    const room = it.getBoundingClientRect(), line = room.top + room.height * 0.36, all = [...it.querySelectorAll<HTMLElement>('[data-stop]')]
    const end = it.scrollTop > 4 && it.scrollTop + it.clientHeight >= it.scrollHeight - 4
    const e = end ? all.at(-1) : it.scrollTop < 40 ? all.at(0) : all.filter((x) => x.getBoundingClientRect().top <= line).at(-1)
    const at = e?.dataset.stop ?? '', i = list.findIndex((x) => spotName(x.id, x.j) === at)
    if (i < 0 || at === now) return
    by.current = at
    picked.set('')
    goTo(i)
  }
  const scrolled = () => { clearTimeout(due.current); due.current = setTimeout(read, 60) }
  let no = 0
  return (
    <div className={brief ? 'wo-sc dk pg rd skim' : 'wo-sc dk pg rd'} ref={box} onScroll={scrolled} tabIndex={-1}>
      <Contents n={n} now={id} look="rd-rail" />
      <div className="rd-col">
        {[...new Map(list.map((x) => [x.id, x])).values()].map((x) => {
          if (x.k === 'cover') return <First key={x.id} n={n} p={p} on={id === x.id} />
          if (x.k === 'end') return <Last key={x.id} n={n} p={p} on={id === x.id} />
          if (x.k === 'wait') return <Coming key={x.id} n={n} j={x.job!} />
          const c = x.c!
          return <Part key={x.id} n={n} c={c} no={c.re || (cards.length === 1 && !c.re) ? 0 : ++no} now={id === c.id ? s!.j : -1} on={id === c.id} />
        })}
      </div>
    </div>
  )
}
