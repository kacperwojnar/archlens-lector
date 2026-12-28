import type { Atlas } from './types'

/** The map as notes to keep next to the code. */
export function atlasNotes(name: string, atlas: Atlas | null): string {
  const a = atlas ?? { title: '', summary: '', areas: [], flows: [], entries: [], terms: [], patterns: [] }, called = new Map(a.areas.map((x) => [x.id, x.name]))
  const part = (title: string, lines: string[]) => (lines.length ? [`## ${title}`, '', ...lines, ''] : [])
  return [
    `# ${a.title || name}`, '', ...(a.summary ? [a.summary, ''] : []),
    ...(a.areas.length ? ['## Areas', '', ...a.areas.flatMap((x) => [`### ${x.name}`, '', x.role, '', ...x.files.map((f) => `- \`${f}\``), ''])] : []),
    ...part('Flows', a.flows.map((f) => `- ${called.get(f.from)} → ${called.get(f.to)}${f.label ? `: ${f.label}` : ''}`)),
    ...part('Entry points', a.entries.map((e) => `- **${e.name}** (\`${e.file}:${e.line}\`)${e.what ? ` — ${e.what}` : ''}`)),
    ...part('Glossary', a.terms.map((t) => `- **${t.term}** — ${t.meaning}${t.file ? ` (\`${t.file}\`)` : ''}`)),
    ...part('Patterns', a.patterns.map((x) => `- ${x}`)),
  ].join('\n')
}
