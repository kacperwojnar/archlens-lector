import { look, chooseLook } from '../settings/look'
import { DEFAULTS, choose, onChosen, settings } from '../settings/settings'
import { connected } from './index'
import type { Local } from './types'

/* Some settings hold in archlens too. They lie in one file on this computer (~/.archlens/settings.json), because the two pages
   cannot see each other. */
const COMMON = ['lang', 'theme', 'plan', 'quality', 'memo', 'wish', 'toolsOff', 'answer', 'draw', 'freehand', 'web', 'guides', 'saved']
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const send = (local: Local, name: string, value: unknown) => { local.post('api/settings', { [name]: value }).catch(() => {}) }

async function read(local: Local, first: boolean): Promise<void> {
  const got = await local.get<{ settings?: Record<string, unknown> }>('api/settings').then((r) => r.settings ?? {}).catch(() => null)
  if (!got) return
  const mine = settings.get()
  for (const name of COMMON) {
    if (name in got) { if (!same(got[name], mine[name])) choose(name, got[name], true) }
    else if (first && !same(mine[name], DEFAULTS[name])) send(local, name, mine[name]) // chosen here before there was a common file
  }
  if (got.look) { if (got.look !== look.get()) chooseLook(got.look) }
  else if (first && look.get() !== 'kolaz') send(local, 'look', look.get())
}

export async function followCommonSettings(): Promise<void> {
  const { local } = await connected()
  if (!local) return
  onChosen((name, value) => { if (COMMON.includes(name)) send(local, name, value) })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void read(local, false) })
  await read(local, true)
}

export async function shareLook(name: string): Promise<void> {
  const { local } = await connected()
  if (local) send(local, 'look', name)
}
