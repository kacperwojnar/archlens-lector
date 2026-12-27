import { textsNow } from '../texts'
import { COMMON } from '../texts/common'
import { note } from './toast'

/** Copies and says so. An older way is there for pages that may not use the clipboard. */
export async function copyText(text: string): Promise<void> {
  const t = textsNow(COMMON)
  try { await navigator.clipboard.writeText(text) } catch {
    const box = document.createElement('textarea')
    box.value = text
    box.style.cssText = 'position:fixed;opacity:0'
    document.body.append(box)
    box.select()
    const done = document.execCommand('copy')
    box.remove()
    if (!done) { note(t.copyByHand); return }
  }
  note(t.copied)
}
