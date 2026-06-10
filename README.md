# Przewrotka

Turowa gra 1v1: przetaczaj kostkę po wspólnej planszy 5×5, znakuj pola górną
ścianką, przejmuj pola przeciwnika wyższą wartością. Bez losowości — czysta
taktyka przestrzenna.

## Uruchomienie

    npm start          # http://localhost:8080

Tryby:
- **Hot-seat** — dwóch graczy przy jednym komputerze.
- **Online** — „Stwórz pokój" i wyślij link znajomemu. Działa przez WebRTC
  (PeerJS, publiczny serwer sygnalizacyjny) — bez własnego backendu; wystarczy
  hosting statyczny (np. GitHub Pages).

## Zasady

- W turze przetaczasz swoją kostkę o jedno pole (kostka fizycznie obraca się
  przez krawędź). Pole, na którym wylądujesz, dostaje twój kolor i wartość
  równą nowej górnej ściance.
- Lądowanie na własnym polu nadpisuje wartość — także w dół.
- Pole przeciwnika przejmiesz tylko **ostro wyższą** ścianką. Na pole, gdzie
  stoi kostka przeciwnika, nie wjedziesz.
- Brak legalnego ruchu = utrata tury.
- Koniec: pełna plansza albo 40 tur. Wygrywa suma wartości własnych pól;
  remis rozstrzyga liczba pól.

## Testy

    npm test           # logika gry, node --test (Node 18+)

## Struktura

- `js/game.js` — czysta, deterministyczna logika (jedyne źródło prawdy reguł)
- `js/ui.js` — render: plansza, kostki CSS 3D, podświetlenia
- `js/net.js` — cienka warstwa na PeerJS; host jest autorytetem, gość wysyła
  tylko swoje ruchy
- `js/main.js` — orkiestracja trybów
