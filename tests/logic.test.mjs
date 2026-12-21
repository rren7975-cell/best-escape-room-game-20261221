import { createRequire } from 'node:module';
import assert from 'node:assert';
const require = createRequire(import.meta.url);
const L = require('../game/src/logic.js');

let n = 0;
const eq = (a, b, msg) => { assert.strictEqual(a, b, msg); n++; };

// Full solve path
let s = L.createState();
eq(L.placeTile(s, 'IV', 'VII'), 'wrong-slot');
eq(L.placeTile(s, 'IV', 'IV'), 'placed');
eq(L.placeTile(s, 'VII', 'VII'), 'placed');
eq(L.placeTile(s, 'IX', 'IX'), 'clock-complete');
eq(s.hasBrassKey, true); eq(s.stage, 1);

// Toolbox: grey,grey,grey -> red,blue,green
eq(L.tryToolbox(s), 'wrong-code');
L.cycleDial(s, 0);                       // red
L.cycleDial(s, 1); L.cycleDial(s, 1);    // blue
L.cycleDial(s, 2); L.cycleDial(s, 2); L.cycleDial(s, 2); // green
eq(L.dialsCorrect(s), true);
eq(L.tryToolbox(s), 'open');
eq(s.hasMagnet, true); eq(s.stage, 2);

// Magnet grate
eq(L.extractGrateKey(s, false), 'stuck');
eq(L.extractGrateKey(s, true), 'key-out');
eq(s.hasSilverKey, true); eq(s.stage, 3);

// Gears need cabinet open first
eq(L.placeGear(s, 'small', 0), 'locked');
eq(L.openCabinet(s), 'open');
eq(L.placeGear(s, 'large', 0), 'wrong-peg');
eq(L.placeGear(s, 'small', 0), 'placed');
eq(L.placeGear(s, 'medium', 1), 'placed');
eq(L.placeGear(s, 'large', 2), 'gears-complete');
eq(s.stage, 4);

// Breakers A up B down C up (B starts down)
eq(L.flipBreaker(s, 0), 'up');
eq(L.flipBreaker(s, 2), 'power-on');
eq(s.powerOn, true); eq(s.stage, 5);

// Door order, with a reset
eq(L.pressDoorIcon(s, 'key'), 'reset');
for (const icon of ['clock', 'key', 'magnet', 'gear']) eq(L.pressDoorIcon(s, icon), 'accepted');
eq(L.pressDoorIcon(s, 'switch'), 'escaped');
eq(s.escaped, true);

// Score / timer / hints
let s2 = L.createState();
L.useHint(s2); L.tick(s2, 60);
eq(L.score(s2), 10000 - 600 - 250);
L.tick(s2, 1000);
eq(s2.timedOut, true);

// Out-of-order guards
let s3 = L.createState();
eq(L.cycleDial(s3, 0), 'locked');
eq(L.pressDoorIcon(s3, 'clock'), 'locked');
eq(L.flipBreaker(s3, 0), 'locked');

console.log(`logic tests: ${n} passed`);
