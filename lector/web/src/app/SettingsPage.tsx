import type { ReactNode } from 'react'
import { useHost } from '../shared/api'
import { shareLook } from '../shared/api/common-settings'
import { openOld } from '../shared/navigation'
import { chooseLook, useLook, type Look } from '../shared/settings/look'
import { choose, useSettings } from '../shared/settings/settings'
import { useTexts } from '../shared/texts'
import { COMMON } from '../shared/texts/common'
import { Button, Choice, Switch } from '../shared/ui/controls'
import { APP } from './texts'

function Row({ title, about, wide, children }: { title: string; about: string; wide?: boolean; children?: ReactNode }) {
  return <div className={wide ? 'st-row tall' : 'st-row'}><div><h3>{title}</h3><p>{about}</p></div>{children}</div>
}

function LookRow() {
  const t = useTexts(APP), now = useLook()
  const looks: [Look, string][] = [['kolaz', 'Collage'], ['grafit', t.look_grafit], ['current', t.look_current]]
  if (now === 'porcelana' || now === 'tusze') looks.push([now, t[`look_${now}`]]) // only for who has it already
  return (
    <Row title={t.look} about={t.lookAbout} wide>
      <Choice label={t.look} now={now} options={looks} onChoose={(v) => { chooseLook(v); void shareLook(v) }} />
    </Row>
  )
}

export function SettingsPage() {
  const t = useTexts(APP), common = useTexts(COMMON), now = useSettings(), here = useHost()
  const state = (p: 'claude' | 'cursor') => (here?.ready(p) ? t.on : t.off)
  const accounts = here?.local ? `Claude: ${state('claude')}. Cursor: ${state('cursor')}.` : here?.mode === 'claude' ? t.byClaude : t.noModel
  return (
    <section className="page narrow" id="setsView">
      <h1 className="pg-h">{common.settings}</h1>
      <section className="st-sec">
        <h2>{t.lookAndLang}</h2>
        <Row title={t.lang} about={t.langAbout}>
          <Choice label={t.lang} now={now.lang} options={[['pl', 'Polski'], ['en', 'English']]} onChoose={(v) => choose('lang', v)} />
        </Row>
        <LookRow />
        <Row title={t.voice} about={t.voiceAbout}><Switch label={t.voice} on={now.sound} onChange={(v) => choose('sound', v)} /></Row>
      </section>
      <section className="st-sec">
        <h2>{t.model}</h2>
        {here?.local && (
          <Row title={t.plan} about={t[`plan_${now.plan}`]} wide>
            <Choice label={t.plan} now={now.plan} options={[['talk', t.planTalk], ['claude', 'Claude'], ['cursor', 'Cursor']]} onChoose={(v) => choose('plan', v)} />
          </Row>
        )}
        <Row title={t.quality} about={t[`quality_${now.quality}`]} wide>
          <Choice label={t.quality} now={now.quality} options={[['fast', t.fast], ['auto', t.auto], ['best', t.best]]} onChoose={(v) => choose('quality', v)} />
        </Row>
        <Row title={t.accounts} about={accounts} />
      </section>
      {here?.local && (
        <section className="st-sec">
          <h2>{common.talks}</h2>
          <Row title={t.talks} about={t.talksAbout}>
            <div className="st-src">
              <span>Claude Code <Switch label="Claude Code" on={now.claude} onChange={(v) => choose('claude', v)} /></span>
              <span>Cursor <Switch label="Cursor" on={now.cursor} onChange={(v) => choose('cursor', v)} /></span>
            </div>
          </Row>
          <Row title={t.follow} about={t.followAbout}><Switch label={t.follow} on={now.follow} onChange={(v) => choose('follow', v)} /></Row>
          <Row title={t.rest} about={t.restAbout}><Button onClick={() => openOld({ v: 'sets' })}>{common.openOld}</Button></Row>
        </section>
      )}
    </section>
  )
}
