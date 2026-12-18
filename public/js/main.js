// UNIDS — aplicativo principal (telas, jogo, animações, acessibilidade).
import { Net } from './net.js';
import { Voice } from './voice.js';
import { cardEl, backEl, cardName, COLOR_NAME, COLOR_SYM, COLOR_KEYS } from './cards.js';
import { AVATARS, avatarSVG, avatarName } from './avatars.js';
import { profile, settings, save, progress, levelOf, xpFor, recordGame, claimDaily, dailyAvailable, buyTheme, THEMES, ACHIEVEMENTS } from './profile.js';
import { sfx, say, speak, vibrate, setMusic } from './audio.js';
import { installA11y, keyOf } from './a11y.js';
import { ic } from './icons.js';
import { createTutorial } from './tutorial.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const COARSE0 = matchMedia('(pointer: coarse)').matches;
const COARSE = matchMedia('(pointer: coarse)').matches;

const EMOJIS = [['😂', 'rindo'], ['👏', 'aplausos'], ['😮', 'surpreso'], ['😡', 'bravo'], ['😎', 'confiante'], ['🥳', 'comemorando'], ['😭', 'chorando'], ['👍', 'joinha'], ['🔥', 'pegando fogo']];
const PHRASES = ['Boa jogada!', 'Boa sorte!', 'Rápido, por favor!', 'Obrigado!', 'Ei, não esqueça o Unids!', 'Que azar!', 'Vamos de novo?', 'Estou rindo muito!'];
const COLOR_HEX = { R: '#e5484d', Y: '#f5b82e', G: '#2fb67c', B: '#3b82f6', W: '#ffffff' };

const net = new Net();
const S = {
  me: null, room: null, sel: null, pile: [], flying: null, flyFrom: null, gid: 0, recorded: -1, resultShown: false,
  deltas: {}, log: [], chat: [], unread: 0, clockOff: 0, turnWarned: -1, built: false, info: null, picking: false,
  dealing: false, dealCount: {}, dealDeck: null, dealToken: 0, speaking: new Set(), installEvt: null, pendingJoin: null, lastTurn: null, modalStack: [],
};
window.__unids = S; // útil para depuração

const voice = new Voice(net, (id, on) => {
  on ? S.speaking.add(id) : S.speaking.delete(id);
  $$(`[data-pid="${id}"]`).forEach(e => e.classList.toggle('speaking', on));
});

