// MINUTE HAND — pure puzzle logic (no DOM), shared by the game and tests.
(function (global) {
  'use strict';

  var TILES = ['IV', 'VII', 'IX'];            // missing numerals, slots 4 / 7 / 9
  var DIAL_COLORS = ['grey', 'red', 'blue', 'green', 'amber'];
  var DIAL_SOLUTION = ['red', 'blue', 'green'];
  var GEARS = ['small', 'medium', 'large'];   // pegs left -> right
  var BREAKERS = [true, false, true];         // A up, B down, C up
  var DOOR_ORDER = ['clock', 'key', 'magnet', 'gear', 'switch'];
  var TIME_LIMIT = 480;                       // 8:00
  var START_SCORE = 10000;

  function createState() {
    return {
      stage: 0,                 // 0 tiles,1 toolbox,2 magnet,3 gears,4 breakers,5 door,6 escaped
      tilesPlaced: {},          // numeral -> true
      hasBrassKey: false,
      dials: [0, 0, 0],         // indices into DIAL_COLORS
      toolboxOpen: false,
      hasMagnet: false,
      grateKeyOut: false,
      hasSilverKey: false,
      cabinetOpen: false,
      gearsPlaced: {},          // peg index -> gear name
      breakers: [false, false, false],
      powerOn: false,
      doorPresses: [],
      hintsUsed: 0,
      wrong: 0,
      elapsed: 0,
      escaped: false,
      timedOut: false
    };
  }

  function placeTile(state, numeral, slotNumeral) {
    if (state.stage !== 0) return 'locked';
    if (numeral !== slotNumeral) { state.wrong++; return 'wrong-slot'; }
    if (state.tilesPlaced[numeral]) return 'already';
    state.tilesPlaced[numeral] = true;
    if (TILES.every(function (t) { return state.tilesPlaced[t]; })) {
      state.hasBrassKey = true;
      state.stage = 1;
      return 'clock-complete';
    }
    return 'placed';
  }

  function cycleDial(state, i) {
    if (state.stage !== 1 || state.toolboxOpen) return 'locked';
    state.dials[i] = (state.dials[i] + 1) % DIAL_COLORS.length;
    return DIAL_COLORS[state.dials[i]];
  }

  function dialsCorrect(state) {
    return state.dials.every(function (d, i) { return DIAL_COLORS[d] === DIAL_SOLUTION[i]; });
  }

  function tryToolbox(state) {
    if (state.stage !== 1) return 'locked';
    if (!state.hasBrassKey) return 'no-key';
    if (!dialsCorrect(state)) { state.wrong++; return 'wrong-code'; }
    state.toolboxOpen = true;
    state.hasMagnet = true;
    state.stage = 2;
    return 'open';
  }

  function extractGrateKey(state, pathOk) {
    if (state.stage !== 2 || !state.hasMagnet) return 'locked';
    if (!pathOk) return 'stuck';
    state.grateKeyOut = true;
    state.hasSilverKey = true;
    state.stage = 3;
    return 'key-out';
  }

  function openCabinet(state) {
    if (state.stage !== 3 || !state.hasSilverKey) return 'locked';
    state.cabinetOpen = true;
    return 'open';
  }

  function placeGear(state, gear, peg) {
    if (state.stage !== 3 || !state.cabinetOpen) return 'locked';
    if (GEARS[peg] !== gear) { state.wrong++; return 'wrong-peg'; }
    if (state.gearsPlaced[peg]) return 'already';
    state.gearsPlaced[peg] = gear;
    if (GEARS.every(function (_, i) { return state.gearsPlaced[i]; })) {
      state.stage = 4;
      return 'gears-complete';
    }
    return 'placed';
  }

  function flipBreaker(state, i) {
    if (state.stage !== 4) return 'locked';
    state.breakers[i] = !state.breakers[i];
    if (state.breakers.every(function (b, j) { return b === BREAKERS[j]; })) {
      state.powerOn = true;
      state.stage = 5;
      return 'power-on';
    }
    return state.breakers[i] ? 'up' : 'down';
  }

  function pressDoorIcon(state, icon) {
    if (state.stage !== 5 || !state.powerOn) return 'locked';
    var expected = DOOR_ORDER[state.doorPresses.length];
    if (icon !== expected) {
      state.wrong++;
      state.doorPresses = [];
      return 'reset';
    }
    state.doorPresses.push(icon);
    if (state.doorPresses.length === DOOR_ORDER.length) {
      state.escaped = true;
      state.stage = 6;
      return 'escaped';
    }
    return 'accepted';
  }

  function useHint(state) {
    state.hintsUsed++;
    return state.hintsUsed;
  }

  function score(state) {
    var s = START_SCORE - Math.floor(state.elapsed) * 10
      - state.hintsUsed * 250 - state.wrong * 100;
    if (state.escaped) s += Math.max(0, TIME_LIMIT - Math.floor(state.elapsed)) * 5;
    return Math.max(0, s);
  }

  function tick(state, dt) {
    if (state.escaped || state.timedOut) return state;
    state.elapsed += dt;
    if (state.elapsed >= TIME_LIMIT) state.timedOut = true;
    return state;
  }

  var api = {
    TILES: TILES, DIAL_COLORS: DIAL_COLORS, DIAL_SOLUTION: DIAL_SOLUTION,
    GEARS: GEARS, BREAKERS: BREAKERS, DOOR_ORDER: DOOR_ORDER,
    TIME_LIMIT: TIME_LIMIT, START_SCORE: START_SCORE,
    createState: createState, placeTile: placeTile, cycleDial: cycleDial,
    dialsCorrect: dialsCorrect, tryToolbox: tryToolbox,
    extractGrateKey: extractGrateKey, openCabinet: openCabinet,
    placeGear: placeGear, flipBreaker: flipBreaker,
    pressDoorIcon: pressDoorIcon, useHint: useHint, score: score, tick: tick
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.MinuteHandLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
