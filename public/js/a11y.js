// Acessibilidade: atalhos de teclado, gestos para celular e comandos de voz.
import { settings } from './profile.js';
import { stopSpeech } from './audio.js';

export function keyOf(e) { const n = /^Numpad([0-9])$/.exec(e.code || ''); return n ? n[1] : e.key; }

export function installA11y(A, S, H) {
  const { toggleMic, toggleMute, toggleEmoji, openChat, openHelp, sendEmoji, sendChat, EMOJIS, PHRASES, say } = H;
  let mode = null, modeTimer = null; // 'emoji' | 'phrase'

  const inGame = () => S.screen === 'game' && S.room && S.room.game;
  const typing = t => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  const setMode = m => { mode = m; clearTimeout(modeTimer); if (m) modeTimer = setTimeout(() => { mode = null; }, 6000); };

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (typing(e.target)) return;
    const k = keyOf(e);
    // X (ou Esc): o narrador para de falar
    if (k === 'x' || k === 'X' || k === 'Escape') {
      stopSpeech(); S.menuReadId = (S.menuReadId || 0) + 1;
      document.querySelectorAll('.menu-focus').forEach(el => el.classList.remove('menu-focus'));
      if (k !== 'Escape') { e.preventDefault(); return; }
    }
    // cor do coringa
    if (A.picking()) {
      if (/^[1-4]$/.test(k)) { e.preventDefault(); A.colorKey(Number(k) - 1); }
      return;
    }
    if (S.modalStack.length) return;
    if (A.menuKeysOn()) { // números, setas e Enter nas telas de menu (tela inicial e sala)
      const onB = e.target.closest && e.target.closest('button, a, [role="button"]');
      if (/^[1-9]$/.test(k)) { e.preventDefault(); A.menuPick(Number(k) - 1); return; }
      if (k === 'l' || k === 'L' || k === 'r' || k === 'R') { e.preventDefault(); A.menuHelp(); return; }
      if (k === 'ArrowDown' || k === 'ArrowRight') { e.preventDefault(); A.menuMove(1); return; }
      if (k === 'ArrowUp' || k === 'ArrowLeft') { e.preventDefault(); A.menuMove(-1); return; }
      if ((k === 'Enter' || k === ' ') && !onB) { e.preventDefault(); A.menuActivate(); return; }
      if ((k === 'h' || k === 'H' || k === 'F1') && A.menuActive()) { e.preventDefault(); A.menuHelp(); return; }
    }
    if (k === 'h' || k === 'H' || k === 'F1') { e.preventDefault(); openHelp(); return; }
    if (S.screen === 'lobby' || S.screen === 'game') {
      if (mode === 'emoji' && /^[1-9]$/.test(k)) { e.preventDefault(); const em = EMOJIS[Number(k) - 1]; if (em) sendEmoji(em[0]); setMode(null); return; }
      if (mode === 'phrase' && /^[1-8]$/.test(k)) { e.preventDefault(); const p = PHRASES[Number(k) - 1]; if (p) sendChat(p); setMode(null); return; }
      if (k === 'Escape') { setMode(null); toggleEmoji(false) && document.querySelector('.emoji-pop')?.remove(); return; }
      if (k === 'e' || k === 'E') { e.preventDefault(); setMode('emoji'); say('Reações. ' + EMOJIS.map((x, i) => `${i + 1}, ${x[1]}`).join('. '), { urgent: true, interrupt: true }); return; }
      if (k === 'f' || k === 'F') { e.preventDefault(); setMode('phrase'); say('Frases. ' + PHRASES.map((x, i) => `${i + 1}, ${x}`).join('. '), { urgent: true, interrupt: true }); return; }
      if (k === 'v' || k === 'V') { e.preventDefault(); toggleMic(); return; }
      if (k === 's' || k === 'S') { e.preventDefault(); toggleMute(); return; }
      if (k === 'c' && !inGame()) { e.preventDefault(); openChat(); return; }
    }
    if (!inGame() || S.room.phase !== 'playing') return;
    const onBtn = e.target.closest && e.target.closest('button, a, [role="button"]');
    if (/^[0-9]$/.test(k) && !e.shiftKey) { e.preventDefault(); A.selectIndex(k === '0' ? 9 : Number(k) - 1); return; }
    switch (k) {
      case 'ArrowRight': e.preventDefault(); A.move(1); break;
      case 'ArrowLeft': e.preventDefault(); A.move(-1); break;
      case 'ArrowDown': e.preventDefault(); A.move(1, true); break;
      case 'ArrowUp': e.preventDefault(); A.move(-1, true); break;
      case 'Home': e.preventDefault(); A.edge(true); break;
      case 'End': e.preventDefault(); A.edge(false); break;
      case 'Enter': case ' ': if (!onBtn) { e.preventDefault(); A.play(); } break;
      case 'n': case 'N': e.preventDefault(); A.draw(); break;
      case 'u': case 'U': e.preventDefault(); A.unids(); break;
      case 'c': case 'C': e.preventDefault(); A.catchIt(); break;
      case 'l': case 'L': e.preventDefault(); A.readHand(); break;
      case 'r': case 'R': e.preventDefault(); A.repeat(); break;
      case 'k': case 'K': e.preventDefault(); A.readColor(); break;
      case 'm': case 'M': e.preventDefault(); A.readTable(); break;
      case 'o': case 'O': e.preventDefault(); A.readPlayers(); break;
      case 'j': case 'J': e.preventDefault(); A.readLog(); break;
      case 't': case 'T': e.preventDefault(); A.readTime(); break;
      default:
    }
  });

  // ---------- gestos (modo celular para cegos) ----------
  const pad = document.getElementById('gesture-pad');
  let pts = new Map(), t0 = 0, lastTap = 0, long = null, moved = false, maxFingers = 0, start = null, tapCount = 0, tapTimer = null;
  pad.addEventListener('pointerdown', e => {
    pad.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    maxFingers = Math.max(maxFingers, pts.size);
    if (pts.size === 1) { t0 = Date.now(); moved = false; start = { x: e.clientX, y: e.clientY }; long = setTimeout(() => { if (!moved && pts.size === 1) { S.screen === 'game' ? A.readHand() : A.menuHelp(); maxFingers = 99; } }, 700); }
  });
  pad.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14) { moved = true; clearTimeout(long); }
  });
  const end = e => {
    const p = pts.get(e.pointerId); if (!p) return;
    pts.delete(e.pointerId); clearTimeout(long);
    if (pts.size > 0) return;
    const f = maxFingers; maxFingers = 0;
    if (f === 99) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y, dt = Date.now() - t0;
    if (S.screen !== 'game') { // menus: deslizar = próxima/anterior · 1 toque = repete · 2 toques = escolher
      if (moved) { if (Math.abs(dx) > 40 || Math.abs(dy) > 40) A.menuMove((Math.abs(dx) > Math.abs(dy) ? dx : dy) > 0 ? 1 : -1); return; }
      if (dt < 350) { tapCount++; clearTimeout(tapTimer); tapTimer = setTimeout(() => { if (tapCount === 1) A.menuSay(); else if (tapCount === 2) A.menuActivate(); else A.menuHelp(); tapCount = 0; }, 300); }
      return;
    }
    if (f >= 2 && dt < 500 && !moved) { A.unids(); return; }
    if (moved) {
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) A.move(dx > 0 ? 1 : -1);
      else if (Math.abs(dy) > 40) { if (dy < 0) A.readTable(); else A.draw(); }
      return;
    }
    if (dt < 350) { // toques
      tapCount++; clearTimeout(tapTimer);
      tapTimer = setTimeout(() => {
        if (tapCount === 1) { const gm = S.room?.game; const sel = gm?.hand.find(x => x.id === S.sel); if (sel) say(cardLabel(sel, gm), { urgent: true, interrupt: true }); }
        else if (tapCount === 2) A.play();
        else if (tapCount >= 3) A.readPlayers();
        tapCount = 0;
      }, 280);
    }
  };
  function cardLabel(c, gm) {
    const names = { R: 'vermelho', Y: 'amarelo', G: 'verde', B: 'azul' };
    return `${c.v} ${names[c.c] || ''}${gm.turn === S.me ? (gm.playable.includes(c.id) ? ', jogável' : ', não jogável') : ''}`;
  }
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);

  // ---------- comandos de voz ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, wantVoice = false;
  function handle(text) {
    const t = text.toLowerCase().trim();
    if (!t) return;
    if (A.picking()) {
      if (/vermelh/.test(t)) return A.colorName('R'); if (/amarel/.test(t)) return A.colorName('Y');
      if (/verde/.test(t)) return A.colorName('G'); if (/azul/.test(t)) return A.colorName('B');
      return;
    }
    if (/\b(ler|leia|ouvir|minha)\b.*(mão|mao|cartas)|^mão$/.test(t)) return A.readHand();
    if (/\b(mesa|topo|última|ultima)\b/.test(t)) return A.readTable();
    if (/(jogadores|oponentes|adversários|quantas cartas)/.test(t)) return A.readPlayers();
    if (/(últimos|ultimos|o que aconteceu)/.test(t)) return A.readLog();
    if (/\b(tempo)\b/.test(t)) return A.readTime();
    if (/\b(comprar|compra|compre)\b/.test(t)) return A.draw();
    if (/\b(uni|unids|uno|unis|gritar)\b/.test(t)) return A.unids();
    if (/\b(pegar|peguei|pego)\b/.test(t)) return A.catchIt();
    if (/(próxima|proxima|próximo|proximo|direita|seguinte)/.test(t)) return A.move(1);
    if (/(anterior|esquerda|voltar)/.test(t)) return A.move(-1);
    if (/\b(silenciar|mutar)\b/.test(t)) return toggleMute();
    if (/\b(jogar|jogue|joga|solta|baixar)\b/.test(t)) {
      const c = A.findCard(t.replace(/\b(jogar|jogue|joga|o|a|um|uma|de)\b/g, ' ').trim());
      if (c) { H.say(''); A.play(c.id); } else A.play();
    }
  }
  function startRec() {
    if (!SR || rec) return;
    rec = new SR(); rec.lang = 'pt-BR'; rec.continuous = true; rec.interimResults = false;
    rec.onresult = ev => { for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) handle(ev.results[i][0].transcript); };
    rec.onend = () => { rec = null; if (wantVoice) setTimeout(startRec, 400); };
    rec.onerror = ev => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { wantVoice = false; settings.voicecmd = false; } };
    try { rec.start(); } catch { rec = null; }
  }
  function refreshVoice() {
    wantVoice = !!settings.voicecmd;
    if (wantVoice && !SR) { say('Seu navegador não tem comandos de voz. Use o Chrome ou Edge.', { urgent: true }); settings.voicecmd = false; wantVoice = false; return; }
    if (wantVoice) startRec(); else if (rec) { try { rec.stop(); } catch { /* */ } }
  }
  refreshVoice();
  return { refreshVoice };
}
