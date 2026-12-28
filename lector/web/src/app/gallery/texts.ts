import { texts } from '../../shared/texts'

export const GALLERY = texts(
  {
    title: 'Galeria rysunków', fromCode: 'Wzorce z Twojego kodu', moving: 'Rysunki', counts: (m: number, f: number, n: string) => `${m} mechanizmów i ${f} form · ponad ${n} sposobów na każdą scenę`,
    ready: (n: number) => `${n} gotowych rysunków · lekcje układają też własne`, all: 'Wydrukuj wszystkie inaczej', explain: 'Wytłumacz', another: 'Inny wydruk', explainPattern: 'Wytłumacz ten wzorzec', open: 'Otwórz', back: 'Wróć', collects: 'Zbieram…',
    patterns: (n: number) => `${n} wzorców z Twoich lekcji i projektów`, none: 'Nie ma jeszcze wzorców. Zbierają się z lekcji o kodzie i z map projektów.',
  },
  {
    title: 'Drawings', fromCode: 'Patterns in your code', moving: 'Moving pictures', counts: (m, f, n) => `${m} mechanisms and ${f} forms · over ${n} ways to print each scene`,
    ready: (n) => `${n} ready moving pictures · lessons also compose their own`, all: 'Print them all another way', explain: 'Explain it', another: 'Another print', explainPattern: 'Explain this pattern', open: 'Open', back: 'Back', collects: 'Collecting…',
    patterns: (n) => `${n} patterns from your lessons and projects`, none: 'No patterns yet. They are collected from code lessons and project maps.',
  },
)
