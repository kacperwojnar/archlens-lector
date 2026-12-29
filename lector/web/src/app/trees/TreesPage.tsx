import { useEffect, useRef } from 'react'
import { useHost } from '../../shared/api'
import { Mind, type MindMap } from '../../shared/engines'
import { go } from '../../shared/navigation'
import { kept } from '../../shared/settings/storage'
import { choose, settings, useSettings } from '../../shared/settings/settings'
import { createStore, useStore } from '../../shared/store'
import { useLook } from '../../shared/settings/look'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { allTrees, treeNews } from '../../shared/trees'
import { Button, Choice } from '../../shared/ui/controls'
import { Mic } from '../../shared/ui/Mic'
import { hush, say } from '../../shared/voice'
import { dateOf, nearDay } from '../../shared/words'
import { ago, agentOf, list, openConversation, pastedChats, treeIdOf, type Chat } from '../../features/conversations'
import { openInTalk } from '../../features/explain'
import { openLesson, openSample } from '../../features/lessons'
import { savedProjects, type SavedProject } from '../../features/projects'
import { itemsOf, type Kind, type Order } from './items'
import { Library } from './Library'
import { Poster, type Card } from './Poster'
import { dueOf, hits, lay, mapOf, marked, rowOf, shelvesOf, sortOf, untold, wordsOf, type Names, type Row, type Spot } from './rows'
import { TREES } from './texts'
import './trees.css'

type Only = 'all' | 'talks' | 'told' | 'lessons' | 'back' | Kind
type View = 'list' | 'shelves' | 'map'
interface State { rows: Row[] | null; projects: SavedProject[]; only: Only; q: string; whole: string[]; from: string; order: Order }
const trees = createStore<State>({ rows: null, projects: [], only: 'all', q: '', whole: [], from: '', order: { by: 'at', down: true } })
const patch = (some: Partial<State>) => trees.set((was) => ({ ...was, ...some }))
async function read(): Promise<void> {
  const [rows, projects] = await Promise.all([allTrees().catch(() => []), savedProjects().catch(() => [])])
  patch({ rows: rows.map(rowOf), projects })
}
/* something may still be written down when somebody comes here */
let soon: ReturnType<typeof setTimeout> | undefined
treeNews.subscribe(() => { clearTimeout(soon); if (trees.get().rows) soon = setTimeout(() => void read(), 120) })

const dayOf = (at: string): string => {
  const d = new Date(at)
  if (isNaN(d.getTime())) return ''
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return nearDay(day).toLowerCase() || dateOf(day, { day: 'numeric', month: 'short' })
}
const open = (x: Row, node = ''): void => { if (x.chat) openInTalk(x.chat, x.id, node); else void openLesson(x.id, node) }

const DOUBLE = 250 // the second click of a double one must not land on the shelf that opens
function openShelf(name: string): void {
  const { whole, only } = trees.get()
  patch({ whole: [...whole, name], only: only === 'told' ? 'all' : only })
  choose('library', 'shelves')
}
/** All of it at once, drawn by mind.js. A map that cannot be drawn leaves the shelves, never an empty page. */
function Everything({ rows, rest, words, names }: { rows: Row[]; rest: Chat[]; words: string[]; names: Names }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<MindMap | null>(null), spots = useRef<Spot[]>([]), t = useTexts(TREES), look = useLook(), { lang } = useSettings()
  useEffect(() => {
    const node = (id: string) => spots.current.find((n) => n.id === id)
    let it: MindMap
    try { it = map.current = Mind.mount(box.current!, {
      lang: () => settings.get().lang, placed: (at) => lay(at, spots.current), moved: (at) => lay(at, spots.current), hush, speak: async (text,
        alive) => (await say(text)) && alive(),
      open(id, k) {
        const n = node(id)
        if (n?.more) setTimeout(openShelf, DOUBLE, n.more)
        else if (n?.talk) openConversation(n.talk)
        else if (n?.row) open(n.row, k != null ? n.row.shape.filter((x) => x[6] && x[0] !== n.row!.rootId)[k]?.[0] : '')
        else { it.focus?.(id, 0.8); it.select(id) }
      },
    }) } catch (e) { console.error(e); choose('library', 'shelves'); return }
    return () => { it.destroy(); hush(); map.current = null }
  }, [lang, look])
  useEffect(() => {
    const some = rest.length > 0, data = mapOf(rows, rest, words, names, { all: some ? t.allTalks : t.allKnown, allAbout: some ? t.allTalksAbout : t.allKnownAbout, told: t.toldN,
      talks: t.talksN, more: t.moreTalks, moreAbout: t.wholeShelf, back: t.backN, day: dayOf })
    spots.current = data.nodes
    map.current?.set(data)
  }, [rows, rest, words, names, t, look])
  return <div className="tr-all" ref={box} />
}

