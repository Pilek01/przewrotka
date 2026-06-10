// Czysty render — zero logiki gry.
import { SIZE, MAX_TURNS, scores } from './game.js';

const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status');

// Rotacje w przestrzeni planszy (świata) — doklejane z LEWEJ strony transformu,
// dzięki czemu każde kolejne przetoczenie działa w osiach planszy, nie kostki.
const ROT = { N: 'rotateX(90deg)', S: 'rotateX(-90deg)', E: 'rotateY(90deg)', W: 'rotateY(-90deg)' };

// P1 startuje kostką obróconą o 180° wokół osi pionowej (jak w createGame).
const INITIAL_TRANSFORM = ['', 'rotateZ(180deg)'];

let cells = [];   // [y][x] -> element
let dieEls = [];  // [player] -> { wrap, die, transform }
let onCellClick = null;

export function setCellClickHandler(fn) { onCellClick = fn; }

export function buildBoard() {
  boardEl.innerHTML = '';
  cells = [];
  dieEls = [];
  for (let y = 0; y < SIZE; y++) {
    cells.push([]);
    for (let x = 0; x < SIZE; x++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.x = x;
      cell.dataset.y = y;
      cell.addEventListener('click', () => { if (onCellClick) onCellClick(x, y); });
      boardEl.appendChild(cell);
      cells[y].push(cell);
    }
  }
  for (let player = 0; player < 2; player++) {
    const wrap = document.createElement('div');
    wrap.className = `die-wrap p${player}`;
    const die = document.createElement('div');
    die.className = 'die';
    for (let n = 1; n <= 6; n++) {
      const face = document.createElement('div');
      face.className = `face face-${n}`;
      face.textContent = n;
      die.appendChild(face);
    }
    wrap.appendChild(die);
    boardEl.appendChild(wrap);
    die.style.transform = INITIAL_TRANSFORM[player];
    dieEls.push({ wrap, die, transform: INITIAL_TRANSFORM[player] });
  }
}

export function positionDie(player, x, y, animate = true) {
  const { wrap } = dieEls[player];
  if (!animate) wrap.style.transition = 'none';
  wrap.style.setProperty('--dx', x);
  wrap.style.setProperty('--dy', y);
  if (!animate) {
    wrap.offsetHeight; // wymuś reflow, żeby skok nie był animowany
    wrap.style.transition = '';
  }
}

export function rollDieVisual(player, dir) {
  const d = dieEls[player];
  d.transform = `${ROT[dir]} ${d.transform}`;
  d.die.style.transform = d.transform;
}

export function resetDiceVisual(state) {
  for (let player = 0; player < 2; player++) {
    const d = dieEls[player];
    d.transform = INITIAL_TRANSFORM[player];
    d.die.style.transition = 'none';
    d.die.style.transform = d.transform;
    d.die.offsetHeight;
    d.die.style.transition = '';
    positionDie(player, state.dice[player].x, state.dice[player].y, false);
  }
}

export function renderBoard(state) {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const { owner, value } = state.board[y][x];
      const cell = cells[y][x];
      cell.className = 'cell' + (owner === null ? '' : ` owned-${owner}`);
      cell.textContent = owner === null ? '' : value;
    }
  }
}

export function renderLegalMoves(moves) {
  for (const row of cells) {
    for (const cell of row) {
      cell.classList.remove('legal');
      cell.querySelectorAll('.preview').forEach(el => el.remove());
    }
  }
  for (const m of moves) {
    const cell = cells[m.y][m.x];
    cell.classList.add('legal');
    const hint = document.createElement('span');
    hint.className = 'preview';
    hint.textContent = `→${m.top}`;
    cell.appendChild(hint);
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
  statusEl.className = player === null ? '' : `p${player}`;
}

export function showScreen(id) {
  for (const s of ['menu', 'game', 'endscreen'])
    document.getElementById(s).classList.toggle('hidden', s !== id);
}
