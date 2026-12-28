import { Fragment } from 'react'
import { dg, dgDate, dgSure, type Source } from 'lector:texts'
import { useHost } from '../../../shared/api'
import { useSettings } from '../../../shared/settings/settings'
import type { Session } from '../know'
import { dig, knownOf, topicsOf } from './dig'
import { cardsOf } from './nodes'
import type { DeckCard, DeckNode } from './types'

/* dgKept lets only addresses with http in, so these links lead nowhere else */
const Link = ({ x }: { x: Source }) => <a href={x.u} title={x.u} target="_blank" rel="noopener noreferrer">{x.t}</a>

/** The pages on which one chapter rests. */
export function SourceLine({ n, c }: { n: DeckNode; c: DeckCard }) {
  const st = cardsOf(n), i = st.cards.filter((x) => !x.re && !x.story).indexOf(c) + 1, list = i ? (st.src ?? []).filter((x) => x.c.includes(i)).slice(0, 3) : []
  if (!list.length) return null
  return <p className="dg-src"><i>{dg('srcC')}</i>{list.map((x, k) => <Fragment key={x.u}>{k > 0 && ', '}<Link x={x} /></Fragment>)}</p>
}

/** What lies further: what one should know, and what one may. */
export function Topics({ s, n }: { s: Session; n: DeckNode }) {
  const all = topicsOf(n)
  if (!all.length) return null
  return (
    <>
      <h3>{dg('map')}</h3>
      {(['must', 'may'] as const).map((g) => {
        const list = all.filter((x) => x.g === g)
        return list.length > 0 && (
          <section key={g} className={`dg-g ${g}`}>
            <p className="dg-gh"><b>{dg(g)}</b> <i>{dg(`${g}D`)}</i></p>
            <div className="dg-map">
              {list.map((x) => {
                const { is } = knownOf(s, n, x)
                return (
                  <button key={x.q} type="button" className={`dg-t s-${is}`} onClick={() => dig(s, n, x)}>
                    <b>{x.q}</b><span>{x.gain}</span>{x.why && <span className="dg-y">{x.why}</span>}
                    <span className="dg-f"><i className="dg-s">{dg(is)}</i>{x.min > 0 && <span>{dg('min', x.min)}</span>}{x.know && <span>{dg('know')}{x.know}</span>}{x.mine && <span className="mine">{dg('mine')}{x.mine}</span>}</span>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </>
  )
}
/** What it rests on: pages that were looked up, or the memory of the model. */
export function Sources({ n }: { n: DeckNode }) {
  const st = cardsOf(n), sure = dgSure(st), { web } = useSettings(), here = useHost()
  if (!st.src && !sure) return null
  return (
    <section className="dg-from">
      <h3>{dg('src')}</h3>
      <p className="dg-sure">{sure}{!st.seen && here?.local && web === false && `. ${dg('memWhy')}`}</p>
      {st.src && <ul>{st.src.map((x) => <li key={x.u}><Link x={x} /> <i>{[new URL(x.u).hostname.replace(/^www\./, ''), x.d && dgDate(x.d)].filter(Boolean).join(', ')}</i></li>)}</ul>}
    </section>
  )
}
