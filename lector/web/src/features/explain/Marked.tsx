import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import { Shot } from '../../shared/engines'
import { useKeys } from '../../shared/keys'
import { useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { IconButton } from '../../shared/ui/controls'
import { copyText } from '../../shared/ui/copy'
import { short } from '../../shared/words'
import type { Turn } from '../conversations'
import { askQuick, bubble, closeBubble, openBubble, type Bubble, type Spot } from './quick'
import { askInside, explain } from './shots'
import { turnOf } from './Star'
import { lesson } from './cards/brief'
import { CARDS } from './cards/texts'
import { EXPLAIN } from './texts'

const HOLD = 350 // "e" and "s" are keys of the bubble only when nothing is written after them
interface Mark { turn: Turn; frag: string; points: number; near: string; text: string; at: DOMRect }

const unmark = () => getSelection()?.removeAllRanges()
const elementOf = (n: Node | null) => (n instanceof Element ? n : n?.parentElement ?? null)

/** What is marked in a conversation. */
function markIn(s: Selection): Mark | null {
  const r = s.getRangeAt(0), frag = s.toString().trim(), e = elementOf(r.startContainer), turn = turnOf(e)
  if (frag.length < 3 || !turn) return null
  const answer = e?.closest<HTMLElement>('.nr[data-id]'), n = r.cloneContents().querySelectorAll('li').length
  return { turn, frag: frag.slice(0, 1500), points: n > 1 && n < 10 ? n : 0, near: answer?.dataset.id ?? '', text: answer?.innerText.slice(0, 4000) ?? '', at: r.getBoundingClientRect() }
}
/** The part of the page of a day in which something is marked. */
function dayIn(s: Selection): Spot | null {
  const e = elementOf(s.getRangeAt(0).startContainer), page = e?.closest<HTMLElement>('#daysView')
  if (!e || !page || e.closest('textarea,input,button')) return null
  return { kind: 'day', text: (e.closest<HTMLElement>('section:not(#daysView),article,li,.dy-main') ?? page).innerText }
}

/** Beside the words: above them when there is room, on a touch screen below, where the system puts nothing. */
function stand(e: HTMLElement | null, at: DOMRect, gap = 10): void {
  if (!e) return
  e.style.left = '0px' // from the edge, or the old place would make it narrower
  const w = e.offsetWidth, h = e.offsetHeight, y = gap > 10 || at.top - h - 10 < 8 ? at.bottom + gap : at.top - h - 10
  e.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, at.left + at.width / 2 - w / 2))}px`
  e.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, y))}px`
}

/** Writes into a field that is not led by React. */
function write(f: HTMLInputElement | null, text: string): void {
  if (!f) return
  f.value += text
  f.focus({ preventScroll: true })
}
/** Whoever marks something and simply begins to write is asking about it, so the letters go into the field. */
function useTyping(field: RefObject<HTMLInputElement | null>, held: Record<string, () => void>, close: () => void) {
  const waits = useRef<{ key: string; timer: ReturnType<typeof setTimeout> } | null>(null)
  useEffect(() => () => clearTimeout(waits.current?.timer), [])
  useKeys((e) => {
    if (e.key === 'Escape') { close(); return true }
    if (!/^[\p{L}\p{N}?]$/u.test(e.key)) return false
    if (waits.current && e.repeat) return true
    const now = held[e.key.toLowerCase()]
    if (now && !waits.current) {
      waits.current = { key: e.key, timer: setTimeout(() => { waits.current = null; now() }, HOLD) }
      return true
    }
    clearTimeout(waits.current?.timer)
    write(field.current, (waits.current?.key ?? '') + e.key)
    waits.current = null
    return true
  })
}
const leaves = (close: () => void) => (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }

