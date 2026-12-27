import { connected } from '../../shared/api'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { note } from '../../shared/ui/toast'
import { TALKS } from './texts'
import type { Export } from './types'

/* A file with all conversations, which Claude gives out by itself. sent: how much of it has gone to the server. */
type Bad = 'expManifest' | 'expOther' | 'expFail'
export interface FileState { now: Export | null; sent: number | null; bad: Bad | ''; good: string }
export const file = createStore<FileState>({ now: null, sent: null, bad: '', good: '' })
const patch = (some: Partial<FileState>) => file.set((was) => ({ ...was, ...some }))
const badOf = (why: string): Bad => (why === 'manifest' ? 'expManifest' : why === 'other' ? 'expOther' : 'expFail')

export function heardExport(now: Export): void {
  const was = file.get().now, t = textsNow(TALKS)
  patch({ now })
  if (now.busy) patch({ bad: '', good: '' })
  else if (was && was.n !== now.n && now.n) {
    if (now.error) patch({ bad: badOf(now.error), good: '' })
    else { const good = now.new ? t.expDone(now.chats) : t.expSame; patch({ bad: '', good }); note(good) }
  }
}

export function fileSays(s: FileState): string {
  const t = textsNow(TALKS)
  if (s.now?.busy) return t.expBusy(s.now.chats)
  return s.sent != null ? t.expSend(s.sent) : s.bad ? t[s.bad] : s.good
}
export const isBusy = (s: FileState): boolean => !!s.now?.busy || s.sent != null
/** What was said about the last file is over. */
export const forgetFile = (): void => { if (!isBusy(file.get())) patch({ bad: '', good: '' }) }

export async function sendFiles(files: File[]): Promise<void> {
  const { local } = await connected()
  if (!local || file.get().sent != null) return
  for (const one of files) {
    patch({ sent: 0, bad: '', good: '' })
    try {
      await local.upload(`api/claude/export?name=${encodeURIComponent(one.name)}`, one, (sent) => patch({ sent }))
      patch({ sent: null })
    } catch (e) { patch({ sent: null, bad: badOf((e as Error).message) }) }
  }
}
