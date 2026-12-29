import { Deck } from 'lector:engine'
import { dw } from 'lector:forms'
import { br, brNext, dgSure } from 'lector:texts'
import { Press } from '../../../shared/engines'
import { useTexts } from '../../../shared/texts'
import { short } from '../../../shared/words'
import { isTopic } from '../facts'
import type { Session } from '../know'
import { mapState } from '../map/state'
import { MAP } from '../map/texts'
import { askOver } from '../shots'
import { aimed } from './again'
import { changeLesson, lesson } from './brief'
import { dig, nextTopic, topicsOf } from './dig'
import { Sources, Topics } from './Topics'
import { termsOf } from './Card'
import { Got } from './Got'
import { another, drop, explainCards, jobName, retry, want } from './make'
import { cardsOf, faceOf, isLesson, making, turnOfNode, wayUp } from './nodes'
import { Art, picData } from './Pictures'
import { closePanel, goToCard, kidsOf, openNode, type Panel } from './player'
import { showWords } from './quote'
import { coded, explained } from './Text'
import { CARDS } from './texts'
import type { DeckCard, DeckNode, Job, Way } from './types'

/* What stands before the first card, after the last one, and in the place of one that is being made. */
const MARK: Record<string, string> = { done: '✓', said: '„”', open: '…', you: '→' }

/** What came back in the message, and what waits for the person. */
export function Came({ n, p }: { n: DeckNode; p: Panel }) {
  const t = useTexts(CARDS), { came } = cardsOf(n), turn = turnOfNode(p.s, n)
  if (!came.length) return null
  return (
    <ul className="sh-came">
      {came.map((c, i) => {
        const inside = <><i>{MARK[c.k]}</i><em>{t[`came_${c.k}` as 'came_done']}</em><span>{coded(c.t)}</span></>
        return <li key={i} className={c.k}>{c.q && turn ? <button type="button" title={t.showWhere} onClick={(e) => showWords(turn.id, c.q, e.currentTarget)}>{inside}</button> : <div>{inside}</div>}</li>
      })}
    </ul>
  )
}
/** The figure on which the picture of each card turns, one that no other card has where there is one. */
function minis(n: DeckNode, cards: DeckCard[]): Map<string, string> {
  const used = new Set<string>()
  return new Map(cards.map((c) => {
    const p = picData(c, faceOf(n, c).b) as { items?: { f: string; x?: string }[]; of?: { f: string } } | null, items = p?.items ?? []
    const all = [...items.filter((y) => y.x === 'main' || y.x === 'bad'), ...(p?.of ? [p.of] : []), ...items].map((y) => y.f), f = all.find((y) => !used.has(y)) ?? all[0] ?? ''
    used.add(f)
    return [c.id, f]
  }))
}

