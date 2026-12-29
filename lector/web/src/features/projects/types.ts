/* A folder with code that somebody has shown to Lector, and its map. The form is that of the saved maps and of archlens (archlens/lector.py). */
export interface Area { id: string; name: string; role: string; files: string[] }
export interface Flow { from: string; to: string; label: string }
export interface Entry { name: string; kind: string; file: string; line: number; what: string; changed?: string; /** the files on its way,
  as archlens found them */ trace?: string[]; story?: string }
export interface Term { term: string; meaning: string; file: string }
export interface Atlas { title: string; summary: string; areas: Area[]; flows: Flow[]; entries: Entry[]; terms: Term[]; patterns: string[] }

export interface ChangeNote {
  n: number; title: string; text?: string; why?: string; before?: string; after?: string; kind?: string; code?: string[]; where?: string; file?: string; line?: number
}
export interface Step { n: number; title: string; text?: string; before?: string; after?: string; picture?: string }
/** The change that archlens has explained. */
export interface Changes {
  title?: string; label?: string; summary?: string; /** the change itself,
    for a lesson about it */ material?: string; notes?: ChangeNote[]; brief?: { goal?: string; explained?: boolean; problems?: string[]; steps?: Step[] }
}

/** What is kept of a project; its code stays in this browser. */
export interface Saved {
  id: string; name: string; updatedAt: string; fileCount: number; lines: number; paths: string[]; atlas: Atlas | null; source: string; changes: Changes | null
  [more: string]: unknown
}
export interface Place { path: string; line: number }
export interface Project {
  saved: Saved
  /** null: the code is not in this browser */
  files: Map<string, string> | null
  /** where each name is defined */
  defs: Map<string, Place[]>
  /** the ways into the code that were found in it, without a model */
  entries: Entry[]
  /** all names of the code in short: this is what a model reads */
  outline: string
}
