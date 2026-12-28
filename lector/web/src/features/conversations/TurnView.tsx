import { memo, useContext, useMemo, useState } from 'react'
import { useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { IconButton } from '../../shared/ui/controls'
import { copyText } from '../../shared/ui/copy'
import { clock, fold } from '../../shared/words'
import { spotOf } from './forms'
import { Markdown, markdownLine } from './Markdown'
import { TALKS } from './texts'
import { answerOf, cleanText, splitTurn } from './turns'
import { TurnToolsContext, type Place } from './turnTools'
import type { Piece, Turn } from './types'

const MOST_STEPS = 240
const NOWHERE: Place[] = []

function Said({ turn, whole }: { turn: Turn; whole: boolean }) {
  const t = useTexts(TALKS), common = useTexts(COMMON), [long, setLong] = useState(false)
  if (turn.kind === 'summary') return <details className="tk-sum" open={whole || undefined}><summary>{t.summary}</summary><div>{turn.text}</div></details>
  const text = cleanText(turn.text), lines = text.split('\n'), many = text.length > 620 || lines.length > 9
  /* a pasted list is read as a list: its first line is the headline */
  const parts = lines.length > 2 && lines[0].length > 0 && lines[0].length <= 110
  const size = text.length > 420 ? ' long' : text.length > 110 ? ' mid' : '', cut = many && !long && !whole ? ' cut' : ''
  return (
    <>
      <p className="tk-who">{[common.you, clock(turn.at)].filter(Boolean).join(' · ')}</p>
      <div className={`tk-said${size}${cut}${parts ? ' parts' : ''}`}>{parts ? <><b>{lines[0]}</b>{text.slice(lines[0].length)}</> : text}</div>
      {many && <button type="button" className="tk-link" onClick={() => setLong(!long)}>{long ? t.less1 : t.more1}</button>}
    </>
  )
}

function Steps({ way, whole }: { way: Piece[]; whole: boolean }) {
  const t = useTexts(TALKS), [mine, setMine] = useState(false), open = mine || whole, steps = way.filter((p) => p.n)
  if (!steps.length) return null
  const by = new Map<string, number>()
  for (const p of steps) by.set(p.n!, (by.get(p.n!) ?? 0) + 1)
  const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)).join(', ')
  return (
    <details className="tk-steps" open={open}>
      <summary onClick={(e) => { e.preventDefault(); setMine(!open) }}>{t.steps(steps.length)} · {top}</summary>
      {open && (
        <ol>
          {way.slice(-MOST_STEPS).map((p, i) => (p.n ? <li key={i}><b>{p.n}</b>{p.d}</li> : p.t?.trim() ? <li key={i} className="note">{markdownLine(p.t)}</li> : null))}
        </ol>
      )}
    </details>
  )
}

function Answered({ turn, who, busy, seeks, places }: { turn: Turn; who: string; busy: boolean; seeks: string[] | null; places: Place[] }) {
  const t = useTexts(TALKS), common = useTexts(COMMON), { way, answer, note } = splitTurn(turn, busy)
  /* words that are looked for and are not in the answer stand in its steps */
  const inSteps = !!seeks && !seeks.some((w) => spotOf(w, fold(answer)))
  const { Actions, Answer } = useContext(TurnToolsContext), slots = useMemo(() => places.filter((p) => p.frag).map((p) => ({ ...p, node: <Answer id={p.id} /> })), [places, Answer])
  return (
    <>
      <p className="tk-who">{[who, clock(turn.at)].filter(Boolean).join(' · ')}</p>
      <Steps way={way} whole={inSteps} />
      {note && <Markdown text={note} className="tk-md tk-note" />}
      {answer && <Markdown text={answer} slots={slots} />}
      {turn.stopped && <p className="tk-stop">{t.stopped}</p>}
      {!busy && answer && <div className="tk-do"><Actions turn={turn} /><IconButton icon="copy" label={common.copy} onClick={() => void copyText(answerOf(turn))} /></div>}
    </>
  )
}

interface Props { turn: Turn; who: string; busy: boolean; seeks: string[] | null; here: boolean }

/** One message. busy: the agent is still at it. seeks: words that are looked for in this very message. here: somebody was led to it. */
export const TurnView = memo(function TurnView({ turn, who, busy, seeks, here }: Props) {
  useSettings() // the clock is written in the language of the page
  const mine = turn.role === 'user', { places: all, Answer, Topic } = useContext(TurnToolsContext), places = useStore(all)[turn.id] ?? NOWHERE
  return (
    <article className={`tk-t ${mine ? 'tk-u' : 'tk-a'}${here ? ' dy-here sl-hit' : ''}`} data-id={turn.id} data-n={turn.n}>
      {mine ? <><Said turn={turn} whole={!!seeks} />{Topic && <Topic turn={turn} />}</> : <Answered turn={turn} who={who} busy={busy} seeks={seeks} places={places} />}
      {places.filter((p) => mine || !p.frag).map((p) => <Answer key={p.id} id={p.id} />)}
    </article>
  )
})
