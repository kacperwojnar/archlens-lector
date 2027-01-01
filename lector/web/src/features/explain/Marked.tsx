import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { inBubble } from '../../shared/bubble/marked'
import { leaves, stand, useTyping } from '../../shared/bubble/place'
import { Quick } from '../../shared/bubble/QuickBox'
import { askQuick, bubble, closeBubble, openBubble, type Spot } from '../../shared/bubble/quick'
import { Shot } from '../../shared/engines'
import { useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { Composer } from '../../shared/ui/Write'
import { IconButton } from '../../shared/ui/controls'
import { copyText } from '../../shared/ui/copy'
import { short } from '../../shared/words'
import type { Turn } from '../conversations'
import { atCard, atDay, atTalk } from './quick'
import { askInside, explain } from './shots'
import { turnOf } from './Star'
import { stopReading } from './cards/aloud'
import { lesson } from './cards/brief'
import { CARDS } from './cards/texts'
import { useHasMap } from './codemap/info'
import { showSpots } from './codemap/show'
import { CODEMAP } from './codemap/texts'
import { EXPLAIN } from './texts'

interface Mark { turn: Turn; frag: string; points: number; near: string; text: string; at: DOMRect }

const unmark = () => getSelection()?.removeAllRanges()
const elementOf = (n: Node | null) => (n instanceof Element ? n : n?.parentElement ?? null)

/** What is marked in a conversation. */
function markIn(s: Selection): Mark | null {
  const r = s.getRangeAt(0), frag = s.toString().trim(), e = elementOf(r.startContainer), turn = turnOf(e)
  if (frag.length < 3 || !turn) return null
  const answer = e?.closest<HTMLElement>('.nr[data-id]'), n = r.cloneContents().querySelectorAll('li').length
  return { turn, frag: frag.slice(0, 1500), points: n > 1 && n < 10 ? n : 0, near: answer?.dataset.id ?? '', text: answer?.innerText.slice(0, 4000) ?? '',
    at: r.getBoundingClientRect() }
}
/** The part of the page of a day in which something is marked. */
function dayIn(s: Selection): Spot | null {
  const e = elementOf(s.getRangeAt(0).startContainer), page = e?.closest<HTMLElement>('#daysView')
  if (!e || !page || e.closest('textarea,input,button')) return null
  return atDay((e.closest<HTMLElement>('section:not(#daysView),article,li,.dy-main') ?? page).innerText)
}

/** A place in the open explanation in which something is marked. Things that are being picked with a click are no words. */
function cardIn(s: Selection): Spot | null {
  const e = elementOf(s.getRangeAt(0).startContainer), box = e?.closest<HTMLElement>('#woNear,#woStage,#woTale')
  if (!e || !box || e.closest('textarea,input,button:not(.dk-toc button)') || document.querySelector('#woStage.marking')) return null
  return atCard((e.closest<HTMLElement>('.sx,.ev-i,.dk-sec,.dk') ?? box).innerText.slice(0, 4000), s.getRangeAt(0).cloneRange())
}

/** At words of a conversation. */
function Pop({ mark, close }: { mark: Mark; close: () => void }) {
  const t = useTexts(EXPLAIN), cards = useTexts(CARDS), common = useTexts(COMMON), code = useTexts(CODEMAP), has = useHasMap(), { lang } = useSettings()
  const box = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null), gap = matchMedia('(pointer: coarse)').matches ? 26 : 10
  const { turn, frag, points, near } = mark, end = () => { unmark(); close() }
  useLayoutEffect(() => stand(box.current, mark.at, gap))
  const go = () => { end(); if (near) askInside(near, t.means(short(frag, 300))); else explain({ turn, frag, points }) }
  const keep = () => { end(); if (near) askInside(near, `${Shot.word(lang, 'keep')}: «${frag.replace(/[«»]/g, '')}»`); else explain({ turn, frag, points, want: 'keep' }) }
  const ask = (e: FormEvent) => {
    e.preventDefault()
    const q = field.current?.value.trim()
    if (!q) return
    end()
    openBubble(mark.at, frag, atTalk(mark), true)
    void askQuick(q)
  }
  useTyping(field, { e: go }, end)
  return (
    <div className="tk-pop" id="tkPop" ref={box} onMouseDown={(e) => { if (e.target !== field.current) e.preventDefault() }}>
      <button type="button" className="btn" id="tkPopGo" onClick={go}>{t.explain}</button>
      <button type="button" className="sm" id="tkPopLearn" title={cards.learnT} onClick={() => { end(); lesson({ turn, frag }) }}>{cards.learn}</button>
      <button type="button" className="sm" id="tkPopKeep" title={t.keepAbout} onClick={keep}>{Shot.word(lang, 'keep')}</button>
      {has && !near && <button type="button" className="sm" id="tkPopMap" title={code.on} onClick={() => { end(); showSpots({ turn: turn.id, frag }) }}>{code.map}</button>}
      <span id="tkPopCopy"><IconButton icon="copy" label={common.copy} onClick={() => void copyText(frag)} /></span>
      <Composer form="tkPopAsk" onSend={ask} field={field} id="tkPopQ" label={t.here} onKeyDown={leaves(end)} onText={() => stand(box.current, mark.at, gap)}
        send={<button className="btn">{t.askGo}</button>} />
    </div>
  )
}

/** Listens to what is marked on the page, wherever there is something to read. */
export function MarkedWords({ view }: { view: string | undefined }) {
  const [mark, setMark] = useState<Mark | null>(null), it = useStore(bubble)
  useEffect(() => {
    if (view !== 'chats' && view !== 'days') return // a slide and a file listen for themselves
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = () => {
      /* somebody writes in the bubble: the words are not marked any more, and it stays */
      if (document.querySelector('#tkPop,#explain')?.contains(document.activeElement) || inBubble()) return
      const s = getSelection(), some = s && !s.isCollapsed && s.rangeCount > 0
      setMark(some && view === 'chats' ? markIn(s) : null)
      const spot = !some || !s.toString().trim() ? null : view === 'days' ? dayIn(s) : cardIn(s)
      if (spot && view === 'chats') stopReading()
      if (spot && s) openBubble(s.getRangeAt(0).getBoundingClientRect(), s.toString(), spot)
      else if (!bubble.get()?.held) closeBubble()
    }
    const heard = () => { clearTimeout(timer); timer = setTimeout(look, 180) }
    document.addEventListener('selectionchange', heard)
    return () => { clearTimeout(timer); document.removeEventListener('selectionchange', heard); closeBubble(); setMark(null) }
  }, [view])
  useEffect(() => {
    if (!mark) return
    const close = () => setMark(null), room = document.getElementById('tkScroll')
    const outside = (e: PointerEvent) => { const pop = document.getElementById('tkPop'); if (pop?.contains(document.activeElement) && !pop.contains(e.target as Node)) close() }
    room?.addEventListener('scroll', close, { passive: true })
    document.addEventListener('pointerdown', outside)
    return () => { room?.removeEventListener('scroll', close); document.removeEventListener('pointerdown', outside) }
  }, [mark])
  if (it) return <Quick />
  return mark && <Pop key={mark.frag} mark={mark} close={() => setMark(null)} />
}
