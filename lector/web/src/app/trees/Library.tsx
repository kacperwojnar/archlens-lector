import { useState } from 'react'
import { figureFor, Press } from '../../shared/engines'
import { go } from '../../shared/navigation'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { Button, IconButton } from '../../shared/ui/controls'
import { Figure } from '../../shared/ui/FigureBox'
import { Menu } from '../../shared/ui/Menu'
import { clock, dateOf, nearDay } from '../../shared/words'
import { picked, type By, type Item, type Kind, type Order } from './items'
import { openSample } from '../../features/lessons'
import { exportItems, markItem, openItem, openTalkOf, removeItems, renameItem } from './manage'
import { TREES } from './texts'

const FIRST = 60 // lines before the button for more

export function whenOf(at: number): string {
  if (!at) return ''
  const d = new Date(at), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, near = nearDay(day)
  return near ? `${near}, ${clock(d.toISOString())}` : dateOf(day, { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })
}

function Name({ x, onDone }: { x: Item; onDone: () => void }) {
  const t = useTexts(TREES)
  return <input className="fld lb-name" autoFocus aria-label={t.newName} defaultValue={x.title} maxLength={120} onFocus={(e) => e.target.select()}
    onBlur={(e) => { renameItem(x, e.target.value); onDone() }}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = x.title; e.currentTarget.blur() } }} />
}

function Line({ x, on, turn }: { x: Item; on: boolean; turn: () => void }) {
  const t = useTexts(TREES), [names, setNames] = useState(false), talk = !!x.row?.chat, figure = figureFor(x.title), [ink] = Press.SETS[Press.hash(x.title) % Press.SETS.length]
  const items = [
    { title: t.open, about: t.openD, run: () => openItem(x) },
    ...(x.row && x.kind !== 'short' ? [{ title: t.rename, about: t.renameD, run: () => setNames(true) }] : []),
    ...(talk ? [{ title: x.mark === 'back' ? t.unmark : t.mark, about: t.markD, run: () => markItem(x) }, { title: t.toTalk, about: t.toTalkD, run: () => openTalkOf(x) }] : []),
    ...(x.row ? [{ title: t.export, about: t.exportD, run: () => exportItems([x]) }, { title: t.remove, about: t.removeD, run: () => removeItems([x]), danger: true }] : []),
  ]
  return (
    <tr className={on ? 'on' : undefined} data-key={x.key} onClick={(e) => { if (!(e.target as Element).closest('button,input,label,.menu')) openItem(x) }}>
      <td className="lb-c">{x.row && <label><input type="checkbox" checked={on} aria-label={t.select(x.title)} onChange={turn} /></label>}</td>
      <td><div className="lb-t">
        <span className="lb-pic" style={{ background: ink }}><Figure name={figure} size={36} /></span>
        <div>{names ? <Name x={x} onDone={() => setNames(false)} /> : <button type="button" className="lb-open" onClick={() => openItem(x)}>{x.title}</button>}
          {x.said && <p className="lb-said">{x.said.replaceAll('`', '')}</p>}{x.about && <small>{x.about}</small>}</div>
        {x.mark === 'back' && <em>{t.back}</em>}
      </div></td>
      <td className="lb-k">{t[`kind_${x.kind}`]}</td>
      <td className="lb-f" title={x.from}>{x.from}</td>
      <td className="lb-w" title={x.at ? new Date(x.at).toLocaleString() : undefined}>{whenOf(x.at)}</td>
      <td className="lb-m">{x.row ? <Menu label={t.actions(x.title)} items={items} /> : null}</td>
    </tr>
  )
}

interface Props { items: Item[]; only: Kind | 'all' | 'back'; words: string[]; from: string; order: Order; onFrom: (name: string) => void; onOrder: (o: Order) => void; looking: boolean }
/** Everything that was explained, as a list to look through and to keep in order. */
export function Library({ items, only, words, from, order, onFrom, onOrder, looking }: Props) {
  const t = useTexts(TREES), common = useTexts(COMMON), [marks, setMarks] = useState<Set<string>>(new Set()), [room, setRoom] = useState(FIRST)
  const places = [...new Set(items.map((x) => x.from))].sort((a, b) => a.localeCompare(b)), place = places.includes(from) ? from : ''
  const list = picked(items, { only, from: place, words, order }, (k) => t[`kind_${k}`]), shown = list.slice(0, room), chosen = list.filter((x) => marks.has(x.key)), can = list.filter((x) => x.row)
  const head = (by: By, name: string, look: string) => {
    const on = order.by === by
    return (
      <th className={look} aria-sort={on ? (order.down ? 'descending' : 'ascending') : 'none'}>
        <button type="button" onClick={() => onOrder({ by, down: on ? !order.down : by === 'at' })}>{name}<i>{on ? (order.down ? '↓' : '↑') : ''}</i></button>
      </th>
    )
  }
  const clear = () => setMarks(new Set()), turn = (key: string) => setMarks((was) => { const next = new Set(was); if (!next.delete(key)) next.add(key); return next })
  if (!items.length) {
    return (
      <div className="lb-none">
        <h2>{looking ? t.looking : t.noneH}</h2>
        {!looking && <><p>{t.none}</p><div><Button look="btn" onClick={() => go({ v: 'new' })}>{common.fresh}</Button><Button onClick={openSample}>{t.sample}</Button><Button onClick={() => go({ v: 'atlas' })}>{t.addFolder}</Button></div></>}
      </div>
    )
  }
  return (
    <>
      <div className={chosen.length ? 'lb-bar on' : 'lb-bar'} role="toolbar" aria-label={t.actionsAll}>
        {chosen.length ? <>
          <IconButton icon="close" label={t.unselect} onClick={clear} /><b>{t.selected(chosen.length)}</b>
          <Button onClick={() => exportItems(chosen)}>{t.export}</Button><Button onClick={() => { removeItems(chosen); clear() }}>{t.remove}</Button>
        </> : <>
          <span>{t.countN(list.length)}</span>
          {places.length > 1 && <select aria-label={t.fromWhere} value={place} onChange={(e) => onFrom(e.target.value)}><option value="">{t.everywhere}</option>{places.map((p) => <option key={p}>{p}</option>)}</select>}
          <Button onClick={() => go({ v: 'atlas' })}>{t.addFolder}</Button>
        </>}
      </div>
      {!list.length ? <p className="pg-none">{words.length ? t.nothing : t.emptyKind}</p> : (
        <table className="lb" id="trList">
          <thead><tr>
            <th className="lb-c">{can.length > 0 && <label><input type="checkbox" aria-label={t.selectAll} checked={chosen.length === can.length} onChange={() => (chosen.length === can.length ? clear() : setMarks(new Set(can.map((x) => x.key))))} /></label>}</th>
            {head('title', t.colTitle, 'lb-t')}{head('kind', t.colKind, 'lb-k')}{head('from', t.colFrom, 'lb-f')}{head('at', t.colAt, 'lb-w')}<th className="lb-m" />
          </tr></thead>
          <tbody>{shown.map((x) => <Line key={x.key} x={x} on={marks.has(x.key)} turn={() => turn(x.key)} />)}</tbody>
        </table>
      )}
      {list.length > room && <button type="button" className="sm lb-more" onClick={() => setRoom(room + 120)}>{t.moreItems(list.length - room)}</button>}
    </>
  )
}
