"""Two explanations written by hand, on which the reading page is judged: the Strategy pattern in C#, and Big-O with its six classes.
They are answers as a model gives them, so fake_claude.py plays them, and test_next_read.py looks at what the page makes of them.
Nothing here was taken from anybody's conversation."""

DISCOUNTS = """interface IRabat
{
    decimal Policz(decimal kwota);
}

class Student : IRabat
{
    public decimal Policz(decimal kwota) => kwota * 0.80m;
}

class StalyKlient : IRabat
{
    public decimal Policz(decimal kwota) => kwota * 0.90m;
}

class Kasa(IRabat rabat)
{
    public decimal DoZaplaty(decimal kwota) => rabat.Policz(kwota);
}

var kasa = new Kasa(new Student());
decimal suma = kasa.DoZaplaty(200m);"""

STRATEGY = {
    "first": {"title": "Wzorzec Strategia", "kick": "Kasa nie wie, jaki rabat liczy. Dostaje go z zewnątrz i tylko pyta o wynik.",
              "gist": "Każdy rabat jest osobną klasą z tą samą metodą `Policz`. Nowy rabat to nowa klasa, a działający kod kasy zostaje bez zmian.",
              "for": {"who": "mid", "field": "C#", "t": "Dla kogoś, kto zna interfejsy", "got": "Chcesz zrozumieć, po co w C# wzorzec Strategia, skoro to samo da się zrobić zwykłym `if`."}},
    "key": {"block": "source", "lang": "C#", "at": "Kasa.cs", "text": """class Kasa(IRabat rabat)
{
    public decimal DoZaplaty(decimal kwota)
        => rabat.Policz(kwota);
}

var kasa = new Kasa(new Student());
kasa.DoZaplaty(200m);   // 160""",
            "marks": [{"q": "IRabat rabat", "t": "Kasa przyjmuje dowolny rabat."}, {"q": "rabat.Policz(kwota)", "t": "Pyta go o wynik i nie wie, który to."},
                      {"q": "new Student()", "t": "Wybór zapada tutaj, poza kasą."}]},
    "cards": [
        {"a": "example", "h": "Czwarty rabat rusza starą kasę, a nowej nie", "block": "pair", "task": "Dodaj rabat dla seniora: 30 procent",
         "say": "Po lewej reguły mieszkają w środku kasy. Żeby dodać seniora, otwierasz metodę, która już działa, dopisujesz warunek i sprawdzasz od nowa wszystkie rabaty, bo łatwo zepsuć sąsiedni.\nPo prawej piszesz jedną małą klasę. Kasy nie otwierasz, więc nie masz czego w niej zepsuć. To jest cały zysk z tego wzorca.",
         "sides": [
             {"n": "if w kasie", "text": 'if (typ == "student")\n    return kwota * 0.80m;\nif (typ == "staly")\n    return kwota * 0.90m;\nif (typ == "senior")\n    return kwota * 0.70m;\nreturn kwota;', "marks": ['if (typ == "senior")', "return kwota * 0.70m;"], "end": "Zmieniasz działającą metodę i testujesz ją całą", "k": "bad"},
             {"n": "Strategia", "text": "class Senior : IRabat\n{\n    public decimal Policz(decimal k)\n        => k * 0.70m;\n}", "marks": ["class Senior : IRabat"], "end": "Dochodzi jeden plik, kasa bez zmian", "k": "good"}]},
        {"a": "how", "h": "200 zł przechodzi przez kasę i wychodzi jako 160 zł", "say": "Skąd kasa wie, ile odjąć, skoro w jej kodzie nie ma ani jednego procentu?", "block": "walk",
         "code": {"lang": "C#", "at": "Rabaty.cs", "text": DISCOUNTS},
         "scene": {"items": [{"id": "kasa", "k": "box", "n": "Kasa", "t": "zna tylko umowę", "at": [0, 0], "size": [1, 1], "tone": "main"},
                             {"id": "umowa", "k": "box", "n": "IRabat", "t": "umowa: Policz(kwota)", "at": [1, 0], "size": [1, 1]},
                             {"id": "student", "k": "box", "n": "Student", "t": "kwota × 0,80", "at": [2, 0], "size": [1, 1]},
                             {"id": "staly", "k": "box", "n": "StalyKlient", "t": "kwota × 0,90", "at": [2, 1], "size": [1, 1]},
                             {"id": "suma", "k": "value", "n": "do zapłaty", "t": "200 zł", "at": [0, 1], "size": [1, 1]}],
                   "links": [{"id": "pyta", "from": "kasa", "to": "umowa", "t": "Policz(200)"}, {"id": "s1", "from": "umowa", "to": "student", "t": "dziś"}, {"id": "s2", "from": "umowa", "to": "staly", "t": "", "tone": "quiet"}]},
         "steps": [
             {"h": "Umowa: każdy rabat umie jedno", "say": "Interfejs `IRabat` mówi tylko, co rabat potrafi: dostaje kwotę i oddaje kwotę. Nie ma tu żadnego procentu. Na tej jednej linijce umawiają się kasa i wszystkie rabaty.", "show": ["umowa"], "on": ["umowa"], "lines": [1, 4], "note": "Umowa: kwota wchodzi, kwota wychodzi", "more": "W C# tę samą umowę można zapisać krócej, jako `Func<decimal, decimal>`. Interfejs wygrywa, gdy rabat ma nazwę, własne ustawienia albo więcej niż jedną metodę."},
             {"h": "Każda klasa liczy po swojemu", "say": "Student mnoży przez 0,80, stały klient przez 0,90. Każda reguła stoi w osobnej klasie, więc sprawdzisz ją bez kasy, jednym krótkim testem. Zmiana rabatu studenta nie dotyka stałego klienta.", "show": ["student", "staly", "s1", "s2"], "on": ["student", "staly"], "lines": [6, 14], "note": "Jedna reguła, jedna klasa"},
             {"h": "Kasa pyta, ale nie wie kogo", "say": "Kasa dostaje rabat w konstruktorze i woła na nim `Policz`. Typ mówi tylko tyle, że to jakiś rabat. Dlatego w tej klasie nie pojawi się nigdy ani `if`, ani nazwa rabatu.", "show": ["kasa", "pyta"], "on": ["kasa", "pyta"], "lines": [16, 19], "note": "Zna umowę, nie zna klas"},
             {"h": "Wybór zapada w jednym miejscu", "say": "Dopiero tutaj ktoś decyduje, że klient jest studentem. Zwykle robi to początek programu albo kontener zależności. Jutro wpiszesz `new StalyKlient()`, a klasa `Kasa` się o tym nie dowie.", "on": ["student", "s1"], "lines": [21, 21], "note": "Dziś Student, jutro ktoś inny"},
             {"h": "Ta sama linijka liczy każdy rabat", "say": "Wywołanie idzie przez umowę do klasy `Student` i wraca 200 razy 0,80, czyli 160 zł. Przy stałym kliencie ta sama linijka oddałaby 180 zł.", "show": ["suma"], "on": ["suma"], "set": {"suma": "160 zł"}, "lines": [22, 22], "note": "200 zł × 0,80 = 160 zł"}]},
        {"a": "traps", "h": "Wybór nie znika, tylko mieszka w jednym miejscu", "say": "Ktoś musi zamienić słowo \"student\" z bazy na właściwą klasę. Różnica jest taka, że robisz to raz, w słowniku, a nie w każdej metodzie, która liczy pieniądze. Brakujący wpis widać od razu, bo program zgłosi błąd już przy odczycie.",
         "block": "source", "lang": "C#", "at": "Program.cs", "text": 'var rabaty = new Dictionary<string, IRabat>\n{\n    ["student"] = new Student(),\n    ["staly"]   = new StalyKlient(),\n    ["senior"]  = new Senior(),\n};\n\nvar kasa = new Kasa(rabaty[klient.Typ]);',
         "marks": [{"q": '["senior"]  = new Senior(),', "t": "Nowy rabat to jedna linijka."}, {"q": "rabaty[klient.Typ]", "t": "Jedyny wybór w całym programie."}]},
        {"a": "when", "h": "Dwa rabaty na zawsze? Zostań przy if", "say": "Wzorzec kosztuje: więcej plików i jeden skok więcej przy czytaniu. Zwraca się, gdy reguł przybywa albo gdy wybiera się je w trakcie działania programu.", "block": "table",
         "cols": ["if", "Strategia"], "rows": [
             {"l": "Dwie reguły, nic nie dojdzie", "c": [{"t": "krócej i czytelniej", "k": "good"}, {"t": "pliki bez zysku", "k": "bad"}]},
             {"l": "Reguł przybywa co miesiąc", "c": [{"t": "metoda puchnie", "k": "bad"}, {"t": "jedna klasa więcej", "k": "good"}]},
             {"l": "Regułę wybiera użytkownik", "c": [{"t": "warunki w wielu miejscach", "k": "bad"}, {"t": "podmieniasz obiekt", "k": "good"}]}], "pick": -1, "why": ""}],
    "last": {"words": [{"w": "interfejs", "is": "lista metod, które klasa obiecuje mieć"}], "came": [], "offer": [{"a": "check", "t": "Czy to jeszcze Strategia?"}, {"a": "compare", "t": "Strategia a Stan"}], "links": [], "goal": "", "now": "",
             "rule": "Oddziel to, co się zmienia, od tego, co zostaje.", "not": "Strategia nie usuwa wyboru. Przenosi go w jedno miejsce, poza kod, który z niego korzysta.",
             "hook": {"t": "Wkrętarka i końcówki: silnik zostaje ten sam, zmieniasz tylko końcówkę.", "f": "wrench"}, "next": ["Czym to się różni od wzorca Stan?", "Jak wpiąć to w kontener zależności?", "Kiedy wystarczy Func?"]},
}

