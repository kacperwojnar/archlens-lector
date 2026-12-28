import type { ProjectMaps, TreeFile, Trees } from './types'

/* The database of the artifact: a tree is the document trees/<id>, and each of its nodes one of trees/<id>/nodes, because one document
   has a limit and a tree may grow beyond it. The names are those of the old page. */
interface Doc { exists: boolean; id: string; data(): Record<string, unknown> }
interface Rows { get(): Promise<{ docs: Doc[] }>; orderBy(field: string, way: 'desc'): { limit(n: number): Rows } }
export interface Database {
  doc(path: string): { get(): Promise<Doc>; set(data: object): Promise<unknown>; delete(): Promise<unknown> }
  collection(path: string): Rows
}

/** The maps of projects: one document for each, `projects/<id>`. */
export const projectsIn = (db: Database): ProjectMaps => ({
  async list() {
    const { docs } = await db.collection('projects').orderBy('updatedAt', 'desc').limit(20).get()
    return docs.filter((d) => d.exists).map((d) => ({ ...d.data(), id: d.id }))
  },
  async save(id, doc) { await db.doc(`projects/${id}`).set(doc) },
  async remove(id) { await db.doc(`projects/${id}`).delete() },
})

export function treesIn(db: Database): Trees {
  const known = new Map<string, string>() // a node as it was read or written last, so that only what has changed is written
  return {
    async load(id) {
      const head = await db.doc(`trees/${id}`).get()
      if (!head.exists) return undefined
      const { docs } = await db.collection(`trees/${id}/nodes`).get(), nodes: TreeFile['nodes'] = {}
      for (const d of docs) if (d.exists) { nodes[d.id] = { ...d.data(), id: d.id }; known.set(`${id}/${d.id}`, JSON.stringify(nodes[d.id])) }
      return { ...head.data(), id, nodes }
    },
    async save({ id, nodes, ...head }) {
      await db.doc(`trees/${id}`).set(head)
      for (const [name, node] of Object.entries(nodes)) {
        const text = JSON.stringify(node), key = `${id}/${name}`
        if (known.get(key) === text) continue
        await db.doc(`trees/${id}/nodes/${name}`).set(node)
        known.set(key, text)
      }
      /* a branch that was deleted here goes there too; one that this page has never seen stays */
      for (const key of [...known.keys()]) {
        const name = key.slice(id.length + 1)
        if (!key.startsWith(`${id}/`) || nodes[name]) continue
        await db.doc(`trees/${id}/nodes/${name}`).delete()
        known.delete(key)
      }
    },
  }
}
