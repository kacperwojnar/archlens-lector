import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from 'vitest'
import { langName } from '../../shared/words'
import { atlasFrom, mapPrompt, objectIn, savedAtlas, wherePrompt } from './ask'
import { pieces } from '../../shared/code'
import { indexFiles, outlineText } from './code'
import { isCode } from './folder'
import { atlasNotes } from './notes'

/* While both pages are here, a map that was made on one is opened on the other, so both must read the same out of the same code. This part of
   the test goes away together with lector/index.html. */
const PAGE = readFileSync(resolve(import.meta.dirname, '../../../../index.html'), 'utf8')
const cut = (from: string, to: string) => { const i = PAGE.indexOf(from), end = PAGE.indexOf(to, i + 1); if (i < 0 || end < 0) throw new Error(from); return PAGE.slice(i, end) }
interface Old {
  indexFiles(f: Map<string, string>): ReturnType<typeof indexFiles>; outlineText: typeof outlineText
  cleanAtlas(o: object): object; atlasNotes(p: object): string; ask(outline: string): string; whereAsk(q: string, outline: string): string
}
const old = new Function('langName', `const lang='pl',cfg={lang};${cut('const NOTNAME=', 'async function readEntry')}${cut('\nconst S=(x,n)=>typeof x===', 'let atBusy=')}${cut('function atlasNotes', '\n}')}
}
  const ask=outline=>{const PJ={outline};${cut('  const p=`You map a codebase', '  try{')};return p},whereAsk=(q,outline)=>{const PJ={outline};${cut('  const p=`A software engineer asks', '  try{')};return p};
  return {indexFiles,outlineText,cleanAtlas,atlasNotes,ask,whereAsk}`)(langName) as Old

const FILES = new Map([
  ['src/OrdersController.cs', `[Route("api/orders")]\npublic class OrdersController : ControllerBase\n{\n  [HttpPost("{id}/cancel")]\n  public async Task<IActionResult> Cancel(int id) => Ok();\n  [HttpGet]\n  public IActionResult All() { if (true) return Ok(); }\n}`],
  ['src/Refund.cs', 'public record RefundAsked(int Id);\npublic sealed class RefundConsumer : IConsumer<RefundAsked>\n{\n  public Task Consume(ConsumeContext<RefundAsked> c) { }\n}\nclass Sweeper : BackgroundService { }'],
  ['src/Program.cs', 'app.MapGet("/health", () => "ok");\nservices.AddScoped<IGate, Gate>();\n[Function("Nightly")]\nDbSet<Order> Orders;\nclass H : IRequestHandler<Ping> {}'],
  ['web/api.ts', "export function load() {}\nconst save = async (x) => x\nrouter.post('/refunds', save)\ninterface Order {}"],
  ['tool.py', 'class Gate:\n    def refund(self):\n        pass'], ['README.md', '# Shop'],
])
const ANSWER = { title: 'Sklep', summary: 'Sprzedaje.', areas: [{ id: 'a1', name: 'Zamówienia', role: 'Przyjmuje.', files: ['src/OrdersController.cs', 4] }, { name: 'Zwroty' }, 'x', { role: 'bez nazwy' }],
  flows: [{ from: 'a1', to: 'a1' }, { from: 'a1', to: 'a1x' }, { from: 'a1', to: 'a1' }], entries: [{ name: 'POST /cancel', file: 'src/OrdersController.cs', line: '4.4' }, {}], terms: [{ term: 'klucz', meaning: 'numer' }], patterns: ['Outbox: tu', 5] }

test('both pages see the same in the code', () => {
  const was = old.indexFiles(FILES), now = indexFiles(FILES)
  expect([...now.defs]).toEqual([...was.defs])
  expect(now.out).toEqual(was.out)
  expect(now.entries.map((e) => [e.name, e.kind, e.file, e.line])).toEqual(was.entries.map((e) => [e.name, e.kind, e.file, e.line]))
  for (const max of [1e5, 300, 60]) expect(outlineText(now.out, max)).toBe(old.outlineText(was.out, max))
})
test('a model is asked the same, and its answer is read and written down in the same way', () => {
  const outline = outlineText(indexFiles(FILES).out, 1e5), atlas = atlasFrom(ANSWER)
  expect(mapPrompt(outline, 'pl')).toBe(old.ask(outline))
  expect(wherePrompt('gdzie zwrot?', outline, 'pl')).toBe(old.whereAsk('gdzie zwrot?', outline))
  expect(atlas).toEqual(old.cleanAtlas(ANSWER))
  expect(atlasNotes('sklep', atlas)).toBe(old.atlasNotes({ name: 'sklep', atlas }))
})
test('a saved map lacks nothing, and what archlens has added to it stays', () => {
  expect(savedAtlas({ areas: 'x', entries: [{ name: 'GET /', trace: ['a.cs'] }] })).toMatchObject({ areas: [], flows: [], terms: [], patterns: [], entries: [{ name: 'GET /', kind: 'other', line: 1, trace: ['a.cs'] }] })
  expect(savedAtlas(null)).toBeNull()
  expect(objectIn('Sure:\n{"answer": 1}\nBye')).toEqual({ answer: 1 })
  expect(objectIn('{broken}')).toBeNull()
})
test('only code counts, and it is coloured piece by piece', () => {
  expect(['src/a.cs', 'node_modules/x/a.js', 'a.min.js', 'Dockerfile', 'photo.png'].filter(isCode)).toEqual(['src/a.cs', 'Dockerfile'])
  expect(pieces('return Gate("a") // b').filter((x) => x.as).map((x) => x.as + x.text)).toEqual(['kreturn', 'tGate', 's"a"', 'c// b'])
})
