import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { placesOf, rangesIn, seek } from './search'
import { reading, target } from './store'
import { useStore } from '../../shared/store'
import type { State, Turn } from './types'

const PAGE = 16 // messages that are put on the page at a time
const NEAR = 90 // so close to the end counts as the end
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const find = (box: HTMLElement, id: string) => [...box.querySelectorAll<HTMLElement>('.tk-t')].find((a) => a.dataset.id === id)
const before = (turns: Turn[], n: number, by: number) => turns[Math.max(0, turns.findIndex((t) => t.n >= n) - by)]?.n ?? 0

function firstShown(turns: Turn[]): number {
  const asked = turns.findLastIndex((t) => t.role === 'user')
  return turns[Math.min(Math.max(0, turns.length - PAGE), asked < 0 ? Infinity : asked)]?.n ?? 0
}

/** Which messages are on the page, and where it stands: at the last question first, then with the reply that is being written, unless
 *  somebody has scrolled away; at a message that was asked for; at the words that are looked for. */
export function useTurnScroll(key: string, turns: Turn[], state: State) {
  const box = useRef<HTMLDivElement>(null)
  const [low, setLow] = useState(() => firstShown(turns)), [fresh, setFresh] = useState(false), [here, setHere] = useState('')
  const stick = useRef(true), height = useRef<number | null>(null), was = useRef<{ turns: Turn[] } | null>(null)
  const goal = useStore(target), looked = useStore(seek), sought = looked?.key === key ? looked : null
  const places = sought ? placesOf(turns, sought.words) : []
  const start = places.findIndex((t) => t.n === sought?.n), many = places.length
  const at = many ? (((start < 0 ? many - 1 : start) + (sought?.step ?? 0)) % many + many) % many : -1, place = places[at]
  const wanted = goal?.key === key ? turns.find((t) => t.id === goal.id) : undefined

  /* whatever is to be shown is on the page, and one message above it */
  const need = Math.min(low, ...[place, wanted].flatMap((t) => (t && t.n < low ? [before(turns, t.n, 1)] : [])))
  if (need < low) setLow(need)

  const older = useCallback(() => {
    if (!box.current) return
    height.current = box.current.scrollHeight - box.current.scrollTop
    setLow((n) => before(turns, n, PAGE))
  }, [turns])

  /* what was read stays where it was when older messages come above it */
  useLayoutEffect(() => {
    if (height.current != null && box.current) box.current.scrollTop = box.current.scrollHeight - height.current
    height.current = null
  }, [low])

  useLayoutEffect(() => {
    const it = box.current, old = was.current?.turns
    if (!it || old === turns) return
    was.current = { turns }
    const last = turns.at(-1), busy = state === 'working' || state === 'writing'
    if (!old) {
      const all = it.querySelectorAll<HTMLElement>('.tk-u'), question = all[all.length - 1]
      it.scrollTop = busy || !question ? it.scrollHeight : Math.max(0, question.offsetTop - 10)
      stick.current = it.scrollHeight - it.scrollTop - it.clientHeight < NEAR
      return
    }
    /* a new question: the person is there now */
    if (last?.role === 'user' && last.kind !== 'summary' && !old.some((t) => t.n === last.n)) stick.current = true
    if (stick.current) it.scrollTo({ top: it.scrollHeight, behavior: still() ? 'auto' : 'smooth' })
    // eslint-disable-next-line react-hooks/set-state-in-effect -- whether it is out of sight is known only from the page
    else if (state !== 'working') setFresh(true)
  }, [turns, state])

  /* a window that changes its size, or a keyboard on a phone, leaves the last message in sight */
  useEffect(() => {
    const it = box.current
    if (!it) return
    const size = new ResizeObserver(() => { if (stick.current) it.scrollTop = it.scrollHeight })
    size.observe(it)
    return () => size.disconnect()
  }, [])

  useEffect(() => reading.subscribe(() => { stick.current = false }), [])

  /* to one message */
  useEffect(() => {
    const it = box.current, a = it && wanted && find(it, wanted.id)
    if (goal?.key === key) target.set(null)
    if (!a) return
    stick.current = false
    it.scrollTop = Math.max(0, a.offsetTop - 12)
    setHere(wanted.id)
  }, [goal, wanted, key])
  useEffect(() => {
    if (!here) return
    const timer = setTimeout(() => setHere(''), 2600)
    return () => clearTimeout(timer)
  }, [here])

  /* to the words, and a mark on all of them */
  const words = sought?.words.join(' ') ?? '', step = sought?.step ?? 0, done = useRef('')
  useEffect(() => {
    const it = box.current, marks = 'highlights' in CSS ? CSS.highlights : null
    if (!it || !words) { marks?.delete('found'); done.current = ''; return }
    marks?.set('found', new Highlight(...[...it.querySelectorAll('.tk-t')].flatMap((a) => rangesIn(a, words.split(' ')))))
    const id = `${words}|${step}|${sought?.n}`, a = place && find(it, place.id)
    if (!a || done.current === id) return
    done.current = id
    stick.current = false
    const range = rangesIn(a, words.split(' '))[0], top = (range ?? a).getBoundingClientRect().top - it.getBoundingClientRect().top
    it.scrollTop += top - (range ? it.clientHeight * 0.36 : 12)
  }, [words, step, sought?.n, place, low, turns])
  useEffect(() => () => { if ('highlights' in CSS) CSS.highlights.delete('found') }, [])

  const scrolled = () => {
    const it = box.current
    if (!it) return
    stick.current = it.scrollHeight - it.scrollTop - it.clientHeight < NEAR
    if (stick.current) setFresh(false)
    /* the whole conversation, as far up as one scrolls */
    if (it.scrollTop < 500 && (turns[0]?.n ?? 0) < low && it.scrollHeight > it.clientHeight + 500) older()
  }
  const toNew = () => {
    setFresh(false)
    const all = box.current?.querySelectorAll('.tk-a')
    all?.[all.length - 1]?.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' })
  }
  return { box, shown: turns.filter((t) => t.n >= low), more: (turns[0]?.n ?? 0) < low, older, fresh, toNew, here, scrolled, sought, place, at, many }
}
