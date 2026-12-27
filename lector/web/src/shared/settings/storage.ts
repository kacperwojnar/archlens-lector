/* What this browser keeps. The names and the forms are those of the old page: both read and write the same keys. */
const PREFIX = 'lector.v1.'

export const keyOf = (name: string): string => PREFIX + name

/** What lies under the name; `other` when there is nothing, or nothing that can be read. */
export function kept<T>(name: string, other: T): T {
  try {
    const text = localStorage.getItem(keyOf(name))
    return text ? (JSON.parse(text) as T) : other
  } catch {
    return other
  }
}

export function keep(name: string, value: unknown): void {
  try {
    localStorage.setItem(keyOf(name), JSON.stringify(value))
  } catch {
    /* no room, or storage is switched off: the choice holds until the page is closed */
  }
}