// ======================= util de interface =======================
const tut = createTutorial({ S: new Proxy({}, { get: (_, k) => S[k] }), say: (...x) => say(...x), touch: COARSE0 });
function show(name) {
  for (const s of ['home', 'lobby', 'game']) $(`#screen-${s}`).hidden = s !== name;
  S.screen = name;
  S.menuIdx = 0; syncPad();
  if (name !== 'game') { closeChat(); tut.stop(); }
}
const menuActive = () => (S.screen === 'home' || S.screen === 'lobby') && settings.narration && !settings.sr;
function syncPad() {
  const pad = $('#gesture-pad'); if (!pad) return;
  pad.hidden = !(settings.gestures && (S.screen === 'game' || menuActive()));
  pad.classList.toggle('full', S.screen !== 'game');
  pad.style.pointerEvents = S.modalStack.length ? 'none' : '';
}
// opções do menu por áudio (cegos sem leitor de tela): tela inicial e sala de espera
function menuItems() {
  if (S.screen === 'home') {
    const it = [
      { label: 'Jogar contra os bots', act: () => askSolo() },
      { label: 'Aprender a jogar, treino guiado passo a passo', act: () => startTutorial() },
      { label: 'Criar sala para jogar com amigos', act: () => { ensureName(); net.send({ t: 'create' }); } },
      { label: 'Entrar numa sala com código', act: () => openCodeModal() },
      { label: 'Prêmios e conquistas', act: () => openPrizes() },
      { label: 'Escolher personagem', act: () => openAvatars() },
      { label: 'Como jogar e atalhos', act: () => openHelp() },
      { label: 'Ajustes e acessibilidade', act: () => openSettings() },
    ];
    if (dailyAvailable()) it.push({ label: 'Resgatar o presente diário', act: () => openDaily() });
    return it;
  }
  if (S.screen === 'lobby' && S.room) {
    const r = S.room; const it = [];
    const info = () => say(`Sala ${r.code.split('').join(', ')}. Jogadores: ${r.players.map(p => p.name + (p.bot ? ' (bot)' : '')).join(', ')}.`, { urgent: true, interrupt: true });
    it.push({ label: 'Ouvir o código da sala e os jogadores', act: info });
    if (isHost()) {
      it.push({ label: 'Adicionar um bot', act: () => net.send({ t: 'addbot' }) });
      it.push({ label: r.players.length >= 2 ? 'Começar a partida' : 'Começar a partida, precisa de mais um jogador', act: () => net.send({ t: 'start' }) });
    }
    it.push({ label: 'Copiar o convite', act: () => { const b = $('[data-act="copy"]'); if (b) b.click(); } });
    it.push({ label: meP()?.voice ? 'Sair do chat de voz' : 'Entrar no chat de voz', act: () => toggleMic() });
    it.push({ label: 'Sair da sala', act: () => net.send({ t: 'leave' }) });
    return it;
  }
  return [];
}
// números das opções na tela (os mesmos das teclas do menu por áudio)
function addBadges() {
  const root = $('#screen-' + S.screen); if (!root) return;
  $$('.numb', root).forEach(e => e.remove());
  let sels = [];
  if (S.screen === 'home') {
    sels = ['[data-act="solo"]', '[data-act="learn"]', '[data-act="create"]', '#joinForm', '.dock [data-act="prizes"]', '.dock [data-act="avatars"]', '.dock [data-act="help"]', '.home-top [data-act="settings"]'];
    if (dailyAvailable()) sels.push('.dock [data-act="daily"]');
  } else if (S.screen === 'lobby') {
    sels = ['.code-box .code'];
    if (isHost()) sels.push('[data-act="addbot"]', '[data-act="start"]');
    sels.push('[data-act="copy"]', '.panel [data-act="mic"]', '.lobby-top [data-act="leave"]');
  }
  S.menuEls = sels.map(s => $(s, root));
  S.menuEls.forEach((e, i) => { if (e) e.insertAdjacentHTML('beforeend', `<span class="numb" aria-hidden="true">${i + 1}</span>`); });
}
function menuHighlight(i) {
  $$('.menu-focus').forEach(e => e.classList.remove('menu-focus'));
  const e = S.menuEls && S.menuEls[i]; if (e) { e.classList.add('menu-focus'); try { e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* */ } }
}
// no menu a voz sempre fala (o jogador apertou uma tecla para ouvir), com ou sem narração ligada
const menuVoice = (t, opts = {}) => (settings.sr ? say(t, { urgent: true, interrupt: true }) : speak(t, { interrupt: true, ...opts }));
function readMenuAll() {
  const it = menuItems(); if (!it.length) return;
  const head = S.screen === 'home' ? 'Tela inicial do Unids. Opções:' : 'Sala de espera. Opções:';
  if (settings.sr || !window.speechSynthesis) { say(head + ' ' + it.map((x, i) => `${i + 1}, ${x.label}`).join('. '), { urgent: true, interrupt: true }); return; }
  S.menuReadId = (S.menuReadId || 0) + 1; const id = S.menuReadId;
  speak(head, { interrupt: true });
  it.forEach((x, i) => speak(`${i + 1}, ${x.label}`, { onstart: () => { if (id === S.menuReadId) menuHighlight(i); } }));
  speak('Aperte o número da opção, ou use as setas e Enter. Aperte L para ouvir de novo.', { onstart: () => { if (id === S.menuReadId) menuHighlight(-1); } });
}
// descreve a carta da mesa sem repetir a cor quando a própria carta já a diz
function topDesc(gm) { const n = cardName(gm.top); return n.toLowerCase().includes((COLOR_NAME[gm.color] || '#').toLowerCase()) ? n : `${n}, cor ${COLOR_NAME[gm.color]}`; }
function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`; t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 3800);
}
function applySettings() {
  const b = document.body;
  b.classList.toggle('contrast', settings.contrast);
  b.classList.toggle('bigtext', settings.bigtext);
  b.classList.toggle('nomotion', !settings.motion);
  b.classList.toggle('cb', settings.colorblind);
  b.dataset.theme = profile.theme;
  setMusic(settings.music);
  if (S.screen) syncPad();
  save();
}
const meP = () => S.room && S.room.players.find(p => p.id === S.me);
const pById = id => S.room && S.room.players.find(p => p.id === id);
const nameOf = id => (id === S.me ? 'Você' : (pById(id)?.name || 'Alguém'));
const isHost = () => S.room && S.room.host === S.me;

function openModal(html, { wide = false, label = '', closable = true, onClose, onKey } = {}) {
  const root = $('#modal-root');
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1">${html}</div>`;
  root.appendChild(ov);
  const prevFocus = document.activeElement;
  const m = $('.modal', ov);
  let kh = null;
  if (onKey) { kh = e => { if (document.contains(ov)) onKey(e); }; document.addEventListener('keydown', kh, true); }
  const api = {
    el: m,
    close() { if (kh) document.removeEventListener('keydown', kh, true); ov.remove(); S.modalStack = S.modalStack.filter(x => x !== api); syncPad(); if (prevFocus && prevFocus.focus && document.contains(prevFocus)) try { prevFocus.focus(); } catch { /* */ } onClose && onClose(); },
  };
  S.modalStack.push(api); syncPad();
  ov.addEventListener('keydown', e => {
    if (e.key === 'Escape' && closable) { e.stopPropagation(); api.close(); }
    if (e.key === 'Tab') { // prende o foco dentro do modal
      const f = $$('button:not([disabled]), input, select, [tabindex="0"]', m).filter(x => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  $$('[data-close]', m).forEach(b => b.addEventListener('click', () => api.close()));
  setTimeout(() => { const f = $('[autofocus]', m) || $('h2', m) || m; if (f.tabIndex < 0) f.tabIndex = -1; f.focus(); }, 30);
  return api;
}
const closeAllModals = () => [...S.modalStack].forEach(m => m.close());

// ======================= TELA INICIAL =======================
function renderHome() {
  const el = $('#screen-home');
  const pr = progress();
  const st = profile.stats;
  const LOGO = [['U', '#e5484d', -6], ['N', '#f5b82e', 4], ['I', '#2fb67c', -3], ['D', '#3b82f6', 5], ['S', '#e5484d', -4], ['!', '#ff9d2e', 8]];
  const COLS = ['R', 'Y', 'G', 'B'], VALS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'd2', 'wild', 'd4'];
  const rain = Array.from({ length: 24 }, (_, i) => {
    const c = i % 9 === 0 ? 'W' : COLS[i % 4]; const v = c === 'W' ? (i % 2 ? 'd4' : 'wild') : VALS[(i * 7) % 13];
    const s = 34 + ((i * 17) % 50); const far = s < 52;
    return cardEl({ c, v, id: 700 + i }, { label: false }).outerHTML.replace('class="card', `style="--x:${(i * 4.3 + (i % 3) * 2) % 100}%;--s:${s}px;--t:${(far ? 22 : 15) + (i % 5) * 3}s;--d:${-(i * 2.7) % 30}s;--o:${far ? .45 : .85};--b:${far ? 2 : 0}px;--r0:${(i * 47) % 60 - 30}deg;--r1:${(i * 47) % 60 + 250}deg" class="rc card`);
  }).join('');
  el.innerHTML = `
  <div class="home">
    <div class="arena-bg" aria-hidden="true"><div class="beam l"></div><div class="beam r"></div>${rain}</div>
    <div class="home-top">
      <div class="pbadge">
        <button class="av-big" data-act="avatars" aria-label="Trocar personagem. Atual: ${avatarName(profile.avatar)}">${avatarSVG(profile.avatar)}<span class="lvlstar" aria-label="Nível ${pr.level}">${pr.level}</span></button>
        <div class="pinfo">
          <label class="sr-only" for="nameIn">Seu nome</label>
          <input id="nameIn" type="text" maxlength="16" placeholder="Seu nome" value="${esc(profile.name)}" autocomplete="nickname">
          <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${pr.need}" aria-valuenow="${pr.cur}" aria-label="Experiência do nível ${pr.level}"><i style="width:${pr.pct}%"></i></div>
          <div class="xpt">${pr.cur} / ${pr.need} XP</div>
        </div>
      </div>
      <span class="coinchip" aria-label="${profile.coins} moedas">${ic('coin', 28)} ${profile.coins}</span>
      <span class="spacer"></span>
      <button class="rbtn" data-act="a11y" aria-label="Acessibilidade">${ic('access', 26)}</button>
      <button class="rbtn" data-act="settings" aria-label="Ajustes">${ic('gear', 26)}</button>
    </div>
    <main class="home-main" aria-label="Menu principal">
      <section class="hero">
        <div class="logo-wrap"><h1 class="logo" aria-label="Unids">${LOGO.map(([l, c, r], i) => `<i aria-hidden="true" style="--c:${c};--r:${r}deg;--d:${i * 0.18}s">${l}</i>`).join('')}</h1></div>
        <p class="tagline">Quem fica sem cartas primeiro vence! Jogue com amigos — vendo ou ouvindo.</p>
        <div class="scoreboard" role="group" aria-label="Seu placar">
          <div class="sb">${ic('trophy')}<b>${st.wins}</b><span>Vitórias</span></div>
          <div class="sb">${ic('cards')}<b>${st.games}</b><span>Partidas</span></div>
          <div class="sb">${ic('bolt')}<b>${st.streak}</b><span>Sequência</span></div>
        </div>
      </section>
      <div class="menu" role="group" aria-label="Opções">
        <button class="mbtn yellow" data-act="solo"><span class="micon">${ic('play', 34)}</span><span><b>Jogar</b><small>contra os bots, já!</small></span></button>
        <button class="mbtn sky" data-act="learn"><span class="micon">${ic('cards', 32)}</span><span><b>Aprender a jogar</b><small>treino guiado, passo a passo</small></span></button>
        <button class="mbtn green" data-act="create"><span class="micon">${ic('users', 32)}</span><span><b>Com amigos</b><small>criar uma sala</small></span></button>
        <form class="joinbox" id="joinForm" aria-label="Entrar numa sala com código">
          <label class="sr-only" for="codeIn">Código da sala com 4 letras</label>
          <input id="codeIn" type="text" maxlength="4" placeholder="CÓDIGO" autocomplete="off" autocapitalize="characters" value="${esc(S.pendingJoin || '')}">
          <button class="btn" type="submit">Entrar</button>
        </form>
        <div class="dock">
          <button class="dbtn" data-act="prizes">${ic('trophy')}Prêmios</button>
          <button class="dbtn" data-act="avatars">${ic('face')}Personagens</button>
          <button class="dbtn" data-act="help">${ic('help')}Como jogar</button>
          <button class="dbtn ${dailyAvailable() ? 'gift' : ''}" data-act="daily" ${dailyAvailable() ? '' : 'disabled style="opacity:.55"'}>${ic('gift')}Presente${dailyAvailable() ? '<span class="dot"></span>' : ''}</button>
        </div>
        <div class="conn"><span class="status-dot ${net.open ? 'on' : ''}" id="netDot"></span> <span id="netTxt">${net.open ? 'Conectado ao servidor' : 'Conectando…'}</span></div>
        ${COARSE ? '' : '<div class="kbhint"><kbd>L</kbd> ouvir as opções · <kbd>X</kbd> parar a voz · <kbd>1</kbd>–<kbd>8</kbd> escolher · setas navegam</div>'}
      </div>
    </main>
  </div>`;
  addBadges();
  const nameIn = $('#nameIn');
  nameIn.addEventListener('change', () => { profile.name = nameIn.value.trim().slice(0, 16); save(); sendProfile(); });
  $('#joinForm').addEventListener('submit', e => { e.preventDefault(); ensureName(); const code = $('#codeIn').value.trim().toUpperCase(); if (code.length < 4) { toast('Digite o código de 4 letras.', 'bad'); sfx.error(); return; } net.send({ t: 'join', code }); });
}
function ensureName() {
  const n = $('#nameIn');
  if (n && n.value.trim()) profile.name = n.value.trim().slice(0, 16);
  if (!profile.name) profile.name = 'Jogador' + (100 + Math.floor(Math.random() * 900));
  save(); sendProfile();
}
function sendProfile() { net.send({ t: 'profile', name: profile.name, avatar: profile.avatar, level: progress().level }); }

// ======================= SALA DE ESPERA =======================
async function getInfo() {
  if (S.info) return S.info;
  try { S.info = await (await fetch('/api/info')).json(); } catch { S.info = { urls: [] }; }
  return S.info;
}
async function inviteUrl(code) {
  const info = await getInfo();
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const base = local && info.urls.length ? info.urls[0] : location.origin;
  return `${base}/?sala=${code}`;
}

function renderLobby() {
  const r = S.room, el = $('#screen-lobby');
  const host = isHost();
  const letters = r.code.split('').join(', ');
  el.innerHTML = `
  <div class="lobby-wrap">
    <div class="lobby-top">
      <button class="btn ghost small" data-act="leave">${ic('back')} Sair da sala</button>
      <h2 style="flex:1" id="lobbyH" tabindex="-1">Sala de espera</h2>
      <button class="btn ghost small iconbtn" data-act="help" aria-label="Ajuda">${ic('help')}</button>
    </div>
    <div class="lobby-grid">
      <div class="panel">
        <h3 style="margin-bottom:10px">Jogadores (${r.players.length}/8)</h3>
        <div class="players" role="list">
          ${r.players.map(p => `
            <div class="pcard ${S.speaking.has(p.id) ? 'speaking' : ''}" role="listitem" data-pid="${p.id}">
              ${host && p.id !== S.me ? `<button class="btn ghost small x iconbtn" style="width:34px;height:34px;min-height:34px;font-size:1rem" data-rm="${p.id}" data-bot="${p.bot ? 1 : 0}" aria-label="Remover ${esc(p.name)}">✕</button>` : ''}
              ${avatarSVG(p.avatar)}
              <b>${esc(p.name)}${p.id === S.me ? ' (você)' : ''}</b>
              <div class="tags">${p.id === r.host ? '<span class="pill">👑 anfitrião</span>' : ''}${p.bot ? '<span class="pill">🤖 bot</span>' : ''}${p.voice ? '<span class="pill">🎙️</span>' : ''}${!p.connected ? '<span class="pill">sem conexão</span>' : ''}<span class="pill">Nv ${p.level}</span></div>
            </div>`).join('')}
        </div>
        ${host ? `<button class="btn small" style="margin-top:12px" data-act="addbot" ${r.players.length >= 8 ? 'disabled' : ''}>${ic('bot')} Adicionar bot</button>` : '<p class="muted">Aguardando o anfitrião iniciar…</p>'}
      </div>
      <div class="panel code-box">
        <p class="muted" style="margin:0">Código da sala</p>
        <div class="code" role="text" aria-label="Código da sala: ${letters}">${r.code}</div>
        <div class="qr" id="qrBox" aria-hidden="true"></div>
        <p class="hint" id="linkTxt" style="margin:8px 0;user-select:text"></p>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
          <button class="btn small" data-act="copy">${ic('copy')} Copiar convite</button>
          <button class="btn small ghost" data-act="share">${ic('share')} Compartilhar</button>
        </div>
      </div>
    </div>
    <div class="lobby-grid">
      <div class="panel">
        <h3>Regras da partida</h3>
        <div class="setting"><span>Acumular +2 e +4<br><span class="hint">Quem recebe pode devolver o castigo.</span></span>
          <label class="switch"><input type="checkbox" id="optStack" ${r.settings.stack ? 'checked' : ''} ${host ? '' : 'disabled'} aria-label="Acumular mais dois e mais quatro"><i></i></label></div>
        </div>
      <div class="panel" style="display:grid;gap:10px;align-content:start">
        <h3>Conversa</h3>
        <button class="btn ${meP()?.voice ? 'green' : ''}" data-act="mic" aria-pressed="${!!meP()?.voice}">${ic('mic')} ${meP()?.voice ? 'Voz ligada — tocar para sair' : 'Entrar no chat de voz'}</button>
        <div style="display:flex;gap:8px"><button class="btn ghost" style="flex:1" data-act="emoji">${ic('smile')} Reações</button><button class="btn ghost" style="flex:1" data-act="chat">${ic('chat')} Chat</button></div>
      </div>
    </div>
    ${host ? `<button class="btn gold big" data-act="start" ${r.players.length < 2 ? 'disabled' : ''}>${ic('play')} Começar partida</button>${r.players.length < 2 ? '<p class="hint" style="text-align:center">Adicione um bot ou espere um amigo entrar.</p>' : ''}` : ''}
  </div>`;
  addBadges();
  const stack = $('#optStack');
  stack.addEventListener('change', () => net.send({ t: 'settings', stack: stack.checked }));
  inviteUrl(r.code).then(async url => {
    const t = $('#linkTxt'); if (t) t.textContent = url;
    try { const svg = await (await fetch('/api/qr?text=' + encodeURIComponent(url))).text(); const q = $('#qrBox'); if (q) q.innerHTML = svg; } catch { /* */ }
  });
}

// ======================= JOGO: estrutura =======================
function buildGame() {
  const g = $('#screen-game');
  g.innerHTML = `
  <header class="g-top">
    <div style="display:flex;gap:8px;align-items:center"><button class="rbtn" data-act="menu" aria-label="Menu do jogo">${ic('menu', 26)}</button><span class="room-chip" id="gRoom"></span></div>
    ${COARSE ? "" : `<div class="keystrip" aria-hidden="true"><span><kbd>←</kbd><kbd>→</kbd> escolher</span><span><kbd>Enter</kbd> jogar</span><span><kbd>N</kbd> comprar</span><span><kbd>U</kbd> unids</span><span><kbd>K</kbd> cor</span><span><kbd>M</kbd> mesa</span><span><kbd>L</kbd> mão</span><span><kbd>O</kbd> oponentes</span><span><kbd>H</kbd> ajuda</span></div>`}"}<div class="top-r"><button class="rbtn" data-act="mic" id="gMic" aria-label="Entrar no chat de voz" aria-pressed="false">${ic('mic', 24)}</button><button class="rbtn" data-act="help" aria-label="Ajuda e atalhos de teclado">${ic('help', 26)}</button></div>
  </header>
  <div class="stage" id="stage">
    <div class="rug" aria-hidden="true"></div><div class="rim" aria-hidden="true"></div><div class="table" id="gTable" aria-hidden="true"></div>
    <div class="dirring" id="gDir" aria-hidden="true"></div>
    <div id="gSeats" role="list" aria-label="Outros jogadores"></div>
    <div class="piles">
      <div class="deck" id="gDeck" role="button" tabindex="0" aria-label="Monte de compra. Comprar uma carta"><div id="gDeckCards"></div><span class="dc" id="gDeckCnt"></span></div>
      <div class="pile" id="gPile" aria-hidden="true"></div>
    </div>
    <div class="colorbadge" id="gColor" aria-hidden="true"></div>
    <div class="status" id="gStatus" role="status"></div>
    <div class="me-chip" id="gMe" data-pid=""><div class="av-wrap"><span id="gMeAv"></span><b class="cnt" id="gMeCnt">0</b></div><div class="nametag" id="gMeName"></div></div>
  </div>
  <div class="g-hand" id="gHand" role="group" aria-label="Sua mão"></div>
  <div class="g-actions" id="gActions"></div>`;
  $('#gDeck').addEventListener('click', () => A.draw());
  $('#gDeck').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); A.draw(); } });
  S.built = true;
}

// adversários sentados ao redor da mesa, do lado de fora: o primeiro da vez fica à minha esquerda
const isNarrow = () => innerWidth < 640 && innerHeight > innerWidth * 0.9;
function seatPos(i, n) {
  if (isNarrow()) { // celular em pé: fileira em arco acima da mesa
    if (n <= 4) { const t = n === 1 ? 0.5 : i / (n - 1); return { x: 15 + 70 * t, y: 19 - 10 * Math.sin(Math.PI * t) }; }
    const top = Math.ceil(n / 2); const row2 = i >= top; const k = row2 ? i - top : i; const cnt = row2 ? n - top : top;
    const t = cnt === 1 ? 0.5 : k / (cnt - 1);
    return { x: 13 + 74 * t, y: row2 ? 21 : 9 };
  }
  const a = Math.PI * (1.08 + 0.84 * ((i + 0.5) / n));
  return { x: 50 + Math.cos(a) * 44, y: 59 + Math.sin(a) * 50 };
}

