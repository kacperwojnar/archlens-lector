import { DeckForms } from 'lector:forms'
import { settings, type Lang } from '../../../shared/settings/settings'
import { keep, kept } from '../../../shared/settings/storage'
import { createStore } from '../../../shared/store'
import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { hasVoice, hush, readLines } from '../../../shared/voice'
import { sentences } from './blocks'
import { covered, uncover } from '../ways/veil'
import { faceOf, homeOf, isEach, isMap, isPlace, making, stopsOf, tellOf } from './nodes'
import { goTo, here, nodeNow, panel } from './player'
import { CARDS } from './texts'
import type { CardStop, DeckNode } from './types'

/* The cards read themselves aloud, one after another. What is read is what stands on the page, and the sentence that is being read is
   lit there. Without a voice the cards still go on, at the pace of somebody who reads them. */
export const reading = createStore(false)
let mine = 0 // counts up when something else begins, so that what went on before ends
let at = ''
const sleep = (ms: number) => new Promise((done) => { setTimeout(done, ms) })
const placeNow = () => { const p = here(); return p ? `${homeOf(p.id)}|${p.spot?.id ?? ''}|${p.spot?.j ?? 0}` : '' }
/** true when the time has passed and nobody has done anything else. */
async function rest(ms: number, my: number): Promise<boolean> {
  for (const end = Date.now() + ms; Date.now() < end;) { await sleep(Math.min(90, Math.max(1, end - Date.now()))); if (my !== mine) return false }
  return my === mine
}

