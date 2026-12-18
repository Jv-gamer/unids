// Perfil, progressão, prêmios e configurações (salvos no aparelho).
const KEY = 'unids.profile.v1';

const DEFAULT = () => ({
  sid: Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2),
  name: '', avatar: 0, xp: 0, coins: 100,
  stats: { games: 0, wins: 0, plays: 0, d4: 0, d2: 0, skip: 0, rev: 0, unids: 0, catches: 0, streak: 0, bestStreak: 0, bots: 0, friends: 0 },
  ach: {}, themes: ['aurora'], theme: 'aurora', daily: { last: '', streak: 0 }, firstRun: true,
  settings: {
    narration: false, sr: false, rate: 1, volume: 0.8, sfx: true, music: false, contrast: false, bigtext: false,
    motion: true, gestures: false, voicecmd: false, haptics: true, colorblind: true, chatSpeak: true, onlyPlayable: true, stereo: true,
  },
});

export const THEMES = [
  { id: 'aurora', name: 'Aurora', cost: 0, a: '#2a1b6e', b: '#0f7c8a' },
  { id: 'sunset', name: 'Pôr do sol', cost: 150, a: '#5b1d6b', b: '#d9603b' },
  { id: 'forest', name: 'Floresta', cost: 250, a: '#0f3d3a', b: '#3a8f4a' },
  { id: 'ocean', name: 'Oceano', cost: 400, a: '#0a2a6b', b: '#1fa2c9' },
];

export const ACHIEVEMENTS = [
  { id: 'first', icon: '🎉', name: 'Primeira partida', desc: 'Termine uma partida.', coins: 20, ok: s => s.games >= 1 },
  { id: 'win1', icon: '🥇', name: 'Primeira vitória', desc: 'Vença uma partida.', coins: 40, ok: s => s.wins >= 1 },
  { id: 'win5', icon: '🏅', name: 'Cinco vitórias', desc: 'Vença 5 partidas.', coins: 80, ok: s => s.wins >= 5 },
  { id: 'win20', icon: '🏆', name: 'Campeão(ã)', desc: 'Vença 20 partidas.', coins: 250, ok: s => s.wins >= 20 },
  { id: 'streak3', icon: '🔥', name: 'Em chamas', desc: 'Vença 3 partidas seguidas.', coins: 100, ok: s => s.bestStreak >= 3 },
  { id: 'd4', icon: '💥', name: 'Mais quatro!', desc: 'Jogue 5 cartas +4.', coins: 60, ok: s => s.d4 >= 5 },
  { id: 'skip', icon: '⛔', name: 'Fura-fila', desc: 'Bloqueie 10 jogadores.', coins: 60, ok: s => s.skip >= 10 },
  { id: 'rev', icon: '🔄', name: 'Virou o jogo', desc: 'Jogue 10 reversos.', coins: 60, ok: s => s.rev >= 10 },
  { id: 'unids', icon: '📣', name: 'Unids!', desc: 'Grite UNIDS 5 vezes.', coins: 60, ok: s => s.unids >= 5 },
  { id: 'catch', icon: '🕵️', name: 'Olho de águia', desc: 'Pegue 3 jogadores esquecendo o UNIDS.', coins: 80, ok: s => s.catches >= 3 },
  { id: 'friends', icon: '🫂', name: 'Mesa cheia', desc: 'Jogue 3 partidas com amigos.', coins: 80, ok: s => s.friends >= 3 },
  { id: 'plays100', icon: '🃏', name: 'Mão rápida', desc: 'Jogue 100 cartas.', coins: 100, ok: s => s.plays >= 100 },
];

export const levelOf = xp => Math.floor(Math.sqrt(xp / 60)) + 1;
export const xpFor = lvl => 60 * (lvl - 1) * (lvl - 1);

let P;
try { P = JSON.parse(localStorage.getItem(KEY)); } catch { P = null; }
const D = DEFAULT();
P = P ? { ...D, ...P, stats: { ...D.stats, ...P.stats }, settings: { ...D.settings, ...P.settings } } : D;
if (!P.sid) P.sid = D.sid;

if (!P.migr1) { P.settings.onlyPlayable = false; P.migr1 = true; }
export const profile = P;
export function save() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* */ } }
export const settings = P.settings;
save();

export function progress() {
  const lvl = levelOf(P.xp);
  const lo = xpFor(lvl), hi = xpFor(lvl + 1);
  return { level: lvl, cur: P.xp - lo, need: hi - lo, pct: Math.round(((P.xp - lo) / (hi - lo)) * 100) };
}

const today = () => new Date().toISOString().slice(0, 10);
export function dailyAvailable() { return P.daily.last !== today(); }
export function claimDaily() {
  if (!dailyAvailable()) return null;
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  P.daily.streak = P.daily.last === y ? Math.min(P.daily.streak + 1, 7) : 1;
  P.daily.last = today();
  const coins = 20 + P.daily.streak * 10;
  P.coins += coins; P.xp += 15;
  save();
  return { coins, streak: P.daily.streak };
}

/** Atualiza estatísticas ao fim da partida e devolve o resumo dos prêmios. */
export function recordGame({ won, deltas, withFriends, vsBots }) {
  const before = levelOf(P.xp);
  const s = P.stats;
  s.games++;
  if (won) { s.wins++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); } else s.streak = 0;
  for (const k of Object.keys(deltas || {})) s[k] = (s[k] || 0) + deltas[k];
  if (withFriends) s.friends++;
  if (vsBots) s.bots++;
  const xpGain = 20 + (won ? 60 : 0) + Math.min(30, (deltas?.plays || 0) * 2);
  const coinGain = 10 + (won ? 30 : 0);
  P.xp += xpGain; P.coins += coinGain;
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (!P.ach[a.id] && a.ok(s)) { P.ach[a.id] = Date.now(); P.coins += a.coins; fresh.push(a); }
  }
  save();
  return { xpGain, coinGain, fresh, levelUp: levelOf(P.xp) > before ? levelOf(P.xp) : 0 };
}

export function buyTheme(id) {
  const t = THEMES.find(x => x.id === id);
  if (!t) return false;
  if (P.themes.includes(id)) { P.theme = id; save(); return true; }
  if (P.coins < t.cost) return false;
  P.coins -= t.cost; P.themes.push(id); P.theme = id; save();
  return true;
}
