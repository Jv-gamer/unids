// Treino guiado: uma partida de verdade contra um bot, com um "treinador" que ensina os comandos passo a passo.
// O servidor monta uma mão fixa (sala com tutorial:true). Aqui só acompanhamos o que a pessoa faz.

const PRAISE = ['Isso!', 'Muito bem!', 'Perfeito!', 'Boa!', 'Ótimo!'];

export function createTutorial({ S, say, touch }) {
  const T = (kb, tc) => (touch ? tc : kb);
  const mine = () => S.room && S.room.game && S.room.game.turn === S.me && S.room.phase === 'playing';
  const steps = [
    { // 0
      text: T('Bem-vindo ao treino! Você vai jogar uma partida de verdade contra o Dudu, e eu explico cada comando. A qualquer momento: R repete esta instrução, H lista todos os comandos e X me faz parar de falar. Vamos começar. Aperte K para ouvir a cor que está na mesa.',
        'Bem-vindo ao treino! Você vai jogar uma partida de verdade contra o Dudu, e eu explico cada gesto. Toque no botão Repetir sempre que quiser ouvir de novo. Primeiro, deslize o dedo para cima para ouvir a carta da mesa.'),
      names: ['k', 'm'],
    },
    { text: T('Agora aperte L para ouvir as cartas da sua mão.', 'Agora segure o dedo na tela por um segundo para ouvir a sua mão.'), names: ['l'] },
    { text: 'Aperte O para saber quantas cartas o oponente tem. Ganha quem ficar sem cartas primeiro.', names: ['o'], skipTouch: true },
    {
      text: T('Para escolher uma carta, use as setas esquerda e direita: cada carta é lida e eu aviso se ela é jogável. Aperte a seta direita duas vezes. Dica: as setas para cima e para baixo pulam direto para as cartas jogáveis.',
        'Para escolher uma carta, deslize o dedo para a direita ou para a esquerda. Cada carta é lida. Deslize duas vezes.'),
      names: ['move'], count: 2,
    },
    {
      text: T('Agora jogue! Uma carta só pode ser jogada se tiver a mesma cor ou o mesmo número da carta da mesa. Escolha uma carta jogável e aperte Enter. Você também pode apertar o número que aparece no canto da carta.',
        'Agora jogue! Uma carta só pode ser jogada se tiver a mesma cor ou o mesmo número da carta da mesa. Com uma carta jogável escolhida, toque duas vezes na tela.'),
      sync: (g, st) => g.turnNo > st.turnNo,
    },
    {
      text: T('Agora é a vez do Dudu. Quando for a sua vez de novo, aperte J para ouvir o que ele fez.', 'Agora é a vez do Dudu. Espere a sua vez voltar.'),
      sync: (g, st) => mine() && (touch || st.flags.j),
    },
    {
      text: T('Sua vez de novo. Se não tiver carta que sirva, compre uma carta: aperte N. Cada aperto compra uma carta só.', 'Sua vez de novo. Se não tiver carta que sirva, compre uma carta: deslize o dedo para baixo. Cada deslize compra uma carta só.'),
      sync: g => g.drawn != null,
    },
    {
      text: T('Você comprou uma carta. Se ela serve, escolha e aperte Enter para jogar. Se não serve, aperte N para comprar outra, até achar uma que sirva.', 'Você comprou uma carta. Se ela serve, toque duas vezes para jogar. Se não serve, deslize para baixo para comprar outra.'),
      sync: (g, st) => g.turnNo > st.turnNo,
    },
    {
      final: true,
      text: T('Treino concluído! Resumo das cartas especiais: bloqueio faz o próximo perder a vez; reverso inverte o sentido; mais dois e mais quatro fazem o outro comprar cartas; coringa muda a cor, e ao jogá-lo você escolhe a cor: 1 vermelho, 2 amarelo, 3 verde, 4 azul. Quando sobrar só uma carta na sua mão, aperte U para gritar UNIDS, senão alguém pode te pegar com a tecla C. Continue jogando até vencer. Se esquecer um comando, aperte R ou H.',
        'Treino concluído! Resumo das cartas especiais: bloqueio faz o próximo perder a vez; reverso inverte o sentido; mais dois e mais quatro fazem o outro comprar cartas; coringa muda a cor, e você escolhe a cor ao jogar. Quando sobrar só uma carta, toque na tela com dois dedos para gritar UNIDS. Continue jogando até vencer. Toque em Repetir para ouvir isto de novo.'),
    },
  ];

  const st = { active: false, i: 0, count: 0, turnNo: 0, flags: {}, timer: null };
  let el = null;

  function speakNow(text, interrupt = false) { say(text, { urgent: true, interrupt }); }
  function ensureEl() {
    if (el && document.body.contains(el)) return el;
    el = document.createElement('div'); el.id = 'coach'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Treino guiado');
    el.innerHTML = '<div class="c-head"><b class="c-step"></b><span class="c-btns"><button type="button" data-coach="repeat">Repetir <kbd>R</kbd></button><button type="button" data-coach="exit" class="ghost">Sair do treino</button></span></div><p class="c-text"></p>';
    document.body.appendChild(el);
    el.addEventListener('click', e => { const b = e.target.closest('[data-coach]'); if (!b) return; if (b.dataset.coach === 'repeat') api.repeat(); else api.stop(true); });
    return el;
  }
  function render() {
    if (!st.active) { if (el) el.hidden = true; return; }
    const e = ensureEl(); e.hidden = S.screen !== 'game';
    const s = steps[st.i];
    e.querySelector('.c-step').textContent = s.final ? 'Treino concluído' : `Passo ${st.i + 1} de ${steps.length - 1}`;
    e.querySelector('.c-text').textContent = s.text;
    e.classList.toggle('final', !!s.final);
    e.querySelector('[data-coach="exit"]').textContent = s.final ? 'Fechar dica' : 'Sair do treino';
    if (touch) e.querySelector('kbd').hidden = true;
  }
  function enter(i, praise) {
    st.i = i; const s = steps[i];
    if (s.skipTouch && touch) return enter(i + 1, praise);
    const g = S.room && S.room.game;
    st.turnNo = g ? g.turnNo : 0; st.count = 0; st.flags = {};
    render();
    clearTimeout(st.timer);
    const say1 = () => { if (st.active && st.i === i) speakNow((praise ? PRAISE[Math.floor(Math.random() * PRAISE.length)] + ' ' : '') + s.text); };
    st.timer = setTimeout(say1, praise ? 1400 : 300);
    // passos que dependem só do estado (ex.: a vez já voltou) são checados na hora
    check();
  }
  function advance() { if (!st.active || steps[st.i].final) return; enter(st.i + 1, true); }
  function check() {
    if (!st.active) return;
    const s = steps[st.i]; const g = S.room && S.room.game;
    if (!g || S.dealing) return;
    if (S.room.phase === 'over') { api.stop(); return; }
    if (s.sync && s.sync(g, st)) advance();
  }
  const api = {
    get active() { return st.active; },
    start() { st.active = true; enter(0, false); },
    stop(manual) { st.active = false; clearTimeout(st.timer); if (el) el.hidden = true; if (manual) say('Treino fechado. Você segue jogando normalmente.', { urgent: true, interrupt: true }); },
    sync() { if (st.active) { render(); check(); } },
    did(name) {
      if (!st.active) return;
      const s = steps[st.i];
      if (name === 'j') st.flags.j = true;
      if (s.names && s.names.includes(name)) { st.count++; if (st.count >= (s.count || 1)) advance(); }
      else check();
    },
    repeat() { if (st.active) speakNow(steps[st.i].text, true); },
  };
  return api;
}