export function Cover({ n, p }: { n: DeckNode; p: Panel }) {
  const t = useTexts(CARDS), st = cardsOf(n), w = n.world!, kick = w.kick || w.title || n.title, gen = making.has(n.id)
  const { cards } = st, mini = minis(n, cards), lesson = isLesson(n), terms = termsOf(n)
  const [first, second] = explained([kick, w.gist], terms), whom = st.whom || (st.who ? dw(`${st.who}T`) : ''), settled = [n.brief?.kind, n.brief?.goal].filter((x) => !!x).map((x) => br(x!)).join(' · '), sure = dgSure(st)
  return (
    <>
      <div className="dk-l">
        <p className="wo-kick">{t.inOne}</p>
        <h1 className="kick" style={{ '--n': kick.length } as object}>{first}</h1>
        {whom && <p className="dk-whom"><span>{whom}</span>{settled && <i>{settled}</i>}{sure && <i className="dg-sure">{sure}</i>}{!gen && <button type="button" className="tk-link" title={br('forT')} onClick={() => changeLesson(n)}>{br('forP')}</button>}</p>}
        {w.gist && w.gist !== kick && <p className="wo-gist">{second}</p>}
        {st.words.length > 0 && <dl className="dk-words" aria-label={dw('wordsK')}><p>{dw('wordsK')}</p>{st.words.map((x) => <div key={x.w}><dt>{coded(x.w)}</dt><dd>{coded(x.is)}</dd></div>)}</dl>}
        <div className="dk-foot">
          {cards.length > 0 && <button type="button" className="btn dk-go" onClick={() => goToCard(cards[0].id)}>{lesson ? dw('learnGo') : gen ? dw('start') : dw('startN', cards.length)}</button>}
          {cards.length > 0 && !matchMedia('(pointer: coarse)').matches && <p className="dk-keys">{dw(lesson ? 'keysL' : 'keys')}</p>}
        </div>
      </div>
      <div className="dk-r">
        <Got n={n} p={p} />
        <div className="dk-came"><Came n={n} p={p} /></div>
        <ol className={cards.length > 7 ? 'dk-toc many' : 'dk-toc'}>
          {cards.map((c, i) => {
            const f = mini.get(c.id), name = c.rich && !c.own ? (c.story ? dw('storyK') : '') : c.own ? short(c.own, 30) : dw(c.a)
            return (
              <li key={c.id} className={c.re ? 'sub' : c.story ? 'story' : undefined}>
                <button type="button" className={f ? 'pic' : undefined} onClick={() => goToCard(c.id)}>{name && <i>{name}</i>}<span>{coded(faceOf(n, c).h)}</span>{f && <Art name={f} size={62} ink={i % 2} />}</button>
              </li>
            )
          })}
          {gen && <li className="gen">{dw('making')}…</li>}
        </ol>
      </div>
    </>
  )
}

/** A topic somebody goes on to keeps the kind and the level, and starts from what they know by now. */
export function goOn(s: Session, n: DeckNode, way: Way): void {
  const st = cardsOf(n), x = st.ways?.[way]
  if (x) explainCards({ q: x.q, parent: n.id, turn: turnOfNode(s, n), lean: st.lean, way, brief: brNext(n) ?? {} })
}
/** What comes after this one: the topic that was opened from it last, or the one it proposes. */
export function aheadOf(s: Session, n: DeckNode): { t: string; why?: string; go: () => void } | null {
  const far = nextTopic(s, n)
  if (far) return { t: far.q, why: far.gain, go: () => dig(s, n, far) }
  const kid = kidsOf(s, n.id).at(-1), on = cardsOf(n).ways?.on
  return kid ? { t: kid.title, go: () => openNode(kid.id) } : on ? { t: on.q, why: on.why, go: () => goOn(s, n, 'on') } : null
}

