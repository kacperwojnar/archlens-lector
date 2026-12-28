import { Shot } from '../../../shared/engines'
import { settings } from '../../../shared/settings/settings'
import type { DeckNode } from '../cards/types'
import type { Session } from '../know'
import { askModel } from '../model'
import { changed, keepNodes, making } from '../cards/nodes'
import { pens, put } from '../cards/pens'
import { keepPicture, scenesOf, type Scene } from './scenes'

/* A scene gets a picture of its own: the place, and in it the things that stand for the real ones. The moving picture made of ready
   forms stands there from the first moment, and stays one click away. */
export const penOf = (n: DeckNode, i: number): string => `${n.id}-${i}`
const without = new Set<string>()
/** Whether this scene can have such a picture; the large picture made of engravings needs none. */
export const canDraw = (n: DeckNode, s: Scene): boolean => !!s.pic || (!!n.world?.place && !s.plate && settings.get().draw !== false)

export function drawScenes(s: Session, n: DeckNode, i: number): void {
  if (settings.get().draw === false || n.of) return
  scenesOf(n).forEach((x, k) => {
    const id = penOf(n, k)
    if (k >= i && k < i + 2 && canDraw(n, x) && !x.pic && !without.has(id) && pens.get()[id] == null && Object.keys(pens.get()).length < 2) void draw(s, n, k, x)
  })
}
async function draw(s: Session, n: DeckNode, i: number, x: Scene): Promise<void> {
  const id = penOf(n, i), cast = n.world?.cast ?? [], who = x.who.length ? x.who.flatMap((k) => (k < cast.length ? [cast[k]] : [])) : cast, say = x.lines.map((l) => l.t).join(' '), fact = x.points.join(' ')
  const stands = who.length ? ` What stands for what: ${who.map((c) => `${c.a} = ${c.r}`).join('; ')}.` : ''
  const of = `One moment in an imagined place, "${n.world!.place}"${x.spot ? `, at "${x.spot}"` : ''}: ${x.title}. ${say}${stands} Draw this place and these things, so that one sees what happens in it, `
    + 'and write the real name in small letters under each thing that stands for one.'
  const prompt = Shot.drawing({ lang: settings.get().lang, of: of.slice(0, 690), about: `${x.title}\n${say}${fact ? `\nWhat it really is: ${fact}` : ''}` })
  let have = ''
  put(id, '')
  try {
    const text = await askModel(s, prompt, {
      kind: 'draw', signal: new AbortController().signal,
      onText(t) { const svg = Shot.svgOf(t); if (svg.length > have.length + 160) { have = svg.slice(0, svg.lastIndexOf('>') + 1); put(id, have) } },
    })
    const got = Shot.read(text, {})
    if (got.svg && Shot.picture(document.createElement('div'), got.svg) && scenesOf(n)[i] === x) keepPicture(n, i, got.svg, got.h)
    else without.add(id)
  } catch { without.add(id) } // the words and the moving picture stand
  put(id, null)
  if (scenesOf(n)[i]?.pic && !making.has(n.id)) keepNodes(s, n)
  changed()
  drawScenes(s, n, i)
}
