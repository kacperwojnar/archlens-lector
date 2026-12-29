import type { KeyboardEvent, ReactNode } from 'react'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { Figure } from '../../../shared/ui/FigureBox'
import { clock, short } from '../../../shared/words'
import { agentOf, answerOf, showTurn, type Turn } from '../../conversations'
import { making, news } from '../cards/nodes'
import { Art } from '../cards/Pictures'
import { usual } from '../ways/usual'
import { explainAs } from '../ways/write'
import { closePanel, here, openNode } from '../cards/player'
import type { Session } from '../know'
import { places } from '../live'
import { showAnswer } from './ask'
import { grownOf } from './change'
import { askHere } from './here'
import { Marks } from './Marks'
import { nameOf } from './names'
import { MAP } from './texts'
import { figureOf, isSmall, isTold, smallOf, type Any } from './thoughts'

const plain = (s: string) => s.replace(/[#*`>|]/g, '').replace(/\s+/g, ' ').trim()

function Card({ s, n }: { s: Session; n: Any }) {
  const t = useTexts(MAP), small = isSmall(n), gen = making.has(n.id), root = n.id === s.tree.doc.rootId
  return (
    <div className={['tr-card', n.mark, here()?.id === n.id && 'on', gen && 'gen'].filter(Boolean).join(' ')} data-node={n.id}>
      <button type="button" className="tr-open" title={(small ? n.kick : n.world?.gist) || undefined} onClick={() => { if (small) showAnswer(s, n); else openNode(n.id) }}>
        <Art name={figureOf(n)} size={60} /><span><i>{gen ? t.making : nameOf.kind(n)}</i><b>{root ? t.whole : n.title}</b></span>
      </button>
      <Marks s={s} n={n}><button type="button" className="tk-link" onClick={() => { if (small) showAnswer(s, n, true); else askHere(n.id) }}>+ {t.askHere}</button></Marks>
    </div>
  )
}
/** The message from which some branches grow; it leads back to its place in the conversation. */
function Message({ s, turn, label }: { s: Session; turn: Turn | undefined; label: string }) {
  const t = useTexts(MAP), who = agentOf(s.chat), text = <p>{short(plain(turn ? answerOf(turn) : label), 120)}</p>
  if (!turn) return <div className="tr-msg"><i>{who}</i>{text}</div>
  const go = () => { closePanel(); showTurn(turn.id) }
  return (
    <div className="tr-msg go" role="button" tabIndex={0} title={t.openTalk} onClick={go} onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); go() } }}>
      <i>{[turn.role === 'user' ? t.you : who, clock(turn.at)].filter(Boolean).join(' · ')}</i>{text}
    </div>
  )
}

/** The same thoughts as a list: the messages are the trunk, and what was explained grows out of them. */
export function ListView({ s, back }: { s: Session; back: boolean }) {
  const t = useTexts(MAP), { rootId } = s.tree.doc
  useStore(news)
  useStore(places)
  const g = grownOf(s), root = g.nodes.find((n) => n.id === rootId)!, kids = new Map<string, Any[]>(), is = (n: Any) => (isTold(n) || making.has(n.id)) && (!back || n.mark === 'back')
  for (const n of [...g.nodes].sort((a, b) => a.at - b.at)) if (n.parent != null) kids.set(n.parent, [...(kids.get(n.parent) ?? []), n])
  for (const n of smallOf(g)) kids.set(n.parent, [...(kids.get(n.parent) ?? []), n])
  const shows = (n: Any): boolean => is(n) || (kids.get(n.id) ?? []).some(shows)
  const branch = (n: Any): ReactNode => {
    const more = (kids.get(n.id) ?? []).filter(shows)
    return <div className="tr-br" key={n.id}><Card s={s} n={n} />{more.length > 0 && <div className="tr-kids">{more.map(branch)}</div>}</div>
  }
  const rows = new Map<string, Any[]>()
  for (const n of (kids.get(rootId) ?? []).filter(shows)) rows.set(n.turn || '', [...(rows.get(n.turn || '') ?? []), n])
  if (is(root) && !rows.has('')) rows.set('', [])
  /* the last things the person wrote from which nothing has grown yet: a question can start there too */
  if (rows.size && !back) {
    const bare = s.turns.filter((x, i) => {
      if (x.role !== 'user' || !plain(answerOf(x))) return false
      const end = s.turns.findIndex((y, j) => j > i && y.role === 'user')
      return !s.turns.slice(i, end < 0 ? undefined : end).some((y) => rows.has(y.id))
    })
    bare.slice(-6).forEach((x) => rows.set(x.id, []))
  }
  const at = (id: string) => { const i = s.turns.findIndex((x) => x.id === id); return !id ? -1 : i < 0 ? 1e6 : i }
  if (!rows.size) {
    return (
      <div className="tr-box"><div className="tr-none">
        <Figure name="fern" size={200} /><p>{back ? t.noBack : t.none}</p>
        {s.turns.some((x) => x.role === 'assistant') && <button type="button" className="btn tk-go" onClick={() => explainAs({ whole: true, ...usual(s, { whole: true }) })}>{t.whole}</button>}
      </div></div>
    )
  }
  return (
    <div className="tr-box">
      {[...rows].sort((a, b) => at(a[0]) - at(b[0])).map(([id, list]) => {
        const first = list[0] as Any | undefined, empty = !!id && !list.length
        return (
          <div className={empty ? 'tr-row bare' : 'tr-row'} key={id || 'talk'}>
            {id ? <Message s={s} turn={s.turns.find((x) => x.id === id)} label={first && !isSmall(first) ? first.label : first?.title ?? ''} />
              : <div className="tr-msg"><i>{t.talk}</i><p>{short(s.chat.title || s.tree.doc.topic, 120)}</p></div>}
            <div className="tr-kids">
              {!id && is(root) && <div className="tr-br"><Card s={s} n={root} /></div>}
              {list.map(branch)}
              {empty && <button type="button" className="sm dash tr-from" onClick={() => askHere(id)}>+ {t.askHere}</button>}
            </div>
          </div>
        )
      })}
    </div>
  )
}
