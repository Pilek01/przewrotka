# Przewrotka — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Turowa gra 1v1 „Przewrotka" — przetaczanie kostki k6 po wspólnej planszy 5×5, hot-seat + online przez link (PeerJS), bez backendu.

**Architecture:** Czysta, deterministyczna logika gry w `js/game.js` (ES module, pokryta testami `node --test`). UI w `js/ui.js` (DOM + CSS 3D kostki), sieć w `js/net.js` (PeerJS, host = autorytet), orkiestracja w `js/main.js`. Strona statyczna, zero zależności poza PeerJS z CDN.

**Tech Stack:** Vanilla HTML/CSS/JS (ES modules), Node 18+ wbudowany test runner (`node --test`), PeerJS 1.5 (CDN). Serwer dev: `npx -y http-server`.

**Design doc:** `docs/plans/2026-06-09-przewrotka-design.md`

**Konwencje współrzędnych:** plansza 5×5, `x` rośnie na wschód (w prawo), `y` rośnie na południe (w dół). P0 startuje na (0,0) — lewy górny róg, P1 na (4,4). Kierunki: N=(0,-1), S=(0,1), E=(1,0), W=(-1,0). Orientacja kostki to `{top, north, east}`; przeciwległe ścianki sumują się do 7 (bottom=7-top itd.).

---

### Task 1: Scaffold projektu

**Files:**
- Create: `package.json`
- Create: `.gitignore`

**Step 1: Sprawdź wersję Node**

Run: `node --version`
Expected: v18+ (potrzebny wbudowany `node --test`). Jeśli brak — zatrzymaj się i zgłoś.

**Step 2: Utwórz package.json**

```json
{
  "name": "przewrotka",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test tests/",
    "start": "npx -y http-server -p 8080 -c-1"
  }
}
```

**Step 3: Utwórz .gitignore**

```
node_modules/
```

**Step 4: Commit**

```bash
git add package.json .gitignore
git commit -m "chore: scaffold projektu"
```

---

### Task 2: Logika przetaczania kostki (`rollDie`)

**Files:**
- Create: `js/game.js`
- Test: `tests/game.test.mjs`

Fizyka przetoczenia przez krawędź — przy przetoczeniu na północ: ścianka północna idzie na spód, górna na północ, więc nowy top = stara południowa = `7 - north`.

**Step 1: Napisz failujące testy**

```js
// tests/game.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rollDie } from '../js/game.js';

const start = { top: 1, north: 2, east: 3 };

test('rollDie N: top staje się dawną ścianką południową', () => {
  assert.deepEqual(rollDie(start, 'N'), { top: 5, north: 1, east: 3 });
});

test('rollDie S: top staje się dawną ścianką północną', () => {
  assert.deepEqual(rollDie(start, 'S'), { top: 2, north: 6, east: 3 });
});

test('rollDie E: top staje się dawną ścianką zachodnią', () => {
  assert.deepEqual(rollDie(start, 'E'), { top: 4, north: 2, east: 1 });
});

test('rollDie W: top staje się dawną ścianką wschodnią', () => {
  assert.deepEqual(rollDie(start, 'W'), { top: 3, north: 2, east: 6 });
});

test('rollDie: N potem S wraca do stanu wyjściowego', () => {
  assert.deepEqual(rollDie(rollDie(start, 'N'), 'S'), start);
});

test('rollDie: 4x w tę samą stronę = pełny obrót', () => {
  let d = start;
  for (let i = 0; i < 4; i++) d = rollDie(d, 'E');
  assert.deepEqual(d, start);
});
```

**Step 2: Uruchom — ma failować**

Run: `npm test`
Expected: FAIL — `Cannot find module '../js/game.js'` (lub brak eksportu `rollDie`).

**Step 3: Minimalna implementacja**

```js
// js/game.js
export function rollDie(die, dir) {
  const { top, north, east } = die;
  switch (dir) {
    case 'N': return { top: 7 - north, north: top, east };
    case 'S': return { top: north, north: 7 - top, east };
    case 'E': return { top: 7 - east, north, east: top };
    case 'W': return { top: east, north, east: 7 - top };
    default: throw new Error(`nieznany kierunek: ${dir}`);
  }
}
```

**Step 4: Testy mają przejść**

Run: `npm test`
Expected: 6 PASS.

**Step 5: Commit**

```bash
git add js/game.js tests/game.test.mjs
git commit -m "feat: rollDie - deterministyczne przetaczanie kostki"
```

---

### Task 3: Stan początkowy gry (`createGame`)

**Files:**
- Modify: `js/game.js`
- Test: `tests/game.test.mjs`

**Step 1: Dopisz failujące testy**

