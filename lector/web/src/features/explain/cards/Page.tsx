import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { dw } from 'lector:forms'
import { useSettings } from '../../../shared/settings/settings'
import { CardActs, CardHead, Missing, RunWords, Soon, termsOf, useRun } from './Card'
import { Cover, End, Wait } from './Cover'
import { SourceLine } from './Topics'
import { Form } from './Form'
import { faceOf, stopsOf } from './nodes'
import { BigPicture, Drawing, picData } from './Pictures'
import { goTo, here, type Panel } from './player'
import { explained, Paragraphs, Rich } from './Text'
import type { CardStop, DeckCard, DeckNode } from './types'
import { isWalk, More, WalkWords } from './Walk'

function Section({ n, c, on }: { n: DeckNode; c: DeckCard; on: boolean }) {
  const x = faceOf(n, c), { b } = x, frames = stopsOf(n).filter((s) => s.id === c.id && s.f), [j, setJ] = useState(0), f = frames[j]?.f, terms = termsOf(n)
  const { drawn, value } = useRun(f ? j : -1, setJ), data = picData(c, b)
  return (
    <section className={`dk-sec ds-card${c.re ? ' ds-sub' : ''}${on ? ' on' : ''}`} data-id={c.id}>
      <div className="dk-l">
        <CardHead n={n} c={c} />
        <div className="dk-t">
          {f && isWalk(b) ? <WalkWords c={c} x={x} f={f} terms={terms} /> : f ? <RunWords n={n} c={c} f={f} value={value} /> : <><h2 style={{ '--n': x.h.length } as object}>{explained([x.h], terms)}</h2><BigPicture data={data} waits={!!c.inking} />{x.rich ? <Rich text={x.say} /> : x.say && <Paragraphs text={x.say} terms={terms} />}<More text={x.more} /></>}
          <Missing n={n} c={c} />
          <Drawing c={c} />
          <SourceLine n={n} c={c} />
        </div>
        {c.at && <p className="wo-loc">{c.at}</p>}
        <CardActs n={n} c={c} />
      </div>
      {b && b.block !== 'pic' && (
        <div className="dk-r">
          <Form b={x.rich && isWalk(b) ? { ...b, alone: true } : b} drawn={f ? drawn : undefined} />
          {f && <div className="df-steps"><button type="button" className="df-b" aria-label={dw('prevOne')} disabled={!j} onClick={() => setJ(j - 1)}>‹</button><button type="button" className="df-n" disabled={j + 1 >= frames.length} onClick={() => setJ(j + 1)}>{dw('nextOne')}</button><span>{dw('stepOf', j + 1, frames.length)}</span></div>}
        </div>
      )}
      {!b && c.grows && !c.rich && <Soon />}
    </section>
  )
}

/** All cards one under another. Read by scrolling, it takes the player along: the arrows then speak of the card before the eyes. */
export function Page({ n, p, list, onWish }: { n: DeckNode; p: Panel; list: CardStop[]; onWish: () => void }) {
  useSettings()
  const box = useRef<HTMLDivElement>(null), by = useRef(''), due = useRef<ReturnType<typeof setTimeout>>(undefined), now = list[p.i]?.id ?? 'cover'
  useLayoutEffect(() => {
    const it = box.current, sec = it && [...it.querySelectorAll<HTMLElement>('.dk-sec')].find((e) => e.dataset.id === now)
    const top = sec ? Math.max(0, sec.offsetTop - (now === 'cover' ? 200 : 14)) : 0
    if (!it || !sec || by.current === now || Math.abs(it.scrollTop - top) < 2) { by.current = ''; return }
    it.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    by.current = `>${now}`
    const timer = setTimeout(() => { by.current = '' }, 900)
    return () => clearTimeout(timer)
  }, [now])
  useEffect(() => () => clearTimeout(due.current), [])
  const read = () => {
    const it = box.current
    if (!it || by.current.startsWith('>') || !here()) return
    const all = [...it.querySelectorAll<HTMLElement>('.dk-sec')], y = it.scrollTop, end = y + it.clientHeight >= it.scrollHeight - 4
    const id = (end ? all.at(-1) : all.filter((e) => e.offsetTop <= y + it.clientHeight * 0.3).at(-1))?.dataset.id, i = list.findIndex((s) => s.id === id)
    if (!id || i < 0 || id === now) return
    by.current = id
    goTo(i)
  }
  const scrolled = () => { clearTimeout(due.current); due.current = setTimeout(read, 120) }
  return (
    <div className="wo-sc dk pg" ref={box} onScroll={scrolled}>
      {[...new Map(list.map((s) => [s.id, s])).values()].map((s) => {
        if (s.k === 'card') return <Section key={s.id} n={n} c={s.c!} on={s.id === now} />
        return <section key={s.id} className={`dk-sec ds-${s.k}${s.id === now ? ' on' : ''}`} data-id={s.id}>{s.k === 'cover' ? <Cover n={n} p={p} /> : s.k === 'end' ? <End n={n} p={p} onWish={onWish} /> : <Wait n={n} j={s.job!} />}</section>
      })}
    </div>
  )
}
