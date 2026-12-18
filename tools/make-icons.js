// Gera icon-192.png e icon-512.png sem dependências (renderização por código).
const zlib = require('zlib'), fs = require('fs'), path = require('path');
function crc32(b) { let c, crc = ~0; for (let i = 0; i < b.length; i++) { c = (crc ^ b[i]) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(t, d) { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); }
function rr(x, y, cx, cy, w, h, r) { const dx = Math.max(Math.abs(x - cx) - (w / 2 - r), 0), dy = Math.max(Math.abs(y - cy) - (h / 2 - r), 0); return Math.hypot(dx, dy) <= r; }
function render(S) {
  const px = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S; let r = 74 + 20 * u - 59 * v * 0.2, g = 46 + 78 * v, b = 192 - 54 * v; let a = 255;
    if (!rr(x, y, S / 2, S / 2, S, S, S * 0.215)) a = 0;
    const card = (cx, cy, ang, col) => { const ca = Math.cos(-ang), sa = Math.sin(-ang); const px2 = (x - cx) * ca - (y - cy) * sa, py2 = (x - cx) * sa + (y - cy) * ca; if (rr(px2, py2, 0, 0, S * .37, S * .53, S * .05)) { if (!rr(px2, py2, 0, 0, S * .37 - S * .045, S * .53 - S * .045, S * .035)) return [255, 255, 255]; return col; } return null; };
    let c = card(S * .43, S * .5, -0.31, [229, 72, 77]) || card(S * .57, S * .49, 0.24, [59, 130, 246]);
    if (c) { r = c[0]; g = c[1]; b = c[2]; }
    // letra "U" dourada
    const ux = (x - S / 2) / S, uy = (y - S * .52) / S;
    const inU = (Math.abs(ux) > .1 && Math.abs(ux) < .21 && uy > -.17 && uy < .09) || (uy >= .09 && uy < .2 && Math.hypot(ux, uy - .09) < .21 && Math.hypot(ux, uy - .09) > .1);
    if (inU && a) { r = 255; g = 207 - 60 * Math.max(0, uy + .17) * 2; b = 74; }
    const i = (y * S + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
  }
  const raw = Buffer.alloc((S * 4 + 1) * S);
  for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; px.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const s of [192, 512]) fs.writeFileSync(path.join(__dirname, '..', 'public', 'icons', `icon-${s}.png`), render(s));
console.log('ícones gerados');
