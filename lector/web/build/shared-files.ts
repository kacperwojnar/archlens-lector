import { readFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

/* What archlens and Lector share is written once, in archlens/archlens/web, as plain scripts that speak to each other through
   global names. Here such a script is read from that very place and gets the imports and exports of a module, so nothing is
   copied and nothing is rewritten:  import { Mind } from 'archlens:mind'  */
const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '../../../archlens/archlens/web')

/* the name a script gives (none: it only adds to another one), and the scripts whose names it uses */
export const SHARED: Record<string, { gives?: string; needs?: string[] }> = {
  press: { gives: 'Press' },
  prints: { needs: ['press'] },
  mind: { gives: 'Mind', needs: ['press', 'prints'] },
  stage: { gives: 'Stage' },
  fresh: { gives: 'Fresh' },
  aim: { gives: 'Aim' },
  kit: { gives: 'Kit', needs: ['press', 'prints', 'aim'] },
  plate: { gives: 'Plate', needs: ['press', 'prints'] },
  real: { gives: 'Real', needs: ['press', 'prints', 'plate'] },
  shot: { gives: 'Shot', needs: ['aim', 'kit', 'plate', 'real'] },
}

export function asModule(name: string, code: string): string {
  const { gives, needs = [] } = SHARED[name]
  const from = needs.map((n) => (SHARED[n].gives ? `import { ${SHARED[n].gives} } from 'archlens:${n}';` : `import 'archlens:${n}';`))
  return `${from.join('')}${code}\n${gives ? `export { ${gives} };` : ''}`
}

export function sharedFiles(): Plugin {
  const files = new Map(Object.keys(SHARED).map((name) => [resolve(WEB, `${name}.js`), name]))
  return {
    name: 'archlens-shared-files',
    enforce: 'pre',
    resolveId(id) {
      if (!id.startsWith('archlens:')) return null
      const name = id.slice('archlens:'.length)
      if (name === 'shot.css') return resolve(WEB, name)
      if (!SHARED[name]) throw new Error(`${id}: not one of the shared files, see build/shared-files.ts`)
      return resolve(WEB, `${name}.js`)
    },
    load(id) {
      const file = files.get(id.split('?')[0])
      return file ? { code: asModule(file, readFileSync(id.split('?')[0], 'utf8')), moduleSideEffects: true, map: null } : null
    },
    /* a change of a shared file reloads the page: these scripts keep state of their own */
    handleHotUpdate({ file, server }) {
      if (dirname(file) === WEB && SHARED[basename(file, '.js')]) server.ws.send({ type: 'full-reload' })
    },
  }
}