STAFF = [2, 5, 8, 11, 14, 17, 21, 24, 27, 30, 33, 38, 41, 45, 48, 52, 57, 61, 66, 70]


def room(**more) -> dict:
    """The one thing every class of growth is shown on: the same twenty customers, and how much of them is touched."""
    return {"id": "lista", "k": "cells", "n": "20 klientów", "at": [0, 0], "size": [2, 1], "cells": 20, "cols": 10, **more}


def count(steps: str) -> dict:
    return {"id": "kroki", "k": "value", "n": "kroki", "t": steps, "at": [0, 1], "size": [1, 1]}


def grows(h: str, why: str, code: str, items: list, steps: list) -> dict:
    return {"a": "how", "h": h, "say": why, "block": "walk", "code": {"lang": "C#", "at": "", "text": code}, "scene": {"items": items, "links": []}, "steps": steps}


BIG_O = {
    "first": {"title": "Big-O, sześć klas", "kick": "Big-O mówi, ile przybywa pracy, gdy przybywa danych, a nie ile to trwa.",
              "gist": "Dwadzieścia elementów to od jednego do ponad miliona kroków, zależnie od klasy. Procesor tego nie nadrobi, a zmiana sposobu tak.",
              "for": {"who": "mid", "field": "algorytmy", "t": "Dla kogoś, kto pisze pętle", "got": "Chcesz rozróżniać sześć klas złożoności i poznawać je we własnym kodzie."}},
    "key": {"block": "scale", "u": "kroków", "from": "sum", "h": "20 elementów, sześć klas", "items": [
        {"l": "O(1)", "v": 1, "s": "1 krok"}, {"l": "O(log n)", "v": 4, "s": "4 kroki"}, {"l": "O(n)", "v": 20, "s": "20 kroków"}, {"l": "O(n log n)", "v": 86, "s": "86 kroków"},
        {"l": "O(n²)", "v": 400, "s": "400 kroków"}, {"l": "O(2ⁿ)", "v": 1048576, "s": "1 048 576 kroków", "k": "bad"}]},
    "cards": [
        grows("O(1): jeden krok, choćby klientów był milion", "Szukasz klienta o numerze K-17.",
              'var klienci = new Dictionary<string, Klient>();\n// w środku jest 20 klientów\n\nvar klient = klienci["K-17"];', [room(), count("1")], [
                  {"h": "Numer wskazuje szufladę", "say": "Słownik nie przegląda klientów. Z tekstu K-17 liczy liczbę, a ona mówi wprost, w której szufladzie leży klient. Otwiera jedną z dwudziestu i ma wynik.", "lines": [4, 4], "note": "Otwiera jedną szufladę", "on": ["lista"], "set": {"lista": {"good": [16]}}},
                  {"h": "Przy milionie jest tak samo", "say": "Szuflad przybywa, ale policzenie adresu trwa tyle samo. Ceną jest pamięć i to, że słownik nie trzyma kolejności, więc pytania \"kto jest pierwszy\" mu nie zadasz.", "lines": [1, 1], "note": "Więcej szuflad, wciąż jeden krok", "on": ["kroki"], "set": {"kroki": "milion klientów: 1"}, "more": "Zdarza się, że dwa numery trafiają do jednej szuflady. Słownik porównuje wtedy kilka wpisów, ale przy dobrej funkcji skrótu jest ich średnio mniej niż dwa."}]),
        grows("O(log n): każde pytanie wyrzuca połowę", "Szukasz liczby 52 na liście, która jest posortowana.",
              "int od = 0, ku = lista.Count - 1;\nwhile (od <= ku)\n{\n    int srodek = (od + ku) / 2;\n    if (lista[srodek] == szukana) return srodek;\n    if (lista[srodek] < szukana) od = srodek + 1;\n    else ku = srodek - 1;\n}", [room(cells=[str(x) for x in STAFF], n="posortowana lista"), count("1")], [
                  {"h": "Pytasz o środek", "say": "W środku stoi 30, a szukasz 52. Lista rośnie, więc 52 musi leżeć dalej. Jednym porównaniem odpada cała lewa połowa, dziesięć liczb naraz.", "lines": [4, 6], "note": "30 jest za małe, lewa połowa odpada", "on": ["lista"], "set": {"lista": {"on": [9], "off": ["0-8"]}, "kroki": "1"}},
                  {"h": "Znowu środek, tylko tego, co zostało", "say": "Teraz środkiem jest 48, też za małe. Zostaje pięć liczb. Pytanie jest to samo, a miejsca do szukania za każdym razem dwa razy mniej.", "lines": [2, 4], "note": "Zostało pięć liczb z dwudziestu", "on": ["lista"], "set": {"lista": {"on": [14], "off": ["0-13"]}, "kroki": "2"}},
                  {"h": "Cztery pytania zamiast dwudziestu", "say": "Po czwartym pytaniu masz 52. Przy milionie elementów wystarczy dwadzieścia pytań, bo tyle razy da się milion przepołowić. Warunek jest jeden: lista musi być posortowana.", "lines": [5, 5], "note": "Znalezione za czwartym razem", "on": ["lista", "kroki"], "set": {"lista": {"good": [15], "off": ["0-14", "16-19"]}, "kroki": "4"}}]),
        grows("O(n): każdy klient dokładnie raz", "Liczysz, ile razem mają wszyscy klienci.",
              "decimal suma = 0;\nforeach (var k in klienci)\n    suma += k.Saldo;", [room(), count("20")], [
                  {"h": "Jedna pętla, jeden przebieg", "say": "Nie da się policzyć sumy, nie patrząc na każdego, więc każda komórka zostaje odwiedzona raz. Dwadzieścia osób to dwadzieścia kroków, czterdzieści to czterdzieści.", "lines": [2, 3], "note": "Odwiedza wszystkich, każdego raz", "on": ["lista", "kroki"], "set": {"lista": {"on": ["0-19"]}}}]),
        grows("O(n log n): sortowanie to pięć przejść przez listę", "Układasz klientów według nazwiska.",
              "klienci.Sort((a, b) => a.Nazwisko.CompareTo(b.Nazwisko));", [room(cells=100, cols=20, n="każdy wiersz to jedno przejście"), count("86")], [
                  {"h": "Najpierw pary, potem czwórki", "say": "Sortowanie przez scalanie łączy listę w pary, potem w czwórki, ósemki i tak dalej. Każde łączenie przechodzi całą listę, a przy dwudziestu osobach wystarczy ich niecałe pięć.", "lines": [1, 1], "note": "Pięć razy po całej liście", "on": ["lista", "kroki"], "set": {"lista": {"on": ["0-85"]}}, "more": "`List.Sort` w .NET miesza kilka metod naraz, ale obiecuje to samo: najwyżej tyle kroków, ile daje n log n."}]),
        grows("O(n²): pętla w pętli, każdy z każdym", "Szukasz klientów, którzy podali ten sam adres.",
              "foreach (var a in klienci)\n    foreach (var b in klienci)\n        if (a != b && a.Email == b.Email)\n            powtorzone.Add(a);", [room(cells=400, cols=20, n="20 klientów × 20 klientów"), count("400")], [
                  {"h": "Pierwszy klient sprawdza wszystkich", "say": "Wewnętrzna pętla przechodzi całą listę dla jednego klienta. To pierwszy wiersz na rysunku, dwadzieścia porównań.", "lines": [2, 3], "note": "Jeden klient, 20 porównań", "on": ["lista"], "set": {"lista": {"on": ["0-19"]}, "kroki": "20"}},
                  {"h": "I tak dwadzieścia razy", "say": "Zewnętrzna pętla powtarza to dla każdego. Dwa razy więcej klientów to cztery razy więcej pracy, a przy tysiącu jest już milion porównań. Zbiór `HashSet` z adresami zrobi to samo w jednym przejściu.", "lines": [1, 2], "note": "Cały kwadrat: 400 porównań", "on": ["lista", "kroki"], "set": {"lista": {"on": ["0-399"]}, "kroki": "400"}}]),
        grows("O(2ⁿ): jeden element więcej podwaja pracę", "Liczysz, na ile sposobów z podanych cen da się złożyć dokładnie 100 zł.",
              "int Sposoby(int i, int reszta)\n{\n    if (i == ceny.Length) return reszta == 0 ? 1 : 0;\n    return Sposoby(i + 1, reszta)\n         + Sposoby(i + 1, reszta - ceny[i]);\n}", [{"id": "slupki", "k": "bars", "n": "wywołania", "u": "", "at": [0, 0], "size": [2, 1], "rows": [{"l": "17 cen", "v": 131072}, {"l": "18 cen", "v": 262144}, {"l": "19 cen", "v": 524288}, {"l": "20 cen", "v": 1048576, "k": "bad"}]}], [
                  {"h": "Każda cena to dwie drogi", "say": "Cenę bierzesz albo pomijasz, więc funkcja woła samą siebie dwa razy. Każda z tych dróg znowu się dzieli, i tak przy każdej kolejnej cenie.", "lines": [4, 5], "note": "Bez tej ceny i z tą ceną", "on": ["slupki"]},
                  {"h": "Dwudziesta cena kosztuje pół miliona wywołań", "say": "Każdy słupek jest dwa razy wyższy od poprzedniego. Przy trzydziestu cenach robi się miliard. Ratuje zapamiętywanie wyników, które już były policzone.", "lines": [1, 1], "note": "20 cen: ponad milion wywołań", "on": ["slupki"]}]),
        {"a": "do", "h": "Klasę poznasz po kształcie kodu", "say": "Nie licz kroków. Popatrz, co dzieje się z danymi: czy trafiasz od razu, czy coś odrzucasz, czy przechodzisz wszystko, i ile razy.", "block": "table",
         "cols": ["klasa", "1000 elementów"], "rows": [
             {"l": "Odczyt po kluczu", "c": [{"t": "O(1)"}, {"t": "1", "k": "good"}]}, {"l": "Co krok połowa odpada", "c": [{"t": "O(log n)"}, {"t": "10", "k": "good"}]},
             {"l": "Jedna pętla", "c": [{"t": "O(n)"}, {"t": "1000"}]}, {"l": "Sortowanie", "c": [{"t": "O(n log n)"}, {"t": "10 000"}]},
             {"l": "Pętla w pętli", "c": [{"t": "O(n²)"}, {"t": "1 000 000", "k": "bad"}]}, {"l": "Dwa wywołania samej siebie", "c": [{"t": "O(2ⁿ)"}, {"t": "nie skończy się", "k": "bad"}]}], "pick": -1, "why": "", "from": "sum"}],
    "last": {"words": [{"w": "n", "is": "liczba elementów"}], "came": [], "offer": [{"a": "check", "t": "Jaką klasę ma ta funkcja?"}], "links": [], "goal": "", "now": "",
             "rule": "Pytaj, co się stanie, gdy danych będzie dwa razy więcej.", "not": "O(1) nie znaczy szybko. Znaczy, że czas nie rośnie razem z danymi.",
             "hook": {"t": "Szuflada z numerem, zgadywanie połówkami, kolejka do kasy, a na końcu każdy wita się z każdym.", "f": "key"}, "next": ["A co z pamięcią?", "Jak zejść z O(n²) do O(n)?"]},
}


