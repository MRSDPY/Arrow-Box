#!/usr/bin/env node
/*
 * Arrow Box Puzzle level generator.
 *
 *   node tools/arrowLevelGen.js            regenerate assets/Data/levels.json + levelOrder.json
 *   node tools/arrowLevelGen.js --check    only verify the current levels.json
 *
 * Every level is an object silhouette (heart, cat, rocket...) completely filled with
 * interlocking rope arrows. Colors and the holder queue are then chosen so that:
 *   - fewer holders are visible than there are colors on the board (you can't take
 *     everything; some ropes must wait in the dock),
 *   - the level is PROVEN solvable by the solver (assets/js/arrowSolver.js),
 *   - a "casual player" (always fills holders when possible, otherwise parks a random
 *     free rope) succeeds only a target fraction of the time -> that is the difficulty.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const Solver = require('../assets/js/arrowSolver.js');

const ROOT = path.join(__dirname, '..');
const LEVELS_PATH = path.join(ROOT, 'assets/Data/levels.json');
const ORDER_PATH = path.join(ROOT, 'assets/Data/levelOrder.json');
const COLORS = ['mint', 'pink', 'purple', 'orange', 'blue', 'yellow'];

// '#' = cell that is part of the object
const SHAPES = {
  Gem: ['.####.', '######', '######', '.####.', '..##..'],
  Heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
  Mushroom: ['..####..', '.######.', '########', '########', '...##...', '...##...', '..####..'],
  Fish: ['..####...#', '.######.##', '##.#######', '##########', '.######.##', '..####...#'],
  Apple: ['....##..', '...##...', '.######.', '########', '########', '########', '.######.', '..##.##.'],
  House: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#######.', '.##.#.##.', '.#######.', '.###.###.'],
  IceCream: ['..###..', '.#####.', '#######', '#######', '.#####.', '#######', '.#####.', '..###..', '..###..', '...#...'],
  Cat: ['#.......#', '##.....##', '#########', '##.###.##', '#########', '####.####', '.#######.', '..#####..'],
  Duck: ['...###...', '..#####..', '###.###..', '..#####..', '...###.##', '.#######.', '#########', '.#######.', '..#####..'],
  Rocket: ['...#...', '..###..', '..###..', '.#####.', '.##.##.', '.#####.', '.#####.', '#######', '##.#.##', '#..#..#', '...#...'],
  Bell: ['....#....', '...###...', '..#####..', '..#####..', '.#######.', '.#######.', '#########', '#########', '....#....'],
  Ghost: ['..####..', '.######.', '########', '##.##.##', '########', '########', '########', '########', '##.##.##'],
  Star: ['....#....', '...###...', '...###...', '#########', '.#######.', '..#####..', '.#######.', '.###.###.', '##.....##'],
  Cup: ['#######..', '#######..', '########.', '#######.#', '#######.#', '########.', '.#####...', '..###....', '#######..'],
  Tree: ['....#....', '...###...', '..#####..', '...###...', '..#####..', '.#######.', '..#####..', '.#######.', '#########', '...###...', '...###...'],
  Crown: ['#...#...#', '##.###.##', '#########', '#########', '##.#.#.##', '#########', '#########'],
  Butterfly: ['##.....##', '###.#.###', '#########', '#########', '.#######.', '#########', '###.#.###', '##.....##'],
  Umbrella: ['....#....', '..#####..', '.#######.', '#########', '#.#.#.#.#', '....#....', '....#....', '..#.#....', '..###....'],
  Owl: ['#.......#', '##.....##', '#########', '#..###..#', '#..###..#', '#########', '####.####', '.#######.', '..#.#.#..'],
  Robot: ['....#....', '...###...', '.#######.', '.#.###.#.', '.#######.', '.##.#.##.', '.#######.', '#########', '#.#####.#', '#.#####.#', '..##.##..'],
  Car: ['..#####...', '.##.#.##..', '##########', '##########', '##########', '.##....##.'],
  Turtle: ['...####...', '..######..', '.########.', '.#########', '.########.', '.##....##.'],
  Sailboat: ['....#....', '...##.#..', '..###.##.', '.####.###', '#####.###', '....#....', '#########', '.#######.', '..#####..'],
  Snowman: ['..###..', '..###..', '.#####.', '..###..', '.#####.', '#######', '#######', '.#####.', '#######', '#######', '.#####.'],
  Cactus: ['...###...', '...###..#', '#..###..#', '#..######', '######...', '...###...', '...###...', '.#######.', '.#######.', '..#####..'],
  Flower: ['..##.##..', '.#######.', '##.###.##', '.#######.', '..##.##..', '....#....', '##..#..##', '.##.#.##.', '..#####..', '....#....'],
  Bunny: ['.##...##.', '.##...##.', '.##...##.', '..#####..', '.#######.', '##.###.##', '#########', '####.####', '.#######.', '..#####..'],
  Anchor: ['...###...', '...#.#...', '...###...', '....#....', '.#######.', '....#....', '#...#...#', '##..#..##', '.#######.', '..#####..'],
  Castle: ['#.#.##.#.#', '##########', '##########', '.########.', '.##.##.##.', '.########.', '.########.', '.###..###.', '.###..###.'],
  Trophy: ['#########', '#.#####.#', '#.#####.#', '.#######.', '..#####..', '...###...', '....#....', '...###...', '..#####..', '..#####..'],
  // World 4 - Yarn Mountain (drawn at full size, up to 12 cells per side)
  Mitten: ['...####..', '..######.', '..######.', '..######.', '#.######.', '#.######.', '########.', '.######..', '.######..', '.######..', '.######..'],
  Beanie: ['....###....', '....###....', '..#######..', '.#########.', '###########', '###########', '###########', '###########', '###########', '###########'],
  Sock: ['..#####..', '..#####..', '..#####..', '..#####..', '..#####..', '..######.', '..#######', '.########', '#########', '########.', '.######..'],
  Sheep: ['..##.##.##..', '.##########.', '############', '############', '############', '############', '.##########.', '..##....##..', '..##....##..'],
  Mountain: ['.....##.....', '....####....', '...######...', '..########..', '..#########.', '.###########', '############', '############', '############'],
  Scarf: ['.##########.', '############', '.##########.', '...###.###..', '...###.###..', '...###..###.', '...###..###.', '...###..###.', '...###..###.'],
  Teapot: ['.....##.....', '....####....', '..########..', '###########.', '#.##########', '#.#########.', '###########.', '..########..', '...######...'],
  Sweater: ['...##..##...', '..########..', '.##########.', '############', '##.######.##', '##.######.##', '##.######.##', '##.######.##', '...######...', '...######...'],
  Bear: ['.##.....##.', '###.....###', '.#########.', '###########', '###########', '##.#####.##', '###########', '###########', '.#########.', '..#######..'],
  // World 9 - Tapestry Sky
  Cloud: ['...###.###..', '..########..', '.##########.', '############', '############', '.##########.', '..########..'],
  Kite: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#######.', '..#####..', '...###...', '....#....', '....#....', '...##....', '....##...'],
  Sun: ['.....#.....', '.....#.....', '...#####...', '..#######..', '..#######..', '###########', '..#######..', '..#######..', '...#####...', '.....#.....', '.....#.....'],
  Bird: ['.......###..', '#.....####..', '##...######.', '.##########.', '..#########.', '...#######..', '....####....', '.....##.....'],
  Moon: ['...#####..', '.######...', '.#####....', '#####.....', '#####.....', '#####.....', '#####.....', '.#####....', '.######...', '...#####..'],
  Airplane: ['.....##.....', '.....##.....', '....####....', '############', '############', '....####....', '.....##.....', '...######...', '.....##.....'],
  RainbowArc: ['...######...', '.##########.', '############', '####....####', '###......###', '###......###', '###......###', '###......###'],
  Parachute: ['...#####...', '.#########.', '###########', '###########', '#.#.#.#.#.#', '..#.#.#.#..', '..#.#.#.#..', '..#######..', '...#####...', '...#####...'],
  Comet: ['.......###..', '......#####.', '.....#######', '....########', '...#######..', '..######....', '.#####......', '####........', '###.........'],
  Planet: ['....####....', '...######...', '############', '############', '..########..', '############', '############', '...######...', '....####....'],
  // World 8 - Silk Garden
  Tulip: ['.#..#..#.', '.##.#.##.', '.#######.', '.#######.', '..#####..', '....#....', '##..#..##', '.##.#.##.', '..#####..', '....#....', '...###...'],
  Pear: ['.....#.....', '....##.....', '....###....', '...#####...', '...#####...', '..#######..', '.#########.', '###########', '###########', '.#########.', '..#######..'],
  Bee: ['...##.##...', '...##.##...', '..#######..', '.#########.', '###########', '.#########.', '..#######..'],
  Ladybug: ['....###....', '...#####...', '.#########.', '###########', '###########', '###########', '###########', '.#########.', '..#######..', '....###....'],
  Sunflower: ['...#.#.#...', '.#.#####.#.', '.#########.', '###########', '.#########.', '###########', '.#########.', '.#.#####.#.', '...#.#.#...', '.....#.....', '..####.....', '....##.....'],
  Leaf: ['......####.', '....######.', '...#######.', '..########.', '.#########.', '.########..', '.#######...', '.######....', '.#####.....', '##.........', '#..........'],
  Snail: ['....####....', '...######...', '..########..', '..########..', '..########.#', '..########.#', '.###########', '############', '###########.'],
  Birdhouse: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#######.', '.##...##.', '.##...##.', '.#######.', '.#######.', '....#....', '....#....'],
  WateringCan: ['..######....', '..#....#....', '..######...#', '.########.##', '.##########.', '.#########..', '.#########..', '.#########..', '..#######...'],
  Rose: ['..#####..', '.#######.', '#########', '#########', '.#######.', '..#####..', '....#....', '.##.#....', '..###....', '....#.##.', '....###..'],
  // World 7 - Ribbon Railway
  Suitcase: ['...#####...', '...#...#...', '###########', '###########', '###########', '###########', '###########', '###########', '.#.......#.'],
  TopHat: ['..#######..', '..#######..', '..#######..', '..#######..', '..#######..', '..#######..', '..#######..', '###########', '###########'],
  Clock: ['...#####...', '..#######..', '.#########.', '###########', '###########', '###########', '###########', '###########', '.#########.', '..#######..', '...#####...'],
  Lantern: ['...###...', '...#.#...', '..#####..', '.#######.', '.#.###.#.', '.#.###.#.', '.#.###.#.', '.#.###.#.', '.#######.', '..#####..', '.#######.'],
  Bridge: ['############', '############', '##..####..##', '#....##....#', '#....##....#', '#....##....#', '##..####..##'],
  Envelope: ['############', '############', '############', '############', '############', '############', '############', '############'],
  Camera: ['..###.......', '############', '############', '#####..#####', '####....####', '####....####', '#####..#####', '############'],
  Balloon: ['..#####..', '.#######.', '#########', '#########', '#########', '.#######.', '..#####..', '...#.#...', '...#.#...', '..#####..', '..#####..'],
  Signal: ['.#####.', '.#####.', '.#####.', '.#####.', '.#####.', '.#####.', '.#####.', '...#...', '...#...', '...#...', '..###..', '.#####.'],
  Train: ['.##.........', '.##....####.', '#####..#..#.', '###########.', '############', '############', '.##.##..##..', '.##.##..##..'],
  // World 6 - Velvet Castle
  Shield: ['##########', '##########', '##########', '##########', '##########', '.########.', '.########.', '..######..', '...####...', '....##....'],
  Key: ['..######..', '.########.', '.##....##.', '.##....##.', '.########.', '..######..', '....##....', '....##....', '....####..', '....##....', '....###...', '....##....'],
  Potion: ['...###...', '...###...', '...###...', '..#####..', '.#######.', '#########', '#########', '#########', '#########', '.#######.', '..#####..'],
  Helmet: ['...####...', '..######..', '.########.', '##########', '##########', '#........#', '##########', '##.####.##', '##########', '.########.'],
  Tower: ['#.#.#.#.#', '#########', '.#######.', '.#######.', '.###.###.', '.###.###.', '.#######.', '.#######.', '.#######.', '.#######.', '.##...##.', '#########'],
  Ring: ['....###....', '...#####...', '....###....', '..#######..', '.##.....##.', '##.......##', '##.......##', '##.......##', '.##.....##.', '..#######..'],
  Throne: ['.#.####.#.', '.########.', '.########.', '.########.', '.########.', '##########', '##########', '##########', '.##....##.', '.##....##.', '.##....##.', '###....###'],
  Sword: ['....#....', '...###...', '...###...', '...###...', '...###...', '...###...', '...###...', '#########', '.#######.', '...###...', '...###...', '..#####..'],
  Unicorn: ['........#..', '.......##..', '..#..####..', '..########.', '.#########.', '###.######.', '##########.', '##..######.', '....######.', '....#######', '...########'],
  Dragon: ['.........##.', '........####', '..#.#...###.', '.#####..###.', '##########..', '.#########..', '..########..', '..##..##....', '..##..##....'],
  // World 5 - Lace Lagoon
  Shell: ['....###....', '..#######..', '.#########.', '###########', '###########', '###########', '.#########.', '..#######..', '...#####...', '....###....'],
  Starfish: ['.....#.....', '....###....', '....###....', '###########', '.#########.', '..#######..', '..#######..', '.####.####.', '.###...###.', '##.......##'],
  Crab: ['.##......##.', '###......###', '.##..##..##.', '..########..', '.##########.', '############', '.##########.', '.#.#....#.#.'],
  Seahorse: ['...###..', '..#####.', '###.###.', '....####', '...####.', '..####..', '..#####.', '...####.', '....###.', '.....##.', '...###..', '...##...'],
  Whale: ['...##.......', '....#.......', '.######...##', '########.##.', '#.#########.', '##########..', '.#########..', '..######....'],
  Jellyfish: ['...#####...', '.#########.', '###########', '###########', '###########', '.#.#.#.#.#.', '.#.#.#.#.#.', '.#.#.#.#.#.', '...#...#...'],
  Lighthouse: ['....#....', '...###...', '..#####..', '...###...', '...###...', '..#####..', '..#####..', '..#####..', '..#####..', '.#######.', '#########', '#########'],
  Dolphin: ['.....##.....', '....###.....', '.#########..', '###########.', '.##########.', '...########.', '.......####.', '........####', '.......##..#'],
  Octopus: ['...######...', '..########..', '.##########.', '.##.####.##.', '.##########.', '.##########.', '############', '#.##.##.##.#', '#.#..#..#..#', '##........##'],
  Chest: ['.#########.', '###########', '###########', '#####.#####', '###########', '###########', '###########', '###########', '.#########.'],
  YarnBall: ['...#####...', '..#######..', '.#########.', '###########', '###########', '###########', '###########', '###########', '.#########.', '..#######.#', '...#####.##']
};

// Picture colors revealed when the level is cleared. '#' = main color; letters come
// from ACCENTS overlays (same grid, only letters matter) and pick a second/third color.
const ART = {
  Gem: { '#': '#3FC6E0' },
  Heart: { '#': '#FF4D6D' },
  Mushroom: { '#': '#E8453C', a: '#F6E7CB', b: '#FFFFFF' },
  Fish: { '#': '#FF9F1C', a: '#FFD166' },
  Apple: { '#': '#E63946', a: '#52B788', b: '#8D5524' },
  House: { '#': '#F4D58D', a: '#D1495B', b: '#8D5524' },
  IceCream: { '#': '#FF8FB1', a: '#E3A857', b: '#E63946' },
  Cat: { '#': '#F4A259', a: '#FF8FA3' },
  Duck: { '#': '#FFC93C', a: '#FF7F11' },
  Rocket: { '#': '#7E97BA', a: '#FF7F11', b: '#E63946' },
  Bell: { '#': '#F7B32B', a: '#B5651D' },
  Ghost: { '#': '#B8C0FF' },
  Star: { '#': '#FFC21A' },
  Cup: { '#': '#4FB3D9', a: '#A1887F' },
  Tree: { '#': '#2DBE6C', a: '#8D5524', b: '#FFD23F' },
  Crown: { '#': '#F9C80E', a: '#E63946' },
  Butterfly: { '#': '#C77DFF', a: '#5A189A' },
  Umbrella: { '#': '#EF476F', a: '#8D5524' },
  Owl: { '#': '#B5835A', a: '#FFB703' },
  Robot: { '#': '#7E97BA', a: '#E63946' },
  Car: { '#': '#E63946', a: '#3D405B' },
  Turtle: { '#': '#52B788', a: '#95D5B2' },
  Sailboat: { '#': '#F1FAEE', a: '#8D5524', b: '#4895EF' },
  Snowman: { '#': '#DDEEFF', a: '#3D405B', b: '#FF7F11' },
  Cactus: { '#': '#40A060', a: '#D9824B' },
  Flower: { '#': '#FF70A6', a: '#52B788', b: '#FFD23F' },
  Bunny: { '#': '#F49CBB', a: '#FFFFFF' },
  Anchor: { '#': '#3D5A80' },
  Castle: { '#': '#B08968', a: '#E63946' },
  Trophy: { '#': '#F4C430', a: '#8D5524' },
  Mitten: { '#': '#E63946', a: '#E4EEF9' },
  Beanie: { '#': '#4895EF', a: '#E4EEF9', b: '#1D5FA8' },
  Sock: { '#': '#8E7DBE', a: '#E4EEF9', b: '#5B4A8A' },
  Sheep: { '#': '#F5F1E6', a: '#3D3530' },
  Mountain: { '#': '#7D8FA8', a: '#E4EEF9' },
  Scarf: { '#': '#FF8A3D', a: '#FFD23F' },
  Teapot: { '#': '#5BC0BE', a: '#3A8D8B', b: '#F4C430' },
  Sweater: { '#': '#2EC98F', a: '#14805A' },
  Bear: { '#': '#9C6B43', a: '#E3B98D', b: '#3D2A1C' },
  YarnBall: { '#': '#C77DFF', a: '#9D4EDD' },
  Shell: { '#': '#FFB4A2', a: '#E5989B', b: '#F4C3A8' },
  Starfish: { '#': '#FF8A3D', a: '#FFD166' },
  Crab: { '#': '#E63946', a: '#3D2A1C' },
  Seahorse: { '#': '#F4A259', a: '#E76F51' },
  Whale: { '#': '#4A7BD0', a: '#BFD7FF', b: '#9AD1FF' },
  Jellyfish: { '#': '#C77DFF', a: '#F1C0FF' },
  Lighthouse: { '#': '#E63946', a: '#E4EEF9', b: '#FFD23F' },
  Dolphin: { '#': '#5FA8D3', a: '#D6ECFA' },
  Octopus: { '#': '#FF70A6', a: '#3D2A1C' },
  Chest: { '#': '#A0522D', a: '#F4C430' },
  Shield: { '#': '#4A6FD0', a: '#F4C430' },
  Key: { '#': '#F4C430', a: '#C98F00' },
  Potion: { '#': '#BDE0FE', a: '#FF70A6', b: '#8D5524' },
  Helmet: { '#': '#9AA6B8', a: '#E63946' },
  Tower: { '#': '#B08968', a: '#7F5539' },
  Ring: { '#': '#F4C430', a: '#3FC6E0' },
  Throne: { '#': '#F4C430', a: '#C2253F' },
  Sword: { '#': '#8D5524', a: '#C9D3E0', b: '#F4C430' },
  Unicorn: { '#': '#E6DDF5', a: '#FF8FB1', b: '#F4C430' },
  Dragon: { '#': '#52B788', a: '#2D6A4F', b: '#FFD166' },
  Suitcase: { '#': '#C76B4A', a: '#8D5524' },
  TopHat: { '#': '#3D405B', a: '#E63946' },
  Clock: { '#': '#F9E2AF', a: '#3D2A1C', b: '#E63946' },
  Lantern: { '#': '#7F3B2B', a: '#FFD23F' },
  Bridge: { '#': '#C76B4A', a: '#8D5524' },
  Envelope: { '#': '#F4D58D', a: '#C98F00', b: '#E63946' },
  Camera: { '#': '#5C677D', a: '#FFD23F' },
  Balloon: { '#': '#FF70A6', a: '#FFD23F', b: '#8D5524' },
  Signal: { '#': '#3D405B', a: '#E63946', b: '#2EC98F' },
  Train: { '#': '#E63946', a: '#3D2A1C', b: '#7E97BA' },
  Tulip: { '#': '#FF4D6D', a: '#52B788' },
  Pear: { '#': '#A7C957', b: '#8D5524' },
  Bee: { '#': '#FFC93C', a: '#3D2A1C', b: '#D6ECFA' },
  Ladybug: { '#': '#E63946', a: '#2B2B2B' },
  Sunflower: { '#': '#FFD23F', a: '#8D5524', b: '#52B788' },
  Leaf: { '#': '#52B788', a: '#2D6A4F' },
  Snail: { '#': '#E3A857', a: '#B5651D', b: '#C9D3E0' },
  Birdhouse: { '#': '#D9A066', a: '#C2253F' },
  WateringCan: { '#': '#4895EF', a: '#1D5FA8' },
  Rose: { '#': '#E63946', a: '#A4161A', b: '#52B788' },
  Cloud: { '#': '#E4EEF9', a: '#B8C9E0' },
  Kite: { '#': '#FF70A6', a: '#FFD23F', b: '#4895EF' },
  Sun: { '#': '#FFC21A', a: '#FF9F1C' },
  Bird: { '#': '#4895EF', a: '#1D5FA8', b: '#FFB703' },
  Moon: { '#': '#FFD23F', a: '#E0A100' },
  Airplane: { '#': '#E63946', a: '#F1FAEE' },
  RainbowArc: { '#': '#E63946', a: '#FFB703', b: '#4895EF' },
  Parachute: { '#': '#FF8A3D', a: '#FFD23F', b: '#8D5524' },
  Comet: { '#': '#9AD1FF', a: '#FFD23F' },
  Planet: { '#': '#E3A857', a: '#C77DFF' }
};
// Overlay rows (by row index) that recolor cells of a shape
const ACCENTS = {
  Mushroom: { 1: '..b..b..', 2: '.b....b.', 4: '...aa...', 5: '...aa...', 6: '..aaaa..' },
  Fish: { 0: '.........a', 1: '........aa', 2: '.........a', 3: '.........a', 4: '........aa', 5: '.........a' },
  Apple: { 0: '....aa..', 1: '...bb...' },
  House: { 0: '....a....', 1: '...aaa...', 2: '..aaaaa..', 3: '.aaaaaaa.', 8: '.bbb.bbb.' },
  IceCream: { 0: '..bbb..', 7: '..aaa..', 8: '..aaa..', 9: '...a...' },
  Cat: { 5: '....a....' },
  Duck: { 2: 'aa.......' },
  Rocket: { 0: '...b...', 8: 'bb.....', 9: 'a..a..a', 10: '...a...' },
  Bell: { 8: '....a....' },
  Cup: { 8: 'aaaaaaa..' },
  Tree: { 0: '....b....', 9: '...aaa...', 10: '...aaa...' },
  Crown: { 4: '...a.a...' },
  Butterfly: { 1: '....a....', 2: '....a....', 3: '....a....', 4: '....a....', 5: '....a....', 6: '....a....' },
  Umbrella: { 5: '....a....', 6: '....a....', 7: '..a.a....', 8: '..aaa....' },
  Owl: { 6: '....a....' },
  Robot: { 0: '....a....' },
  Car: { 5: '.aa....aa.' },
  Turtle: { 3: '.........a', 5: '.aa....aa.' },
  Sailboat: { 6: 'aaaaaaaaa', 7: 'aaaaaaaaa', 8: 'aaaaaaaaa', 1: '......b..', 2: '......bb.', 3: '......bbb', 4: '......bbb' },
  Snowman: { 0: 'aaaaaaa', 1: 'aaaaaaa', 3: '...b...' },
  Cactus: { 7: 'aaaaaaaaa', 8: 'aaaaaaaaa', 9: 'aaaaaaaaa' },
  Flower: { 2: '...bbb...', 5: '....a....', 6: 'aa..a..aa', 7: '.aa.a.aa.', 8: '..aaaaa..', 9: '....a....' },
  Bunny: { 1: '.a.....a.', 2: '.a.....a.' },
  Castle: { 0: 'a.a.aa.a.a' },
  Trophy: { 7: '...aaa...', 8: '..aaaaa..', 9: '..aaaaa..' },
  Mitten: { 9: '.aaaaaa..', 10: '.aaaaaa..' },
  Beanie: { 0: '....aaa....', 1: '....aaa....', 8: 'bbbbbbbbbbb', 9: 'bbbbbbbbbbb' },
  Sock: { 0: '..aaaaa..', 1: '..aaaaa..', 8: 'bb.......', 9: 'bb.......', 10: '.b.......' },
  Sheep: { 2: 'aaa.........', 3: 'aaa.........', 4: 'aa..........', 7: '..aa....aa..', 8: '..aa....aa..' },
  Mountain: { 0: '.....aa.....', 1: '....aaaa....', 2: '...a.aa.a...' },
  Scarf: { 1: 'a.a.a.a.a.a.', 5: '...aaa..aaa.', 8: '...aaa..aaa.' },
  Teapot: { 0: '.....bb.....', 1: '....bbbb....', 3: 'aa..........', 4: 'a.........aa', 5: 'a.........a.', 6: 'aa..........' },
  Sweater: { 0: '...aa..aa...', 7: 'aa.......aa.', 9: '...aaaaaa...' },
  Bear: { 0: '.aa.....aa.', 6: '....aaa....', 7: '....aba....', 8: '.....a.....' },
  YarnBall: { 2: '....a......', 3: '...a....a..', 4: '..a....a...', 5: '.a....a....', 6: 'a....a.....', 7: '....a......', 9: '..........a', 10: '........aa.' },
  Shell: { 1: '...a.a.a...', 2: '..a.a.a.a..', 3: '.a.a.a.a.a.', 4: '.a.a.a.a.a.', 5: '.a.a.a.a.a.', 6: '..a.a.a.a..', 8: '...bbbbb...', 9: '....bbb....' },
  Starfish: { 3: '.....a.....', 4: '....a.a....', 5: '...a.a.a...', 6: '....a.a....' },
  Crab: { 2: '.....aa.....' },
  Seahorse: { 3: '.......a', 4: '......a.', 6: '......a.', 7: '......a.' },
  Whale: { 0: '...bb.......', 1: '....b.......', 6: '.aaaaaaaaa..', 7: '..aaaaaa....' },
  Jellyfish: { 0: '...aaaaa...', 1: '.aa.....aa.', 4: 'a.a.a.a.a.a' },
  Lighthouse: { 1: '...bbb...', 2: '..bbbbb..', 4: '...aaa...', 7: '..aaaaa..', 10: 'aaaaaaaaa' },
  Dolphin: { 4: '.aaaaaa.....', 5: '...aaaa.....' },
  Octopus: { 3: '...a....a...' },
  Chest: { 1: 'aaaaaaaaaaa', 3: '....a.a....', 4: '.....a.....', 8: '.aaaaaaaaa.' },
  Shield: { 0: '....aa....', 1: '....aa....', 2: '....aa....', 3: 'aaaaaaaaaa', 4: '....aa....', 5: '....aa....', 6: '....aa....', 7: '....aa....', 8: '....aa....' },
  Key: { 8: '......aa..', 10: '......a...' },
  Potion: { 0: '...bbb...', 1: '...bbb...', 6: 'aaaaaaaaa', 7: 'aaaaaaaaa', 8: 'aaaaaaaaa', 9: '.aaaaaaa.', 10: '..aaaaa..' },
  Helmet: { 0: '...aaaa...' },
  Tower: { 11: 'aaaaaaaaa', 10: '.aa...aa.' },
  Ring: { 0: '....aaa....', 1: '...aaaaa...', 2: '....aaa....' },
  Throne: { 1: '..aaaaaa..', 2: '..aaaaaa..', 3: '..aaaaaa..', 4: '..aaaaaa..', 6: '.aaaaaaaa.' },
  Sword: { 0: '....a....', 1: '...aaa...', 2: '...aaa...', 3: '...aaa...', 4: '...aaa...', 5: '...aaa...', 6: '...aaa...', 7: 'bbbbbbbbb', 8: '.bbbbbbb.', 11: '..bbbbb..' },
  Unicorn: { 0: '........b..', 1: '.......bb..', 3: '.........a.', 4: '.........a.', 5: '.........a.', 6: '.........a.', 7: '.........a.', 8: '.........a.', 9: '.........aa', 10: '.........aa' },
  Dragon: { 2: '..a.a.......', 3: '.aaaaa......', 6: '..bbbbbbbb..' },
  Suitcase: { 2: '...a...a...', 3: '...a...a...', 4: '...a...a...', 5: '...a...a...', 6: '...a...a...', 7: '...a...a...' },
  TopHat: { 6: '..aaaaaaa..' },
  Clock: { 1: '.....b.....', 2: '.....a.....', 3: '.....a.....', 4: '.....a.....', 5: '.b...aaaab.', 9: '.....b.....' },
  Lantern: { 4: '...aaa...', 5: '...aaa...', 6: '...aaa...', 7: '...aaa...' },
  Bridge: { 0: 'aaaaaaaaaaaa' },
  Envelope: { 0: 'a..........a', 1: '.a........a.', 2: '..a......a..', 3: '...a....a...', 4: '....abba....', 5: '.....aa.....' },
  Camera: { 0: '..aaa.......' },
  Balloon: { 0: '..a.a.a..', 1: '.a.a.a.a.', 2: 'a.a.a.a.a', 3: 'a.a.a.a.a', 4: 'a.a.a.a.a', 5: '.a.a.a.a.', 6: '..a.a.a..', 9: '..bbbbb..', 10: '..bbbbb..' },
  Signal: { 1: '..aaa..', 2: '..aaa..', 4: '..bbb..', 5: '..bbb..' },
  Train: { 0: '.bb.........', 1: '.bb.........', 6: '.aa.aa..aa..', 7: '.aa.aa..aa..' },
  Tulip: { 5: '....a....', 6: 'aa..a..aa', 7: '.aa.a.aa.', 8: '..aaaaa..', 9: '....a....', 10: '...aaa...' },
  Pear: { 0: '.....b.....', 1: '....bb.....' },
  Bee: { 0: '...bb.bb...', 1: '...bb.bb...', 2: '....a.a....', 3: '....a.a.a..', 4: '....a.a.a..', 5: '....a.a.a..', 6: '....a.a....' },
  Ladybug: { 0: '....aaa....', 1: '...aaaaa...', 2: '.....a.....', 3: '..a..a..a..', 4: '.....a.....', 5: '....aaa....', 6: '.....a.....', 7: '...a.a.a...', 8: '.....a.....' },
  Sunflower: { 3: '...aaaaa...', 4: '..aaaaaaa..', 5: '...aaaaa...', 9: '.....b.....', 10: '..bbbb.....', 11: '....bb.....' },
  Leaf: { 1: '........a..', 2: '.......a...', 3: '......a....', 4: '.....a.....', 5: '....a......', 6: '...a.......', 7: '..a........', 8: '.a.........', 9: 'aa.........', 10: 'a..........' },
  Snail: { 1: '...aaaaaa...', 2: '..a......a..', 3: '..a..aa..a..', 4: '..a.a..a.a.b', 5: '..a..aaa.a.b', 6: '.bbbbbbbbbbb', 7: 'bbbbbbbbbbbb', 8: 'bbbbbbbbbbb.' },
  Birdhouse: { 0: '....a....', 1: '...aaa...', 2: '..aaaaa..', 3: '.aaaaaaa.', 4: 'aaaaaaaaa' },
  WateringCan: { 2: '...........a', 3: '..........aa' },
  Rose: { 1: '..aaaa...', 2: '.a....a..', 3: '..a..a...', 6: '....b....', 7: '.bb.b....', 8: '..bbb....', 9: '....b.bb.', 10: '....bbb..' },
  Cloud: { 5: '.aaaaaaaaaa.', 6: '..aaaaaaaa..' },
  Kite: { 4: 'aaaaaaaaa', 1: '....a....', 2: '....a....', 3: '....a....', 5: '....a....', 6: '....a....', 7: '....a....', 10: '...bb....', 11: '....bb...' },
  Sun: { 0: '.....a.....', 1: '.....a.....', 5: 'aa.......aa', 9: '.....a.....', 10: '.....a.....' },
  Bird: { 2: '..........b.', 3: '...aaaa...b.', 4: '...aaaa.....' },
  Moon: { 3: '.a........', 5: '..a.......', 7: '..a.......' },
  Airplane: { 3: '.aa......aa.', 4: '.aa......aa.' },
  RainbowArc: { 1: '..aaaaaaaa..', 2: '.abbbbbbbba.', 3: '..ab....ba..', 4: '..b......b..', 5: '..b......b..', 6: '..b......b..', 7: '..b......b..' },
  Parachute: { 1: '..a.a.a.a..', 2: '.a.a.a.a.a.', 3: '.a.a.a.a.a.', 7: '..bbbbbbb..', 8: '...bbbbb...', 9: '...bbbbb...' },
  Comet: { 0: '.......aaa..', 1: '......aaaaa.', 2: '.......aaaaa', 3: '........aaaa' },
  Planet: { 2: 'aaa......aaa', 3: 'aa........aa', 5: 'aa........aa', 6: 'aaa......aaa' }
};

// Difficulty curve. rate = target success fraction of the casual player.
// k = colors, A = visible holders, len = rope length range, hidden = share of "?" ropes,
// tag = banner label ('hard' | 'super'). Each world of 10 follows the same wave:
//   1 intro (easy, shows the world's new idea) · 2-4 ramp · 5 HARD · 6 breather · 7-9 ramp · 10 SUPER HARD boss
// and the baseline creeps down slowly across worlds (phase 1 = 100 levels, ~85% -> ~50%).
const PLAN = [
  // World 1 - Sewing Basket: the basics, 2 -> 4 colors, third holder at L7
  { shape: 'Gem', k: 2, A: 2, len: [2, 3], rate: [0.97, 1] },
  { shape: 'Heart', k: 3, A: 2, len: [2, 3], rate: [0.93, 1] },
  { shape: 'Mushroom', k: 3, A: 2, len: [2, 3], rate: [0.86, 0.97] },
  { shape: 'Fish', k: 3, A: 2, len: [2, 3], rate: [0.82, 0.94] },
  { shape: 'Apple', k: 4, A: 2, len: [2, 3], rate: [0.62, 0.78], tag: 'hard' },
  { shape: 'House', k: 3, A: 2, len: [2, 3], rate: [0.86, 0.97] },
  { shape: 'IceCream', k: 4, A: 3, len: [2, 3], rate: [0.78, 0.9] },
  { shape: 'Cat', k: 4, A: 2, len: [2, 3], rate: [0.72, 0.86] },
  { shape: 'Duck', k: 4, A: 2, len: [2, 3], rate: [0.68, 0.82] },
  { shape: 'Rocket', k: 5, A: 3, len: [2, 3], rate: [0.45, 0.62], tag: 'super' },
  // World 2 - Button Box: mystery "?" ropes (intro at L11)
  { shape: 'Bell', k: 4, A: 3, len: [2, 3], rate: [0.88, 0.98], hidden: 0.15 },
  { shape: 'Ghost', k: 4, A: 2, len: [2, 3], rate: [0.8, 0.92], hidden: 0.2 },
  { shape: 'Star', k: 5, A: 3, len: [2, 3], rate: [0.8, 0.92], rainbow: 1 },  // rainbow thread intro
  { shape: 'Cup', k: 4, A: 2, len: [2, 3], rate: [0.7, 0.84] },
  { shape: 'Tree', k: 5, A: 3, len: [2, 3], rate: [0.52, 0.68], hidden: 0.25, rainbow: 1, tag: 'hard' },
  { shape: 'Crown', k: 4, A: 2, len: [2, 3], rate: [0.82, 0.94] },
  { shape: 'Butterfly', k: 5, A: 2, len: [2, 3], rate: [0.66, 0.8], hidden: 0.25, rainbow: 1 },
  { shape: 'Umbrella', k: 5, A: 3, len: [2, 3], rate: [0.62, 0.76] },
  { shape: 'Owl', k: 5, A: 2, len: [2, 3], rate: [0.58, 0.72], hidden: 0.3, rainbow: 1 },
  { shape: 'Robot', k: 5, A: 3, len: [2, 3], rate: [0.38, 0.55], hidden: 0.3, rainbow: 2, tag: 'super' },
  // World 3 - Quilt Meadow: long bendy ropes (intro at L21), mixed with "?" and rainbow
  { shape: 'Car', k: 3, A: 2, scale: 1.4, len: [3, 5], rate: [0.84, 0.96] },
  { shape: 'Turtle', k: 4, A: 2, scale: 1.4, len: [3, 5], rate: [0.72, 0.86] },
  { shape: 'Sailboat', k: 4, A: 3, scale: 1.4, len: [3, 5], rate: [0.66, 0.8], hidden: 0.2 },
  { shape: 'Snowman', k: 4, A: 2, scale: 1.4, len: [3, 5], rate: [0.6, 0.75], rainbow: 1 },
  { shape: 'Cactus', k: 5, A: 3, scale: 1.4, len: [3, 5], rate: [0.48, 0.64], hidden: 0.3, tag: 'hard' },
  { shape: 'Flower', k: 4, A: 3, scale: 1.4, len: [3, 5], rate: [0.82, 0.94], rainbow: 1 },
  { shape: 'Bunny', k: 5, A: 3, scale: 1.4, len: [3, 6], rate: [0.62, 0.76], hidden: 0.3 },
  { shape: 'Anchor', k: 4, A: 2, scale: 1.4, len: [3, 5], rate: [0.58, 0.72], rainbow: 1 },
  { shape: 'Castle', k: 5, A: 3, scale: 1.4, len: [3, 6], rate: [0.52, 0.68], hidden: 0.35 },
  { shape: 'Trophy', k: 5, A: 3, scale: 1.4, len: [3, 6], rate: [0.32, 0.48], hidden: 0.25, rainbow: 1, tag: 'super' },
  // World 4 - Yarn Mountain: stuck buttons (intro at L31), mixed with everything so far
  { shape: 'Mitten', k: 3, A: 2, len: [2, 4], rate: [0.86, 0.97], buttons: 1 },
  { shape: 'Beanie', k: 4, A: 2, len: [2, 4], rate: [0.76, 0.9], buttons: 2 },
  { shape: 'Sock', k: 4, A: 2, len: [2, 4], rate: [0.7, 0.84], buttons: 2, hidden: 0.2 },
  { shape: 'Sheep', k: 4, A: 3, len: [2, 5], rate: [0.64, 0.78], buttons: 3, rainbow: 1 },
  { shape: 'Mountain', k: 5, A: 3, len: [2, 5], rate: [0.45, 0.6], buttons: 3, hidden: 0.25, tag: 'hard' },
  { shape: 'Scarf', k: 4, A: 2, len: [2, 4], rate: [0.8, 0.92], buttons: 2 },
  { shape: 'Teapot', k: 5, A: 3, len: [2, 5], rate: [0.6, 0.74], buttons: 3, rainbow: 1 },
  { shape: 'Sweater', k: 5, A: 2, len: [2, 5], rate: [0.56, 0.7], buttons: 3, hidden: 0.3 },
  { shape: 'Bear', k: 5, A: 3, len: [2, 5], rate: [0.5, 0.65], buttons: 4, hidden: 0.25, rainbow: 1 },
  { shape: 'YarnBall', k: 6, A: 3, len: [3, 5], rate: [0.28, 0.44], buttons: 4, hidden: 0.3, tag: 'super' },
  // World 5 - Lace Lagoon: locked holders (intro at L41) + Magnet booster
  { shape: 'Shell', k: 3, A: 2, len: [2, 4], rate: [0.86, 0.97], locks: 1, lockN: [3, 4], lockAt: [1] }, // lock visible from the start
  { shape: 'Starfish', k: 4, A: 2, len: [2, 4], rate: [0.76, 0.9], locks: 1, lockN: [4, 6] },
  { shape: 'Crab', k: 4, A: 3, len: [2, 4], rate: [0.7, 0.84], locks: 2, lockN: [3, 6], hidden: 0.2 },
  { shape: 'Seahorse', k: 4, A: 2, len: [2, 4], rate: [0.64, 0.78], locks: 1, lockN: [4, 7], buttons: 1, rainbow: 1 },
  { shape: 'Whale', k: 5, A: 3, len: [2, 5], rate: [0.45, 0.6], locks: 2, lockN: [4, 7], hidden: 0.25, tag: 'hard' },
  { shape: 'Jellyfish', k: 4, A: 3, len: [2, 4], rate: [0.8, 0.92], locks: 1, lockN: [3, 5] },
  { shape: 'Lighthouse', k: 5, A: 3, len: [2, 4], rate: [0.6, 0.74], locks: 2, lockN: [4, 7], buttons: 2 },
  { shape: 'Dolphin', k: 5, A: 2, len: [2, 5], rate: [0.56, 0.7], locks: 2, lockN: [4, 7], hidden: 0.25, rainbow: 1 },
  { shape: 'Octopus', k: 5, A: 3, len: [2, 5], rate: [0.5, 0.65], locks: 2, lockN: [5, 8], buttons: 2, hidden: 0.25 },
  { shape: 'Chest', k: 6, A: 3, len: [2, 5], rate: [0.26, 0.42], locks: 3, lockN: [4, 8], hidden: 0.3, rainbow: 1, tag: 'super' },
  // World 6 - Velvet Castle: stitched pairs (intro at L51), mixed with everything so far
  { shape: 'Shield', k: 3, A: 2, len: [2, 4], rate: [0.86, 0.97], pairs: 1 },
  { shape: 'Key', k: 4, A: 2, len: [2, 4], rate: [0.76, 0.9], pairs: 2 },
  { shape: 'Potion', k: 4, A: 3, len: [2, 4], rate: [0.7, 0.84], pairs: 2, hidden: 0.2 },
  { shape: 'Helmet', k: 4, A: 2, len: [2, 4], rate: [0.64, 0.78], pairs: 2, locks: 1, lockN: [4, 6] },
  { shape: 'Tower', k: 5, A: 3, len: [2, 5], rate: [0.45, 0.6], pairs: 3, buttons: 1, hidden: 0.25, tag: 'hard' },
  { shape: 'Ring', k: 4, A: 3, len: [2, 4], rate: [0.8, 0.92], pairs: 1, rainbow: 1 },
  { shape: 'Throne', k: 5, A: 3, len: [2, 5], rate: [0.6, 0.74], pairs: 2, locks: 1, lockN: [4, 7], hidden: 0.2 },
  { shape: 'Sword', k: 5, A: 2, len: [2, 5], rate: [0.56, 0.7], pairs: 3, rainbow: 1 },
  { shape: 'Unicorn', k: 5, A: 3, len: [2, 5], rate: [0.5, 0.65], pairs: 3, buttons: 2, hidden: 0.25 },
  { shape: 'Dragon', k: 6, A: 3, len: [2, 5], rate: [0.26, 0.42], pairs: 3, locks: 2, lockN: [4, 8], hidden: 0.25, rainbow: 1, tag: 'super' },
  // World 7 - Ribbon Railway: pulleys (intro at L61), mixed with everything so far
  { shape: 'Suitcase', k: 3, A: 2, len: [2, 4], rate: [0.86, 0.97], pulleys: 1 },
  { shape: 'TopHat', k: 4, A: 2, len: [2, 4], rate: [0.76, 0.9], pulleys: 1 },
  { shape: 'Clock', k: 4, A: 3, len: [2, 4], rate: [0.7, 0.84], pulleys: 2, hidden: 0.2 },
  { shape: 'Lantern', k: 4, A: 2, len: [2, 4], rate: [0.64, 0.78], pulleys: 1, pairs: 1, rainbow: 1 },
  { shape: 'Bridge', k: 5, A: 3, len: [2, 5], rate: [0.45, 0.6], pulleys: 2, locks: 1, lockN: [4, 6], hidden: 0.25, tag: 'hard' },
  { shape: 'Envelope', k: 4, A: 3, len: [2, 4], rate: [0.8, 0.92], pulleys: 1 },
  { shape: 'Camera', k: 5, A: 3, len: [2, 5], rate: [0.6, 0.74], pulleys: 2, buttons: 1 },
  { shape: 'Balloon', k: 5, A: 2, len: [2, 5], rate: [0.56, 0.7], pulleys: 2, pairs: 2, hidden: 0.2 },
  { shape: 'Signal', k: 5, A: 3, len: [2, 4], rate: [0.5, 0.65], pulleys: 2, locks: 1, lockN: [4, 6], rainbow: 1 },
  { shape: 'Train', k: 6, A: 3, len: [2, 5], rate: [0.26, 0.42], pulleys: 3, pairs: 2, locks: 1, lockN: [5, 8], hidden: 0.25, tag: 'super' },
  // World 8 - Silk Garden: chameleon thread (intro at L71; k <= 5 so a disguise color exists) + Shuffle
  { shape: 'Tulip', k: 3, A: 2, len: [2, 4], rate: [0.86, 0.97], cham: 1 },
  { shape: 'Pear', k: 4, A: 2, len: [2, 4], rate: [0.76, 0.9], cham: 1 },
  { shape: 'Bee', k: 4, A: 3, len: [2, 4], rate: [0.7, 0.84], cham: 1, hidden: 0.2 },
  { shape: 'Ladybug', k: 4, A: 2, len: [2, 4], rate: [0.64, 0.78], cham: 2, rainbow: 1 },
  { shape: 'Sunflower', k: 5, A: 3, len: [2, 5], rate: [0.45, 0.6], cham: 2, locks: 1, lockN: [4, 6], hidden: 0.2, tag: 'hard' },
  { shape: 'Leaf', k: 4, A: 3, len: [2, 4], rate: [0.8, 0.92], cham: 1 },
  { shape: 'Snail', k: 5, A: 3, len: [2, 5], rate: [0.6, 0.74], cham: 2, pulleys: 1 },
  { shape: 'Birdhouse', k: 5, A: 2, len: [2, 5], rate: [0.56, 0.7], cham: 2, pairs: 1, hidden: 0.2 },
  { shape: 'WateringCan', k: 5, A: 3, len: [2, 5], rate: [0.5, 0.65], cham: 2, buttons: 1 },
  { shape: 'Rose', k: 5, A: 3, len: [2, 5], rate: [0.26, 0.42], cham: 3, locks: 1, lockN: [4, 7], pairs: 1, hidden: 0.2, tag: 'super' },
  // World 9 - Tapestry Sky: holder sizes 2/4 (intro L81) + smaller docks (intro L83)
  { shape: 'Cloud', k: 3, A: 2, len: [2, 4], rate: [0.86, 0.97], sizes: 1 },
  { shape: 'Kite', k: 4, A: 2, len: [2, 4], rate: [0.76, 0.9], sizes: 1 },
  { shape: 'Sun', k: 4, A: 3, len: [2, 4], rate: [0.72, 0.86], sizes: 1, dock: 4 },
  { shape: 'Bird', k: 4, A: 2, len: [2, 4], rate: [0.64, 0.78], sizes: 2, rainbow: 1, hidden: 0.2 },
  { shape: 'Moon', k: 5, A: 3, len: [2, 5], rate: [0.45, 0.6], sizes: 2, dock: 4, locks: 1, lockN: [4, 6], tag: 'hard' },
  { shape: 'Airplane', k: 4, A: 3, len: [2, 4], rate: [0.8, 0.92], sizes: 1 },
  { shape: 'RainbowArc', k: 5, A: 3, len: [2, 5], rate: [0.6, 0.74], sizes: 2, dock: 4, pulleys: 1 },
  { shape: 'Parachute', k: 5, A: 2, len: [2, 5], rate: [0.56, 0.7], sizes: 2, cham: 1, hidden: 0.2 },
  { shape: 'Comet', k: 5, A: 3, len: [2, 5], rate: [0.5, 0.65], sizes: 2, dock: 4, pairs: 1 },
  { shape: 'Planet', k: 5, A: 3, len: [2, 5], rate: [0.26, 0.42], sizes: 3, dock: 4, buttons: 1, locks: 1, lockN: [4, 7], hidden: 0.25, tag: 'super' }
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const NB = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIR_OF = { '-1,0': 'U', '1,0': 'D', '0,-1': 'L', '0,1': 'R' };

// Bigger boards (World 3+): nearest-neighbour upscale of a shape and its accent overlay.
// `f` ~1.3-1.5 keeps late boards around 12-14 cells wide/tall.
function scaleShape(rowsTxt, accents, f) {
  const rows = rowsTxt.length, cols = Math.max(...rowsTxt.map((r) => r.length));
  const R = Math.round(rows * f), Cn = Math.round(cols * f);
  const src = rowsTxt.map((l, r) => {
    const line = l.padEnd(cols, '.').split('');
    const ov = accents && accents[r];
    if (ov) for (let c = 0; c < cols; c++) if (line[c] === '#' && /[a-z]/.test(ov[c] || '')) line[c] = ov[c];
    return line;
  });
  const outRows = [], outAcc = {};
  for (let r = 0; r < R; r++) {
    const sr = Math.min(rows - 1, Math.floor((r + 0.5) / f));
    let line = '', acc = '', hasAcc = false;
    for (let c = 0; c < Cn; c++) {
      const ch = src[sr][Math.min(cols - 1, Math.floor((c + 0.5) / f))];
      line += ch === '.' ? '.' : '#';
      acc += /[a-z]/.test(ch) ? ch : '.';
      if (/[a-z]/.test(ch)) hasAcc = true;
    }
    outRows.push(line);
    if (hasAcc) outAcc[r] = acc;
  }
  // drop cells that lost every neighbour in the resample
  const g = outRows.map((l) => l.split(''));
  for (let r = 0; r < R; r++) for (let c = 0; c < Cn; c++) {
    if (g[r][c] !== '#') continue;
    const nb = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dr, dc]) => (g[r + dr] || [])[c + dc] === '#');
    if (!nb) g[r][c] = '.';
  }
  return { rows: g.map((l) => l.join('')), accents: outAcc };
}

const MAX_BOARD = 12;
function shapeFor(plan) {
  if (!plan.scale) return parseShape(SHAPES[plan.shape], ACCENTS[plan.shape]);
  // cap at 12 cells per side: bigger boards drop below ~15px cells on small phones
  const src = SHAPES[plan.shape];
  const dim = Math.max(src.length, ...src.map((r) => r.length));
  const sc = scaleShape(src, ACCENTS[plan.shape], Math.min(plan.scale, MAX_BOARD / dim));
  return parseShape(sc.rows, sc.accents);
}

function parseShape(rowsTxt, accents) {
  const rows = rowsTxt.length;
  const cols = Math.max(...rowsTxt.map((r) => r.length));
  const cells = [];
  rowsTxt.forEach((line, r) => {
    for (let c = 0; c < cols; c++) if (line[c] === '#') cells.push([r, c]);
  });
  const set = new Set(cells.map(([r, c]) => r + ',' + c));
  for (const [r, c] of cells) {
    if (!NB.some(([dr, dc]) => set.has(r + dr + ',' + (c + dc)))) {
      throw new Error('isolated cell at ' + r + ',' + c);
    }
  }
  const mask = rowsTxt.map((l, r) => {
    const line = l.padEnd(cols, '.').split('');
    const ov = accents && accents[r];
    if (ov) for (let c = 0; c < cols; c++) if (line[c] === '#' && /[a-z]/.test(ov[c] || '')) line[c] = ov[c];
    return line.join('');
  });
  return { rows, cols, cells, set, mask };
}

// Split the silhouette into snake paths (every cell used exactly once)
function partition(shape, rng, minLen, maxLen) {
  const free = new Set(shape.set);
  const owner = new Map();
  const paths = [];
  const freeDeg = (k) => {
    const [r, c] = k.split(',').map(Number);
    let d = 0;
    for (const [dr, dc] of NB) if (free.has(r + dr + ',' + (c + dc))) d++;
    return d;
  };
  const nbrs = (k) => {
    const [r, c] = k.split(',').map(Number);
    return NB.map(([dr, dc]) => r + dr + ',' + (c + dc));
  };
  while (free.size > 0) {
    // start from the most constrained cell to avoid leaving orphans
    let best = null, bestD = 9;
    for (const k of shuffle(Array.from(free), rng)) {
      const d = freeDeg(k);
      if (d < bestD) { bestD = d; best = k; }
    }
    const target = minLen + Math.floor(rng() * (maxLen - minLen + 1));
    const p = [best];
    free.delete(best);
    let lastDir = null;
    const grow = (atEnd) => {
      while (p.length < target) {
        const end = atEnd ? p[p.length - 1] : p[0];
        const cand = nbrs(end).filter((k) => free.has(k));
        if (cand.length === 0) return;
        let pick;
        const scored = cand.map((k) => {
          const [r, c] = k.split(',').map(Number);
          const [er, ec] = end.split(',').map(Number);
          const dir = r - er + ',' + (c - ec);
          let s = rng() * 2 - freeDeg(k) * 0.8;
          if (dir === lastDir) s += 0.6; // mild preference for straight runs
          return { k, s, dir };
        });
        scored.sort((a, b) => b.s - a.s);
        pick = scored[0];
        lastDir = pick.dir;
        free.delete(pick.k);
        if (atEnd) p.push(pick.k); else p.unshift(pick.k);
      }
    };
    grow(true);
    lastDir = null;
    grow(false);
    if (p.length < 2) {
      // attach the orphan to the end of a neighbouring path
      let ok = false;
      for (const nk of shuffle(nbrs(p[0]), rng)) {
        const pi = owner.get(nk);
        if (pi === undefined) continue;
        const q = paths[pi];
        if (q.length >= maxLen + 1) continue;
        if (q[q.length - 1] === nk) { q.push(p[0]); ok = true; }
        else if (q[0] === nk) { q.unshift(p[0]); ok = true; }
        if (ok) { owner.set(p[0], pi); break; }
      }
      if (!ok) return null;
      continue;
    }
    for (const k of p) owner.set(k, paths.length);
    paths.push(p);
  }
  return paths.map((p) => p.map((k) => k.split(',').map(Number)));
}

function orient(cells) {
  const n = cells.length;
  const h = cells[n - 1], pv = cells[n - 2];
  return DIR_OF[h[0] - pv[0] + ',' + (h[1] - pv[1])];
}
// the rope's own line of fire (bent by pulleys) runs back through itself, or loops forever
function selfBlocked(cells, dir, rows, cols, pulleys) {
  const own = new Set(cells.slice(0, -1).map(([r, c]) => r + ',' + c));
  const ray = Solver.trace(rows, cols, cells[cells.length - 1], dir, pulleys);
  return ray.loop || ray.cells.some(([r, c]) => own.has(r + ',' + c));
}

function makeArrows(paths, shape, rng) {
  const arrows = [];
  for (const p of paths) {
    const pm = shape.pulleys ? Solver.pulleyMap(shape.pulleys) : null;
    const opts = [p, p.slice().reverse()].filter((cs) => !selfBlocked(cs, orient(cs), shape.rows, shape.cols, pm));
    if (opts.length === 0) return null;
    const cs = opts[Math.floor(rng() * opts.length)];
    arrows.push({ cells: cs, dir: orient(cs), alt: opts.length > 1 });
  }
  return arrows;
}

// Locked holders (World 5+): `plan.locks` queue entries get a padlock of `plan.lockN` ropes.
// Never the first visible holder, so there is always somewhere to send ropes at the start.
function makeLocks(queue, plan, rng) {
  if (!plan.locks) return null;
  const [lo, hi] = plan.lockN || [3, 6];
  const locks = new Array(queue.length).fill(0);
  const slots = plan.lockAt || shuffle([...Array(queue.length).keys()].slice(1), rng).slice(0, plan.locks);
  for (const q of slots) {
    locks[q] = lo + Math.floor(rng() * (hi - lo + 1));
  }
  return locks;
}

// Stitched pairs (World 6+): `plan.pairs` pairs of ropes that touch each other (4-neighbour
// cells), never rainbow ones. Returns [[idA, idB], ...] (ids are index + 1, as in asDef).
function makePairs(arrows, colors, plan, rng) {
  if (!plan.pairs) return null;
  const owner = new Map();
  arrows.forEach((a, i) => a.cells.forEach(([r, c]) => owner.set(r + ',' + c, i)));
  const cand = [];
  arrows.forEach((a, i) => {
    const seen = new Set();
    for (const [r, c] of a.cells) for (const [dr, dc] of NB) {
      const j = owner.get(r + dr + ',' + (c + dc));
      if (j !== undefined && j > i && !seen.has(j)) { seen.add(j); cand.push([i, j]); }
    }
  });
  const used = new Set();
  const out = [];
  for (const [i, j] of shuffle(cand, rng)) {
    if (out.length >= plan.pairs) break;
    if (used.has(i) || used.has(j) || colors[i] === 'rainbow' || colors[j] === 'rainbow') continue;
    used.add(i); used.add(j);
    out.push([i + 1, j + 1]);
  }
  return out.length ? out : null;
}

// Chameleon thread (World 8+): `plan.cham` plain ropes from the middle peel layers flip between
// their own color and a disguise color that no holder in the level uses (so plan.k <= 5).
// Returns an array (per arrow) of { alt, p } or null; p = 1 means it starts in disguise.
function makeCham(colors, queue, board, plan, rng) {
  if (!plan.cham) return null;
  const unused = COLORS.filter((c) => !queue.includes(c));
  if (!unused.length) return null;
  const maxL = Math.max(...board.layers);
  let pool = colors.map((c, i) => i).filter((i) => colors[i] !== 'rainbow' && board.layers[i] >= 1 && board.layers[i] <= Math.max(1, maxL - 1));
  if (pool.length < plan.cham) pool = colors.map((c, i) => i).filter((i) => colors[i] !== 'rainbow');
  const out = colors.map(() => null);
  for (const i of shuffle(pool, rng).slice(0, plan.cham)) out[i] = { alt: unused[Math.floor(rng() * unused.length)], p: rng() < 0.5 ? 0 : 1 };
  return out;
}

function asDef(shape, arrows, colors, queue, A, dock, locks, pairs, cham, caps) {
  return {
    ...(caps ? { boxCaps: caps } : {}),
    ...(shape.pulleys && shape.pulleys.length ? { pulleys: shape.pulleys } : {}),
    ...(pairs && pairs.length ? { pairs } : {}),
    ...(locks && locks.some((n) => n > 0) ? { boxLocks: locks } : {}),
    ...(shape.buttons && shape.buttons.length ? { buttons: shape.buttons } : {}),
    rows: shape.rows,
    cols: shape.cols,
    activeBoxCount: A,
    dockSize: dock,
    boxQueue: queue,
    arrows: arrows.map((a, i) => ({ id: i + 1, color: colors ? colors[i] : 'mint', dir: a.dir, cells: a.cells, ...(cham && cham[i] ? { cham: cham[i] } : {}) }))
  };
}

// Flip stuck arrows until the board can be fully peeled
function repair(shape, arrows, rng) {
  for (let it = 0; it < arrows.length * 6; it++) {
    const model = Solver.buildModel(asDef(shape, arrows, null, [], 1, 5));
    const layers = Solver.peelLayers(model);
    if (layers) return layers;
    // collect stuck arrows
    const st = Solver.initialState(model);
    let progress = true;
    while (progress) {
      progress = false;
      for (let i = 0; i < model.n; i++) {
        if (Solver.isFree(model, st, i)) { st.removed[i] = 1; progress = true; }
      }
    }
    const stuck = [];
    for (let i = 0; i < model.n; i++) if (!st.removed[i] && arrows[i].alt) stuck.push(i);
    if (stuck.length === 0) return null;
    const i = stuck[Math.floor(rng() * stuck.length)];
    const cs = arrows[i].cells.slice().reverse();
    arrows[i] = { cells: cs, dir: orient(cs), alt: true };
  }
  return null;
}

// Buttons (World 4+): pick `n` cells (never touching each other) to hold a sewing button
// instead of rope. Ropes are laid on the remaining cells. Cells on the picture's edge are
// preferred: a ray leaving the picture through a button has nothing else in line behind it,
// so the button really holds that rope up (inside the picture, the ropes next to a button
// usually block the same line already).
function pickButtons(shape, n, rng) {
  const deg = (r, c) => NB.filter(([dr, dc]) => shape.set.has(r + dr + ',' + (c + dc))).length;
  const cand = shape.cells.filter(([r, c]) => deg(r, c) >= 2)
    .map((cell) => ({ cell, k: (deg(cell[0], cell[1]) < 4 ? 0 : 1) + rng() * 1.2 }))
    .sort((a, b) => a.k - b.k).map((x) => x.cell);
  const out = [];
  for (const [r, c] of cand) {
    if (out.length >= n) break;
    if (out.some(([br, bc]) => Math.abs(br - r) <= 1 && Math.abs(bc - c) <= 1)) continue;
    out.push([r, c]);
  }
  return out.length === n ? out : null;
}

// How many buttons really hold something up: with that button gone, at least one rope would
// be free earlier (lower peel layer). A button that matters for nobody is just decoration.
function buttonsMattering(shape, arrows, layers) {
  let m = 0;
  shape.buttons.forEach((btn, j) => {
    const others = shape.buttons.filter((_, k) => k !== j);
    const sh = Object.assign({}, shape, { buttons: others });
    const without = Solver.peelLayers(Solver.buildModel(asDef(sh, arrows, null, [], 1, 5)));
    if (without && without.some((l, i) => l < layers[i])) m++;
  });
  return m;
}

function buildBoard(shape0, plan, rng) {
  let best = null;
  for (let attempt = 0; attempt < (plan.buttons || plan.pulleys ? 900 : 400); attempt++) {
    let shape = shape0;
    if (plan.pulleys) {
      // pulleys first (any cell with >= 2 neighbours), each turning cw or ccw at random
      const pc = pickButtons(shape0, plan.pulleys, rng);
      if (!pc) continue;
      const set = new Set(shape0.set);
      for (const [r, c] of pc) set.delete(r + ',' + c);
      const pulleys = pc.map(([r, c]) => [r, c, rng() < 0.5 ? 'cw' : 'ccw']);
      shape = Object.assign({}, shape0, { set, cells: shape0.cells.filter(([r, c]) => set.has(r + ',' + c)), pulleys });
    }
    if (plan.buttons) {
      const buttons = pickButtons(shape, plan.buttons, rng);
      if (!buttons) continue;
      const set = new Set(shape.set);
      for (const [r, c] of buttons) set.delete(r + ',' + c);
      // buttons must not sit right next to a pulley (keeps both readable)
      if (shape.pulleys && buttons.some(([br, bc]) => shape.pulleys.some(([pr, pc2]) => Math.abs(pr - br) + Math.abs(pc2 - bc) <= 1))) continue;
      shape = Object.assign({}, shape, { set, buttons });
    }
    const paths = partition(shape, rng, plan.len[0], plan.len[1]);
    if (!paths || paths.length % 3 !== 0) continue;
    const arrows = makeArrows(paths, shape, rng);
    if (!arrows) continue;
    const layers = repair(shape, arrows, rng);
    if (!layers) continue;
    // every pulley must turn at least two ropes' lines of fire, or it is just decoration
    if (shape.pulleys) {
      const pm = Solver.pulleyMap(shape.pulleys);
      const uses = new Map();
      for (const a of arrows) {
        for (const [r, c] of Solver.trace(shape.rows, shape.cols, a.cells[a.cells.length - 1], a.dir, pm).cells) {
          if (pm.has(r + ',' + c)) uses.set(r + ',' + c, (uses.get(r + ',' + c) || 0) + 1);
        }
      }
      if (shape.pulleys.some(([r, c]) => (uses.get(r + ',' + c) || 0) < 2)) continue;
    }
    let matter = 0;
    if (shape.buttons) {
      matter = buttonsMattering(shape, arrows, layers);
      // at least one button must truly hold a rope up (multi-button boards rarely manage more:
      // the ropes beside a button usually block the same line already); more scores higher
      if (matter < 1) continue;
    }
    const depth = Math.max(...layers) + 1;
    const free0 = layers.filter((l) => l === 0).length;
    // prefer deep, interlocked boards with few free ropes at the start (and buttons that matter)
    const score = depth * 2 - free0 * 0.7 + matter * 3 + rng();
    if (!best || score > best.score) best = { arrows, layers, score, depth, free0, shape, matter };
    if (attempt > (plan.buttons || plan.pulleys ? 200 : 60) && best) break;
  }
  return best;
}

function assignColors(board, plan, rng) {
  const n = board.arrows.length;
  const T = n / 3;
  const k = Math.min(plan.k, T);
  const palette = shuffle(COLORS, rng).slice(0, k);
  // triples per color
  const per = new Array(k).fill(Math.floor(T / k));
  for (const i of shuffle([...Array(k).keys()], rng).slice(0, T % k)) per[i]++;
  let queue = [];
  per.forEach((cnt, i) => { for (let j = 0; j < cnt; j++) queue.push(palette[i]); });
  queue = shuffle(queue, rng);
  // first visible holders show distinct colors when possible
  for (let i = 1; i < Math.min(plan.A, queue.length); i++) {
    for (let j = i; j < queue.length; j++) {
      if (!queue.slice(0, i).includes(queue[j])) { [queue[i], queue[j]] = [queue[j], queue[i]]; break; }
    }
  }
  // Ropes for early holders sit at shallow peel layers (easy: things flow) or at deep
  // layers (hard: ropes surface long before their holder and must wait in the dock).
  const sign = [1, 0.5, 0, -0.5, -1][Math.floor(rng() * 5)];
  const noise = rng() * 5;
  const key = board.layers.map((l) => l * sign + rng() * noise);
  const order = [...Array(n).keys()].sort((a, b) => key[a] - key[b]);
  // holder sizes (World 9+): `plan.sizes` pairs of holders become one 2-spool + one 4-spool holder
  // (rope total unchanged). Ropes per color = that color's spools.
  const caps = queue.map(() => 3);
  if (plan.sizes) {
    const idx = shuffle([...Array(queue.length).keys()], rng);
    for (let j = 0; j < plan.sizes && 2 * j + 1 < idx.length; j++) { caps[idx[2 * j]] = 2; caps[idx[2 * j + 1]] = 4; }
  }
  const slots = [];
  queue.forEach((c, q) => { for (let k = 0; k < caps[q]; k++) slots.push(c); });
  const colors = new Array(n);
  order.forEach((ai, idx) => { colors[ai] = slots[idx]; });
  return { colors, queue, caps: plan.sizes ? caps : null };
}

// Rainbow thread: turn `plan.rainbow` ropes into wildcards. Their own color is left one rope
// short, which is exactly the spool the rainbow will fill (see ArrowSolver). Picks ropes from
// the middle peel layers so the gift shows up mid-level, not as the very first tap.
function applyRainbow(colors, board, plan, rng) {
  const R = plan.rainbow || 0;
  if (!R) return colors;
  const out = colors.slice();
  const maxL = Math.max(...board.layers);
  let pool = out.map((c, i) => i).filter((i) => board.layers[i] >= 1 && board.layers[i] <= Math.max(1, maxL - 1));
  if (pool.length < R) pool = out.map((c, i) => i);
  for (const i of shuffle(pool, rng).slice(0, R)) out[i] = 'rainbow';
  return out;
}

function generateLevel(idx, plan) {
  const shape = shapeFor(plan);
  const dock = plan.dock || 5;
  const mid = (plan.rate[0] + plan.rate[1]) / 2;
  let best = null;
  for (let b = 0; b < 12; b++) {
    const rng = mulberry32(1000 * (idx + 1) + b * 7919);
    const board = buildBoard(shape, plan, rng);
    if (!board) continue;
    for (let t = 0; t < 120; t++) {
      const ac = assignColors(board, plan, rng);
      const queue = ac.queue;
      const colors = applyRainbow(ac.colors, board, plan, rng);
      const cham = makeCham(colors, queue, board, plan, rng);
      // pairs never include a chameleon (keeps both rules readable)
      const pcol = cham ? colors.map((c, i) => (cham[i] ? 'rainbow' : c)) : colors;
      const def = asDef(board.shape, board.arrows, colors, queue, plan.A, dock, makeLocks(queue, plan, rng), makePairs(board.arrows, pcol, plan, rng), cham, ac.caps);
      const model = Solver.buildModel(def);
      const rate = Solver.casualSuccessRate(model, 160, rng);
      if (rate < plan.rate[0] - 0.08 || rate > plan.rate[1] + 0.08) continue;
      const sol = Solver.solve(model, null, { budget: 60000 });
      if (!sol.solved) continue;
      const inBand = rate >= plan.rate[0] && rate <= plan.rate[1];
      const err = Math.abs(rate - mid) + (inBand ? 0 : 1);
      if (!best || err < best.err) best = { err, def, rate, board, shape, inBand };
      if (inBand && err < 0.03) break;
    }
    if (best && best.inBand) break;
  }
  if (!best) throw new Error('could not generate level ' + (idx + 1) + ' (' + plan.shape + ')');

  // Mystery ropes: deeper ropes show "?" until nothing blocks them
  if (plan.hidden) {
    const rng = mulberry32(31337 + idx);
    const deep = best.def.arrows.map((a, i) => i).filter((i) => best.board.layers[i] >= 2 && best.def.arrows[i].color !== 'rainbow' && !best.def.arrows[i].cham);
    const pick = shuffle(deep, rng).slice(0, Math.round(best.def.arrows.length * plan.hidden));
    for (const i of pick) best.def.arrows[i].hidden = true;
  }

  const id = 'level_' + String(idx + 1).padStart(2, '0');
  return {
    level: Object.assign({ levelId: id, name: plan.shape.replace(/([a-z])([A-Z])/g, '$1 $2'), art: ART[plan.shape] || { '#': '#FF8A2B' }, mask: best.shape.mask },
      plan.tag ? { tag: plan.tag } : {}, best.def),
    stats: { matter: best.board.matter, rate: best.rate, inBand: best.inBand, arrows: best.def.arrows.length, depth: best.board.depth, colors: new Set(best.def.boxQueue).size }
  };
}

function minDock(def) {
  const model = Solver.buildModel(def);
  for (let d = 0; d <= model.dockSize; d++) {
    if (Solver.solve(model, null, { dockSize: d, budget: 60000 }).solved) return d;
  }
  return null;
}

// short stable stamp of a plan entry (decides whether an existing level can be kept)
function planStamp(plan) {
  const t = JSON.stringify(plan);
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36);
}

function writeLevels(levels) {
  const body = levels.map((lv) => {
    const arrows = lv.arrows
      .map((a) => '        ' + JSON.stringify({ id: a.id, color: a.color, dir: a.dir, cells: a.cells, ...(a.hidden ? { hidden: true } : {}), ...(a.cham ? { cham: a.cham } : {}) }))
      .join(',\n');
    const head = { ...lv };
    delete head.arrows;
    const headTxt = Object.entries(head)
      .map(([k, v]) => '      ' + JSON.stringify(k) + ': ' + JSON.stringify(v))
      .join(',\n');
    return '    {\n' + headTxt + ',\n      "arrows": [\n' + arrows + '\n      ]\n    }';
  });
  const txt =
    '// assets/Data/levels.json\n' +
    '//\n' +
    '// 30 Arrow Box Puzzle levels generated by tools/arrowLevelGen.js.\n' +
    '// Each level is an object silhouette (`mask`, `#` = cell) filled with rope arrows.\n' +
    '// All levels are proven solvable by assets/js/arrowSolver.js. Ropes with "hidden": true\n' +
    '// show as "?" until nothing blocks them. Whole-line // comments are stripped before JSON.parse.\n' +
    '{\n  "levels": [\n' + body.join(',\n') + '\n  ]\n}\n';
  fs.writeFileSync(LEVELS_PATH, txt);
  const order =
    '// assets/Data/levelOrder.json\n//\n// Progression order for Arrow Box Puzzle levels defined in assets/Data/levels.json.\n' +
    '// After the last level, play loops back to index `loopAfterX`.\n' +
    '// Whole-line // comments are stripped before JSON.parse.\n' +
    JSON.stringify({ order: levels.map((l) => l.levelId), loopAfterX: 5 }, null, 2) + '\n';
  fs.writeFileSync(ORDER_PATH, order);
}

function checkFile() {
  const txt = fs.readFileSync(LEVELS_PATH, 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const data = JSON.parse(txt);
  let bad = 0;
  const rng = mulberry32(42);
  for (const lv of data.levels) {
    const model = Solver.buildModel(lv);
    const sol = Solver.solve(model, null, { budget: 200000 });
    const colors = new Set(lv.arrows.map((a) => a.color).filter((c) => c !== 'rainbow')).size;
    const counts = {};
    lv.arrows.forEach((a) => (counts[a.color] = (counts[a.color] || 0) + 1));
    const q = {};
    lv.boxQueue.forEach((c, i) => (q[c] = (q[c] || 0) + ((lv.boxCaps && lv.boxCaps[i]) || 3)));
    // each color: 3 x holders ropes, minus the ones rainbow threads stand in for
    const rb = counts.rainbow || 0;
    delete counts.rainbow;
    let deficit = 0;
    const consistent = Object.keys(counts).every((c) => q[c] && counts[c] <= q[c]) &&
      Object.keys(q).every((c) => { deficit += q[c] - (counts[c] || 0); return (counts[c] || 0) <= q[c]; }) && deficit === rb;
    const rate = Solver.casualSuccessRate(model, 400, rng);
    const ok = sol.solved && consistent;
    if (!ok) bad++;
    console.log(
      (ok ? 'OK  ' : 'BAD ') + lv.levelId.padEnd(9) + (lv.name || '').padEnd(10) +
      ' arrows=' + String(lv.arrows.length).padStart(2) + ' colors=' + colors + ' holders=' + lv.activeBoxCount +
      ' dock=' + lv.dockSize + ' minDock=' + minDock(lv) + ' casualWin=' + (rate * 100).toFixed(0).padStart(3) + '%' +
      ' hidden=' + lv.arrows.filter((a) => a.hidden).length + (rb ? ' rainbow=' + rb : '') + (lv.buttons ? ' buttons=' + lv.buttons.length : '') + (lv.boxLocks ? ' locks=' + lv.boxLocks.filter((n) => n).join('/') : '') + (lv.pairs ? ' pairs=' + lv.pairs.length : '') + (lv.pulleys ? ' pulleys=' + lv.pulleys.length : '') + (lv.arrows.some((a) => a.cham) ? ' cham=' + lv.arrows.filter((a) => a.cham).length : '') + (lv.boxCaps ? ' caps=' + lv.boxCaps.join('') : '') +
      ' len=' + Math.min(...lv.arrows.map((a) => a.cells.length)) + '-' + Math.max(...lv.arrows.map((a) => a.cells.length)) + (lv.tag ? ' [' + lv.tag + ']' : '')
    );
  }
  console.log(bad ? bad + ' bad level(s)' : 'all ' + data.levels.length + ' levels solvable');
  process.exitCode = bad ? 1 : 0;
}

module.exports = { planStamp, writeLevels, pickButtons, buttonsMattering, SHAPES, ART, ACCENTS, PLAN, parseShape, scaleShape, shapeFor, partition, makeArrows, repair, buildBoard, assignColors, asDef, mulberry32 };

if (require.main !== module) {
  // required as a library
} else if (process.argv.includes('--check')) {
  checkFile();
} else {
  // Levels already in levels.json are KEPT when their plan entry is unchanged (same `gen` stamp),
  // so solver/rule changes never silently swap boards players have already seen.
  // Change a plan entry (or pass --regen) to rebuild that level.
  const only = process.argv.find((a) => /^\d+$/.test(a));
  const regen = process.argv.includes('--regen');
  let existing = {};
  try {
    const data = JSON.parse(fs.readFileSync(LEVELS_PATH, 'utf8').replace(/^\s*\/\/.*$/gm, ''));
    for (const lv of data.levels) existing[lv.levelId] = lv;
  } catch (_) {}
  const levels = [];
  PLAN.forEach((plan, i) => {
    if (only && Number(only) !== i + 1) return;
    const t0 = Date.now();
    const gen = planStamp(plan);
    const id = 'level_' + String(i + 1).padStart(2, '0');
    if (!regen && !only && existing[id] && existing[id].gen === gen) {
      levels.push(existing[id]);
      console.log(id, plan.shape.padEnd(10), 'kept (plan unchanged)');
      return;
    }
    const { level, stats } = generateLevel(i, plan);
    level.gen = gen;
    levels.push(level);
    console.log(
      level.levelId, plan.shape.padEnd(10), 'arrows', stats.arrows, 'depth', stats.depth, 'colors', stats.colors,
      'casual', (stats.rate * 100).toFixed(0) + '%', stats.matter ? 'buttonsThatMatter ' + stats.matter : '', stats.inBand ? '' : '(OUT OF BAND ' + plan.rate + ')', (Date.now() - t0) + 'ms'
    );
  });
  if (!only) {
    writeLevels(levels);
    checkFile();
  }
}
