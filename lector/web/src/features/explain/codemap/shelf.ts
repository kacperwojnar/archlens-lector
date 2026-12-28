import { mapKeep } from 'lector:codemap'
import { infoNow, withServer } from './info'

/* archlens lists the drawings of a project too. One that was deleted here goes from there as well, and comes back with it. */
interface Drawn { id: string; d: object }
export const drawingsOf = (nodes: { id: string; d?: unknown }[]): Drawn[] => nodes.flatMap((n) => (n.d && typeof n.d === 'object' ? [{ id: n.id, d: n.d }] : []))
function send(list: Drawn[], path: string, body: (x: Drawn) => object): void {
  const info = infoNow()
  if (info?.ok) for (const x of list) void withServer((local) => local.post(`map/${info.key}/api/${path}`, body(x)))
}
export const offMap = (list: Drawn[]): void => send(list, 'drawings/remove', ({ id }) => ({ id }))
export const ontoMap = (list: Drawn[]): void => send(list, 'drawings', ({ d }) => ({ drawing: mapKeep(d), scope: infoNow()?.scope }))
