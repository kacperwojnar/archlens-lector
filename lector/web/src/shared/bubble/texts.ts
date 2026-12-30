import { texts } from '../texts'

export const BUBBLE = texts(
  { quick: 'Krótko', about: 'Wyjaśnia w 2 albo 3 zdaniach', deeper: (s: string) => `Głębiej: ${s}`, here: 'Zapytaj o to, krótka odpowiedź tutaj', ask: 'Zapytaj', from: 'Słuchaj stąd', fromD: 'Lektor wraca do tego miejsca i mówi dalej', speak: 'Zapytaj o ten fragment głosem', noAnswer: (why: string) => `Nie udało się odpowiedzieć: ${why}` },
  { quick: 'Quick', about: 'Explains it in 2 or 3 sentences', deeper: (s) => `Go deeper: ${s}`, here: 'Ask about it: a short answer here', ask: 'Ask', from: 'Listen from here', fromD: 'The narrator goes back to this place and goes on from it', speak: 'Ask about the fragment by voice', noAnswer: (why) => `Could not answer: ${why}` },
)
