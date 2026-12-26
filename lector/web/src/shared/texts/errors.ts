import { textsNow, texts } from './index'

/* Why something did not come, in words of the page. The server says it in English sentences; the ones it is known to say have
   a Polish text here, any other is shown as it came. */
export class AskError extends Error {
  constructor(message: string, readonly code = '') {
    super(message)
  }
}

const POLISH: Record<string, string> = {
  'Usage limit reached. Try again in a while.': 'Plan doszedł do limitu. Spróbuj za jakiś czas.',
  'This is too long for the model. Ask about a smaller part.': 'To za długie dla modelu. Zapytaj o mniejszy fragment.',
  'The model has too much to do right now. Try again in a minute.': 'Model ma teraz za dużo pracy. Spróbuj za minutę.',
  'The model could not be reached. Check the internet connection.': 'Nie ma połączenia z modelem. Sprawdź internet.',
  'The answer was cut off.': 'Odpowiedź urwała się w połowie.',
}

export const ERRORS = texts(
  {
    limit: 'Plan doszedł do limitu. Spróbuj za jakiś czas.',
    limitUntil: (when: string) => `Plan doszedł do limitu. Ruszy znowu: ${when}.`,
    notAllowed: 'Ta strona nie ma zgody na używanie Claude’a, więc nic nie powstanie.',
    noModel: 'Tutaj nie ma modelu. Otwórz tę stronę w Claude.',
    noServer: 'Serwer Lectora nie odpowiada.',
    unknown: 'Nieznany błąd',
    notSignedIn: (name: string) => `${name} nie jest połączony.`,
    cutOff: 'Odpowiedź urwała się w połowie.',
    stoppedEarly: (name: string, why: string) => `${name} – przerwane przed końcem: ${why}`,
    tooLong: 'Odpowiedź doszła do limitu długości. Może brakować końca.',
    standardModel: 'Plan odpowiedział zwykłym modelem.',
  },
  {
    limit: 'Usage limit reached. Try again in a while.',
    limitUntil: (when) => `Usage limit reached. It starts again ${when}.`,
    notAllowed: 'Claude was not allowed for this page, so nothing can be generated.',
    noModel: 'No AI here: open this page in Claude.',
    noServer: 'The Lector server does not answer.',
    unknown: 'Unknown error',
    notSignedIn: (name) => `${name} is not signed in.`,
    cutOff: 'The answer was cut off.',
    stoppedEarly: (name, why) => `${name} stopped early: ${why}`,
    tooLong: 'Hit the length limit: the end may be missing.',
    standardModel: 'Your plan answered with the standard model.',
  },
)

const read = (e: unknown): { message: string; code: string } => {
  const it = (e && typeof e === 'object' ? e : {}) as { message?: unknown; code?: unknown }
  return { message: String(it.message ?? ''), code: String(it.code ?? '') }
}

export function isLimit(e: unknown): boolean {
  const { message, code } = read(e)
  return code === 'rate_limited' || /usage limit|rate.?limit|limit reached|quota|out of credits/i.test(message)
}

/* what browsers say when the server is gone */
const GONE = /^(Failed to fetch|Load failed|network ?error.*|The network connection was lost\.?)$/i

export function why(e: unknown): string {
  const t = textsNow(ERRORS), { message, code } = read(e)
  if (GONE.test(message)) return t.noServer
  if (code === 'not_granted') return t.notAllowed
  if (code === 'rate_limited') return t.limit
  if (code === 'no_ai') return t.noModel
  const until = /^Usage limit reached\. It starts again (.+)\.$/.exec(message)
  if (until) return t.limitUntil(until[1])
  return (t === ERRORS.pl && POLISH[message]) || message || code || t.unknown
}
