import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rollDie, createGame, legalMoves, applyMove, scores, winner, SIZE, MAX_TURNS } from '../js/game.js';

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

test('createGame: plansza 5x5, pola puste', () => {
  const g = createGame();
  assert.equal(g.board.length, SIZE);
  assert.equal(g.board[0].length, SIZE);
  assert.deepEqual(g.board[2][3], { owner: null, value: 0 });
});
test('createGame: kostki w przeciwleglych rogach, P1 obrocona o 180 stopni', () => {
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

test('legalMoves: z rogu (0,0) są 2 ruchy — S i E', () => {
  const g = createGame();
  const dirs = legalMoves(g).map(m => m.dir).sort();
  assert.deepEqual(dirs, ['E', 'S']);
});
test('legalMoves: każdy ruch niesie docelowy top', () => {
  const g = createGame();
  const east = legalMoves(g).find(m => m.dir === 'E');
  assert.deepEqual(east, { x: 1, y: 0, dir: 'E', top: 4 });
});
test('legalMoves: nie można wejść na pole z kostką przeciwnika', () => {
  const g = createGame();
  g.dice[1] = { ...g.dice[1], x: 1, y: 0 };
  const dirs = legalMoves(g).map(m => m.dir);
  assert.ok(!dirs.includes('E'));
});
test('legalMoves: pole wroga wymaga ostro wyższej ścianki', () => {
  const g = createGame();
  g.board[0][1] = { owner: 1, value: 4 };
  assert.ok(!legalMoves(g).some(m => m.dir === 'E'));
  g.board[0][1] = { owner: 1, value: 3 };
  assert.ok(legalMoves(g).some(m => m.dir === 'E'));
});
test('legalMoves: własne pole zawsze legalne, nawet o wyższej wartości', () => {
  const g = createGame();
  g.board[0][1] = { owner: 0, value: 6 };
  assert.ok(legalMoves(g).some(m => m.dir === 'E'));
});

test('applyMove: przesuwa kostkę, znakuje pole nowym topem, zmienia gracza', () => {
  const g = createGame();
  applyMove(g, 1, 0);
  assert.deepEqual(g.dice[0], { x: 1, y: 0, top: 4, north: 2, east: 1 });
  assert.deepEqual(g.board[0][1], { owner: 0, value: 4 });
  assert.equal(g.current, 1);
  assert.equal(g.turn, 1);
});
test('applyMove: nielegalny ruch rzuca błąd', () => {
  const g = createGame();
  assert.throws(() => applyMove(g, 3, 3), /illegal/);
});
test('applyMove: rzuca błąd gdy gra zakończona', () => {
  const g = createGame();
  g.over = true;
  assert.throws(() => applyMove(g, 1, 0), /game over/);
});
test('applyMove: przejęcie nadpisuje pole wroga', () => {
  const g = createGame();
  g.board[0][1] = { owner: 1, value: 2 };
  applyMove(g, 1, 0);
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
  g.board[4][3] = { owner: 0, value: 6 };
  g.board[3][4] = { owner: 0, value: 6 };
  applyMove(g, 1, 0);
  assert.equal(g.current, 0);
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
    g.board[y][x] = { owner: 1, value: 1 };
  applyMove(g, 1, 0);
  assert.equal(g.over, true);
});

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
