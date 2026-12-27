import type { ChatNews, Piece, Turn } from './types'

/** Without what the programs put into a message by themselves. */
export const cleanText = (s: string): string => s
  .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
  .replace(/<\/?(?:user_query|command-(?:name|message|args)|local-command-\w+)>/g, '')
  .trim()

/** The answer is what the agent wrote after its last step; what came before are notes on the way. */
export function splitTurn(turn: Turn, working: boolean): { way: Piece[]; answer: string; note: string } {
  const all: Piece[] = turn.parts?.length ? turn.parts : [{ t: turn.text }], step = all.findLastIndex((p) => p.n)
  const tail = all.slice(step + 1).map((p) => p.t).filter(Boolean).join('\n\n').trim()
  if (tail) return { way: all.slice(0, step + 1), answer: tail, note: '' }
  const said = all.findLastIndex((p) => p.t?.trim())
  if (working || said < 0) return { way: all, answer: '', note: said >= 0 ? all[said].t ?? '' : '' }
  return { way: all.filter((_, i) => i !== said), answer: all[said].t ?? '', note: '' }
}

export const answerOf = (turn: Turn): string => (turn.role === 'user' ? cleanText(turn.text) : splitTurn(turn, false).answer || turn.text)

/** What is on the page together with what has come: from `from` on the new turns replace the old ones. */
export function merged(have: Turn[], news: Pick<ChatNews, 'first' | 'from' | 'turns'>, fresh: boolean): Turn[] {
  if (news.from < 0 && !fresh) return have
  return [...have.filter((t) => t.n < news.from && t.n >= news.first), ...news.turns]
}

const TOOLS: [RegExp, ToolKind, string][] = [
  [/^(read|view|open|cat|notebookread|read_file)/i, 'read', 'loupe'],
  [/(grep|glob|search|find|list|^ls$|codebase)/i, 'find', 'loupe'],
  [/(web|fetch|browser)/i, 'web', 'cloud'],
  [/(edit|write|patch|replace|create_file|notebook|apply)/i, 'edit', 'card'],
  [/(bash|shell|terminal|run|exec|command)/i, 'run', 'cog'],
  [/(todo|task(create|update|list)|plan)/i, 'plan', 'ledger'],
  [/(agent|^task$|subagent)/i, 'helper', 'geese'],
  [/(ask|question)/i, 'asks', 'bell'],
]
export type ToolKind = 'read' | 'find' | 'web' | 'edit' | 'run' | 'plan' | 'helper' | 'asks' | 'other'
/** What a tool is for, and its engraving. */
export function toolKind(name: string): { kind: ToolKind; figure: string } {
  const it = TOOLS.find(([re, kind]) => (/web/i.test(name) ? kind === 'web' : re.test(name)))
  return it ? { kind: it[1], figure: it[2] } : { kind: 'other', figure: 'cog' }
}

/** The question the agent stopped at. */
export function askedOf(turns: Turn[]): string {
  const last = turns.at(-1)?.parts?.at(-1)
  return last?.n && last.d && /ask|question/i.test(last.n) ? last.d : ''
}
