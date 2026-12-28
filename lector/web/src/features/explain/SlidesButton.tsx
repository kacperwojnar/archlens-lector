import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { Icon } from '../../shared/ui/Icon'
import { talk, type Turn } from '../conversations'
import { news } from './cards/nodes'
import { hasSlides, makeSlides } from './slides'
import { session } from './session'
import { SLIDES } from './slides-texts'

/** Beside the name of the conversation: all of it as slides. */
export function SlidesButton() {
  const t = useTexts(SLIDES), { turns } = useStore(talk)
  if (!turns.length) return null
  return <button type="button" className="sm" id="tkSlidesB" title={t.whole} aria-label={t.whole} onClick={() => makeSlides({ whole: true })}><Icon name="play" /><span>{t.slides}</span></button>
}
/** Under a reply. */
export function ReplySlides({ turn }: { turn: Turn }) {
  const t = useTexts(SLIDES), s = useStore(session)
  useStore(news)
  const there = !!s && hasSlides(s, { turn })
  return <button type="button" className={there ? 'sm tk-slides on' : 'sm tk-slides'} title={there ? t.open : t.make} onClick={() => makeSlides({ turn })}><Icon name="play" />{t.slides}</button>
}
