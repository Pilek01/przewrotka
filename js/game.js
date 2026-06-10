// Czysta logika gry Przewrotka (bez UI, bez sieci).
// Orientacja kostki: { top, north, east }; przeciwległe ścianki sumują się do 7.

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

export function applyMove(state, x, y) {
  if (state.over) throw new Error('game over');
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
