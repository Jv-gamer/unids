// Cartas: nomes falados, desenho em HTML/CSS/SVG.
export const COLOR_NAME = { R: 'vermelho', Y: 'amarelo', G: 'verde', B: 'azul', W: 'coringa' };
export const COLOR_SYM = { R: '▲', Y: '★', G: '◆', B: '●' };
export const COLOR_KEYS = ['R', 'Y', 'G', 'B'];
const VAL_NAME = {
  0: 'zero', 1: 'um', 2: 'dois', 3: 'três', 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete', 8: 'oito', 9: 'nove',
  skip: 'bloqueio', rev: 'reverso', d2: 'mais dois', d4: 'mais quatro', wild: 'coringa',
};

export function cardName(c) {
  if (!c) return 'nenhuma';
  if (c.c === 'W') return c.v === 'd4' ? 'Mais quatro, coringa' : 'Coringa de troca de cor';
  return `${VAL_NAME[c.v]} ${COLOR_NAME[c.c]}`;
}

const SVG_BLOCK = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" stroke-width="5"/><path d="M10 30 30 10" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>';
const SVG_REV = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 15h20l-5-6M32 25H12l5 6" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SVG_WILD = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 20V4a16 16 0 0 1 16 16z" fill="#e5484d"/><path d="M20 20h16a16 16 0 0 1-16 16z" fill="#f5b82e"/><path d="M20 20v16A16 16 0 0 1 4 20z" fill="#2fb67c"/><path d="M20 20H4A16 16 0 0 1 20 4z" fill="#3b82f6"/></svg>';

function label(v, small) {
  switch (v) {
    case 'skip': return SVG_BLOCK;
    case 'rev': return SVG_REV;
    case 'd2': return '+2';
    case 'd4': return '+4';
    case 'wild': return small ? '' : SVG_WILD;
    default: return v;
  }
}

export function cardEl(card, opts = {}) {
  const d = document.createElement('div');
  d.className = `card c-${card.c} v-${card.v}`;
  d.dataset.id = card.id;
  const big = card.v === 'wild' ? SVG_WILD : label(card.v);
  const cornerTxt = card.v === 'wild' ? '' : label(card.v, true);
  const sym = card.c === 'W' ? '' : `<span class="sym" aria-hidden="true">${COLOR_SYM[card.c]}</span>`;
  d.innerHTML = `<div class="face"><span class="corner tl" aria-hidden="true">${cornerTxt}</span><span class="corner br" aria-hidden="true">${cornerTxt}</span><div class="oval"><span class="center ${card.v.length > 1 ? 'icon' : ''}" aria-hidden="true">${big}</span></div>${sym}</div>`;
  if (opts.label !== false) d.setAttribute('aria-label', cardName(card));
  return d;
}

export function backEl() {
  const d = document.createElement('div');
  d.className = 'card back';
  d.setAttribute('aria-hidden', 'true');
  d.innerHTML = '<div class="face"><div class="oval"><span class="logo">U</span></div></div>';
  return d;
}
