import { useEffect, useRef, useState } from 'react'
import { useKeys } from '../keys'
import { Icon } from './Icon'

export interface MenuItem { title: string; about: string; run: () => void; danger?: boolean }

/** The small menu under the three dots. */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    list.current?.querySelector('button')?.focus({ preventScroll: true })
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  useKeys((e) => {
    if (e.key === 'Escape') { setOpen(false); button.current?.focus(); return true }
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!step) return false
    const all = [...(list.current?.querySelectorAll('button') ?? [])], at = all.indexOf(document.activeElement as HTMLButtonElement)
    all[(at + step + all.length) % all.length]?.focus()
    return true
  }, open)

  return (
    <div className="more" ref={box}>
      <button ref={button} type="button" className="q" title={label} aria-label={label} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="more" />
      </button>
      <div className="menu" ref={list} hidden={!open}>
        {items.map((it) => (
          <button key={it.title} type="button" className={it.danger ? 'red' : undefined} onClick={() => { setOpen(false); it.run() }}>
            <b>{it.title}</b><span>{it.about}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
