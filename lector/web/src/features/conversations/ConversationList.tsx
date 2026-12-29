import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useHost } from '../../shared/api'
import { useNow } from '../../shared/clock'
import { usePlace } from '../../shared/navigation'
import { useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { Button } from '../../shared/ui/controls'
import { Icon } from '../../shared/ui/Icon'
import { ConversationRow } from './ConversationRow'
import { ListCount, ListMissing } from './ListCount'
import { ask, asked, beginSearch, found, hitIn, NO_FILTER, shownOf, wordsOf } from './search'
import { list, pastedChats, talk } from './store'
import { TALKS } from './texts'
import { gistOf, heads, readHeads, toldIn, treeIdOf } from './told'
import { keyOf, type Chat } from './types'
import './conversations.css'

const FIRST = 120, MORE = 200, DAY = 864e5
type Group = 'now' | 'today' | 'yesterday' | 'week' | 'older'
const ORDER: Group[] = ['now', 'today', 'yesterday', 'week', 'older']

export function groupOf(c: Chat, now: number): Group {
  if (['working', 'asks', 'writing'].includes(c.state ?? '')) return 'now'
  const at = Date.parse(c.updated ?? '') || 0, midnight = new Date(now).setHours(0, 0, 0, 0)
  if (now - at < 6e5) return 'now'
  return at >= midnight ? 'today' : at >= midnight - DAY ? 'yesterday' : at >= midnight - 6 * DAY ? 'week' : 'older'
}

function Filters({ projects }: { projects: string[] }) {
  const t = useTexts(TALKS), common = useTexts(COMMON), a = useStore(asked)
  const select = (id: string, name: 'source' | 'project' | 'since', options: [string, string][]) => (
    <select id={id} aria-label={t.filters} value={a[name]} onChange={(e) => ask({ [name]: e.target.value })}>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  )
  return (
    <div className="tk-filters">
      {select('chatSource', 'source', [['', t.allSrc], ['claude', 'Claude Code'], ['cursor', 'Cursor'], ['web', t.webSrc], ['paste', common.pasted]])}
      {select('chatProject', 'project', [['', t.allProj], ...projects.map((p): [string, string] => [p, p])])}
      {select('chatWhen', 'since', [['', t.anyTime], ['1', t.d1], ['7', t.d7], ['30', t.d30]])}
    </div>
  )
}

/** From row to row with the arrows, and back into the field. */
function walk(e: KeyboardEvent<HTMLElement>): void {
  const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0, rows = [...e.currentTarget.querySelectorAll<HTMLElement>('.tk-row')]
  const at = rows.indexOf(document.activeElement as HTMLElement)
  if (!step || at < 0) return
  e.preventDefault()
  if (at + step < 0) document.getElementById('chatQ')?.focus()
  else rows[at + step]?.focus()
}

/** All conversations of this computer, beside every place of the page. */
export function ConversationList({ onOpen }: { onOpen: () => void }) {
  const t = useTexts(TALKS), common = useTexts(COMMON), { lang, gist } = useSettings(), now = useNow(3e4), here = useHost(), at = usePlace()
  const s = useStore(list), a = useStore(asked), f = useStore(found), told = useStore(heads), open = useStore(talk).chat
  const [most, setMost] = useState(FIRST), [filters, setFilters] = useState(false), box = useRef<HTMLDivElement>(null), wanted = useRef('')
  useEffect(() => { void readHeads() }, [at?.v])

  const pasted = pastedChats(), rows = shownOf([...pasted, ...s.chats], a, f, now), cut = Object.values(a).some(Boolean)
  const groups = ORDER.map((g) => [g, rows.filter((c) => groupOf(c, now) === g)] as const).flatMap(([g, chats]) => chats.map((c) => [g, c] as const))
  const ask1 = (text: string) => { setMost(FIRST); wanted.current = ''; ask({ text }) }
  const first = () => box.current?.querySelector<HTMLElement>('.tk-row')

  /* Enter before the search is through opens the first one as soon as it is there */
  useEffect(() => {
    if (wanted.current && f.q === wanted.current) { wanted.current = ''; first()?.click() }
  }, [f])
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    const q = wordsOf(a.text)
    if (e.key === 'Escape' && a.text) { e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); ask1('') }
    else if (e.key === 'Enter') { e.preventDefault(); if (f.on && f.q !== q) wanted.current = q; else first()?.click() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); first()?.focus() }
  }

  const looking = !here || (!!here.local && !s.whole), only = a.text && !a.source && !a.project && !a.since
  const empty = looking ? t.looking : f.on ? t.findOn : cut || s.chats.length ? (only ? t.noWord : t.none) : here.local ? t.emptyP : t.artH
  const projects = [...new Set(s.chats.map((c) => c.project).filter((p): p is string => !!p))].sort((x, y) => x.localeCompare(y))
  const heading: Record<Group, string> = { now: t.now, today: common.today, yesterday: common.yesterday, week: t.week, older: t.older }
  return (
    <>
      <div className="sd-find">
        <input className="fld" id="chatQ" autoComplete="off" placeholder={t.search} aria-label={t.search} value={a.text} onFocus={beginSearch} onChange={(e) => ask1(e.target.value)} onKeyDown={key} />
        <button type="button" id="tkFilt" className={a.source || a.project || a.since ? 'q on' : 'q'} title={t.filters} aria-label={t.filters} aria-expanded={filters}
          onClick={() => { if (filters) ask({ ...NO_FILTER, text: a.text }); setFilters(!filters) }}><Icon name="filter" /></button>
      </div>
      {filters && <Filters projects={projects} />}
      <div className="tk-list" id="tkList" ref={box} onKeyDown={walk}
        onScroll={(e) => { const l = e.currentTarget; if (l.scrollHeight - l.scrollTop - l.clientHeight < 600 && most < rows.length) setMost(most + MORE) }}>
        {!a.text && <ListMissing />}
        <ListCount shown={rows.length} cut={cut} pasted={pasted.length} />
        {!rows.length && <div className={looking || cut ? 'tk-group' : 'tk-group hint'}>{empty}</div>}
        {groups.slice(0, most).flatMap(([g, c], i) => {
          const h = told.get(treeIdOf(c)), waits = gist === false || a.text ? null : gistOf(h, c)
          return [
            ...(g !== groups[i - 1]?.[0] ? [<div className="tk-group" key={`#${g}`}>{heading[g]}</div>] : []),
            <ConversationRow key={keyOf(c)} chat={c} on={!!open && keyOf(open) === keyOf(c)} hit={hitIn(f, a,
              c)} gist={waits?.text ?? ''} todo={!!waits?.todo} told={toldIn(h)} now={now} lang={lang} onOpen={onOpen} />,
          ]
        })}
        {rows.length > most && <Button look="tk-link" onClick={() => setMost(most + MORE)}>{t.more}</Button>}
      </div>
    </>
  )
}