/* ---- the sentences on the page ---- */
/* el: a sentence with an element of its own, in an imagined place; those before it stay lit too */
interface Line { text: string; range: Range; el?: HTMLElement }
const sheet = (): Element | null => document.querySelector('#woStage :is(.wo-sc,.sp-now)') ?? document.querySelector('#woTale .wo-sheet')
const SAID = 'h1,h2,.wo-gist,.dk-say p,.dk-say li,.dk-not>span,.dk-hook p', NOT = 'pre,.wo-at,.wo-loc,ul,ol,button,.dk-legend'
/* at: the place on the one page, where each thing says for which stop it is read */
function linesOf(root: Element, at = ''): Line[] {
  const own = [...root.querySelectorAll<HTMLElement>('[data-say]>span')]
  if (own.length) return own.map((el) => { const range = document.createRange(); range.selectNodeContents(el); return { text: (el.textContent ?? '').trim(), range, el } })
  const said = at && root.classList.contains('pg') ? [...root.querySelectorAll<HTMLElement>('[data-aloud]')].filter((e) => e.dataset.aloud === at)
    .flatMap((e) => { const own = [...e.querySelectorAll('p,li')]; return own.length ? own : [e] }) : [...root.querySelectorAll('.dk-l')].slice(0, 1).flatMap((left) => [...left.querySelectorAll(SAID)])
  return said.filter((e) => !e.matches('.wo-at,.wo-loc') && !e.closest('.dk-legend')).flatMap((e) => {
    /* a point of a list is read without the points inside it, which are read after it */
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), marks: [Text, number][] = []
    let text = ''
    for (let t = walk.nextNode() as Text | null; t; t = walk.nextNode() as Text | null) {
      const out = t.parentElement?.closest(NOT)
      if (out && out !== e && e.contains(out)) continue
      for (let i = 0; i < t.data.length; i++) { text += t.data[i]; marks.push([t, i]) }
    }
    let from = 0
    return sentences(text).flatMap((s): Line[] => {
      const i = text.indexOf(s, from), first = marks.at(i), last = marks.at(i + s.length - 1)
      if (i < 0 || !first || !last) return []
      from = i + s.length
      const range = document.createRange()
      range.setStart(first[0], first[1])
      range.setEnd(last[0], last[1] + 1)
      return [{ text: s.replace(/\s+/g, ' '), range }]
    })
  })
}
/** Where among these sentences a place on the page is: in one of them, or after the last one before it. -1 when all of them come later. */
const lineAt = (lines: { range: Range }[], place: Range): number => lines.findLastIndex((l) => l.range.compareBoundaryPoints(Range.START_TO_START, place) <= 0)
function light(line: Line | null, rest = ''): void {
  const all = [...document.querySelectorAll('#wo [data-say]>span')], k = line?.el ? all.indexOf(line.el) : -1
  all.forEach((e, i) => { e.className = i < k ? 'done' : i === k ? 'on' : rest })
  if (line?.el) return
  if (!('highlights' in CSS)) return
  if (!line) { CSS.highlights.delete('woread'); return }
  CSS.highlights.set('woread', new Highlight(line.range))
  const room = document.querySelector('#woStage .wo-sc')?.getBoundingClientRect(), r = line.range.getBoundingClientRect()
  if (room && r.height && (r.top < room.top + 10 || r.bottom > room.bottom - 10)) line.range.startContainer.parentElement?.scrollIntoView({ block: 'center',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

/* ---- the player ---- */
const langOf = (n: DeckNode): Lang => (n.lang === 'en' || n.lang === 'pl' ? n.lang : settings.get().lang)
export function stopReading(): void {
  mine++
  hush()
  light(null)
  uncover()
  reading.set(false)
}
async function tell(lines: Line[], lang: Lang, my: number): Promise<boolean> {
  /* the sentence that answers the riddle comes after a pause, and the sheet over the picture is cut */
  if (covered.get() && lines.length > 1) {
    if (!(await say(lines.slice(0, -1), lang, my)) || !(await rest(950, my))) return false
    uncover()
    if (!(await rest(700, my))) return false
    return say(lines.slice(-1), lang, my)
  }
  return say(lines, lang, my)
}
async function say(lines: Line[], lang: Lang, my: number): Promise<boolean> {
  let k = 0
  const { sound, rate } = settings.get()
  if (sound && !hasVoice(lang) && !kept('talkVoice', false)) { keep('talkVoice', true); note(textsNow(CARDS).noVoice) }
  if (sound && hasVoice(lang)) {
    let heard = -1, since = Date.now()
    /* some browsers stop speaking without a word about it: then the cards go on by themselves */
    const quiet = async () => { while (my === mine && Date.now() - since < (heard < 0 ? 6000 : (lines[heard].text.length * 130) / rate + 6000)) await sleep(400); return false }
    const done = await Promise.race([readLines(lines.map((x) => x.text), lang, (i) => { heard = i; since = Date.now(); light(lines[i]) }), quiet()])
    if (my !== mine) return false
    if (done) return true
    hush()
    k = Math.max(0, heard)
  }
  for (const x of lines.slice(k)) { light(x); if (!(await rest(Math.max(1300, (x.text.length * 46) / rate), my))) return false }
  return true
}
/** After the words the eye gets its time. What waits for an answer stops the player. */
async function look(s: CardStop, my: number): Promise<boolean> {
  const n = nodeNow(), b = n && s.c ? faceOf(n, s.c).b : null
  if (!b || s.f) return true
  if (b.block === 'quiz') return false
  return rest((DeckForms.LOOK[b.block] || 2500) / settings.get().rate, my)
}
/** The next one, or a halt. */
function onwards(): void {
  const n = nodeNow(), p = here()
  if (!n || !p || p.i + 1 >= stopsOf(n).length || settings.get().auto === false) stopReading()
  else goTo(p.i + 1) // the player hears of it and reads on
}
/** from: a place on the page; the sentences before it are left out. */
async function read(from?: Range): Promise<void> {
  const my = ++mine
  hush()
  light(null)
  at = placeNow()
  if (!(await rest(450, my))) return
  const stop = () => {
    const n = nodeNow(), p = here(), list = n ? stopsOf(n) : []
    return n && p && (n.world || making.has(n.id)) ? { n, s: list[p.i] as CardStop | undefined, i: p.i, many: list.length } : null
  }
  /* what is still being written is read when it is whole */
  for (let now = stop(); now && (!now.s || now.s.k === 'wait' || now.s.c?.grows); now = stop()) if (!(await rest(250, my))) return
  const now = stop(), root = now?.s && sheet()
  if (!now?.s || !root) { if (my === mine) stopReading(); return }
  const lines = linesOf(root, `${now.s.id}|${now.s.j}`), first = from && root.contains(from.startContainer) ? Math.max(0, lineAt(lines, from)) : 0
  if (!(await tell(lines.slice(first), langOf(now.n), my))) return
  light(null, 'done')
  if (!(await look(now.s, my)) || !(await rest(900, my))) { if (my === mine) stopReading(); return }
  /* the last card that is there may not be the last one of all */
  for (let end = stop(); end && end.i + 1 >= end.many && making.has(end.n.id); end = stop()) if (!(await rest(250, my))) return
  onwards()
}
export function toggleReading(): void {
  if (reading.get()) { stopReading(); return }
  const p = here(), n = nodeNow()
  if (!p || !n?.world || isEach(n)) return
  reading.set(true)
  /* at the end it begins anew */
  if (p.i > 0 && p.i + 1 >= stopsOf(n).length) goTo(0)
  else void read()
}
/** Whether these words stand in something that can be read aloud. */
export function canRead(words: Range): boolean {
  const n = nodeNow()
  return !!here() && !!n?.world && !isEach(n) && !!sheet()?.contains(words.startContainer)
}
/** Somebody has marked words, and it is read from their sentence on. In code and in a picture it is the sentence before them. */
export function readFrom(words: Range): void {
  const n = nodeNow(), root = sheet()
  if (!n || !root || !canRead(words)) return
  /* on the one page they may stand in another part than the one somebody is at */
  const part = root.classList.contains('pg') ? words.startContainer.parentElement?.closest('.dk-sec') : null
  const stops = [...new Set([...part?.querySelectorAll<HTMLElement>('[data-aloud]') ?? []].map((e) => e.dataset.aloud!))], lines = stops.flatMap((stop) => linesOf(root, stop).map((l) => ({ ...l, stop })))
  const stop = (lines.at(Math.max(0, lineAt(lines, words))) as { stop: string } | undefined)?.stop
  stopReading()
  if (stop) goTo(stopsOf(n).findIndex((s) => `${s.id}|${s.j}` === stop))
  reading.set(true)
  void read(words)
}
/** A story begins to tell itself when it is opened. */
export function tellStory(): void { if (!reading.get()) { reading.set(true); void read() } }
/** Who goes on while the riddle still covers its answer gets the answer first: it is what the story was told for. */
export function answerFirst(): boolean {
  if (!uncover()) return false
  const my = ++mine
  hush()
  void (async () => {
    const n = nodeNow(), root = sheet()
    if (!n || !root || !(await rest(500, my)) || !(await say(linesOf(root).slice(-1), langOf(n), my)) || !(await rest(900, my))) return
    onwards()
  })()
  return true
}
/** Listens as long as the page is open: who goes to another card is read that one, who leaves is read nothing. */
export function followReading(): () => void {
  let open = ''
  const heard = () => {
    const p = here(), n = nodeNow(), was = open
    open = p && n ? `${homeOf(p.id)}|${tellOf(n)}` : ''
    if (open !== was) {
      if (reading.get()) stopReading()
      if (n && (isPlace(n) || (isMap(n) && n.world && !n.id.includes('*')))) tellStory()
    } else if (reading.get() && placeNow() !== at) void read()
  }
  let { sound } = settings.get()
  const ends = [panel.subscribe(heard), settings.subscribe(() => {
    const was = sound
    ;({ sound } = settings.get())
    if (was !== sound && reading.get()) void read()
  })]
  return () => ends.forEach((end) => end())
}
