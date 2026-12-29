import { useRef, useState } from 'react'
import { connected, useHost } from '../../shared/api'
import { Guide, type Kept } from '../../shared/engines'
import { choose, settings, useSettings, type Settings } from '../../shared/settings/settings'
import { copyText } from '../../shared/ui/copy'
import { Button } from '../../shared/ui/controls'
import { Row } from '../../shared/ui/Row'
import { note } from '../../shared/ui/toast'
import { Composer, Write } from '../../shared/ui/Write'
import { withoutSecrets } from '../../shared/words'

/* What a model can work out is a text here and no switch (archlens/web/guide.js). Somebody says how they want it, a model puts it where it
   belongs, and everything can be read, changed by hand, undone, and kept under a name. */

/** The switches of this page that a wish may turn too. */
const MORE = {
  amount: { is: 'how much stands in a longer explanation', of: { short: 'little', mid: 'as the matter needs', long: 'much' } },
  cards: { is: 'the form of a longer explanation', of: { true: 'cards, one after another', false: 'one page' } },
  long: { is: 'what "explain" makes of a large matter', of: { page: 'one page', lesson: 'a lesson in chapters' } },
  quiz: { is: 'questions that check whether they remember', of: { true: 'on', false: 'off' } },
  sound: { is: 'the voice that reads', of: { true: 'on', false: 'off' } }, theme: { is: 'light or dark', of: { auto: 'as the system', light: 'light', dark: 'dark' } },
}
const set = (all: Record<string, unknown>) => { for (const [k, v] of Object.entries(all)) choose(k, v as Settings[string]) }

export function Words() {
  const now = useSettings(), t = Guide.ui(now.lang), here = useHost()
  const [busy, setBusy] = useState(false), [done, setDone] = useState<{ say: string; back?: Record<string, unknown> } | null>(null)
  const all = Guide.guides(now), kept = Guide.saved(now), holds = Guide.holds(now)
  const name = useRef<HTMLInputElement>(null), field = useRef<HTMLTextAreaElement>(null)
  const apply = (values: object, say: string) => {
    const { next, back } = Guide.join(settings.get(), values)
    set(next)
    setDone({ say, ...(Object.keys(next).length ? { back } : {}) })
  }
  const say = async (e: React.FormEvent) => {
    e.preventDefault()
    const said = field.current?.value.trim() ?? ''
    if (!said || busy) return
    setBusy(true)
    setDone(null)
    try {
      const sets = settings.get(), got = Guide.read((await (await connected()).ask(withoutSecrets(Guide.ask({ said, sets, lang: sets.lang, more: MORE })), { kind: 'ask' })).text, { more: MORE })
      apply(got?.set ?? {}, got?.say || t.none)
      if (got && field.current) field.current.value = ''
    } catch (err) { note(String((err as Error).message)) } finally { setBusy(false) }
  }
  const keep = (e: React.FormEvent) => {
    e.preventDefault()
    const as = name.current?.value ?? '', next = Guide.keep(settings.get(), as)
    if (!next) return
    choose('saved', next)
    name.current!.value = ''
    setDone({ say: t.kept(next[next.length - 1].n) })
  }
  const drop = (one: Kept) => { const back = { saved: kept }; choose('saved', Guide.drop(now, one.n)); setDone({ say: `${t.drop(one.n)} ✓`, back }) }
  return (
    <section className="st-sec st-words">
      <p className="st-lead">{t.about}</p>
      {here && here.mode !== 'none' && <Composer form="ownSay" field={field} label={t.say} hint={t.sayP} onSend={(e) => void say(e)} send={<button className="btn" disabled={busy}>{busy ? t.busy : t.go}</button>} />}
      {done && <p className="st-done" role="status">{done.say}{done.back && <> <button type="button" className="tk-link" onClick={() => { set(done.back!); setDone(null) }}>{t.undo}</button></>}</p>}
      <Row title={t.wish} about={t.wishD} wide>
        <Write className="st-wish" label={t.wish} hint={t.wishP} lines={3} most={Guide.WISH} text={String(now.wish ?? '')} onDone={(words) => { const w = words.replace(/\s+/g, ' ').trim(); if (w !== now.wish) choose('wish', w) }} />
      </Row>
      {Guide.TOPICS.map((k) => Guide.topic(k, now.lang)).map((x) => (
        <Row key={x.k} title={x.name} about={x.about} wide>
          <Write className="st-own-text" k={x.k} label={x.name} hint={x.hint} lines={2} most={Guide.MOST} text={all[x.k]} onDone={(words) => { if (words.trim() !== all[x.k]) choose('guides', { ...Guide.guides(settings.get()), [x.k]: words.trim() }) }} />
        </Row>
      ))}
      <Row title={t.saved} about={t.savedD} wide>
        <div className="st-chips st-kept">
          {kept.map((x) => (
            <span key={x.n} className="st-set">
              <button type="button" className={x.n === holds ? 'chip on' : 'chip'} aria-pressed={x.n === holds} title={t.use(x.n)} onClick={() => apply(Guide.take(x), t.now(x.n))}>{x.n}</button>
              <button type="button" className="ic" aria-label={t.drop(x.n)} title={t.drop(x.n)} onClick={() => drop(x)}>×</button>
            </span>
          ))}
          <form className="st-own" onSubmit={keep}><input className="fld" ref={name} maxLength={60} placeholder={t.name} aria-label={t.name} /><button className="sm dash">{t.keep}</button></form>
        </div>
        <Button onClick={() => { void copyText(Guide.text(settings.get(), now.lang)); setDone({ say: t.copied }) }}>{t.copy}</Button>
      </Row>
    </section>
  )
}
