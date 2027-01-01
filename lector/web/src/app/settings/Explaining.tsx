import { useEffect, useRef, useState } from 'react'
import { Kit, Press, type Marks } from '../../shared/engines'
import { useHost } from '../../shared/api'
import { useLook } from '../../shared/settings/look'
import { choose, useSettings, type Settings } from '../../shared/settings/settings'
import { useTexts } from '../../shared/texts'
import { Choice, Switch } from '../../shared/ui/controls'
import { Figure } from '../../shared/ui/FigureBox'
import { Row } from '../../shared/ui/Row'
import { note } from '../../shared/ui/toast'
import { LessonSettings, marksOf, moreTools, onePage, WayPick } from '../../features/explain'
import { SETS } from './texts'

type Name = keyof Settings & string
/** A row with a switch for one setting. */
export function Turn({ name, title, about }: { name: Name; title: string; about: string }) {
  const now = useSettings()[name]
  return <Row title={title} about={about}><Switch label={title} on={!!now} onChange={(v) => choose(name, v as never)} /></Row>
}
/** The tools of the short answers. Folded, because the choice is the model's; what is switched off is not even named to it. */
function Tools() {
  const t = useTexts(SETS), { lang, toolsOff } = useSettings(), [open, setOpen] = useState(false), all = [...Kit.NAMES, ...Object.keys(moreTools())],
    off = Array.isArray(toolsOff) ? toolsOff.map(String) : []
  const turn = (n: string) => { const next = off.includes(n) ? off.filter((x) => x !== n) : [...off,
    n]; if (all.length - next.length < 8) note(t.toolsMin); else choose('toolsOff', next) }
  return (
    <Row title={t.sTools(all.length - off.length)} about={t.sToolsD} wide>
      <div className="dk-pick">
        {open && <div className="dk-ways nr-tools">{all.map((n) => <button key={n} type="button" className="dk-a" aria-pressed={!off.includes(n)} onClick={() => turn(n)}>{Kit.title(n, lang)}</button>)}</div>}
        <button type="button" className="tk-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t.less1 : t.details}</button>
      </div>
    </Row>
  )
}
const SIZES = ['short', 'mid', 'long'] as const
/** How the longer explanations are told, and how much stands in them. */
export function Explaining() {
  const t = useTexts(SETS), { wide, amount, cards, long: big } = useSettings(), lesson = big === 'lesson', long = wide === 'cards' ? 'cards' : 'learn', named = (k: string) => t[k as 'answer_auto'],
    size = SIZES.find((x) => x === amount) ?? 'mid'
  return (
    <section className="st-sec">
      <Row title={t.sView} about={cards ? t.sView_cards : t.sView_page} wide><Choice label={t.sView} now={cards ? 'cards' : 'page'} options={[['page', t.long_page], ['cards', t.view_cards]]} onChoose={(v) => choose('cards', v === 'cards')} /></Row>
      <Row title={t.sAmount} about={t[`amount_${size}D`]} wide><Choice label={t.sAmount} now={size} options={SIZES.map((k): [typeof k, string] => [k, t[`amount_${k}`]])} onChoose={(v) => choose('amount', v)} /></Row>
      <Row title={t.wayH} about={t.howMore} wide><WayPick label={t.wayH} /></Row>
      {onePage()
        ? <Row title={t.sWide} about={lesson ? t.sLong_lesson : t.sLong_page} wide><Choice label={t.sWide} now={lesson ? 'lesson' : 'page'} options={[['page', t.long_page], ['lesson', t.wide_learn]]} onChoose={(v) => choose('long', v)} /></Row>
        : <Row title={t.sWide} about={named(`sWide_${long}`)} wide><Choice label={t.sWide} now={long} options={['learn', 'cards'].map((k): [string, string] => [k,
          named(`wide_${k}`)])} onChoose={(v) => choose('wide', v)} /></Row>}
      <LessonSettings />
    </section>
  )
}
/** What the model has learned from its own pictures. It marks them by itself; here one can read that, and have it forgotten. */
function Learned() {
  const t = useTexts(SETS), on = useSettings().freehand === true, here = useHost(), [now, setNow] = useState<Marks | null>(null)
  useEffect(() => {
    let there = true
    if (on) void marksOf(here ?? undefined)?.get().then((m) => { if (there) setNow(m) }).catch(() => {})
    return () => { there = false }
  }, [on, here])
  const forget = () => void marksOf(here ?? undefined)?.put({ forget: true }).then(setNow).catch(() => note(t.sForgetNo))
  if (!on || !now?.rows.length) return null
  return (
    <Row title={t.sLearned} about={t.sLearnedD(now.rows.length)} wide>
      <div className="dk-pick">
        {now.rules.length > 0 && <ul id="stLearned">{now.rules.map((r) => <li key={r.rule}>{r.say || r.rule}</li>)}</ul>}
        <button type="button" className="tk-link" onClick={forget}>{t.sForget}</button>
      </div>
    </Row>
  )
}
/** The answers right under a message, and what they are drawn with. */
export function ShortAnswers() {
  const t = useTexts(SETS), { answer, memo } = useSettings(), here = useHost(), short = String(answer || 'auto'), named = (k: string) => t[k as 'answer_auto']
  return (
    <section className="st-sec">
      <Row title={t.sAnswer} about={named(`sAnswer_${short}`)} wide><Choice label={t.sAnswer} now={short} options={['auto', 'text', 'tools'].map((k): [string, string] => [k,
        named(`answer_${k}`)])} onChoose={(v) => choose('answer', v)} /></Row>
      <Tools />
      <Turn name="draw" title={t.sPic} about={t.sPicD} /><Turn name="freehand" title={t.sFree} about={t.sFreeD} /><Learned /><Turn name="web" title={t.sWeb} about={t.sWebD} />
      <Row title={t.sMemo} about={t.sMemoD} wide>
        <Choice label={t.sMemo} now={String(memo)} options={['auto', 'scene', 'places', 'word', 'story', 'groups'].map((k): [string, string] => [k,
          named(`memo_${k}`)])} onChoose={(v) => choose('memo', v)} />
      </Row>
      {here?.local && <Turn name="selfShot" title={t.sSelf} about={t.sSelfD} />}
    </section>
  )
}

