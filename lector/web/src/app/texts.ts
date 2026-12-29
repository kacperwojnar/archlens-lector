import { texts } from '../shared/texts'

export const APP = texts(
  {
    noServer: 'Dni liczy serwer Lectora. Uruchom u siebie „python lector/serve.py” i otwórz adres, który wypisze.',
    lookAndLang: 'Wygląd i język', lang: 'Język', langAbout: 'Jeden dla przycisków, wyjaśnień i głosu.',
    look: 'Wyjaśnienia i prezentacje', lookAbout: 'Tak wyglądają karty, lekcje, mapy i krótkie odpowiedzi. Czarne tło jest dla okularów AR i obejmuje też program.',
    look_grafit: 'Nocny', look_current: 'Okulary AR', look_porcelana: 'Porcelana', look_tusze: 'Dwa tusze',
    model: 'Model i konto', plan: 'Z czyjego planu', planTalk: 'Tak jak rozmowa',
    plan_talk: 'Rozmowę z Cursora wyjaśnia Cursor, a rozmowę z Claude Code wyjaśnia Claude.', plan_claude: 'Wszystko wyjaśnia Claude.', plan_cursor: 'Wszystko wyjaśnia Cursor.',
    quality: 'Jakość', fast: 'Szybciej', auto: 'Dobierz sam', best: 'Dokładniej',
    quality_fast: 'Mniejsze modele. Odpowiedź przychodzi najszybciej.', quality_auto: 'Najlepszy model dla całych rozmów i map, mniejszy dla krótkich pytań.',
      quality_best: 'Zawsze najlepszy model. Wolniej i więcej z planu.',
    accounts: 'Konta', on: 'połączony', off: 'niepołączony', byClaude: 'Strona działa na Twoim planie Claude.', noModel: 'Tej strony nie otworzono w Claude, więc nie ma modelu.',
    talks: 'Skąd brać rozmowy', talksAbout: 'Lector tylko czyta. Rozmowy zostają na Twoim komputerze.',
    follow: 'Podążaj za mną', followAbout: 'Lector otwiera rozmowę, w której właśnie piszesz do agenta.',
  },
  {
    noServer: 'The days are counted by the Lector server. Run “python lector/serve.py” on your computer and open the address it prints.',
    lookAndLang: 'Look and language', lang: 'Language', langAbout: 'One for buttons, explanations and the voice.',
    look: 'Explanations and presentations', lookAbout: 'This is how cards, lessons, maps and short answers look. The black background is for AR glasses, and the program takes it too.',
    look_grafit: 'Night', look_current: 'AR glasses', look_porcelana: 'Porcelain', look_tusze: 'Two inks',
    model: 'Model and account', plan: 'Whose plan', planTalk: 'Like the conversation',
    plan_talk: 'Cursor explains what was said in Cursor, Claude what was said in Claude Code.', plan_claude: 'Claude explains everything.',
      plan_cursor: 'Cursor explains everything.',
    quality: 'Quality', fast: 'Faster', auto: 'Choose for me', best: 'More thorough',
    quality_fast: 'Smaller models. The answer comes soonest.', quality_auto: 'The best model for whole conversations and maps, a smaller one for short questions.',
      quality_best: 'Always the best model. Slower, and it takes more of the plan.',
    accounts: 'Accounts', on: 'connected', off: 'not connected', byClaude: 'This page runs on your Claude plan.',
      noModel: 'This page was not opened in Claude, so there is no model.',
    talks: 'Where conversations come from', talksAbout: 'Lector only reads. The conversations stay on your computer.',
    follow: 'Follow me', followAbout: 'Lector opens the conversation in which you are writing to an agent now.',
  },
)