function renderGame(events = [], opts = {}) {
  const r = S.room, gm = r.game; if (!gm) return;
  if (!S.built || !$('#gHand')) buildGame();
  const dealing = !!opts.dealing;
  const mine = gm.turn === S.me && r.phase === 'playing' && !dealing;
  const me = meP();
  $('#gRoom').innerHTML = `Sala <b>${r.code}</b>`;
  $('#stage').dataset.layout = isNarrow() ? 'narrow' : 'wide';
  $('#stage').style.setProperty('--seat-av', r.players.length > 5 ? '44px' : '');
  const idx = r.players.findIndex(p => p.id === S.me);
  const opps = [];
  for (let i = 1; i < r.players.length; i++) opps.push(r.players[(idx + i) % r.players.length]);
  $('#gSeats').innerHTML = opps.map((p, i) => {
    const pos = seatPos(i, opps.length);
    const vx = 50 - pos.x, vy = (isNarrow() ? 61 : 59) - pos.y, vl = Math.hypot(vx, vy) || 1;
    const fa = Math.atan2(vx, -vy) * 180 / Math.PI;
    const cnt = dealing ? (S.dealCount[p.id] || 0) : p.count;
    const m = Math.min(cnt, 8);
    const fan = Array.from({ length: m }).map((_, k) => `<i style="--r:${((k - (m - 1) / 2) * 9).toFixed(1)}deg"></i>`).join('');
    const turn = gm.turn === p.id && r.phase === 'playing' && !dealing;
    return `<div class="seat ${turn ? 'turn' : ''} ${!p.connected ? 'off' : ''} ${S.speaking.has(p.id) ? 'speaking' : ''}" id="seat-${p.id}" data-pid="${p.id}" style="left:${pos.x}%;top:${pos.y}%" role="listitem" aria-label="${esc(p.name)}, ${p.count} cartas${turn ? ', é a vez dele' : ''}${p.voice ? ', no chat de voz' : ''}">
      <div class="fanb" aria-hidden="true" style="--fx:${(vx / vl).toFixed(2)};--fy:${(vy / vl).toFixed(2)};--fa:${fa.toFixed(0)}deg">${fan}</div>
      <div class="av-wrap">${avatarSVG(p.avatar)}<b class="cnt" aria-hidden="true">${cnt}</b></div>
      <div class="nametag">${p.bot ? ic('bot', 14) : ''}${esc(p.name)}${p.voice ? ic('mic', 14) : ''}</div></div>`;
  }).join('');
  $('#gMeAv').innerHTML = avatarSVG(me.avatar);
  $('#gMeName').textContent = me.name;
  $('#gMeCnt').textContent = dealing ? (S.dealCount[S.me] || 0) : gm.hand.length;
  const chip = $('#gMe'); chip.dataset.pid = S.me;
  chip.classList.toggle('turn', mine); chip.classList.toggle('speaking', S.speaking.has(S.me));
  renderCenter(gm, mine, dealing);
  renderHand(gm, mine, events, dealing);
  renderActions(gm, mine, dealing);
  const mic = $('#gMic'); mic.setAttribute('aria-pressed', !!me.voice); mic.setAttribute('aria-label', me.voice ? 'Sair do chat de voz' : 'Entrar no chat de voz'); mic.classList.toggle('on', !!me.voice);
  $('#gDir').classList.toggle('rev', gm.dir < 0);
}

function renderCenter(gm, mine, dealing) {
  const top = gm.top;
  const pile = $('#gPile'); pile.innerHTML = '';
  if (!dealing) {
    const last = S.pile[S.pile.length - 1];
    if (!last || last.card.id !== top.id) {
      S.pile.push({ card: top, rot: Math.round((Math.random() - 0.5) * 30), dx: Math.round((Math.random() - 0.5) * 12), dy: Math.round((Math.random() - 0.5) * 10) });
      if (S.pile.length > 4) S.pile.shift();
    }
    S.pile.forEach((p, i) => {
      const c = cardEl(p.card, { label: false });
      c.style.transform = `translate(${p.dx}px,${p.dy}px) rotate(${p.rot}deg)`; c.style.setProperty('--r', p.rot + 'deg'); c.style.setProperty('--tx', p.dx + 'px'); c.style.setProperty('--ty', p.dy + 'px');
      if (i < S.pile.length - 1) c.classList.add('old');
      if (S.flying === p.card.id) c.classList.add('hide');
      c.dataset.top = i === S.pile.length - 1 ? '1' : '';
      pile.appendChild(c);
    });
  }
  const dc = $('#gDeckCards'); dc.innerHTML = ''; dc.appendChild(backEl()); if (gm.deckCount > 8) dc.appendChild(backEl()); if (gm.deckCount > 30) dc.appendChild(backEl());
  $('#gDeckCnt').textContent = dealing ? (S.dealDeck ?? gm.deckCount) : gm.deckCount;
  $('#gDeck').classList.toggle('canpull', mine && gm.drawn == null || gm.playable.length === 0);
  const col = COLOR_HEX[gm.color];
  $('#screen-game').style.setProperty('--cur', col);
  $('#stage').dataset.color = gm.color;
  const cb = $('#gColor'); cb.innerHTML = `${settings.colorblind ? COLOR_SYM[gm.color] : ''} ${COLOR_NAME[gm.color].toUpperCase()}`;
  cb.style.background = col; cb.style.color = gm.color === 'Y' ? '#3b2a00' : '#fff'; cb.style.visibility = dealing ? 'hidden' : '';
  const st = $('#gStatus');
  let txt, cls = '';
  if (dealing) txt = 'Distribuindo as cartas…';
  else if (S.room.phase === 'over') txt = `Fim! ${nameOf(gm.winner)} venceu!`;
  else if (mine) {
    cls = 'mine';
    txt = gm.pending > 0 ? `Compre ${gm.pending} ou jogue +${gm.pendingType === 'd4' ? '4' : '2/+4'}` : gm.drawn != null ? (gm.playable.length ? 'Jogue uma carta' : 'Sem carta que sirva: compre de novo') : 'Sua vez!';
  } else txt = `Vez de ${nameOf(gm.turn)}${gm.pending > 0 ? ` · +${gm.pending} acumulado` : ''}`;
  st.textContent = txt; st.className = 'status ' + cls;
}

function handStep() {
  const hand = S.room.game.hand;
  const cw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--card-w')) || 92;
  const el = $('#gHand'); const W = el.clientWidth - 70;
  const n = hand.length;
  let step = n > 1 ? (W - cw) / (n - 1) : cw;
  step = Math.max(14, Math.min(step, cw * 0.66));
  el.style.setProperty('--ov', (step - cw) + 'px');
}

function renderHand(gm, mine, events, dealing) {
  const el = $('#gHand');
  const hand = gm.hand;
  if (S.sel == null || !hand.find(c => c.id === S.sel)) {
    const first = hand.find(c => gm.playable.includes(c.id)) || hand[0];
    S.sel = first ? first.id : null;
  }
  el.innerHTML = '';
  el.setAttribute('aria-label', `Sua mão, ${hand.length} carta${hand.length === 1 ? '' : 's'}`);
  const n = hand.length;
  const rs = Math.min(4.2, 34 / Math.max(n, 1)), kk = Math.min(2.2, 11 / Math.max(n, 1));
  hand.forEach((c, i) => {
    const d = cardEl(c);
    const can = mine && gm.playable.includes(c.id);
    d.setAttribute('role', 'button');
    d.setAttribute('aria-label', `${cardName(c)}${mine ? (can ? ', jogável' : ', não jogável') : ''}. Carta ${i + 1} de ${hand.length}`);
    d.tabIndex = c.id === S.sel ? 0 : -1;
    const off = i - (n - 1) / 2;
    d.style.setProperty('--rot', (off * rs).toFixed(1) + 'deg'); d.style.setProperty('--ty', (off * off * kk).toFixed(1) + 'px');
    if (can) d.classList.add('playable'); else if (mine) d.classList.add('dim');
    if (c.id === S.sel) d.classList.add('sel');
    if (dealing) d.classList.add('unseen');
    if (i < 10) d.insertAdjacentHTML('beforeend', `<span class="hn" aria-hidden="true">${i === 9 ? 0 : i + 1}</span>`);
    d.addEventListener('click', () => onCardClick(c.id));
    d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); A.play(c.id); } });
    el.appendChild(d);
  });
  handStep();
  const draw = events.find(e => e.t === 'draw' && e.by === S.me && e.cardsFull);
  if (draw && settings.motion && !dealing) {
    const deck = $('#gDeck').getBoundingClientRect();
    const ids = new Set(draw.cardsFull.map(c => c.id));
    let k = 0;
    $$('.card', el).forEach(d => {
      if (!ids.has(Number(d.dataset.id))) return;
      const end = getComputedStyle(d).transform;
      const r = d.getBoundingClientRect();
      const dx = deck.left + deck.width / 2 - (r.left + r.width / 2), dy = deck.top + deck.height / 2 - (r.top + r.height / 2);
      d.animate([{ transform: `translate(${dx}px,${dy}px) scale(.7) rotate(-30deg)`, opacity: .2 }, { transform: end === 'none' ? 'none' : end, opacity: 1 }], { duration: 520, delay: k++ * 110, easing: 'cubic-bezier(.2,.85,.25,1.1)', fill: 'backwards' });
    });
  }
}

const KK = k => (COARSE ? '' : `<kbd class="kk">${k}</kbd>`);
function renderActions(gm, mine, dealing) {
  const el = $('#gActions');
  const over = S.room.phase === 'over';
  const vulnOther = gm.vulnerable && gm.vulnerable !== S.me;
  const vulnMe = gm.vulnerable === S.me;
  const canU = !over && !dealing && gm.hand.length <= 2 && !gm.called;
  el.innerHTML = `
    ${mine && (gm.drawn == null || gm.playable.length === 0) && !over ? `<button class="btn" data-act="draw">${ic('cards')} Comprar${gm.pending ? ' ' + gm.pending : ''} ${KK('N')}</button>` : ''}
    <button class="btn unids-btn ${vulnMe || (canU && mine && gm.hand.length === 2) ? 'urgent' : ''}" data-act="unids" ${canU ? '' : 'disabled'} aria-label="Gritar Unids! Use quando tiver só duas cartas ou menos">UNIDS! ${KK('U')}</button>
    ${vulnOther ? `<button class="btn gold catch-btn" data-act="catch" aria-label="Pegar ${esc(nameOf(gm.vulnerable))}! Ele esqueceu de gritar Unids">${ic('bolt')} PEGAR ${esc(nameOf(gm.vulnerable).toUpperCase())}! ${KK('C')}</button>` : ''}
    <button class="btn ghost iconbtn" data-act="emoji" aria-label="Reações e frases rápidas">${ic('smile', 26)}</button>
    <button class="btn ghost iconbtn" data-act="chat" aria-label="Abrir chat de texto">${ic('chat', 24)}</button>`;
}

