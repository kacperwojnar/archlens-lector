import { settings, type Provider } from '../settings/settings'
import { textsNow } from '../texts'
import { AskError, ERRORS } from '../texts/errors'
import { providerFor, tierFor } from './choice'
import { AnswerStream } from './stream'
import type { Answer, AskOptions, Config, Host, Local } from './types'

/* The server of this computer, lector/serve.py. The addresses are relative, so the page works under any port or tunnel. */
export const NAMES: Record<Provider, string> = { claude: 'Claude', cursor: 'Cursor' }

async function told(res: Response): Promise<AskError> {
  const text = ((await res.text().catch(() => '')) || `HTTP ${res.status}`).slice(0, 300)
  try { return new AskError(String((JSON.parse(text) as { error?: string }).error || text), 'http') } catch { return new AskError(text, 'http') }
}

export const local: Local = {
  async get<T>(path: string) {
    const res = await fetch(path, { cache: 'no-store' })
    if (!res.ok) throw await told(res)
    return (await res.json()) as T
  },
  async post<T>(path: string, body: unknown) {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) throw await told(res)
    return (await res.json()) as T
  },
  async lines<T>(path: string, body: unknown, heard: (line: T) => void, signal: AbortSignal) {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })
    if (!res.ok || !res.body) throw await told(res)
    const reader = res.body.getReader(), decoder = new TextDecoder()
    for (let rest = ''; ;) {
      const { done, value } = await reader.read(), all = (rest + (done ? decoder.decode() : decoder.decode(value, { stream: true }))).split('\n')
      rest = done ? '' : all.pop() ?? ''
      for (const line of all) if (line.trim()) heard(JSON.parse(line) as T)
      if (done) return
    }
  },
  events: (path) => new EventSource(path),
  /* fetch does not say how far it is */
  upload: (path, file, tell) => new Promise((done, failed) => {
    const r = new XMLHttpRequest()
    r.open('POST', path)
    r.upload.onprogress = (e) => { if (e.lengthComputable) tell(Math.round((e.loaded / e.total) * 100)) }
    r.onload = () => { if (r.status === 200) done(); else void told(new Response(r.responseText, { status: r.status || 500 })).then(failed) }
    r.onerror = () => failed(new AskError('Failed to fetch'))
    r.send(file)
  }),
}

export function serverHost(config: Config): Host {
  let now = config
  const ready = (p: Provider) => !!now.providers?.[p]?.available

  async function ask(prompt: string, o: AskOptions): Promise<Answer> {
    const { plan, quality } = settings.get(), by = providerFor(o.src, plan, ready), t = textsNow(ERRORS)
    if (!ready(by)) {
      /* perhaps signed in elsewhere since, in a terminal or in archlens */
      const state = await local.get<Pick<Config, 'providers'>>('api/login').catch(() => null)
      if (state?.providers) now = { ...now, providers: state.providers }
      if (!ready(by)) throw new AskError(t.notSignedIn(NAMES[by]), 'signed_out')
    }
    const body = { prompt, provider: by, tier: tierFor(o.kind, quality), ...(o.web ? { web: true } : {}), ...(o.look ? { look: o.look } : {}), ...(o.kind === 'free' ? { free: true } : {}), ...(o.pictures ? { pictures: o.pictures } : {}) }
    const res = await fetch('api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: o.signal })
    if (!res.ok || !res.body) throw await told(res)
    const stream = new AnswerStream(o.onWait), reader = res.body.getReader(), decoder = new TextDecoder()
    for (;;) {
      const { done, value } = await reader.read()
      const text = stream.add(done ? decoder.decode() : decoder.decode(value, { stream: true }))
      if (done) break
      if (text !== null) o.onText?.(text)
    }
    const { text, usage, error } = stream.end()
    if (error === null) return { text, usage, by }
    if (!text.trim()) throw new AskError(error || t.cutOff, 'http')
    return { text, usage: { inputTokens: 0, outputTokens: 0, error: error || t.cutOff }, by }
  }

  return {
    mode: 'server', local, tts: null, trees: null, projects: null, inbox: null, dictation: null, desktop: null, ready, ask,
    get config() { return now },
    async saveFile(name, text) {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' })), a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    },
  }
}
