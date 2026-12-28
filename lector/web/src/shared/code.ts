/* ---- the colours of code ---- */
const WORDS = new Set(('abstract as async await base bool break byte case catch char class const continue decimal default delegate do double else enum event explicit extern false finally '
  + 'fixed float for foreach get goto if implicit in init int interface internal is lock long namespace new null object operator out override params private protected public readonly '
  + 'record ref required return sealed set short static string struct switch this throw true try typeof uint ulong using var virtual void when where while yield def import from lambda '
  + 'None True False self let function').split(' '))
const PIECE = /\/\/[^\n]*|#[^\n]*|\$?@?"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\b\d[\d_.]*\b|[A-Za-z_]\w*|\s+|[^\sA-Za-z_\d]/g
/** k: a word of the language, t: a type, id: another name, s: a text, n: a number, c: a comment, '': the rest. */
export const pieces = (line: string): { text: string; as: string }[] => [...line.replace(/\t/g, '    ').matchAll(PIECE)].map(([text]) => ({
  text, as: /^(\/\/|#)/.test(text) ? 'c' : /^[$@]*["']/.test(text) ? 's' : /^\d/.test(text) ? 'n' : !/^[A-Za-z_]/.test(text) ? '' : WORDS.has(text) ? 'k' : /^[A-Z]/.test(text) ? 't' : 'id',
}))
