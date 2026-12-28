import { texts } from '../texts'

export const BUBBLE = texts(
  { quick: 'Krótko', about: 'Wyjaśnia w 2 albo 3 zdaniach', deeper: (s: string) => `Głębiej: ${s}`, here: 'Zapytaj o to, krótka odpowiedź tutaj', ask: 'Zapytaj', speak: 'Zapytaj o ten fragment głosem', noAnswer: (why: string) => `Nie udało się odpowiedzieć: ${why}` },
  { quick: 'Quick', about: 'Explains it in 2 or 3 sentences', deeper: (s) => `Go deeper: ${s}`, here: 'Ask about it: a short answer here', ask: 'Ask', speak: 'Ask about the fragment by voice', noAnswer: (why) => `Could not answer: ${why}` },
)
