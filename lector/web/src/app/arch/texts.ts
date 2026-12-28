import { texts } from '../../shared/texts'

/** What joins archlens with this page. */
export const ARCH = texts(
  {
    server: 'Zaznacz miejsce na mapie archlensa i kliknij „Wytłumacz w Lectorze”. Wyjaśnienie zacznie się tutaj.',
      granted: 'Połączone. Zaznacz miejsce na mapie archlensa i kliknij „Wytłumacz w Lectorze”.',
    ask: 'Pozwól Lectorowi czytać to, co wysyła archlens na tym komputerze (folder ~/.archlens/outbox).', connect: 'Połącz archlensa', permissions: 'Otwórz zgody',
    browser: 'Żeby wyjaśnienia z archlensa zaczynały się od razu, zainstaluj Lectora jako aplikację w Claude na komputerze. W przeglądarce użyj /to-lector w Claude Code.',
    install: 'Zainstaluj jako aplikację', installed: 'Zainstalowane. Otwórz Lectora z listy aplikacji i kliknij tam „Połącz archlensa”.',
      fromApp: 'Zainstaluj go z aplikacji Claude na komputerze.',
    off: 'To, co wyślesz z archlensa, trafia tutaj przez /to-lector w Claude Code.', joined: 'Połączone: to, co wyślesz z archlensa, od razu otworzy się tutaj.',
    needs: 'Bez pełnego dostępu Lector nie przeczyta tego, co wysyła archlens.', failed: (why: string) => `Nie udało się połączyć: ${why}`,
  },
  {
    server: 'Pick a place on the archlens map and press Explain in Lector: the explanation starts here. If Lector is closed, archlens opens it.',
    granted: 'Connected. Pick a place on the archlens map and press Explain in Lector: the explanation starts here.',
    ask: 'Let Lector read what archlens sends from this computer (the folder ~/.archlens/outbox), so those lessons start right away.', connect: 'Connect archlens',
      permissions: 'Open permissions',
    browser: 'For lessons that start the moment you press Explain in Lector in archlens, install Lector as an app: open it in the Claude desktop app and choose Install as app. Here in the browser, run /to-lector in Claude Code: while Lector is open, the lesson starts by itself.',
    install: 'Install as app', installed: 'Installed: open Lector from your apps, then press Connect archlens there.', fromApp: 'Install it from the Claude desktop app.',
    off: 'What you send from archlens reaches Lector through /to-lector in Claude Code; while Lector is open, the lesson starts by itself.',
    joined: 'Connected: what you send from archlens now starts a lesson here.', needs: 'Without full access Lector cannot read what archlens sends.',
      failed: (why) => `Could not connect: ${why}`,
  },
)
