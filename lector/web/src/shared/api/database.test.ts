import { expect, test } from 'vitest'
import { treesIn, type Database } from './database'

function memory(first: Record<string, object>) {
  const docs = new Map(Object.entries(first))
  const read = (path: string) => ({ exists: docs.has(path), id: path.split('/').pop()!, data: () => docs.get(path) as Record<string, unknown> })
  const db: Database = {
    doc: (path) => ({ get: () => Promise.resolve(read(path)), set: (x) => Promise.resolve(docs.set(path, x)), delete: () => Promise.resolve(docs.delete(path)) }),
    collection: (path) => ({ get: () => Promise.resolve({ docs: [...docs.keys()].filter((k) => k.startsWith(`${path}/`)).map(read) }) }),
  }
  return { docs, db }
}

test('a deleted branch goes from the database, and one that somebody else has added stays', async () => {
  const { docs, db } = memory({ 'trees/a': { rootId: 'r' }, 'trees/a/nodes/r': {}, 'trees/a/nodes/w1': {}, 'trees/ab/nodes/w1': {} }), trees = treesIn(db)
  const tree = (await trees.load('a'))!
  docs.set('trees/a/nodes/w2', { from: 'another tab' })
  const { w1, ...nodes } = tree.nodes
  await trees.save({ ...tree, nodes })
  expect([...docs.keys()].sort()).toEqual(['trees/a', 'trees/a/nodes/r', 'trees/a/nodes/w2', 'trees/ab/nodes/w1'])
  await trees.save({ ...tree, nodes: { ...nodes, w1 } }) // taken back
  expect(docs.has('trees/a/nodes/w1')).toBe(true)
})
