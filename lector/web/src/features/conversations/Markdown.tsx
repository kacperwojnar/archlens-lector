import { createElement, Fragment, isValidElement, memo, useMemo, type ReactNode } from 'react'

/* The text of an agent as elements. It is read here piece by piece and given to React as text, so nothing in it is ever run
   as markup, and an address is a link only when it begins with http. */
const INLINE = new RegExp([
  /(`+)([\s\S]*?[^`])\1(?!`)/, /\*\*([^\s*][\s\S]*?)\*\*(?!\*)/, /__([^\s_][\s\S]*?)__(?!\w)/, /\*([^\s*][^*\n]*?)\*(?!\*)/, /_([^\s_][^_\n]*?)_(?!\w)/,
  /~~([^~]+)~~/, /!?\[([^\]\n]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/, /(https?:\/\/[^\s<>()[\]"'`]*[^\s<>()[\]"'`.,;:!?…])/, /\\([\\`*_{}[\]()#+.!|~>-])/,
].map((r) => r.source).join('|'), 'g')

const Link = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noopener noreferrer">{children}</a>

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [], re = new RegExp(INLINE)
  let at = 0
  for (let m; (m = re.exec(s));) {
    const [, , code, bold, bold2, italic, italic2, gone, label, target, address, plain] = m
    /* an underscore or a star inside a word is a part of the word */
    if ((bold2 ?? italic2 ?? italic) != null && /\w/.test(s[m.index - 1] ?? '')) { re.lastIndex = m.index + 1; continue }
    if (m.index > at) out.push(s.slice(at, m.index))
    at = re.lastIndex
    const wrap = (tag: string, text: string) => out.push(createElement(tag, { key: out.length }, ...inline(text)))
    if (code != null) out.push(<code key={out.length}>{code.replace(/^ (.*) $/, '$1')}</code>)
    else if (bold ?? bold2) wrap('strong', bold ?? bold2)
    else if (italic ?? italic2) wrap('em', italic ?? italic2)
    else if (gone != null) wrap('del', gone)
    else if (target != null) {
      const text = inline(label || target)
      if (/^https?:\/\//i.test(target)) out.push(<Link key={out.length} to={target}>{text}</Link>)
      else out.push(<span key={out.length} title={label === target ? undefined : target}>{text}</span>)
    } else if (address != null) out.push(<Link key={out.length} to={address}>{address}</Link>)
    else out.push(plain)
  }
  if (at < s.length) out.push(s.slice(at))
  return out
}

