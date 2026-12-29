import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { useKeys } from '../keys'
import { Icon } from './Icon'

export interface MenuItem { title: string; about: string; run: () => void; danger?: boolean; /** it holds now */ on?: boolean
  /** what it belongs to; the name stands above the first of them */ group?: string }

interface Shape { items: MenuItem[]; id?: string; /** the id of the button */ button?: string; look: string; title?: string; label?: string; name: ReactNode
  /** both lie straight in the line in which the button stands */ bare?: boolean }
/** A button with a small menu under it. */
export function DropMenu({ items, id, button: buttonId, look, title, label, name, bare }: Shape) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    list.current?.querySelector('button')?.focus({ preventScroll: true })
    const outside = (e: PointerEvent) => { if (![button, list].some((x) => x.current?.contains(e.target as Node))) setOpen(false) }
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

  const both = (
    <>
      <button ref={button} type="button" id={buttonId} className={look} title={title} aria-label={label} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>{name}</button>
      <div className="menu" id={id} ref={list} hidden={!open}>
        {items.map((it, i) => (
          <Fragment key={it.title}>
            {it.group && (!i || it.group !== items[i - 1].group) && <p className="menu-of">{it.group}</p>}
            <button type="button" className={it.danger ? 'red' : it.on ? 'on' : undefined} onClick={() => { setOpen(false); it.run() }}>
              <b>{it.title}</b>{it.about && <span>{it.about}</span>}
            </button>
          </Fragment>
        ))}
      </div>
    </>
  )
  return bare ? both : <div className="more">{both}</div>
}
/** The small menu under the three dots. */
export function Menu({ label, items, id, list }: { label: string; items: MenuItem[]; id?: string; /** the id of the menu itself */ list?: string }) {
  return <DropMenu items={items} id={list} button={id} look="q" title={label} label={label} name={<Icon name="more" />} />
}
