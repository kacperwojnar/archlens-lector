import { texts } from '../../shared/texts'

export const NEW = texts(
  {
    title: 'Co chcesz zrozumieć?', sub: 'Wklej rozmowę, kod albo zmianę. Możesz też wpisać sam temat albo pytanie o swój projekt.', go: 'Wytłumacz', lesson: 'Lekcja od podstaw',
    lessonAbout: 'Lekcja o tym od samego początku: przykład, rysunki i kolejne kroki', real: 'Konkrety', realAbout: 'Prawdziwe narzędzia i dane z nazwy, bez podstaw i bez porównań', slides: 'Slajdy z głosem',
    slidesAbout: 'Około 8 slajdów z głosem i ruchomymi obrazkami', keepAbout: 'Jeden obraz, z którego przypomnisz sobie cały ten fragment', see: 'Zobacz przykład:', x_talk: 'rozmowa', x_code: 'kod', x_diff: 'zmiana', x_topic: 'temat',
    k_talk: 'Rozmowa z agentem.', k_code: 'Kod.', k_diff: 'Zmiana w kodzie.', k_reply: 'Odpowiedź agenta.', k_topic: 'Temat.', d_talk: 'Dostaniesz skrót całej rozmowy. Potem możesz dopytać o dowolne miejsce.',
    d_code: 'Powstanie wyjaśnienie. Potem możesz przejść kod linia po linii.', d_diff: 'Powstanie lekcja: co było, co jest teraz i co z tego wynika.', d_reply: 'Dostaniesz sedno tej odpowiedzi. Potem możesz dopytać albo rozwinąć temat.',
    d_topic: 'Dostaniesz krótką odpowiedź. Potem możesz dopytać albo rozwinąć temat.', d_page: 'Dostaniesz odpowiedź z rysunkiem, a pod nią kolejne części na jednej stronie.', orElse: 'Albo inaczej:', brief: 'Krótka odpowiedź', briefAbout: 'Kilka zdań i mały schemat',
    d_none: 'Lector sam rozpozna, co to jest. Pliki też możesz tu upuścić.', about: 'Dotyczy projektu:', moreOf: (n: number) => `Jeszcze ${n}`,
    ask: 'Zapytaj o ten projekt', wordless: (n: string) => `Program, w którym powstała, nie zapisał na tym komputerze jej treści. Projekt ${n} jest tutaj, więc możesz zapytać od razu o niego.`,
    bySelf: 'Gdy treść rozmowy się pojawi, otworzy się tutaj sama.', haveCopy: 'Mam ją skopiowaną, wkleję', noWords: 'Program, w którym powstała, nie zostawił tu jej treści. Możesz wkleić jej fragment.', paste: 'Wklej rozmowę',
    askNow: 'Zapytaj od razu:', asks: ['Jak ogólnie działa ten projekt?', 'Z jakich części się składa i co sobie przekazują?', 'Od czego zacząć, żeby się w nim odnaleźć?'], isAbout: (n: string) => `Pytanie o projekt ${n}.`,
    pasteAbout: (n: string) => `Wklej rozmowę albo wpisz pytanie o projekt ${n}`, how: 'Jak tłumaczyć', change: 'Zmień', waits: 'Czeka na Ciebie', waitsAbout: 'Wysłane z rozmów przez /tolearn i z mapy archlensa', fromMap: 'z mapy', fromTalk: 'z rozmowy',
    remove: 'Usuń', removed: (s: string) => `Usunięto: ${s}`, notRemoved: 'Nie udało się tego usunąć.', taken: 'To otworzył już inny Lector.', fromTheMap: 'Z mapy', sent: (s: string) => `Z mapy: ${s}`, startNow: 'Zacznij teraz',
    tooLong: (n: string) => `Za długie: najwyżej ${n} znaków. Wklej mniej.`, tooBig: (s: string) => `${s} jest za duży (ponad 400 KB).`, binary: (s: string) => `${s} wygląda na plik binarny, pomijam.`,
  },
  {
    title: 'What do you want to understand?', sub: 'Paste a conversation, code or a change. You can also type a topic, or a question about your project.', go: 'Explain', lesson: 'A lesson from the beginning',
    lessonAbout: 'A lesson about this from the very start: an example, pictures and one step after another', real: 'Specifics', realAbout: 'Real tools and data by name, no basics and no comparisons', slides: 'Slides with a voice',
    slidesAbout: 'About 8 slides with a voice and moving pictures', keepAbout: 'One picture from which you can recall this whole passage', see: 'See an example:', x_talk: 'conversation', x_code: 'code', x_diff: 'change', x_topic: 'topic',
    k_talk: 'A conversation with an agent.', k_code: 'Code.', k_diff: 'A change in the code.', k_reply: 'A reply from an agent.', k_topic: 'A topic.', d_talk: 'You get the whole conversation in short. Then you can ask about any place in it.',
    d_code: 'You get an explanation. Then you can go through the code line by line.', d_diff: 'You get a lesson: what was there, what is there now and what follows from it.', d_reply: 'You get the point of this reply. Then you can ask on or go deeper.',
    d_topic: 'You get a short answer. Then you can ask on or go deeper.', d_page: 'You get the answer with a picture, and the parts below it on one page.', orElse: 'Or in another way:', brief: 'A short answer', briefAbout: 'A few sentences and a small diagram',
    d_none: 'Lector recognises what it is. You can also drop files here.', about: 'About the project:', moreOf: (n) => `${n} more`,
    ask: 'Ask about this project', wordless: (n) => `The program it was held in has not saved its text on this computer. The project ${n} is here, so you can ask about it right away.`,
    bySelf: 'When the text of the conversation appears, it opens here by itself.', haveCopy: 'I have a copy and will paste it', noWords: 'The program it was held in has not left its text here. You can paste a piece of it.', paste: 'Paste a conversation',
    askNow: 'Ask right away:', asks: ['How does this project work overall?', 'What parts does it have, and what do they pass to each other?', 'Where do I start to find my way in it?'], isAbout: (n) => `A question about the project ${n}.`,
    pasteAbout: (n) => `Paste the conversation, or type a question about the project ${n}`, how: 'How to explain', change: 'Change', waits: 'Waiting for you', waitsAbout: 'Sent from conversations with /tolearn and from the archlens map', fromMap: 'from the map', fromTalk: 'from a conversation',
    remove: 'Remove', removed: (s) => `Removed: ${s}`, notRemoved: 'Could not remove it.', taken: 'Another Lector has taken this one.', fromTheMap: 'From the map', sent: (s) => `From the map: ${s}`, startNow: 'Start now',
    tooLong: (n) => `Too long: keep it under ${n} characters, or drop fewer files.`, tooBig: (s) => `${s} is too big (over 400 KB).`, binary: (s) => `${s} looks like a binary file, skipped.`,
  },
)
