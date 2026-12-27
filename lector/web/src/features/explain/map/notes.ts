import type { Block } from 'lector:engine'
import { dw } from 'lector:forms'
import { Plate, Stage, type Step } from '../../../shared/engines'
import { settings } from '../../../shared/settings/settings'
import { textsNow } from '../../../shared/texts'
import { woSaid } from '../cards/bridge'
import { allNodes, cardsOf, faceOf, isDeck } from '../cards/nodes'
import { CARDS } from '../cards/texts'
import type { DeckNode } from '../cards/types'
import type { Session } from '../know'
import { smallIn } from './change'
import { MAP } from './texts'

/* Everything explained in one conversation as a file in Markdown, to keep next to the repository. The same words as on the old page. */
type Loose = Record<string, string>
type Item = Omit<Record<string, string>, 'in' | 'c' | 'from' | 'to'> & { in: Item[]; c: { t: string }[]; from: { m: string; by?: { n: string }[] }[]; to: { m: string; by?: { n: string }[] }[] }
const items = (x: unknown) => (Array.isArray(x) ? (x as Item[]) : [])
const is = (x: Item, name = x.n) => `${name}${x.is ? `: ${x.is}` : ''}`
const fence = (code: unknown) => ['```', String(code), '```']

/** A form as it was cleaned by blocks.ts; each knows its own words. */
type Form = Loose & { block: string }
const FORMS: Record<string, (b: Form) => string[]> = {
  terms: (b) => items(b.items).flatMap((x) => [`- **${x.n}**: ${x.is}${x.for ? ` ${dw('forWhat')} ${x.for}` : ''}${x.not ? ` ${dw('notWith')} ${x.not}` : ''}`, ...(x.code ? ['', ...fence(x.code), ''] : [])]),
  asked: (b) => items(b.items).flatMap((x) => [`- **${x.q}**`, `  ${x.a}`]),
  sim: (b) => items(b.out).map((o) => `- ${o.t} = \`${o.f}\`${o.u ? ` ${o.u}` : ''}`),
  quiz: (b) => [b.ask, '', ...items(b.options).map((o) => `- ${o.ok ? '✓ ' : ''}${o.t}${o.why ? `: ${o.why}` : ''}`)],
  decide: (b) => items(b.nodes).map((x) => (x.end ? `- **${x.end}**${x.why ? `: ${x.why}` : ''}` : `- ${x.ask}`)),
  time: (b) => items(b.ev).map((e) => `- ${e.t}${e.to == null ? '' : `–${e.to}`} ${b.u}${e.who ? ` · ${e.who}` : ''}: ${e.l}`),
  talk: (b) => items(b.items).map((x, i) => `${i + 1}. ${(b.who as unknown as string[])[Number(x.from)]} → ${(b.who as unknown as string[])[Number(x.to)]}: ${x.t}`),
  tree: (b) => { const walk = (x: Item, d: number): string[] => [`${'  '.repeat(d)}- ${is(x)}`, ...items(x.in).flatMap((y) => walk(y, d + 1))]; return walk(b.root as unknown as Item, 0) },
  layers: (b) => items(b.items).map((x, i) => `${i + 1}. ${is(x)}`),
  cycle: (b) => items(b.items).map((x, i) => `${i + 1}. ${is(x)}`),
  chain: (b) => items(b.items).map((x) => `- ${x.by ? `${textsNow(CARDS)[`by_${x.by}` as 'by_but']} ` : ''}${x.t}`),
  formula: (b) => [`\`${b.f}\``, '', ...items(b.parts).map((p) => `- \`${p.q}\`: ${p.is}${p.v ? ` (${p.v})` : ''}`), ...(b.out ? ['', b.out] : [])],
  dots: (b) => items(b.groups).map((g) => `- ${g.l}: ${dw('outOf', g.n, g.of)}`),
  scale: (b) => items(b.items).map((x) => `- ${x.l}: ${x.s || `${x.v} ${b.u}`}`),
  quad: (b) => items(b.items).map((x) => `- ${is(x)}`),
  myth: (b) => items(b.items).map((x) => `- ${dw('seems')}: ${x.no} ${dw('really')}: ${x.yes}`),
  like: (b) => [...items(b.items).map((x) => `- ${x.a} → ${x.r}`), ...(b.limit ? ['', b.limit] : [])],
  pic: (b) => [Plate.told(b.pic as unknown as object)],
  live: () => [],
  run: (b) => [...items(b.parts).map((p) => `- ${p.n}: ${p.is}`), '', ...(b.steps as unknown as Step[]).map((s, i) => `${i + 1}. ${s.title}: ${s.lines.map((l) => l.t).join(' ')}`)],
  pair: (b) => [...(b.task ? [b.task, ''] : []), ...items(b.sides).flatMap((x) => [`${x.n}:`, '', ...fence(x.text), ...(x.end ? ['', `→ ${x.end}`] : []), ''])],
  line(b) {
    const rows = b.s as unknown as { n: string; p: [number, number][] }[], xs = [...new Set(rows.flatMap((r) => r.p.map((p) => p[0])))].sort((p, q) => p - q)
    return [`| ${b.x || ' '} | ${rows.map((r) => `${r.n}${b.u ? ` (${b.u})` : ''}`).join(' | ')} |`, `|${' --- |'.repeat(rows.length + 1)}`, ...xs.map((x) => `| ${x} | ${rows.map((r) => r.p.find((p) => p[0] === x)?.[1] ?? '').join(' | ')} |`)]
  },
  table: (b) => [
    `| | ${(b.cols as unknown as string[]).join(' | ')} |`, `|${' --- |'.repeat(b.cols.length + 1)}`,
    ...items(b.rows).map((r) => `| ${r.l} | ${r.c.map((c) => c.t.replace(/\|/g, '\\|')).join(' | ')} |`), ...(b.why ? ['', b.why] : []),
  ],
  list: (b) => items(b.items).map((x) => `- **${x.n}**${x.at ? ` (\`${x.at}\`)` : ''}${x.t ? `: ${x.t}` : ''}`),
  steps: (b) => items(b.items).flatMap((x, i) => [`${i + 1}. ${x.t}`, ...(x.code ? ['', ...fence(x.code)] : []), ...(x.ok ? [`   ${textsNow(CARDS).stepOk} ${x.ok}`] : [])]),
  map: (b) => items(b.links).map((x) => `- ${String(x.from)} → ${String(x.to)}${x.t ? `: ${x.t}` : ''}`),
  bars: (b) => items(b.items).map((x) => `- ${x.l}: ${x.v}${b.u ? ` ${b.u}` : ''}`),
  source: (b) => [...fence(b.text), ...items(b.marks).map((m) => `- \`${m.q.split('\n')[0]}\`: ${m.t}`)],
}
export const formNotes = (b: Block): string[] => [...(FORMS[b.block]?.(b as unknown as Form) ?? []), '']

