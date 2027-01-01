import { useEffect, useLayoutEffect, useRef, type MouseEvent } from 'react'
import { useStore } from '../store'
import { useTexts } from '../texts'
import { COMMON } from '../texts/common'
import { IconButton } from '../ui/controls'
import { copyText } from '../ui/copy'
import { Mic } from '../ui/Mic'
import { Composer } from '../ui/Write'
import { short } from '../words'
import { leaves, stand, useTyping } from './place'
import { askQuick, bubble, closeBubble, holdBubble, type Bubble } from './quick'
import { BUBBLE } from './texts'

/** Two or three sentences at once, and what was asked after them. */
export function Quick() {
  const it = useStore(bubble)
  return it && <Window it={it} />
}
function Window({ it }: { it: Bubble }) {
  const t = useTexts(BUBBLE), common = useTexts(COMMON), box = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null), told = useRef<HTMLParagraphElement>(null)
  const { words, spot, thread, now } = it, last = now ? null : thread.at(-1), end = () => { getSelection()?.removeAllRanges(); closeBubble() }
  /* over the foot of a lesson it stands on that foot as it is now: the field there grows with the words, and with a hint of two lines */
  const place = () => stand(box.current, (spot.wide && document.querySelector('#foot')?.getBoundingClientRect()) || it.at)
  useLayoutEffect(place) // it grows with the answer
  useEffect(() => { told.current?.scrollTo({ top: told.current.scrollHeight }) }, [thread, now])
  useEffect(() => {
    if (!it.held) return
    /* asking on in the field below does not close what was answered */
    const outside = (e: PointerEvent) => { const at = e.target as Element; if (!box.current?.contains(at) && !(spot.wide && at.closest('#foot'))) closeBubble() }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [it.held, spot.wide])
  useEffect(() => {
    /* a phone whose keyboard comes or goes moves the field below, and the answer with it */
    const again = () => stand(box.current, (spot.wide && document.querySelector('#foot')?.getBoundingClientRect()) || it.at), foot = spot.wide && document.querySelector('#foot'), seen = foot && new ResizeObserver(again)
    if (foot && seen) seen.observe(foot)
    addEventListener('resize', again)
    return () => { removeEventListener('resize', again); if (seen) seen.disconnect() }
  }, [it.at, spot.wide])
  const more = (q: string) => { spot.more?.run(q, words); end() }
  const ask = () => {
    const f = field.current, q = f?.value.trim() ?? ''
    if (f) f.value = ''
    return q
  }
  const quick = () => void askQuick(ask())
  /* a button leaves the words marked; an answer can be marked like any other text */
  const press = (e: MouseEvent) => { const at = e.target as Element; if (at !== field.current && !(told.current?.contains(at) && !at.closest('button'))) e.preventDefault() }
  useTyping(field, { s: quick, ...(spot.more ? { e: () => more('') } : {}) }, end)
  return (
    <div id="explain" className={spot.wide ? 'wide' : undefined} ref={box} onMouseDown={press}>
      <button type="button" className="btn" id="exQuick" title={`${t.about} (S)`} disabled={!!now} onClick={quick}>{t.quick}</button>
      {spot.more && !spot.wide && <button type="button" className="sm" id="goDeeper" title="E" onClick={() => more('')}>{t.deeper(`„${short(words, 24)}”`)}</button>}
      {spot.tools?.map((x) => <button key={x.title} type="button" className="sm" title={x.about} onClick={() => { x.run(words, ask()); end() }}>{x.title}</button>)}
      <Composer onSend={(e) => { e.preventDefault(); const q = ask(); if (q) void askQuick(q); else field.current?.focus() }} field={field} id="fq" label={t.here} onKeyDown={leaves(end)}
        onText={place} mic={<Mic field={field} label={t.speak} done={() => quick()} lang={spot.lang} />} send={<button className="btn" id="fqAsk">{t.ask}</button>} />
      {(thread.length > 0 || now) && (
        <p id="exAns" ref={told} aria-live="polite" onPointerDown={holdBubble} className={now ? 'loading' : undefined}>
          {[...thread.slice(-3), ...(now ? [now] : [])].map((x, i) => <span key={i}>{x.q && <span className="xq">{x.q}</span>}<span className="xa">{x.a}</span></span>)}
          {last && <span className="xdo">{last.q && spot.more && <button type="button" className="sm xmore" title={spot.more.about} onClick={() => more(last.q)}>{spot.more.last}</button>}<IconButton icon="copy" label={common.copy} onClick={() => void copyText(last.a)} /></span>}
        </p>
      )}
    </div>
  )
}
