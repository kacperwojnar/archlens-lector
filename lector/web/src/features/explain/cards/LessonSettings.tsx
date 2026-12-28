import { dw } from 'lector:forms'
import { BR, br, brFields, brKnow } from 'lector:texts'
import { choose, useSettings } from '../../../shared/settings/settings'
import { useTexts } from '../../../shared/texts'
import { Choice, Switch } from '../../../shared/ui/controls'
import { Row } from '../../../shared/ui/Row'
import { CARDS } from './texts'

/** For whom lessons are, field by field, and whether somebody is asked before one. */
export function LessonSettings() {
  const now = useSettings(), t = useTexts(CARDS), fields = Object.entries(brFields()), who = BR.who.includes(String(now.who)) ? String(now.who) : '', levels = BR.who.map((d): [string, string] => [d, dw(d)])
  const forget = (name: string) => choose('fields', Object.fromEntries(fields.filter(([k]) => k !== name)))
  return (
    <section className="st-sec">
      <h2>{t.lessons}</h2>
      <Row title={br('sWho')} about={br('sWhoD')} wide><Choice label={br('sWho')} now={who} options={[['', br('sAuto')], ...levels]} onChoose={(v) => choose('who', v)} /></Row>
      {fields.length > 0 && (
        <Row title={br('sFields')} about={br('sFieldsD')} wide>
          <div className="br-fs">{fields.map(([name, x]) => (
            <div key={name}><b>{name}</b><Choice label={name} now={x.who ?? ''} options={levels} onChoose={(d) => brKnow(name, { who: d, by: true })} /><button type="button" className="tk-link" onClick={() => forget(name)}>{br('forget')}</button></div>
          ))}</div>
        </Row>
      )}
      <Row title={br('sBefore')} about={br('sBeforeD')}><Switch label={br('sBefore')} on={now.before !== false} onChange={(v) => choose('before', v)} /></Row>
    </section>
  )
}