// ---------- distribuição animada das cartas ----------
async function dealAnimation() {
  const r = S.room, gm = r.game;
  const n = r.players.length;
  S.dealing = true; S.dealCount = {}; S.dealDeck = gm.deckCount + n * 7 + 1;
  const token = ++S.dealToken;
  say(S.tipSaid ? 'Distribuindo as cartas.' : 'Distribuindo as cartas. Dica: aperte H a qualquer momento para ouvir todos os comandos.', { urgent: true }); S.tipSaid = true;
  S.pile = [];
  r.players.forEach(p => { S.dealCount[p.id] = 0; });
  if (!settings.motion) { S.dealing = false; S.dealCount = {}; S.dealDeck = null; renderGame([]); return; }
  buildGame();
  renderGame([], { dealing: true });
  await sleep(450);
  if (token !== S.dealToken || S.screen !== 'game') return;
  const deckEl = $('#gDeck'); const dr = deckEl.getBoundingClientRect();
  const from = { left: dr.left, top: dr.top, width: dr.width, height: dr.height };
  const handCards = $$('#gHand .card');
  const gap = n > 5 ? 62 : 82;
  const flights = [];
  let k = 0;
  for (let rd = 0; rd < 7; rd++) {
    for (let pi = 0; pi < n; pi++) {
      const p = r.players[pi]; const delay = k++ * gap;
      let to;
      if (p.id === S.me) { const hc = handCards[rd]; const hr = hc.getBoundingClientRect(); to = { left: hr.left, top: hr.top, width: hr.width, height: hr.height }; }
      else { const sv = $(`#seat-${p.id} .av-wrap`); const sr = sv ? sv.getBoundingClientRect() : { left: innerWidth / 2, top: 40, width: 50, height: 50 }; to = { left: sr.left + sr.width / 2 - 24, top: sr.top + sr.height / 2 - 35, width: 48, height: 70 }; }
      flights.push(new Promise(res => setTimeout(() => {
        if (token !== S.dealToken) return res();
        sfx.draw(panOf(p.id));
        S.dealDeck = Math.max(0, S.dealDeck - 1); const dcn = $('#gDeckCnt'); if (dcn) dcn.textContent = S.dealDeck;
        fly(backEl(), from, to, { dur: 380, rot: (Math.random() - 0.5) * 20 }).then(() => {
          if (token !== S.dealToken) return res();
          S.dealCount[p.id]++;
          if (p.id === S.me) { const hc = handCards[rd]; if (hc) { hc.classList.remove('unseen'); hc.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 260 }); } const mc = $('#gMeCnt'); if (mc) mc.textContent = S.dealCount[S.me]; }
          else { const cn = $(`#seat-${p.id} .cnt`); if (cn) cn.textContent = S.dealCount[p.id]; const fb = $(`#seat-${p.id} .fanb`); if (fb) { const m = Math.min(S.dealCount[p.id], 8); fb.innerHTML = Array.from({ length: m }).map((_, q) => `<i style="--r:${((q - (m - 1) / 2) * 9).toFixed(1)}deg"></i>`).join(''); } }
          res();
        });
      }, delay)));
    }
  }
  await Promise.all(flights);
  if (token !== S.dealToken || S.screen !== 'game') return;
  await sleep(250);
  // vira a primeira carta
  const pr = $('#gPile').getBoundingClientRect();
  sfx.play(0);
  await fly(backEl(), from, { left: pr.left, top: pr.top, width: pr.width, height: pr.height }, { dur: 560, rot: 0 });
  if (token !== S.dealToken || S.screen !== 'game') return;
  S.dealing = false; S.dealCount = {}; S.dealDeck = null;
  S.pile = [];
  renderGame([]);
  const t = $('#gPile .card[data-top="1"]'); if (t) t.classList.add('flipin');
  sfx.color(gm.top.c, 0);
}

// ======================= animações =======================
function fly(el, from, to, { dur = 560, rot = 0, delay = 0 } = {}) {
  if (!settings.motion) return Promise.resolve();
  const fx = $('#fx');
  el.classList.add('fly');
  el.style.setProperty('--card-w', to.width + 'px'); el.style.setProperty('--card-h', to.height + 'px');
  el.style.left = to.left + 'px'; el.style.top = to.top + 'px';
  fx.appendChild(el);
  const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const s = Math.max(.3, from.width / to.width);
  const a = el.animate([
    { transform: `translate(${dx}px,${dy}px) scale(${s}) rotate(-28deg)`, opacity: .85 },
    { transform: `translate(${dx * .15}px,${dy * .15 - 24}px) scale(1.14) rotate(${rot * .6}deg)`, opacity: 1, offset: .78 },
    { transform: `translate(0,0) scale(1) rotate(${rot}deg)`, opacity: 1 },
  ], { duration: dur, delay, easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'both' });
  return a.finished.then(() => el.remove()).catch(() => el.remove());
}
function centerRect(w, h, x = innerWidth / 2, y = innerHeight / 2) { return { left: x - w / 2, top: y - h / 2, width: w, height: h }; }
function seatRect(id) {
  const e = id === S.me ? $('#gHand') : $('#seat-' + id);
  if (e) { const r = e.getBoundingClientRect(); return centerRect(60, 88, r.left + r.width / 2, r.top + r.height / 2); }
  return centerRect(60, 88, innerWidth / 2, 60);
}
function banner(text, color = '#fff') {
  if (!settings.motion) return;
  const b = document.createElement('div'); b.className = 'banner'; b.textContent = text; b.style.setProperty('--bc', color);
  $('#fx').appendChild(b); setTimeout(() => b.remove(), 1400);
}
function flash(color) {
  if (!settings.motion) return;
  const f = document.createElement('div'); f.className = 'flash'; f.style.setProperty('--fc', color);
  $('#fx').appendChild(f); setTimeout(() => f.remove(), 800);
}
function shakeScreen() { if (!settings.motion) return; const g = $('#screen-game'); g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake'); setTimeout(() => g.classList.remove('shake'), 600); }
function confetti(n = 90) {
  if (!settings.motion) return;
  const colors = ['#e5484d', '#f5b82e', '#2fb67c', '#3b82f6', '#ff7aa8', '#fff'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i'); c.className = 'confetti';
    c.style.left = Math.random() * 100 + 'vw'; c.style.background = colors[i % colors.length];
    c.style.setProperty('--dx', (Math.random() - .5) * 300 + 'px'); c.style.setProperty('--rot', Math.random() * 900 + 'deg');
    c.style.animationDuration = 2.2 + Math.random() * 2.2 + 's'; c.style.animationDelay = Math.random() * .8 + 's';
    $('#fx').appendChild(c); setTimeout(() => c.remove(), 5500);
  }
}
function bubble(id, emoji) {
  const host = id === S.me ? $('#gMe') || $('.pcard[data-pid="' + id + '"]') : ($('#seat-' + id) || $(`.pcard[data-pid="${id}"]`));
  if (!host) return;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const b = document.createElement('div'); b.className = 'bubble'; b.textContent = emoji;
  host.appendChild(b); setTimeout(() => b.remove(), 2300);
}
const panOf = id => { // posição estéreo do jogador na mesa
  if (!S.room || id === S.me) return 0;
  const idx = S.room.players.findIndex(p => p.id === S.me);
  const n = S.room.players.length; const k = ((S.room.players.findIndex(p => p.id === id) - idx + n) % n);
  return n > 2 ? (k / (n - 1)) * 1.6 - 0.8 : 0;
};

function animateEvents(events) {
  const gm = S.room.game;
  events.forEach((ev, i) => {
    switch (ev.t) {
      case 'play': {
        const pr = $('#gPile').getBoundingClientRect();
        const to = { left: pr.left, top: pr.top, width: pr.width, height: pr.height };
        const from = ev.by === S.me && S.flyFrom && S.flyFrom.id === ev.card.id ? S.flyFrom.rect : seatRect(ev.by);
        const last = S.pile[S.pile.length - 1];
        const el = cardEl(ev.card, { label: false });
        sfx.play(panOf(ev.by)); sfx.color(ev.card.c, panOf(ev.by), ['skip', 'rev', 'd2', 'd4'].includes(ev.card.v));
        vibrate(ev.by === S.me ? 25 : 10);
        fly(el, from, to, { rot: last ? last.rot : 0 }).then(() => {
          if (S.flying === ev.card.id) S.flying = null;
          const t = $('#gPile .card[data-top="1"]');
          if (t) { t.classList.remove('hide'); t.classList.add('landing'); }
          if (ev.card.c === 'W') flash(COLOR_HEX[ev.color]);
        });
        S.flyFrom = null;
        break;
      }
      case 'draw': {
        sfx.draw(panOf(ev.by));
        if (ev.by !== S.me) {
          const deck = $('#gDeck').getBoundingClientRect();
          const to = seatRect(ev.by);
          for (let k = 0; k < Math.min(ev.n, 4); k++) fly(backEl(), { left: deck.left, top: deck.top, width: deck.width, height: deck.height }, to, { dur: 480, delay: k * 120 });
        } else vibrate([15, 40, 15]);
        break;
      }
      case 'skip': { sfx.skip(panOf(ev.target)); banner('BLOQUEIO!', '#ff5d73'); const s = $('#seat-' + ev.target); if (s) s.animate([{ transform: 'rotate(-6deg)' }, { transform: 'rotate(6deg)' }, { transform: 'none' }], { duration: 400 }); break; }
      case 'reverse': sfx.reverse(); banner('REVERSO!', '#35d49a'); break;
      case 'pending': sfx.plus(ev.n / 2); banner('+' + ev.n + '!', '#ff9d2e'); if (ev.n >= 4) shakeScreen(); break;
      case 'unids': sfx.unids(); if (ev.by !== S.me || true) banner('UNIDS!', '#ffcf4a'); break;
      case 'catch': sfx.alert(); banner('PEGO!', '#ff5d73'); break;
      case 'vulnerable': if (ev.by !== S.me) sfx.alert(); else sfx.alert(); break;
      case 'timeout': sfx.nope(); break;
      case 'win': break;
      default:
    }
  });
}

function narrationFor(events, prevRoom) {
  const out = []; const gm = S.room.game;
  for (const ev of events) {
    switch (ev.t) {
      case 'start': out.push(`A partida começou! Carta inicial: ${cardName(gm.top)}.`); break;
      case 'play': {
        let s = `${nameOf(ev.by)} ${ev.by === S.me ? 'jogou' : 'jogou'} ${cardName(ev.card)}`;
        if (ev.card.c === 'W') s += `, nova cor ${COLOR_NAME[ev.color]}`;
        out.push(s); break;
      }
      case 'draw': {
        if (ev.by === S.me) out.push(`Você comprou ${ev.n} carta${ev.n === 1 ? '' : 's'}${ev.cardsFull ? ': ' + ev.cardsFull.map(cardName).join(', ') : ''}`);
        else out.push(`${nameOf(ev.by)} comprou ${ev.n} carta${ev.n === 1 ? '' : 's'}`);
        break;
      }
      case 'skip': out.push(ev.target === S.me ? 'Você perdeu a vez' : `${nameOf(ev.target)} perdeu a vez`); break;
      case 'reverse': out.push('Sentido invertido'); break;
      case 'pending': out.push(`Acumulado: mais ${ev.n}`); break;
      case 'unids': out.push(`${nameOf(ev.by)} gritou Unids!`); break;
      case 'vulnerable': out.push(ev.by === S.me ? 'Você está com uma carta e não gritou Unids! Aperte U agora!' : `${nameOf(ev.by)} está com uma carta e esqueceu o Unids! Aperte C para pegar!`); break;
      case 'catch': out.push(`${nameOf(ev.by)} pegou ${nameOf(ev.target)}, que compra 2 cartas`); break;
      case 'timeout': out.push(`${nameOf(ev.by)} demorou demais`); break;
      case 'pass': out.push(`${nameOf(ev.by)} passou a vez`); break;
      case 'win': out.push(`${nameOf(ev.by)} venceu a partida!`); break;
      case 'canplaydrawn': if (ev.by === S.me) out.push('Você pode jogar a carta comprada'); break;
      default:
    }
  }
  return out;
}

// ======================= recebimento do estado =======================
function onRoom(m) {
  const prev = S.room; const room = m.room; const events = m.events || [];
  S.room = room; S.me = room.me;
  if (room.game && room.game.serverNow) S.clockOff = Date.now() - room.game.serverNow;
  voice.sync(room.players);
  closeJoinSpinner();
  if (room.phase === 'lobby') {
    S.built = false; S.pile = [];
    if (S.screen !== 'lobby') { show('lobby'); sfx.join(); clearTimeout(S.lobbySay); S.lobbySay = setTimeout(() => { if (S.room && S.room.phase === 'lobby') say(`Você está na sala ${room.code.split('').join(', ')}. ${room.players.length} jogador${room.players.length > 1 ? 'es' : ''}.${menuActive() ? ' Aperte H para ouvir as opções da sala.' : ''}`, { urgent: true }); }, 450); setTimeout(() => $('#lobbyH') && $('#lobbyH').focus(), 80); }
    renderLobby();
    for (const ev of events) {
      if (ev.t === 'joined' && ev.by !== S.me) { sfx.join(); say(`${nameOf(ev.by)} entrou na sala`); toast(`${nameOf(ev.by)} entrou na sala`, 'good'); }
      if (ev.t === 'left') { const nm = prev && prev.players.find(p => p.id === ev.by); if (nm) { say(`${nm.name} saiu da sala`); toast(`${nm.name} saiu`); } }
    }
    return;
  }
  // jogando ou fim
  if (S.screen !== 'game') { show('game'); S.built = false; S.pile = []; }
  const startEv = events.find(e => e.t === 'start');
  if (startEv) {
    tut.stop(); S.gid++; S.deltas = {}; S.resultShown = false; S.log = []; S.turnWarned = -1; closeAllModals(); S.pile = []; S.sel = null;
    dealAnimation().then(() => {
      if (S.screen !== 'game' || !S.room || !S.room.game || S.dealing) return;
      if (S.room.tutorial) { tut.start(); return; }
      const g2 = S.room.game; const tx = [`A partida começou! Carta inicial: ${cardName(g2.top)}.`];
      if (g2.turn === S.me && S.room.phase === 'playing') { sfx.turn(); vibrate([60, 40, 60]); tx.push(turnSummary()); } else tx.push(`Vez de ${nameOf(g2.turn)}.`);
      S.log.push(...tx); S.lastTurn = null; say(tx.join(' '), { urgent: true, interrupt: true });
    });
    return;
  }
  if (S.dealing) return;
  // contabilizar estatísticas minhas
  for (const ev of events) {
    if (ev.t === 'play' && ev.by === S.me) { const d = S.deltas; d.plays = (d.plays || 0) + 1; if (['d4', 'd2', 'skip', 'rev'].includes(ev.card.v)) d[ev.card.v] = (d[ev.card.v] || 0) + 1; }
    if (ev.t === 'unids' && ev.by === S.me) S.deltas.unids = (S.deltas.unids || 0) + 1;
    if (ev.t === 'catch' && ev.by === S.me) S.deltas.catches = (S.deltas.catches || 0) + 1;
  }
  const playEv = [...events].reverse().find(e => e.t === 'play');
  if (playEv && settings.motion && S.built) S.flying = playEv.card.id;
  renderGame(events);
  if (startEv || !S.built) { /* primeira renderização */ }
  if (playEv && !S.built) S.flying = null;
  animateEvents(events);
  // fala
  const texts = narrationFor(events, prev);
  const gm = room.game;
  const turnEv = events.find(e => e.t === 'turn' || e.t === 'play' || e.t === 'draw' || e.t === 'pass' || e.t === 'skip');
  const nowTurn = gm.turn + ':' + gm.turnNo;
  const myTurnNow = gm.turn === S.me && room.phase === 'playing';
  const newTurn = S.lastTurn !== gm.turn + ':' + (gm.drawn ?? '') + ':' + gm.pending + ':' + room.players.map(p => p.count).join();
  if (myTurnNow && newTurn && (turnEv || startEv)) {
    sfx.turn(); vibrate([60, 40, 60]);
    texts.push(turnSummary());
  } else if (room.phase === 'playing' && turnEv && !myTurnNow && settings.narration && !settings.sr) texts.push(`Vez de ${nameOf(gm.turn)}`);
  S.lastTurn = gm.turn + ':' + (gm.drawn ?? '') + ':' + gm.pending + ':' + room.players.map(p => p.count).join();
  if (texts.length) { S.log.push(...texts); S.log = S.log.slice(-25); say(texts.join('. ') + '.', { urgent: myTurnNow && !!turnEv, interrupt: myTurnNow }); }
  // vitória
  const win = events.find(e => e.t === 'win');
  if (win) { setTimeout(() => showResult(win), 1500); }
  else if (room.phase === 'over' && !S.resultShown && !events.length) showResult(null, true);
  if (room.phase === 'playing') $('#gDir') && $('#gDir').classList.toggle('rev', gm.dir < 0);
  tut.sync();
}

function turnSummary() {
  const gm = S.room.game; const me = gm.hand; const pl = gm.playable.length;
  let s = `Sua vez. Na mesa: ${topDesc(gm)}.`;
  if (gm.drawn != null) return `${s} ${pl ? 'Jogue uma carta.' : 'Nenhuma carta serve. Compre de novo.'}`;
  if (gm.pending > 0) s += ` Você deve comprar ${gm.pending}${pl ? ` ou jogar um mais ${gm.pendingType === 'd4' ? 'quatro' : 'dois ou mais quatro'}` : ''}.`;
  s += ` Você tem ${me.length} cartas, ${pl} jogáve${pl === 1 ? 'l' : 'is'}.`;
  const sel = me.find(c => c.id === S.sel);
  if (sel && pl) { const first = me.find(c => gm.playable.includes(c.id)); if (first) { S.sel = first.id; renderSelOnly(); s += ` Selecionada: ${cardName(first)}.`; } }
  return s;
}

// ======================= resultado / prêmios =======================
function showResult(win, silent) {
  if (S.resultShown) return; S.resultShown = true;
  const r = S.room; if (!r || !r.game || r.phase !== 'over') { S.resultShown = false; return; }
  const gm = r.game; const won = gm.winner === S.me;
  let rec = null;
  if (!silent && S.recorded !== S.gid) {
    S.recorded = S.gid;
    rec = recordGame({ won, deltas: S.deltas, withFriends: r.players.filter(p => !p.bot).length > 1, vsBots: r.players.some(p => p.bot) });
    sendProfile();
  }
  const w = pById(gm.winner);
  const scores = (gm.scores || []).slice().sort((a, b) => a.left - b.left);
  if (won) { sfx.win(); confetti(); vibrate([100, 60, 100, 60, 200]); } else sfx.lose();
  say(won ? `Parabéns, você venceu! Você ganhou ${gm.points} pontos.` : `${w ? w.name : 'Alguém'} venceu a partida. Mais sorte da próxima vez!`, { urgent: true });
  const pr = progress();
  const m = openModal(`
    <div style="text-align:center">
      <div style="width:110px;margin:0 auto">${avatarSVG(w ? w.avatar : 0)}</div>
      <h2 tabindex="-1" id="resH">${won ? '🏆 Você venceu!' : `${esc(w ? w.name : '?')} venceu!`}</h2>
      <p class="muted" style="margin:4px 0 0">${gm.points} pontos em jogo</p>
    </div>
    ${rec ? `<div class="result-xp">
      <div class="stat-line"><span>✨ Experiência</span><span>+${rec.xpGain} XP</span></div>
      <div class="stat-line"><span>🪙 Moedas</span><span>+${rec.coinGain}</span></div>
      <div class="lvl"><span class="badge">Nv ${pr.level}</span><div class="bar"><i style="width:${pr.pct}%"></i></div></div>
      ${rec.levelUp ? `<div class="stat-line" style="background:rgba(255,207,74,.25)"><span>🎉 Subiu para o nível ${rec.levelUp}!</span><span>${AVATARS.filter(a => a.level === rec.levelUp).map(a => 'Novo: ' + a.name).join(', ')}</span></div>` : ''}
      ${rec.fresh.map(a => `<div class="stat-line" style="background:rgba(53,212,154,.25)"><span>${a.icon} Conquista: ${a.name}</span><span>+${a.coins} 🪙</span></div>`).join('')}
    </div>` : ''}
    <h3 style="margin:10px 0 6px">Cartas que sobraram</h3>
    <div style="display:grid;gap:6px">${scores.map((s, i) => `<div class="stat-line"><span>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '•'} ${esc(nameOf(s.id) === 'Você' ? 'Você' : nameOf(s.id))}</span><span>${s.left} pts</span></div>`).join('')}</div>
    <div class="actions">
      <button class="btn ghost" data-act="leave" data-close>Sair</button>
      ${isHost() ? '<button class="btn ghost" data-act="tolobby" data-close>Voltar à sala</button><button class="btn gold" data-act="again" data-close autofocus>🔁 Jogar de novo</button>' : '<span class="hint" style="align-self:center">Aguardando o anfitrião…</span>'}
    </div>`, { label: 'Resultado da partida', closable: true });
  if (rec && rec.fresh.length) { sfx.coin(); rec.fresh.forEach(a => say(`Conquista desbloqueada: ${a.name}`)); }
  const h = $('#resH', m.el); if (h) setTimeout(() => h.focus(), 60);
}

