/** Whether the words of the narrator stand on the screen: when somebody wants them, and always when nobody reads them aloud. The voice alone is
 *  enough only for a lesson in the language of the page. */
export const wordsShow = (o: { chosen: boolean; sound: boolean; lesson: string; page: string; voice: boolean }): boolean =>
  o.chosen || !o.sound || o.lesson !== o.page || !o.voice
