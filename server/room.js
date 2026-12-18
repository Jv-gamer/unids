'use strict';
// Motor do jogo Unids: regras, salas, bots.

const COLORS = ['R', 'Y', 'G', 'B'];
const COLOR_ORDER = { R: 0, Y: 1, G: 2, B: 3, W: 4 };
const VAL_ORDER = { '0': 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, skip: 10, rev: 11, d2: 12, wild: 13, d4: 14 };
const BOT_NAMES = ['Dudu', 'Mel', 'Teco', 'Luna', 'Bento', 'Nina', 'Zeca', 'Lola'];

function buildDeck() {
  const d = [];
  let id = 0;
  for (const c of COLORS) {
    d.push({ id: id++, c, v: '0' });
    for (let n = 1; n <= 9; n++) {
      d.push({ id: id++, c, v: String(n) });
      d.push({ id: id++, c, v: String(n) });
    }
    for (const v of ['skip', 'rev', 'd2']) {
      d.push({ id: id++, c, v });
      d.push({ id: id++, c, v });
    }
  }
  for (let i = 0; i < 4; i++) {
    d.push({ id: id++, c: 'W', v: 'wild' });
    d.push({ id: id++, c: 'W', v: 'd4' });
  }
  return d;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cardPoints(c) {
  if (c.c === 'W') return 50;
  if (['skip', 'rev', 'd2'].includes(c.v)) return 20;
  return Number(c.v);
}

function sortHand(h) {
  h.sort((a, b) => COLOR_ORDER[a.c] - COLOR_ORDER[b.c] || VAL_ORDER[a.v] - VAL_ORDER[b.v] || a.id - b.id);
}

const rid = (n = 6) => Math.random().toString(36).slice(2, 2 + n);

class Room {
  constructor(code, host, onEmpty) {
    this.code = code;
    this.players = [];
    this.hostId = host.id;
    this.settings = { stack: true, timer: 0 };
    this.phase = 'lobby'; // lobby | playing | over
    this.g = null;
    this.onEmpty = onEmpty;
    this.turnTimer = null;
    this.botTimer = null;
    this.vulnTimer = null;
    this.lastActive = Date.now();
    this.add(host);
  }

  get humans() { return this.players.filter(p => !p.bot); }
  byId(id) { return this.players.find(p => p.id === id); }

  add(p) {
    p.room = this;
    p.hand = [];
    p.called = false;
    if (!this.players.includes(p)) this.players.push(p);
  }

  addBot() {
    if (this.phase === 'playing' || this.players.length >= 8) return null;
    const used = new Set(this.players.map(p => p.name));
    const name = BOT_NAMES.find(n => !used.has(n)) || 'Bot' + rid(2);
    const usedAv = new Set(this.players.map(p => p.avatar));
    let avatar = 0;
    for (let i = 0; i < 8; i++) { if (!usedAv.has(i)) { avatar = i; break; } }
    const bot = { id: 'b' + rid(5), bot: true, name, avatar, connected: true, hand: [], called: false, voice: false, room: this };
    this.players.push(bot);
    return bot;
  }

  removePlayer(id) {
    const p = this.byId(id);
    if (!p) return;
    if (this.phase === 'playing') {
      // vira bot (um novo objeto) para o jogo continuar sem prender a sessão do jogador
      const i = this.players.findIndex(x => x.id === id);
      this.players[i] = { id: p.id, bot: true, name: p.name, avatar: p.avatar, connected: true, hand: p.hand, called: p.called, voice: false, room: this, level: p.level };
      if (this.humans.length === 0) { this.destroy(); return; }
      if (this.hostId === id) this.hostId = this.humans[0].id;
      this.broadcast([{ t: 'left', by: id }]);
      this.scheduleBot();
      return;
    }
    this.players = this.players.filter(x => x.id !== id);
    p.room = null;
    if (this.humans.length === 0) { this.destroy(); return; }
    if (this.hostId === id) this.hostId = this.humans[0].id;
    this.broadcast([{ t: 'left', by: id }]);
  }

  destroy() {
    clearTimeout(this.turnTimer); clearTimeout(this.botTimer); clearTimeout(this.vulnTimer);
    this.destroyed = true;
    if (this.onEmpty) this.onEmpty(this);
  }

  // ---------- iniciar ----------
  start() {
    if (this.players.length < 2) return 'Precisa de pelo menos 2 jogadores (adicione um bot!).';
    clearTimeout(this.turnTimer); clearTimeout(this.botTimer); clearTimeout(this.vulnTimer);
    const deck = shuffle(buildDeck());
    for (const p of this.players) { p.hand = []; p.called = false; }
    let first, startIdx;
    if (this.tutorial) {
      // partida de treino: mão e primeira carta fixas para o passo a passo funcionar sempre
      const pull = (c, v) => { const i = deck.findIndex(x => x.c === c && x.v === v); return deck.splice(i, 1)[0]; };
      first = pull('R', '5');
      const human = this.players.find(p => !p.bot);
      human.hand = [pull('R', '2'), pull('R', '7'), pull('Y', '8'), pull('G', '9'), pull('G', 'skip'), pull('B', '5'), pull('W', 'wild')];
      for (const p of this.players) if (p !== human) for (let i = 0; i < 7; i++) p.hand.push(deck.pop());
      for (const p of this.players) sortHand(p.hand);
      startIdx = this.players.indexOf(human);
    } else {
      for (let i = 0; i < 7; i++) for (const p of this.players) p.hand.push(deck.pop());
      for (const p of this.players) sortHand(p.hand);
      first = deck.pop();
      const stash = [];
      while (first.c === 'W' || !/^\d$/.test(first.v)) { stash.push(first); first = deck.pop(); }
      deck.push(...stash); shuffle(deck);
      startIdx = Math.floor(Math.random() * this.players.length);
    }
    this.g = {
      deck, discard: [first], color: first.c, dir: 1,
      turn: this.players[startIdx].id, pending: 0, pendingType: null,
      drawn: null, vulnerable: null, winner: null, points: 0, deadline: null, turnNo: 1,
    };
    this.phase = 'playing';
    this.firstTurn = Math.min(9000, 2200 + 7 * this.players.length * 90); // tempo da animação de distribuir
    this.broadcast([{ t: 'start', first: this.players[startIdx].id }]);
    this.afterTurnChange();
    return null;
  }

  backToLobby() {
    if (this.phase === 'playing') return;
    this.phase = 'lobby'; this.g = null;
    for (const p of this.players) { p.hand = []; p.called = false; }
    this.players = this.players.filter(p => p.bot || p.connected);
    this.broadcast([]);
  }

  // ---------- regras ----------
  idx(id) { return this.players.findIndex(p => p.id === id); }
  nextId(fromId, steps = 1) {
    const n = this.players.length;
    let i = this.idx(fromId);
    i = (((i + this.g.dir * steps) % n) + n) % n;
    return this.players[i].id;
  }

  canPlay(p, card) {
    const g = this.g;
    if (!g || g.winner) return false;
    if (g.turn !== p.id) return false;
    if (g.pending > 0) {
      if (!this.settings.stack) return false;
      if (card.v === 'd4') return true;
      return card.v === 'd2' && g.pendingType === 'd2';
    }
    const top = g.discard[g.discard.length - 1];
    return card.c === 'W' || card.c === g.color || card.v === top.v;
  }

  takeFromDeck(n) {
    const g = this.g;
    const out = [];
    for (let i = 0; i < n; i++) {
      if (g.deck.length === 0) {
        if (g.discard.length <= 1) break;
        const top = g.discard.pop();
        g.deck = shuffle(g.discard);
        g.discard = [top];
      }
      out.push(g.deck.pop());
    }
    return out;
  }

  giveCards(p, n, events) {
    const cards = this.takeFromDeck(n);
    p.hand.push(...cards);
    sortHand(p.hand);
    if (p.hand.length > 1) p.called = false;
    events.push({ t: 'draw', by: p.id, n: cards.length, cards: cards.map(c => c.id), _cards: cards });
    return cards;
  }

  play(p, cardId, color) {
    const g = this.g;
    if (!g || this.phase !== 'playing') return 'Jogo não iniciado.';
    if (g.turn !== p.id) return 'Não é a sua vez.';
    const card = p.hand.find(c => c.id === cardId);
    if (!card) return 'Carta não encontrada.';
    if (!this.canPlay(p, card)) return 'Essa carta não pode ser jogada agora.';
    if (card.c === 'W' && !COLORS.includes(color)) return 'Escolha uma cor.';
    const events = [];
    p.hand = p.hand.filter(c => c.id !== cardId);
    g.discard.push(card);
    g.color = card.c === 'W' ? color : card.c;
    g.drawn = null;
    events.push({ t: 'play', by: p.id, card, color: g.color });
    this.lastActive = Date.now();

    if (p.hand.length === 0) {
      this.finish(p, events);
      return null;
    }
    if (p.hand.length === 1 && !p.called) {
      g.vulnerable = p.id;
      events.push({ t: 'vulnerable', by: p.id });
      clearTimeout(this.vulnTimer);
      this.vulnTimer = setTimeout(() => {
        if (this.g && this.g.vulnerable === p.id) { this.g.vulnerable = null; this.broadcast([]); }
      }, 4500);
      this.scheduleBotCatch(p.id);
    }
    if (p.hand.length > 1) p.called = false;

    const stack = this.settings.stack;
    if (card.v === 'skip') {
      const victim = this.nextId(p.id, 1);
      events.push({ t: 'skip', target: victim });
      g.turn = this.nextId(p.id, 2);
    } else if (card.v === 'rev') {
      g.dir *= -1;
      events.push({ t: 'reverse' });
      if (this.players.length === 2) {
        events.push({ t: 'skip', target: this.nextId(p.id, 1) });
        g.turn = p.id === this.players[0].id ? this.players[0].id : this.players[1].id;
        g.turn = this.nextId(p.id, 2);
      } else g.turn = this.nextId(p.id, 1);
    } else if (card.v === 'd2' || card.v === 'd4') {
      const amount = card.v === 'd2' ? 2 : 4;
      if (stack) {
        g.pending += amount; g.pendingType = card.v === 'd4' ? 'd4' : (g.pendingType === 'd4' ? 'd4' : 'd2');
        if (card.v === 'd4') g.pendingType = 'd4';
        g.turn = this.nextId(p.id, 1);
        events.push({ t: 'pending', n: g.pending });
      } else {
        const victim = this.byId(this.nextId(p.id, 1));
        this.giveCards(victim, amount, events);
        events.push({ t: 'skip', target: victim.id });
        g.turn = this.nextId(p.id, 2);
      }
    } else {
      g.turn = this.nextId(p.id, 1);
    }
    g.turnNo++;
    this.broadcast(events);
    this.afterTurnChange();
    return null;
  }

  draw(p) {
    const g = this.g;
    if (!g || this.phase !== 'playing') return 'Jogo não iniciado.';
    if (g.turn !== p.id) return 'Não é a sua vez.';
    if (g.drawn != null && g.pending === 0 && this.players.find(x => x.id === p.id).hand.some(c => this.canPlay(p, c))) return 'Você já comprou e tem carta para jogar. Jogue uma carta ou passe.';
    const events = [];
    this.lastActive = Date.now();
    if (g.pending > 0) {
      this.giveCards(p, g.pending, events);
      g.pending = 0; g.pendingType = null;
      g.turn = this.nextId(p.id, 1);
      g.turnNo++;
    } else {
      // compra uma carta por vez; se não servir, o jogador compra de novo (ou passa)
      const cards = this.giveCards(p, 1, events);
      const c = cards[0];
      if (!c) { g.turn = this.nextId(p.id, 1); g.turnNo++; }
      else {
        g.drawn = c.id;
        if (this.canPlayRaw(c)) events.push({ t: 'canplaydrawn', by: p.id });
      }
    }
    this.broadcast(events);
    this.afterTurnChange();
    return null;
  }

  canPlayRaw(card) {
    const g = this.g;
    const top = g.discard[g.discard.length - 1];
    return card.c === 'W' || card.c === g.color || card.v === top.v;
  }

  pass(p) {
    const g = this.g;
    if (!g || g.turn !== p.id) return 'Não é a sua vez.';
    if (g.drawn == null) return 'Compre uma carta antes de passar.';
    g.drawn = null;
    g.turn = this.nextId(p.id, 1);
    g.turnNo++;
    this.broadcast([{ t: 'pass', by: p.id }]);
    this.afterTurnChange();
    return null;
  }

  unids(p) {
    const g = this.g;
    if (!g || this.phase !== 'playing') return 'Jogo não iniciado.';
    if (p.hand.length > 2) return 'Ainda não! Só com 2 cartas ou menos.';
    p.called = true;
    if (g.vulnerable === p.id) g.vulnerable = null;
    this.broadcast([{ t: 'unids', by: p.id }]);
    return null;
  }

  catchPlayer(by) {
    const g = this.g;
    if (!g || !g.vulnerable || g.vulnerable === by.id) return 'Ninguém para pegar agora.';
    const target = this.byId(g.vulnerable);
    g.vulnerable = null;
    const events = [{ t: 'catch', by: by.id, target: target.id }];
    this.giveCards(target, 2, events);
    this.broadcast(events);
    return null;
  }

  finish(winner, events) {
    const g = this.g;
    g.winner = winner.id;
    g.vulnerable = null;
    g.points = this.players.reduce((s, p) => s + p.hand.reduce((a, c) => a + cardPoints(c), 0), 0);
    this.phase = 'over';
    g.deadline = null;
    clearTimeout(this.turnTimer); clearTimeout(this.botTimer);
    events.push({ t: 'win', by: winner.id, points: g.points });
    this.broadcast(events);
  }

  // ---------- turnos, timer e bots ----------
  afterTurnChange() {
    const g = this.g;
    clearTimeout(this.turnTimer); clearTimeout(this.botTimer);
    if (!g || this.phase !== 'playing') return;
    const secs = this.settings.timer;
    const extra = this.firstTurn || 0; this.firstTurn = 0;
    g.deadline = secs > 0 ? Date.now() + secs * 1000 + extra : null;
    if (secs > 0) {
      const turnAtSet = g.turnNo; const who = g.turn;
      this.turnTimer = setTimeout(() => {
        if (!this.g || this.g.turnNo !== turnAtSet || this.g.turn !== who) return;
        this.autoMove(this.byId(who), true);
      }, secs * 1000 + 300 + extra);
    }
    this.scheduleBot(extra);
    // reenvia deadline atualizado
    this.broadcast([{ t: 'turn', by: g.turn }]);
  }

  scheduleBot(extra = 0) {
    clearTimeout(this.botTimer);
    const g = this.g;
    if (!g || this.phase !== 'playing') return;
    const p = this.byId(g.turn);
    if (!p) return;
    if (p.bot || !p.connected) {
      const turnAtSet = g.turnNo;
      this.botTimer = setTimeout(() => {
        if (!this.g || this.g.turnNo !== turnAtSet || this.phase !== 'playing') return;
        this.autoMove(this.byId(this.g.turn), false);
      }, (p.bot ? 1100 + Math.random() * 1300 : 2500) + extra);
    }
  }

  chooseColor(hand) {
    const cnt = { R: 0, Y: 0, G: 0, B: 0 };
    for (const c of hand) if (c.c !== 'W') cnt[c.c]++;
    let best = COLORS[Math.floor(Math.random() * 4)], bv = -1;
    for (const k of COLORS) if (cnt[k] > bv) { bv = cnt[k]; best = k; }
    return best;
  }

  autoMove(p, timeout) {
    const g = this.g;
    if (!p || !g || g.turn !== p.id) return;
    if (timeout && !p.bot) this.broadcast([{ t: 'timeout', by: p.id }]);
    const useCards = p.bot || !timeout; // jogador humano que estourou o tempo só compra/passa
    if (g.drawn != null && !useCards) { this.pass(p); return; }
    if (useCards) {
      const options = p.hand.filter(c => this.canPlay(p, c));
      if (options.length) {
        const nextP = this.byId(this.nextId(p.id, 1));
        const threat = nextP && nextP.hand.length <= 2;
        const score = c => {
          let s = Math.random();
          if (c.c === 'W') s -= 3 - (p.hand.length <= 3 ? 3 : 0);
          if (['skip', 'rev', 'd2', 'd4'].includes(c.v)) s += threat ? 4 : 1;
          if (/^\d$/.test(c.v)) s += Number(c.v) / 10;
          const same = p.hand.filter(x => x.c === c.c).length; s += same * 0.2;
          return s;
        };
        options.sort((a, b) => score(b) - score(a));
        const card = options[0];
        this.maybeCallUnids(p);
        this.play(p, card.id, card.c === 'W' ? this.chooseColor(p.hand.filter(x => x.id !== card.id)) : undefined);
        return;
      }
    }
    this.draw(p);
    // se comprou e pode jogar, o próximo ciclo de bot cuida (afterTurnChange agenda de novo)
    if (this.g && this.g.turn === p.id && this.g.drawn != null) this.scheduleBotSoon();
  }

  scheduleBotSoon() {
    clearTimeout(this.botTimer);
    const turnAtSet = this.g.turnNo;
    this.botTimer = setTimeout(() => {
      if (!this.g || this.phase !== 'playing') return;
      const p = this.byId(this.g.turn);
      if (p) this.autoMove(p, false);
    }, 900);
  }

  maybeCallUnids(p) {
    if (p.bot && p.hand.length === 2 && Math.random() < 0.85) { p.called = true; this.broadcast([{ t: 'unids', by: p.id }]); }
  }

  scheduleBotCatch(targetId) {
    for (const b of this.players) {
      if (!b.bot || b.id === targetId) continue;
      if (Math.random() < 0.45) {
        setTimeout(() => {
          if (this.g && this.g.vulnerable === targetId && this.phase === 'playing') this.catchPlayer(b);
        }, 1300 + Math.random() * 1800);
        break;
      }
    }
  }

  // ---------- visão por jogador ----------
  view(forId) {
    const me = this.byId(forId);
    const g = this.g;
    const v = {
      code: this.code, tutorial: !!this.tutorial, host: this.hostId, phase: this.phase, settings: this.settings, me: forId,
      players: this.players.map(p => ({
        id: p.id, name: p.name, avatar: p.avatar, bot: !!p.bot, connected: p.connected !== false,
        voice: !!p.voice, count: p.hand.length, level: p.level || 1,
      })),
      game: null,
    };
    if (g) {
      const top = g.discard[g.discard.length - 1];
      v.game = {
        turn: g.turn, dir: g.dir, top, color: g.color, pending: g.pending, pendingType: g.pendingType,
        deckCount: g.deck.length, hand: me ? me.hand : [],
        playable: me ? me.hand.filter(c => this.canPlay(me, c)).map(c => c.id) : [],
        drawn: g.drawn, turnNo: g.turnNo, vulnerable: g.vulnerable, winner: g.winner, points: g.points,
        deadline: g.deadline, serverNow: Date.now(), called: me ? me.called : false,
        scores: g.winner ? this.players.map(p => ({ id: p.id, left: p.hand.reduce((a, c) => a + cardPoints(c), 0) })) : null,
      };
    }
    return v;
  }

  broadcast(events = []) {
    for (const p of this.players) {
      if (p.bot || !p.ws || p.ws.readyState !== 1) continue;
      const evs = events.map(e => {
        const o = { ...e };
        if (o._cards) { if (o.by !== p.id) delete o.cards; else o.cardsFull = o._cards; delete o._cards; }
        return o;
      });
      try { p.ws.send(JSON.stringify({ t: 'room', room: this.view(p.id), events: evs })); } catch (e) { /* ignore */ }
    }
  }

  relay(msg, exceptId) {
    for (const p of this.players) {
      if (p.bot || p.id === exceptId || !p.ws || p.ws.readyState !== 1) continue;
      try { p.ws.send(JSON.stringify(msg)); } catch (e) { /* ignore */ }
    }
  }
}

module.exports = { Room, buildDeck, rid, cardPoints };