// ======================= AÇÕES do jogador =======================
function onCardClick(id) {
  const gm = S.room.game;
  if (COARSE && S.sel !== id) { selectCard(id, true); return; }
  A.play(id);
}

function selectCard(id, speakIt) {
  const gm = S.room.game; const i = gm.hand.findIndex(c => c.id === id); if (i < 0) return;
  S.sel = id; renderSelOnly();
  const c = gm.hand[i];
  const mine = gm.turn === S.me;
  const can = gm.playable.includes(id);
  sfx.color(c.c, gm.hand.length > 1 ? (i / (gm.hand.length - 1)) * 1.6 - .8 : 0, ['skip', 'rev', 'd2', 'd4'].includes(c.v));
  vibrate(can ? 15 : 5);
  if (speakIt) say(`${cardName(c)}${mine ? (can ? ', jogável' : ', não jogável') : ''}. ${i + 1} de ${gm.hand.length}`, { interrupt: true });
  const el = $(`#gHand .card[data-id="${id}"]`);
  if (el && $('#gHand').contains(document.activeElement)) el.focus({ preventScroll: true });
}
function renderSelOnly() {
  $$('#gHand .card').forEach(d => { const on = Number(d.dataset.id) === S.sel; d.classList.toggle('sel', on); d.tabIndex = on ? 0 : -1; });
}

function pickColor() {
  return new Promise(resolve => {
    S.picking = true;
    say('Escolha a cor. Um, vermelho. Dois, amarelo. Três, verde. Quatro, azul.', { urgent: true });
    const names = ['vermelho', 'amarelo', 'verde', 'azul'];
    const m = openModal(`<h2 tabindex="-1">Escolha a nova cor</h2><p class="muted">Aperte 1, 2, 3 ou 4 — ou fale a cor.</p>
      <div class="colorpick">${COLOR_KEYS.map((k, i) => `<button data-k="${k}" style="background:${COLOR_HEX[k]};${k === 'Y' ? 'color:#3b2a00;text-shadow:none' : ''}" aria-label="${i + 1}. ${names[i]}" ${i === 0 ? 'autofocus' : ''}><span>${COLOR_SYM[k]}</span>${i + 1} · ${names[i].toUpperCase()}</button>`).join('')}</div>
      <div class="actions"><button class="btn ghost" data-close>Cancelar</button></div>`, { label: 'Escolha a nova cor', onClose: () => { S.picking = false; S.colorResolve = null; resolve(null); } });
    const done = k => { S.colorResolve = null; S.picking = false; m.close(); resolve(k); };
    S.colorResolve = k => { if (k) { S.picking = false; S.colorResolve = null; m.el.closest('.overlay').remove(); S.modalStack = S.modalStack.filter(x => x !== m); syncPad(); resolve(k); } };
    if (settings.gestures || COARSE) { // sem enxergar: deslizar troca a cor, toque duplo escolhe
      const ov = m.el.closest('.overlay'); let ci = 0, sx = 0, sy = 0, lastT = 0;
      say('Escolha a cor. Deslize para o lado para ouvir as cores e toque duas vezes para escolher.', { urgent: true });
      ov.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
      ov.addEventListener('pointerup', e => {
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) > 40 || Math.abs(dy) > 40) { ci = (ci + ((Math.abs(dx) > Math.abs(dy) ? dx : dy) > 0 ? 1 : 3)) % 4; say(`${ci + 1}, ${names[ci]}`, { urgent: true, interrupt: true }); return; }
        if (e.target.closest('[data-k]') || e.target.closest('[data-close]')) return;
        const now = Date.now(); if (now - lastT < 450) { lastT = 0; S.colorResolve && S.colorResolve(COLOR_KEYS[ci]); } else { lastT = now; say(`${ci + 1}, ${names[ci]}`, { urgent: true, interrupt: true }); }
      });
    }
    $$('[data-k]', m.el).forEach(b => b.addEventListener('click', () => { const k = b.dataset.k; S.picking = false; S.colorResolve = null; m.el.closest('.overlay').remove(); S.modalStack = S.modalStack.filter(x => x !== m); syncPad(); resolve(k); }));
  });
}

