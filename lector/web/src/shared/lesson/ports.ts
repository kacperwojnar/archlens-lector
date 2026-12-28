import type { From, Material } from './types'

/* Features do not know each other. A conversation, a day or a project can ask for slides here, and the lessons can lead back; src/main.tsx says who answers. */
export interface CodeWish { source: string; focus?: string; title?: string; mode?: 'line' | 'skim' | 'diff' | ''; projectId?: string }
export interface Lessons {
  /** slides that were made of the same place are opened, unless `again` */
  fromMaterial(o: Material): void
  open(id: string): Promise<boolean>
  code(o: CodeWish): void
  topic(q: string, brief?: object | null): void
}
export interface Origins {
  /** the way back to the explanation, the message or the day that slides were made of */
  back(from: From): void
  message(from: From, n: number): void
  /** gathers the same once more, for new slides */
  again(from: From): Promise<Material | null>
}
const missing = (): never => { throw new Error('src/main.tsx has not said who answers') }
export const lessons: Lessons = { fromMaterial: missing, open: missing, code: missing, topic: missing }
export const origins: Origins = { back: missing, message: missing, again: missing }
export const answerFor = <T extends object>(port: T, by: T): void => { Object.assign(port, by) }
