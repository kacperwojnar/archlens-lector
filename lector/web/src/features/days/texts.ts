import { plural, texts } from '../../shared/texts'

const talksPl = (n: number) => plural(n, 'rozmowa', 'rozmowy', 'rozmów')
const talksEn = (n: number) => `${n} ${n === 1 ? 'conversation' : 'conversations'}`

export const DAYS = texts(
  {
    none: 'Tu pojawią się dni, w których rozmawiasz z agentami.', looking: 'Czytam rozmowy…', left: (n: number) => `Czytam rozmowy, zostało: ${n}`,
    talks: talksPl, asked: (n: number) => plural(n, 'Twoja wiadomość', 'Twoje wiadomości', 'Twoich wiadomości'),
    map: 'Mapa dnia', list: 'Rozmowy', make: 'Ułóż mapę dnia', again: 'Ułóż od nowa', drop: 'Usuń mapę', dropped: 'Mapa usunięta.', stop: 'Przerwij',
    makeAbout: (who: string, n: number) =>
      `${who} przeczyta ${n === 1 ? 'rozmowę' : 'rozmowy'} z tego dnia i ułoży z ${n === 1 ? 'niej' : 'nich'} mapę: co udało się osiągnąć, `
      + 'do czego doszły Twoje myśli, co zostało otwarte i co z tego razem wynika.',
    news: (n: number) => `Od ułożenia mapy przybyło: ${talksPl(n)}`,
    reads: (who: string, s: number) => `${who} czyta ten dzień${s > 2 ? ` · ${s} s` : '…'}`,
    writes: (who: string, s: number) => `${who} układa mapę${s > 2 ? ` · ${s} s` : '…'}`,
    ready: (day: string) => `Mapa dnia gotowa: ${day}`, noMap: 'Z tej odpowiedzi nie dało się ułożyć mapy. Spróbuj jeszcze raz.',
    empty: 'Tego dnia nie ma treści, z której dałoby się ułożyć mapę.', notSaved: (why: string) => `Nie udało się zapisać mapy dnia: ${why}`,
    out: (n: number) => `Wiadomości, które się nie zmieściły i nie zostały przeczytane: ${n}`,
    slides: 'Slajdy', slidesAbout: 'Cały dzień jako slajdy z głosem. Na razie w obecnej wersji',
    done: 'Osiągnięte', think: 'Myśli', open: 'Otwarte', sum: 'Wnioski',
    about_done: 'Co powstało i działa', about_think: 'Do czego doszły Twoje myśli', about_open: 'Co czeka na dalszy ciąg', about_sum: 'Co widać dopiero razem',
    no_done: 'Nic nie zostało dziś skończone.', no_think: 'Brak własnych myśli w rozmowach.', no_open: 'Nic nie zostało otwarte.', no_sum: 'Nic się dziś wyraźnie nie łączy.',
    checked: 'sprawdzone', said: 'agent tak mówi', decision: 'decyzja', idea: 'pomysł', learned: 'zrozumiane', doubt: 'wątpliwość', problem: 'problem',
    question: 'pytanie', waiting: 'czeka na Ciebie', unfinished: 'niedokończone', seen: 'widać to w rozmowach', guess: 'przypuszczenie',
    from: 'Skąd to wiadomo', of: 'Z czego to wynika', ties: 'Łączy się z', goneTalk: 'Tej rozmowy nie ma już na tym komputerze.', gone: 'rozmowa usunięta',
    rough: 'godziny nieznane', files: 'Zmienione pliki', next: 'Dalej', fileName: 'dzien',
  },
  {
    none: 'The days on which you talk with agents will be here.', looking: 'Reading the conversations…', left: (n) => `Reading the conversations, still to go: ${n}`,
    talks: talksEn, asked: (n) => `${n} ${n === 1 ? 'message' : 'messages'} of yours`,
    map: 'Map of the day', list: 'Conversations', make: 'Make the map of this day', again: 'Make it again', drop: 'Delete the map', dropped: 'The map is deleted.', stop: 'Stop',
    makeAbout: (who, n) =>
      `${who} will read the ${n === 1 ? 'conversation' : 'conversations'} of this day and make a map of ${n === 1 ? 'it' : 'them'}: what was achieved, `
      + 'what you came to think, what is still open, and what follows from all of it together.',
    news: (n) => `New since this map was made: ${talksEn(n)}`,
    reads: (who, s) => `${who} is reading this day${s > 2 ? ` · ${s} s` : '…'}`,
    writes: (who, s) => `${who} is making the map${s > 2 ? ` · ${s} s` : '…'}`,
    ready: (day) => `The map of the day is ready: ${day}`, noMap: 'No map could be made of that answer. Try again.',
    empty: 'There is no text on this day to make a map of.', notSaved: (why) => `The map of the day could not be saved: ${why}`,
    out: (n) => `Messages that did not fit and were not read: ${n}`,
    slides: 'Slides', slidesAbout: 'The whole day as slides with a voice. In the current version for now',
    done: 'Achieved', think: 'Thoughts', open: 'Open', sum: 'Conclusions',
    about_done: 'What exists now and works', about_think: 'What you came to think', about_open: 'What waits to be continued', about_sum: 'What shows only when all is seen together',
    no_done: 'Nothing was finished today.', no_think: 'No thoughts of your own in the conversations.', no_open: 'Nothing was left open.', no_sum: 'Nothing clearly belongs together today.',
    checked: 'checked', said: 'the agent says so', decision: 'decision', idea: 'idea', learned: 'understood', doubt: 'doubt', problem: 'problem',
    question: 'question', waiting: 'waits for you', unfinished: 'unfinished', seen: 'the conversations show it', guess: 'a guess',
    from: 'How we know it', of: 'What it follows from', ties: 'Belongs together with', goneTalk: 'This conversation is no longer on this computer.', gone: 'conversation deleted',
    rough: 'times unknown', files: 'Changed files', next: 'Next', fileName: 'day',
  },
)
/** the word for a kind of thought */
export const kindOf = (t: (typeof DAYS)['pl'], k: string): string => (t as unknown as Record<string, string>)[k] ?? k
