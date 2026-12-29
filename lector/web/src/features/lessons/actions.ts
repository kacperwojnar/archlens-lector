import { SAMPLE_RAW, titlesPrompt } from 'lector:slides'
import { connected } from '../../shared/api'
import { go, place } from '../../shared/navigation'
import { kept } from '../../shared/settings/storage'
import { textsNow } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { why } from '../../shared/texts/errors'
import { dropTree } from '../../shared/trees'
import { note } from '../../shared/ui/toast'
import { short } from '../../shared/words'
import type { Lesson, LessonNode } from '../../shared/lesson/types'
import { lessonOf, loadLesson, saveLesson, written } from './keep'
import { askAI } from './model'
import { lessonNotes } from './notes'
import { goOnFrom, openNode, overtake, stand } from './player'
import { changed, growing, open, play, room } from './state'
import { LESSONS } from './texts'

/* What somebody does with a whole lesson: open, close, delete, take back. */
let wanted = ''
/** Opens a lesson that was saved. A half watched one starts where it stopped, unless a branch is named. */
export async function openLesson(id: string, node = ''): Promise<boolean> {
  const now = open()
  if (now?.id === id) { go({ v: 'slides', d: id }); if (node) openNode(node); return true }
  wanted = id
  const t = await loadLesson(id)
  if (wanted !== id) return true
  if (!t) { note(textsNow(LESSONS).cannotOpen); return false }
  stand(t)
  go({ v: 'slides', d: id })
  if (node && t.nodes[node]) openNode(node)
  else goOn(t)
  return true
}
function goOn(t: Lesson): void {
  const at = kept<{ id?: string; slide?: number; line?: number } | null>('place', null)
  if (at?.id === t.id && at.slide && t.slides[at.slide]) goOnFrom(at.slide, at.line ?? 0)
}
/** What a lesson looks like, without a model. */
export function openSample(): void {
  const t = lessonOf({ ...SAMPLE_RAW, id: 'sample' })
  if (!t) return
  wanted = t.id
  stand(t)
  go({ v: 'slides', d: t.id })
}
/** The page was loaded with a lesson in its history. */
export async function returnTo(id: string): Promise<void> {
  if (open()?.id === id || wanted === id) return
  if (id === 'sample') { openSample(); return }
  const t = id ? ((wanted = id), await loadLesson(id)) : null
  if (place.get()?.v !== 'slides' || place.get()?.d !== id || open()?.id === id) return
  if (t) { stand(t); goOn(t) } else go({ v: 'chats' }, true)
}
export const close = (): void => { if (play.get().map) changed({ map: false }); else go(room) }

/** Takes a lesson away, and gives back how to undo it; null when it could not be done. */
export async function takeLesson(id: string): Promise<{ topic: string; undo?: () => void } | null> {
  const words = textsNow(LESSONS), now = open(), t = now?.id === id && !growing.has(now.nodes[now.rootId]) ? now : await loadLesson(id), { inbox } = await connected(), sent = id.startsWith('inbox-') ? id.slice(6) : ''
  let doc: object | null = null
  try {
    await written()
    await dropTree(id)
    if (sent && inbox) doc = await inbox.remove(sent)
  } catch (e) { note(words.notRemoved(why(e))); return null }
  if (now?.id === id) { overtake(); changed({ lesson: null, playing: false }); if (place.get()?.v === 'slides') go({ v: 'trees' }, true) }
  return { topic: t?.topic ?? '', ...(t ? { undo: () => { if (sent && doc) void inbox?.put(sent, doc); saveLesson(t) } } : {}) }
}
export async function removeLesson(id: string, title = ''): Promise<void> {
  const gone = await takeLesson(id), { undo } = gone ?? {}
  if (gone) note(textsNow(LESSONS).removed(short(gone.topic || title, 50)), undo ? { run: () => { undo(); note(textsNow(COMMON).restored) } } : undefined)
}
/** What a person calls it. */
export async function renameLesson(id: string, title: string): Promise<void> {
  const now = open(), t = now?.id === id ? now : await loadLesson(id)
  if (!t) return
  t.topic = title
  t.nodes[t.rootId].title = title
  saveLesson(t)
  changed()
  await written()
}
export const notesOfLesson = async (id: string): Promise<string> => { const t = await loadLesson(id); return t ? lessonNotes(t) : '' }

export function removeBranch(): void {
  const t = open(), n = t?.nodes[t.at]
  if (!t || !n || n.id === t.rootId || t.sample || growing.has(n)) return
  const gone: LessonNode[] = [], walk = (x: LessonNode) => { gone.push(x); Object.values(t.nodes).filter((k) => k.parent === x.id).forEach(walk) }
  walk(n)
  gone.forEach((x) => { delete t.nodes[x.id] })
  const up = t.nodes[n.parent ?? ''] ? n.parent! : t.rootId
  openNode(up, Math.min(Math.max(0, n.from), Math.max(0, t.nodes[up].slides.length - 1)))
  saveLesson(t)
  note(textsNow(LESSONS).removed(short(n.title, 50)), { run: () => {
    gone.forEach((x) => { t.nodes[x.id] = x })
    saveLesson(t)
    if (open() === t) openNode(n.id)
    note(textsNow(COMMON).restored)
  } })
}

const named = new Set<string>()
/** The map: branches that were only called by their question get a title of their own. */
export async function openMap(): Promise<void> {
  const t = open()
  if (!t) return
  changed({ map: true })
  const list = Object.values(t.nodes).filter((n) => n.id !== t.rootId && !n.named && n.slides.length && !growing.has(n)).slice(0, 30)
  if (t.sample || named.has(t.id) || !list.length) return
  named.add(t.id)
  try {
    const m = /\{[\s\S]*\}/.exec(await askAI(t, titlesPrompt(t, list), { kind: 'ask' })), got = m ? (JSON.parse(m[0]) as Record<string, unknown>) : {}
    for (const n of list) {
      const title = got[n.id]
      if (typeof title !== 'string' || !title.trim()) continue
      n.title = title.trim().replace(/^["„”'«]+|["„”'»?.]+$/g, '').slice(0, 60)
      n.named = 1
    }
    saveLesson(t)
    changed()
  } catch { /* the titles stay as they were asked */ }
}