def answer(x: dict) -> list:
    """As it is asked for by the reading page: the answer and its figure first, then the parts, and what closes it at the end."""
    return [x["first"], {"key": x["key"]}, *x["cards"], x["last"]]


def older(x: dict) -> list:
    """The same matter as the cards were asked for before: everything about it first, and at the end each card once more at two depths."""
    first, last = x["first"], x["last"]
    curve = {"id": "krzywa", "k": "plot", "n": "kroki", "at": [0, 0], "size": [2, 2], "x": ["5", "10", "15", "20"], "xn": "liczba elementów", "top": 100, "rows": [{"n": "O(1)", "v": [1, 1, 1, 1], "k": "quiet"}, {"n": "O(n)", "v": [5, 10, 15, 20], "k": "main"}, {"n": "O(n²)", "v": [25, 100, 225, 400], "k": "quiet"}]}

    def plain(card: dict) -> dict:
        if card.get("block") != "walk" or not any(i["k"] == "cells" for i in card["scene"]["items"]):
            return card
        return {**card, "scene": {"items": [curve], "links": []}, "steps": [{**s, "set": {}, "on": ["krzywa"]} for s in card["steps"]]}

    cards = [plain(c) for c in x["cards"]]
    return [{"kick": first["kick"], "for": first["for"]}, {"title": first["title"], "gist": first["gist"], **{k: last[k] for k in ("came", "words", "offer", "links", "goal", "now")}}, *cards,
            {k: last[k] for k in ("rule", "not", "hook", "next")}, *({"card": n, "level": d, "say": f"{c['say'].split(chr(10))[0]}"} for d in ("deep", "easy") for n, c in enumerate(cards, 1))]
