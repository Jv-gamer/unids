// Personagens do Unids (SVG desenhado em código, sem imagens externas).
const eyes = (x1, x2, y, r = 7, pupil = '#241a45') =>
  `<g class="eyes"><circle cx="${x1}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x2}" cy="${y}" r="${r}" fill="#fff"/>` +
  `<circle cx="${x1 + 1.5}" cy="${y + 1}" r="${r * 0.5}" fill="${pupil}"/><circle cx="${x2 + 1.5}" cy="${y + 1}" r="${r * 0.5}" fill="${pupil}"/>` +
  `<circle cx="${x1 + 3}" cy="${y - 1.5}" r="1.6" fill="#fff"/><circle cx="${x2 + 3}" cy="${y - 1.5}" r="1.6" fill="#fff"/></g>`;
const smile = (y = 66, w = 10) => `<path d="M${50 - w} ${y}q${w} ${w} ${w * 2} 0" fill="none" stroke="#241a45" stroke-width="3" stroke-linecap="round"/>`;
const cheeks = (y = 62) => `<circle cx="27" cy="${y}" r="5" fill="#ff8aa8" opacity=".45"/><circle cx="73" cy="${y}" r="5" fill="#ff8aa8" opacity=".45"/>`;

export const AVATARS = [
  {
    name: 'Raposa Rúbia', level: 1, pitch: 1.25, bg: '#ff9f5a',
    svg: `<path d="M16 14 36 36 14 44z" fill="#e8742a"/><path d="M84 14 64 36 86 44z" fill="#e8742a"/><path d="M20 20 33 34 19 40z" fill="#ffd9b8"/><path d="M80 20 67 34 81 40z" fill="#ffd9b8"/>
      <ellipse cx="50" cy="56" rx="36" ry="33" fill="#f27f2e"/><path d="M14 58q36 38 72 0 0 30-36 30T14 58z" fill="#fff4e6"/>${eyes(35, 65, 50)}<ellipse cx="50" cy="62" rx="5" ry="3.6" fill="#241a45"/>${smile(68, 8)}${cheeks(60)}`,
  },
  {
    name: 'Coruja Cora', level: 1, pitch: 1.5, bg: '#9b7bff',
    svg: `<path d="M20 22 34 34 18 40z" fill="#6b4a2f"/><path d="M80 22 66 34 82 40z" fill="#6b4a2f"/><ellipse cx="50" cy="56" rx="37" ry="35" fill="#8a5f3c"/><ellipse cx="50" cy="68" rx="22" ry="20" fill="#e9cfa3"/>
      <circle cx="34" cy="48" r="14" fill="#f6e7c8"/><circle cx="66" cy="48" r="14" fill="#f6e7c8"/>${eyes(34, 66, 48, 9, '#241a45')}<path d="M44 58h12l-6 11z" fill="#ffb02e"/>`,
  },
  {
    name: 'Panda Pipo', level: 2, pitch: 0.85, bg: '#4fd6a3',
    svg: `<circle cx="22" cy="24" r="12" fill="#2a2342"/><circle cx="78" cy="24" r="12" fill="#2a2342"/><ellipse cx="50" cy="56" rx="38" ry="34" fill="#fbfbff"/>
      <ellipse cx="34" cy="50" rx="10" ry="12" fill="#2a2342" transform="rotate(20 34 50)"/><ellipse cx="66" cy="50" rx="10" ry="12" fill="#2a2342" transform="rotate(-20 66 50)"/>
      <circle cx="35" cy="50" r="4.5" fill="#fff"/><circle cx="65" cy="50" r="4.5" fill="#fff"/><circle cx="36" cy="51" r="2.3" fill="#241a45"/><circle cx="64" cy="51" r="2.3" fill="#241a45"/>
      <ellipse cx="50" cy="64" rx="6" ry="4.5" fill="#2a2342"/>${smile(70, 8)}${cheeks(66)}`,
  },
  {
    name: 'Gata Gigi', level: 3, pitch: 1.4, bg: '#ff7aa8',
    svg: `<path d="M14 10 38 32 12 46z" fill="#7d8aa8"/><path d="M86 10 62 32 88 46z" fill="#7d8aa8"/><path d="M19 19 33 32 18 40z" fill="#ffb3c7"/><path d="M81 19 67 32 82 40z" fill="#ffb3c7"/>
      <ellipse cx="50" cy="58" rx="37" ry="32" fill="#9aa7c4"/>${eyes(35, 65, 52, 7, '#241a45')}<path d="M46 62h8l-4 5z" fill="#ff7aa8"/>${smile(70, 7)}
      <path d="M8 58h18M8 66l18-3M92 58H74M92 66l-18-3" stroke="#e8edff" stroke-width="2" stroke-linecap="round"/>${cheeks(64)}`,
  },
  {
    name: 'Robô Beep', level: 5, pitch: 0.6, bg: '#36c5f0',
    svg: `<rect x="47" y="6" width="6" height="16" fill="#9aa7c4"/><circle cx="50" cy="8" r="6" fill="#ff5d73"/><rect x="14" y="22" width="72" height="62" rx="16" fill="#cfd8ee"/><rect x="22" y="34" width="56" height="26" rx="12" fill="#1b1340"/>
      <circle cx="38" cy="47" r="7" fill="#36f0c4"/><circle cx="62" cy="47" r="7" fill="#36f0c4"/><circle cx="40" cy="45" r="2" fill="#fff"/><circle cx="64" cy="45" r="2" fill="#fff"/><rect x="34" y="68" width="32" height="8" rx="4" fill="#1b1340"/><path d="M40 68v8M50 68v8M60 68v8" stroke="#cfd8ee" stroke-width="2"/>
      <rect x="6" y="40" width="8" height="18" rx="4" fill="#9aa7c4"/><rect x="86" y="40" width="8" height="18" rx="4" fill="#9aa7c4"/>`,
  },
  {
    name: 'Dragão Draco', level: 7, pitch: 0.5, bg: '#7be27b',
    svg: `<path d="M24 26 30 6 40 28z" fill="#ffd166"/><path d="M76 26 70 6 60 28z" fill="#ffd166"/><path d="M42 20 50 6 58 20z" fill="#2c9c5a"/><ellipse cx="50" cy="56" rx="37" ry="33" fill="#3fbf6e"/><ellipse cx="50" cy="70" rx="24" ry="16" fill="#a6efb9"/>
      ${eyes(34, 66, 46, 7, '#241a45')}<circle cx="43" cy="68" r="2.6" fill="#1d7a43"/><circle cx="57" cy="68" r="2.6" fill="#1d7a43"/>${smile(77, 8)}<path d="M12 56 4 50l10-2zM88 56l8-6-10-2z" fill="#2c9c5a"/>`,
  },
  {
    name: 'Polvo Pólux', level: 10, pitch: 1.1, bg: '#ff8fd0',
    svg: `<path d="M16 62C10 20 90 20 84 62z" fill="#a66bff"/><path d="M14 60q4 22 12 22t6-12q2 14 10 14t8-14q2 14 10 14t10-14q0 12 6 12t12-22z" fill="#a66bff"/><circle cx="34" cy="34" r="4" fill="#c9a6ff"/>
      ${eyes(37, 63, 50, 8, '#241a45')}${smile(64, 7)}${cheeks(60)}`,
  },
  {
    name: 'Pinguim Pingo', level: 14, pitch: 1.3, bg: '#6fd0ff',
    svg: `<ellipse cx="50" cy="56" rx="38" ry="36" fill="#26346b"/><path d="M50 30C26 30 22 66 36 80q14 10 28 0C78 66 74 30 50 30z" fill="#f4f7ff"/>
      ${eyes(38, 62, 46, 7, '#241a45')}<path d="M42 56h16l-8 11z" fill="#ffa62e"/><path d="M12 56q-6 14 4 22M88 56q6 14-4 22" stroke="#26346b" stroke-width="6" stroke-linecap="round" fill="none"/>${cheeks(58)}`,
  },
];

export function avatarSVG(i, cls = '') {
  const a = AVATARS[i] || AVATARS[0];
  return `<svg class="avatar ${cls}" viewBox="0 0 100 100" role="img" aria-label="${a.name}"><rect width="100" height="100" rx="26" fill="${a.bg}"/>${a.svg}</svg>`;
}
export function avatarName(i) { return (AVATARS[i] || AVATARS[0]).name; }
