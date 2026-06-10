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

// close i error mogą wystąpić oba dla jednego zerwania — onClose musi być idempotentne.
function wire(c, { onMessage, onClose }) {
  c.on('data', msg => onMessage(msg));
  c.on('close', () => onClose());
  c.on('error', () => onClose());
}

export function send(msg) { if (conn && conn.open) conn.send(msg); }

export function disconnect() {
  if (peer) peer.destroy();
  peer = null;
  conn = null;
}
