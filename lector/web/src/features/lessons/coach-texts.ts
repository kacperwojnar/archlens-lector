import { texts } from '../../shared/texts'

export const COACH = texts(
  {
    k_bet: 'Przewidź: wybierz odpowiedź, a potem zobacz, co się naprawdę dzieje', k_guess: 'Najpierw zgadnij: próba przed odpowiedzią pomaga zapamiętać', k_check: 'Sprawdź się: przypomnij to sobie z pamięci',
    k_explain: 'Opowiedz to własnymi słowami', k_review: 'Powtórka: przypomnij to sobie z pamięci', sureQ: 'Na ile to pewne?', sure: 'Na pewno', think: 'Chyba tak', guessing: 'Zgaduję', guess: 'Twój typ…', answer: 'Twoja odpowiedź…',
    done: 'Gotowe', feedback: 'Oceń', check: 'Sprawdź', checking: 'Sprawdzam…', show: 'Pokaż odpowiedź', skip: 'Pomiń', skipNow: 'Pomiń na razie', speak: 'Odpowiedz głosem', correct: 'Dobrze', partial: 'Częściowo', wrong: 'Nie do końca',
    right: (s: string) => `Odpowiedź: ${s}`, model: (s: string) => `Wzorcowa odpowiedź: ${s}`, howWell: 'Jak dobrze to pamiętasz?', r1: '1 Od nowa', r2: '2 Trudne', r3: '3 Dobrze', r4: '4 Łatwe', goOn: 'Dalej', openSlide: 'Otwórz slajd',
    juniorAsks: (q: string) => `Młodszy programista z Twojego zespołu pyta: „${q}” Wytłumacz mu to w dwóch albo trzech zdaniach.`,
    juniorWonders: (s: string) => `Młodszy programista z Twojego zespołu pyta, o co chodzi w „${s}” i czemu to ważne. Wytłumacz mu to w dwóch albo trzech zdaniach.`,
    teach: 'Naucz młodszego: tłumaczenie to najlepszy sprawdzian', harder: 'Odpowiadasz bezbłędnie, więc nowe lekcje wejdą poziom głębiej.', easier: 'Pytania były trudne, więc nowe lekcje będą o poziom prostsze.',
    notChecked: (s: string) => `Nie udało się tego ocenić: ${s}`, review: 'Powtórka', looks: 'Szukam pytań do powtórki…', none: 'Teraz nie ma nic do powtórki. Pytania z lekcji wrócą tu w dobrym momencie.',
    finished: (n: number) => `Zrobione pytania: ${n}`, relearn: (n: number) => `, do powtórzenia: ${n}`, nextTime: (s: string) => `. Następna powtórka ${s}.`, today: 'jeszcze dzisiaj', tomorrow: 'jutro', inDays: (n: number, d: string) => `za ${n} dni (${d})`, back: 'Wróć',
  },
  {
    k_bet: 'Predict: commit to an answer, then see what really happens', k_guess: 'Guess first: trying before the answer helps you remember it', k_check: 'Check yourself: recall it from memory',
    k_explain: 'Explain it back in your own words', k_review: 'Review: recall it from memory', sureQ: 'How sure are you?', sure: 'Sure', think: 'I think so', guessing: 'Guessing', guess: 'Your guess…', answer: 'Your answer…',
    done: 'Done', feedback: 'Get feedback', check: 'Check', checking: 'Checking…', show: 'Show answer', skip: 'Skip', skipNow: 'Skip for now', speak: 'Answer by voice', correct: 'Correct', partial: 'Partly right', wrong: 'Not quite',
    right: (s) => `Answer: ${s}`, model: (s) => `Model answer: ${s}`, howWell: 'How well did you know it?', r1: '1 Again', r2: '2 Hard', r3: '3 Good', r4: '4 Easy', goOn: 'Continue', openSlide: 'Open the slide',
    juniorAsks: (q) => `A junior developer on your team asks: “${q}” Explain it to them in two or three sentences.`,
    juniorWonders: (s) => `A junior developer on your team asks what “${s}” is about and why it matters. Explain it to them in two or three sentences.`,
    teach: 'Teach a junior: explaining it is the best test of understanding', harder: 'Your answers were spot on, so new lessons go one level deeper.', easier: 'The questions were hard, so new lessons go one level simpler.',
    notChecked: (s) => `Could not check it automatically: ${s}`, review: 'Review', looks: 'Loading due questions…', none: 'Nothing is due right now. Learn something new, and it will come back here at the right time.',
    finished: (n) => `Done: ${n} questions`, relearn: (n) => `, ${n} to relearn`, nextTime: (s) => `. Next review ${s}.`, today: 'later today', tomorrow: 'tomorrow', inDays: (n, d) => `in ${n} days (${d})`, back: 'Back',
  },
)
