import { texts } from '../../shared/texts'

export const EXPLAIN = texts(
  {
    explain: 'Wytłumacz to', wholeShort: 'Rozmowa w skrócie', whole: 'Zwizualizuj rozmowę', wholeMore: 'Dorysuj ciąg dalszy', wholeBack: 'Wróć do wizualizacji',
      wayHow: 'Jak tłumaczyć', whereGo: 'Pokaż, gdzie jesteście', whereAgain: 'Odśwież', whereMaking: 'Czytam rozmowę…',
    whereOld: (n: number) => `Sprzed ${n} wiadomości`, ask: 'Albo zapytaj o coś z tej rozmowy', askGo: 'Zapytaj', real: 'Konkrety',
    realAbout: 'Prawdziwe narzędzia i dane z nazwy, bez podstaw i bez porównań. Bez pytania: o tym, co jest na ekranie',
    deeper: (s: string) => `Głębiej: ${s}`,
    toAgent: 'Skopiuj dla agenta', toAgentAbout: 'Kopiuje pytanie. Wklej je w rozmowie z agentem, a odpowiedź sama pojawi się tutaj',
    keepAbout: 'Jeden obraz, z którego przypomnisz sobie cały ten fragment', copy: 'Kopiuj',
    ever: 'Zapamiętane, od teraz tak tłumaczę.', retry: 'Model jest zajęty, próbuję jeszcze raz…', connect: (name: string) => `Połącz ${name}`,
    notSaved: (why: string) => `Nie udało się zapisać wyjaśnienia: ${why}`,
    quick: 'Krótko', quickAbout: 'Wyjaśnia w 2 albo 3 zdaniach', here: 'Zapytaj o to, krótka odpowiedź tutaj', atLength: 'Wyjaśnij to szerzej',
    atLengthAbout: 'Osobne wyjaśnienie tego pytania', noAnswer: (why: string) => `Nie udało się odpowiedzieć: ${why}`, means: (s: string) => `Co to znaczy: „${s}”?`,
  },
  {
    explain: 'Explain this', wholeShort: 'Conversation in short', whole: 'Visualise the conversation', wholeMore: 'Draw what came next', wholeBack: 'Back to the visualisation',
      wayHow: 'How to explain', whereGo: 'Show where we are', whereAgain: 'Refresh', whereMaking: 'Reading the conversation…',
    whereOld: (n) => `${n} ${n === 1 ? 'message' : 'messages'} ago`, ask: 'Or ask about something in this conversation', askGo: 'Ask', real: 'Specifics',
    realAbout: 'Real tools and data by name, no basics and no comparisons. Without a question: about what is on the screen',
    deeper: (s) => `Go deeper: ${s}`,
    toAgent: 'Copy for the agent', toAgentAbout: 'Copies the question. Paste it into the conversation with the agent and the reply shows up here',
    keepAbout: 'One picture from which you can recall this whole passage', copy: 'Copy',
    ever: 'Noted, from now on I explain like this.', retry: 'The model is busy, trying again…', connect: (name) => `Connect ${name}`,
    notSaved: (why) => `The explanation could not be saved: ${why}`,
    quick: 'Quick', quickAbout: 'Explains it in 2 or 3 sentences', here: 'Ask about it: a short answer here', atLength: 'Explain this at length',
    atLengthAbout: 'An explanation of its own about this question', noAnswer: (why) => `Could not answer: ${why}`, means: (s) => `What does this mean: “${s}”?`,
  },
)
