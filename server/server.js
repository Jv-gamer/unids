'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { Room, rid } = require('./room');

const PORT = Number(process.env.PORT || 3000);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);
const PUBLIC = path.join(__dirname, '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg',
};

function lanIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  }
  // prioriza redes domésticas
  return out.sort((a, b) => (b.startsWith('192.168.') ? 1 : 0) - (a.startsWith('192.168.') ? 1 : 0));
}

function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/info') {
    const ips = lanIPs();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({
      ips, http: PORT, https: httpsReady ? HTTPS_PORT : null,
      urls: ips.map(ip => (httpsReady ? `https://${ip}:${HTTPS_PORT}` : `http://${ip}:${PORT}`)),
    }));
  }
  if (url.pathname === '/api/qr') {
    const text = (url.searchParams.get('text') || '').slice(0, 300);
    return QRCode.toString(text, { type: 'svg', margin: 1, color: { dark: '#1b1340', light: '#ffffff' } }, (err, svg) => {
      if (err) { res.writeHead(500); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
      res.end(svg);
    });
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Não encontrado'); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Service-Worker-Allowed': '/',
    });
    res.end(data);
  });
}

// ---------------- estado global ----------------
const sessions = new Map(); // sid -> player
const rooms = new Map(); // code -> Room

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += letters[Math.floor(Math.random() * letters.length)];
    if (!rooms.has(c)) return c;
  }
}

function send(ws, obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function err(p, msg) { send(p.ws, { t: 'error', msg }); }

function onMessage(p, ws, raw) {
  let m;
  try { m = JSON.parse(raw); } catch { return; }
  const room = p.room;
  switch (m.t) {
    case 'ping': return send(ws, { t: 'pong' });
    case 'profile':
      p.name = String(m.name || p.name).slice(0, 16) || 'Jogador';
      p.avatar = Math.max(0, Math.min(7, Number(m.avatar) || 0));
      p.level = Math.max(1, Math.min(99, Number(m.level) || 1));
      if (room) room.broadcast([]);
      return;
    case 'create': {
      if (room) leave(p);
      const r = new Room(newCode(), p, rr => rooms.delete(rr.code));
      rooms.set(r.code, r);
      if (m.tutorial) r.tutorial = true;
      if (m.tutorial) { r.addBot(); r.broadcast([{ t: 'joined', by: p.id }]); const e = r.start(); if (e) err(p, e); return; }
      if (m.solo) { const n = Math.max(1, Math.min(7, Number(m.bots) || 3)); for (let i = 0; i < n; i++) r.addBot(); }
      r.broadcast([{ t: 'joined', by: p.id }]);
      if (m.solo) { const e = r.start(); if (e) err(p, e); }
      return;
    }
    case 'join': {
      const code = String(m.code || '').toUpperCase().trim();
      const r = rooms.get(code);
      if (!r) return err(p, 'Sala não encontrada. Confira o código.');
      if (r === room) return r.broadcast([]);
      if (r.phase === 'playing') return err(p, 'Essa partida já começou. Espere ela terminar.');
      if (r.players.length >= 8) return err(p, 'Sala cheia.');
      if (room) leave(p);
      r.add(p);
      if (r.phase === 'over') r.backToLobby();
      r.broadcast([{ t: 'joined', by: p.id }]);
      return;
    }
    case 'leave': return leave(p, true);
    default:
  }
  if (!room) return;
  room.lastActive = Date.now();
  const isHost = room.hostId === p.id;
  switch (m.t) {
    case 'addbot': if (isHost) { if (!room.addBot()) err(p, 'Não deu para adicionar bot.'); else room.broadcast([{ t: 'botadded' }]); } return;
    case 'rmbot': if (isHost && room.phase !== 'playing') { room.players = room.players.filter(x => x.id !== m.id || !x.bot); room.broadcast([]); } return;
    case 'kick': if (isHost && room.phase !== 'playing' && m.id !== p.id) {
      const k = room.byId(m.id); if (k && !k.bot) { send(k.ws, { t: 'kicked' }); leave(k); } } return;
    case 'settings':
      if (isHost && room.phase !== 'playing') {
        if (typeof m.stack === 'boolean') room.settings.stack = m.stack;
        room.broadcast([{ t: 'settings' }]);
      }
      return;
    case 'start': if (isHost && room.phase !== 'playing') { const e = room.start(); if (e) err(p, e); } return;
    case 'lobby': if (isHost) room.backToLobby(); return;
    case 'play': { const e = room.play(p, Number(m.card), m.color); if (e) err(p, e); return; }
    case 'draw': { const e = room.draw(p); if (e) err(p, e); return; }
    case 'pass': { const e = room.pass(p); if (e) err(p, e); return; }
    case 'unids': { const e = room.unids(p); if (e) err(p, e); return; }
    case 'catch': { const e = room.catchPlayer(p); if (e) err(p, e); return; }
    case 'emoji': {
      const now = Date.now(); if (now - (p.lastEmoji || 0) < 600) return; p.lastEmoji = now;
      room.relay({ t: 'emoji', from: p.id, e: String(m.e || '').slice(0, 8) });
      return;
    }
    case 'chat': {
      const now = Date.now(); if (now - (p.lastChat || 0) < 700) return; p.lastChat = now;
      const text = String(m.text || '').trim().slice(0, 200);
      if (text) room.relay({ t: 'chat', from: p.id, name: p.name, text });
      return;
    }
    case 'voice':
      p.voice = !!m.on;
      room.broadcast([{ t: 'voice', by: p.id, on: p.voice }]);
      return;
    case 'rtc': {
      const to = room.byId(m.to);
      if (to && to.ws) send(to.ws, { t: 'rtc', from: p.id, data: m.data });
      return;
    }
    default:
  }
}

function leave(p, explicit) {
  const r = p.room;
  if (!r) return;
  p.voice = false;
  r.removePlayer(p.id);
  if (!r.destroyed) { /* já transmitido */ }
  p.room = null;
  if (explicit) send(p.ws, { t: 'left' });
}

function onConnection(ws) {
  let p = null;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    const text = raw.toString();
    if (!p) {
      let m; try { m = JSON.parse(text); } catch { return; }
      if (m.t !== 'hello') return;
      const sid = String(m.sid || '').slice(0, 40) || rid(12);
      p = sessions.get(sid);
      if (!p) {
        p = { id: 'p' + rid(5), sid, name: 'Jogador', avatar: 0, connected: true, hand: [], called: false, voice: false, level: 1 };
        sessions.set(sid, p);
      }
      if (p.ws && p.ws !== ws) { try { p.ws.close(); } catch (e) { /* */ } }
      p.ws = ws; p.connected = true; p.bot = false;
      clearTimeout(p.dropTimer);
      p.name = String(m.name || p.name).slice(0, 16) || 'Jogador';
      p.avatar = Math.max(0, Math.min(7, Number(m.avatar) || 0));
      p.level = Math.max(1, Math.min(99, Number(m.level) || 1));
      send(ws, { t: 'welcome', id: p.id });
      if (p.room && !p.room.destroyed) p.room.broadcast([{ t: 'back', by: p.id }]);
      else { p.room = null; send(ws, { t: 'idle' }); }
      return;
    }
    onMessage(p, ws, text);
  });
  ws.on('close', () => {
    if (!p || p.ws !== ws) return;
    p.connected = false; p.ws = null; p.voice = false;
    const r = p.room;
    if (r) {
      r.broadcast([{ t: 'dropped', by: p.id }]);
      if (r.phase === 'playing') r.scheduleBot();
      p.dropTimer = setTimeout(() => {
        if (!p.connected && p.room) {
          const rr = p.room;
          if (rr.phase !== 'playing' || rr.humans.filter(h => h.connected).length === 0) leave(p);
        }
      }, rr_wait(r));
    }
  });
}
const rr_wait = r => (r.phase === 'playing' ? 5 * 60 * 1000 : 30 * 1000);

