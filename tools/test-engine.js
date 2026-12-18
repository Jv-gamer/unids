// Simula partidas completas só com bots (sem esperar os timers) para validar as regras.
const { Room } = require('../server/room');
let finished = 0, turns = 0;
for (let game = 0; game < 300; game++) {
  const host = { id: 'h', name: 'H', avatar: 0, connected: true, bot: true, hand: [] };
  const r = new Room('TEST', host, () => {});
  r.settings.stack = game % 2 === 0; r.settings.timer = 0;
  const n = 2 + (game % 4);
  for (let i = 1; i < n; i++) r.addBot();
  r.start();
  clearTimeout(r.botTimer);
  let guard = 0;
  while (r.phase === 'playing' && guard++ < 3000) {
    const p = r.byId(r.g.turn);
    r.autoMove(p, false);
    clearTimeout(r.botTimer); clearTimeout(r.turnTimer); clearTimeout(r.vulnTimer);
    turns++;
    const total = r.players.reduce((s, q) => s + q.hand.length, 0) + r.g.deck.length + r.g.discard.length;
    if (total !== 108) throw new Error('cartas perdidas: ' + total);
  }
  if (r.phase === 'over') finished++;
}
console.log(`OK: ${finished}/300 partidas terminaram, ${turns} jogadas, 108 cartas sempre conservadas.`);
process.exit(finished > 280 ? 0 : 1);
