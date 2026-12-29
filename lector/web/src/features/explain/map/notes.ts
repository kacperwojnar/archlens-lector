import { settings } from '../../../shared/settings/settings'
import { textsNow } from '../../../shared/texts'
import { allNodes } from '../cards/nodes'
import { headline, markNotes, once, ownNotes } from '../cards/notes'
import type { DeckNode } from '../cards/types'
import type { Session } from '../know'
import { branchOf, smallIn } from './change'
import { MAP } from './texts'
import { isSmall } from './thoughts'

/** One explanation, or one short answer, to keep. */
export function oneNote(s: Session, id: string): string {
  const n = branchOf(s, id)
  if (!n) return ''
  if (!isSmall(n)) return once([...ownNotes(n, n.id === s.tree.doc.rootId ? s.tree.doc.topic : n.title, 0)])
  return once([`# ${n.title}`, '', ...markNotes(n.mark), ...(n.kick !== n.title ? [`**${n.kick}**`, ''] : []), n.c.say ?? '', ''])
}

/** Everything explained in one conversation as a file in Markdown, to keep next to the repository. */
export function treeNotes(s: Session): string {
  const t = textsNow(MAP), { doc } = s.tree, nodes = allNodes(s), small = smallIn(s), out: string[] = [`# ${doc.topic}`, ''], pl = settings.get().lang === 'pl'
  for (const [name, text] of [[t.goal, doc.goal], [t.now, doc.now], [t.todo, doc.todo]]) if (text) out.push(`- **${name}:** ${text}`)
  if (doc.goal || doc.now) out.push('')
  const answers = (parent: string, d: number): string[] => small.filter((n) => n.parent === parent).flatMap((n) => [
    headline(d, n.title), '', ...markNotes(n.mark), ...(n.kick !== n.title ? [`**${n.kick}**`, ''] : []), ...(n.c.say ? [n.c.say, ''] : []),
    ...((n.c.parts as { q: string; a: string }[] | undefined) ?? []).flatMap((x) => [`**${x.q}** ${x.a}`, '']), ...(n.c.move ? [`- **${t.todo}:** ${String(n.c.move)}`, ''] : []), ...answers(n.id, d + 1),
  ])
  const walk = (n: DeckNode, d: number): string[] => [
    ...ownNotes(n, n.id === doc.rootId ? t.whole : n.title, d), ...nodes.filter((k) => k.parent === n.id).sort((a, b) => a.at - b.at).flatMap((k) => walk(k, d + 1)),
    ...(n.id === doc.rootId ? [] : answers(n.id, d + 1)),
  ]
  const root = nodes.find((n) => n.id === doc.rootId)
  if (root) out.push(...walk(root, 1), ...answers(root.id, 2))
  const checks = nodes.flatMap((n) => ((n.slides as { check?: { q: string; a: string } }[] | undefined) ?? []).flatMap((x) => x.check ?? []))
  if (checks.length) out.push(pl ? '## Pytania' : '## Questions', '', ...checks.flatMap((q) => [`- **${q.q}**`, `  ${q.a}`]), '')
  return once(out)
}