```js
import { rollDie, createGame, SIZE } from '../js/game.js';

test('createGame: plansza 5x5, pola puste', () => {
  const g = createGame();
  assert.equal(g.board.length, SIZE);
  assert.equal(g.board[0].length, SIZE);
  assert.deepEqual(g.board[2][3], { owner: null, value: 0 });
});

test('createGame: kostki w przeciwległych rogach, P1 obrócona o 180°', () => {
  const g = createGame();
  assert.deepEqual(g.dice[0], { x: 0, y: 0, top: 1, north: 2, east: 3 });
  assert.deepEqual(g.dice[1], { x: 4, y: 4, top: 1, north: 5, east: 4 });
});

test('createGame: zaczyna gracz 0, tura 0, gra trwa', () => {
  const g = createGame();
  assert.equal(g.current, 0);
  assert.equal(g.turn, 0);
  assert.equal(g.over, false);
});
```

**Step 2: Uruchom — ma failować**

Run: `npm test`
Expected: FAIL — brak eksportu `createGame`/`SIZE`.

**Step 3: Implementacja**

```js
export const SIZE = 5;
export const MAX_TURNS = 40;

export function createGame() {
  return {
    board: Array.from({ length: SIZE }, () =>
      Array.from({ length: SIZE }, () => ({ owner: null, value: 0 }))),
    // P1 = ta sama kostka obrócona o 180° wokół osi pionowej (symetria startu)
    dice: [
      { x: 0, y: 0, top: 1, north: 2, east: 3 },
      { x: 4, y: 4, top: 1, north: 5, east: 4 },
    ],
    current: 0,
    turn: 0,
    over: false,
  };
}
```

**Step 4: Testy mają przejść**

Run: `npm test` — Expected: PASS (9 testów).

**Step 5: Commit**

```bash
git add js/game.js tests/game.test.mjs
git commit -m "feat: createGame - stan poczatkowy"
```

---

### Task 4: Legalne ruchy (`legalMoves`)

**Files:**
- Modify: `js/game.js`
- Test: `tests/game.test.mjs`

Reguły: cel w granicach planszy; nie pole z kostką przeciwnika; pole przeciwnika tylko gdy nowy top OSTRO większy od wartości pola; puste i własne zawsze legalne. Każdy ruch zwraca też `top` (do podglądu w UI).

**Step 1: Dopisz failujące testy**

```js
import { rollDie, createGame, legalMoves, SIZE } from '../js/game.js';

test('legalMoves: z rogu (0,0) są 2 ruchy — S i E', () => {
  const g = createGame();
  const dirs = legalMoves(g).map(m => m.dir).sort();
  assert.deepEqual(dirs, ['E', 'S']);
});

test('legalMoves: każdy ruch niesie docelowy top', () => {
  const g = createGame();
  const east = legalMoves(g).find(m => m.dir === 'E');
  // top=1,east=3 -> po E top = 7-3 = 4
  assert.deepEqual(east, { x: 1, y: 0, dir: 'E', top: 4 });
});

test('legalMoves: nie można wejść na pole z kostką przeciwnika', () => {
  const g = createGame();
  g.dice[1] = { ...g.dice[1], x: 1, y: 0 }; // wróg tuż obok
  const dirs = legalMoves(g).map(m => m.dir);
  assert.ok(!dirs.includes('E'));
});

test('legalMoves: pole wroga wymaga ostro wyższej ścianki', () => {
  const g = createGame();
  // po E nowy top = 4
  g.board[0][1] = { owner: 1, value: 4 }; // równe -> zakaz
  assert.ok(!legalMoves(g).some(m => m.dir === 'E'));
  g.board[0][1] = { owner: 1, value: 3 }; // niższe -> wolno
  assert.ok(legalMoves(g).some(m => m.dir === 'E'));
});

test('legalMoves: własne pole zawsze legalne, nawet o wyższej wartości', () => {
  const g = createGame();
  g.board[0][1] = { owner: 0, value: 6 };
  assert.ok(legalMoves(g).some(m => m.dir === 'E'));
});
```

**Step 2: Uruchom — ma failować**

Run: `npm test` — Expected: FAIL, brak `legalMoves`.

**Step 3: Implementacja**

```js
const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };

export function legalMoves(state, player = state.current) {
  const die = state.dice[player];
  const foe = state.dice[1 - player];
  const moves = [];
  for (const [dir, [dx, dy]] of Object.entries(DIRS)) {
    const x = die.x + dx, y = die.y + dy;
    if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) continue;
    if (x === foe.x && y === foe.y) continue;
    const { top } = rollDie(die, dir);
    const cell = state.board[y][x];
    if (cell.owner !== null && cell.owner !== player && top <= cell.value) continue;
    moves.push({ x, y, dir, top });
  }
  return moves;
}
```

**Step 4: Testy mają przejść**

Run: `npm test` — Expected: PASS (14 testów).

**Step 5: Commit**

```bash
git add js/game.js tests/game.test.mjs
git commit -m "feat: legalMoves - walidacja ruchow i przejec"
```

---

### Task 5: Wykonanie ruchu, pomijanie tury, koniec gry (`applyMove`)

**Files:**
- Modify: `js/game.js`
- Test: `tests/game.test.mjs`

`applyMove` mutuje stan: przesuwa kostkę, znakuje pole, inkrementuje turę, przekazuje ruch dalej. `advance`: koniec gdy plansza pełna lub `turn >= MAX_TURNS`; jeśli następny gracz nie ma ruchu — traci turę; jeśli obaj — koniec.

