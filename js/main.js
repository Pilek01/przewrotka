// Orkiestracja gry: hot-seat oraz tryb online (PeerJS, host jako autorytet).
import { createGame, legalMoves, applyMove, scores, winner } from './game.js';
import * as ui from './ui.js';
import * as net from './net.js';

const PLAYER_NAME = ['Czerwony', 'Niebieski'];
let state = null;
let mode = null;      // 'hotseat' | 'host' | 'guest'
let myPlayer = null;  // 0 = host, 1 = guest, null = hotseat

const menuErrorEl = document.getElementById('menu-error');
const hostInfoEl = document.getElementById('host-info');
const btnHost = document.getElementById('btn-host');

// Zrywa ewentualne połączenie online i zeruje stan trybu — bez nawigacji,
// żeby handlery btn-hotseat / btn-host mogły zaraz po nim otworzyć swój ekran.
function teardownOnline() {
  net.disconnect();
  mode = null;
  myPlayer = null;
  state = null;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  hostInfoEl.classList.add('hidden');
  btnHost.disabled = false;
  hideMenuNote();
}

// Pełny powrót do menu (przycisk Menu, błędy połączenia).
function resetToMenu() {
  teardownOnline();
  ui.showScreen('menu');
}

document.getElementById('btn-hotseat').addEventListener('click', () => {
  teardownOnline(); // gdy hostowaliśmy pokój / weszliśmy z #hash — zerwij Peera, by nikt nie przejął gry
  mode = 'hotseat';
  myPlayer = null;
  startGame();
});

btnHost.addEventListener('click', () => {
  teardownOnline(); // zerwij poprzedniego Peera (host-info schowane tutaj pokaże onReady)
  mode = 'host';
  btnHost.disabled = true;
  net.host({
    onReady: id => {
      document.getElementById('room-link').value = `${location.origin}${location.pathname}#${id}`;
      hostInfoEl.classList.remove('hidden');
    },
    onConnect: () => {
      myPlayer = 0;
      startGame();
      net.send({ type: 'start', state });
    },
    onMessage: msg => {
      if (msg.type === 'move') {
        if (!state || state.over || state.current !== 1) return;
        const m = legalMoves(state).find(mv => mv.x === msg.x && mv.y === msg.y);
        if (!m) return;
        doMove(m);
        net.send({ type: 'state', state, move: { player: 1, ...m } });
      } else if (msg.type === 'rematch' && state && state.over) {
        // rewanż honorujemy tylko po zakończonej grze — gość nie może zresetować partii w trakcie
        startGame();
        net.send({ type: 'start', state });
      }
    },
    onClose: opponentLeft,
    onError: t => showMenuError(`Błąd połączenia: ${t}`),
  });
});

document.getElementById('btn-copy').addEventListener('click', () => {
  navigator.clipboard.writeText(document.getElementById('room-link').value);
});

document.getElementById('btn-rematch').addEventListener('click', () => {
  if (mode === 'guest') { net.send({ type: 'rematch' }); return; }
  startGame();
  if (mode === 'host') net.send({ type: 'start', state });
});

document.getElementById('btn-menu').addEventListener('click', resetToMenu);

// Gość: wejście przez link z #id pokoju.
if (location.hash.length > 1) {
  mode = 'guest';
  showMenuNote('Łączenie…');
  net.join(location.hash.slice(1), {
    onConnect: () => { myPlayer = 1; showMenuNote('Połączono. Czekam na start gry…'); },
    onMessage: msg => {
      if (msg.type === 'start') {
        state = msg.state;
        hideMenuNote();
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
    onError: t => showMenuError(`Błąd połączenia: ${t}`),
  });
}

function startGame() {
  state = createGame();
  document.getElementById('btn-rematch').classList.remove('hidden'); // mógł zostać schowany po rozłączeniu
  ui.showScreen('game');
  ui.buildBoard();
  ui.setCellClickHandler(handleCellClick);
  ui.resetDiceVisual(state);
  refresh();
}

function handleCellClick(x, y) {
  if (!state || state.over) return;
  if (myPlayer !== null && state.current !== myPlayer) return; // nie moja tura
  if (mode === 'guest') { net.send({ type: 'move', x, y }); return; } // host odpowie stanem
  const m = legalMoves(state).find(mv => mv.x === x && mv.y === y);
  if (!m) return;
  doMove(m);
  if (mode === 'host') net.send({ type: 'state', state, move: { player: 0, ...m } });
}

function doMove(m) {
  const player = state.current;
  applyMove(state, m.x, m.y);
  ui.rollDieVisual(player, m.dir);
  ui.positionDie(player, m.x, m.y);
  refresh();
}

function refresh() {
  ui.renderBoard(state);
  ui.renderScore(state);
  if (state.over) { ui.setStatus('Koniec gry'); setTimeout(showEnd, 550); return; }
  const myTurn = myPlayer === null || state.current === myPlayer;
  ui.renderLegalMoves(myTurn ? legalMoves(state) : []);
  if (myPlayer === null) ui.setStatus(`Ruch: ${PLAYER_NAME[state.current]}`, state.current);
  else ui.setStatus(myTurn ? 'Twoja tura' : 'Tura przeciwnika', state.current);
}

function showEnd() {
  if (!state || !state.over) return;
  const w = winner(state);
  const [a, b] = scores(state);
  document.getElementById('end-title').textContent = w === null ? 'Remis!' : `Wygrywa ${PLAYER_NAME[w]}!`;
  document.getElementById('end-score').textContent = `${a.sum} pkt (${a.cells} pól) — ${b.sum} pkt (${b.cells} pól)`;
  ui.showScreen('endscreen');
}

// Uwaga: close i error na połączeniu mogą oba trafić tutaj — funkcja jest idempotentna.
function opponentLeft() {
  if (!state) {
    // host zniknął zanim przyszedł 'start' — nie zostawiaj gościa na "Czekam…"
    if (mode === 'guest') showMenuError('Przeciwnik się rozłączył przed startem gry.');
    return;
  }
  document.getElementById('btn-rematch').classList.add('hidden'); // rewanż bez przeciwnika niemożliwy
  if (state.over) return; // byliśmy już na ekranie końcowym — tylko chowamy rewanż
  state.over = true;
  ui.setStatus('Przeciwnik się rozłączył 🔌');
  ui.renderLegalMoves([]);
  setTimeout(() => {
    const [a, b] = scores(state);
    document.getElementById('end-title').textContent = 'Przeciwnik się rozłączył 🔌';
    document.getElementById('end-score').textContent =
      `${a.sum} pkt (${a.cells} pól) — ${b.sum} pkt (${b.cells} pól)`;
    ui.showScreen('endscreen');
  }, 1200);
}

function showMenuError(text) {
  resetToMenu(); // czyści też notkę — tekst błędu ustawiamy po
  menuErrorEl.textContent = text;
  menuErrorEl.classList.add('error');
  menuErrorEl.classList.remove('hidden');
}

function showMenuNote(text) {
  menuErrorEl.textContent = text;
  menuErrorEl.classList.remove('error');
  menuErrorEl.classList.remove('hidden');
}

function hideMenuNote() {
  // #menu-error służy też za neutralną notkę ("Łączenie…") — showMenuNote zdejmuje
  // klasę .error, więc przy chowaniu przywracamy domyślny stan elementu z HTML.
  menuErrorEl.classList.add('hidden');
  menuErrorEl.classList.add('error');
  menuErrorEl.textContent = '';
}
