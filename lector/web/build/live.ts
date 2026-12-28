import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

/* The small moving pictures (a queue, a gate, a scene with steps) are drawn by code that stands inside the old page and in no file of its
   own. The old page does not change until the switch, so here that code is read out of it, part by part, and becomes the module
   `lector:live`. When the old page goes, these parts move into a file and this one goes too. */
const PAGE = resolve(dirname(fileURLToPath(import.meta.url)), '../../index.html'), ID = '\0lector:live'
/* where each part begins, and what comes right after it */
const PARTS: [string, string][] = [
  ['/* PLATES */', '/* END PLATES */'], // for the look Collage
  ['const ICON_NAMES=', 'if(window.DOMPurify&&DOMPurify.addHook)'],
  ['const liveOf=v=>{', '\nconst BY=['], // makes what a model wrote safe to draw
  ['const LCSS=`', 'let liveCur=null,cntA=0;'], // for the other looks
  ['const plateOf=new WeakMap(),PLATECSS=', 'const plateInks='],
  ['function flatLive(v){', 'function metro(){'],
  ['const LOOKS={', 'function applyLook('],
]
export const LIVE = ['liveOf', 'plate', 'plateRes', 'flatLive', 'skinRoot', 'countUp']

export function liveModule(page: string): string {
  const parts = PARTS.map(([from, to]) => {
    const i = page.indexOf(from), end = page.indexOf(to, i + 1)
    if (i < 0 || end < 0 || page.indexOf(from, i + 1) >= 0) throw new Error(`lector/index.html: "${from}" is not where build/live.ts looks for it`)
    return page.slice(i, end)
  })
  /* the few things of the old page that they take */
  const before = "import { Press } from 'archlens:press'; import 'archlens:prints'; const $ = () => null, L = null; let cntA = 0;\n"
    + "const reduceMo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;\n"
  return `${before}${parts.join('\n')}\nexport { ${LIVE.join(', ')} };`
}
export function livePictures(): Plugin {
  return {
    name: 'lector-live-pictures',
    enforce: 'pre',
    resolveId: (want) => (want === 'lector:live' ? ID : null),
    load(id) {
      if (id !== ID) return null
      this.addWatchFile(PAGE)
      return { code: liveModule(readFileSync(PAGE, 'utf8')), moduleSideEffects: false, map: null }
    },
  }
}