**Step 1: Dopisz failujące testy**

```js
import { rollDie, createGame, legalMoves, applyMove, SIZE, MAX_TURNS } from '../js/game.js';

test('applyMove: przesuwa kostkę, znakuje pole nowym topem, zmienia gracza', () => {
  const g = createGame();
  applyMove(g, 1, 0); // P0 toczy na E, top = 4
  assert.deepEqual(g.dice[0], { x: 1, y: 0, top: 4, north: 2, east: 1 });
  assert.deepEqual(g.board[0][1], { owner: 0, value: 4 });
  assert.equal(g.current, 1);
  assert.equal(g.turn, 1);
});

test('applyMove: nielegalny ruch rzuca błąd', () => {
  const g = createGame();
  assert.throws(() => applyMove(g, 3, 3), /illegal/);
});

test('applyMove: przejęcie nadpisuje pole wroga', () => {
  const g = createGame();
  g.board[0][1] = { owner: 1, value: 2 };
  applyMove(g, 1, 0); // top 4 > 2
  assert.deepEqual(g.board[0][1], { owner: 0, value: 4 });
});

test('applyMove: lądowanie na własnym polu nadpisuje wartość także w dół', () => {
  const g = createGame();
  g.board[0][1] = { owner: 0, value: 6 };
  applyMove(g, 1, 0);
  assert.equal(g.board[0][1].value, 4);
});

test('applyMove: gracz bez ruchów traci turę', () => {
  const g = createGame();
  // Zablokuj P1 (4,4): sąsiednie pola wroga o wartości 6 -> brak legalnych ruchów
  g.board[4][3] = { owner: 0, value: 6 };
  g.board[3][4] = { owner: 0, value: 6 };
  applyMove(g, 1, 0); // ruch P0
  assert.equal(g.current, 0); // P1 pominięty, znowu P0
  assert.equal(g.over, false);
});

test('applyMove: koniec po MAX_TURNS', () => {
  const g = createGame();
  g.turn = MAX_TURNS - 1;
  applyMove(g, 1, 0);
  assert.equal(g.over, true);
});

test('applyMove: koniec gdy plansza pełna', () => {
  const g = createGame();
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++)
    g.board[y][x] = { owner: 1, value: 1 }; // wszystko zajęte niską wartością
  applyMove(g, 1, 0); // P0 przejmuje (1,0) topem 4 — plansza nadal pełna
  assert.equal(g.over, true);
});
```

**Step 2: Uruchom — ma failować**

Run: `npm test` — Expected: FAIL, brak `applyMove`.

**Step 3: Implementacja**

```js
export function applyMove(state, x, y) {
  const m = legalMoves(state).find(mv => mv.x === x && mv.y === y);
  if (!m) throw new Error('illegal move');
  const die = state.dice[state.current];
  const rolled = rollDie(die, m.dir);
  state.dice[state.current] = { x, y, ...rolled };
  state.board[y][x] = { owner: state.current, value: rolled.top };
  state.turn += 1;
  advance(state);
  return state;
}

function isBoardFull(state) {
  return state.board.every(row => row.every(c => c.owner !== null));
}

function advance(state) {
  if (isBoardFull(state) || state.turn >= MAX_TURNS) { state.over = true; return; }
  state.current = 1 - state.current;
  if (legalMoves(state).length > 0) return;
  state.current = 1 - state.current; // przeciwnik traci turę
  if (legalMoves(state).length === 0) state.over = true; // nikt nie może grać
}
```

**Step 4: Testy mają przejść**

Run: `npm test` — Expected: PASS (21 testów).

**Step 5: Commit**

```bash
git add js/game.js tests/game.test.mjs
git commit -m "feat: applyMove - wykonanie ruchu, pomijanie tury, koniec gry"
```

---

### Task 6: Punktacja i zwycięzca (`scores`, `winner`)

**Files:**
- Modify: `js/game.js`
- Test: `tests/game.test.mjs`

**Step 1: Dopisz failujące testy**

```js
import { /* ...dotychczasowe... */ scores, winner } from '../js/game.js';

test('scores: suma wartości i liczba pól per gracz', () => {
  const g = createGame();
  g.board[0][0] = { owner: 0, value: 5 };
  g.board[0][1] = { owner: 0, value: 3 };
  g.board[4][4] = { owner: 1, value: 6 };
  assert.deepEqual(scores(g), [{ sum: 8, cells: 2 }, { sum: 6, cells: 1 }]);
});

test('winner: wyższa suma wygrywa', () => {
  const g = createGame();
  g.board[0][0] = { owner: 0, value: 2 };
  g.board[4][4] = { owner: 1, value: 6 };
  assert.equal(winner(g), 1);
});

test('winner: przy równej sumie decyduje liczba pól', () => {
  const g = createGame();
  g.board[0][0] = { owner: 0, value: 3 };
  g.board[0][1] = { owner: 0, value: 3 };
  g.board[4][4] = { owner: 1, value: 6 };
  assert.equal(winner(g), 0);
});

test('winner: pełny remis daje null', () => {
  const g = createGame();
  g.board[0][0] = { owner: 0, value: 4 };
  g.board[4][4] = { owner: 1, value: 4 };
  assert.equal(winner(g), null);
});
```

