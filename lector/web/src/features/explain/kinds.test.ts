import { expect, test } from 'vitest'
import { asksAll } from './kinds'

/* A list with a line for each of them is only for who asks about each of them. */
test.each([
  'wytłumacz mi wszystkich 15 consumerów', 'co robi każdy consumer', 'jakie są endpointy', 'opisz te 5 endpointów', 'opisz moduły', 'podsumuj każdy moduł', 'explain the 4 workers',
  'opisz te trzy opcje', 'każda pozycja z rachunku po kolei', 'wyjaśnij te cztery przyczyny', 'wytłumacz każdą decyzję', 'describe the three causes',
])('asks about each: %s', (q) => expect(asksAll(q)).toBe(true))

test.each([
  'co robi linia 42 w pliku orders', 'co znaczy 500 z endpointu refunds', 'podsumuj wszystkie zmiany', 'wszystkie zmiany w skrócie', 'porównaj 2 opcje', 'która z 3 opcji lepsza',
  'wszystkie testy przechodzą?', 'dlaczego wszystkie testy padają', 'która z trzech opcji lepsza', 'porównaj trzy podejścia', 'jaki jest koszt NAT', 'co było przyczyną błędu', 'problem z trzema testami',
])('wants one answer: %s', (q) => expect(asksAll(q)).toBe(false))
