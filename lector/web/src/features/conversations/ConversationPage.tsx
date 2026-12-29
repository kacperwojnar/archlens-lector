import { useState, type ReactNode } from 'react'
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
import { markdownLine } from './Markdown'
import { seek } from './search'
import { list, talk, type TalkState } from './store'
import { TALKS } from './texts'
import { heads, noteKeyOf, treeIdOf } from './told'
import { TurnView } from './TurnView'
import { askedOf } from './turns'
import { NO_TOOLS, TurnToolsContext, type TurnTools } from './turnTools'
import { keyOf, type Chat } from './types'
import { useTurnScroll } from './useTurnScroll'
import { agentOf, ago, whereOf } from './where'

function Cell({ name, text, go }: { name: string; text: string; go: boolean }) {
  const t = useTexts(TALKS), [all, setAll] = useState(false), look = [go && 'go', all && 'all'].filter(Boolean).join(' ')
  return <div className={look || undefined}><b>{name}</b><p title={t.stripAll} onClick={() => { if (!String(getSelection())) setAll(!all) }}>{markdownLine(text)}</p></div>
}

/** What it is all for, where it stands, and what the person has to do. Known from what was explained; nobody is asked for it here. */
function Strip({ s, where }: { s: TalkState; where: ReactNode }) {
  const t = useTexts(TALKS), head = useStore(heads).get(s.chat ? treeIdOf(s.chat) : ''), asks = s.chat?.state === 'asks' && !s.gone
  /* what was understood is said only as long as nothing new was written */
  const note = head?.note?.key === noteKeyOf(s.turns) ? head.note : null
  const cells = [[t.goal, head?.goal], [t.nowAt, head?.now], [t.yourMove, asks ? askedOf(s.turns) || t.agentAsks : head?.goal || head?.now ? head.todo || t.noMove : '']]
    .concat(note ? [[t.noteWrong, note.wrong.join(' ')], [t.noteMiss, note.missing.join(' ')]] : []).filter((x): x is string[] => !!x[1])
  const big = s.turns.filter((x) => x.role === 'assistant').length > 1
  if (s.gone || !s.turns.length || (!cells.length && (!big || !where))) return null
  return <div className="tk-strip" id="tkStrip">{cells.map(([name,
    text]) => <Cell key={name} name={name} text={text} go={name === t.yourMove && (asks || !!head?.todo)} />)}{where}</div>
}

function Head({ s, tools, where }: { s: TalkState; tools: ReactNode; where: ReactNode }) {
  const t = useTexts(TALKS), common = useTexts(COMMON), { off } = useStore(list), now = useNow(3e4), { chat } = s
  const state = off ? t.offline : chat?.state && chat.state !== 'done' && chat.source !== 'paste' ? t[chat.state] : '',
    question = chat?.state === 'asks' && !off ? askedOf(s.turns) : ''
  return (
    <div className="tk-head">
      <div className="tk-hrow">
        <div className="tk-name">
          <h1 id="tkTitle">{chat ? chat.title || common.untitled : common.talks}</h1>
          <p id="tkMeta">{question ? <span className="asks">{state}: {short(question, 90)}</span> : <span>{(chat ? [whereOf(chat), state || ago(chat.updated,
            now)] : [state]).filter(Boolean).join(' · ')}</span>}</p>
        </div>
        {s.turns.length > 0 && <div className="tk-acts">{tools}</div>}
      </div>
      <Strip s={s} where={where} />
    </div>
  )
}

function Behind({ chat }: { chat: Chat }) {
  const t = useTexts(TALKS)
  if (chat.lost) return <p className="tk-behind">{t.lost}</p>
  if (!chat.behind) return null
  const when = new Date(chat.behind).toLocaleString(settings.get().lang === 'pl' ? 'pl-PL' : 'en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
  return <p className="tk-behind">{t.behind(when)} {chat.link && <a className="tk-link" href={chat.link} target="_blank" rel="noopener">{t.behindB}</a>}</p>
}

function Turns({ s, chat, over }: { s: TalkState; chat: Chat; over: ReactNode }) {
  const t = useTexts(TALKS), common = useTexts(COMMON)
  const { box, ...v } = useTurnScroll(keyOf(chat), s.turns, chat.state ?? ''), busy = chat.state === 'working' || chat.state === 'writing', last = s.turns.at(-1),
    who = agentOf(chat)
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
          {over}
        </div>
      </div>
      {v.fresh && <button type="button" className="tk-pill" id="tkNew" onClick={v.toNew}>{t.newer}</button>}
    </>
  )
}

interface Props {
  /** beside what is known of where it stands: how to ask for it */
  where?: ReactNode
  /** what other features can do with all of it, beside its name */
  tools?: ReactNode
  /** and with one message */
  turnTools?: TurnTools
  /** laid over the messages */
  over?: ReactNode
  /** under them */
  footer?: ReactNode
  /** in the place of a conversation whose words are not here */
  instead?: ReactNode
  /** beside them; the messages then take the narrow side */
  beside?: ReactNode
}

/** The open conversation, as it goes on. */
export function ConversationPage({ where, tools, turnTools = NO_TOOLS, over, footer, beside, instead }: Props) {
  const s = useStore(talk)
  useSettings()
  return (
    <FileDrop className={beside ? 'talk wopen' : 'talk'} id="chatView">
      <section className="tk-main">
        <Head s={s} tools={tools} where={where} />
        {s.chat && s.turns.length
          ? <TurnToolsContext value={turnTools}><Turns key={keyOf(s.chat)} s={s} chat={s.chat} over={over} /></TurnToolsContext>
          : <div className="tk-scroll"><div className="tk-col"><div id="tkTurns"><Empty s={s} instead={instead} /></div></div></div>}
        {s.turns.length > 0 && footer}
      </section>
      {beside}
    </FileDrop>
  )
}