const ITEM = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/, FENCE = /^\s*(`{3,}|~{3,})\s*([\w#+.-]*)/, HEAD = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*$/
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/, DASHES = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/, QUOTE = /^\s*>/
const indent = (line: string) => /^\s*/.exec(line)![0].length
const numbered = (mark: string) => /\d/.test(mark)

/** Lines that are read from the first to the last; every block takes the ones that belong to it. */
class Blocks {
  private i = 0
  constructor(private readonly lines: string[], private readonly deep: number) {}

  read(): Block[] {
    const out: Block[] = []
    while (this.i < this.lines.length) {
      if (this.lines[this.i].trim()) out.push(this.next())
      else this.i++
    }
    return out
  }

  private next(): Block {
    const line = this.lines[this.i], fence = FENCE.exec(line), head = HEAD.exec(line)
    if (fence) return this.code(fence[1], fence[2])
    if (head) { this.i++; return { tag: head[1].length < 2 ? 'h2' : head[1].length < 4 ? 'h3' : 'h4', kids: inline(head[2]) } }
    if (RULE.test(line)) { this.i++; return { tag: 'hr', kids: [] } }
    if (QUOTE.test(line) && this.deep < 4) return this.quote()
    if (this.isTable(this.i)) return this.table()
    return ITEM.test(line) && this.deep < 6 ? this.list() : this.paragraph()
  }

  private code(mark: string, lang: string): Block {
    const from = ++this.i
    const ends = (l: string) => l.trim().startsWith(mark) && !l.trim().slice(mark.length).trim()
    while (this.i < this.lines.length && !ends(this.lines[this.i])) this.i++
    return { tag: 'pre', props: lang ? { 'data-lang': lang } : {}, kids: [<code key="c">{this.lines.slice(from, this.i++).join('\n')}</code>] }
  }

  private quote(): Block {
    const inside: string[] = []
    while (this.i < this.lines.length && QUOTE.test(this.lines[this.i])) inside.push(this.lines[this.i++].replace(/^\s*> ?/, ''))
    return { tag: 'blockquote', kids: draw(new Blocks(inside, this.deep + 1).read()) }
  }

  private isTable(k: number): boolean {
    const under = this.lines[k + 1]
    return this.lines[k].includes('|') && !!under && under.includes('-') && under.includes('|') && DASHES.test(under)
  }

  private table(): Block {
    const cells = (l: string) => l.trim().replace(/\\\|/g, '\u0001').replace(/^\||\|$/g, '').split('|').map((c) => c.trim().replace(/\u0001/g, '|')) // eslint-disable-line no-control-regex
    const row = (l: string, tag: string, key: number) => <tr key={key}>{cells(l).map((c, i) => createElement(tag, { key: i }, ...inline(c)))}</tr>
    const rows = [row(this.lines[this.i], 'th', 0)]
    this.i += 2
    while (this.i < this.lines.length && this.lines[this.i].trim() && this.lines[this.i].includes('|')) rows.push(row(this.lines[this.i++], 'td', rows.length))
    return { tag: 'table', kids: [<tbody key="b">{rows}</tbody>] }
  }

  private list(): Block {
    const first = ITEM.exec(this.lines[this.i])!, num = numbered(first[2]), ind = first[1].length, items: ReactNode[] = []
    const mine = (l: string | undefined) => { const m = l == null ? null : ITEM.exec(l); return m && m[1].length >= ind && m[1].length < ind + 2 ? m : null }
    for (let m; (m = mine(this.lines[this.i])) && numbered(m[2]) === num;) {
      this.i++
      items.push(<li key={items.length}>{item([m[3], ...this.under(ind, num ? 3 : 2)], this.deep)}</li>)
      let k = this.i
      while (k < this.lines.length && !this.lines[k].trim()) k++
      if (k > this.i && mine(this.lines[k])) this.i = k // items may stand apart
    }
    const start = parseInt(first[2], 10)
    return { tag: num ? 'ol' : 'ul', props: num && start !== 1 ? { start } : {}, kids: items }
  }

  /** The lines that belong to the item above them. */
  private under(ind: number, step: number): string[] {
    const out: string[] = []
    for (; this.i < this.lines.length; this.i++) {
      const line = this.lines[this.i], w = indent(line)
      if (!line.trim()) {
        const next = this.lines.slice(this.i).find((l) => l.trim())
        if (next == null || indent(next) <= ind + 1) break
        out.push('')
      } else if ((ITEM.test(line) && w < ind + 2) || (w <= ind && (HEAD.test(line) || FENCE.test(line) || this.isTable(this.i)))) break
      else out.push(line.slice(Math.min(w, ind + step)))
    }
    return out
  }

  private paragraph(): Block {
    const text = [this.lines[this.i++].trim()]
    const other = (k: number) => [FENCE, HEAD, RULE, QUOTE, ITEM].some((re) => re.test(this.lines[k])) || this.isTable(k)
    while (this.i < this.lines.length && this.lines[this.i].trim() && !other(this.i)) text.push(this.lines[this.i++].trim())
    const gap = (k: number) => (!k ? null : /[:.]$|\s{2}$/.test(text[k - 1]) && text.length > 2 ? <br /> : ' ')
    return { tag: 'p', kids: text.map((line, k) => <Fragment key={k}>{gap(k)}{inline(line)}</Fragment>) }
  }
}

/** Something of another feature that stands under the words it is about. */
export interface Slot { id: string; frag: string; node: ReactNode }

interface Block { tag: string; props?: Record<string, unknown>; kids: ReactNode[] }
const draw = (blocks: Block[]): ReactNode[] => blocks.map((b, i) => createElement(b.tag, { key: i, ...b.props }, ...b.kids))

/** An item: its first words stand without a paragraph of their own. */
function item(lines: string[], deep: number): ReactNode[] {
  const box = /^\s*\[( |x|X)\]\s/.exec(lines[0]), text = box ? [lines[0].slice(box[0].length), ...lines.slice(1)] : lines
  const blocks = new Blocks(text, deep + 1).read(), first = blocks[0]?.tag === 'p' ? blocks.shift()!.kids : []
  return [box && (box[1] === ' ' ? '☐ ' : '☑ '), ...first, ...draw(blocks)].map((x, i) => <Fragment key={i}>{x}</Fragment>)
}

const NONE: Slot[] = []
const blocksOf = (text: string): Block[] => new Blocks(text.replace(/\r/g, '').replace(/\t/g, '    ').split('\n'), 0).read()
export const markdown = (text: string): ReactNode[] => draw(blocksOf(text))
export const markdownLine = inline

const wordsIn = (x: ReactNode): string =>
  (typeof x === 'string' || typeof x === 'number' ? String(x) : Array.isArray(x) ? x.map(wordsIn).join('') : isValidElement<{ children?: ReactNode }>(x) ? wordsIn(x.props.children) : '')
const flat = (s: string) => s.replace(/\s+/g, '')

/** Under the paragraph, or the item of a list, that holds the words; else at the end. */
function withSlots(blocks: Block[], slots: Slot[]): ReactNode[] {
  const under = new Map<number, ReactNode[]>(), items = new Map<number, Map<number, ReactNode[]>>()
  const put = <K,>(m: Map<K, ReactNode[]>, k: K, node: ReactNode) => m.set(k, [...(m.get(k) ?? []), node])
  const texts = blocks.map((b) => flat(wordsIn(b.kids)))
  for (const s of slots) {
    const want = flat(s.frag), tail = want.slice(-44), head = want.slice(0, 44)
    const whole = texts.findIndex((t) => t.includes(want)), at = whole >= 0 ? whole : texts.findLastIndex((t) => t.includes(tail) || t.includes(head))
    const list = blocks[at]?.tag === 'ul' || blocks[at]?.tag === 'ol', li = list ? blocks[at].kids.findIndex((x) => flat(wordsIn(x)).includes(tail)) : -1
    if (li < 0) { put(under, at < 0 ? blocks.length - 1 : at, <Fragment key={s.id}>{s.node}</Fragment>); continue }
    if (!items.has(at)) items.set(at, new Map())
    put(items.get(at)!, li, <li key={s.id} className="nr-li">{s.node}</li>)
  }
  return blocks.map((b, i) => {
    const mine = items.get(i), kids = mine ? b.kids.flatMap((x, k) => [x, ...(mine.get(k) ?? [])]) : b.kids
    return <Fragment key={i}>{createElement(b.tag, b.props, ...kids)}{under.get(i)}</Fragment>
  })
}

/** Blocks that did not change stay as they are, so a reply that is being written does not flicker. */
export const Markdown = memo(function Markdown({ text, className = 'tk-md', slots }: { text: string; className?: string; slots?: Slot[] }) {
  const blocks = useMemo(() => blocksOf(text), [text])
  return <div className={className} data-ans={slots ? '1' : undefined}>{withSlots(blocks, slots ?? NONE)}</div>
})
