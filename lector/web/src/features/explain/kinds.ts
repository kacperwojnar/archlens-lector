/* "Which service sends the most", "is any endpoint open": a question about things of a kind is answered from all of them in the code,
   and not from the few that a message names. */
const KIND = /^(con?sum|kon?sum|kosnum|subscrib|subskryb|listener|odbiorc|handler|endpoint|endpoit|route|controler|kontroler|worker|jobs?$|joby|cron|sag[aie]?$|midlewar|component|komponent|repozytori[aó]|repositories|events?$|event[oyu]|mesage|wiadomosci|komunikat|zdarzen|service|serwis|uslug|microserv|mikroserw|mikrouslug|modul)/

const words = (s: string): string[] =>
  s.toLowerCase().replace(/ł/g, 'l').normalize('NFKD').replace(/\p{M}/gu, '').replace(/([a-z])-(?=[a-z])/g, '$1').replace(/([a-z])\1+/g, '$1').match(/[a-z]+|\d+/g) ?? []
export const namesAKind = (q: string): boolean => words(q).some((w) => KIND.test(w))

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
