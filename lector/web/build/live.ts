import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { resolve, textOf } from './paths.ts'

/* Some of what both pages need stands inside the old page and in no file of its own. The old page does not change until the switch, so
   here that code is read out of it, part by part, and becomes a module. When the old page goes, these parts move into files and this
   one goes too.
   `lector:live`: the small moving pictures (a queue, a gate, a scene with steps).
   `lector:ways`: what a model is asked for a list of all of them and for an imagined place, and how a list is read.
   `lector:codemap`: what a model is asked for a drawing on the map of the code.
   `lector:new`: what a pasted text is.
   `lector:slides`: what a model is asked for slides, how a slide is read, and when a question comes back. */
const HERE = dirname(fileURLToPath(import.meta.url)), PAGE = resolve(HERE, '../../index.html'), BRIDGE = resolve(HERE, '../src/features/explain/cards/bridge.ts'), OPEN = resolve(HERE, '../src/shared/lesson/open.ts')
/* where a part begins, and what comes right after it; or a line that goes between, when the page keeps a question for the model inside a function */
type Part = [string, string] | string
interface FromPage { before: string; parts: Part[]; gives: string[] }
const LIVE: [string, string][] = [
  ['/* PLATES */', '/* END PLATES */'], // for the look Collage
  ['const ICON_NAMES=', 'if(window.DOMPurify&&DOMPurify.addHook)'],
  ['const liveOf=v=>{', '\nconst BY=['], // makes what a model wrote safe to draw
  ['const LCSS=`', 'let liveCur=null,cntA=0;'], // for the other looks
  ['const plateOf=new WeakMap(),PLATECSS=', 'const plateInks='],
  ['function flatLive(v){', 'function metro(){'],
  ['const LOOKS={', 'function applyLook('],
  ['const FORMS=[', '/* a step of a change names a ready scene'], // the gallery
  ['const PURE={', 'const liveOf='], // what of a drawing by a model is let through
  ['const VCSS=', 'function drawSvg('],
  ['const PCSS=', '/* the page borrows the inks'],
  ['function engraving(', 'function pressSvg('],
]
const WAYS: [string, string][] = [
  ['const CRAFT=`', 'const TEACH=`'],
  ['\nconst LIVE=`', 'function slideSpec(){'],
  ['const engraved=', 'function norm(o){'],
  ['function figOk(f){', '\n'],
  ['function castOf(c){', '/* one way of telling, as it was saved'],
  ['const WOPIC=', 'const WOFIG='],
  ['const woProject=', 'const woSaw='],
  ['function woPrompt(t,node,o){', '/* ---------- the other way to tell: a small working model'],
  ['const evKind=', 'async function woEvery(o){'],
  ['const evWho=', 'function woAllLine('],
  ['function woFlipV(v,cast){', 'function woFlip(){'],
  ['const WORLDS=', 'let setLast='],
]
const asked = (head: string, from: string, to: string): Part[] => [`function ${head} {`, [from, to], 'return p }']
const SLIDES: Part[] = [
  ['/* ---------- prompts ---------- */', '/* ---------- state ---------- */'],
  ['const LS={checks', 'function applyGames()'],
  ['const LEN=8,', 'function start(topic)'],
  ['const sents=', 'const short='],
  ['const betOf=', 'const ICON_NAMES='],
  ['const BY=[', 'function note(t,act)'], // norm: a slide as it was written becomes one that can be shown
  ['/* ---------- sample lesson ---------- */', '/* ---------- prompts ---------- */'],
  ['function chain(id,t=L)', 'const nodeCount='],
  ['function figOk(f){', '\n'],
  ['const isDiff=src=>', 'function fillCode('],
  ['function cleanPlan(p){', '/* the screen before the first slide'],
  ['function diffSlides(src)', 'function busy(b)'],
  ['const W=[0.4872', 'let ckRes=null'],
  ['const SLPART = 26000', '/* ---------- making them ---------- */'],
  ['function slNums(v)', 'function slStep('],
  ['function slLeft(l)', '/* ---------- from where ---------- */'],
  ['const nrSlides = q', '\n'],
  ['const slAsks = q', '/* the way "Slides": whatever is to be explained'],
  ['const brViewer = b', '/* the rest of the slides, another way'],
  ['const mdSlideText = (s, i)', 'async function mdSlide(n, q)'],
  ['const mdSlidesPrompt = (t, n, q, from = 0, deal = null)', 'async function mdSlides(n, q'],
  ['const SLMAKE=', 'function askHere(q)'],
  ...asked('gradePrompt(mode,d,ans,t,lang)', "const p=mode==='explain'&&d.junior?", '\n  const r=await callAI(p,{quick:true});\n  addUsage(t,r,p);\n  const m=/'),
  ...asked('titlesPrompt(t,ns)', 'const p=`Give each branch of a lesson tree', '\n  try{\n    const r=await callAI(p,{quick:true});addUsage(t,r,p);'),
  ...asked('shortPrompt(t,x)', 'const p=`A person pointed at code on the map', '\n  try{const r=await callAI(p,{quick:true,signal}),a=r.text'),
]
const NEW: Part[] = [
  ['const isDiff=src=>', 'function fillCode('],
  ['function tkParse(s){', '/* ---------- what the explainer has to know'],
  ['const NWCODE=', '/* the project that a question or a pasted text is about'],
  ['const NWPROJ=', 'function nwAbout(){'],
]
/* the map of the code: what is asked for a drawing on it, and what of a drawing is kept */
const CODEMAP: Part[] = [
  ['const MAPFIG=', '/* a step takes the picture'],
  ['function mapFigs(d){', 'const mapSlides='],
  ['const mapKeep=', 'function mapTake('],
  ['function mapAsk(o){', 'function mapExplain(o){'],
]
const list = (...names: string[]) => names.join(', ')
export const MODULES: Record<string, FromPage> = {
  live: {
    parts: LIVE, gives: ['liveOf', 'PRESETS', 'PRESET_NAMES', 'presetTitle', 'FORMS', 'plate', 'plateRes', 'flatLive', 'skinRoot', 'countUp', 'ICON_NAMES', 'ICONS', 'PURE', 'VCSS', 'PCSS', 'PLATECSS', 'LOADER', 'Plates', 'engraving'],
    before: "import { Press } from 'archlens:press'; import 'archlens:prints'; const $ = () => null, L = null; let cntA = 0;\n"
      + "const reduceMo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;\n",
  },
  ways: {
    parts: WAYS, gives: ['evKind', 'everyOf', 'woAllPrompt', 'woTaught', 'woPrompt', 'woKeepPlace', 'woFlipV', 'castOf', 'WOPIC'],
    before: "import { Press } from 'archlens:press'; import 'archlens:prints'; import { Plate } from 'archlens:plate'; import { mdCount, dkPrompt, dkLessonPrompt } from 'lector:texts';\n"
      + `import { ${list('cfg', 'get', 'put', 'tt', 'tk', 'tkTopic', 'tkLone', 'tkSafe', 'woAsk', 'langName', 'WOFIG')} } from '${BRIDGE}';\n`,
  },
  codemap: {
    parts: CODEMAP, gives: ['mapFigs', 'mapKeep', 'mapAsk'],
    before: `import { Press } from 'archlens:press'; import 'archlens:prints'; import { ${list('tkSafe', 'tkClip')} } from '${BRIDGE}';\n`,
  },
  near: { parts: [['const NRMORE = {', '\n']], gives: ['NRMORE'], before: '' },
  new: { parts: NEW, gives: ['nwKind', 'tkParse', 'NWEX', 'NWPROJ', 'NWNOT'], before: '' },
  slides: {
    parts: SLIDES,
    gives: ['SAMPLE_RAW', 'LV', 'gamesOn', 'MAXSRC', 'LEN', 'lenNow', 'lineSlides', 'codeLinePrompt', 'codePrompt', 'chatPrompt', 'diffPrompt', 'diffSlides', 'zoomPrompt', 'fragPrompt', 'growPrompt', 'askPrompt', 'fromRef',
      'checkChangeSlide', 'lineJ', 'norm', 'parse', 'isDiff', 'cleanPlan', 'fsrs', 'cardDue', 'SLWHOLE', 'slSays', 'slParts', 'slSize', 'slCount', 'SLREAD', 'SLCODE', 'SLPLAN', 'slWrite', 'slNums', 'slLeft', 'slAsks', 'slSubject',
      'nrSlides', 'brLesson', 'mdSlideText', 'mdSlidesPrompt', 'SLMAKE', 'gradePrompt', 'titlesPrompt', 'shortPrompt'],
    before: "import { Press } from 'archlens:press'; import 'archlens:prints'; import { Plate } from 'archlens:plate'; import { Aim } from 'archlens:aim'; import { liveOf, PRESETS, PRESET_NAMES } from 'lector:live';\n"
      + "import { brAsk, brClean, BR, BRWAYS, mdDealt, mdEach, mdEnd, mdRule, mdCard, mdNotes, MDHOW } from 'lector:texts';\n"
      + `import { ${list('cfg', 'tkSafe', 'tkTell', 'short')} } from '${BRIDGE}'; import { L, cur, slLast } from '${OPEN}';\n`,
  },
}

export function pageModule(name: string, page: string): string {
  const { before, parts, gives } = MODULES[name]
  const code = parts.map((part) => {
    if (typeof part === 'string') return part
    const [from, to] = part
    const i = page.indexOf(from), end = page.indexOf(to, i + 1)
    if (i < 0 || end < 0 || page.indexOf(from, i + 1) >= 0) throw new Error(`lector/index.html: "${from}" is not where build/live.ts looks for it`)
    return page.slice(i, end)
  })
  return `${before}${code.join('\n')}\nexport { ${gives.join(', ')} };`
}
const nameOf = (id: string) => /^\0lector:(\w+)$/.exec(id)?.[1] ?? ''
export function fromThePage(): Plugin {
  return {
    name: 'lector-from-the-page',
    enforce: 'pre',
    resolveId: (want) => (want.startsWith('lector:') && Object.hasOwn(MODULES, want.slice(7)) ? `\0${want}` : null),
    load(id) {
      const name = nameOf(id)
      if (!name) return null
      this.addWatchFile(PAGE)
      return { code: pageModule(name, textOf(PAGE)), moduleSideEffects: false, map: null }
    },
  }
}
