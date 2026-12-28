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

function byBrowser(text: string, lang: Lang, rate: number, chosen: string): Promise<boolean> {
  const it = synth(), all = voicesFor(lang)
  if (!it || !all.length) return Promise.resolve(false)
  return new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang === 'en' ? 'en-US' : 'pl-PL'
    u.rate = rate
    u.voice = all.find((v) => v.voiceURI === chosen) ?? all[0]
    u.onend = () => done(true)
    u.onerror = () => done(false)
    it.cancel()
    it.speak(u)
  })
}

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

export function hush(): void {
  turn++
  try { host.get()?.tts?.stop() } catch { /* nothing was being read */ }
  synth()?.cancel()
}
