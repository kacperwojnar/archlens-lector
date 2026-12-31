import { depth, isIn, kidsOf, up, type Thing } from './things'

/* Where the boxes of the unfolding view lie: the open one and all around it, and its neighbours beside it. */
/** main: it is read. strip: its name stands over what is open in it. side: a neighbour, or a part; low when it is wide and flat; tiny when only its number fits.
 *  gone: it waits inside the one it belongs to. */
export interface Box { l: number; t: number; w: number; h: number; as: 'main' | 'strip' | 'side' | 'low' | 'tiny' | 'gone'; text?: { w: number; h: number } }
type Room = [number, number, number, number]

/** One beside the other along the longer side. open: this one gets most of the room. */
function split(kids: Thing[], [l, t, w, h]: Room, gap: number, open: string, share: number, thin: number): Room[] {
  const wide = w > h * 1.15 && (!!open || w / kids.length > 118 || h / kids.length < 34), rest = (wide ? w : h) - gap * (kids.length - 1),
    least = Math.min(thin, rest / kids.length),
    one = open ? Math.max(least, (rest * (1 - share)) / Math.max(1, kids.length - 1)) : rest / kids.length
  let p = 0
  return kids.map((k) => {
    const long = open === k.at ? rest - one * (kids.length - 1) : one, box: Room = wide ? [l + p, t, long, h] : [l, t + p, w, long]
    p += long + gap
    return box
  })
}
const sideOf = (w: number, h: number): Box['as'] => (h < 58 && w > 140 ? 'strip' : w < 80 || h < 58 ? 'tiny' : h < 104 && w > h * 1.6 ? 'low' : 'side')
/** How high the line is on which a name stands over what is open in it. */
export const stripOf = (w: number): number => (w > 700 ? 40 : 34)
export function folded(things: Thing[], at: string, w: number, h: number): Map<string, Box> {
  const large = w > 700, strip = stripOf(w), gap = large ? 9 : 6, thin = large ? 58 : strip, out = new Map<string, Box>()
  const put = (id: string, [l, t, wide, high]: Room, as: Box['as'], text?: Box['text']) => { out.set(id, { l, t, w: wide, h: high, as: as === 'side' ? sideOf(wide, high) : as, ...(text ? { text } : {}) }) }
  const lay = (id: string, room: Room) => {
    const kids = kidsOf(things, id), [l, t, wide, high] = room
    if (id === at) {
      const beside = wide > high * 1.15 && wide > 560, part = kids.length ? (beside ? 0.54 : 0.6) : 1
      put(id, room, 'main', { w: beside ? wide * part : wide, h: beside ? high : high * part })
      split(kids, beside ? [l + wide * part, t + gap, wide * (1 - part) - gap, high - 2 * gap] : [l + gap, t + high * part, wide - 2 * gap, high * (1 - part) - gap], gap, '', 0, thin).forEach((q, i) => put(kids[i].at, q, 'side'))
      return
    }
    put(id, room, 'strip')
    const next = kids.find((k) => isIn(at, k.at))!, near = depth(at) - depth(id) === 1
    split(kids, [l + gap, t + strip, wide - 2 * gap, high - strip - gap], gap, next.at, !large ? 1 : near ? 0.7 : 0.84, thin).forEach((q, i) => (kids[i] === next ? lay(next.at, q) : put(kids[i].at, q, 'side')))
  }
  lay('', [8, 8, w - 16, h - 16])
  /* what comes into sight next grows out of the box that holds it */
  for (const x of things) {
    const holds = out.get(up(x.at))
    if (!out.has(x.at) && holds && holds.as !== 'gone') out.set(x.at, { l: holds.l + holds.w * 0.3, t: holds.t + holds.h * 0.3, w: holds.w * 0.4, h: holds.h * 0.4, as: 'gone' })
  }
  return out
}
/** The one that opens or closes when somebody goes on; none when they go out past several. */
export const opened = (was: string, at: string): string | null => (was === at ? null : !isIn(was, at) ? at : up(was) === at ? was : null)
/** Which boxes glide when somebody goes on: the one that is opened or closed, and what it lies in. Everything else would only push past the others, so it goes
 *  where it lies and comes where it will lie. */
export function glides(id: string, was: string, at: string, before: Map<string, Box>, now: Map<string, Box>): boolean {
  const one = opened(was, at), a = before.get(id), b = now.get(id)
  return one != null && !!a && !!b && a.as !== 'gone' && b.as !== 'gone' && isIn(one, id)
}
export const sameBox = (a?: Box, b?: Box): boolean => !!a && !!b && a.as === b.as && (['l', 't', 'w', 'h'] as const).every((k) => Math.abs(a[k] - b[k]) < 1)
