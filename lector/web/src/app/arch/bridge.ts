import { Press } from '../../shared/engines'
import { connected } from '../../shared/api'
import type { Desktop } from '../../shared/api/types'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { note } from '../../shared/ui/toast'
import { start } from '../new/inbox'
import { ARCH } from './texts'

/* What archlens sends from its map reaches the page through the server of this computer. On claude.ai there is none; when Lector is installed there as an app, it reads
   the same folder by itself, once somebody has allowed it. */
const FOLDER = '~/.archlens/outbox', EVERY = 2000, MOST = 60_000
/** browser: it could be installed as an app. */
export const bridge = createStore<'server' | 'off' | 'browser' | 'granted' | 'prompt' | 'denied'>('off')
let app: Desktop | null = null, reads = false

function icon(): string {
  const canvas = () => Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), sheet = canvas(), spot = canvas(), g = sheet.getContext('2d')!,
    q = spot.getContext('2d')!
  q.beginPath()
  q.arc(112, 112, 86, 0, Math.PI * 2)
  q.fill()
  g.fillStyle = Press.C.paper
  g.beginPath()
  g.roundRect(0, 0, 256, 256, 56)
  g.fill()
  g.drawImage(Press.ink(spot, Press.INK.orange, { scale: 1.5, holes: 0.03 }), 0, 0)
  g.fillStyle = Press.C.ink
  Press.star(g, 136, 136, 98)
  return sheet.toDataURL('image/png')
}
export async function followBridge(): Promise<void> {
  const it = await connected()
  if (it.local) { bridge.set('server'); return }
  app = it.desktop
  if (!app?.fs) { bridge.set(app?.install ? 'browser' : 'off'); return }
  try { app.app?.dock.setIcon(icon()) } catch { /* it keeps the usual one */ }
  const state = await app.permissions.state('full-access').catch(() => '')
  bridge.set(state === 'granted' || state === 'prompt' || state === 'denied' ? state : 'off')
  if (state === 'granted') void read()
}
export async function allow(): Promise<void> {
  const t = textsNow(ARCH)
  if (!app) return
  if (bridge.get() === 'denied') { await app.permissions.manage().catch(() => {}); void followBridge(); return }
  try {
    const state = (await app.permissions.request(['full-access']))['full-access']
    bridge.set(state === 'granted' ? 'granted' : 'denied')
    note(state === 'granted' ? t.joined : t.needs)
    if (state === 'granted') void read()
  } catch (e) { note(t.failed(e instanceof Error ? e.message : String(e))) }
}
export async function install(): Promise<void> {
  const t = textsNow(ARCH), it = app?.install
  if (!it) return
  try {
    if ((await it.state()) === 'installed' && it.open) await it.open()
    else if ((await it.request()) === 'installed') note(t.installed)
  } catch { note(t.fromApp) }
}

const S = (x: unknown, n: number) => (typeof x === 'string' ? x : '').slice(0, n)
/** Each pack is taken once: it goes into the folder "sent" before anything is made of it. */
async function read(): Promise<void> {
  if (reads || !app?.fs) return
  reads = true
  const { fs } = app
  try {
    const names = (await fs.exists(FOLDER)) ? (await fs.readdir(FOLDER)).filter((e) => e.isFile && e.name.endsWith('.json')).map((e) => e.name).sort() : []
    for (const name of names) {
      let raw: Record<string, unknown> | null = null
      try { raw = JSON.parse(await fs.readFile(`${FOLDER}/${name}`, 'utf8')) as Record<string, unknown> } catch { /* half written, or none of ours */ }
      try {
        await fs.mkdir(`${FOLDER}/sent`, { recursive: true })
        await fs.rename(`${FOLDER}/${name}`, `${FOLDER}/sent/${name}`)
      } catch { continue }
      if (raw && S(raw.material, 1).trim()) await take(raw, name)
    }
  } catch { /* the next time */ }
  reads = false
  setTimeout(() => void read(), EVERY)
}
async function take(raw: Record<string, unknown>, name: string): Promise<void> {
  const id = `archlens-${String(raw.id || name.replace(/\.json$/, '')).replace(/[^A-Za-z0-9_-]/g, '')}`
  const x = { title: S(raw.title, 120) || 'Ask from archlens', material: S(raw.material, MOST), focus: S(raw.focus, 300), lang: raw.lang === 'pl' ? 'pl' as const : 'en' as const,
    status: 'new' }
  const createdAt = new Date().toISOString(), { inbox } = await connected()
  try { app?.window?.show() } catch { /* it stays where it is */ }
  /* what lies in the inbox begins by itself, like everything that was sent here */
  if (inbox && await inbox.put(id, { ...x, createdAt, source: 'archlens' }).then(() => true, () => false)) return
  await start({ ...x, id, at: createdAt })
}