**Step 2: Uruchom — ma failować**

Run: `npm test` — Expected: FAIL, brak `scores`/`winner`.

**Step 3: Implementacja**

```js
export function scores(state) {
  const s = [{ sum: 0, cells: 0 }, { sum: 0, cells: 0 }];
  for (const row of state.board) for (const c of row)
    if (c.owner !== null) { s[c.owner].sum += c.value; s[c.owner].cells += 1; }
  return s;
}

export function winner(state) {
  const [a, b] = scores(state);
  if (a.sum !== b.sum) return a.sum > b.sum ? 0 : 1;
  if (a.cells !== b.cells) return a.cells > b.cells ? 0 : 1;
  return null;
}
```

**Step 4: Testy mają przejść**

Run: `npm test` — Expected: PASS (25 testów).

**Step 5: Commit**

```bash
git add js/game.js tests/game.test.mjs
git commit -m "feat: scores i winner - punktacja z tiebreakiem"
```

---

### Task 7: Strona, plansza i kostki 3D (render statyczny)

**Files:**
- Create: `index.html`
- Create: `css/style.css`
- Create: `js/ui.js`

UI bez logiki — czysty render stanu. Kostka = sześcian CSS 3D; obrót akumulowany przez PREPEND rotacji w osiach świata do `transform` (wtedy kolejne przetoczenia zawsze działają w układzie planszy). Mapowanie ścianek przy transformacji bazowej (identyczność): top=1, bottom=6, north(tył)=2, south(przód)=5, east=3, west=4.

**Step 1: index.html**

```html
<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Przewrotka</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <div id="menu" class="screen">
    <h1>Przewrotka</h1>
    <p class="tagline">Przetaczaj kostkę. Znakuj pola. Przejmuj wyższą ścianką.</p>
    <button id="btn-hotseat">🪑 Hot-seat (1 komputer)</button>
    <button id="btn-host">🔗 Stwórz pokój online</button>
    <div id="host-info" class="hidden">
      <p>Wyślij ten link znajomemu:</p>
      <div class="linkrow">
        <input id="room-link" readonly>
        <button id="btn-copy">Kopiuj</button>
      </div>
      <p class="muted">Czekam na przeciwnika…</p>
    </div>
    <p id="menu-error" class="error hidden"></p>
  </div>

  <div id="game" class="screen hidden">
    <div id="status"></div>
    <div id="scorebar">
      <span id="score-0" class="score p0">0</span>
      <span id="turns" class="muted"></span>
      <span id="score-1" class="score p1">0</span>
    </div>
    <div id="board-tilt"><div id="board"></div></div>
  </div>

  <div id="endscreen" class="screen hidden">
    <h2 id="end-title"></h2>
    <p id="end-score"></p>
    <button id="btn-rematch">Rewanż</button>
    <button id="btn-menu">Menu</button>
  </div>

  <script src="https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js"></script>
  <script type="module" src="js/main.js"></script>
</body>
</html>
```

**Step 2: css/style.css**

