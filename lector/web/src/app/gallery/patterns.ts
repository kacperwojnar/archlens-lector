/* The patterns that lessons and maps of projects have found in somebody's own code, under one name each. */
export interface Use { why: string; label: string; tree?: string; project?: string }
export interface Pattern { key: string; name: string; uses: Use[] }
/** "Outbox: keeps the message until it is sent" is a name and a reason. */
export function patternsOf(found: { text: string; use: Omit<Use, 'why'> }[]): Pattern[] {
  const all = new Map<string, Pattern>()
  for (const { text, use } of found) {
    const m = /^\s*([^:—–]+?)\s*[:—–]\s*(.*)$/.exec(text), name = (m?.[1] ?? text).trim().slice(0, 60), key = name.toLowerCase().replace(/\b(pattern|wzorzec)\b/g, '').replace(/[^\p{L}\p{N}]+/gu, '')
    if (!key) continue
    const one = all.get(key) ?? all.set(key, { key, name, uses: [] }).get(key)!
    one.uses.push({ ...use, why: m?.[2].trim() ?? '' })
  }
  return [...all.values()].sort((a, b) => b.uses.length - a.uses.length)
}
