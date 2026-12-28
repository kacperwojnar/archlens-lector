import { Fresh } from 'archlens:fresh'
import { useHost } from '../../shared/api'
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
import { Explaining, Imagination, Turn } from './Explaining'
import { Model } from './Model'
import { Narrator } from './Narrator'
import { SETS } from './texts'
import { version } from './version'
import './settings.css'

function Bell() {
  const t = useTexts(SETS), { bell } = useSettings(), never = !('Notification' in window) || Notification.permission === 'denied', may = !never && Notification.permission === 'granted'
  const turn = async (on: boolean) => { const ok = !on || may || (await Notification.requestPermission().catch(() => '')) === 'granted'; choose('bell', on && ok) }
  return <Row title={t.sBell} about={never ? t.sBellNo : t.sBellD}><Switch label={t.sBell} on={!!bell && may} disabled={never} onChange={(v) => void turn(v)} /></Row>
}
function Talks() {
  const t = useTexts(SETS), app = useTexts(APP), common = useTexts(COMMON), now = useSettings(), here = useHost(), { cloud } = useStore(list)
  return (
    <section className="st-sec">
      <h2>{common.talks}</h2>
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
  const t = useTexts(SETS), app = useTexts(APP), { lang } = useSettings(), now = useLook(), looks: [Look, string][] = [['kolaz', 'Collage'], ['grafit', app.look_grafit], ['current', app.look_current]]
  if (now === 'porcelana' || now === 'tusze') looks.push([now, app[`look_${now}`]]) // only for who has it already
  return (
    <section className="st-sec">
      <h2>{app.lookAndLang}</h2>
      <Row title={app.lang} about={app.langAbout}><Choice label={app.lang} now={lang} options={[['pl', 'Polski'], ['en', 'English']]} onChoose={(v) => choose('lang', v)} /></Row>
      <Row title={app.look} about={app.lookAbout} wide><Choice label={app.look} now={now} options={looks} onChoose={(v) => { chooseLook(v); void shareLook(v) }} /></Row>
      <Row title={t.sDraw} about={t.sDrawD}><Button onClick={() => go({ v: 'patterns' })}>{t.sDrawB}</Button></Row>
    </section>
  )
}
/** Which version runs, and the way to the newest one. */
function Version() {
  const t = useTexts(SETS), n = useStore(version), name = Fresh.button()
  if (!Fresh.state()) return null
  return <section className="st-sec" data-n={n}><h2>{t.version}</h2><div id="verRow"><Row title={t.both} about={Fresh.text()} wide={!!Fresh.trouble}>{name && <Button look="btn" onClick={() => void Fresh.act()}>{name}</Button>}</Row></div></section>
}

export function SettingsPage() {
  const common = useTexts(COMMON)
  return (
    <section className="page" id="setsView">
      <h1 className="pg-h">{common.settings}</h1>
      <Explaining /><Imagination />
      <div className="st-two even"><div><Narrator /><Talks /></div><div><Model /><LookAndLanguage /><Version /></div></div>
    </section>
  )
}