export const WAYS: Way[] = ['on', 'deeper', 'side']
export function End({ n, p, onWish }: { n: DeckNode; p: Panel; onWish: () => void }) {
  const t = useTexts(CARDS), map = useTexts(MAP), st = cardsOf(n), w = n.world!, said = st.rule || w.kick
  const learns = isLesson(n), topics = topicsOf(n).length > 0, kids = kidsOf(p.s, n.id), ways = WAYS.filter((k) => st.ways?.[k]), up = wayUp(p.s, n).at(-1)
  const [rule, not] = explained([said, st.not], termsOf(n)), turn = turnOfNode(p.s, n)
  const on = (k: Way) => { const x = st.ways![k]!, old = kids.find((y) => y.label === x.q && y.world); if (old) openNode(old.id); else goOn(p.s, n, k) }
  const links = w.links.map((l) => ({ ...l, title: p.s.tree.doc.nodes[l.to]?.title as string | undefined })).filter((l) => l.title)
  return (
    <>
      <div className="dk-l">
        <p className="wo-kick">{dw('stays')}</p>
        <div className="dk-t">
          <h2 style={{ '--n': said.length } as object}>{rule}</h2>
          {st.not && <p className="dk-not"><i>{dw('notThis')} </i><span>{not}</span></p>}
          {st.hook && <div className="dk-hook"><Art name={Press.named(st.hook.f) || Press.pick(st.hook.t)} size={112} moves /><div><i>{dw('hookK')}</i><p>{coded(st.hook.t)}</p></div></div>}
          {w.todo && <p className="wo-todo"><b>{t.move}</b>{coded(w.todo)}</p>}
          {st.made.length > 0 && <p className="dk-made">{t.madeK} {st.made.join(', ')}</p>}
        </div>
      </div>
      <div className="dk-r">
        {topics && <Topics s={p.s} n={n} />}
        {topics && <Sources n={n} />}
        {!topics && ways.length > 0 && <><h3>{t.where}</h3><div className="br-ways">{ways.map((k) => { const x = st.ways![k]!; return <button key={k} type="button" className={`br-way w-${k}`} onClick={() => on(k)}><i>{t[k]}</i><b>{x.q}</b><span>{x.why}</span></button> })}</div></>}
        {learns ? (
          <>
            {w.next.length > 0 && <><h3>{dw('askNext')}</h3><div className="dk-on">{w.next.slice(0, 3).map((q) => (
              <div key={q}><button type="button" className="dk-q" onClick={() => askOver(n.id, q)}>{q}</button><button type="button" className="dk-act" title={t.learnT} onClick={() => lesson({ q, parent: n.id, turn })}>{t.learn}</button></div>
            ))}</div></>}
            <div className="dk-back">
              {up?.world && <button type="button" className="btn" onClick={() => openNode(up.id)}>← {short(up.id === p.s.tree.doc.rootId ? t.rootH : up.title, 40)}</button>}
              <button type="button" className="sm" onClick={() => mapState.set((was) => ({ ...was, on: true }))}>{map.map}</button>
              <button type="button" className="sm" title={dw('refineT')} onClick={() => { aimed.set('whole'); document.getElementById('woQ')?.focus() }}>{dw('refine')}</button>
              {!isTopic(p.s.turns) && <button type="button" className="sm" onClick={closePanel}>{t.toTalk}</button>}
            </div>
          </>
        ) : (
          <>
            <h3>{dw('seeAlso')}</h3>
            <div className="dk-tiles">
              {Deck.offers(st.cards, st.offer).slice(0, 8).map((x) => <button key={x.a} type="button" className="dk-tile" onClick={() => want({ a: x.a, t: x.t })}><Art name={Deck.ANGLES[x.a]} size={46} /><span><b>{dw(x.a)}</b><small>{x.t || dw(`${x.a}_d`)}</small></span></button>)}
              <button type="button" className="dk-tile" onClick={onWish}><Art name={Deck.ANGLES.own} size={46} /><span><b>{dw('wishT')}</b><small>{dw('own_d')}</small></span></button>
              {!learns && <button type="button" className="dk-tile" onClick={() => another(n, 'learn')}><Art name="scroll" size={46} /><span><b>{t.learn}</b><small>{t.learnT}</small></span></button>}
            </div>
          </>
        )}
        {links.length > 0 && <p className="dk-ties"><i>{t.tiesK} </i>{links.map((l) => <button key={l.to} type="button" className="tk-link" onClick={() => openNode(l.to)}>{l.title}{l.how && ` · ${l.how}`}</button>)}</p>}
      </div>
    </>
  )
}

export function Wait({ n, j }: { n: DeckNode; j: Job }) {
  return (
    <div className="dk-wait">
      <Art name={Deck.ANGLES[j.a ?? ''] ?? 'lens'} size={200} moves={!j.err} />
      <h2>{j.err ? dw('failed') : dw('makingA', jobName(j))}</h2>
      <p>{j.err || j.t || dw('goOn')}</p>
      <div>{j.err ? <><button type="button" className="btn" onClick={() => retry(n, j)}>{dw('again')}</button><button type="button" className="sm" onClick={() => drop(n, j)}>{dw('dropIt')}</button></> : <button type="button" className="sm" onClick={() => drop(n, j)}>{dw('cancel')}</button>}</div>
    </div>
  )
}
