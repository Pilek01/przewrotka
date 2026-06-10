# Przewrotka — design gry

Data: 2026-06-09
Status: zatwierdzony

## Czym jest gra

Autorska turowa gra 1v1. Wspólna plansza 5×5, każdy gracz steruje jedną dużą
kostką k6, którą przetacza po planszy, znakując pola i przejmując pola
przeciwnika. Bez losowości — czysta taktyka przestrzenna.

Tryby: hot-seat (jeden komputer) oraz online przez link (PeerJS, P2P, bez
własnego backendu).

## Zasady

- Plansza 5×5. Gracze startują kostkami w przeciwległych rogach (0,0) i (4,4).
- Kostka to standardowa k6: przeciwległe ścianki sumują się do 7. Orientacja
  startowa: 1 na górze, 2 do "północy", 3 na "wschód" (lustrzanie dla drugiego
  gracza — symetria startu).
- W turze gracz przetacza kostkę o jedno pole ortogonalnie. Kostka obraca się
  przez krawędź — górna ścianka zmienia się deterministycznie.
- Pole, na którym kostka wyląduje, dostaje kolor gracza i wartość = nowa górna
  ścianka. Lądowanie na własnym polu nadpisuje wartość (także w dół).
- Wjazd na pole przeciwnika jest legalny tylko, gdy nowa górna ścianka będzie
  ostro większa niż wartość pola — wtedy pole zostaje przejęte. Inaczej ruch
  jest nielegalny.
- Nie można wjechać na pole, na którym stoi kostka przeciwnika.
- Brak legalnego ruchu = utrata tury.
- Koniec gry: wszystkie 25 pól zajęte albo 40 tur łącznie. Wygrywa suma
  wartości własnych pól; przy remisie liczba pól; dalej remis.

## Technologia

- Vanilla HTML + CSS + JS, bez bundlera i frameworka. Hosting statyczny
  (np. GitHub Pages).
- Podział: logika gry (stan, orientacja kostki, walidacja, wynik) oddzielona
  od UI i od sieci. Logika jest czysta i deterministyczna → testowalna.
- Online: PeerJS (WebRTC P2P, darmowy publiczny serwer sygnalizacyjny).
  Host tworzy pokój, link `index.html#<peerId>` trafia do gościa. Host jest
  autorytetem: waliduje ruchy, gość wysyła tylko "ruch na pole (x,y)".
- Hot-seat: ta sama logika, dwóch graczy na zmianę przy jednym ekranie.

## UI

- Ekran startowy: wybór trybu (hot-seat / stwórz pokój / dołącz z linku).
- Plansza z kostkami jako sześciany w CSS 3D — animacja fizycznego
  przetaczania przez krawędź.
- Podświetlenie legalnych ruchów; hover na polu pokazuje, jaka ścianka
  wyląduje na górze.
- Pasek wyniku na żywo, wyraźny wskaźnik czyja tura.
- Ekran końcowy: wynik + rewanż.

## Przypadki brzegowe

- Zerwane połączenie online → komunikat "przeciwnik się rozłączył" + opcja
  nowego pokoju.
- Trzecia osoba / druga karta na link zajętego pokoju → odrzucenie.
- Brak legalnych ruchów obu graczy z rzędu → koniec gry (zliczenie punktów).