const WORLDS = [['opera', 'key'], ['port', 'shoal'], ['rail', 'page'], ['shop', 'hourglass'], ['stadium', 'gateway'], ['market', 'scales']] as const
/** What the imagination gets, with a scene that shows what the choice does. */
export function Imagination() {
  const t = useTexts(SETS), now = useSettings(), field = useRef<HTMLInputElement>(null), [last, setLast] = useState<string>('opera'),
    print = useLook() === 'kolaz'
  const mine = Array.isArray(now.worlds) ? now.worlds.map(String) : [], place = String(now.place), real = String(now.real), ink = Press.SETS[1][0]
  const known = WORLDS.map((w) => w[0]) as string[], name = (w: string) => (t.worlds as Record<string, string[]>)[w]?.[0] ?? w, [, where, title, says,
    truth] = (t.worlds as Record<string, string[]>)[last] ?? t.worlds.opera, figure = WORLDS.find((w) => w[0] === last)?.[1] ?? 'key'
  const turn = (w: string) => { const on = mine.includes(w); if (!on && known.includes(w)) setLast(w); choose('worlds', on ? mine.filter((x) => x !== w) : [...mine, w]) }
  const add = (e: React.FormEvent) => { e.preventDefault(); const w = field.current?.value.trim(); if (!w || mine.includes(w)) return; choose('worlds', [...mine,
    w].slice(-12)); field.current!.value = '' }
  return (
    <section className="st-sec">
      <div className="st-two">
        <div>
          <Row title={t.sPlace} about={t.sPlaceD} wide><Choice label={t.sPlace} now={place} options={[['talk', t.sPlaceTalk], ['project', t.sPlaceProject], ['new',
            t.sPlaceNew]]} onChoose={(v) => choose('place', v)} /></Row>
          <Row title={t.sWorlds} about={t.sWorldsD} wide>
            <div className="st-chips">
              {[...known, ...mine.filter((w) => !known.includes(w))].map((w) => <button key={w} type="button" className={mine.includes(w) ? 'chip on' : 'chip'} aria-pressed={mine.includes(w)} onClick={() => turn(w)}>{name(w)}</button>)}
              <form className="st-own" onSubmit={add}><input className="fld" ref={field} maxLength={60} placeholder={t.ownWorld} aria-label={t.ownWorld} /><button className="sm dash">{t.add}</button></form>
            </div>
          </Row>
          <Row title={t.sReal} about={t.sRealD} wide><Choice label={t.sReal} now={real} options={[['world', t.sRealWorld], ['names', t.sRealNames], ['code',
            t.sRealCode]]} onChoose={(v) => choose('real', v)} /></Row>
        </div>
        <div className="st-see shown" aria-label={t.preview} style={print ? { background: `${ink} url(${Press.tile(ink)}) 0 0/170px` } : undefined}>
          <Figure name={figure} size={176} />
          <div className="wo-sheet">
            <p className="st-where">{t[`place_${place}` as 'place_talk']} {where}</p><h3>{title}</h3><p className="st-say">{says}</p>
            {real !== 'world' && <p className="st-real"><strong>{t.really}: </strong>{truth}</p>}{real === 'code' && <p className="wo-loc on">billing/gateway.py · PaymentGateway.refund</p>}
          </div>
        </div>
      </div>
    </section>
  )
}
