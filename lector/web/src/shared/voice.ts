import { host } from './api'
import { settings, type Lang } from './settings/settings'

/* One text read aloud: by Claude's voice on claude.ai, else by a voice of the browser. */
const COOL = 180_000 // after its limit Claude's voice rests this long and the browser reads

let coolUntil = 0
let turn = 0

const synth = () => window.speechSynthesis as SpeechSynthesis | undefined
const score = (v: SpeechSynthesisVoice) => (/natural|online|neural/i.test(v.name) ? 4 : 0) + (/google|microsoft/i.test(v.name) ? 1 : 0)
export const voicesFor = (lang: Lang): SpeechSynthesisVoice[] =>
  (synth()?.getVoices() ?? []).filter((v) => v.lang.toLowerCase().startsWith(lang)).sort((a, b) => score(b) - score(a))

/** '' when it was read to the end, else why not. */
function speak(text: string, lang: Lang, rate: number, chosen: string): Promise<string> {
  const it = synth(), all = voicesFor(lang)
  if (!it || !all.length) return Promise.resolve('none')
  return new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang === 'en' ? 'en-US' : 'pl-PL'
    u.rate = rate
    u.voice = all.find((v) => v.voiceURI === chosen) ?? all[0]
    u.onend = () => done('')
    u.onerror = (e) => done(e.error || 'error')
    it.cancel()
    it.speak(u)
  })
}
const byBrowser = async (text: string, lang: Lang, rate: number, chosen: string): Promise<boolean> => !(await speak(text, lang, rate, chosen))

/** true when all of it was read; false when there is no voice, it is switched off, or it was stopped. */
export async function say(text: string): Promise<boolean> {
  const { sound, lang, rate, voice } = settings.get(), tts = host.get()?.tts, mine = ++turn
  if (!sound) return false
  if (tts && Date.now() >= coolUntil) {
    try {
      await tts.speak([{ text, id: 'm0', language: lang, rate, ...(voice[lang] ? { voice: voice[lang] } : {}) }])
      return mine === turn
    } catch (e) {
      if ((e as { code?: string } | null)?.code !== 'rate_limited' || mine !== turn) return false
      coolUntil = Date.now() + COOL
    }
  }
  return (await byBrowser(text, lang, rate, voice[lang])) && mine === turn
}

/** How the narrator sounds, also when the voice is switched off. */
export async function sample(text: string): Promise<void> {
  const was = settings.get()
  settings.set({ ...was, sound: true })
  const said = say(text)
  settings.set({ ...settings.get(), sound: was.sound })
  await said
}

/* which line Claude's voice has come to; it takes one listener for good */
let heardBy: (id: string) => void = () => {}
let listens: unknown = null

/** Whether there is a voice for this language at all. */
export const hasVoice = (lang: Lang): boolean => !!host.get()?.tts || voicesFor(lang).length > 0

/** Several lines, one after another; heard says which of them is being read. true when all of it was read. */
export async function readLines(lines: string[], lang: Lang, heard: (i: number) => void): Promise<boolean> {
  const { sound, rate, voice } = settings.get(), tts = host.get()?.tts, mine = ++turn, now = (i: number) => { if (mine === turn) heard(i) }
  if (!sound || !hasVoice(lang)) return false
  if (tts && Date.now() >= coolUntil) {
    if (listens !== tts) { listens = tts; tts.onLine?.(({ id }) => heardBy(id)) }
    heardBy = (id) => { if (/^w\d+$/.test(id)) now(Number(id.slice(1))) }
    try {
      await tts.speak(lines.map((text, i) => ({ text, id: `w${i}`, language: lang, rate, ...(voice[lang] ? { voice: voice[lang] } : {}) })))
      return mine === turn
    } catch (e) {
      if ((e as { code?: string } | null)?.code !== 'rate_limited' || mine !== turn) return false
      coolUntil = Date.now() + COOL
    }
  }
  for (const [i, text] of lines.entries()) {
    now(i)
    if (!(await byBrowser(text, lang, rate, voice[lang])) || mine !== turn) return false
  }
  return true
}

/* a narrator can be held in the middle of a sentence */
let held = false, browserReads = false
export function holdVoice(on: boolean): void {
  held = on
  const tts = browserReads ? null : host.get()?.tts
  if (tts) { if (on) tts.pause?.(); else tts.resume?.() } else if (on) synth()?.pause()
  else synth()?.resume()
}
const PER_LETTER = 46, STEP = 90
async function atThePaceOfReading(text: string, rate: number, mine: number): Promise<void> {
  for (let left = Math.max(1300, (text.length * PER_LETTER) / rate); left > 0 && mine === turn;) {
    await new Promise((done) => setTimeout(done, STEP))
    if (!held) left -= STEP
  }
}
/** The narrator of a lesson. Without a voice the lines go by at the pace of reading. When Claude's voice comes to its limit, the browser goes on from the same line.
 *  true when all of it was read, false when it was stopped; what else went wrong is thrown. limit: called when the voices change. */
export async function narrate(lines: string[], from: number, lang: Lang, heard: (i: number) => void, limit: () => void): Promise<boolean> {
  const { sound, rate, voice } = settings.get(), tts = host.get()?.tts, mine = ++turn, browser = voicesFor(lang).length > 0
  let at = from
  const now = (i: number) => { if (mine === turn) { at = i; heard(i) } }
  held = false
  browserReads = false
  if (!sound || !hasVoice(lang)) {
    for (; at < lines.length && mine === turn; at++) { now(at); await atThePaceOfReading(lines[at], rate, mine) }
    return mine === turn
  }
  if (tts && (Date.now() >= coolUntil || !browser)) {
    if (listens !== tts) { listens = tts; tts.onLine?.(({ id }) => heardBy(id)) }
    heardBy = (id) => { if (/^s\d+$/.test(id)) now(Number(id.slice(1))) }
    try {
      await tts.speak(lines.slice(from).map((text, i) => ({ text, id: `s${from + i}`, language: lang, rate, ...(voice[lang] ? { voice: voice[lang] } : {}) })))
      return mine === turn
    } catch (e) {
      if (mine !== turn) return false
      if ((e as { code?: string } | null)?.code !== 'rate_limited' || !browser) throw e
      coolUntil = Date.now() + COOL
      if (held) throw e
      limit()
    }
  }
  browserReads = true
  for (let i = at; i < lines.length; i++) {
    now(i)
    const failed = await speak(lines[i], lang, rate, voice[lang])
    if (mine !== turn) return false
    if (failed) throw Object.assign(new Error(failed), { code: failed })
  }
  return true
}

export function hush(): void {
  turn++
  held = false
  try { host.get()?.tts?.stop() } catch { /* nothing was being read */ }
  synth()?.cancel()
}
