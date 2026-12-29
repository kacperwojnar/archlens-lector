import { readFileSync } from 'node:fs'
import { resolve as join } from 'node:path'

/** A path in the way vite writes it, with / on every system. It is compared with what vite asks for and stands in import lines, and there a
 *  \ of Windows would be another name, or the beginning of an escape. */
export const resolve = (...parts: string[]): string => join(...parts).replaceAll('\\', '/')
/** The text of a file with the line ends that it has in the repository. A checkout on Windows may write others, and what is built from it has
 *  to be the same bytes everywhere. */
export const textOf = (file: string): string => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
