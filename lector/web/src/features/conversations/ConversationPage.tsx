import type { ReactNode } from 'react'
import { useNow } from '../../shared/clock'
import { settings, useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { Button, IconButton } from '../../shared/ui/controls'
import { short } from '../../shared/words'
import { Empty } from './Empty'
import { FileDrop } from './FileDrop'
import { LiveNow } from './LiveNow'
import { seek } from './search'
import { list, talk, type TalkState } from './store'
import { TALKS } from './texts'
import { heads, treeIdOf } from './told'
import { TurnView } from './TurnView'
import { askedOf } from './turns'
import { keyOf, type Chat } from './types'
import { useTurnScroll } from './useTurnScroll'
import { agentOf, ago, whereOf } from './where'

/** What it is all for, where it stands, and what the person has to do. Known from what was explained; nobody is asked for it here. */
function Strip({ s }: { s: TalkState }) {
  const t = useTexts(TALKS), head = useStore(heads).get(s.chat ? treeIdOf(s.chat) : ''), asks = s.chat?.state === 'asks' && !s.gone
  const cells = [[t.goal, head?.goal], [t.nowAt, head?.now], [t.yourMove, asks ? askedOf(s.turns) || t.agentAsks : head?.todo]].filter((x): x is string[] => !!x[1])
  if (!cells.length || !s.turns.length) return null
  return <div className="tk-strip" id="tkStrip">{cells.map(([name, text]) => <div key={name} className={name === t.yourMove ? 'go' : undefined}><b>{name}</b><p title={text}>{text}</p></div>)}</div>
}

function Head({ s, tools }: { s: TalkState; tools: ReactNode }) {
  const t = useTexts(TALKS), common = useTexts(COMMON), { off } = useStore(list), now = useNow(3e4), { chat } = s
  const state = off ? t.offline : chat?.state && chat.state !== 'done' && chat.source !== 'paste' ? t[chat.state] : '', question = chat?.state === 'asks' && !off ? askedOf(s.turns) : ''
  return (
    <div className="tk-head">
      <div className="tk-hrow">
        <div className="tk-name">
          <h1 id="tkTitle">{chat ? chat.title || common.untitled : common.talks}</h1>
          <p id="tkMeta">{question ? <span className="asks">{state}: {short(question, 90)}</span> : <span>{(chat ? [whereOf(chat), state || ago(chat.updated, now)] : [state]).filter(Boolean).join(' · ')}</span>}</p>
        </div>
        {s.turns.length > 0 && <div className="tk-acts">{tools}</div>}
      </div>
      <Strip s={s} />
    </div>
  )
}

function Behind({ chat }: { chat: Chat }) {
  const t = useTexts(TALKS)
  if (!chat.behind) return null
  const when = new Date(chat.behind).toLocaleString(settings.get().lang === 'pl' ? 'pl-PL' : 'en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
  return <p className="tk-behind">{t.behind(when)} {chat.link && <a className="tk-link" href={chat.link} target="_blank" rel="noopener">{t.behindB}</a>}</p>
}

function Turns({ s, chat }: { s: TalkState; chat: Chat }) {
  const t = useTexts(TALKS), common = useTexts(COMMON)
  const { box, ...v } = useTurnScroll(keyOf(chat), s.turns, chat.state ?? ''), busy = chat.state === 'working' || chat.state === 'writing', last = s.turns.at(-1), who = agentOf(chat)
  const step = (by: number) => seek.set((was) => was && { ...was, step: was.step + by })
  return (
    <>
      {v.sought && v.many > 0 && (
        <div className="tk-seek" id="tkSeek" role="status">
          <span>{t.seekN(v.sought.words.join(' '), v.at + 1, v.many)}</span>
          <IconButton icon="up" label={t.seekPrev} onClick={() => step(-1)} />
          <IconButton icon="down" label={t.seekNext} onClick={() => step(1)} />
          <IconButton icon="close" label={common.close} onClick={() => seek.set(null)} />
        </div>
      )}
      <div className="tk-scroll" id="tkScroll" tabIndex={-1} ref={box} onScroll={v.scrolled}>
        <div className="tk-col">
          <div id="tkTurns">
            {v.more && <Button look="tk-link" onClick={v.older}>{t.earlier}</Button>}
            {v.shown.map((x) => <TurnView key={`${x.n}-${x.id}`} turn={x} who={who} busy={busy && x === last} seeks={v.sought && x === v.place ? v.sought.words : null} here={v.here === x.id} />)}
            <Behind chat={chat} />
          </div>
          {!s.gone && <LiveNow chat={chat} turns={s.turns} />}
        </div>
      </div>
      {v.fresh && <button type="button" className="tk-pill" id="tkNew" onClick={v.toNew}>{t.newer}</button>}
    </>
  )
}

/** The open conversation, as it goes on. tools: what other features can do with it. */
export function ConversationPage({ tools }: { tools?: ReactNode }) {
  const s = useStore(talk)
  useSettings()
  return (
    <FileDrop className="talk" id="chatView">
      <section className="tk-main">
        <Head s={s} tools={tools} />
        {s.chat && s.turns.length
          ? <Turns key={keyOf(s.chat)} s={s} chat={s.chat} />
          : <div className="tk-scroll"><div className="tk-col"><div id="tkTurns"><Empty s={s} /></div></div></div>}
      </section>
    </FileDrop>
  )
}
