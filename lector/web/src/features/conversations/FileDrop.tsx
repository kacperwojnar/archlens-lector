import { useState, type DragEvent, type ReactNode } from 'react'
import { useHost } from '../../shared/api'
import { go } from '../../shared/navigation'
import { sendFiles } from './exportFile'

/** A place onto which a file from Claude can be dropped. */
export function FileDrop({ className, id, children }: { className: string; id: string; children: ReactNode }) {
  const [over, setOver] = useState(false), here = useHost()
  const isFile = (e: DragEvent) => !!here?.local && [...e.dataTransfer.types].includes('Files')
  return (
    <section className={over ? `${className} filein` : className} id={id}
      onDragOver={(e) => { if (isFile(e)) { e.preventDefault(); setOver(true) } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false) }}
      onDrop={(e) => {
        setOver(false)
        if (!isFile(e)) return
        e.preventDefault()
        go({ v: 'full' })
        void sendFiles([...e.dataTransfer.files])
      }}>
      {children}
    </section>
  )
}