function Group({ name, about, cards, rest, more }: { name: string; about: string; cards: Card[]; rest?: string; more?: () => void }) {
  const box = useRef<HTMLDivElement>(null), wanted = trees.get().whole.at(-1) === name
  useEffect(() => { if (wanted) box.current?.scrollIntoView({ block: 'start' }) }, [wanted])
  if (!cards.length) return null
  return (
    <>
      <div className="pg-sec" ref={box}><h2>{name}</h2><p>{about}</p></div>
      <div className="posters">{cards.map((c) => <Poster key={c.key} c={c} />)}</div>
      {rest && more && <button type="button" className="tk-link tr-rest" onClick={more}>{rest}</button>}
    </>
  )
}

function Shelves({ s, rows, rest, words, names }: { s: State; rows: Row[]; rest: Chat[]; words: string[]; names: Names }) {
  const t = useTexts(TREES), { chats } = useStore(list), here = useHost(), { only } = s, at = kept<{ id?: string; slide?: number } | null>('place', null)
  const links = new Map(chats.flatMap((c) => (c.link ? [[treeIdOf(c), c.link] as [string, string]] : []))), talks = rows.filter((x) => x.chat && x.told && hits(words, x.topic,
    x.chat.project, ...x.shape.map((n) => n[2])))
  const shelves = only === 'lessons' ? [] : shelvesOf(talks, rest.filter((c) => hits(words, c.title ?? '', c.project ?? '')), links, names)
  const ofRow = (x: Row, about: string): Card => ({ key: x.id, title: x.topic, about, back: marked(x).length, shape: x.shape.length ? x.shape : [[x.rootId, null, x.topic, 'root',
    '', 0, 1]], rootId: x.rootId, open: () => open(x) })
  const lessons = rows.filter((x) => !x.chat && hits(words, x.topic, ...x.shape.map((n) => n[2]))).map((x) => ofRow(x, [t[`s_${sortOf(x)}`],
    at?.id === x.id && at.slide ? t.stopped(at.slide + 1) : dayOf(x.at)].filter(Boolean).join(' · ')))
  if (hits(words, 'AI agent', t.sample)) lessons.push({ key: 'sample', title: 'AI agent', about: t.sample, open: openSample })
  const folders: Card[] = words.length || (!s.projects.length && here?.local) ? [] : [
    ...s.projects.map((p): Card => ({ key: p.id, title: p.atlas?.title || p.name, about: t.files(p.fileCount || 0), words: `map ${p.name}`, open: () => go({ v: 'atlas',
      d: p.id }) })),
    { key: '+', title: t.addFolder, about: t.addFolderAbout, words: 'key', open: () => go({ v: 'atlas' }) },
  ]
  const alone = only === 'all' || only === 'lessons', nothing = words.length > 0 && !shelves.length && !(alone && lessons.length)
  return (
    <>
      {nothing && <p className="pg-none">{t.nothing}</p>}
      {!talks.length && only !== 'lessons' && !words.length && <p className="pg-none">{here?.local && !list.get().whole && !chats.length ? t.looking : t.none}</p>}
      {shelves.map((g) => {
        const room = s.whole.includes(g.name) ? g.rest.length : words.length ? 24 : Math.max(4, 8 - g.told.length), about = [t.talksN(g.told.length + g.rest.length),
          g.told.length && g.rest.length ? t.untold(g.rest.length) : ''].filter(Boolean).join(' · ')
        const cards = [...g.told.map((x) => ofRow(x, `${t.toldN(x.told)} · ${dayOf(x.at)}`)), ...g.rest.slice(0, room).map((c): Card => ({
          key: treeIdOf(c), title: c.title || names.untitled, about: [agentOf(c), dayOf(c.updated ?? '') || ago(c.updated),
            c.archived ? t.archived : ''].filter(Boolean).join(' · '), words: c.title || g.name, bare: true, open: () => openConversation(c),
        }))]
        return <Group key={g.name} name={g.name} about={about} cards={cards} rest={g.rest.length > room ? t.rest(g.rest.length - room) : ''} more={() => patch({ whole: [...s.whole, g.name] })} />
      })}
      {alone && <Group name={t.lessons} about={t.lessonsAbout} cards={lessons} />}
      {alone && <Group name={t.folders} about={t.foldersAbout} cards={folders} />}
    </>
  )
}

