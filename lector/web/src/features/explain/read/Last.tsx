import { Deck } from 'lector:engine'
import { dw } from 'lector:forms'
import { Press } from '../../../shared/engines'
import { useTexts } from '../../../shared/texts'
import { termsOf } from '../cards/Card'
import { Clear } from '../cards/Clear'
import { goOn, WAYS } from '../cards/Cover'
import { topicsOf } from '../cards/dig'
import { want } from '../cards/make'
import { cardsOf, making } from '../cards/nodes'
import { Art } from '../cards/Pictures'
import { kidsOf, openNode, type Panel } from '../cards/player'
import { coded, explained } from '../cards/Text'
import { CARDS } from '../cards/texts'
import { Sources, Topics } from '../cards/Topics'
import type { DeckNode, Way } from '../cards/types'
import { askHere } from './edit'
import { READ } from './texts'

/** What is worth keeping, and where one can go from here. */
export function Last({ n, p, on }: { n: DeckNode; p: Panel; on: boolean }) {
  const t = useTexts(READ), cards = useTexts(CARDS), st = cardsOf(n), w = n.world!, [rule, not] = explained([st.rule, st.not], termsOf(n)), topics = topicsOf(n).length > 0
  const kids = kidsOf(p.s, n.id), ways = WAYS.filter((k) => st.ways?.[k])
  const links = w.links.map((l) => ({ ...l, title: p.s.tree.doc.nodes[l.to]?.title as string | undefined })).filter((l) => l.title)
  const go = (k: Way) => { const x = st.ways![k]!, old = kids.find((y) => y.label === x.q && y.world); if (old) openNode(old.id); else goOn(p.s, n, k) }
  return (
    <section className={`dk-sec ds-end rd-last${on ? ' on' : ''}`} data-id="end" data-stop="end|0">
      {(st.rule || st.hook) && <div className="rd-keep">
        {st.hook && <Art name={Press.named(st.hook.f) || Press.pick(st.hook.t)} size={150} moves />}
        <div>
          <p className="rd-k">{dw('stays')}</p>
          {st.rule && <h2 data-aloud="end|0">{rule}</h2>}
          {st.hook && <p className="dk-hook" data-aloud="end|0">{coded(st.hook.t)}</p>}
          {st.not && <p className="dk-not"><i>{dw('notThis')} </i><span data-aloud="end|0">{not}</span></p>}
          {w.todo && <p className="wo-todo"><b>{cards.move}</b>{coded(w.todo)}</p>}
          {st.made.length > 0 && <p className="dk-made">{cards.madeK} {st.made.join(', ')}</p>}
        </div>
      </div>}
      {topics && <><Topics s={p.s} n={n} /><Sources n={n} /></>}
      <div className="rd-next">
        {w.next.length > 0 && <div><h3>{t.askOn}</h3>{w.next.map((q) => <button key={q} type="button" className="rd-go ask" onClick={() => askHere(n, q)}>{q}</button>)}</div>}
        <div><h3>{t.addPart}</h3>
          <button type="button" className="rd-go" onClick={() => want({ a: 'check' })}>{t.checkMe}</button>
          {Deck.offers(st.cards, st.offer).filter((x) => x.a !== 'check').slice(0, 5).map((x) => <button key={x.a} type="button" className="rd-go" title={dw(`${x.a}_d`)} onClick={() => want({ a: x.a, t: x.t })}>{dw(x.a)}{x.t && <span>{x.t}</span>}</button>)}
        </div>
        {!topics && (ways.length > 0 || kids.length > 0) && <div><h3>{cards.where}</h3>
          {ways.map((k) => <button key={k} type="button" className="rd-go way" title={st.ways![k]!.why} onClick={() => go(k)}>{st.ways![k]!.q}<span>{cards[k]}</span></button>)}
          {kids.filter((x) => !ways.some((k) => st.ways![k]!.q === x.label)).map((x) => <button key={x.id} type="button" className="rd-go kid" onClick={() => openNode(x.id)}>{x.title}</button>)}
        </div>}
      </div>
      {links.length > 0 && <p className="dk-ties"><i>{cards.tiesK} </i>{links.map((l) => <button key={l.to} type="button" className="tk-link" onClick={() => openNode(l.to)}>{l.title}{l.how && ` · ${l.how}`}</button>)}</p>}
      {!making.has(n.id) && !n.of && <div className="rd-clear"><Clear p={p} n={n} /></div>}
    </section>
  )
}