```css
:root {
  --bg: #14181f;
  --panel: #1d242e;
  --cell: #232c38;
  --cell-edge: #2e3947;
  --p0: #e8554e;
  --p0-soft: #5a2826;
  --p1: #3aa0e8;
  --p1-soft: #1f3a4e;
  --text: #e8e4da;
  --muted: #8a93a0;
  --cellpx: 86px;
  --gap: 8px;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 50% 20%, #1b222c, var(--bg) 70%);
  color: var(--text);
  font-family: system-ui, sans-serif;
}

.hidden { display: none !important; }
.screen { text-align: center; }
.muted { color: var(--muted); }
.error { color: var(--p0); }

h1 { font-size: 3rem; letter-spacing: 0.08em; margin-bottom: 0.2em; }
.tagline { color: var(--muted); margin-bottom: 2em; }

button {
  display: block;
  margin: 0.6em auto;
  padding: 0.8em 2em;
  font-size: 1.05rem;
  color: var(--text);
  background: var(--panel);
  border: 1px solid var(--cell-edge);
  border-radius: 10px;
  cursor: pointer;
}
button:hover { border-color: var(--muted); }

.linkrow { display: flex; gap: 8px; justify-content: center; }
.linkrow input {
  width: 280px; padding: 0.6em;
  background: var(--cell); color: var(--text);
  border: 1px solid var(--cell-edge); border-radius: 8px;
}
.linkrow button { margin: 0; }

#status { font-size: 1.2rem; min-height: 1.6em; margin-bottom: 0.4em; }
#scorebar {
  display: flex; justify-content: center; align-items: center;
  gap: 2em; margin-bottom: 1em; font-size: 1.4rem; font-weight: 700;
}
.score.p0 { color: var(--p0); }
.score.p1 { color: var(--p1); }
#turns { font-size: 0.9rem; font-weight: 400; }

/* --- plansza w rzucie 3D --- */
#board-tilt { perspective: 1100px; }
#board {
  position: relative;
  display: grid;
  grid-template-columns: repeat(5, var(--cellpx));
  grid-template-rows: repeat(5, var(--cellpx));
  gap: var(--gap);
  transform: rotateX(38deg);
  transform-style: preserve-3d;
}

.cell {
  background: var(--cell);
  border: 1px solid var(--cell-edge);
  border-radius: 8px;
  display: grid; place-items: center;
  font-size: 1.6rem; font-weight: 700;
  color: var(--muted);
  user-select: none;
}
.cell.owned-0 { background: var(--p0-soft); color: var(--p0); border-color: var(--p0); }
.cell.owned-1 { background: var(--p1-soft); color: var(--p1); border-color: var(--p1); }
.cell.legal { cursor: pointer; box-shadow: inset 0 0 0 3px #e8e4da55; }
.cell.legal:hover { box-shadow: inset 0 0 0 3px #e8e4dacc; }
.cell .preview { font-size: 1rem; opacity: 0.7; }

/* --- kostka 3D --- */
.die-wrap {
  position: absolute;
  width: var(--cellpx); height: var(--cellpx);
  transform-style: preserve-3d;
  transition: left 0.45s ease, top 0.45s ease;
  pointer-events: none;
  left: 0; top: 0;
}
.die {
  position: absolute; inset: 12%;
  transform-style: preserve-3d;
  transition: transform 0.45s ease;
  /* uniesienie nad planszę */
  translate: 0 0 calc(var(--cellpx) * 0.38);
}
.face {
  position: absolute; inset: 0;
  display: grid; place-items: center;
  font-size: 1.7rem; font-weight: 800;
  border-radius: 10px;
  border: 2px solid #00000033;
  backface-visibility: hidden;
}
.die.p0 .face { background: var(--p0); color: #fff; }
.die.p1 .face { background: var(--p1); color: #fff; }
/* sześcian o boku 76% komórki; połowa = 38% -> wypychanie ścianek */
.face-1 { transform: rotateX(90deg)  translateZ(calc(var(--cellpx) * 0.38)); } /* top */
.face-6 { transform: rotateX(-90deg) translateZ(calc(var(--cellpx) * 0.38)); } /* bottom */
.face-2 { transform: rotateX(180deg) translateZ(calc(var(--cellpx) * 0.38)); } /* north (tył) */
.face-5 { transform: translateZ(calc(var(--cellpx) * 0.38)); }                 /* south (przód) */
.face-3 { transform: rotateY(90deg)  translateZ(calc(var(--cellpx) * 0.38)); } /* east */
.face-4 { transform: rotateY(-90deg) translateZ(calc(var(--cellpx) * 0.38)); } /* west */
```

UWAGA: mapowanie `face-*` i osie rotacji trzeba zweryfikować wizualnie w Task 8 (Step 4) i w razie potrzeby poprawić znaki/mapping, aż widok zgadza się z `state.dice[i].top`.

**Step 3: js/ui.js**

```js
// js/ui.js — czysty render, zero logiki gry
import { SIZE, MAX_TURNS, scores } from './game.js';

const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status');
const CELL = () => boardEl.querySelector('.cell').offsetWidth + 8; // cellpx + gap

// prepend rotacji w osiach świata — kolejne przetoczenia zawsze względem planszy
const ROT = {
  N: 'rotateX(90deg)',
  S: 'rotateX(-90deg)',
  E: 'rotateY(90deg)',
  W: 'rotateY(-90deg)',
};

let cells = [];           // [y][x] -> element
let dieEls = [];          // [player] -> { wrap, die, transform }
let onCellClick = null;

export function setCellClickHandler(fn) { onCellClick = fn; }

export function buildBoard() {
  boardEl.innerHTML = '';
  cells = [];
  for (let y = 0; y < SIZE; y++) {
    const row = [];
    for (let x = 0; x < SIZE; x++) {
      const el = document.createElement('div');
      el.className = 'cell';
      el.dataset.x = x;
      el.dataset.y = y;
      el.addEventListener('click', () => onCellClick && onCellClick(x, y));
      boardEl.appendChild(el);
      row.push(el);
    }
    cells.push(row);
  }
  dieEls = [0, 1].map(p => {
    const wrap = document.createElement('div');
    wrap.className = 'die-wrap';
    const die = document.createElement('div');
    die.className = `die p${p}`;
    for (let f = 1; f <= 6; f++) {
      const face = document.createElement('div');
      face.className = `face face-${f}`;
      face.textContent = f;
      die.appendChild(face);
    }
    wrap.appendChild(die);
    boardEl.appendChild(wrap);
    // P1 startuje obrócony o 180° wokół osi pionowej (zgodnie z createGame)
    const transform = p === 1 ? 'rotateZ(180deg)' : '';
    die.style.transform = transform;
    return { wrap, die, transform };
  });
}

export function positionDie(player, x, y, animate = true) {
  const { wrap } = dieEls[player];
  if (!animate) wrap.style.transition = 'none';
  wrap.style.left = `${x * CELL()}px`;
  wrap.style.top = `${y * CELL()}px`;
  if (!animate) requestAnimationFrame(() => (wrap.style.transition = ''));
}

export function rollDieVisual(player, dir) {
  const d = dieEls[player];
  d.transform = `${ROT[dir]} ${d.transform}`;
  d.die.style.transform = d.transform;
}

export function resetDiceVisual(state) {
  dieEls.forEach((d, p) => {
    d.transform = p === 1 ? 'rotateZ(180deg)' : '';
    d.die.style.transform = d.transform;
    positionDie(p, state.dice[p].x, state.dice[p].y, false);
  });
}

export function renderBoard(state) {
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const cell = state.board[y][x];
    const el = cells[y][x];
    el.className = 'cell' + (cell.owner !== null ? ` owned-${cell.owner}` : '');
    el.textContent = cell.owner !== null ? cell.value : '';
  }
}

export function renderLegalMoves(moves) {
  for (const m of moves) {
    const el = cells[m.y][m.x];
    el.classList.add('legal');
    const prev = document.createElement('span');
    prev.className = 'preview';
    prev.textContent = `→${m.top}`;
    el.appendChild(prev);
  }
}

export function renderScore(state) {
  const [a, b] = scores(state);
  document.getElementById('score-0').textContent = a.sum;
  document.getElementById('score-1').textContent = b.sum;
  document.getElementById('turns').textContent = `tura ${state.turn}/${MAX_TURNS}`;
}

export function setStatus(text, player = null) {
  statusEl.textContent = text;
  statusEl.className = player === null ? '' : `score p${player}`;
}

export function showScreen(id) {
  for (const s of ['menu', 'game', 'endscreen'])
    document.getElementById(s).classList.toggle('hidden', s !== id);
}
```

