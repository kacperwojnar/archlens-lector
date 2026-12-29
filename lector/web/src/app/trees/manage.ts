import { showNotes } from '../../shared/ui/export'
import { go } from '../../shared/navigation'
import { textsNow } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { why } from '../../shared/texts/errors'
import { note } from '../../shared/ui/toast'
import { fileName, short } from '../../shared/words'
import { openConversation } from '../../features/conversations'
import { markTold, notesTold, openInTalk, removeTold, renameTold } from '../../features/explain'
import { notesOfLesson, openLesson, renameLesson, takeLesson } from '../../features/lessons'
import type { Item } from './items'
import { TREES } from './texts'

/* What can be done with a line of the Library. */
const chatOf = (x: Item) => (x.row?.chat ? { ...x.row.chat, title: x.row.topic } : null)

export function openItem(x: Item): void {
  const chat = chatOf(x)
  if (x.folder) go({ v: 'atlas', d: x.folder })
  else if (chat) openInTalk(chat, x.row!.id, x.node, true)
  else if (x.row) void openLesson(x.row.id)
}
export const openTalkOf = (x: Item): void => { const chat = chatOf(x); if (chat) openConversation(chat) }

const said = (work: Promise<unknown>): void => { work.catch((e: unknown) => note(textsNow(TREES).notDone(why(e)))) }
export function renameItem(x: Item, title: string): void {
  const name = title.trim(), chat = chatOf(x)
  if (name && name !== x.title && x.row) said(chat ? renameTold(chat, x.node, name) : renameLesson(x.row.id, name))
}
export const markItem = (x: Item): void => { const chat = chatOf(x); if (chat) said(markTold(chat, x.node, 'back')) }

export function exportItems(list: Item[]): void {
  said((async () => {
    const all: string[] = []
    for (const x of list) { const chat = chatOf(x); if (x.row) all.push(await (chat ? notesTold(chat, x.node) : notesOfLesson(x.row.id))) }
    showNotes(all.filter(Boolean).join('\n\n---\n\n'), fileName(list.length === 1 ? list[0].title : textsNow(COMMON).trees, 'lector'))
  })())
}

/** Several at once are one step, and one click brings all of them back. */
export function removeItems(list: Item[]): void {
  said((async () => {
    const t = textsNow(TREES), undo: (() => Promise<void> | void)[] = [], talks = new Map<string, Item[]>()
    let many = 0
    for (const x of list) if (x.row?.chat) talks.set(x.row.id, [...(talks.get(x.row.id) ?? []), x])
    for (const some of talks.values()) {
      const back = await removeTold(chatOf(some[0])!, some.map((x) => x.node))
      if (back) { undo.push(back); many += some.length }
    }
    for (const x of list) if (x.row && !x.row.chat) { const gone = await takeLesson(x.row.id); if (gone) { many++; if (gone.undo) undo.push(gone.undo) } }
    if (!many) return
    const all = async () => { for (const back of undo) await back(); note(textsNow(COMMON).restored) }
    note(list.length === 1 ? t.removed(short(list[0].title, 50)) : t.removedN(many), { run: () => said(all()) })
  })())
}
