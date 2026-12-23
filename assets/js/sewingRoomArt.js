// Sewing Room artwork and prices (used by sewingRoom.js). Plain SVG strings in one 360 x 440 scene:
// wall down to y 300, floor below it. Same craft look as the UI: thick brown outline, soft top light.
//
//   RoomArt.ROOMS[i] = { key, name, wall(), reward, items: [{ id, name, price, box, needs, colors, art(main, second) }] }
//
// items are listed in paint order (back to front); `order` = the order of the buying list.
// Depth comes from two shared gradients (#rmSh light-to-dark, #rmGlow), defined once by RoomArt.DEFS:
// no filters and no per-item gradients, so a full room is a cheap, static paint.
(function (global) {
  'use strict';

  const INK = '#5E3410', WOOD = '#D99A55', WOOD_HI = '#F2C383', WOOD_LO = '#B0703A', CREAM = '#FFF6E2';
  const O = ' stroke="' + INK + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
  const n = (v) => Math.round(v * 10) / 10;

  // ---- drawing helpers (outlined shapes with a soft shade on top)
  const rect = (x, y, w, h, r, f) => {
    const g = ' x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '" rx="' + r + '"';
    return '<rect' + g + ' fill="' + f + '"/><rect' + g + ' fill="url(#rmSh)"' + O + '/>';
  };
  const path = (d, f) => '<path d="' + d + '" fill="' + f + '"/><path d="' + d + '" fill="url(#rmSh)"' + O + '/>';
  const oval = (x, y, a, b, f) => {
    const g = ' cx="' + n(x) + '" cy="' + n(y) + '" rx="' + n(a) + '" ry="' + n(b) + '"';
    return '<ellipse' + g + ' fill="' + f + '"/><ellipse' + g + ' fill="url(#rmSh)"' + O + '/>';
  };
  const flat = (d, f, op) => '<path d="' + d + '" fill="' + f + '"' + (op ? ' opacity="' + op + '"' : '') + '/>';
  const line = (d, c, w, dash) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
  const shadow = (x, y, a, b) => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + b + '" fill="#3A1D08" opacity="0.2"/>';
  const rep = (k, f) => Array.from({ length: k }, (_, i) => f(i)).join('');

  const yarn = (x, y, r, c) => oval(x, y, r, r, c) +
    line('M' + n(x - r * 0.75) + ' ' + n(y - r * 0.1) + 'Q' + x + ' ' + n(y - r * 1.05) + ' ' + n(x + r * 0.7) + ' ' + n(y - r * 0.35) +
      'M' + n(x - r * 0.8) + ' ' + n(y + r * 0.35) + 'Q' + x + ' ' + n(y - r * 0.5) + ' ' + n(x + r * 0.85) + ' ' + n(y + r * 0.15) +
      'M' + n(x - r * 0.5) + ' ' + n(y + r * 0.72) + 'Q' + n(x + r * 0.1) + ' ' + n(y + r * 0.05) + ' ' + n(x + r * 0.7) + ' ' + n(y + r * 0.6), 'rgba(255,255,255,0.55)', Math.max(1.5, r * 0.13));
  // a spool standing on (x, y = bottom)
  const spool = (x, y, w, h, c) => rect(x - w / 2, y - h * 0.18, w, h * 0.18, 2, WOOD_HI) + rect(x - w * 0.36, y - h * 0.84, w * 0.72, h * 0.68, 2, c) +
    line(rep(3, (i) => 'M' + n(x - w * 0.3) + ' ' + n(y - h * (0.3 + i * 0.17)) + 'h' + n(w * 0.6)), 'rgba(0,0,0,0.2)', 1.6) + rect(x - w / 2, y - h, w, h * 0.18, 2, WOOD_HI);
  const button = (x, y, r, c) => oval(x, y, r, r, c) + '<circle cx="' + x + '" cy="' + y + '" r="' + n(r * 0.62) + '" fill="none" stroke="rgba(0,0,0,0.2)" stroke-width="1.6"/>' +
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => '<circle cx="' + n(x + a * r * 0.24) + '" cy="' + n(y + b * r * 0.24) + '" r="' + n(Math.max(1, r * 0.12)) + '" fill="' + INK + '"/>').join('');
  const rug = (cx, cy, a, b, m, s) => oval(cx, cy + 4, a, b, 'rgba(58,29,8,0.35)') + oval(cx, cy, a, b, m) +
    '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + n(a * 0.8) + '" ry="' + n(b * 0.78) + '" fill="' + s + '"/>' +
    '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + n(a * 0.56) + '" ry="' + n(b * 0.52) + '" fill="' + m + '"/>' +
    '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + n(a * 0.9) + '" ry="' + n(b * 0.89) + '" fill="none" stroke="#FFF" stroke-opacity="0.75" stroke-width="2" stroke-dasharray="7 5"/>';

  // ---- empty rooms: wallpaper, skirting board, floor
  const base = (wall, pat, floor, seam, mark) =>
    '<rect width="360" height="440" fill="' + wall + '"/>' + mark(pat) +
    '<rect width="360" height="300" fill="url(#rmWall)"/>' +
    '<rect y="300" width="360" height="140" fill="' + floor + '"/>' +
    line('M0 330H360M0 364H360M0 402H360', seam, 2.5) + line('M60 300V330M210 300V330M320 300V330M120 330V364M270 330V364M40 364V402M190 364V402M330 364V402M110 402V440M260 402V440', seam, 2.5) +
    '<rect y="300" width="360" height="18" fill="#3A1D08" opacity="0.12"/>' +
    '<rect x="-4" y="286" width="368" height="17" fill="' + CREAM + '"' + O + '/>' + line('M0 291H360', '#FFFFFF', 2);
  const stripes = (c) => rep(9, (i) => '<rect x="' + (i * 42 - 4) + '" width="20" height="290" fill="' + c + '"/>');
  const dots = (c) => rep(7, (j) => rep(9, (i) => '<circle cx="' + (i * 44 + (j % 2 ? 22 : 0)) + '" cy="' + (j * 42 + 18) + '" r="6" fill="' + c + '"/>'));
  const checks = (c) => line(rep(13, (i) => 'M' + (i * 44 - 100) + ' 0l290 290M' + (i * 44 - 100) + ' 290l290 -290'), c, 2.5);

  const PINK = ['#FF6B8A', '#FFD3DC'], MINT = ['#2EC797', '#C9F5E4'], PURP = ['#8F65F0', '#E3D6FF'], BLUE = ['#3F97FF', '#CFE6FF'], GOLD = ['#FFC02E', '#FFF0B8'], ORNG = ['#FF9240', '#FFE0C2'];

  const ROOMS = [
    {
      key: 'nook', name: 'Sewing Nook', reward: { hint: 3, cut: 2, spool: 1 },
      order: ['rug', 'curtains', 'table', 'lamp', 'chair', 'shelf', 'machine', 'cat'],
      wall: () => base('#FFEBCB', '#FFDFB0', '#DDA263', '#C0813F', stripes) +
        rect(122, 48, 116, 124, 10, '#FFFFFF') + '<rect x="132" y="58" width="96" height="104" rx="5" fill="#9ED8FF"/><circle cx="208" cy="80" r="11" fill="#FFE27A"/>' +
        flat('M132 162v-26q22 -22 46 -6q26 -18 50 4v28z', '#8FDD9A') + flat('M142 98q4 -12 16 -8q10 -10 18 2q12 0 10 10h-42q-6 0 -2 -4z', '#FFFFFF', 0.95) +
        line('M180 58V162M132 110H228', '#FFFFFF', 6) + rect(112, 168, 136, 12, 5, CREAM),
      items: [
        { id: 'curtains', name: 'Curtains', price: 60, box: [94, 28, 172, 172], colors: [PINK, MINT, BLUE], art: (m, s) =>
          path('M112 46H152Q150 110 118 150Q122 172 118 190H102Q108 110 112 46Z', m) + path('M248 46H208Q210 110 242 150Q238 172 242 190H258Q252 110 248 46Z', m) +
          line('M124 50Q124 108 109 150M138 50Q138 100 118 142M236 50Q236 108 251 150M222 50Q222 100 242 142', 'rgba(255,255,255,0.5)', 3) +
          rect(107, 146, 18, 9, 4, s) + rect(235, 146, 18, 9, 4, s) + line('M100 42H260', INK, 9) + line('M100 41H260', WOOD_HI, 4) + oval(99, 42, 6, 6, GOLD[0]) + oval(261, 42, 6, 6, GOLD[0]) },
        { id: 'shelf', name: 'Yarn Shelf', price: 190, box: [10, 72, 92, 128], colors: [GOLD, PINK, PURP], art: (m, s) =>
          line('M24 118v12M88 118v12M24 178v12M88 178v12', INK, 5) + rect(14, 110, 84, 10, 4, WOOD_HI) + rect(14, 170, 84, 10, 4, WOOD_HI) +
          yarn(30, 96, 13, m) + yarn(82, 96, 13, '#2EC797') + yarn(56, 94, 15, s) + spool(28, 169, 20, 32, '#3F97FF') + spool(53, 169, 20, 32, m) + rect(70, 146, 24, 23, 4, '#BFE7FF') + button(82, 158, 6, '#FF6B8A') },
        { id: 'lamp', name: 'Floor Lamp', price: 120, box: [276, 116, 82, 218], colors: [GOLD, BLUE, PINK], art: (m, s) =>
          shadow(316, 324, 32, 7) + '<circle cx="316" cy="168" r="62" fill="url(#rmGlow)"/>' + rect(312, 180, 8, 134, 3, WOOD) + oval(316, 318, 27, 8, WOOD_LO) +
          path('M296 126H336L352 184H280Z', m) + line('M284 174H348', s, 5) + line('M306 130L298 170M326 130L334 170', 'rgba(255,255,255,0.5)', 3) + line('M338 186v20', INK, 2) + oval(338, 210, 4, 4, s) },
        { id: 'rug', name: 'Rug', price: 0, box: [48, 336, 264, 90], colors: [BLUE, PINK, MINT], art: (m, s) => rug(180, 380, 128, 38, m, s) },
        { id: 'table', name: 'Work Table', price: 90, box: [84, 226, 192, 136], colors: [['#E0A25C', '#FF6B8A'], ['#F3EBDD', '#3F97FF'], ['#A9683A', '#FFC02E']], art: (m, s) =>
          shadow(180, 352, 92, 9) + rect(100, 250, 14, 100, 4, m) + rect(246, 250, 14, 100, 4, m) + rect(112, 252, 136, 34, 4, m) + rect(146, 259, 68, 20, 4, m) + oval(180, 269, 4, 4, GOLD[0]) +
          rect(90, 236, 180, 17, 7, m) + path('M106 238H160V258L151 265L142 258L133 265L124 258L115 265L106 258Z', s) + line('M110 252H156', 'rgba(255,255,255,0.7)', 2, '5 4') },
        { id: 'machine', name: 'Sewing Machine', price: 250, needs: 'table', box: [128, 152, 128, 92], colors: [MINT, PINK, ['#4B5C86', '#FFC02E']], art: (m, s) =>
          rect(138, 222, 100, 15, 5, WOOD_LO) + path('M214 224V186H172V196Q172 202 166 202H156Q148 202 148 194V176Q148 164 160 164H228Q240 164 240 176V224Z', m) +
          oval(242, 188, 10, 12, s) + oval(242, 188, 3, 4, INK) + line('M159 203V218', '#8793A8', 4) + rect(152, 216, 16, 5, 2, '#DCE4EE') + spool(206, 164, 14, 18, '#FF9240') + line('M200 152Q172 148 159 168', '#FF9240', 2) +
          line('M172 176H204', s, 5) + button(226, 208, 7, s) + path('M140 221Q126 224 130 238H150L156 221Z', '#FFD3DC') },
        { id: 'chair', name: 'Cozy Chair', price: 150, box: [236, 238, 92, 158], colors: [PINK, BLUE, GOLD], art: (m, s) =>
          shadow(282, 386, 40, 7) + line('M254 340L250 382M310 340L314 382', INK, 11) + line('M254 340L250 381M310 340L314 381', WOOD, 6) +
          rect(250, 246, 64, 80, 22, WOOD) + rect(258, 254, 48, 62, 16, m) + button(282, 280, 7, s) + rect(244, 320, 76, 24, 11, m) + line('M254 332H310', 'rgba(255,255,255,0.7)', 2, '5 4') },
        { id: 'cat', name: 'Cat Basket', price: 320, box: [20, 326, 108, 94], colors: [['#FFA24D', '#FF6B8A'], ['#8E96A8', '#3F97FF'], ['#FFF1DD', '#8F65F0']], art: (m, s) =>
          shadow(74, 410, 50, 7) + path('M34 382Q32 350 74 348Q116 350 114 382Z', m) + path('M92 384Q126 376 112 352Q106 344 102 352Q106 366 84 372Z', m) +
          path('M34 366L32 340L46 348Q54 345 62 348L76 340L74 366Q72 384 54 384Q36 384 34 366Z', m) + line('M43 365q4 4 8 0M57 365q4 4 8 0', INK, 2.5) + flat('M51 370h6l-3 4z', '#FF6B8A') + line('M54 374v3M44 350l2 5M62 350l-2 5M54 348v5', INK, 2) +
          path('M22 380H126L116 406Q114 412 106 412H42Q34 412 32 406Z', '#E8BE84') + line('M30 390H118M34 401H114', '#B8793C', 2.5, '8 5') + rect(20, 375, 108, 11, 5, s) }
      ]
    },
    {
      key: 'studio', name: 'Yarn Studio', reward: { hint: 3, cut: 3, spool: 3 },
      order: ['rug2', 'basket', 'quilt', 'tea', 'lights', 'sofa', 'rack', 'wheel'],
      wall: () => base('#CFEFE6', '#B9E5D9', '#E6BE8B', '#CB9A60', dots),
      items: [
        { id: 'quilt', name: 'Patchwork Quilt', price: 300, box: [112, 34, 140, 148], colors: [PINK, BLUE, ORNG], art: (m, s) => {
          const c = [m, s, GOLD[0], s, MINT[0], m, GOLD[0], m, s];
          return line('M116 46H248', INK, 9) + line('M116 45H248', WOOD_HI, 4) + rect(124, 48, 116, 120, 6, CREAM) +
            c.map((f, i) => '<rect x="' + (130 + (i % 3) * 35) + '" y="' + (55 + Math.floor(i / 3) * 36) + '" width="34" height="35" fill="' + f + '"/>').join('') +
            [0, 4, 8].map((i) => flat('M' + (147 + (i % 3) * 35) + ' ' + (84 + Math.floor(i / 3) * 36) + 'q-18 -12 -9 -19q6 -3 9 4q3 -7 9 -4q9 7 -9 19z', '#FFFFFF', 0.85)).join('') +
            line('M165 56V162M200 56V162M130 91H234M130 127H234', 'rgba(94,52,16,0.55)', 1.8, '5 4') + rep(8, (i) => line('M' + (132 + i * 14) + ' 169v8', m, 4)); } },
        { id: 'rack', name: 'Wool Cabinet', price: 560, box: [4, 88, 108, 232], colors: [['#E0A25C', '#FF6B8A'], ['#FFFFFF', '#3F97FF'], ['#8F65F0', '#FFC02E']], art: (m, s) => {
          const c = [s, '#2EC797', '#FFC02E', '#3F97FF', s, '#FF9240', '#8F65F0', '#FF6B8A', s];
          return shadow(58, 314, 54, 7) + rect(8, 96, 100, 216, 8, m) + '<rect x="17" y="106" width="82" height="142" rx="4" fill="#6B3F1A"/>' +
            c.map((f, i) => yarn(31 + (i % 3) * 27, 137 + Math.floor(i / 3) * 48, 12.5, f)).join('') + rect(15, 150, 86, 7, 2, m) + rect(15, 198, 86, 7, 2, m) + rect(15, 246, 86, 7, 2, m) +
            rect(17, 260, 39, 42, 4, m) + rect(60, 260, 39, 42, 4, m) + oval(50, 281, 3, 3, GOLD[0]) + oval(66, 281, 3, 3, GOLD[0]) + path('M4 98L14 86H102L112 98Z', m); } },
        { id: 'lights', name: 'Yarn Lights', price: 420, box: [254, -4, 106, 152], colors: [GOLD, PINK, MINT], art: (m, s) =>
          [[278, 78, 18, m], [310, 48, 15, s], [338, 104, 19, m]].map(([x, y, r, c]) => '<circle cx="' + x + '" cy="' + y + '" r="' + r * 2 + '" fill="url(#rmGlow)"/>' + line('M' + x + ' 0V' + (y - r), INK, 3) + yarn(x, y, r, c) + rect(x - 6, y - r - 5, 12, 8, 3, WOOD)).join('') },
        { id: 'rug2', name: 'Braided Rug', price: 200, box: [56, 330, 252, 98], colors: [ORNG, PURP, MINT], art: (m, s) => rug(182, 380, 122, 42, m, s) },
        { id: 'sofa', name: 'Patch Sofa', price: 480, box: [102, 196, 178, 152], colors: [BLUE, MINT, PINK], art: (m, s) =>
          shadow(190, 340, 88, 8) + line('M126 326V338M254 326V338', INK, 11) + rect(120, 208, 140, 90, 24, m) + line('M190 214V268', 'rgba(94,52,16,0.35)', 3) +
          rect(126, 264, 66, 36, 11, s) + rect(188, 264, 66, 36, 11, s) + rect(122, 296, 136, 34, 8, m) + rect(106, 254, 28, 76, 13, m) + rect(246, 254, 28, 76, 13, m) +
          '<g transform="rotate(-10 158 252)">' + rect(140, 234, 36, 34, 8, GOLD[0]) + button(158, 251, 6, '#FF6B8A') + '</g>' + line('M132 314H248', 'rgba(255,255,255,0.7)', 2, '6 5') },
        { id: 'tea', name: 'Tea Table', price: 360, box: [126, 314, 112, 98], colors: [['#E0A25C', '#FF6B8A'], ['#FFFFFF', '#2EC797'], ['#A9683A', '#FFC02E']], art: (m, s) =>
          shadow(182, 402, 46, 6) + line('M152 366L144 400M212 366L220 400', INK, 10) + line('M152 366L144 399M212 366L220 399', m, 5) + oval(182, 364, 50, 14, m) +
          path('M160 336H188V350Q188 360 174 360Q160 360 160 350Z', s) + line('M188 341q10 0 8 8q-2 6 -9 5', INK, 3.5) + line('M168 330q-4 -5 0 -9M179 330q-4 -5 0 -9', 'rgba(255,255,255,0.9)', 3) + oval(212, 360, 12, 5, '#FFFFFF') + oval(212, 356, 8, 5, '#D98B45') },
        { id: 'basket', name: 'Yarn Basket', price: 240, box: [12, 330, 100, 92], colors: [PINK, BLUE, GOLD], art: (m, s) =>
          shadow(62, 412, 44, 6) + line('M34 366L22 338M30 340l-12 -4', INK, 3) + line('M78 362L98 336', INK, 7) + line('M78 362L98 336', GOLD[0], 3) + yarn(44, 362, 17, m) + yarn(80, 362, 16, '#2EC797') + yarn(62, 354, 17, s) +
          path('M20 374H104L96 404Q94 412 86 412H38Q30 412 28 404Z', '#E8BE84') + line('M28 385H97M31 396H94', '#B8793C', 2.5, '8 5') + rect(16, 369, 92, 11, 5, WOOD) },
        { id: 'wheel', name: 'Spinning Wheel', price: 740, box: [240, 222, 116, 192], colors: [['#D98B45', '#FF6B8A'], ['#FFFFFF', '#3F97FF'], ['#8F65F0', '#FFC02E']], art: (m, s) =>
          shadow(300, 402, 50, 7) + line('M300 290L276 398M300 290L326 398', INK, 12) + line('M300 290L276 397M300 290L326 397', m, 6) + rect(254, 358, 92, 12, 5, m) +
          '<circle cx="300" cy="284" r="44" fill="none" stroke="' + INK + '" stroke-width="13"/><circle cx="300" cy="284" r="44" fill="none" stroke="' + m + '" stroke-width="7"/>' +
          line(rep(4, (i) => { const a = i * Math.PI / 4, c = Math.cos(a) * 39, d = Math.sin(a) * 39; return 'M' + n(300 - c) + ' ' + n(284 - d) + 'L' + n(300 + c) + ' ' + n(284 + d); }), INK, 4) + oval(300, 284, 9, 9, GOLD[0]) +
          line('M254 358V326', INK, 8) + yarn(254, 318, 13, s) + line('M262 308Q276 254 300 238', s, 2.5) }
      ]
    },
    {
      key: 'boutique', name: 'Button Boutique', reward: { hint: 5, cut: 5, spool: 5 },
      order: ['runner', 'pouf', 'threads', 'counter', 'mirror', 'jars', 'chandelier', 'dress'],
      wall: () => base('#F6E1F7', '#EBCBEF', '#C98F6B', '#AC704C', checks),
      items: [
        { id: 'threads', name: 'Thread Wall', price: 720, box: [14, 60, 150, 116], colors: [['#E0A25C', '#FF6B8A'], ['#FFFFFF', '#3F97FF'], ['#8F65F0', '#FFC02E']], art: (m, s) => {
          const c = [s, '#2EC797', '#FFC02E', '#3F97FF', '#FF9240', '#8F65F0', '#FF6B8A', s, '#2EC797', '#FFC02E'];
          return rect(18, 64, 142, 106, 10, m) + '<rect x="27" y="73" width="124" height="88" rx="5" fill="#6B3F1A"/>' + c.map((f, i) => spool(41 + (i % 5) * 24, 111 + Math.floor(i / 5) * 43, 19, 32, f)).join('') + rect(25, 111, 128, 7, 2, m) + rect(25, 154, 128, 7, 2, m); } },
        { id: 'chandelier', name: 'Button Chandelier', price: 1300, box: [160, -6, 128, 122], colors: [GOLD, PINK, BLUE], art: (m, s) =>
          '<circle cx="224" cy="66" r="62" fill="url(#rmGlow)"/>' + line('M224 0V36', INK, 4) + oval(224, 38, 9, 7, m) + line('M224 44Q180 44 176 70M224 44Q268 44 272 70M224 44V74', INK, 7) + line('M224 44Q180 44 176 70M224 44Q268 44 272 70M224 44V74', m, 3) +
          [[176, 74], [224, 78], [272, 74]].map(([x, y]) => path('M' + (x - 5) + ' ' + (y - 8) + 'q5 -14 10 0z', '#FFE27A') + rect(x - 11, y - 6, 22, 8, 3, m)).join('') + button(176, 91, 8, s) + button(224, 96, 10, '#FF6B8A') + button(272, 91, 8, s) + button(200, 82, 6, '#2EC797') + button(248, 82, 6, '#8F65F0') },
        { id: 'mirror', name: 'Tall Mirror', price: 1000, box: [276, 110, 82, 220], colors: [GOLD, PINK, MINT], art: (m) =>
          shadow(318, 322, 34, 6) + line('M296 304L286 322M340 304L350 322', INK, 9) + rect(284, 118, 68, 196, 33, m) + '<rect x="293" y="127" width="50" height="178" rx="25" fill="#C6ECFF"/>' +
          flat('M298 186L338 146V176L298 216ZM298 230L338 190V198L298 238Z', '#FFFFFF', 0.6) + button(318, 119, 9, '#FF6B8A') },
        { id: 'runner', name: 'Red Carpet', price: 500, box: [52, 312, 262, 122], colors: [['#EE3E5E', '#FFD27A'], PURP, MINT], art: (m, s) =>
          path('M126 318H240L306 430H60Z', m) + line('M138 324L80 424M228 324L286 424', s, 5) + line('M150 324L104 424M216 324L262 424', 'rgba(255,255,255,0.6)', 2, '7 6') },
        { id: 'counter', name: 'Shop Counter', price: 850, box: [10, 226, 182, 138], colors: [['#E0A25C', '#FF6B8A'], ['#FFFFFF', '#2EC797'], ['#6C8BD6', '#FFC02E']], art: (m, s) =>
          shadow(102, 354, 90, 8) + rect(22, 250, 158, 100, 6, m) + rect(32, 264, 64, 74, 5, m) + rect(106, 264, 64, 74, 5, m) + button(64, 301, 17, s) + button(138, 301, 17, s) + rect(14, 236, 174, 18, 7, m) + line('M24 248H178', 'rgba(255,255,255,0.75)', 2, '6 5') },
        { id: 'jars', name: 'Button Jars', price: 1150, needs: 'counter', box: [22, 172, 156, 72], colors: [PINK, BLUE, GOLD], art: (m, s) => {
          const jar = (x, w, h, a, b, d) => '<rect x="' + x + '" y="' + (236 - h) + '" width="' + w + '" height="' + h + '" rx="8" fill="#E6F7FF"/>' +
            [[0.28, 9, a], [0.7, 9, b], [0.5, 20, d], [0.24, 27, b], [0.76, 28, a]].filter((q) => q[1] < h - 12).map(([k, y, c]) => button(n(x + w * k), 236 - y, 7, c)).join('') +
            '<rect x="' + x + '" y="' + (236 - h) + '" width="' + w + '" height="' + h + '" rx="8" fill="url(#rmSh)"' + O + '/>' + line('M' + (x + 6) + ' ' + (246 - h) + 'V224', 'rgba(255,255,255,0.9)', 3) + rect(x + 2, 226 - h, w - 4, 11, 4, WOOD_HI);
          return jar(28, 38, 44, m, '#FFC02E', s) + jar(74, 44, 52, '#2EC797', m, '#8F65F0') + jar(126, 40, 40, s, '#3F97FF', m); } },
        { id: 'dress', name: 'Dress Form', price: 1600, box: [192, 140, 88, 244], colors: [PINK, PURP, MINT], art: (m, s) =>
          shadow(236, 376, 30, 6) + line('M236 330V366M236 362L214 376M236 362L258 376', INK, 9) + line('M236 330V366M236 362L214 375M236 362L258 375', WOOD, 4) + oval(236, 148, 7, 6, WOOD_HI) + rect(230, 152, 12, 14, 3, CREAM) +
          path('M216 168Q236 178 256 168Q264 192 252 216Q268 270 278 330Q236 348 194 330Q204 270 220 216Q208 192 216 168Z', m) + path('M220 212H252V224H220Z', s) + line('M226 230Q216 280 210 328M246 230Q256 280 262 328M236 230V334', 'rgba(255,255,255,0.45)', 3) +
          line('M198 322Q236 340 274 322', s, 5) + button(236, 190, 5, '#FFFFFF') + button(236, 204, 5, '#FFFFFF') + path('M236 218L222 210V228ZM236 218L250 210V228Z', GOLD[0]) },
        { id: 'pouf', name: 'Pincushion Seat', price: 600, box: [260, 336, 92, 82], colors: [['#EE3E5E', '#2EC797'], BLUE, GOLD], art: (m, s) =>
          shadow(306, 408, 42, 6) + path('M266 378Q262 350 306 350Q350 350 346 378Q346 408 306 408Q266 408 266 378Z', m) + line('M306 352Q284 372 288 406M306 352Q328 372 324 406M306 352V407', 'rgba(94,52,16,0.35)', 3) +
          path('M306 346L314 354L326 352L318 360L322 370L306 363L290 370L294 360L286 352L298 354Z', s) + line('M330 364L340 344', '#DCE4EE', 3) + oval(341, 342, 4, 4, '#FFC02E') }
      ]
    }
  ];

  const DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    '<linearGradient id="rmSh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF" stop-opacity="0.38"/><stop offset="0.45" stop-color="#FFF" stop-opacity="0"/><stop offset="1" stop-color="#3A1D08" stop-opacity="0.2"/></linearGradient>' +
    '<linearGradient id="rmWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF" stop-opacity="0.3"/><stop offset="1" stop-color="#8A4B1C" stop-opacity="0.12"/></linearGradient>' +
    '<radialGradient id="rmGlow"><stop offset="0" stop-color="#FFF3B0" stop-opacity="0.85"/><stop offset="1" stop-color="#FFF3B0" stop-opacity="0"/></radialGradient></defs></svg>';

  global.RoomArt = { ROOMS, DEFS, W: 360, H: 440 };
})(window);
