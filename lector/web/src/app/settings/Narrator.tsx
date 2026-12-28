import { useEffect, useState } from 'react'
import { useHost } from '../../shared/api'
import { choose, RATES, useSettings } from '../../shared/settings/settings'
import { useTexts } from '../../shared/texts'
import { Choice, IconButton, Switch } from '../../shared/ui/controls'
import { Row } from '../../shared/ui/Row'
import { hasVoice, sample, voicesFor } from '../../shared/voice'
import { Turn } from './Explaining'
import { SETS } from './texts'

const MINE = ['buttery', 'airy', 'glassy', 'rounded'] // the voices of Claude
/** Who reads aloud, how fast, and the words under the slides. */
export function Narrator() {
  const t = useTexts(SETS), { lang, voice, sound, rate, capk } = useSettings(), here = useHost(), [open, setOpen] = useState(false), [, count] = useState(0)
  useEffect(() => { // the browser tells its voices a moment after the page is there
    const it = window.speechSynthesis as SpeechSynthesis | undefined, heard = () => count((n) => n + 1)
    it?.addEventListener('voiceschanged', heard)
    return () => it?.removeEventListener('voiceschanged', heard)
  }, [])
  const list = here?.tts ? MINE.map((v) => [v, v[0].toUpperCase() + v.slice(1)]) : voicesFor(lang).map((v) => [v.voiceURI, v.name.replace(/\s*-\s*(Polish|English).*$/, '')]), kept = list.some(([v]) => v === voice[lang]) ? voice[lang] : ''
  return (
    <section className="st-sec">
      <h2>{t.sNar}</h2>
      <Row title={t.sVoice} about={hasVoice(lang) ? t.sVoiceD : t.sVoiceNone}>
        <div className="st-ctl">
          <select id="voice" aria-label={t.sVoice} value={kept} disabled={!list.length} onChange={(e) => choose('voice', { ...voice, [lang]: e.target.value })}><option value="">{here?.tts ? t.voiceMine : t.voiceAuto}</option>{list.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select>
          <IconButton icon="play" label={t.hear} onClick={() => void sample(t.hearText)} /><Switch label={t.sVoice} on={sound} onChange={(v) => choose('sound', v)} />
        </div>
      </Row>
      {!open ? <Row title={t.sNarMore} about={t.sNarMoreD}><button type="button" className="sm" aria-expanded={false} onClick={() => setOpen(true)}>{t.details}</button></Row> : <>
        <Row title={t.sRate} about={t.sRateD} wide><Choice label={t.sRate} now={String(rate)} options={RATES.map((r): [string, string] => [String(r), `${String(r).replace('.', lang === 'pl' ? ',' : '.')}×`])} onChoose={(v) => choose('rate', Number(v))} /></Row>
        <Turn name="cc" title={t.sCc} about={t.sCcD} />
        <Row title={t.sCapk} about={t.sCapkD} wide><Choice label={t.sCapk} now={String(capk)} options={[['0.85', t.capS], ['1', t.capM], ['1.25', t.capL], ['1.6', t.capXL]]} onChoose={(v) => choose('capk', Number(v))} /></Row>
        <Turn name="auto" title={t.sAuto} about={t.sAutoD} />
      </>}
    </section>
  )
}
