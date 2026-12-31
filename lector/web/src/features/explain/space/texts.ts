import { texts } from '../../../shared/texts'

/** Everything as one fractal. */
export const SPACE = texts(
  {
    name: 'Fraktal', nameD: 'Cała rozmowa jako jedna przestrzeń: wchodzisz w część, a w niej są następne', talk: 'Cała rozmowa', some: (a: number, b: number) => (a === b ? `${a}` : `Od ${a} do ${b}`),
    view: 'Jak się poruszać', trail: 'Droga z zewnątrz do środka', goIn: (what: string) => `Wejdź: ${what}`, goOut: 'Na zewnątrz', before: 'Poprzednia', after: 'Następna', ask: 'Dopytaj', askD: 'Zadaj pytanie o to miejsce',
    count: (a: number, b: number) => `${a} z ${b}`, page: 'Pokaż jako stronę', pageD: 'Z rysunkami i kodem', slides: 'Otwórz slajdy', where: 'Pokaż w rozmowie', split: 'Rozłóż na mniejsze części', splitD: 'Model podzieli to tak, żeby dało się wchodzić głębiej',
    writes: 'Powstaje…', none: 'Tu zbierze się wszystko, co wyjaśnisz w tej rozmowie.',
    exact: 'Jak dokładnie',
    v_flow: 'Żywa spirala', v_zoom: 'Przybliżanie', v_golden: 'Złota spirala', v_fold: 'Rozwijanie', v_shell: 'Muszla',
    vD_flow: 'Części płyną na poruszającej się spirali. Wybierz jedną, a spokojnie podpłynie do ciebie', vD_zoom: 'Każda część leży w środku większej. Przybliżasz, aż wypełni ekran',
    vD_golden: 'Wszystko po kolei na polach złotej spirali', vD_fold: 'Całość zostaje na ekranie, a część rozwija się na swoim miejscu', vD_shell: 'Tekst obok muszli z rycinami',
  },
  {
    name: 'Fractal', nameD: 'The whole conversation as one space: you go into a part, and find the next ones in it', talk: 'The whole conversation', some: (a, b) => (a === b ? `${a}` : `${a} to ${b}`),
    view: 'How to move', trail: 'The way from the outside in', goIn: (what) => `Go in: ${what}`, goOut: 'Outwards', before: 'Previous', after: 'Next', ask: 'Ask further', askD: 'Ask about this place',
    count: (a, b) => `${a} of ${b}`, page: 'Show as a page', pageD: 'With drawings and code', slides: 'Open the slides', where: 'Show in the conversation', split: 'Take it apart further', splitD: 'The model divides it so that one can go deeper',
    writes: 'Being made…', none: 'Everything you have explained in this conversation will gather here.',
    exact: 'How exactly',
    v_flow: 'Living spiral', v_zoom: 'Zooming', v_golden: 'Golden spiral', v_fold: 'Unfolding', v_shell: 'Shell',
    vD_flow: 'The parts float on a moving spiral. Choose one, and it comes over to you calmly', vD_zoom: 'Each part lies in a larger one. Go closer until it fills the screen',
    vD_golden: 'Everything in its order on the squares of a golden spiral', vD_fold: 'The whole stays on the screen, and a part unfolds in its place', vD_shell: 'The words beside a shell with engravings',
  },
)