**Step 4: Tymczasowy js/main.js (smoke test renderu)**

```js
// js/main.js — na razie tylko smoke test renderu (rozbudowa w Task 8)
import { createGame, legalMoves } from './game.js';
import * as ui from './ui.js';

const state = createGame();
ui.showScreen('game');
ui.buildBoard();
ui.renderBoard(state);
ui.resetDiceVisual(state);
ui.renderLegalMoves(legalMoves(state));
ui.renderScore(state);
ui.setStatus('Render OK');
```

**Step 5: Weryfikacja manualna**

Run: `npm start`, otwórz `http://localhost:8080`.
Expected: pochylona plansza 5×5, czerwona kostka w lewym górnym rogu (1 na górze), niebieska w prawym dolnym, dwa podświetlone pola z podglądem `→n` przy czerwonej kostce. Zero błędów w konsoli.

**Step 6: Commit**

```bash
git add index.html css/style.css js/ui.js js/main.js
git commit -m "feat: plansza i kostki 3D - render statyczny"
```

---

### Task 8: Hot-seat — pełna pętla gry

**Files:**
- Modify: `js/main.js` (przepisanie na właściwą orkiestrację)

**Step 1: Implementacja js/main.js**

```js
import { createGame, legalMoves, applyMove, scores, winner, MAX_TURNS } from './game.js';
import * as ui from './ui.js';

const PLAYER_NAME = ['Czerwony', 'Niebieski'];
let state = null;
let mode = null; // 'hotseat' | 'host' | 'guest' (online w Task 9)

document.getElementById('btn-hotseat').addEventListener('click', () => {
  mode = 'hotseat';
  startGame();
});
document.getElementById('btn-rematch').addEventListener('click', () => startGame());
document.getElementById('btn-menu').addEventListener('click', () => {
  ui.showScreen('menu');
  location.hash = '';
});

function startGame() {
  state = createGame();
  ui.showScreen('game');
  ui.buildBoard();
  ui.setCellClickHandler(handleCellClick);
  ui.resetDiceVisual(state);
  refresh();
}

function handleCellClick(x, y) {
  if (!state || state.over) return;
  const m = legalMoves(state).find(mv => mv.x === x && mv.y === y);
  if (!m) return;
  const player = state.current;
  applyMove(state, x, y);
  ui.rollDieVisual(player, m.dir);
  ui.positionDie(player, x, y);
  refresh();
}

function refresh() {
  ui.renderBoard(state);
  ui.renderScore(state);
  if (state.over) {
    // poczekaj aż dojedzie animacja ostatniego ruchu
    setTimeout(showEnd, 550);
    return;
  }
  ui.renderLegalMoves(legalMoves(state));
  ui.setStatus(`Ruch: ${PLAYER_NAME[state.current]}`, state.current);
}

function showEnd() {
  const w = winner(state);
  const [a, b] = scores(state);
  document.getElementById('end-title').textContent =
    w === null ? 'Remis!' : `Wygrywa ${PLAYER_NAME[w]}!`;
  document.getElementById('end-score').textContent =
    `${a.sum} pkt (${a.cells} pól) — ${b.sum} pkt (${b.cells} pól)`;
  ui.showScreen('endscreen');
}
```

**Step 2: Testy logiki nadal przechodzą**

Run: `npm test` — Expected: 25 PASS.

