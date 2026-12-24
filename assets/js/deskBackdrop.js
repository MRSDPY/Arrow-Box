// Sewing-room backdrop behind the home and play screens on computer browsers only (body.desk, viewport.js).
//
//   DeskBackdrop.show('home' | 'game' | false) -> true when it is really on screen (desk layout and a room asked for)
//
// One still SVG, made the first time it is needed: phones, tablets and the store app never create it. Nothing here
// moves, and the animated sky behind it is stopped meanwhile (arrowGame.js syncDeskBackdrop). Soft colours and no
// dark outlines on purpose: decorations must never look like something to tap.
(function (global) {
  'use strict';

  const rep = (k, f) => Array.from({ length: k }, (_, i) => f(i)).join('');
  const box = (x, y, w, h, r, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`;
  const shade = (x, y, w, h, r) => box(x, y, w, h, r, 'url(#dkSh)');

  // standing thread spool: (x, y) = middle of its foot
  const spool = (x, y, w, h, c) => box(x - w / 2, y - h, w, h * 0.15, 4, '#E8C18E') + box(x - w * 0.4, y - h * 0.87, w * 0.8, h * 0.74, 6, c) +
    rep(4, (i) => `<path d="M${x - w * 0.4} ${y - h * (0.26 + i * 0.15)}l${w * 0.8} ${-h * 0.05}" stroke="#FFFFFF" stroke-opacity="0.3" stroke-width="3"/>`) +
    shade(x - w * 0.4, y - h * 0.87, w * 0.8, h * 0.74, 6) + box(x - w / 2, y - h * 0.15, w, h * 0.15, 4, '#D9AC74');
  const yarn = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><g fill="none" stroke="#FFFFFF" stroke-opacity="0.32" stroke-width="${r * 0.09}" stroke-linecap="round">` +
    `<path d="M${x - r * 0.8} ${y - r * 0.1}Q${x} ${y - r * 1.1} ${x + r * 0.75} ${y - r * 0.3}M${x - r * 0.85} ${y + r * 0.3}Q${x} ${y - r * 0.6} ${x + r * 0.9} ${y + r * 0.1}M${x - r * 0.6} ${y + r * 0.65}Q${x} ${y} ${x + r * 0.75} ${y + r * 0.5}"/></g>` +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#dkSh)"/>`;
  const button = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r * 0.66}" fill="none" stroke="#000000" stroke-opacity="0.12" stroke-width="2"/>` +
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => `<circle cx="${x + a * r * 0.24}" cy="${y + b * r * 0.24}" r="${r * 0.11}" fill="#7A5A3C" fill-opacity="0.6"/>`).join('');
  const jar = (x, y, w, h, cs) => box(x - w / 2, y - h, w, h, 12, '#FFFFFF" fill-opacity="0.38') +
    cs.map((c, i) => button(x - w * 0.28 + (i % 3) * w * 0.28, y - 15 - Math.floor(i / 3) * 23 - (i % 3 === 1 ? 5 : 0), 13, c)).join('') +
    box(x - w * 0.42, y - h + 12, 7, h - 28, 4, '#FFFFFF" fill-opacity="0.5') + box(x - w * 0.46, y - h - 12, w * 0.92, 16, 6, '#E8C18E');
  const cloth = (x, y, w, cs) => cs.map((c, i) => box(x + (i % 2) * 8, y - (i + 1) * 25, w - (i % 2) * 14, 24, 10, c) +
    `<path d="M${x + 16} ${y - i * 25 - 12}h${w - 40}" stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="2.5" stroke-dasharray="9 7"/>`).join('');

  const FLAGS = ['#F6A5B4', '#FBD98A', '#A9E0C6', '#C9B6F0', '#F9C49A'];
  const WALL = '<rect width="1600" height="900" fill="url(#dkWall)"/>' +
    rep(20, (i) => `<rect x="${i * 80}" width="40" height="780" fill="#FFFFFF" fill-opacity="0.16"/>`) +
    // bunting under the top edge
    '<path d="M-10 6Q400 92 810 6T1610 6" fill="none" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="5"/>' +
    '<g opacity="0.72">' + rep(20, (i) => {
      const x = i * 80 + 40, t = ((x + 10) % 820) / 820, y = 6 + 86 * 2 * t * (1 - t);
      return `<path d="M${x - 27} ${y - 1}h54l-27 50z" fill="${FLAGS[i % 5]}"/>`;
    }) + '</g>';
  const SHELF = '<g class="dk-game" opacity="0.8" transform="translate(0 -26)">' +
    spool(118, 262, 50, 74, '#F294A8') + spool(180, 262, 50, 92, '#8DBFF2') + spool(242, 262, 50, 66, '#F7D27C') +
    jar(330, 262, 84, 92, ['#F6A5B4', '#A9E0C6', '#FBD98A', '#C9B6F0', '#F9C49A', '#8DBFF2']) + yarn(430, 226, 36, '#B9A2EC') + yarn(500, 233, 29, '#8ED9BC') +
    box(70, 262, 490, 20, 7, '#E3B57C') + box(70, 276, 490, 8, 4, '#B9824A" fill-opacity="0.55') +
    box(120, 284, 18, 22, 6, '#CF9B60') + box(492, 284, 18, 22, 6, '#CF9B60') + '</g>';
  const TABLE = '<rect y="780" width="1600" height="120" fill="url(#dkWood)"/><rect y="780" width="1600" height="9" fill="#FFE3B8" fill-opacity="0.75"/>' +
    '<path d="M0 826h560M700 826h900M0 866h260M380 866h1220" stroke="#8A5527" stroke-opacity="0.2" stroke-width="3"/>' +
    '<g class="dk-game" opacity="0.88"><ellipse cx="330" cy="852" rx="290" ry="13" fill="#5B3411" fill-opacity="0.16"/>' +
    yarn(104, 762, 38, '#F294A8') + yarn(168, 756, 42, '#8DBFF2') + yarn(228, 768, 32, '#F7D27C') +
    '<path d="M54 774h220l-22 78q-2 8-10 8H86q-8 0-10-8z" fill="#D8A468"/><path d="M62 800h204M68 826h192" stroke="#A8713A" stroke-opacity="0.45" stroke-width="5" stroke-dasharray="16 8"/>' + box(46, 766, 236, 18, 9, '#E8C18E') +
    cloth(318, 856, 170, ['#A9E0C6', '#F9C49A', '#C9B6F0']) + spool(540, 856, 54, 78, '#8ED9BC') + spool(604, 856, 54, 62, '#F294A8') + '</g>';

  // home: the logo hangs on the wall and its big spools stand on the table, so only the free places get decorations
  const HOME = '<g class="dk-home"><ellipse cx="455" cy="856" rx="330" ry="16" fill="#5B3411" fill-opacity="0.2"/>' +
    '<g opacity="0.8">' + yarn(872, 838, 34, '#F294A8') + yarn(812, 846, 26, '#8DBFF2') + button(70, 868, 18, '#F7D27C') + button(118, 880, 14, '#8ED9BC') + button(948, 876, 15, '#C9B6F0') + '</g></g>';

  const SVG = '<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>' +
    '<linearGradient id="dkWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6FB4F5"/><stop offset="0.55" stop-color="#A6D3FA"/><stop offset="1" stop-color="#CBE7FD"/></linearGradient>' +
    '<linearGradient id="dkWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E2B077"/><stop offset="1" stop-color="#C08750"/></linearGradient>' +
    '<linearGradient id="dkSh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.25"/><stop offset="1" stop-color="#4A2A10" stop-opacity="0.16"/></linearGradient>' +
    '</defs>' + WALL + SHELF + TABLE + HOME + '</svg>';

  let el = null;
  global.DeskBackdrop = {
    show(room) {
      const on = !!room && document.body.classList.contains('desk');
      if (on && !el) {
        el = document.createElement('div');
        el.id = 'deskRoom';
        el.innerHTML = SVG;
        document.getElementById('skyBg').after(el);
      }
      if (el) {
        el.classList.toggle('on', on);
        el.classList.toggle('home', room === 'home');
      }
      return on;
    }
  };
})(window);
