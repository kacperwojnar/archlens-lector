import { texts } from '../../../shared/texts'

/* The words of the stage and of the plan of the slides. */
export const STAGE = texts(
  {
    not: 'To nie to samo co:', fileNew: 'nowy', fileChanged: 'zmieniony', fileGone: 'usunięty',
    from_talk: 'liczby z rozmowy', from_code: 'liczby z kodu', from_sum: 'policzone', from_memory: 'z pamięci modelu', from_made: 'liczby na potrzeby przykładu',
    plan: 'Plan slajdów', planAbout: 'Co wyjaśnia każdy slajd i co na nim stoi', planning: 'Powstaje plan: co pokazać, czym i gdzie', planned: (n: number) => `Plan gotowy, slajdów: ${n}`, thread: 'Przez całość idzie',
    say: 'Co zmienić w planie?', sayP: 'np. mniej slajdów, wykres zamiast tabeli, zacznij od kodu', change: 'Zmień plan', watch: 'Pokaż slajdy', holds: 'Slajdy czekają, aż skończysz pisać.', back: 'Wróć do slajdów',
    written: 'gotowy', soon: 'powstaje', old: 'Rysunek i punkty',
  },
  {
    not: 'Not the same as:', fileNew: 'new', fileChanged: 'changed', fileGone: 'removed',
    from_talk: 'numbers from the conversation', from_code: 'numbers from the code', from_sum: 'worked out', from_memory: 'from the memory of the model', from_made: 'numbers made for the example',
    plan: 'Plan of the slides', planAbout: 'What each slide makes clear, and what stands on it', planning: 'The plan is being made: what to show, with what and where', planned: (n) => `The plan is ready, slides: ${n}`, thread: 'What goes through all of them',
    say: 'What should be different in the plan?', sayP: 'e.g. fewer slides, a chart instead of the table, begin with the code', change: 'Change the plan', watch: 'Show the slides', holds: 'The slides wait until you have finished writing.', back: 'Back to the slides',
    written: 'written', soon: 'being written', old: 'Drawing and points',
  },
)
