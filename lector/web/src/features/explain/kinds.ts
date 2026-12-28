import { Aim } from '../../shared/engines'

/* "Which service sends the most", "is any endpoint open": a question about things of a kind is answered from all of them in the code,
   and not from the few that a message names. */
export const KIND = /^(con?sum|kon?sum|kosnum|subscrib|subskryb|listener|odbiorc|handler|endpoint|endpoit|route|controler|kontroler|worker|jobs?$|joby|cron|sag[aie]?$|midlewar|component|komponent|repozytori[aó]|repositories|events?$|event[oyu]|mesage|wiadomosci|komunikat|zdarzen|service|serwis|uslug|microserv|mikroserw|mikrouslug|modul)/

/* the words of a question, without accents and doubled letters */
export const words = (s: string): string[] =>
  s.toLowerCase().replace(/ł/g, 'l').normalize('NFKD').replace(/\p{M}/gu, '').replace(/([a-z])-(?=[a-z])/g, '$1').replace(/([a-z])\1+/g, '$1').match(/[a-z]+|\d+/g) ?? []
export const namesAKind = (q: string): boolean => words(q).some((w) => KIND.test(w))

const MORE = new RegExp('^(clas|klas|metod|method|function|funkcj|plik|file|tabel|table|test|krok|step|zmian|change|opcj|option|bibliotek|librar|hok|'
  + 'walidator|validator|ekran|screen|widok|view|parametr|field|parameter|punkt|point|eleme|rzecz|thing|czesc|part|pozycj|item|'
  + 'przyczyn|cause|powod|reason|decyzj|decision|koszt|cost|problem|usterk|wariant|variant|sposob|podejsc|aproach|zadan|task|pojec|'
  + 'termin|zasad|regul|rule|etap|stage|skladnik|wzorz|patern)')
const NUMBER = new RegExp('^(trzy|trzech|cztery|czterech|piec|pieciu|szesc|szesciu|siedem|siedmiu|osiem|osmiu|dziewiec|dziewieciu|dziesiec|dziesieciu|thre|'
  + 'four|five|six|seven|eight|nine|ten)$')
/* "15 consumers" counts them; "line 42 in the file" and "status 500 of the endpoint" are names of one place */
const PLACE = new RegExp('^(lini\\w*|wiersz\\w*|line|row|status\\w*|kod\\w*|code|port\\w*|erors?|blad|bledu|numer\\w*|number|nr|http|wersj\\w*|version|krok\\w*|'
  + 'step|punkt\\w*|point|opcj\\w*|option|test|python|node|java|dotnet|net)$')
const each = /\b(kazd\w*|each|every|po kolei|one by one)\b/, best = /\b(naj)?leps\w*|\bbest\b|\bbeter\b|\bwybra\w*/, joint = /^(w|we|z|ze|na|do|od|dla|przy|po|in|of|on|at|to|for|from|and|i)$/
const told = /\b(wyt?lu\w*|opis\w*|wyjasn\w*|co rob\w*|odpowiad\w*|jak sie lacz\w*|wymien\w*|wylicz\w*|list\w*|explain|describe|jakie|ktore|which|what do\w*)\b/
/** Whether a question asks about every thing of a kind. "Why do all consumers fail" and "what is a consumer" do not. */
export function asksAll(q: string): boolean {
  const w = words(q), at = w.findIndex((x) => KIND.test(x))
  if (!w.length || w.length > 120 || /^(dlaczego|czemu|why|czy|is|are|do|does|did|should|can|could)$/.test(w[0]) || (at < 0 && !w.some((x) => MORE.test(x)))) return false
  /* "sum up all the changes" and "which of the 3 options" want one answer; a list with a line for each would bury it */
  const s = w.join(' '), a = Aim.read(q), counted = /\d/.test(s) || w.some((x) => NUMBER.test(x)), tells = told.test(s)
  if (!each.test(s) && (/^(sum|diff|choose|check|keep)$/.test(a.want) || (a.want === 'why' && !(tells && counted)) || best.test(s) || (at < 0 && ((a.size === 'shot' && !tells) || (!tells && !counted))))) return false
  const every = w.some((x, i) => /^(wszystk(?!o$)\w*|kazd\w*|al|every|each)$/.test(x) && !/^(raz|razem|razu|time|day|dnia)$/.test(w[i + 1] ?? '')) || /\bpo kolei\b|\bone by one\b/.test(s)
  const many = w.some((x, i) => {
    if (!((/^\d{1,3}$/.test(x) && Number(x) > 1) || NUMBER.test(x)) || PLACE.test(w[i - 1] ?? '')) return false
    const next = w.slice(i + 1, i + 4), end = next.findIndex((z) => joint.test(z))
    return next.slice(0, end < 0 ? 3 : end).some((z) => KIND.test(z) || MORE.test(z))
  })
  if (every || many) return true
  return at >= 0 && /(y|i|ow|om|ami|ach|s)$/.test(w[at]) && !/\b(co to|czym (sa|jest)|what (is|are))\b/.test(s) && tells && !/[a-z][A-Z]\w|[A-Z][a-z]+[A-Z]/.test(q)
}

interface Who { n: string; s?: string }
interface Wire { m: string; via?: string; by?: Who[] }
/** One of them, as lector/projects/every.py found it. */
export interface Item { n: string; s?: string; path?: string; line?: number; ep?: string[]; from?: Wire[]; to?: Wire[] }

const who = (w: Wire) => (w.by?.length ? w.by.map((b) => b.n + (b.s ? ` in ${b.s}` : '')).join(', ') : 'nobody in this code')
export function itemLine(x: Item, i: number): string {
  const from = x.from ?? [], to = x.to ?? [], at = `${x.path ?? ''}:${x.line ?? 0}`
  if (from.length === 1 && from[0].m === x.n && to[0]) return `${i + 1}. ${x.n} ${at} · sent by ${who(from[0])} · received by ${who(to[0])}`
  return `${i + 1}. ${x.n} [${x.s ?? ''}] ${at}${x.ep?.length ? ` · ${x.ep.join(', ')}` : ''}`
    + (from.length ? ` · receives ${from.map((f) => `${f.m} (sent by ${who(f)})`).join('; ')}` : '')
    + (to.length ? ` · sends ${to.map((f) => `${f.m}${f.via ? ` through ${f.via}` : ''} (received by ${who(f)})`).join('; ')}` : '')
}