/** At words of a conversation. */
function Pop({ mark, close }: { mark: Mark; close: () => void }) {
  const t = useTexts(EXPLAIN), cards = useTexts(CARDS), common = useTexts(COMMON), { lang } = useSettings()
  const box = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null)
  const { turn, frag, points, near } = mark, end = () => { unmark(); close() }
  useLayoutEffect(() => stand(box.current, mark.at, matchMedia('(pointer: coarse)').matches ? 26 : 10))
  const go = () => { end(); if (near) askInside(near, t.means(short(frag, 300))); else explain({ turn, frag, points }) }
  const keep = () => { end(); if (near) askInside(near, `${Shot.word(lang, 'keep')}: «${frag.replace(/[«»]/g, '')}»`); else explain({ turn, frag, points, want: 'keep' }) }
  const ask = (e: FormEvent) => {
    e.preventDefault()
    const q = field.current?.value.trim()
    if (!q) return
    end()
    openBubble(mark.at, frag, { kind: 'talk', turn, near, text: mark.text }, true)
    void askQuick(q)
  }
  useTyping(field, { e: go }, end)
  return (
    <div className="tk-pop" id="tkPop" ref={box} onMouseDown={(e) => { if (e.target !== field.current) e.preventDefault() }}>
      <button type="button" className="btn" id="tkPopGo" onClick={go}>{t.explain}</button>
      <button type="button" className="sm" id="tkPopLearn" title={cards.learnT} onClick={() => { end(); lesson({ turn, frag }) }}>{cards.learn}</button>
      <button type="button" className="sm" id="tkPopKeep" title={t.keepAbout} onClick={keep}>{Shot.word(lang, 'keep')}</button>
      <span id="tkPopCopy"><IconButton icon="copy" label={common.copy} onClick={() => void copyText(frag)} /></span>
      <form id="tkPopAsk" onSubmit={ask}>
        <input id="tkPopQ" ref={field} autoComplete="off" placeholder={t.here} aria-label={t.here} onKeyDown={leaves(end)} />
        <button className="sm">{t.askGo}</button>
      </form>
    </div>
  )
}

/** Two or three sentences at once, and what was asked after them. */
function Quick({ it }: { it: Bubble }) {
  const t = useTexts(EXPLAIN), box = useRef<HTMLFormElement>(null), field = useRef<HTMLInputElement>(null), told = useRef<HTMLParagraphElement>(null)
  const { words, spot, thread, now } = it, last = now ? null : thread.at(-1), end = () => { unmark(); closeBubble() }
  useLayoutEffect(() => stand(box.current, it.at)) // it grows with the answer
  useEffect(() => { told.current?.scrollTo({ top: told.current.scrollHeight }) }, [thread, now])
  useEffect(() => {
    if (!it.held) return
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) closeBubble() }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [it.held])
  const more = (q: string) => {
    if (spot.kind === 'day') return
    const about = short(words, q ? 140 : 300), { turn, near } = spot, text = q ? `${q} („${about}”)` : t.means(about)
    end()
    if (near) askInside(near, text)
    else explain(q ? { turn, q: text } : { turn, frag: words })
  }
  const ask = () => {
    const f = field.current, q = f?.value.trim() ?? ''
    if (f) f.value = ''
    return q
  }
  const quick = () => void askQuick(ask())
  useTyping(field, { s: quick, ...(spot.kind === 'talk' ? { e: () => more('') } : {}) }, end)
  return (
    <form id="explain" ref={box} onMouseDown={(e) => { if (e.target !== field.current) e.preventDefault() }}
      onSubmit={(e) => { e.preventDefault(); const q = ask(); if (q) void askQuick(q); else field.current?.focus() }}>
      <button type="button" className="btn" id="exQuick" title={`${t.quickAbout} (S)`} disabled={!!now} onClick={quick}>{t.quick}</button>
      {spot.kind === 'talk' && <button type="button" className="sm" id="goDeeper" title="E" onClick={() => more('')}>{t.deeper(`„${short(words, 24)}”`)}</button>}
      <input id="fq" ref={field} autoComplete="off" placeholder={t.here} aria-label={t.here} onKeyDown={leaves(end)} />
      <button className="sm" id="fqAsk">{t.askGo}</button>
      {(thread.length > 0 || now) && (
        <p id="exAns" ref={told} aria-live="polite" className={now ? 'loading' : undefined}>
          {[...thread.slice(-3), ...(now ? [now] : [])].map((x, i) => <span key={i}>{x.q && <span className="xq">{x.q}</span>}<span className="xa">{x.a}</span></span>)}
          {last?.q && spot.kind === 'talk' && <button type="button" className="sm xmore" title={t.atLengthAbout} onClick={() => more(last.q)}>{t.atLength}</button>}
        </p>
      )}
    </form>
  )
}

/** Listens to what is marked on the page, wherever there is something to read. */
export function MarkedWords({ view }: { view: string | undefined }) {
  const [mark, setMark] = useState<Mark | null>(null), it = useStore(bubble)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = () => {
      /* somebody writes in the bubble: the words are not marked any more, and it stays */
      if (document.querySelector('#tkPop,#explain')?.contains(document.activeElement)) return
      const s = getSelection(), some = s && !s.isCollapsed && s.rangeCount > 0
      setMark(some && view === 'chats' ? markIn(s) : null)
      const day = some && view === 'days' && s.toString().trim() ? dayIn(s) : null
      if (day && s) openBubble(s.getRangeAt(0).getBoundingClientRect(), s.toString(), day)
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
  if (it) return <Quick it={it} />
  return mark && <Pop key={mark.frag} mark={mark} close={() => setMark(null)} />
}
