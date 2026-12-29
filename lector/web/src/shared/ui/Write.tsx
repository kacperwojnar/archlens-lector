import { useEffect, useRef, type FormEvent, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { Shot } from '../engines'
import { kept, keep } from '../settings/storage'
import { createStore, useStore } from '../store'
import { useTexts } from '../texts'
import { COMMON } from '../texts/common'
import { Mic } from './Mic'

/* Whatever somebody writes in, everywhere in the program. It belongs to the program and not to what is shown: a field beside a printed
   picture has the paper, the ink and the letters of the program. It takes the whole width, begins with room for more than one line,
   grows with the words, and what was not sent yet is still there when they come back. */

type Field = RefObject<HTMLTextAreaElement | null>
export interface Writing {
  field?: Field; id?: string; label: string; /** what stands in it while it is empty; the label when left out */ hint?: string
  /** how many lines there is room for before it grows */ lines?: number
  most?: number; className?: string; focus?: boolean; /** what it is the answer to, among several */ k?: string
  /** what stands in it, when somebody else may change it too */ text?: string
  /** a name under which words that were not sent are kept while this page is open */ draft?: string
  onText?: (text: string) => void; onDone?: (text: string) => void; onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void
}
const drafts = new Map<string, string>()
const fill = (f: HTMLTextAreaElement, words: string) => { if (f.value !== words) f.value = words }
/** Setting its value makes the field measure itself again (Shot.grows). */
const measure = (f: HTMLTextAreaElement) => { const words = f.value; f.value = words }

export function Write({ field, id, label, hint, lines = 2, most = 12_000, className = '', focus, text, draft, k, onText, onDone, onKeyDown }: Writing) {
  const own = useRef<HTMLTextAreaElement>(null), box = field ?? own, tell = useRef(onText)
  useEffect(() => { tell.current = onText })
  useEffect(() => { if (box.current) Shot.grows(box.current, most) }, [box, most])
  useEffect(() => { if (box.current && text != null) fill(box.current, text) }, [box, text])
  useEffect(() => {
    const f = box.current
    if (!f || !draft) return
    fill(f, drafts.get(draft) ?? '')
    tell.current?.(f.value)
    return () => { if (f.value.trim()) drafts.set(draft, f.value); else drafts.delete(draft) }
  }, [box, draft])
  return <textarea id={id} ref={box} className={`wr ${className}`.trim()} rows={1} data-lines={lines} data-k={k} placeholder={hint ?? label} aria-label={label} autoFocus={focus} defaultValue={text}
    onInput={(e) => onText?.(e.currentTarget.value)} onBlur={(e) => onDone?.(e.currentTarget.value)} onKeyDown={onKeyDown} />
}

/* how high somebody has pulled the field at the foot of a page; 0 is as high as its words */
const high = createStore(Number(kept('writeHigh', 0)) || 0)
const pull = (to: number) => high.set(Math.round(Math.max(0, Math.min(innerHeight * .6, to))))
function Grip({ field }: { field: Field }) {
  const t = useTexts(COMMON), now = useStore(high), from = useRef<{ y: number; h: number } | null>(null)
  const stop = () => { if (from.current) keep('writeHigh', high.get()); from.current = null }
  const by = (e: PointerEvent) => { if (from.current) pull(from.current.h + from.current.y - e.clientY) }
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowUp: 24, ArrowDown: -24 }[e.key]
    if (!step) return
    e.preventDefault()
    e.stopPropagation()
    pull((now || (field.current?.offsetHeight ?? 0)) + step)
    keep('writeHigh', high.get())
  }
  return <div className="cp-grip" role="separator" aria-orientation="horizontal" aria-label={t.writeHigh} aria-valuenow={now} title={t.writeHighT} tabIndex={0} onKeyDown={keys}
    onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, h: field.current?.offsetHeight ?? 0 } }}
    onPointerMove={by} onPointerUp={stop} onPointerCancel={stop} onDoubleClick={() => { pull(0); keep('writeHigh', 0) }} />
}

export interface Composing extends Writing {
  field: Field; form?: string; formClass?: string; onSend: (e: FormEvent) => void
  /** what else can be done from here, at the left */ tools?: ReactNode
  /** at the right, before the button that sends */ more?: ReactNode; send: ReactNode
  /** the way in with the voice, when it is not the plain one */ mic?: ReactNode
  /** at the foot of a page: its height can be pulled */ foot?: boolean
}
/** A field with a row of its own for the buttons, so the words have the whole width however many buttons there are. */
export function Composer({ form, formClass = '', onSend, tools, more, send, mic, foot, ...writing }: Composing) {
  const t = useTexts(COMMON), tall = useStore(high), { field } = writing
  useEffect(() => { if (foot && field.current) measure(field.current) }, [foot, field, tall])
  /* a press on the empty part of the box is meant for the field */
  const into = (e: { target: EventTarget; currentTarget: EventTarget; preventDefault: () => void }) => {
    if (e.target !== e.currentTarget && !(e.target as Element).matches('.cp-row,.cp-key')) return
    e.preventDefault()
    field.current?.focus()
  }
  return (
    <form className={`cp ${formClass}`.trim()} id={form} onSubmit={onSend} onMouseDown={into} style={foot && tall ? { ['--cp-high' as string]: `${tall}px` } : undefined}>
      {foot && <Grip field={field} />}
      <Write {...writing} />
      <div className="cp-row">
        {tools}<span className="cp-key">{t.writeKeys}</span>
        <span className="cp-end">{mic ?? <Mic field={field} />}{more}{send}</span>
      </div>
    </form>
  )
}
