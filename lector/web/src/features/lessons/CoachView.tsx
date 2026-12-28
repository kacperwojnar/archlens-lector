import { useEffect, useRef, useState, type FormEvent } from 'react'
import { speakInto } from '../../shared/dictation'
import { useKeys } from '../../shared/keys'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { Mic } from '../../shared/ui/Mic'
import { asked, bet, check, goOn, reply, showAnswer, type Asked } from './coach'
import { COACH } from './coach-texts'

const GRADES = [1, 2, 3, 4] as const
const HINT: Record<string, number> = { correct: 3, partial: 2, wrong: 1 }

function Window({ it }: { it: Asked }) {
  const t = useTexts(COACH), field = useRef<HTMLInputElement>(null), box = useRef<HTMLElement>(null), [sure, setSure] = useState('think')
  const { mode, result } = it, rates = !!result && (mode === 'check' || mode === 'review'), hint = HINT[result?.verdict ?? ''] ?? 0, said = () => field.current?.value ?? ''
  const rate = (g: number) => reply({ action: 'done', rating: g, answer: said() })
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }) }, [result])
  useKeys((e) => {
    if (mode === 'bet' && !result && /^[1-4]$/.test(e.key) && it.options?.[Number(e.key) - 1]) { bet(Number(e.key) - 1, sure); return true }
    if (rates && /^[1-4]$/.test(e.key)) { rate(Number(e.key)); return true }
    if (e.key === ' ' || e.key === 'Enter') {
      if ((e.target as Element).closest('button')) return false
      if (rates) rate(hint || 3); else if (result) goOn(said()); else field.current?.focus()
      return true
    }
    if (e.key.toLowerCase() === 'm' && field.current) { speakInto(field.current, { lang: it.tree.lang }); return true }
    if (e.key === 'Escape') { reply({ action: 'skip' }); return true }
    return false
  })
  const send = (e: FormEvent) => { e.preventDefault(); if (!result) void check(said()) }
  return (
    <section className="coach" id="coach" aria-live="polite" ref={box}>
      <p className="ck" id="ckKind">{it.kind ?? t[`k_${mode}`]}</p><h2 id="ckQ">{it.q}</h2>
      {mode === 'bet' ? <>
        <div className="ckrow" id="ckBet"><span>{t.sureQ}</span>
          <select id="ckConf" value={sure} aria-label={t.sureQ} onChange={(e) => setSure(e.target.value)}><option value="sure">{t.sure}</option><option value="think">{t.think}</option><option value="guess">{t.guessing}</option></select>
        </div>
        <div className="ckopts" id="ckOpts">
          {it.options?.map((o, i) => <button key={o} type="button" disabled={!!result} className={`sm${result && i === it.right ? ' right' : ''}${result && i === it.picked && i !== it.right ? ' wrongp' : ''}`} onClick={() => bet(i, sure)}>{i + 1}. {o}</button>)}
        </div>
      </> : (
        <form className="ckrow" id="ckForm" onSubmit={send}>
          <input id="ckA" ref={field} autoComplete="off" placeholder={mode === 'guess' ? t.guess : t.answer} aria-label={mode === 'guess' ? t.guess : t.answer} />
          <Mic field={field} id="ckMic" label={t.speak} lang={it.tree.lang} />
          <button className="btn" id="ckCheck" disabled={it.busy || !!result}>{it.busy ? t.checking : mode === 'guess' ? t.done : mode === 'explain' ? t.feedback : t.check}</button>
          {mode !== 'guess' && mode !== 'explain' && !result && <button type="button" className="sm" id="ckShow" onClick={showAnswer}>{t.show}</button>}
          <button type="button" className="sm" id="ckSkip" onClick={() => reply({ action: 'skip' })}>{mode === 'review' ? t.skipNow : t.skip}</button>
        </form>
      )}
      {result && (
        <div id="ckRes">
          {result.verdict && <p className={`ckv ${result.verdict}`} id="ckVerdict">{t[result.verdict]}</p>}
          {result.says && <p id="ckFb">{result.says}</p>}
          {it.a && <p className="ckans" id="ckModel">{mode === 'bet' ? t.right(it.a) : t.model(it.a)}</p>}
          {rates && <div className="ckrow" id="ckRate"><span>{t.howWell}</span>{GRADES.map((g) => <button key={g} type="button" className={g === hint ? 'sm sug' : 'sm'} onClick={() => rate(g)}>{t[`r${g}`]}</button>)}</div>}
          <div className="ckrow">
            {!rates && <button type="button" className="btn" id="ckNext" onClick={() => goOn(said())}>{t.goOn}</button>}
            {mode === 'review' && <button type="button" className="sm" id="ckOpen" onClick={() => reply({ action: 'open' })}>{t.openSlide}</button>}
          </div>
        </div>
      )}
    </section>
  )
}
export function CoachView() { const it = useStore(asked); return it && <Window key={it.q + it.mode} it={it} /> }
