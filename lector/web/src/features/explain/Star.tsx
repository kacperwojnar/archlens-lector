import { useEffect, useRef, useState } from 'react'
import { useKeys } from '../../shared/keys'
import { useTexts } from '../../shared/texts'
import { talk } from '../conversations'
import { letGo } from './live'
import { explain } from './shots'
import { EXPLAIN } from './texts'

const MIN = 24 // a shorter paragraph says nothing that could be explained

/** The turn whose message this element is a part of. */
export function turnOf(e: Element | null) {
  const it = e?.closest<HTMLElement>('.tk-t')
  return it ? talk.get().turns.find((t) => t.id === it.dataset.id && String(t.n) === it.dataset.n) : undefined
}
function blockAt(e: Element, answer: Element): HTMLElement | null {
  let it = e.closest<HTMLElement>('[data-ans] li')
  if (!it || (it.textContent?.length ?? 0) < MIN) for (it = e as HTMLElement; it && it.parentElement !== answer;) it = it.parentElement
  return it && (it.textContent?.trim().length ?? 0) >= MIN && !/^(H\d|HR)$/.test(it.tagName) ? it : null
}

/** A star beside the paragraph under the pointer: it explains only that one. */
export function Star() {
  const t = useTexts(EXPLAIN), star = useRef<HTMLButtonElement>(null), [block, setBlock] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const column = star.current?.parentElement
    if (!column) return
    const over = (e: PointerEvent) => {
      const at = e.target as Element
      if (e.pointerType === 'touch' || at.closest('#tkStar')) return
      if (at.closest('.nr')) { setBlock(null); return }
      const answer = at.closest('[data-ans]')
      if (!answer) { if (!at.closest('.tk-t')) setBlock(null); return }
      if (at === answer) return
      const it = blockAt(at, answer)
      if (it) setBlock(it)
    }
    const leave = () => setBlock(null), room = column.closest('#tkScroll')
    column.addEventListener('pointerover', over)
    column.addEventListener('pointerleave', leave)
    for (const name of ['wheel', 'touchmove']) room?.addEventListener(name, letGo, { passive: true })
    return () => {
      column.removeEventListener('pointerover', over)
      column.removeEventListener('pointerleave', leave)
      for (const name of ['wheel', 'touchmove']) room?.removeEventListener(name, letGo)
    }
  }, [])

  useEffect(() => {
    const s = star.current, column = s?.parentElement
    if (!s || !column || !block) return
    const c = column.getBoundingClientRect(), r = block.getBoundingClientRect(), left = r.left - c.left - (block.tagName === 'LI' ? 58 : 40)
    s.style.transform = `translate(${Math.max(0, Math.round(left))}px,${Math.round(r.top - c.top - 3)}px)`
    return () => block.classList.remove('tk-lit')
  }, [block])

  const go = () => {
    const turn = turnOf(block), frag = block?.innerText.trim()
    setBlock(null)
    if (turn && frag) explain({ turn, frag })
  }
  useKeys((e) => { if (e.key.toLowerCase() !== 'e') return false; go(); return true }, !!block)

  return (
    <button type="button" className="tk-star" id="tkStar" ref={star} hidden={!block} title={t.explain} aria-label={t.explain} onClick={go}
      onPointerEnter={() => block?.classList.add('tk-lit')} onPointerLeave={() => block?.classList.remove('tk-lit')} />
  )
}
