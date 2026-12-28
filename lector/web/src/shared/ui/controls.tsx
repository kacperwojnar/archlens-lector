import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export function Button({ look = 'sm', title, onClick, children }: { look?: 'btn' | 'sm' | 'tk-link'; title?: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" className={look} title={title} onClick={onClick}>{children}</button>
}

export function IconButton({ icon, label, onClick, className = '', id,
  off }: { icon: IconName; label: string; onClick: () => void; className?: string; id?: string; off?: boolean }) {
  return <button type="button" id={id} disabled={off} className={`q ${className}`.trim()} title={label} aria-label={label} onClick={onClick}><Icon name={icon} /></button>
}

/** One of a few. */
export function Choice<T extends string>({ label, now, options, onChoose }: { label: string; now: T; options: [T, string][]; onChoose: (v: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([value, text]) => (
        <button key={value} type="button" aria-pressed={value === now} onClick={() => onChoose(value)}>{text}</button>
      ))}
    </div>
  )
}

export function Switch({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return <button type="button" role="switch" className="sw" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />
}
