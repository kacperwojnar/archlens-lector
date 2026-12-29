import { dw } from 'lector:forms'
import { dgSure } from 'lector:texts'
import { Press } from '../../../shared/engines'
import { useTexts } from '../../../shared/texts'
import { Form } from '../cards/Form'
import { termsOf } from '../cards/Card'
import { Came } from '../cards/Cover'
import { Got } from '../cards/Got'
import { cardsOf, faceOf, making } from '../cards/nodes'
import { goToCard, type Panel } from '../cards/player'
import { Art } from '../cards/Pictures'
import { coded, explained } from '../cards/Text'
import type { DeckNode } from '../cards/types'
import { isWalk } from '../cards/Walk'
import { Steps } from './Steps'
import { Frames, stripOf } from './Frames'
import { READ } from './texts'

/** What the parts are, by their headlines: whoever reads only these has the answer. */
export function Contents({ n, now, look }: { n: DeckNode; now: string; look: string }) {
  const t = useTexts(READ), { cards, rule } = cardsOf(n), gen = making.has(n.id), item = (id: string, name: string, no: string, of?: number) => (
    <li key={id}><button type="button" aria-current={id === now ? 'step' : undefined} onClick={() => goToCard(id)}>
      <i>{no}</i><span>{coded(name)}{of && look === 'rd-list' ? <small>{t.toPicture(of)}</small> : null}</span>
    </button></li>
  )
  const own = cards.find((c) => c.id === now)?.re
  let no = 0
  return (
    <nav className={look} aria-label={t.contents}>
      <ol>
        {look === 'rd-rail' && item('cover', t.inShort, '')}
        {cards.filter((c) => !c.re).map((c) => {
          const it = item(c.id, faceOf(n, c).h, String(++no), stripOf(n) ? c.of : undefined)
          return c.id === own ? <li key={c.id}><button type="button" aria-current="step" onClick={() => goToCard(c.id)}><i>{no}</i><span>{coded(faceOf(n, c).h)}</span></button></li> : it
        })}
        {gen && <li className="gen">{dw('making')}…</li>}
        {look === 'rd-rail' && !gen && rule && item('end', dw('stays'), '')}
      </ol>
    </nav>
  )
}

/** The answer, at once and complete: one sentence, how it comes about, and the picture on which it can be seen. */
export function First({ n, p, on }: { n: DeckNode; p: Panel; on: boolean }) {
  const strip = stripOf(n), w = n.world!, st = cardsOf(n), kick = w.kick || w.title || n.title
  const [first, second] = explained([kick, w.gist], termsOf(n)), { key } = st, sure = dgSure(st)
  if (strip) {
    return (
      <section className={`dk-sec ds-cover rd-first rd-told-in${on ? ' on' : ''}`} data-id="cover" data-stop="cover|0">
        <h1 className="kick" data-aloud="cover|0">{first}</h1>
        {w.gist && w.gist !== kick && <p className="wo-gist" data-aloud="cover|0">{second}</p>}
        <Frames n={n} strip={strip} />
        <Came n={n} p={p} />
        <Contents n={n} now="" look="rd-list" />
        <Got n={n} p={p} />
        {sure && <p className="dg-sure">{sure}</p>}
      </section>
    )
  }
  return (
    <section className={`dk-sec ds-cover rd-first${on ? ' on' : ''}`} data-id="cover" data-stop="cover|0">
      <div className="rd-band">
        {st.hook && <Art name={Press.named(st.hook.f) || Press.pick(st.hook.t)} size={132} />}
        <h1 className="kick" data-aloud="cover|0" style={{ '--n': kick.length } as object}>{first}</h1>
        {w.gist && w.gist !== kick && <p className="wo-gist" data-aloud="cover|0">{second}</p>}
      </div>
      <Came n={n} p={p} />
      {key && <figure className="rd-key">
        {typeof key.h === 'string' && key.h && <figcaption>{coded(key.h)}</figcaption>}
        {isWalk(key) ? <Steps id="key" b={key} now={-1} chosen={false} terms={termsOf(n)} /> : <Form b={key} />}
      </figure>}
      <Got n={n} p={p} />
      {sure && <p className="dg-sure">{sure}</p>}
      <Contents n={n} now="" look="rd-list" />
    </section>
  )
}