/** The questions of lessons whose time has come. */
function Due({ due }: { due: number }) {
  const t = useTexts(TREES)
  return due > 0 && <div className="lb-due"><b>{t.review}</b><p>{t.due(due)}</p><Button look="btn" onClick={() => go({ v: 'review' })}>{t.startReview}</Button></div>
}

/** Everything that was explained: a list to look through and to keep in order, the covers of each project, or one map. */
export function TreesPage() {
  const t = useTexts(TREES), common = useTexts(COMMON), s = useStore(trees), { quiz, library, claude, cursor } = useSettings(), { chats, whole } = useStore(list), here = useHost(),
    field = useRef<HTMLInputElement>(null)
  useEffect(() => { void read() }, [])
  const names = { pasted: common.pasted, none: common.noProject, lessons: t.lessons, untitled: common.untitled }, rows = s.rows ?? [],
    shown = [...pastedChats(), ...chats].filter((c) => (c.source === 'cursor' ? cursor : c.source === 'claude' ? claude : true))
  const none = untold(shown, rows), any = rows.some((x) => x.told) || none.length > 0, due = quiz ? dueOf(rows) : 0, waits = rows.reduce((a, x) => a + marked(x).length, 0) + due
  const view: View = !any || s.only === 'back' || (library !== 'map' && library !== 'shelves') ? 'list' : library, words = wordsOf(s.q)
  const backs: [Only, string][] = waits ? [['back', `${t.back} ${waits}`]] : []
  const filters: [Only, string][] = view === 'list' ? [['all', t.all], ['told', t.f_told], ['short', t.f_short], ['lesson', t.lessons], ['map', t.f_map], ...backs]
    : [['all', t.all], ['talks', t.talks], ['told', t.told], ['lessons', t.lessons], ...backs]
  const only: Only = filters.some(([x]) => x === s.only) ? s.only : 'all', rest = only === 'told' || only === 'lessons' ? [] : none,
    mine = only === 'all' ? rows : rows.filter((x) => !!x.chat === (only !== 'lessons'))
  return (
    <section className={view === 'map' ? 'page all' : 'page'} id="treesView">
      <div className="pg-top">
        <h1 className="pg-h">{common.trees}</h1>
        <input className="fld" id="trQ" ref={field} autoComplete="off" placeholder={t.search} aria-label={t.search} value={s.q} onChange={(e) => patch({ q: e.target.value })} /><Mic field={field} />
        {any && <Choice label={t.look} now={view} options={[['list', t.list], ['shelves', t.shelves], ['map', t.map]]} onChoose={(v) => { choose('library', v); patch({ only: 'all' }) }} />}
      </div>
      {(any || rows.length > 0) && <div className="lb-kinds"><Choice label={common.show} now={only} options={filters} onChoose={(v) => patch({ only: v })} /></div>}
      {only === 'back' && <Due due={due} />}
      {!s.rows ? null : view === 'map' ? <Everything rows={mine} rest={rest} words={words} names={names} />
        : view === 'shelves' ? <Shelves s={{ ...s, only }} rows={rows} rest={rest} words={words} names={names} />
          : <Library items={itemsOf(rows, s.projects, names)} only={only as Kind | 'all' | 'back'} words={words} from={s.from} order={s.order} looking={!!here?.local && !whole && !chats.length}
              onFrom={(from) => patch({ from })} onOrder={(order) => patch({ order })} />}
    </section>
  )
}
/** How much waits for a second look, for the rail. */
export const useWaits = (): number => {
  const { rows } = useStore(trees), { quiz } = useSettings()
  useEffect(() => { void read() }, [])
  return (rows ?? []).reduce((a, x) => a + marked(x).length, 0) + (quiz ? dueOf(rows ?? []) : 0)
}
