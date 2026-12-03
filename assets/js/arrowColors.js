// Color palette inspired by Screw Jam boxes & Dot Puzzle arrows
(function (global) {
  'use strict';

  const ARROW_COLORS = [
    {
      id: 'mint',
      name: 'Mint',
      fill: '#2ED8A3',
      dark: '#179E74',
      light: '#7CF2CC',
      boxBorder: '#35E0AA',
      boxShadow: 'rgba(23, 158, 116, 0.35)',
      glow: 'rgba(46, 216, 163, 0.45)'
    },
    {
      id: 'pink',
      name: 'Pink',
      fill: '#FF4FD8',
      dark: '#C41EA0',
      light: '#FF9AE9',
      boxBorder: '#F73BD0',
      boxShadow: 'rgba(196, 30, 160, 0.35)',
      glow: 'rgba(255, 79, 216, 0.45)'
    },
    {
      id: 'purple',
      name: 'Purple',
      fill: '#7B4BFF',
      dark: '#4F24C7',
      light: '#B092FF',
      boxBorder: '#6E3BFF',
      boxShadow: 'rgba(79, 36, 199, 0.35)',
      glow: 'rgba(123, 75, 255, 0.45)'
    },
    {
      id: 'orange',
      name: 'Orange',
      fill: '#FF8A2B',
      dark: '#CC5B00',
      light: '#FFB978',
      boxBorder: '#FF7D1A',
      boxShadow: 'rgba(204, 91, 0, 0.35)',
      glow: 'rgba(255, 138, 43, 0.45)'
    },
    {
      id: 'blue',
      name: 'Blue',
      fill: '#2E9BFF',
      dark: '#0E66C2',
      light: '#7EC4FF',
      boxBorder: '#2490F5',
      boxShadow: 'rgba(14, 102, 194, 0.35)',
      glow: 'rgba(46, 155, 255, 0.45)'
    },
    {
      id: 'yellow',
      name: 'Yellow',
      fill: '#FFD028',
      dark: '#C79600',
      light: '#FFE785',
      boxBorder: '#F5C10F',
      boxShadow: 'rgba(199, 150, 0, 0.35)',
      glow: 'rgba(255, 208, 40, 0.45)'
    }
  ];

  const COLOR_BY_ID = {};
  for (const c of ARROW_COLORS) {
    COLOR_BY_ID[c.id] = c;
  }

  global.ArrowColors = {
    LIST: ARROW_COLORS,
    BY_ID: COLOR_BY_ID,
    get(id) {
      return COLOR_BY_ID[id] || ARROW_COLORS[0];
    }
  };
})(window);
