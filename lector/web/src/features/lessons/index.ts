import { answerFor, lessons } from '../../shared/lesson/ports'
import { place } from '../../shared/navigation'
import { closeBubble } from '../../shared/bubble/quick'
import { codeLesson, lessonOn } from './make'
import { onRated } from './coach'
import { hold, playFrom, saveIfWhole } from './player'
import { settings } from '../../shared/settings/settings'
import { openLesson } from './actions'
import { play } from './state'
import { slidesFrom } from './prepare'

export { LessonPage } from './LessonPage'
export { ReviewPage } from './Review'
export { openLesson, openSample, removeLesson } from './actions'
export { onKept } from './keep'
export { sentLesson } from './make'
export { growing, job } from './state'

/** Whoever wants slides gets them here; and nobody is read to from a page that is not open. */
export function followLessons(): void {
  answerFor(lessons, { fromMaterial: slidesFrom, open: openLesson, code: codeLesson, topic: lessonOn })
  onRated(saveIfWhole)
  let { sound } = settings.get()
  /* the voice was switched off in the middle of a sentence: the words go on without it */
  settings.subscribe(() => {
    const was = sound, { playing, phase, slide, line } = play.get()
    ;({ sound } = settings.get())
    if (was && !sound && playing && phase === 'speak') void playFrom(slide, Math.max(0, line))
  })
  place.subscribe(() => { if (place.get()?.v !== 'slides') { hold(); closeBubble() } })
}
