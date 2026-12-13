'use strict';

// Window crops use pixel coordinates from each background image.
const roomThemes = {
  'sunny-mint-room': {
    outside: ['#edf2e8', '#e3ebdf'], walls: ['#c2dbb6', '#aaccab', '#adcba7', '#97b99a'],
    trim: ['#f9eccd', '#efe5c6', '#e8dcc0'], floor: ['#efc18a', '#f1c895', '#eec08d', '#eab986', '#ecc38f', '#f2ca97'],
    floorEdge: '#ad7951', window: { crop: [365, 224, 492, 390], width: 202, x: .233, top: 260, shape: 'mint' }
  },
  'peach-morning-room': {
    outside: ['#fff1e7', '#f7e1d1'], walls: ['#ffd3b6', '#fac4a5', '#f8bda3', '#e6a68e'],
    trim: ['#ffeaca', '#f9dfba', '#f1d1ac'], floor: ['#f1c898', '#f5d2a4', '#eec299', '#f4cba2', '#edbe93'],
    floorEdge: '#ca9871', wallPattern: 'panels', window: { crop: [368, 291, 427, 321], width: 198, x: .24, top: 248, shape: 'arch' }
  },
  'starlit-attic': {
    outside: ['#edeaf5', '#dbd7ec'], walls: ['#9a98c4', '#797caf', '#8283b3', '#686b9d'],
    trim: ['#efcbb3', '#e4bfaa', '#d0ac9e'], floor: ['#b9a1c5', '#c0a7ce', '#b5a0c3', '#b09ac2', '#c3aacf'],
    floorEdge: '#7b658d', window: { crop: [325, 170, 460, 470], width: 168, x: .233, top: 287, shape: 'arch' }
  },
  'rainy-window-room': {
    outside: ['#e5edef', '#d7e5e8'], walls: ['#8baaab', '#77999b', '#799b9c', '#66898c'],
    trim: ['#ebdcc1', '#e0cfb2', '#d4c4a9'], floor: ['#728f9e', '#547385'],
    floorEdge: '#405a69', tiles: true, wallPattern: 'stripes', window: { crop: [271, 107, 425, 571], width: 148, x: .25, top: 295 }
  },
  'snowy-winter-room': {
    outside: ['#f1f5fd', '#e2eaf3'], walls: ['#dce1ef', '#c0cbdf', '#c4cfdf', '#a7b5cd'],
    trim: ['#fff2d9', '#f4e8d3', '#e7dec9'], floor: ['#efd0a5', '#f4d8b0', '#eac89e', '#f0cfa2', '#eccba0'],
    floorEdge: '#bd986e', wallPattern: 'snow', window: { crop: [254, 151, 569, 468], width: 205, x: .22, top: 272 }
  },
  'ocean-view-room': {
    outside: ['#eef5f0', '#dceceb'], walls: ['#f2dab7', '#e9cba5', '#dfc5a8', '#cdb499'],
    trim: ['#fff0d7', '#f6e8cf', '#eaddc4'], floor: ['#bfd9d7', '#c9e0de', '#bbd5d7', '#b4d2d4', '#c1dadf'],
    floorEdge: '#7ca0a8', window: { crop: [129, 157, 530, 545], width: 184, x: .22, top: 275, shape: 'circle' }
  },
  'cherry-blossom-room': {
    outside: ['#fff0eb', '#f6e2dc'], walls: ['#ffe6da', '#f6c9c2', '#f1c3b8', '#d9a59e'],
    trim: ['#aa6244', '#a36749', '#8e563d'], floor: ['#e9a080', '#efac89', '#e39677', '#ed9f80', '#eaa585'],
    floorEdge: '#ae624b', wallPattern: 'beams', window: { crop: [161, 226, 560, 388], width: 225, x: .205, top: 262 }
  },
  'autumn-forest-room': {
    outside: ['#fcf1dc', '#f5dfc1'], walls: ['#edba75', '#d79651', '#d79955', '#b77749'],
    trim: ['#925539', '#834e35', '#73442f'], floor: ['#ae683e', '#b97447', '#a9653c', '#bd7d4b', '#a3613e'],
    floorEdge: '#7f4a36', wallPattern: 'panels', window: { crop: [335, 195, 507, 409], width: 202, x: .23, top: 266 }
  },
  'lemon-check-room': {
    outside: ['#fff7dd', '#f7ebc6'], walls: ['#fff4cf', '#f6e4a8', '#f8eab8', '#e7d49c'],
    trim: ['#fff9e4', '#f8ecc8', '#efe0b8'], floor: ['#f8e5a2', '#fff4cf'],
    floorEdge: '#c9af72', tiles: true, wallPattern: 'checks', window: { crop: [282, 226, 543, 451], width: 208, x: .205, top: 252, shape: 'arch' }
  },
  'greenhouse-room': {
    outside: ['#eff3e1', '#e6edda'], walls: ['#fff0d5', '#eddfc5', '#eee4c9', '#d6cfb3'],
    trim: ['#e8efd1', '#e0e9cb', '#c9dabf'], floor: ['#e1a182', '#e7ab8a', '#d79579', '#dfa287'],
    floorEdge: '#ad725c', tiles: true, window: { crop: [126, 239, 1282, 494], width: 462, x: .17, top: 253 }
  },
  'aurora-observatory': {
    outside: ['#eeedf9', '#d8d4ec'], walls: ['#74618c', '#53446d', '#675681', '#504368'],
    trim: ['#9783a9', '#8a769e', '#79658f'],
    floor: ['#b395ad', '#bc9caf', '#b898af', '#ae8da9', '#c2a1b5'],
    floorEdge: '#6c5275',
    wallPanel: { base: '#493851', edge: '#a88fb4', inset: '#574967', light: '#90d5c3' },
    window: {
      crop: [0, 65, 1774, 762], width: 503, x: .152, top: 314,
      frame: { corner: 13, outer: '#352842', rim: '#d6b7d9', inner: '#735680' }
    }
  },
  'deep-sea-observatory': {
    outside: ['#e8f5f6', '#cce4ed'], walls: ['#3f7b89', '#2c5f71', '#386d7b', '#28576b'],
    trim: ['#84a9ac', '#6d9b9e', '#608990'], floor: ['#9bbfc9', '#83aab7', '#91b7c3', '#8bafbe'],
    floorEdge: '#466e80', tiles: true,
    wallPanel: { base: '#20474f', edge: '#659ca2', inset: '#2e6070', light: '#9bf2e0' },
    window: {
      crop: [0, 142, 1536, 704], width: 476, x: .1704, top: 314,
      frame: { corner: 38, outer: '#163b4e', rim: '#91c9cc', inner: '#567d93' }
    }
  },
  'hospital-exam-room': {
    outside: ['#f4f7f5', '#e7eeec'], walls: ['#f6efdf', '#eee8d7', '#edf1e6', '#dee9e2'],
    trim: ['#bcdad2', '#c7ded5', '#b3cec7'], floor: ['#e3e9e4', '#f1f2e9'],
    floorEdge: '#adc5c3', tiles: true,
    window: {
      width: 118, height: 90, x: .4183, top: 306, frosted: true,
      frame: { corner: 3, outer: '#a5b7ad', rim: '#f6f3e7', inner: '#97b8b2' }
    }
  },
  'balloon-harbor': {
    outside: ['#f7fbff', '#deedf8'], walls: ['#c3e5f7', '#96cee9', '#aed7ed', '#89bbd8'],
    trim: ['#fffcf2', '#fbf6e7', '#e6eee8'], floor: ['#efcea1', '#f5dcb6', '#efd3ae', '#f5d7b1', '#eacc9f'],
    floorEdge: '#bd906b',
    interior: { style: 'sky', base: '#e6f3f5', rail: '#fffdf3', edge: '#89b4c7', light: '#fff8d955' },
    window: {
      crop: [185, 0, 640, 500], width: 166, x: .155, top: 297, sash: 'arch',
      frame: { corner: [80, 80, 2, 2], outer: '#729bb5', rim: '#fffdf1', inner: '#97bdcf' }
    }
  },
  'moon-hanok': {
    outside: ['#eceaec', '#e0e4ec'], walls: ['#f1ddba', '#d7c29d', '#ddc9aa', '#c3b092'],
    trim: ['#774635', '#6b3f32', '#623b32'], floor: ['#ad7756', '#b8815f', '#b78056', '#aa6d4d', '#bd8967'],
    floorEdge: '#693c33',
    interior: { style: 'hanok', base: '#865342', rail: '#a36a4a', edge: '#573327', light: '#c8deff2e' },
    window: {
      crop: [310, 0, 800, 500], width: 192, x: .586, top: 273, sash: 'lattice',
      frame: { corner: 0, outer: '#4e302a', rim: '#ac724c', inner: '#56382e' }
    }
  },
  'festival-wheel': {
    outside: ['#f7ecf6', '#eddaed'], walls: ['#c3a3d3', '#9678ac', '#a489b9', '#856799'],
    trim: ['#f5d3a2', '#f0c49d', '#dbad94'], floor: ['#d89c91', '#e2ac9d', '#d29890', '#dca59e', '#e6b1a6'],
    floorEdge: '#9d6665',
    interior: { style: 'twilight', base: '#815e87', rail: '#ffdda8', edge: '#624566', light: '#ffca8d50' },
    window: {
      crop: [242, 0, 736, 500], width: 178, x: .207, top: 290, sash: 'transom',
      frame: { corner: [24, 24, 2, 2], outer: '#673d5e', rim: '#ffe3b0', inner: '#aa6a71' }
    }
  },
  'sugar-village': {
    outside: ['#fff5ee', '#f9e7ed'], walls: ['#ffdbda', '#efb0bb', '#f4bfc2', '#df9ca9'],
    trim: ['#fff3df', '#fce7d5', '#f8dfca'], floor: ['#faebd6', '#c2e6d9'],
    floorEdge: '#a98070', tiles: true,
    interior: { style: 'icing', base: '#fff1d9', rail: '#fff9ea', edge: '#cd8e76', light: '#fff4cc52' },
    window: {
      crop: [158, 0, 560, 500], width: 146, x: .215, top: 288, sash: 'arch',
      frame: { corner: [73, 73, 3, 3], outer: '#ae695c', rim: '#fff6de', inner: '#d59773' }
    }
  },
  'windmill-meadow': {
    outside: ['#f8f8e3', '#e7efd8'], walls: ['#fbefc7', '#ecdda7', '#ecdeb2', '#dacc9f'],
    trim: ['#648a6a', '#5e825e', '#4a714f'], floor: ['#c4925c', '#d6a86e', '#cca067', '#d4a36b', '#c69760'],
    floorEdge: '#986641',
    interior: { style: 'farm', base: '#91b78a', rail: '#fff1ca', edge: '#56785a', light: '#fff6c353' },
    window: {
      crop: [228, 0, 740, 500], width: 182, x: .562, top: 299, sash: 'casement',
      frame: { corner: 1, outer: '#51775a', rim: '#fffae2', inner: '#789c70' }
    }
  },
  'saturn-orbit': {
    outside: ['#e6e9f3', '#c7d2e7'], walls: ['#49537e', '#273555', '#414b73', '#2d3759'],
    trim: ['#aab7d8', '#919bc5', '#7f8cb8'], floor: ['#697ba5', '#7183ab'],
    floorEdge: '#34416a', tiles: true,
    interior: { style: 'orbit', base: '#273353', rail: '#94f3fa', edge: '#839ac5' },
    window: {
      crop: [255, 0, 500, 500], width: 151, x: .395, top: 301, sash: 'porthole',
      frame: { corner: 76, outer: '#1a2442', rim: '#bbccea', inner: '#536c99' }
    }
  },
};
