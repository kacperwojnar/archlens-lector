import { useEffect, useRef, useState, type MouseEvent } from 'react'
import type { Drawn } from 'lector:forms'
import type { Term } from '../../../shared/engines'
import { Form } from '../cards/Form'
import { coded, explained } from '../cards/Text'
import { More } from '../cards/Walk'
import type { Block } from '../cards/types'
import { Listing } from './Listing'
import { acts, pictures, pieces, shapeOf, stacked, walked, type Step } from './shape'
import { pick, spotName } from './state'

/** The drawing of a part. at: the step it shows; without one all of it is there, each thing with the number of the step that speaks of it. */
function Drawing({ b, at, still, end, onPick }: {
  b: Block; at?: number; /** only this state, without numbers */ still?: boolean; /** the last step of this drawing; another one goes on after it */ end?: number
  onPick?: (j: number) => void
}) {
  /* while it is still being written it is drawn again and again in the same element: each time is a new one here, or it would stay at its first step */
  const [made, setMade] = useState<{ s: Drawn } | null>(null), moved = useRef(false)
  useEffect(() => {
    if (!made) return
    const { s } = made
    if (still) s.whole?.(at)
    else if (at === undefined) s.whole?.(end)
    else if (s.ahead && end === undefined) s.ahead(at, moved.current)
    else s.go?.(at, moved.current)
    moved.current = true
  }, [made, at, still, end])
  const [drawn] = useState(() => (s: Drawn | null) => setMade(s && { s }))
  const clicked = (e: MouseEvent) => { const no = (e.target as Element).closest<HTMLElement>('.wk-i')?.querySelector<HTMLElement>('.wk-no'); if (no?.dataset.j) onPick?.(Number(no.dataset.j)) }
  return <div className={still ? 'rd-pic still' : 'rd-pic'} onClick={onPick && clicked}><Form b={{ ...b, code: null }} drawn={drawn} /></div>
}

interface Told { id: string; j: number; s: Step; many: number; on: boolean; terms: Term[] }
const Name = ({ id, j, s, many }: Told) => (
  <h3 data-aloud={spotName(id, j)}>{many > 1 && <button type="button" className="rd-no" onClick={() => pick(id, j)}>{j + 1}</button>}<span>{coded(s.h)}</span></h3>
)
function Say({ id, j, s, terms }: Told) {
  const [say] = explained([s.say], terms)
  return <>{s.say && s.say !== s.h && <p data-aloud={spotName(id, j)}>{say}</p>}<More text={s.more} /></>
}
/** The words of one step. The page reads them aloud from here. stop: scrolling to it makes it the present one. */
const Words = ({ stop, ...it }: Told & { stop?: boolean }) => (
  <div className={it.on ? 'rd-w on' : 'rd-w'} data-stop={stop ? spotName(it.id, it.j) : undefined} data-at={spotName(it.id, it.j)}><Name {...it} /><Say {...it} /></div>
)

/** A mechanism or a piece of code, told in steps. now: the step at which somebody is, -1 when they are elsewhere. chosen: they have picked it. */
export function Steps({ id, b, now, chosen, terms }: { id: string; b: Block; now: number; chosen: boolean; terms: Term[] }) {
  const w = walked(b), { code, steps } = w, shape = shapeOf(w), many = steps.length, onStep = (j: number) => pick(id, j), lit = chosen ? now : -1
  const told = (j: number): Told => ({ id, j, s: steps[j], many, terms, on: many > 1 && j === (shape === 'code' ? now : lit) })
  if (shape === 'states') {
    const list = pictures(w), stack = stacked(b)
    return (
      <div className={code && list.length === 1 ? 'rd-states two' : 'rd-states'}>
        {code && <Listing code={code} steps={steps} now={many > 1 ? lit : -1} numbers={many > 1} onStep={onStep} />}
        <div className="rd-frames" style={{ '--k': list.length > 3 ? 2 : list.length } as object}>
          {list.map((f) => {
            const it = told(f.from), one = f.to === f.from
            return (
              <div key={f.from} className={one && it.on ? 'rd-frame rd-w on' : 'rd-frame rd-w'} data-at={one ? spotName(id, f.from) : undefined}>
                {one && <Name {...it} />}
                <Drawing b={stack} at={f.to} still />
                {one ? <Say {...it} /> : <div className="rd-cols" style={{ '--k': f.to - f.from + 1 } as object}>{steps.slice(f.from, f.to + 1).map((_, k) => <Words key={k} {...told(f.from + k)} />)}</div>}
              </div>
            )
          })}
        </div>
      </div>
    )
  }
  if (shape === 'scene') {
    const list = acts(w)
    return list.map(({ from, to }) => {
      const k = to - from + 1
      return (
        <div key={from} className="rd-scene">
          <Drawing b={b} at={lit >= from && lit <= to ? lit : undefined} end={list.length > 1 ? to : undefined} onPick={onStep} />
          <div className="rd-cols" style={{ '--k': k > 4 ? 3 : k } as object}>{steps.slice(from, to + 1).map((_, j) => <Words key={j} {...told(from + j)} />)}</div>
        </div>
      )
    })
  }
  const list = pieces(w), whole = list.reduce((n, p) => n + Math.max(0, p.to - p.from + 1), 0) >= code!.lines.length
  return (
    <div className={w.scene ? 'rd-told two' : 'rd-told'}>
      <div className="rd-tale">
        {list.map((p, k) => (
          <div key={k} className="rd-piece">
            {p.steps.map((j) => <Words key={j} {...told(j)} stop={j > 0} />)}
            {p.to >= p.from && <Listing code={code!} steps={p.steps.map((j) => steps[j])} from={p.from} to={p.to} head={!k} now={p.steps.indexOf(now)} />}
          </div>
        ))}
        {!whole && <details className="dk-more"><summary>{code!.at || code!.lang}</summary><Listing code={code!} steps={[]} head={false} /></details>}
      </div>
      {w.scene && <div className="rd-aside"><Drawing b={b} at={now >= 0 ? now : undefined} onPick={onStep} /></div>}
    </div>
  )
}
