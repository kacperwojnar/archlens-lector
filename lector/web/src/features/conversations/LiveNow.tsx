import { useContext } from 'react'
import { useNow } from '../../shared/clock'
import { useTexts } from '../../shared/texts'
import { Figure } from '../../shared/ui/FigureBox'
import { TALKS } from './texts'
import { TurnToolsContext } from './turnTools'
import { toolKind } from './turns'
import type { Chat, Turn } from './types'

const two = (n: number) => String(n).padStart(2, '0')
export function lasts(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`
}

/** What the agent does right now, under the last message. */
export function LiveNow({ chat, turns }: { chat: Chat; turns: Turn[] }) {
  const t = useTexts(TALKS), now = useNow(1000), state = chat.state, { Actions, Live } = useContext(TurnToolsContext)
  if (state !== 'working' && state !== 'writing' && state !== 'asks') return null
  const last = turns.at(-1), step = last?.role === 'assistant' ? last.parts?.at(-1) : undefined, began = Date.parse(turns.findLast((x) => x.role === 'user' && x.at)?.at ?? '')
  let name = t[state], figure = state === 'asks' ? 'bell' : state === 'writing' ? 'card' : 'eye', more = ''
  if (state === 'working' && step?.n) {
    const tool = toolKind(step.n)
    name = t[tool.kind]
    figure = tool.figure
    more = [step.n, step.d].filter(Boolean).join(' · ')
  } else if (state === 'asks') more = step?.n ? step.d ?? '' : ''
  else if (state === 'working') more = t.thinking
  return (
    <div className={state === 'asks' ? 'tk-live asks' : 'tk-live'} id="tkLive" role="status">
      <Figure name={figure} size={84} moves />
      <b>{name}</b>
      {state === 'asks' && last ? <div className="tk-lact"><Actions turn={last} frag={more} />{Live && <Live />}</div> : Live && <Live />}
      <span aria-live="off">{[state !== 'asks' && began && lasts(now - began), more].filter(Boolean).join(' · ')}</span>
    </div>
  )
}
