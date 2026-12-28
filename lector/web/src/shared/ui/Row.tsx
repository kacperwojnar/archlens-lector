import type { ReactNode } from 'react'

/** One line of the settings: what it is, and what can be chosen. */
export function Row({ title, about, wide, children }: { title: string; about: string; wide?: boolean; children?: ReactNode }) {
  return <div className={wide ? 'st-row tall' : 'st-row'}><div><h3>{title}</h3><p>{about}</p></div>{children}</div>
}