function cardNotes(n: DeckNode): string[] {
  return cardsOf(n).cards.flatMap((c) => {
    const x = faceOf(n, c)
    return [`${c.re ? '#### ' : '### '}${x.h}`, '', `*${c.own || dw(c.a)}*`, '', ...(x.say ? [x.say, ''] : []), ...(x.b ? formNotes(x.b) : [])]
  })
}
/** The scenes of an imagined world, as the old page has made them. */
function sceneNotes(n: DeckNode): string[] {
  const t = textsNow(MAP)
  return ((n.slides as (Loose & { do?: unknown; points: string[]; lines?: { t: string }[] })[] | undefined) ?? []).flatMap((s) => {
    const last = Number(s.code0) + String(s.code ?? '').split('\n').length - 1
    return [
      `**${s.when ? `${s.when} · ` : ''}${Stage.fill(s.title, null)}**`, ...(s.do ? [Stage.fill(woSaid(s), null)] : []), ...(s.points ?? []).map((p) => `- ${p}`),
      ...(s.code ? [s.code0 ? `- ${t.code}: \`${s.file || t.material}\` ${t.lines} ${s.code0}–${last}` : '', ...fence(s.code)] : []), '',
    ]
  })
}
function everyNotes(n: DeckNode): string[] {
  const t = textsNow(MAP), list = items((n.world?.every as { items?: unknown } | undefined)?.items)
  const wires = (name: string, sign: string, all: Item['from']) => all.map((f) => `- ${name}: ${f.m}${f.by?.length ? ` ${sign} ${f.by.map((b) => b.n).join(', ')}` : ''}`)
  return list.flatMap((x, i) => [
    `**${i + 1}. ${x.n}**${x.s ? ` · ${x.s}` : ''}${x.path ? ` · \`${x.path}${x.line ? `:${x.line}` : ''}\`` : ''}`, ...(x.does ? [x.does] : []),
    ...wires(t.takes, '←', x.from), ...wires(t.gives, '→', x.to), ...(x.owns ? [`- ${t.owns}: ${x.owns}`] : []), ...(x.care ? [`- ${t.care}: ${x.care}`] : []), '',
  ])
}

export function treeNotes(s: Session): string {
  const t = textsNow(MAP), cards = textsNow(CARDS), { doc } = s.tree, nodes = allNodes(s), small = smallIn(s), out: string[] = [`# ${doc.topic}`, ''], pl = settings.get().lang === 'pl'
  const head = (d: number, text: string) => `${'#'.repeat(Math.min(6, d + 1))} ${text}`, mark = (m: unknown) => (m ? [`*${m === 'ok' ? t.clear : t.again}*`, ''] : [])
  for (const [name, text] of [[t.goal, doc.goal], [t.now, doc.now], [t.todo, doc.todo]]) if (text) out.push(`- **${name}:** ${text}`)
  if (doc.goal || doc.now) out.push('')
  const answers = (parent: string, d: number): string[] => small.filter((n) => n.parent === parent).flatMap((n) => [
    head(d, n.title), '', ...mark(n.mark), ...(n.kick !== n.title ? [`**${n.kick}**`, ''] : []), ...(n.c.say ? [n.c.say, ''] : []),
    ...((n.c.parts as { q: string; a: string }[] | undefined) ?? []).flatMap((x) => [`**${x.q}** ${x.a}`, '']), ...(n.c.move ? [`- **${t.todo}:** ${String(n.c.move)}`, ''] : []), ...answers(n.id, d + 1),
  ])
  const walk = (n: DeckNode, d: number): string[] => {
    const w = n.world, kick = w?.kick || n.kick, cast = items(w?.cast), st = isDeck(n) ? n.world.stage : null, d0 = n.d as Loose | undefined
    return [
      head(d, `${n.id === doc.rootId ? t.whole : n.title}${n.kind === 'question' && n.label ? ` — ${n.label}` : ''}`), '', ...mark(n.mark), ...(kick ? [`**${String(kick)}**`, ''] : []), ...(w?.gist ? [w.gist, ''] : []),
      ...(cast.length ? [...cast.map((c) => `- ${c.a} = ${c.r}`), ''] : []), ...(w?.limit ? [`*${t.limit}:* ${String(w.limit)}`, ''] : []), ...(d0?.answer ? [d0.answer, ''] : []),
      ...(st ? [...st.came.map((c) => `- ${cards[`came_${c.k}` as 'came_done']}: ${c.t}`), '', ...cardNotes(n)] : []), ...sceneNotes(n), ...everyNotes(n),
      ...(st?.rule ? [`*${t.rule}:* ${st.rule}`, ''] : []), ...(st?.not ? [`*${t.not}:* ${st.not}`, ''] : []),
      ...nodes.filter((k) => k.parent === n.id).sort((a, b) => a.at - b.at).flatMap((k) => walk(k, d + 1)), ...(n.id === doc.rootId ? [] : answers(n.id, d + 1)),
    ]
  }
  const root = nodes.find((n) => n.id === doc.rootId)
  if (root) out.push(...walk(root, 1), ...answers(root.id, 2))
  const checks = nodes.flatMap((n) => items(n.slides).flatMap((x) => (x.check ? [x.check as unknown as Loose] : [])))
  if (checks.length) out.push(pl ? '## Pytania' : '## Questions', '', ...checks.flatMap((q) => [`- **${q.q}**`, `  ${q.a}`]), '')
  return out.filter((x, i, all) => !(x === '' && all[i - 1] === '')).join('\n')
}