**Step 3: Weryfikacja manualna — pełna gra hot-seat**

Run: `npm start`, otwórz `http://localhost:8080`, kliknij Hot-seat.
Sprawdź:
- klik w podświetlone pole przesuwa kostkę z animacją przetoczenia,
- pole pod kostką dostaje kolor i wartość,
- tury się zmieniają (status i kolor),
- przejęcie pola wroga działa tylko przy wyższej ściance (pole bez podświetlenia = nieklikalne),
- wynik na żywo się aktualizuje,
- gra kończy się ekranem końcowym (najszybciej: dograj do 40 tur), Rewanż działa.

**Step 4: KRYTYCZNE — synchronizacja wizualna kostki z logiką**

Wykonaj kilkanaście ruchów w różnych kierunkach i przy każdym porównaj górną ściankę kostki 3D z wartością wpisaną na polu (one muszą być identyczne). Jeśli się rozjeżdżają — popraw znaki w `ROT` w `js/ui.js` i/lub mapowanie `face-*` w CSS, aż będzie 100% zgodności we wszystkich 4 kierunkach dla obu graczy. To jedyna część projektu, gdzie znaki rotacji CSS trzeba ustalić empirycznie.

**Step 5: Commit**

```bash
git add js/main.js js/ui.js css/style.css
git commit -m "feat: hot-seat - pelna petla gry z animacja"
```

---

### Task 9: Online przez link (PeerJS)

**Files:**
- Create: `js/net.js`
- Modify: `js/main.js`

Architektura: host tworzy `Peer`, link = `url#<peerId>`. Gość łączy się po ID. Host jest autorytetem: wykonuje `applyMove` u siebie i wysyła pełny stan + ostatni ruch; gość wysyła tylko `{type:'move', x, y}` i renderuje stan od hosta. Host gra jako P0, gość jako P1.

**Step 1: js/net.js**

```js
// js/net.js — cienka warstwa na PeerJS (global Peer z CDN)
let peer = null;
let conn = null;

export function host({ onReady, onConnect, onMessage, onClose, onError }) {
  peer = new Peer();
  peer.on('open', id => onReady(id));
  peer.on('error', e => onError(e.type));
  peer.on('connection', c => {
    if (conn && conn.open) { // pokój pełny — odrzuć
      c.on('open', () => { c.send({ type: 'full' }); setTimeout(() => c.close(), 200); });
      return;
    }
    conn = c;
    wire(c, { onMessage, onClose });
    c.on('open', () => onConnect());
  });
}

export function join(hostId, { onConnect, onMessage, onClose, onError }) {
  peer = new Peer();
  peer.on('error', e => onError(e.type));
  peer.on('open', () => {
    conn = peer.connect(hostId, { reliable: true });
    wire(conn, { onMessage, onClose });
    conn.on('open', () => onConnect());
  });
}

function wire(c, { onMessage, onClose }) {
  c.on('data', msg => onMessage(msg));
  c.on('close', () => onClose());
  c.on('error', () => onClose());
}

export function send(msg) {
  if (conn && conn.open) conn.send(msg);
}

export function disconnect() {
  if (peer) peer.destroy();
  peer = null;
  conn = null;
}
```

**Step 2: Rozszerz js/main.js o tryb online**

Dodaj do istniejącego kodu (nowe importy, obsługa menu, gałęzie w `handleCellClick`/`refresh`):

```js
import * as net from './net.js';

let myPlayer = null; // 0 = host, 1 = gość, null = hotseat

document.getElementById('btn-host').addEventListener('click', () => {
  mode = 'host';
  net.host({
    onReady(id) {
      const link = `${location.origin}${location.pathname}#${id}`;
      document.getElementById('room-link').value = link;
      document.getElementById('host-info').classList.remove('hidden');
    },
    onConnect() {
      myPlayer = 0;
      startGame();
      net.send({ type: 'start', state });
    },
    onMessage(msg) {
      if (msg.type === 'move') {
        // walidacja po stronie hosta
        const m = legalMoves(state).find(mv => mv.x === msg.x && mv.y === msg.y);
        if (!m || state.current !== 1 || state.over) return;
        doMove(msg.x, msg.y);
        net.send({ type: 'state', state, move: { player: 1, ...m } });
      } else if (msg.type === 'rematch') {
        startGame();
        net.send({ type: 'start', state });
      }
    },
    onClose: opponentLeft,
    onError: showMenuError,
  });
});

document.getElementById('btn-copy').addEventListener('click', () => {
  navigator.clipboard.writeText(document.getElementById('room-link').value);
});

// gość: wejście z linku #<peerId>
if (location.hash.length > 1) {
  mode = 'guest';
  net.join(location.hash.slice(1), {
    onConnect() { myPlayer = 1; },
    onMessage(msg) {
      if (msg.type === 'start') {
        state = msg.state;
        ui.showScreen('game');
        ui.buildBoard();
        ui.setCellClickHandler(handleCellClick);
        ui.resetDiceVisual(state);
        refresh();
      } else if (msg.type === 'state') {
        state = msg.state;
        if (msg.move) {
          ui.rollDieVisual(msg.move.player, msg.move.dir);
          ui.positionDie(msg.move.player, msg.move.x, msg.move.y);
        }
        refresh();
      } else if (msg.type === 'full') {
        showMenuError('Pokój jest już pełny.');
      }
    },
    onClose: opponentLeft,
    onError: showMenuError,
  });
}