// ---------------- servidores ----------------
let httpsReady = false;
const httpServer = http.createServer(handler);
const wss = new WebSocketServer({ noServer: true });
wss.on('connection', onConnection);
const upgrade = (req, socket, head) => {
  if (new URL(req.url, 'http://x').pathname !== '/ws') return socket.destroy();
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
};
httpServer.on('upgrade', upgrade);

function startHttps() {
  try {
    const dir = path.join(__dirname, '..', '.certs');
    const kf = path.join(dir, 'key.pem'); const cf = path.join(dir, 'cert.pem'); const meta = path.join(dir, 'ips.txt');
    const ips = lanIPs();
    let reuse = false;
    try { reuse = fs.existsSync(kf) && fs.existsSync(cf) && fs.readFileSync(meta, 'utf8') === ips.join(','); } catch { /* */ }
    if (!reuse) {
      const selfsigned = require('selfsigned');
      const altNames = [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }, ...ips.map(ip => ({ type: 7, ip }))];
      const pems = selfsigned.generate([{ name: 'commonName', value: 'Unids' }], {
        days: 3650, keySize: 2048, algorithm: 'sha256', extensions: [{ name: 'subjectAltName', altNames }],
      });
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(kf, pems.private); fs.writeFileSync(cf, pems.cert); fs.writeFileSync(meta, ips.join(','));
    }
    const s = https.createServer({ key: fs.readFileSync(kf), cert: fs.readFileSync(cf) }, handler);
    s.on('upgrade', upgrade);
    s.listen(HTTPS_PORT, '0.0.0.0', () => { httpsReady = true; banner(); });
    s.on('error', e => console.log('HTTPS indisponível:', e.message));
  } catch (e) {
    console.log('HTTPS indisponível:', e.message);
    banner();
  }
}

function banner() {
  const ips = lanIPs();
  console.log('\n  ♠ ♥  UNIDS rodando!  ♦ ♣\n');
  console.log('  Neste computador:  http://localhost:' + PORT);
  for (const ip of ips) {
    console.log('  No celular (Wi-Fi): http://' + ip + ':' + PORT + (httpsReady ? '   |   https://' + ip + ':' + HTTPS_PORT + '  (voz/instalação)' : ''));
  }
  console.log('\n  Feche esta janela para parar o servidor.\n');
}

setInterval(() => {
  wss.clients.forEach(ws => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; try { ws.ping(); } catch (e) { /* */ } });
  const now = Date.now();
  for (const r of rooms.values()) if (now - r.lastActive > 3 * 60 * 60 * 1000) r.destroy();
}, 25000);

// na internet (Render, Railway, Fly...) o HTTPS é feito pela hospedagem; o certificado local só serve na rede Wi-Fi de casa
const PRODUCAO = process.env.NODE_ENV === 'production' || !!process.env.RENDER || !!process.env.RAILWAY_ENVIRONMENT || !!process.env.FLY_APP_NAME;
httpServer.listen(PORT, '0.0.0.0', () => { if (PRODUCAO) console.log('Unids no ar na porta ' + PORT); else startHttps(); });
httpServer.on('error', e => { console.error('Erro ao iniciar:', e.message); process.exit(1); });
