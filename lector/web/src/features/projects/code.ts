import type { Entry, Place } from './types'

/* What can be seen in the code itself, line by line: where a name is defined, and where a request comes in. */
interface Outline { path: string; lines: number; sym: string[] }
export interface Index { defs: Map<string, Place[]>; out: Outline[]; entries: Entry[] }

const NO_NAME = new Set(['if', 'for', 'foreach', 'while', 'switch', 'catch', 'using', 'return', 'new', 'lock', 'nameof', 'typeof', 'sizeof', 'await', 'when', 'base', 'this'])
const METHOD = new RegExp('^\\s*(?:\\[[^\\]]*\\]\\s*)*(?:(?:public|private|protected|internal|static|async|override|virtual|sealed|abstract|partial|new|extern|readonly)\\s+)+'
  + '[\\w<>\\[\\],.?()\\s]*?\\b([A-Z]\\w*)\\s*(?:<[^>()]*>)?\\s*\\(')

export function indexFiles(files: Map<string, string>): Index {
  const defs = new Map<string, Place[]>(), out: Outline[] = [], entries: Entry[] = []
  for (const [path, text] of files) {
    const lines = text.split('\n'), sym: string[] = []
    let route = ''
    const define = (name: string, line: number) => {
      if (NO_NAME.has(name)) return
      const at = defs.get(name) ?? []
      if (at.length < 6) at.push({ path, line })
      defs.set(name, at)
    }
    const named = (name: string, line: number, as = name) => { define(name, line); sym.push(`${as} L${line}`) }
    const enter = (name: string, kind: string, line: number, told: string) => { sym.push(`ENTRY ${told}`); entries.push({ name, kind, file: path, line, what: '' }) }

    const cs = (l: string, n: number) => {
      let m = /\[Route\("([^"]*)"\)\]/.exec(l)
      if (m) route = m[1]
      if ((m = /\b(class|record|interface|struct|enum)\s+([A-Z]\w*)/.exec(l))) {
        named(m[2], n, `${m[1]} ${m[2]}`)
        const takes = /:\s*.*\bIConsumer<(\w+)>/.exec(l)
        if (takes) enter(`message ${takes[1]}`, 'message', n, `consumes ${takes[1]}`)
        if (/:\s*.*\b(BackgroundService|IHostedService)\b/.test(l)) enter(`job ${/\b(?:class|record)\s+(\w+)/.exec(l)?.[1]}`, 'job', n, 'background job')
      } else if ((m = METHOD.exec(l))) named(m[1], n)
      if ((m = /\[Http(Get|Post|Put|Delete|Patch)(?:\("([^"]*)"\))?\]/.exec(l))) {
        const own = m[2] || '', at = `/${own.startsWith('/') ? own : `${route}/${own}`}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1'), name = `${m[1].toUpperCase()} ${at}`
        enter(name, 'http', n, `${name} L${n}`)
      }
      if ((m = /\.Map(Get|Post|Put|Delete|Patch)\(\s*"([^"]*)"/.exec(l))) { const name = `${m[1].toUpperCase()} ${m[2]}`; enter(name, 'http', n, `${name} L${n}`) }
      if ((m = /\[Function\("([^"]+)"\)\]/.exec(l))) enter(`function ${m[1]}`, 'job', n, `function ${m[1]} L${n}`)
      if ((m = /IRequestHandler<(\w+)/.exec(l))) sym.push(`handles ${m[1]}`)
      if ((m = /\.Add(Scoped|Singleton|Transient|HostedService|DbContext|HttpClient)<([^>]+)>/.exec(l))) sym.push(`registers ${m[2].trim()} L${n}`)
      if ((m = /DbSet<(\w+)>/.exec(l))) sym.push(`table ${m[1]}`)
    }
    const js = (l: string, n: number) => {
      const name = /\b(?:function|class|interface|type|enum)\s+([A-Za-z_]\w*)/.exec(l) ?? /\b(?:const|let)\s+([A-Za-z_]\w*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>/.exec(l)
      if (name) named(name[1], n)
      const m = /\b(?:app|router)\.(get|post|put|delete|patch)\(\s*['"]([^'"]+)/.exec(l)
      if (m) { const at = `${m[1].toUpperCase()} ${m[2]}`; enter(at, 'http', n, `${at} L${n}`) }
    }
    const py = (l: string, n: number) => { const m = /^\s*(def|class)\s+(\w+)/.exec(l); if (m) named(m[2], n) }

    const read = /\.(cs|razor|cshtml)$/i.test(path) ? cs : /\.(ts|tsx|js|jsx|mjs)$/i.test(path) ? js : /\.py$/i.test(path) ? py : null
    if (read) lines.forEach((l, i) => read(l, i + 1))
    out.push({ path, lines: lines.length, sym })
  }
  return { defs, out, entries }
}

const FIRST = /^(ENTRY|class|record|interface|registers)/
/** All of it in short. When it is too long, the names that matter least go first. */
export function outlineText(out: Outline[], max: number): string {
  const line = (f: Outline) => `${f.path} (${f.lines} lines)${f.sym.length ? `: ${f.sym.join('; ')}` : ''}`
  let cut = 40, text = out.map(line).join('\n')
  while (text.length > max && cut > 3) {
    cut = Math.floor(cut / 2)
    text = out.map((f) => line({ ...f, sym: [...f.sym.filter((s) => FIRST.test(s)), ...f.sym.filter((s) => !FIRST.test(s)).slice(0, cut)] })).join('\n')
  }
  return text.length > max ? `${text.slice(0, max)}\n…` : text
}

/* ---- the colours of code ---- */
const WORDS = new Set(('abstract as async await base bool break byte case catch char class const continue decimal default delegate do double else enum event explicit extern false finally '
  + 'fixed float for foreach get goto if implicit in init int interface internal is lock long namespace new null object operator out override params private protected public readonly '
  + 'record ref required return sealed set short static string struct switch this throw true try typeof uint ulong using var virtual void when where while yield def import from lambda '
  + 'None True False self let function').split(' '))
const PIECE = /\/\/[^\n]*|#[^\n]*|\$?@?"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\b\d[\d_.]*\b|[A-Za-z_]\w*|\s+|[^\sA-Za-z_\d]/g
/** k: a word of the language, t: a type, id: another name, s: a text, n: a number, c: a comment, '': the rest. */
export const pieces = (line: string): { text: string; as: string }[] => [...line.replace(/\t/g, '    ').matchAll(PIECE)].map(([text]) => ({
  text, as: /^(\/\/|#)/.test(text) ? 'c' : /^[$@]*["']/.test(text) ? 's' : /^\d/.test(text) ? 'n' : !/^[A-Za-z_]/.test(text) ? '' : WORDS.has(text) ? 'k' : /^[A-Z]/.test(text) ? 't' : 'id',
}))
