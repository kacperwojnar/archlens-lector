import { useEffect } from 'react'
import { NWNOT, NWPROJ, nwKind } from 'lector:new'
import { connected } from '../../shared/api'
import { createStore, useStore } from '../../shared/store'
import { fold } from '../../shared/words'

/* The project that a question or a pasted text is about. It is chosen with a click, or read from the words: the name of a project, or "this project", which is the one that was
   worked
   in last. Nobody has to say which one they mean when the words of the question are the words of one of them: that is asked of the server on this computer, never of a model. */
export interface About { key: string; name: string }
interface State { list: About[]; /** null: read from the words, false: about none */ picked: About | false | null; guess: { q: string; key: string } }
export const about = createStore<State>({ list: [], picked: null, guess: { q: '', key: '' } })
const patch = (some: Partial<State>) => about.set((was) => ({ ...was, ...some }))
export const pick = (x: About | false | null): void => patch({ picked: x })
const SHORTEST = 14, LONGEST = 600, SOON = 300, LATE = 2500

export function aboutOf(text: string, { list, picked, guess }: State): About | null {
  if (picked) return picked
  const v = fold(text)
  if (picked === false || !v.trim() || v.length > LONGEST) return null
  const named = list.find((p) => p.name.length > 3 && v.includes(fold(p.name)))
  if (named) return named
  if (nwKind(text) === 'topic' && NWPROJ.test(v) && !NWNOT.test(v) && list[0]) return list[0]
  const same = guess.key && v.trim().startsWith(guess.q.slice(0, Math.max(12, guess.q.length - 12)))
  return (same && list.find((p) => p.key === guess.key)) || null
}
/** Resolves when it is known whose words these are, or when it takes too long. */
export async function guessNow(text: string): Promise<void> {
  const q = fold(text).trim(), { local } = await connected(), { list, picked, guess } = about.get()
  if (!local || !list.length || picked !== null || q.length < SHORTEST || q.length > LONGEST || nwKind(text) !== 'topic' || guess.q === q) return
  const got = await Promise.race([local.get<{ key?: string }>(`api/guess?q=${encodeURIComponent(q)}`).catch(() => null), new Promise<null>((done) => setTimeout(() => done(null),
    LATE))])
  patch({ guess: { q, key: got?.key ?? '' } })
}
/** Follows what is being typed. */
export function useAbout(text: string): { list: About[]; now: About | null; picked: State['picked'] } {
  const it = useStore(about)
  useEffect(() => { void connected().then(({ local }) => local?.get<{ projects?: About[] }>('api/projects').then((d) => { if (d.projects) patch({ list: d.projects }) },
    () => {})) }, [])
  useEffect(() => { const timer = setTimeout(() => void guessNow(text), SOON); return () => clearTimeout(timer) }, [text, it.list, it.picked])
  return { list: it.list, now: aboutOf(text, it), picked: it.picked }
}
