import { settings, useSettings, type Lang } from '../settings/settings'

/* Every text is there in Polish and in English. A feature keeps its own table beside itself:
     const TEXTS = texts({ hello: 'Dzień dobry' }, { hello: 'Good morning' })
     const t = useTexts(TEXTS); t.hello
   The Polish table says which texts there are; the compiler refuses an English one that lacks any of them. */
type Text = string | string[] | Record<string, string[]> | ((...args: never[]) => string)
type Same<T> = { [K in keyof T]: T[K] extends (...args: infer A) => string ? (...args: A) => string : T[K] extends string ? string : T[K] }
export type Table<T> = Record<Lang, Same<T>>

export const texts = <T extends Record<string, Text>>(pl: T, en: Same<T>): Table<T> => ({ pl: pl as unknown as Same<T>, en })

export const useTexts = <T>(table: Table<T>): Same<T> => table[useSettings().lang]
export const textsNow = <T>(table: Table<T>): Same<T> => table[settings.get().lang]

/** "2 rozmowy", "5 rozmów": the three forms that Polish has for a number. */
export function plural(n: number, one: string, few: string, many: string): string {
  const last = n % 10, two = n % 100
  return `${n} ${n === 1 ? one : last > 1 && last < 5 && (two < 12 || two > 14) ? few : many}`
}
