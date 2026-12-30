import { useEffect, useState, type ReactNode } from 'react'
import { Press } from '../../../shared/engines'
import { textsNow, useTexts } from '../../../shared/texts'
import { Icon } from '../../../shared/ui/Icon'
import { short } from '../../../shared/words'
import { Art } from '../cards/Pictures'
import { homeOf, isMap, nodeOf, tellOf, turnOfNode } from '../cards/nodes'
import { here, openNode, type Panel } from '../cards/player'
import type { DeckNode, Tell } from '../cards/types'
import { answerOf } from '../../conversations'
import { leanNow } from '../ever'
import type { Session } from '../know'
import { makeSlides } from '../slides'
import { SLIDES } from '../slides-texts'
import { useHasMap } from '../codemap/info'
import { isTemp } from '../codemap/look'
import { CODEMAP } from '../codemap/texts'
import { toMap, toWay, wayFrom } from '../codemap/turn'
import { toldCount } from '../map/change'
import { mapState } from '../map/state'
import { MAP } from '../map/texts'
import { enterSpace } from '../space/place'
import { WAYS } from './texts'
import { turnTo } from './tell'
import { make, redo } from './write'

/** The ways in which this can be told; one click goes from one to another. */
export function Faces({ n }: { n: DeckNode }) {
  const t = useTexts(WAYS), slides = useTexts(SLIDES), code = useTexts(CODEMAP), map = isMap(n), has = useHasMap(), now = map ? '' : tellOf(n), s = here()?.s,
    thoughts = useTexts(MAP), many = s ? toldCount(s) : 0
  const face = (id: string, tell: Tell, name: string, sign: ReactNode) => (
    <button type="button" id={id} title={name} aria-label={name} aria-pressed={now === tell} onClick={() => { if (map && s) toWay(s, n,
      tell); else turnTo(tell) }}>{sign}<span>{name}</span></button>
  )
  return (
    <div className="seg" role="group" id="woFaces">
      {face('woShowB', 'show', t.tellShow, <Icon name="model" />)}{face('woAllB', 'all', t.allK, <Icon name="each" />)}{face('woWorldB', 'world', t.worldK, <i className="star" />)}
      <button type="button" id="woFracB" title={t.fracK} aria-label={t.fracK} aria-pressed={now === 'fractal'} onClick={() => { if (map && s) toWay(s, n, 'fractal'); else enterSpace() }}><Icon name="shell" /><span>{t.fracK}</span></button>
      {(n.world || n.d || n.id === s?.tree.doc.rootId) && <button type="button" id="woSlidesB" title={slides.slides} aria-label={slides.slides} onClick={() => makeSlides(n.world || n.d ? { node: n } : { whole: true })}><Icon name="play" /><span>{slides.slides}</span></button>}
      {(map || has) && <button type="button" id="woMapB" title={`${code.map} (G)`} aria-label={code.map} aria-pressed={map} onClick={() => { if (!map && s) toMap(s,
        n) }}><Icon name="map" /><span>{code.map}</span></button>}
      <button type="button" id="woTreeB" title={`${thoughts.map} (T)`} aria-label={thoughts.map} aria-pressed={false} onClick={() => mapState.set((was) => ({ ...was,
        on: true }))}><Icon name="tree" /><span>{many ? thoughts.mapN(many) : thoughts.map}</span></button>
    </div>
  )
}

const EMPTY = { show: ['gear', 'noShow', 'makeShow'], all: ['drawers', 'noAll', 'makeAll'], world: ['balloon', 'noDream', 'toDream'], fractal: ['shell', 'noFrac', 'makeFrac'] } as const
/** The page of a way that nobody has made yet. */
export function Unmade({ n, p }: { n: DeckNode; p: Panel }) {
  const t = useTexts(WAYS), own = nodeOf(p.s, homeOf(n.id)) ?? n, tell = tellOf(n), [art, none, go] = EMPTY[tell]
  const ask = () => { if (isTemp(n)) wayFrom(p.s, n, tell); else make(p.s, own, tell, tell === 'show' ? leanNow() : '') }, back = own.world ? own.id : isTemp(n) ? n.parent : null
  return (
    <div className="wo-sc wait gb">
      <Art name={art} size={240} moves />
      <blockquote>{own.world?.kick || own.title}</blockquote>
      <p>{t[none]}</p>
      <div>
        <button type="button" className="btn tk-go" onClick={ask}>{t[go]}</button>
        {back && nodeOf(p.s, back)?.world && <button type="button" className="sm" onClick={() => openNode(back)}>{t.goBack}</button>}
      </div>
    </div>
  )
}

const ART = ['eye', 'lens', 'moth', 'galaxy', 'boat', 'balloon']
/** What goes on before the first words are there. */
export function WaysWait({ n, eye }: { n: DeckNode; eye?: string }) {
  const t = useTexts(WAYS), [k, setK] = useState(0), tell = tellOf(n), said = tell === 'world' ? t.waitT : tell === 'fractal' ? t.waitF : t.waitA
  useEffect(() => { const timer = setInterval(() => setK((x) => x + 1), 4200); return () => clearInterval(timer) }, [])
  const p = here(), turn = p && turnOfNode(p.s, n), asked = n.kind === 'question',
    about = asked ? n.label : n.frag || n.label || (turn ? answerOf(turn).replace(/[#*`>|]/g, '') : '')
  return (
    <div className="wo-sc wait gb">
      <Art name={ART[(Press.hash(n.id) + k) % ART.length]} size={340} moves />
      {about && <blockquote>{!asked && '„'}{short(about.replace(/\s+/g, ' ').trim(), 150)}{!asked && '”'}</blockquote>}
      <p>{eye || said[Math.min(k, 2)]}</p>
    </div>
  )
}

/** Once more: for a story in another place, or more exactly with the best model. */
export function againItems(s: Session, n: DeckNode): { title: string; about: string; run: () => void }[] {
  const t = textsNow(WAYS), tell = tellOf(n), again = (deep: boolean) => () => redo(s, n, deep)
  const [title, about] = tell === 'all' ? [t.anewA, t.anewAD] : tell === 'world' ? [t.anew, t.anewD] : tell === 'fractal' ? [t.anewF, t.anewFD] : [t.anewS, t.anewSD]
  return [{ title, about, run: again(false) }, ...(tell === 'all' ? [] : [{ title: t.deepW, about: t.deepWD, run: again(true) }])]
}
