import { useEffect, useRef, type ReactNode } from 'react'
import { Fresh } from 'archlens:fresh'
import { useHost } from '../../shared/api'
import { Guide } from '../../shared/engines'
import { shareLook } from '../../shared/api/common-settings'
import { go } from '../../shared/navigation'
import { chooseLook, useLook, type Look } from '../../shared/settings/look'
import { choose, useSettings } from '../../shared/settings/settings'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { Button, Choice, Switch } from '../../shared/ui/controls'
import { Row } from '../../shared/ui/Row'
import { cloudSays, list } from '../../features/conversations'
import { APP } from '../texts'
import { Explaining, Imagination, ShortAnswers, Turn } from './Explaining'
import { Model } from './Model'
import { Narrator } from './Narrator'
import { SETS } from './texts'
import { version } from './version'
import { Words } from './Words'
import './settings.css'

function Bell() {
  const t = useTexts(SETS), { bell } = useSettings(), never = !('Notification' in window) || Notification.permission === 'denied', may = !never && Notification.permission === 'granted'
  const turn = async (on: boolean) => { const ok = !on || may || (await Notification.requestPermission().catch(() => '')) === 'granted'; choose('bell', on && ok) }
  return <Row title={t.sBell} about={never ? t.sBellNo : t.sBellD}><Switch label={t.sBell} on={!!bell && may} disabled={never} onChange={(v) => void turn(v)} /></Row>
}
function Talks() {
  const t = useTexts(SETS), app = useTexts(APP), now = useSettings(), here = useHost(), { cloud } = useStore(list)
  return (
    <section className="st-sec">
      {here?.local && <>
        <Turn name="follow" title={app.follow} about={app.followAbout} /><Turn name="gist" title={t.sGist} about={t.sGistD} /><Bell />
        <Row title={app.talks} about={app.talksAbout}>
          <div className="st-src">
            <span>Claude Code <Switch label="Claude Code" on={now.claude} onChange={(v) => choose('claude', v)} /></span><span>Cursor <Switch label="Cursor" on={now.cursor} onChange={(v) => choose('cursor', v)} /></span>
          </div>
        </Row>
        {cloud?.can && <Row title={t.sFull} about={cloud.ever ? cloudSays(cloud) : t.clMiss}><Button onClick={() => go({ v: 'full' })}>{cloud.ever ? t.sFullS : t.sFullB}</Button></Row>}
        {cloud?.can && cloud.ever && <Turn name="near" title={t.sNear} about={t.sNearD} />}
      </>}
      <Turn name="quiz" title={t.sQuiz} about={t.sQuizD} />
    </section>
  )
}
function LookAndLanguage() {
  const t = useTexts(SETS), app = useTexts(APP), { lang, theme } = useSettings(), now = useLook(), looks: [Look, string][] = [['kolaz', 'Collage'], ['grafit', app.look_grafit], ['current', app.look_current]]
  if (now === 'porcelana' || now === 'tusze') looks.push([now, app[`look_${now}`]]) // only for who has it already
  return (
    <section className="st-sec">
      <Row title={app.lang} about={app.langAbout}><Choice label={app.lang} now={lang} options={[['pl', 'Polski'], ['en', 'English']]} onChoose={(v) => choose('lang', v)} /></Row>
      <Row title={t.sTheme} about={t.sThemeD}><Choice label={t.sTheme} now={String(theme)} options={[['auto', t.themeAuto], ['light', t.themeLight], ['dark', t.themeDark]]} onChoose={(v) => choose('theme', v)} /></Row>
      <Row title={app.look} about={app.lookAbout} wide><Choice label={app.look} now={now} options={looks} onChoose={(v) => { chooseLook(v); void shareLook(v) }} /></Row>
      <Row title={t.sDraw} about={t.sDrawD}><Button onClick={() => go({ v: 'patterns' })}>{t.sDrawB}</Button></Row>
    </section>
  )
}
/** Which version runs, and the way to the newest one. */
function Version() {
  const t = useTexts(SETS), n = useStore(version), name = Fresh.button()
  if (!Fresh.state()) return null
  return <section className="st-sec" data-n={n}><div id="verRow"><Row title={t.both} about={Fresh.text()} wide={!!Fresh.trouble}>{name && <Button look="btn" onClick={() => void Fresh.act()}>{name}</Button>}</Row></div></section>
}

const PARTS = ['explain', 'words', 'short', 'imagine', 'voice', 'talks', 'model', 'look', 'version'] as const
type Part = (typeof PARTS)[number]
const BODY: Record<Part, () => ReactNode> = {
  explain: Explaining, words: Words, short: ShortAnswers, imagine: Imagination, voice: Narrator, talks: Talks, model: Model, look: LookAndLanguage, version: Version,
}

/** The settings, one matter at a time. The place remembers which one, so that another page can lead right to it. */
export function SettingsPage({ part }: { part: string }) {
  const t = useTexts(SETS), app = useTexts(APP), common = useTexts(COMMON), { lang } = useSettings(), box = useRef<HTMLElement>(null)
  useStore(version)
  const names: Record<Part, string> = {
    explain: t.sTellH, words: Guide.ui(lang).h, short: t.pShort, imagine: t.sImag, voice: t.pVoice, talks: common.talks, model: t.pModel, look: app.lookAndLang, version: t.version,
  }
  const shown = PARTS.filter((x) => x !== 'version' || Fresh.state()), at = shown.find((x) => x === part) ?? 'explain', Body = BODY[at]
  useEffect(() => { box.current?.querySelector('.st-menu [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [at])
  return (
    <section className="page st" id="setsView" ref={box}>
      <div className="st-side"><h1 className="pg-h">{common.settings}</h1><nav className="st-menu" aria-label={common.settings}>
        {shown.map((x) => <button key={x} type="button" aria-current={x === at ? 'page' : undefined} className={x === 'version' && Fresh.due() ? 'due' : undefined} onClick={() => go({ v: 'sets', d: x }, true)}>{names[x]}</button>)}
      </nav></div>
      <div className="st-body" key={at}><h2>{names[at]}</h2><p>{t[`about_${at}`]}</p><Body /></div>
    </section>
  )
}
