import { connected, host, NAMES } from '../../shared/api'
import type { Config } from '../../shared/api/types'
import { go } from '../../shared/navigation'
import type { Provider } from '../../shared/settings/settings'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { note } from '../../shared/ui/toast'
import { SETS } from './texts'

/* Connecting an account. The program of Claude or Cursor does it in the browser; the server asks it whether it is done, and this page asks the server, one question after another.
   */
interface Step { state?: string; detail?: string; url?: string; needsCode?: boolean }
interface Login { login?: Partial<Record<Provider, Step>>; providers?: Config['providers']; error?: string }
export const signing = createStore<{ who: Provider; step: Step } | null>(null)
const EVERY = 1200, LOST = 5, AGAIN = 5000
const goesOn = (s?: Step) => s?.state === 'installing' || s?.state === 'waiting'
/* the server says it in English sentences; the ones that it is known to say have words here */
export function saysOf(step: Step): string {
  const t = textsNow(SETS), known: Record<string, string> = { 'Finish signing in in the browser.': t.signNow, 'Starting the sign-in.': t.signStarts,
    'Sign-in failed.': t.signFailed }
  return known[step.detail ?? ''] ?? (step.detail || t.signNow)
}
/** What the server knows of the accounts now goes to the whole page. */
function heard({ providers, login }: Login): void {
  const it = host.get()
  if (it?.config && providers) host.set({ ...it, config: { ...it.config, providers, login } })
}
let turn = 0
async function follow(who: Provider): Promise<void> {
  const mine = ++turn, { local } = await connected(), t = textsNow(SETS)
  for (let lost = 0; mine === turn && local;) {
    await new Promise((done) => setTimeout(done, EVERY))
    if (mine !== turn) return
    const got = await local.get<Login>('api/login').catch(() => null)
    if (!got) { if (++lost > LOST) return; continue }
    lost = 0
    const step = got.login?.[who], it = got.providers?.[who]
    if (it?.available && (who === 'cursor' || it.signedIn || it.via === 'api')) { heard(got); signing.set(null); note(t.signedIn(NAMES[who])); return }
    if (step) signing.set({ who, step })
    if (step?.state === 'failed') { note(saysOf({ detail: step.detail ?? 'Sign-in failed.' })); return }
    if (!goesOn(step)) return
  }
}
export async function signIn(who: Provider): Promise<void> {
  const { local } = await connected(), t = textsNow(SETS)
  if (!local) return
  go({ v: 'sets', d: 'model' })
  signing.set({ who, step: { detail: 'Starting the sign-in.' } })
  try {
    const got = await local.post<Login & { login?: Step }>('api/login', { provider: who })
    signing.set({ who, step: got.login ?? {} })
  } catch (e) { signing.set(null); note(why(e) || t.noSign); return }
  void follow(who)
}
export async function sendCode(code: string): Promise<boolean> {
  const now = signing.get(), { local } = await connected()
  if (!now || !local) return false
  try {
    const got = await local.post<{ login?: Step }>('api/login', { provider: now.who, code })
    signing.set({ ...now, step: got.login ?? {} })
    return true
  } catch { note(textsNow(SETS).noCode); return false }
}
/** Signed in somewhere else, in a terminal or in archlens: noticed when the person comes back to this page. One that goes on when the page is opened is gone on with. */
export async function followSignIn(): Promise<void> {
  const it = await connected(), { local } = it
  if (!local) return
  const login = it.config?.login as Login['login'], who = (['claude', 'cursor'] as const).find((p) => goesOn(login?.[p]))
  if (who) { signing.set({ who, step: login![who]! }); void follow(who) }
  let at = 0
  document.addEventListener('visibilitychange', () => {
    const p = host.get()?.config?.providers
    if (document.hidden || !p || (p.cursor?.available && p.claude?.available) || Date.now() - at < AGAIN) return
    at = Date.now()
    void local.get<Login>('api/login').then(heard, () => {})
  })
}
