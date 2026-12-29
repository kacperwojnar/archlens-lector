import { expect, test } from 'vitest'
import { atlasFrom, mapPrompt, objectIn, savedAtlas, wherePrompt } from './ask'
import { pieces } from '../../shared/code'
import { indexFiles, outlineText } from './code'
import { isCode } from './folder'
import { atlasNotes } from './notes'

/* The snapshots were taken from the page that was here before this one: maps that people made there are opened here, so the same is read out of the
   same code, and a model is asked for it in the same words. */
const FILES = new Map([
  ['src/OrdersController.cs', `[Route("api/orders")]\npublic class OrdersController : ControllerBase\n{\n  [HttpPost("{id}/cancel")]\n  public async Task<IActionResult> Cancel(int id) => Ok();\n  [HttpGet]\n  public IActionResult All() { if (true) return Ok(); }\n}`],
  ['src/Refund.cs', 'public record RefundAsked(int Id);\npublic sealed class RefundConsumer : IConsumer<RefundAsked>\n{\n  public Task Consume(ConsumeContext<RefundAsked> c) { }\n}\nclass Sweeper : BackgroundService { }'],
  ['src/Program.cs', 'app.MapGet("/health", () => "ok");\nservices.AddScoped<IGate, Gate>();\n[Function("Nightly")]\nDbSet<Order> Orders;\nclass H : IRequestHandler<Ping> {}'],
  ['web/api.ts', "export function load() {}\nconst save = async (x) => x\nrouter.post('/refunds', save)\ninterface Order {}"],
  ['tool.py', 'class Gate:\n    def refund(self):\n        pass'], ['README.md', '# Shop'],
])
const ANSWER = { title: 'Sklep', summary: 'Sprzedaje.', areas: [{ id: 'a1', name: 'Zamówienia', role: 'Przyjmuje.', files: ['src/OrdersController.cs', 4] }, { name: 'Zwroty' }, 'x', { role: 'bez nazwy' }],
  flows: [{ from: 'a1', to: 'a1' }, { from: 'a1', to: 'a1x' }, { from: 'a1', to: 'a1' }], entries: [{ name: 'POST /cancel', file: 'src/OrdersController.cs', line: '4.4' }, {}], terms: [{ term: 'klucz', meaning: 'numer' }], patterns: ['Outbox: tu', 5] }

test('what is seen in the code stays the same', () => {
  const { defs, out, entries } = indexFiles(FILES)
  expect({ defs: [...defs], out, entries: entries.map((e) => [e.name, e.kind, e.file, e.line]) }).toMatchSnapshot()
  expect([1e5, 300, 60].map((max) => outlineText(out, max))).toMatchSnapshot()
})
test('a model is asked the same, and its answer is read and written down in the same way', () => {
  const outline = outlineText(indexFiles(FILES).out, 1e5), atlas = atlasFrom(ANSWER)
  expect(mapPrompt(outline, 'pl')).toMatchSnapshot()
  expect(wherePrompt('gdzie zwrot?', outline, 'pl')).toMatchSnapshot()
  expect(atlas).toMatchSnapshot()
  expect(atlasNotes('sklep', atlas)).toMatchSnapshot()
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