const A = {
  async play(id) {
    const r = S.room; if (!r || r.phase !== 'playing' || S.dealing) return;
    const gm = r.game;
    id = id ?? S.sel;
    const c = gm.hand.find(x => x.id === id); if (!c) return;
    if (gm.turn !== S.me) { sfx.nope(); say('Ainda não é a sua vez.', { urgent: true }); vibrate(80); return; }
    if (!gm.playable.includes(id)) {
      sfx.nope(); vibrate(80);
      say(gm.pending ? `Não pode. Compre ${gm.pending} cartas ou jogue um mais ${gm.pendingType === 'd4' ? 'quatro' : 'dois'}.` : `${cardName(c)} não combina com ${topDesc(gm)}.`, { urgent: true });
      const el = $(`#gHand .card[data-id="${id}"]`); if (el) el.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 250 });
      return;
    }
    let color;
    if (c.c === 'W') { color = await pickColor(); if (!color) return; }
    const el = $(`#gHand .card[data-id="${id}"]`);
    if (el) S.flyFrom = { id, rect: el.getBoundingClientRect() };
    // se vai ficar com 1 carta, lembra o Unids
    net.send({ t: 'play', card: id, color });
  },
  draw() {
    const r = S.room; if (!r || r.phase !== 'playing' || S.dealing) return;
    if (r.game.turn !== S.me) { sfx.nope(); say('Ainda não é a sua vez.', { urgent: true }); return; }
    if (r.game.drawn != null && r.game.playable.length) { say('Você tem carta para jogar. Jogue uma carta.', { urgent: true }); return; }
    net.send({ t: 'draw' });
  },
  pass() { if (S.room?.game?.drawn != null) net.send({ t: 'pass' }); else say('Compre uma carta antes de passar.', { urgent: true }); },
  unids() {
    const gm = S.room?.game; if (!gm) return;
    if (gm.hand.length > 2) { sfx.nope(); say('Ainda não! Só com duas cartas ou menos.', { urgent: true }); return; }
    net.send({ t: 'unids' });
  },
  catchIt() { if (S.room?.game?.vulnerable && S.room.game.vulnerable !== S.me) net.send({ t: 'catch' }); else say('Ninguém para pegar agora.', { urgent: true }); },
  sorted() { return S.room?.game?.hand || []; },
  move(dir, playableOnly) {
    const gm = S.room?.game; if (!gm || !gm.hand.length) return;
    const hand = gm.hand;
    let pool = hand;
    if ((playableOnly || settings.onlyPlayable) && gm.turn === S.me && gm.playable.length) pool = hand.filter(c => gm.playable.includes(c.id));
    let i = pool.findIndex(c => c.id === S.sel);
    if (i < 0) i = dir > 0 ? -1 : 0;
    const nx = (i + dir + pool.length) % pool.length;
    selectCard(pool[nx].id, true);
  },
  edge(first) { const h = S.room?.game?.hand; if (h && h.length) selectCard(first ? h[0].id : h[h.length - 1].id, true); },
  readHand() {
    const gm = S.room?.game; if (!gm) return;
    if (!gm.hand.length) return say('Você não tem cartas.', { urgent: true });
    const parts = gm.hand.map((c, i) => `${i + 1}, ${cardName(c)}${gm.turn === S.me ? (gm.playable.includes(c.id) ? ', jogável' : ', não jogável') : ''}`);
    say(`Sua mão, ${gm.hand.length} cartas. ${parts.join('. ')}.`, { urgent: true, interrupt: true });
  },
  readColor() { const gm = S.room?.game; if (!gm) return; say(`A cor da mesa é ${COLOR_NAME[gm.color]}.`, { urgent: true, interrupt: true }); },
  readTable() {
    const r = S.room; const gm = r?.game; if (!gm) return;
    say(`Na mesa: ${topDesc(gm)}. ${gm.turn === S.me ? 'É a sua vez.' : 'Vez de ' + nameOf(gm.turn) + '.'} Sentido ${gm.dir > 0 ? 'horário' : 'anti-horário'}. ${gm.pending ? 'Acumulado: mais ' + gm.pending + '.' : ''} Monte com ${gm.deckCount} cartas.`, { urgent: true, interrupt: true });
  },
  readPlayers() {
    const r = S.room; if (!r) return;
    say(r.players.filter(p => p.id !== S.me).map(p => `${p.name} tem ${p.count} carta${p.count === 1 ? '' : 's'}${r.game && r.game.turn === p.id ? ', está na vez' : ''}`).join('. ') + '.', { urgent: true, interrupt: true });
  },
  readLog() { say(S.log.length ? S.log.slice(-5).join('. ') + '.' : 'Nada aconteceu ainda.', { urgent: true, interrupt: true }); },
  readTime() {
    const gm = S.room?.game; if (!gm || !gm.deadline) return say('Sem limite de tempo.', { urgent: true });
    const left = Math.max(0, Math.round((gm.deadline + S.clockOff - Date.now()) / 1000)); say(`${left} segundos.`, { urgent: true, interrupt: true });
  },
  menuActive,
  selectIndex(i) { const h = S.room?.game?.hand; if (h && h[i]) selectCard(h[i].id, true); },
  repeat() { if (tut.active) tut.repeat(); else if (S.screen === 'game') speak(COMMANDS_SPEECH, { interrupt: true }); else A.menuHelp(); },
  menuKeysOn: () => S.screen === 'home' || S.screen === 'lobby',
  menuSay() { const it = menuItems(); if (!it.length) return; const i = S.menuIdx % it.length; S.menuReadId = (S.menuReadId || 0) + 1; menuHighlight(i); menuVoice(`${i + 1}, ${it[i].label}. Opção ${i + 1} de ${it.length}`); sfx.click(); },
  menuMove(d) { const it = menuItems(); if (!it.length) return; S.menuIdx = (S.menuIdx + d + it.length) % it.length; A.menuSay(); },
  menuPick(n) { const it = menuItems(); if (it[n]) { S.menuIdx = n; sfx.click(); it[n].act(); } },
  menuActivate() { const it = menuItems(); const x = it[S.menuIdx % (it.length || 1)]; if (x) { sfx.click(); x.act(); } },
  menuHelp() { readMenuAll(); },
  state: () => S,
  colorKey(i) { if (S.colorResolve) S.colorResolve(COLOR_KEYS[i]); },
  colorName(k) { if (S.colorResolve) S.colorResolve(k); },
  picking: () => S.picking,
  findCard(words) { // comandos de voz: "jogar sete vermelho"
    const gm = S.room?.game; if (!gm) return null;
    const vals = { zero: '0', um: '1', uma: '1', dois: '2', duas: '2', três: '3', tres: '3', quatro: '4', cinco: '5', seis: '6', sete: '7', oito: '8', nove: '9', bloqueio: 'skip', pula: 'skip', reverso: 'rev', inverter: 'rev', coringa: 'wild' };
    const cols = { vermelho: 'R', vermelha: 'R', amarelo: 'Y', amarela: 'Y', verde: 'G', azul: 'B' };
    let color = null, val = null; const t = words.split(/\s+/);
    for (const w of t) { if (cols[w]) color = cols[w]; if (vals[w]) val = vals[w]; }
    if (/mais (quatro|4)/.test(words)) val = 'd4'; else if (/mais (dois|2)/.test(words)) val = 'd2';
    if (!color && !val) return null;
    const cands = gm.hand.filter(c => (!color || c.c === color || c.c === 'W') && (!val || c.v === val));
    return cands.find(c => gm.playable.includes(c.id)) || cands[0] || null;
  },
};

// ======================= emoji, chat, voz =======================
function reactionsHTML() {
  return `<div class="panel emoji-pop" role="dialog" aria-label="Reações e frases rápidas">
    <div class="emoji-row">${EMOJIS.map(([e, n], i) => `<button data-emoji="${e}" aria-label="${i + 1}. ${n}">${e}</button>`).join('')}</div>
    <div class="phrases">${PHRASES.map((p, i) => `<button data-phrase="${esc(p)}" aria-label="Frase ${i + 1}: ${esc(p)}">${esc(p)}</button>`).join('')}</div>
    <p class="hint" style="margin:8px 0 0">Teclado: <kbd>E</kbd>+número = reação · <kbd>F</kbd>+número = frase</p></div>`;
}
let popTimer;
function toggleEmoji(force) {
  const old = $('.emoji-pop');
  if (old && force !== true) { old.remove(); return false; }
  if (old) return true;
  const wrap = document.createElement('div'); wrap.innerHTML = reactionsHTML();
  const pop = wrap.firstElementChild; document.body.appendChild(pop);
  $$('[data-emoji]', pop).forEach(b => b.addEventListener('click', () => { sendEmoji(b.dataset.emoji); pop.remove(); }));
  $$('[data-phrase]', pop).forEach(b => b.addEventListener('click', () => { sendChat(b.dataset.phrase); pop.remove(); }));
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') { pop.remove(); } });
  const f = $('button', pop); if (f) f.focus();
  clearTimeout(popTimer); popTimer = setTimeout(() => pop.remove(), 12000);
  return true;
}
function sendEmoji(e) { net.send({ t: 'emoji', e }); sfx.emoji(); bubble(S.me, e); }
function sendChat(text) { if (!text.trim()) return; net.send({ t: 'chat', text }); addChat({ from: S.me, name: 'Você', text }, true); }

