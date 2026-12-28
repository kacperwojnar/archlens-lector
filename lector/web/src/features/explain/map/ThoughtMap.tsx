import { useEffect, useRef, type FormEvent } from 'react'
import { Shot } from '../../../shared/engines'
import { speakInto } from '../../../shared/dictation'
import { useKeys } from '../../../shared/keys'
import { choose, useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { COMMON } from '../../../shared/texts/common'
import { Choice, IconButton } from '../../../shared/ui/controls'
import { showNotes } from '../../../shared/ui/export'
import { Icon } from '../../../shared/ui/Icon'
import { Mic } from '../../../shared/ui/Mic'
import { Menu } from '../../../shared/ui/Menu'
import { fileName, short } from '../../../shared/words'
import { answerOf } from '../../conversations'
import { news } from '../cards/nodes'
import { closePanel, here, openNode } from '../cards/player'
import type { Session } from '../know'
import { places } from '../live'
import { explain } from '../shots'
import { EXPLAIN } from '../texts'
import { session, whenRead } from '../session'
import { askFromMap } from './ask'
import { backCount, branchOf, toldCount, wipe } from './change'
import { ListView } from './ListView'
import { MapView } from './MapView'
import { treeNotes } from './notes'
import { closeMap, mapState } from './state'
import { MAP } from './texts'
import { isSmall } from './thoughts'
import './map.css'

const openMap = () => whenRead(() => mapState.set((was) => ({ ...was, on: true })))

/** Beside the name of the conversation: the map of everything that was explained in it. */
export function MapButton() {
  const t = useTexts(MAP), s = useStore(session)
  useStore(news)
  useStore(places)
  useKeys((e) => { if (e.key.toLowerCase() !== 't') return false; openMap(); return true })
  const many = s ? toldCount(s) : 0
  if (!many) return null
  return <button type="button" className="sm" id="tkTreeB" title={`${t.map} (T)`} onClick={openMap}><Icon name="tree" /><span>{t.mapN(many)}</span></button>
}

function Ask({ s, from }: { s: Session; from: string }) {
  const t = useTexts(MAP), shot = useTexts(EXPLAIN), field = useRef<HTMLTextAreaElement>(null), n = from ? branchOf(s, from) : undefined,
    turn = from && !n ? s.turns.find((x) => x.id === from) : undefined
  useEffect(() => { if (field.current) Shot.grows(field.current) }, [])
  useKeys((e) => {
    const key = e.key.toLowerCase(), f = field.current
    if (!f || (key !== 'q' && key !== 'v')) return false
    if (key === 'q') f.focus()
    else speakInto(f)
    return true
  })
  const at = n ? (n.id === s.tree.doc.rootId ? t.whole : n.title) : turn ? answerOf(turn).replace(/[#*`>|]/g, '').replace(/\s+/g, ' ').trim() : '', holder = at ? t.askFrom(short(at, 50)) : t.askAll
  /* the answer stands at the explanation it was asked about, or under the conversation */
  const concretes = () => {
    const q = field.current?.value.trim() ?? '', node = n && !isSmall(n) && n.world ? n.id : ''
    if (node) openNode(node)
    else closePanel()
    explain({ q, want: 'real', ...(node ? { node } : { turn }) })
  }
  const send = (e: FormEvent) => {
    e.preventDefault()
    const q = field.current?.value.trim()
    if (q) askFromMap(s, q)
  }
  return (
    <div className="wo-foot">
      {(from || toldCount(s) > 0) && (
        <div className="wo-next" id="woNext">
          {from && <button type="button" className="up" onClick={() => mapState.set((was) => ({ ...was, from: '' }))}>× {t.askAll}</button>}
          {toldCount(s) > 0 && [t.tree1, t.tree2, t.tree3].map((q) => <button key={q} type="button" className="ask" onClick={() => askFromMap(s, q)}>{q}</button>)}
        </div>
      )}
      <form className="wo-ask" id="woAsk" onSubmit={send}>
        <textarea id="woQ" ref={field} rows={1} placeholder={holder} aria-label={holder} />
        <Mic field={field} />
        <button type="button" className="sm hard" id="woReal" title={shot.realAbout} onClick={concretes}>{shot.real}</button>
        <button className="btn" id="woQgo">{t.ask}</button>
      </form>
    </div>
  )
}

/** Everything explained in this conversation at once: as a map, or by its messages. */
export function ThoughtMap({ s }: { s: Session }) {
  const t = useTexts(MAP), common = useTexts(COMMON), { tree } = useSettings(), { from, back } = useStore(mapState)
  useStore(news)
  useStore(places)
  const told = toldCount(s), waits = backCount(s), map = tree !== 'list'
  useKeys((e) => {
    if (e.key.toLowerCase() === 't') { closeMap(); return true }
    if (e.key !== 'Escape') return false
    if (here()) closeMap()
    else closePanel()
    return true
  })
  return (
    <section className="wo thoughts" id="wo">
      <div className="wo-top">
        <p className="wo-place" id="woPlace"><span>{t.map}</span></p>
        {told > 0 && <Menu id="woMore" list="woMenu" label={t.more} items={[{ title: t.wipe, about: t.delD, run: () => wipe(s), danger: true }]} />}
        <IconButton icon="close" id="woClose" label={common.close} onClick={closePanel} />
      </div>
      <div className="wo-tree" id="woTree">
        <div className="tr-top">
          <p>{map ? t.mapP : t.trunk}</p>
          <Choice label={t.show} now={map ? 'map' : 'list'} options={[['map', t.map], ['list', t.list]]} onChoose={(v) => choose('tree', v)} />
          {waits > 0 && <Choice label={t.show} now={back ? 'back' : 'all'} options={[['all', t.all], ['back', t.back(waits)]]} onChoose={(v) => mapState.set((was) => ({ ...was,
            back: v === 'back' }))} />}
          {told > 0 && <button type="button" className="sm" title={t.notesD} onClick={() => showNotes(treeNotes(s), fileName(s.tree.doc.topic, 'rozmowa'))}>{t.notes}</button>}
        </div>
        {map && told > 0 ? <MapView key={s.tree.doc.id} s={s} back={back} /> : <ListView s={s} back={back} />}
      </div>
      <Ask s={s} from={from} />
    </section>
  )
}
