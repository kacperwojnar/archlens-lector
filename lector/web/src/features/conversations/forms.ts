/* The other forms of a word: "zwroty" finds "zwrot" and "zwrocie", "kolejka" finds "kolejek". The same rules as in lector/conversations/find.py. */
const TAILS = 'owie iami ami ach iem ego emu ymi imi ych ich ies ing ow om em ie ej ym im ia iu io es ed y i a e u o s'.split(' ')
const SOFT: [string, string][] = [['nci', 'n(?:t|c)'], ['dzie', 'd'], ['cie', '(?:t|c)'], ['rze', 'r'], ['ce', '(?:k|c|ek)']]
const known = new Map<string, RegExp | null>()

function formsOf(word: string): RegExp | null {
  if (!/^[a-z]{4,30}$/.test(word)) return null
  const tail = TAILS.find((x) => word.endsWith(x) && word.length - x.length >= 3), soft = word.length > 5 && SOFT.find(([x]) => word.endsWith(x))
  let stem = tail ? word.slice(0, -tail.length) : word
  if (soft) stem = word.slice(0, -soft[0].length) + soft[1]
  else if (/[^aeiouy]k$/.test(stem) || (stem.endsWith('ek') && stem.length > 4)) stem = stem.replace(/e?k$/, '(?:k|c|ek)')
  else if (stem.endsWith('t') && stem.length > 3) stem = `${stem.slice(0, -1)}(?:t|ci)`
  return new RegExp(`\\b${stem.replace(/^(bl|rz|kr)[ae](d|g)/, '$1[ae]$2').replace(/^gal[ae]z/, 'gal[ae]z')}[a-z]{0,4}\\b`, 'g')
}

export function formOf(word: string): RegExp | null {
  if (!known.has(word)) {
    if (known.size > 300) known.clear()
    known.set(word, formsOf(word))
  }
  const form = known.get(word) ?? null
  if (form) form.lastIndex = 0
  return form
}

/** Where a folded text holds a word, as it was typed or else in another form: [place, length]. */
export function spotOf(word: string, folded: string): [number, number] | null {
  const at = folded.indexOf(word)
  if (at >= 0) return [at, word.length]
  const m = formOf(word)?.exec(folded)
  return m ? [m.index, m[0].length] : null
}
