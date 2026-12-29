import { texts } from './index'

/* What more than one part of the page says. */
export const COMMON = texts(
  {
    talks: 'Rozmowy', days: 'Dni', trees: 'Biblioteka', settings: 'Ustawienia', fresh: 'Nowe', places: 'Miejsca w Lectorze', menu: 'Pokaż menu',
    today: 'Dzisiaj', yesterday: 'Wczoraj', you: 'Ty', pasted: 'Wklejone', inCloud: 'Claude w chmurze', titleOnly: 'tylko tytuł',
    untitled: 'Rozmowa bez tytułu', noProject: 'Bez projektu', show: 'Pokaż', close: 'Zamknij', more: 'Więcej', undo: 'Cofnij',
    restored: 'Przywrócono.', copy: 'Kopiuj', copied: 'Skopiowane.', copyByHand: 'Zaznacz tekst i skopiuj go.', notes: 'Notatki',
    notesAbout: 'Markdown: trzymaj je obok kodu', download: 'Pobierz .md', noSaving: 'Tutaj nie można zapisać pliku. Użyj „Kopiuj”.',
    saveWaits: 'Jeden zapis czeka już na Twoją zgodę.', limit: 'plan się skończył', connect: 'połącz konto',
    soundOn: 'Głos włączony', soundOff: 'Głos wyłączony', micBlocked: 'Mikrofon jest zablokowany. Pozwól na niego w przeglądarce.',
    writeKeys: 'Enter wysyła, Shift + Enter to nowa linia', writeHigh: 'Wysokość pola', writeHighT: 'Pociągnij, żeby zmienić wysokość pola. Dwa kliknięcia: tak wysokie jak tekst',
    speakHere: 'Powiedz zamiast pisać', speakAndGo: 'Powiedz: wyśle się, gdy skończysz',
    /* said by parts that are still on the old page; these three were only in the published artifact */
    ownWords: (title: string) => `Powiedz własnymi słowami: o co chodzi w „${title}”? Wystarczą dwa, trzy zdania.`,
    simplerAgain: 'Wyjaśnij to jeszcze raz, dużo prościej, z analogią z codziennego życia.',
    patternTopic: (name: string, examples: string) =>
      `${name} — jak działa, po co i kiedy go używać${examples ? ` (na przykładach z moich projektów: ${examples})` : ''}`,
  },
  {
    talks: 'Conversations', days: 'Days', trees: 'Library', settings: 'Settings', fresh: 'New', places: 'Places in Lector', menu: 'Show the menu',
    today: 'Today', yesterday: 'Yesterday', you: 'You', pasted: 'Pasted', inCloud: 'Claude in the cloud', titleOnly: 'title only',
    untitled: 'Untitled conversation', noProject: 'No project', show: 'Show', close: 'Close', more: 'More', undo: 'Undo',
    restored: 'Restored.', copy: 'Copy', copied: 'Copied.', copyByHand: 'Select the text and copy it.', notes: 'Notes',
    notesAbout: 'Markdown: keep it next to the repo', download: 'Download .md', noSaving: 'Saving is not available here: use Copy.',
    saveWaits: 'A save is already waiting for your answer.', limit: 'plan used up', connect: 'connect an account',
    soundOn: 'Voice on', soundOff: 'Voice off', micBlocked: 'Microphone blocked. Allow it in the browser to dictate.',
    writeKeys: 'Enter sends, Shift + Enter makes a new line', writeHigh: 'Height of the field', writeHighT: 'Pull to change the height of the field. A double click: as high as its words',
    speakHere: 'Speak instead of typing', speakAndGo: 'Speak: it goes as soon as you stop',
    ownWords: (title) => `In your own words: what is "${title}" about? Two or three sentences are enough.`,
    simplerAgain: 'Explain this again, much more simply, with a comparison from everyday life.',
    patternTopic: (name, examples) =>
      `${name}: how it works, why it is used and when to use it${examples ? ` (with examples from my projects: ${examples})` : ''}`,
  },
)
