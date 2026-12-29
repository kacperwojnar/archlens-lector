import { basename, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { MODULES } from './live.ts'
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
  aim: { gives: 'Aim' },
  kit: { gives: 'Kit', needs: ['press', 'prints', 'aim'] },
  strip: { gives: 'Strip', needs: ['press', 'prints'] },
  plate: { gives: 'Plate', needs: ['press', 'prints', 'strip'] },
  real: { gives: 'Real', needs: ['press', 'prints', 'plate'] },
  shot: { gives: 'Shot', needs: ['aim', 'kit', 'strip', 'plate', 'real'] },
}

export function asModule(name: string, code: string): string {
  const { gives, needs = [] } = SHARED[name]
  const from = needs.map((n) => (SHARED[n].gives ? `import { ${SHARED[n].gives} } from 'archlens:${n}';` : `import 'archlens:${n}';`))
  return `${from.join('')}${code}\n${gives ? `export { ${gives} };` : ''}`
}

/* ---- the cards of the old page ----
   Their rules, their forms and the words that the model is asked with are in lector/deck, and both pages have to use the very same ones
   until the old page is gone. Those files take what they need of the page by name; here src/features/explain/cards/bridge.ts gives it. */
const DECK = resolve(dirname(fileURLToPath(import.meta.url)), '../../deck'), BRIDGE = resolve(dirname(fileURLToPath(import.meta.url)), '../src/features/explain/cards/bridge.ts')
interface Part { files: string[]; gives: string[]; shared: string[]; bridge?: string[]; parts?: Record<string, string[]> }
export const PARTS: Record<string, Part> = {
  walk: { files: ['walk'], gives: ['Walk'], shared: [] },
  engine: { files: ['engine'], gives: ['Deck'], shared: ['Plate'], parts: { walk: ['Walk'] } },
  forms: {
    files: ['forms'], gives: ['DeckForms', 'dw'], shared: ['Plate', 'Press', 'Stage'], parts: { engine: ['Deck'], walk: ['Walk'], live: ['plate', 'plateRes', 'flatLive', 'skinRoot', 'countUp'] },
    bridge: ['cfg', 'el', 'tt', 'codeIn', 'btn', 'reduceMo', 'figEl', 'quiet', 'kolaz', 'tkInks', 'wo', 'shTip'],
  },
  texts: {
    files: ['prompt', 'brief', 'dig', 'mend'], shared: ['Plate', 'Shot', 'Aim'], parts: { engine: ['Deck'], forms: ['dw'] },
    gives: ['dkPrompt', 'dkLessonPrompt', 'dkLessonMore', 'dkMorePrompt', 'brTake', 'brAsk', 'brRoad', 'brWhom', 'brWay', 'brKnow', 'mdSaid', 'mdEnd', 'mdPart', 'mdCount', 'mdCard', 'mdNotes', 'mdCome', 'dgMark',
      'md', 'mdGuess', 'mdTold', 'BR', 'BRKEYS', 'br', 'brLen', 'brClean', 'brPlan', 'brPlanAsk', 'brRestAsk', 'brStepOf', 'brAgain', 'brOf', 'brNext', 'brFields',
      'dg', 'dgWide', 'dgOn', 'dgIs', 'dgKept', 'dgTail', 'dgSure', 'dgDate', 'dgSame', 'BRWAYS', 'BRTURN', 'dkForms', 'mdRule', 'MDHOW', 'mdDealAsk', 'mdDealSlidesAsk', 'mdDeal', 'mdSettle', 'mdDealt', 'mdCheckAsk', 'mdLacks', 'mdEach'],
    bridge: ['cfg', 'el', 'woAsk', 'tkTopic', 'dkPlan', 'tkSafe', 'dkOf', 'dkAt', 'dkLearns', 'WOFIG', 'short', 'tkClip', 'woSaid', 'woDeck', 'langName', 'setCfg', 'tk', 'asksAll', 'evWords', 'EVCODE', 'slTold', 'canLook', 'jsonRun'],
  },
}
const take = (names: string[], from: string) => (names.length ? `import { ${names.join(', ')} } from '${from}';` : '')
export function deckModule(name: string, read: (file: string) => string): string {
  const { files, gives, shared, bridge = [], parts = {} } = PARTS[name]
  const from = [...shared.map((x) => take([x], `archlens:${x.toLowerCase()}`)), ...Object.entries(parts).map(([p, names]) => take(names, `lector:${p}`)), take(bridge, BRIDGE)]
  return `${from.join('')}${files.map(read).join('\n')}\nexport { ${gives.join(', ')} };`
}
export function deckFiles(): Plugin {
  const id = (name: string) => resolve(DECK, `${PARTS[name].files[0]}.js`), names = new Map(Object.keys(PARTS).map((name) => [id(name), name]))
  return {
    name: 'lector-deck-files',
    enforce: 'pre',
    resolveId(want) {
      if (!want.startsWith('lector:') || Object.hasOwn(MODULES, want.slice(7))) return null // those are in build/live.ts
      const name = want.slice('lector:'.length)
      if (name === 'deck.css') return resolve(DECK, name)
      if (name === 'purify') return resolve(DECK, '../vendor/dompurify/purify.min.js')
      if (!PARTS[name]) throw new Error(`${want}: not one of the files of the cards, see build/shared-files.ts`)
      return id(name)
    },
    load(file) {
      const name = names.get(file.split('?')[0])
      return name ? { code: deckModule(name, (x) => textOf(resolve(DECK, `${x}.js`))), moduleSideEffects: true, map: null } : null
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
      if (name === 'shot.css') return resolve(WEB, name)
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
