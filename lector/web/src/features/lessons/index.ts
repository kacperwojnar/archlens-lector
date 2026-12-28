import { answerFor, lessons } from '../../shared/lesson/ports'
import { place } from '../../shared/navigation'
import { closeBubble } from '../../shared/bubble/quick'
import { codeLesson, lessonOn } from './make'
import { onRated } from './coach'
import { hold, saveIfWhole } from './player'
import { openLesson } from './actions'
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
  place.subscribe(() => { if (place.get()?.v !== 'slides') { hold(); closeBubble() } })
}
