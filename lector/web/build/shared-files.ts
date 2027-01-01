import { existsSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { resolve, textOf } from './paths.ts'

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
  guide: { gives: 'Guide' },
  aim: { gives: 'Aim' },
  kit: { gives: 'Kit', needs: ['press', 'prints', 'aim'] },
  strip: { gives: 'Strip', needs: ['press', 'prints'] },
  plate: { gives: 'Plate', needs: ['press', 'prints', 'strip'] },
  real: { gives: 'Real', needs: ['press', 'prints', 'plate'] },
  free: { gives: 'Free', needs: ['press', 'prints'] },
  shot: { gives: 'Shot', needs: ['aim', 'kit', 'strip', 'plate', 'real', 'free'] },
}

export function asModule(name: string, code: string): string {
  const { gives, needs = [] } = SHARED[name]
  const from = needs.map((n) => (SHARED[n].gives ? `import { ${SHARED[n].gives} } from 'archlens:${n}';` : `import 'archlens:${n}';`))
  return `${from.join('')}${code}\n${gives ? `export { ${gives} };` : ''}`
}

/* ---- the files of deck/ ----
   What a model is asked, how its answers are read, and the drawings that are made of them: plain modules, which need no page. They name each other as lector:<name>. What they
   take of the page comes from two places, and they say so at their top: `lector:bridge` (settings, words, the open conversation) and `lector:lesson` (the open lesson). */
const HERE = dirname(fileURLToPath(import.meta.url)), DECK = resolve(HERE, '../deck')
const ELSEWHERE: Record<string, string> = {
  bridge: resolve(HERE, '../src/features/explain/cards/bridge.ts'), lesson: resolve(HERE, '../src/shared/lesson/open.ts'), purify: resolve(HERE, '../../vendor/dompurify/purify.min.js'),
  'deck.css': resolve(DECK, 'deck.css'),
}
export function deckFiles(): Plugin {
  return {
    name: 'lector-deck-files',
    enforce: 'pre',
    resolveId(want) {
      if (!want.startsWith('lector:')) return null
      const name = want.slice('lector:'.length), file = ELSEWHERE[name] ?? resolve(DECK, `${name}.js`)
      if (!existsSync(file)) throw new Error(`${want}: there is no lector/web/deck/${name}.js`)
      return file
    },
  }
}

export function sharedFiles(): Plugin {
  const files = new Map(Object.keys(SHARED).map((name) => [resolve(WEB, `${name}.js`), name]))
  return {
    name: 'archlens-shared-files',
    enforce: 'pre',
    resolveId(id) {
      if (!id.startsWith('archlens:')) return null
      const name = id.slice('archlens:'.length)
      if (name === 'shot.css' || name === 'program.css') return resolve(WEB, name)
      if (!SHARED[name]) throw new Error(`${id}: not one of the shared files, see build/shared-files.ts`)
      return resolve(WEB, `${name}.js`)
    },
    load(id) {
      const file = files.get(id.split('?')[0])
      return file ? { code: asModule(file, textOf(id.split('?')[0])), moduleSideEffects: true, map: null } : null
    },
    /* a change of a shared file reloads the page: these scripts keep state of their own */
    handleHotUpdate({ file, server }) {
      if (dirname(file) === WEB && SHARED[basename(file, '.js')]) server.ws.send({ type: 'full-reload' })
    },
  }
}