function showMenuError(text) {
  net.disconnect();
  ui.showScreen('menu');
  const el = document.getElementById('menu-error');
  el.textContent = `Błąd połączenia: ${text}`;
  el.classList.remove('hidden');
}

function opponentLeft() {
  if (!state || state.over) return;
  ui.setStatus('Przeciwnik się rozłączył 🔌');
  state.over = true;
}
```

Zrefaktoryzuj `handleCellClick` tak, by wspierał oba tryby:

```js
function handleCellClick(x, y) {
  if (!state || state.over) return;
  if (myPlayer !== null && state.current !== myPlayer) return; // nie moja tura
  const m = legalMoves(state).find(mv => mv.x === x && mv.y === y);
  if (!m) return;
  if (mode === 'guest') {
    net.send({ type: 'move', x, y }); // host odpowie stanem
    return;
  }
  doMove(x, y);
  if (mode === 'host') net.send({ type: 'state', state, move: { player: 0, ...m } });
}

function doMove(x, y) {
  const m = legalMoves(state).find(mv => mv.x === x && mv.y === y);
  const player = state.current;
  applyMove(state, x, y);
  ui.rollDieVisual(player, m.dir);
  ui.positionDie(player, x, y);
  refresh();
}
```

Oraz w `refresh()` — w trybie online podświetlaj legalne ruchy tylko gdy to twoja tura, i pokazuj „Twoja tura / Tura przeciwnika". Rewanż w trybie online: host restartuje i wysyła `start`; gość wysyła `{type:'rematch'}`.

UWAGA dla gościa: stan przychodzi przez JSON (PeerJS serializuje) — `state` po przypisaniu jest zwykłym obiektem, `legalMoves`/`scores` działają na nim bez zmian.

**Step 3: Testy logiki nadal przechodzą**

Run: `npm test` — Expected: 25 PASS.

**Step 4: Weryfikacja manualna — dwie karty**

Run: `npm start`. Karta A: `http://localhost:8080` → „Stwórz pokój" → skopiuj link. Karta B: wklej link.
Sprawdź:
- gra startuje u obu, host = czerwony, gość = niebieski,
- ruchy synchronizują się w obie strony z animacją,
- klik poza swoją turą nic nie robi,
- gość nie może wykonać nielegalnego ruchu (host odrzuca),
- koniec gry pokazuje wynik u obu, rewanż działa z obu stron,
- zamknięcie jednej karty → druga pokazuje „Przeciwnik się rozłączył",
- trzecia karta na ten sam link → komunikat „Pokój jest już pełny".

**Step 5: Commit**

```bash
git add js/net.js js/main.js index.html
git commit -m "feat: tryb online przez link (PeerJS, host jako autorytet)"
```

---

### Task 10: Weryfikacja końcowa i porządki

**Files:**
- Modify: ewentualne poprawki z weryfikacji
- Create: `README.md`

**Step 1: Pełny regres**

Run: `npm test` — Expected: wszystkie PASS.
Przejdź raz pełną grę hot-seat do końca i jedną online (dwie karty) do końca.
Sprawdź konsolę przeglądarki — zero błędów.

**Step 2: README.md**

```markdown
# Przewrotka

Turowa gra 1v1: przetaczaj kostkę po planszy 5×5, znakuj pola górną ścianką,
przejmuj pola przeciwnika wyższą wartością. Bez losowości — czysta taktyka.

## Uruchomienie

    npm start          # http://localhost:8080

Tryby: hot-seat (jeden komputer) lub online — „Stwórz pokój" i wyślij link.
Online działa przez WebRTC (PeerJS), bez własnego serwera.

## Testy

    npm test

## Zasady

- W turze przetaczasz swoją kostkę o jedno pole; pole dostaje wartość nowej
  górnej ścianki i twój kolor.
- Pole przeciwnika przejmiesz tylko ostro wyższą ścianką.
- Koniec: pełna plansza albo 40 tur. Wygrywa suma wartości pól
  (remis rozstrzyga liczba pól).
```

**Step 3: Commit**

```bash
git add README.md
git commit -m "docs: README z zasadami i uruchomieniem"
```

---

## Uwagi dla wykonawcy

- **Logika przed UI, zawsze testy najpierw** — Tasks 2–6 to czyste TDD, nie pisz implementacji przed failującym testem.
- **Jedyne miejsce „empiryczne"** to znaki rotacji CSS (Task 8 Step 4) — logika w `game.js` jest źródłem prawdy, widok ma się do niej dostosować.
- **Nie dodawaj feature'ów** spoza planu (dźwięki, AI, animacje cząsteczkowe) — YAGNI.
- PeerJS wymaga internetu (publiczny serwer sygnalizacyjny) — hot-seat działa offline.