function ensureChat() {
  if ($('#chat')) return $('#chat');
  const c = document.createElement('aside'); c.id = 'chat'; c.className = 'chat'; c.setAttribute('aria-label', 'Chat da sala'); c.setAttribute('role', 'complementary');
  c.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px"><h3 tabindex="-1" id="chatH">Chat da sala</h3><button class="btn ghost small iconbtn" data-act="chatclose" aria-label="Fechar chat">${ic('close')}</button></div>
    <div class="log" id="chatLog" role="log" aria-live="off"></div>
    <div class="emoji-row">${EMOJIS.map(([e, n]) => `<button data-emoji="${e}" aria-label="${n}">${e}</button>`).join('')}</div>
    <form id="chatForm" style="display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:8px"><input id="chatIn" type="text" maxlength="200" placeholder="Escreva uma mensagem" aria-label="Mensagem" autocomplete="off"><button class="btn" type="submit" aria-label="Enviar">➤</button></form>`;
  document.body.appendChild(c);
  $$('[data-emoji]', c).forEach(b => b.addEventListener('click', () => sendEmoji(b.dataset.emoji)));
  $('#chatForm', c).addEventListener('submit', e => { e.preventDefault(); const i = $('#chatIn'); sendChat(i.value); i.value = ''; });
  c.addEventListener('keydown', e => { if (e.key === 'Escape') closeChat(); });
  return c;
}
function openChat() { const c = ensureChat(); c.classList.add('open'); S.unread = 0; setTimeout(() => $('#chatIn').focus(), 50); }
function closeChat() { const c = $('#chat'); if (c) c.classList.remove('open'); }
function addChat(m, mine) {
  S.chat.push(m); if (S.chat.length > 80) S.chat.shift();
  const c = ensureChat(); const log = $('#chatLog', c);
  const d = document.createElement('div'); d.className = 'msg' + (mine ? ' me' : '');
  d.innerHTML = `<small>${esc(m.name)}</small>${esc(m.text)}`; log.appendChild(d); log.scrollTop = log.scrollHeight;
}

async function toggleMic() {
  const me = meP(); if (!me) return;
  if (me.voice) { voice.stop(); say('Chat de voz desligado.', { urgent: true }); return; }
  try {
    await voice.start(S.room.players, S.me);
    toast('🎙️ Microfone ligado. Todos no chat de voz podem ouvir você.', 'good'); say('Chat de voz ligado. Aperte M para silenciar o microfone.', { urgent: true }); sfx.join();
  } catch (e) {
    const msg = location.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(location.hostname)
      ? 'O celular só libera o microfone em conexão segura. Abra o endereço https:// do jogo (aceite o aviso de certificado).'
      : (e && e.name === 'NotAllowedError' ? 'Permissão do microfone negada. Libere nas configurações do navegador.' : (e.message || 'Não foi possível ligar o microfone.'));
    toast(msg, 'bad'); say(msg, { urgent: true }); sfx.error();
  }
}
function toggleMute() {
  if (!voice.active) return say('O chat de voz está desligado.', { urgent: true });
  voice.setMuted(!voice.muted);
  say(voice.muted ? 'Microfone silenciado.' : 'Microfone aberto.', { urgent: true }); toast(voice.muted ? '🔇 Microfone silenciado' : '🎙️ Microfone aberto');
}

// ======================= menus / modais =======================
function openAvatars() {
  const lvl = progress().level;
  const m = openModal(`<h2 tabindex="-1">Escolha seu personagem</h2><p class="muted">Suba de nível jogando para liberar todos.</p>
    <div class="grid-av" role="group" aria-label="Personagens">${AVATARS.map((a, i) => {
    const locked = a.level > lvl;
    return `<button class="av-opt ${locked ? 'locked' : ''}" data-av="${i}" aria-pressed="${profile.avatar === i}" aria-label="${a.name}${locked ? ', bloqueado até o nível ' + a.level : ''}">${avatarSVG(i)}<div>${a.name.split(' ')[0]}</div><div class="hint">${locked ? '🔒 Nv ' + a.level : ''}</div></button>`;
  }).join('')}</div>
    <h3 style="margin:16px 0 8px">Temas da mesa</h3>
    <div class="themes">${THEMES.map(t => `<button class="theme" data-theme="${t.id}" aria-pressed="${profile.theme === t.id}" style="background:linear-gradient(135deg,${t.a},${t.b})" aria-label="Tema ${t.name}${profile.themes.includes(t.id) ? '' : ', custa ' + t.cost + ' moedas'}">${t.name}<br>${profile.themes.includes(t.id) ? '' : '🪙 ' + t.cost}</button>`).join('')}</div>
    <div class="actions"><span class="pill" style="margin-right:auto">🪙 ${profile.coins}</span><button class="btn gold" data-close>Pronto</button></div>`, { label: 'Personagens e temas' });
  $$('[data-av]', m.el).forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.av), a = AVATARS[i];
    if (a.level > progress().level) { sfx.nope(); say(`${a.name} é liberado no nível ${a.level}.`, { urgent: true }); return; }
    profile.avatar = i; save(); sendProfile(); sfx.click(); say(`Personagem: ${a.name}`);
    $$('[data-av]', m.el).forEach(x => x.setAttribute('aria-pressed', x === b));
    if (S.screen === 'home') renderHome();
  }));
  $$('[data-theme]', m.el).forEach(b => b.addEventListener('click', () => {
    if (buyTheme(b.dataset.theme)) { sfx.coin(); applySettings(); say(`Tema ${THEMES.find(t => t.id === b.dataset.theme).name} ativado`); $$('[data-theme]', m.el).forEach(x => x.setAttribute('aria-pressed', x === b)); }
    else { sfx.nope(); say('Moedas insuficientes.', { urgent: true }); toast('Moedas insuficientes', 'bad'); }
  }));
}
function openPrizes() {
  const pr = progress(); const s = profile.stats;
  openModal(`<h2 tabindex="-1">🏆 Prêmios e conquistas</h2>
    <div class="stat-line" style="margin:10px 0"><span>Nível ${pr.level} · ${profile.xp} XP</span><span>🪙 ${profile.coins}</span></div>
    <div class="stat-line" style="margin-bottom:10px"><span>Partidas: ${s.games} · Vitórias: ${s.wins}</span><span>🔥 Sequência: ${s.streak}</span></div>
    ${ACHIEVEMENTS.map(a => { const got = !!profile.ach[a.id]; return `<div class="ach ${got ? '' : 'locked'}" role="group" aria-label="${a.name}: ${a.desc} ${got ? 'Conquistada' : 'Bloqueada'}"><div class="ic" aria-hidden="true">${a.icon}</div><div><b>${a.name}</b><div class="hint">${a.desc}</div></div><span class="pill">${got ? '✅' : '+' + a.coins + ' 🪙'}</span></div>`; }).join('')}
    <div class="actions"><button class="btn gold" data-close>Fechar</button></div>`, { label: 'Prêmios e conquistas', wide: true });
}
const COMMANDS_SPEECH = 'Comandos. Setas esquerda e direita escolhem a carta, Enter joga. N compra. U grita Unids. K diz a cor da mesa. M lê a mesa. L lê sua mão. O diz quantas cartas cada oponente tem. J lê os últimos lances. X para a voz. R repete os comandos.';
function openHelp() {
  if (settings.narration && !settings.sr && S.screen === 'game') speak(COMMANDS_SPEECH, { interrupt: true });
  openModal(`<h2 tabindex="-1">Como jogar o Unids</h2>
    <p>Jogue cartas da mesma <b>cor</b> ou <b>número/símbolo</b> da carta na mesa. Quem ficar sem cartas primeiro vence!</p>
    <ul>
      <li><b>⛔ Bloqueio</b>: o próximo jogador perde a vez.</li>
      <li><b>🔄 Reverso</b>: muda o sentido do jogo.</li>
      <li><b>+2</b>: o próximo compra 2 (ou devolve com outro +2/+4 se a regra de acúmulo estiver ligada).</li>
      <li><b>Coringa</b>: escolha a nova cor. <b>+4 Coringa</b>: escolha a cor e o próximo compra 4.</li>
      <li><b>Sem carta para jogar?</b> Compre uma carta por vez, até aparecer uma que sirva. Depois jogue uma carta.</li>
      <li><b>📣 UNIDS!</b>: ao ficar com <b>1 carta</b> grite UNIDS! Se esquecer e alguém te pegar, compra 2.</li>
    </ul>
    <h3>Teclado</h3>
    <table class="keys" aria-label="Atalhos de teclado">
      <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>Escolher carta, uma por uma (lê todas, jogáveis ou não)</td></tr>
      <tr><td><kbd>↑</kbd> <kbd>↓</kbd></td><td>Pular só entre as cartas jogáveis</td></tr>
      <tr><td><kbd>Enter</kbd></td><td>Jogar a carta escolhida</td></tr>
      <tr><td><kbd>N</kbd></td><td>Comprar uma carta (N, ao lado do M)</td></tr>
      <tr><td><kbd>U</kbd> / <kbd>C</kbd></td><td>Gritar UNIDS / Pegar quem esqueceu</td></tr>
      <tr><td><kbd>K</kbd></td><td>Ouvir a cor da mesa</td></tr>
      <tr><td><kbd>L</kbd> <kbd>M</kbd> <kbd>O</kbd> <kbd>J</kbd></td><td>Ler: mão · mesa · oponentes · últimos lances</td></tr>
      <tr><td><kbd>E</kbd> / <kbd>F</kbd> + número</td><td>Enviar reação / frase rápida</td></tr>
      <tr><td><kbd>V</kbd> / <kbd>S</kbd></td><td>Chat de voz ligar-desligar / silenciar microfone</td></tr>
      <tr><td><kbd>1</kbd>–<kbd>9</kbd>, <kbd>0</kbd></td><td>Escolher a carta pelo número (aparece na carta) · no coringa: 1–4 escolhe a cor</td></tr>
      <tr><td><kbd>X</kbd> ou <kbd>Esc</kbd></td><td>Parar a voz do narrador na hora</td></tr>
      <tr><td><kbd>R</kbd></td><td>Repetir os comandos (no treino: repete a instrução do passo)</td></tr>
      <tr><td><kbd>H</kbd></td><td>Abrir esta ajuda</td></tr>
    </table>
    <h3>Celular (modo gestos)</h3>
    <p class="muted">Deslize ←/→ para escolher a carta · toque duas vezes para jogar · deslize ↑ para ouvir a mesa · deslize ↓ para comprar · dois dedos = UNIDS · segurar = ouvir sua mão. Com leitor de tela (TalkBack/VoiceOver) use os botões normalmente.</p>
    <h3>Comandos de voz</h3><p class="muted">Ative nos ajustes. Diga: "ler mão", "mesa", "comprar", "unids", "pegar", "jogar sete vermelho", "próxima", "anterior".</p>
    <div class="actions"><button class="btn gold" data-close>Entendi</button></div>`, { label: 'Como jogar', wide: true });
}
function openSettings() {
  const T = (k, label, hint = '') => `<div class="setting"><span>${label}${hint ? `<br><span class="hint">${hint}</span>` : ''}</span><label class="switch"><input type="checkbox" data-s="${k}" ${settings[k] ? 'checked' : ''} aria-label="${label}"><i></i></label></div>`;
  const m = openModal(`<h2 tabindex="-1">♿ Acessibilidade e ajustes</h2>
    <h3 style="margin-top:10px">Para quem não enxerga ou enxerga pouco</h3>
    ${T('narration', 'Narração do jogo (voz do aplicativo)', 'Fala as jogadas, a sua vez e as cartas.')}
    ${T('sr', 'Uso leitor de tela (TalkBack, VoiceOver, NVDA)', 'Avisos vão para o leitor, sem voz duplicada.')}
    ${T('onlyPlayable', '← → pulam só as cartas jogáveis', 'Desligado: leem todas as cartas. ↑ ↓ sempre pulam só as jogáveis.')}
    ${T('gestures', 'Modo gestos no celular', 'Deslizar e tocar sem precisar ver a tela.')}
    ${T('voicecmd', 'Comandos de voz', 'Fale "comprar", "jogar sete vermelho"… (Chrome/Edge)')}
    ${T('haptics', 'Vibração')}
    ${T('stereo', 'Sons em estéreo', 'Cada jogador soa de um lado.')}
    ${T('chatSpeak', 'Ler o chat em voz alta')}
    <h3 style="margin-top:14px">Visual</h3>
    ${T('contrast', 'Alto contraste')}${T('bigtext', 'Texto grande')}${T('colorblind', 'Símbolos nas cores (daltonismo)', '▲ vermelho · ★ amarelo · ◆ verde · ● azul')}${T('motion', 'Animações')}
    <h3 style="margin-top:14px">Som</h3>
    ${T('sfx', 'Efeitos sonoros')}${T('music', 'Música de fundo')}
    <div class="setting"><label for="vol">Volume</label><input id="vol" type="range" min="0.1" max="1" step="0.05" value="${settings.volume}"></div>
    <div class="setting"><label for="rate">Velocidade da voz</label><input id="rate" type="range" min="0.6" max="2" step="0.1" value="${settings.rate}"></div>
    <div class="actions"><button class="btn ghost" id="testVoice">🔊 Testar voz</button><button class="btn gold" data-close>Pronto</button></div>`, { label: 'Acessibilidade e ajustes', wide: true });
  $$('[data-s]', m.el).forEach(i => i.addEventListener('change', () => { settings[i.dataset.s] = i.checked; applySettings(); if (i.dataset.s === 'voicecmd') A11.refreshVoice(); if (i.checked && i.dataset.s === 'narration') { settings.sr = false; $('[data-s="sr"]', m.el).checked = false; speak('Narração ligada.', { interrupt: true }); } if (i.checked && i.dataset.s === 'sr') { settings.narration = false; $('[data-s="narration"]', m.el).checked = false; } }));
  $('#vol', m.el).addEventListener('input', e => { settings.volume = Number(e.target.value); save(); sfx.click(); });
  $('#rate', m.el).addEventListener('input', e => { settings.rate = Number(e.target.value); save(); });
  $('#testVoice', m.el).addEventListener('click', () => { sfx.unlock(); speak('Olá! Eu sou a voz do Unids. Sua vez! Você tem sete cartas, três jogáveis.', { interrupt: true }); });
}
function openGameMenu() {
  const m = openModal(`<h2 tabindex="-1">Menu</h2><div style="display:grid;gap:12px;margin-top:12px">
    <button class="btn" data-act="settings" data-close>${ic('access')} Acessibilidade e ajustes</button>
    <button class="btn" data-act="help" data-close>${ic('help')} Ajuda e atalhos</button>
    <button class="btn" data-act="readlog" data-close>${ic('volume')} Ouvir últimos lances</button>
    <button class="btn red" id="menuLeave">${ic('exit')} Sair da partida</button>
    <button class="btn gold" data-close autofocus>Continuar jogando</button></div>`, { label: 'Menu do jogo' });
  $('#menuLeave', m.el).addEventListener('click', () => { m.close(); S.dealToken++; S.dealing = false; net.send({ t: 'leave' }); });
}
function openCodeModal() {
  const m = openModal(`<h2 tabindex="-1">Entrar numa sala</h2><p class="muted">Digite as 4 letras do código e aperte Enter.</p>
    <form id="codeForm"><input id="codeModalIn" type="text" maxlength="4" placeholder="ABCD" autocomplete="off" autocapitalize="characters" aria-label="Código da sala com 4 letras" autofocus style="text-transform:uppercase;letter-spacing:8px;text-align:center;font-size:1.6rem"></form>
    <div class="actions"><button class="btn ghost" data-close>Cancelar</button><button class="btn gold" id="codeGo">Entrar</button></div>`, { label: 'Entrar numa sala com código' });
  say('Digite as 4 letras do código da sala e aperte Enter.', { urgent: true });
  const go = () => { const c = $('#codeModalIn', m.el).value.trim().toUpperCase(); if (c.length < 4) { sfx.error(); say('O código tem 4 letras.', { urgent: true }); return; } ensureName(); m.close(); net.send({ t: 'join', code: c }); };
  $('#codeForm', m.el).addEventListener('submit', e => { e.preventDefault(); go(); });
  $('#codeGo', m.el).addEventListener('click', go);
}
function startTutorial() { ensureName(); closeAllModals(); net.send({ t: 'create', tutorial: true }); }
function askSolo() {
  const mm = openModal(`<h2 tabindex="-1">Jogar contra bots</h2><p class="muted">Quantos bots na mesa?</p>
    <div class="colorpick" style="grid-template-columns:repeat(3,1fr)">${[1, 2, 3, 4, 5, 6].map(n => `<button data-bots="${n}" style="background:linear-gradient(180deg,#8d72ff,#5b3fe0);height:80px" aria-label="${n} bot${n > 1 ? 's' : ''}" ${n === 3 ? 'autofocus' : ''}><span>${n}</span></button>`).join('')}</div>
    <div class="actions"><button class="btn ghost" data-close>Cancelar</button></div>`, { label: 'Quantos bots', onKey: e => { const kk = keyOf(e); if (/^[1-6]$/.test(kk)) { e.preventDefault(); e.stopPropagation(); const b = $(`[data-bots="${kk}"]`); if (b) b.click(); } } });
  say('Quantos bots? Aperte um número de 1 a 6.', { urgent: true });
  mm.el.addEventListener('keydown', e => { if (/^[1-6]$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); const b = $(`[data-bots="${e.key}"]`); if (b) b.click(); } });
  $$('[data-bots]').forEach(b => b.addEventListener('click', () => { ensureName(); closeAllModals(); net.send({ t: 'create', solo: true, bots: Number(b.dataset.bots) }); }));
}
function firstRun() {
  const m = openModal(`<h2 tabindex="-1">Bem-vindo(a) ao UNIDS! 🎉</h2>
    <p>Um jogo de cartas para jogar com amigos — enxergando ou não. Vamos configurar rapidinho.</p>
    <label for="frName" style="font-weight:800">Como podemos chamar você?</label>
    <input id="frName" type="text" maxlength="16" placeholder="Seu nome" value="${esc(profile.name)}" style="margin:6px 0 14px">
    <p style="font-weight:800;margin:0 0 8px">Como você quer jogar?</p>
    <div style="display:grid;gap:10px">
      <button class="btn gold" id="frVisual"><span class="numb" aria-hidden="true">1</span>👀 Vou jogar olhando a tela</button>
      <button class="btn green" id="frBlind"><span class="numb" aria-hidden="true">2</span>🔊 Quero narração em voz (cego ou baixa visão)</button>
      <button class="btn" id="frSR"><span class="numb" aria-hidden="true">3</span>♿ Uso leitor de tela (TalkBack, VoiceOver, NVDA)</button>
    </div><p class="hint">Dá para mudar depois em “Acessibilidade”.</p>`, { label: 'Boas-vindas', closable: false, onKey: e => { if (e.target && e.target.tagName === 'INPUT') return; const kk = keyOf(e); if (['1', '2', '3'].includes(kk)) { e.preventDefault(); e.stopPropagation(); finish(kk === '1' ? 'visual' : kk === '2' ? 'blind' : 'sr'); } } });
  const finish = mode => {
    const n = $('#frName', m.el).value.trim(); profile.name = n || 'Jogador' + (100 + Math.floor(Math.random() * 900));
    if (mode === 'blind') Object.assign(settings, { narration: true, sr: false, haptics: true, gestures: COARSE, onlyPlayable: false });
    if (mode === 'sr') Object.assign(settings, { sr: true, narration: false, haptics: true });
    profile.firstRun = false; save(); applySettings(); sendProfile(); m.close(); renderHome(); sfx.unlock();
    if (mode === 'blind') { speak('Pronto! Narração ligada. Para aprender a jogar, aperte 2.', { interrupt: true }); setTimeout(() => A.menuHelp(), 5200); }
    else if (mode === 'sr') say('Pronto! Leitor de tela configurado. Você está na tela inicial.', { urgent: true });
    setTimeout(() => $('#main').focus(), 60);
  };
  m.el.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (['1', '2', '3'].includes(e.key)) e.stopPropagation(); if (e.key === '1') finish('visual'); else if (e.key === '2') finish('blind'); else if (e.key === '3') finish('sr'); });
  m.el.addEventListener('touchstart', e => { if (e.touches.length >= 2) { e.preventDefault(); finish('blind'); } }, { passive: false });
  let saidIntro = false;
  const intro = () => { if (saidIntro || !document.contains(m.el)) return; saidIntro = true; speak('Bem-vindo ao Unids! Se você não enxerga: aperte 2 no teclado, ou toque na tela com dois dedos ao mesmo tempo, para ligar a narração por voz. Aperte 3 se usa leitor de tela. Aperte 1 para jogar olhando a tela.', { interrupt: true }); };
  addEventListener('pointerdown', intro, { once: true }); addEventListener('keydown', intro, { once: true });
  $('#frVisual', m.el).addEventListener('click', () => finish('visual'));
  $('#frBlind', m.el).addEventListener('click', () => finish('blind'));
  $('#frSR', m.el).addEventListener('click', () => finish('sr'));
}
function openDaily() {
  const d = claimDaily(); if (!d) return;
  sfx.coin(); confetti(40); say(`Presente do dia ${d.streak}: ${d.coins} moedas!`, { urgent: true });
  openModal(`<div style="text-align:center"><div style="font-size:4rem">🎁</div><h2 tabindex="-1">Presente diário!</h2><p>Dia ${d.streak} seguido: <b>+${d.coins} 🪙</b></p><p class="muted">Volte amanhã para ganhar ainda mais.</p><div class="actions" style="justify-content:center"><button class="btn gold" data-close>Valeu!</button></div></div>`, { label: 'Presente diário' });
  renderHome();
}
function closeJoinSpinner() { }

// ======================= cliques globais =======================
document.addEventListener('click', async e => {
  sfx.unlock();
  const rm = e.target.closest('[data-rm]');
  if (rm) { net.send(rm.dataset.bot === '1' ? { t: 'rmbot', id: rm.dataset.rm } : { t: 'kick', id: rm.dataset.rm }); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  switch (act) {
    case 'solo': askSolo(); break;
    case 'learn': startTutorial(); break;
    case 'create': ensureName(); net.send({ t: 'create' }); break;
    case 'prizes': openPrizes(); break;
    case 'avatars': openAvatars(); break;
    case 'help': openHelp(); break;
    case 'settings': case 'a11y': openSettings(); break;
    case 'daily': openDaily(); break;
    case 'leave': net.send({ t: 'leave' }); break;
    case 'addbot': net.send({ t: 'addbot' }); break;
    case 'start': net.send({ t: 'start' }); break;
    case 'again': net.send({ t: 'start' }); break;
    case 'tolobby': net.send({ t: 'lobby' }); break;
    case 'copy': { const url = await inviteUrl(S.room.code); try { await navigator.clipboard.writeText(`Vem jogar Unids comigo! Sala ${S.room.code}: ${url}`); toast('Convite copiado!', 'good'); say('Convite copiado.'); } catch { toast(url); } break; }
    case 'share': { const url = await inviteUrl(S.room.code); if (navigator.share) { try { await navigator.share({ title: 'Unids', text: `Vem jogar Unids comigo! Sala ${S.room.code}`, url }); } catch { /* */ } } else { try { await navigator.clipboard.writeText(url); toast('Link copiado!', 'good'); } catch { toast(url); } } break; }
    case 'mic': toggleMic(); break;
    case 'emoji': toggleEmoji(); break;
    case 'chat': openChat(); break;
    case 'chatclose': closeChat(); break;
    case 'menu': openGameMenu(); break;
    case 'readlog': A.readLog(); break;
    case 'play': A.play(); break;
    case 'draw': A.draw(); break;
    case 'pass': A.pass(); break;
    case 'unids': A.unids(); break;
    case 'catch': A.catchIt(); break;
    default:
  }
});

// ======================= rede =======================
net.on('welcome', m => { S.me = m.id; });
net.on('idle', () => { if (S.screen !== 'home') { S.room = null; show('home'); renderHome(); } else if (S.pendingJoin) { const c = S.pendingJoin; S.pendingJoin = null; net.send({ t: 'join', code: c }); } });
net.on('status', st => {
  const dot = $('#netDot'), t = $('#netTxt');
  if (dot) dot.classList.toggle('on', st === 'online');
  if (t) t.textContent = st === 'online' ? 'Conectado ao servidor' : 'Reconectando…';
  if (st === 'offline') toast('Conexão perdida. Tentando reconectar…', 'bad'); else if (S.wasOff) toast('Reconectado!', 'good');
  S.wasOff = st === 'offline';
});
net.on('room', onRoom);
net.on('left', () => { S.room = null; voice.active && voice.stop(); closeAllModals(); show('home'); renderHome(); say('Você saiu da sala.'); });
net.on('kicked', () => { toast('Você foi removido da sala.', 'bad'); say('Você foi removido da sala.', { urgent: true }); });
net.on('error', m => { toast(m.msg, 'bad'); sfx.error(); say(m.msg, { urgent: true }); vibrate(120); });
net.on('emoji', m => {
  const e = EMOJIS.find(x => x[0] === m.e); sfx.emoji(); bubble(m.from, m.e);
  say(`${nameOf(m.from)} reagiu: ${e ? e[1] : m.e}`);
});
net.on('chat', m => {
  addChat(m, false);
  if (!$('#chat').classList.contains('open')) { toast(`💬 ${m.name}: ${m.text}`); S.unread++; }
  if (settings.chatSpeak) say(`${m.name} disse: ${m.text}`, { pitch: AVATARS[pById(m.from)?.avatar ?? 0].pitch });
  sfx.emoji();
});
net.on('rtc', m => voice.signal(m.from, m.data));

// ======================= início =======================
for (const [mn, ev] of Object.entries({ readColor: 'k', readTable: 'm', readHand: 'l', readPlayers: 'o', readLog: 'j', move: 'move' })) { const o = A[mn]; A[mn] = function (...x) { const r = o.apply(A, x); tut.did(ev); return r; }; }
const A11 = installA11y(A, S, { toggleMic, toggleMute, toggleEmoji, openChat, openHelp, sendEmoji, sendChat, EMOJIS, PHRASES, say, sfx, vibrate });

let rzT; addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (S.screen === 'game' && S.room?.game && $('#gHand') && !S.dealing) renderGame([]); }, 120); });
addEventListener('pointerdown', () => sfx.unlock(), { once: true });

(function boot() {
  const q = new URLSearchParams(location.search).get('sala');
  if (q) { S.pendingJoin = q.toUpperCase().slice(0, 4); history.replaceState(null, '', '/'); }
  applySettings();
  show('home'); renderHome();
  net.connect();
  if (profile.firstRun) firstRun();
  else if (menuActive()) { const hi = () => { if (S.screen === 'home' && !S.modalStack.length) A.menuHelp(); }; addEventListener('pointerdown', hi, { once: true }); addEventListener('keydown', hi, { once: true }); }
  else if (S.pendingJoin) toast('Entrando na sala ' + S.pendingJoin + '…');
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(x => x.unregister())).catch(() => { /* */ });
})();
