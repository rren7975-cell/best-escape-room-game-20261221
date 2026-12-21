// MINUTE HAND — The Clockmaker's Escape.
// One fixed workshop, six chained mouse-only puzzles, 8-minute clock.
(function () {
  'use strict';
  var L = window.MinuteHandLogic, A = window.MinuteHandAudio;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 1280, H = 720;

  var params = new URLSearchParams(location.search);
  var shot = params.get('shot'); // title | clock | magnet | door | win

  var state = L.createState();
  var started = false;           // timer runs after first click on title
  var drag = null;               // {kind:'tile'|'gear'|'magnet', id, x, y, ox, oy}
  var mouse = { x: 0, y: 0 };
  var message = '';
  var messageUntil = 0;
  var hintLevel = 0, hintStage = -1;
  var shake = 0;
  var particles = [];
  var doorOpenAnim = 0;
  var lastTickSecond = -1;
  var best = null;
  try { best = JSON.parse(localStorage.getItem('minute-hand-best') || 'null'); } catch (e) { best = null; }

  // ---- layout -------------------------------------------------------------
  var CLOCK = { x: 655, y: 302, r: 188 };
  var DOOR = { x: 56, y: 108, w: 238, h: 492 };
  var BREAKER = { x: 330, y: 150, w: 118, h: 196 };
  var CABINET = { x: 928, y: 118, w: 292, h: 222 };
  var BENCH = { x: 884, y: 452, w: 356, h: 26 };
  var TOOLBOX = { x: 930, y: 372, w: 196, h: 82 };
  var GRATE = { x: 512, y: 618, w: 286, h: 62 };
  var TILE_HOME = { IV: { x: 392, y: 540 }, VII: { x: 486, y: 540 }, IX: { x: 580, y: 540 } };
  var GEAR_HOME = { small: { x: 968, y: 392, r: 26 }, medium: { x: 1052, y: 386, r: 34 }, large: { x: 1150, y: 378, r: 44 } };
  var PEGS = [{ x: 990, y: 228, r: 26 }, { x: 1074, y: 228, r: 34 }, { x: 1162, y: 228, r: 44 }];
  var NUMERALS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  var OBJECTIVES = [
    'The clock is missing three numerals. Drag IV, VII and IX home.',
    'A brass key! The toolbox dials remember the clock hands: red, blue, green.',
    'Drag the magnet across the floor grate — walk the silver key to the slot.',
    'Silver key, gear cabinet. Small, medium, large — left to right.',
    'The gears turn. Set the breakers to follow the lit wire: A up, B down, C up.',
    'Power! Press the door icons in the order you used them.',
    'Escaped.'
  ];
  var HINTS = [
    ['Three brass tiles sit on the shelf under the clock.', 'IV belongs at 4, VII at 7, IX at 9.', 'Drag each tile onto its glowing slot.'],
    ['Click each dial to cycle its colour.', 'Match the glowing hands: red, blue, green.', 'Then click the keyhole to turn the brass key.'],
    ['Hold the magnet and drag slowly over the grate.', 'The key follows the magnet — guide it right, then down.', 'Bring the key to the round slot at the grate\'s right end.'],
    ['Click the cabinet to unlock it with the silver key.', 'Drag gears onto the pegs: small, medium, large.', 'The plaque outline shows the order: small to large.'],
    ['Click a switch to flip it.', 'Follow the brass wire: A up, B down, C up.', 'A and C up, B down — the door sockets will light.'],
    ['Think back through everything you touched.', 'Clock first, then the key, the magnet, the gear…', 'Clock, key, magnet, gear, switch.'],
    ['', '', '']
  ];

  function numeralPos(i) {
    var a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    return { x: CLOCK.x + Math.cos(a) * (CLOCK.r - 44), y: CLOCK.y + Math.sin(a) * (CLOCK.r - 44) };
  }
  function slotOf(numeral) { return numeralPos(NUMERALS.indexOf(numeral)); }

  function say(text, secs) { message = text; messageUntil = performance.now() + (secs || 3.2) * 1000; }
  function burst(x, y, color, n) {
    for (var i = 0; i < (n || 22); i++) {
      var a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 190;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0.9, color: color, r: 2 + Math.random() * 3 });
    }
  }

  // ---- drawing helpers ------------------------------------------------------
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  function text(str, x, y, size, color, align, weight, font) {
    ctx.font = (weight || '700') + ' ' + size + 'px ' + (font || 'Georgia, serif');
    ctx.fillStyle = color; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }
  function glow(x, y, r, color, alpha) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
  }
  function gearPath(x, y, r, teeth, rot) {
    ctx.beginPath();
    for (var i = 0; i < teeth; i++) {
      var a0 = rot + (i / teeth) * Math.PI * 2, step = Math.PI * 2 / teeth;
      var pts = [[a0, r * 0.82], [a0 + step * 0.28, r * 0.82], [a0 + step * 0.38, r], [a0 + step * 0.62, r], [a0 + step * 0.72, r * 0.82]];
      pts.forEach(function (p, j) {
        var px = x + Math.cos(p[0]) * p[1], py = y + Math.sin(p[0]) * p[1];
        if (i === 0 && j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
    }
    ctx.closePath();
  }
  function drawGear(x, y, r, rot, fill, stroke) {
    gearPath(x, y, r, 9, rot);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = stroke; ctx.stroke();
    circle(x, y, r * 0.34); ctx.fillStyle = '#241a10'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = stroke; ctx.stroke();
    for (var i = 0; i < 4; i++) {
      var a = rot + i * Math.PI / 2;
      circle(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.13);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill();
    }
  }
  function drawKey(x, y, scale, color, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(scale, scale);
    ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineCap = 'round';
    circle(-16, 0, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(30, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(20, 11); ctx.moveTo(30, 0); ctx.lineTo(30, 14); ctx.stroke();
    ctx.restore();
  }
  function drawMagnet(x, y, scale, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(scale, scale);
    ctx.lineWidth = 13; ctx.lineCap = 'butt';
    ctx.strokeStyle = '#c33b3b';
    ctx.beginPath(); ctx.arc(0, 0, 17, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(-17, 18); ctx.moveTo(17, 0); ctx.lineTo(17, 18); ctx.stroke();
    ctx.fillStyle = '#e8ecf2';
    ctx.fillRect(-23.5, 12, 13, 12); ctx.fillRect(10.5, 12, 13, 12);
    ctx.restore();
  }
  function drawIcon(kind, x, y, s, color) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    if (kind === 'clock') {
      circle(0, 0, 15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -10); ctx.moveTo(0, 0); ctx.lineTo(7, 4); ctx.stroke();
    } else if (kind === 'key') {
      circle(-9, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(16, 0); ctx.moveTo(10, 0); ctx.lineTo(10, 7); ctx.moveTo(16, 0); ctx.lineTo(16, 9); ctx.stroke();
    } else if (kind === 'magnet') {
      ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, -2, 11, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-11, -2); ctx.lineTo(-11, 12); ctx.moveTo(11, -2); ctx.lineTo(11, 12); ctx.stroke();
    } else if (kind === 'gear') {
      gearPath(0, 0, 16, 8, 0.2); ctx.stroke();
      circle(0, 0, 5); ctx.stroke();
    } else if (kind === 'switch') {
      rr(-8, -15, 16, 30, 4); ctx.stroke();
      circle(0, -6, 4.5); ctx.fill();
    }
    ctx.restore();
  }

  // ---- scene ----------------------------------------------------------------
  function drawRoom(now) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#22303c'); g.addColorStop(0.62, '#1a2733'); g.addColorStop(1, '#10161f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // wallpaper stripes + picture rail
    ctx.fillStyle = 'rgba(255,255,255,.028)';
    for (var x = 0; x < W; x += 64) ctx.fillRect(x, 0, 30, 566);
    ctx.fillStyle = '#2c1f14'; ctx.fillRect(0, 556, W, 12);
    ctx.fillStyle = 'rgba(255,196,110,.16)'; ctx.fillRect(0, 556, W, 2);
    // floor planks
    var fg = ctx.createLinearGradient(0, 568, 0, H);
    fg.addColorStop(0, '#3a2a1b'); fg.addColorStop(1, '#1d140c');
    ctx.fillStyle = fg; ctx.fillRect(0, 568, W, H - 568);
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 2;
    for (var i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(i * 170 - 60, H); ctx.lineTo(i * 150 + 40, 568); ctx.stroke(); }
    // rug
    ctx.save(); ctx.translate(640, 656); ctx.scale(1, 0.32);
    circle(0, 0, 330); ctx.fillStyle = '#5d2430'; ctx.fill();
    circle(0, 0, 292); ctx.strokeStyle = '#c8a24a'; ctx.lineWidth = 7; ctx.stroke();
    circle(0, 0, 238); ctx.strokeStyle = 'rgba(200,162,74,.5)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
    // hanging lamp
    ctx.strokeStyle = '#0d0d0d'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(640, 0); ctx.lineTo(640, 46); ctx.stroke();
    var lg = ctx.createLinearGradient(0, 40, 0, 92);
    lg.addColorStop(0, '#8a6a2f'); lg.addColorStop(1, '#5c451e');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(596, 92); ctx.lineTo(684, 92); ctx.lineTo(656, 44); ctx.lineTo(624, 44); ctx.closePath(); ctx.fill();
    circle(640, 96, 13); ctx.fillStyle = '#ffd98a'; ctx.fill();
    glow(640, 110, 420, 'rgba(255,190,100,1)', 0.20 + Math.sin(now / 700) * 0.015);
    // framed blueprint left of clock
    ctx.fillStyle = '#15222e'; rr(330, 372, 118, 150, 4); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#6b5326'; ctx.stroke();
    ctx.strokeStyle = 'rgba(150,200,230,.75)'; ctx.lineWidth = 2;
    circle(389, 432, 34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(389, 432); ctx.lineTo(389, 406); ctx.moveTo(389, 432); ctx.lineTo(408, 444); ctx.stroke();
    for (var b = 0; b < 4; b++) { ctx.beginPath(); ctx.moveTo(346, 486 + b * 9); ctx.lineTo(432 - b * 14, 486 + b * 9); ctx.stroke(); }
  }

  function drawDoor(now) {
    var open = doorOpenAnim;
    // daylight behind
    if (open > 0) {
      var dg = ctx.createLinearGradient(DOOR.x, 0, DOOR.x + DOOR.w, 0);
      dg.addColorStop(0, '#fff3cf'); dg.addColorStop(1, '#ffc46e');
      ctx.fillStyle = dg; ctx.fillRect(DOOR.x, DOOR.y, DOOR.w, DOOR.h);
      glow(DOOR.x + DOOR.w / 2, DOOR.y + 240, 360, 'rgba(255,214,130,1)', 0.55 * open);
    }
    var squeeze = 1 - open * 0.86;
    ctx.save();
    ctx.translate(DOOR.x, 0); ctx.scale(squeeze, 1); ctx.translate(-DOOR.x, 0);
    var g = ctx.createLinearGradient(DOOR.x, 0, DOOR.x + DOOR.w, 0);
    g.addColorStop(0, '#7e2727'); g.addColorStop(0.5, '#a03434'); g.addColorStop(1, '#6d1f1f');
    ctx.fillStyle = g; rr(DOOR.x, DOOR.y, DOOR.w, DOOR.h, 10); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = '#3d1414'; ctx.stroke();
    // panels
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.35)';
    [[DOOR.x + 26, DOOR.y + 30, DOOR.w - 52, 168], [DOOR.x + 26, DOOR.y + 300, DOOR.w - 52, 150]].forEach(function (p) {
      rr(p[0], p[1], p[2], p[3], 8); ctx.stroke();
      rr(p[0] + 10, p[1] + 10, p[2] - 20, p[3] - 20, 6); ctx.stroke();
    });
    // EXIT sign
    ctx.fillStyle = '#20140c'; rr(DOOR.x + 62, DOOR.y + 44, 114, 40, 6); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#c8a24a'; ctx.stroke();
    text('EXIT', DOOR.x + DOOR.w / 2, DOOR.y + 65, 27, state.powerOn ? '#7dff9a' : '#8a7a55', 'center', '800', 'Arial, sans-serif');
    // five-icon lock plate
    var plateY = DOOR.y + 222;
    ctx.fillStyle = '#2a2016'; rr(DOOR.x + 18, plateY, DOOR.w - 36, 62, 10); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#c8a24a'; ctx.stroke();
    L.DOOR_ORDER.forEach(function (icon, i) {
      var ix = DOOR.x + 40 + i * 40, iy = plateY + 31;
      var lit = state.doorPresses.length > i;
      var active = state.stage === 5;
      circle(ix, iy, 19);
      ctx.fillStyle = lit ? '#3f6b35' : (active ? '#4a3a1e' : '#33291a'); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = lit ? '#7dff9a' : (active ? '#ffd98a' : '#7a6535'); ctx.stroke();
      if (active && !lit) glow(ix, iy, 30, 'rgba(255,210,120,1)', 0.25 + Math.sin(now / 260 + i) * 0.12);
      drawIcon(icon, ix, iy, 0.82, lit ? '#c9ffd2' : (active ? '#ffe9b8' : '#a68d55'));
    });
    // knob
    circle(DOOR.x + DOOR.w - 34, DOOR.y + 262, 13);
    var kg = ctx.createRadialGradient(DOOR.x + DOOR.w - 38, DOOR.y + 258, 2, DOOR.x + DOOR.w - 34, DOOR.y + 262, 14);
    kg.addColorStop(0, '#ffe9b8'); kg.addColorStop(1, '#8a6a2f');
    ctx.fillStyle = kg; ctx.fill();
    ctx.restore();
    // frame
    ctx.lineWidth = 10; ctx.strokeStyle = '#2c1f14';
    ctx.strokeRect(DOOR.x - 6, DOOR.y - 6, DOOR.w + 12, DOOR.h + 12);
  }

  function drawClock(now) {
    // pendulum case below
    ctx.fillStyle = '#33241a'; rr(CLOCK.x - 52, CLOCK.y + CLOCK.r - 26, 104, 150, 10); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#1d130c'; ctx.stroke();
    var swing = Math.sin(now / 620) * 0.34;
    ctx.save(); ctx.translate(CLOCK.x, CLOCK.y + CLOCK.r - 8); ctx.rotate(swing);
    ctx.strokeStyle = '#c8a24a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 104); ctx.stroke();
    circle(0, 118, 24);
    var pg = ctx.createRadialGradient(-7, 110, 3, 0, 118, 25);
    pg.addColorStop(0, '#ffe9b8'); pg.addColorStop(1, '#8a6a2f');
    ctx.fillStyle = pg; ctx.fill();
    ctx.restore();
    // rim + face
    circle(CLOCK.x, CLOCK.y, CLOCK.r + 14);
    var rg = ctx.createRadialGradient(CLOCK.x - 70, CLOCK.y - 80, 40, CLOCK.x, CLOCK.y, CLOCK.r + 16);
    rg.addColorStop(0, '#7a5a2c'); rg.addColorStop(0.75, '#543d1e'); rg.addColorStop(1, '#33240f');
    ctx.fillStyle = rg; ctx.fill();
    circle(CLOCK.x, CLOCK.y, CLOCK.r);
    var fg = ctx.createRadialGradient(CLOCK.x - 60, CLOCK.y - 70, 30, CLOCK.x, CLOCK.y, CLOCK.r);
    fg.addColorStop(0, '#fdf6e0'); fg.addColorStop(0.8, '#f3e5c3'); fg.addColorStop(1, '#e2cd9c');
    ctx.fillStyle = fg; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#8a6a2f'; ctx.stroke();
    // minute ticks
    for (var i = 0; i < 60; i++) {
      var a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
      ctx.strokeStyle = big ? '#5c451e' : 'rgba(92,69,30,.45)';
      ctx.lineWidth = big ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(CLOCK.x + Math.cos(a) * (CLOCK.r - (big ? 20 : 13)), CLOCK.y + Math.sin(a) * (CLOCK.r - (big ? 20 : 13)));
      ctx.lineTo(CLOCK.x + Math.cos(a) * (CLOCK.r - 6), CLOCK.y + Math.sin(a) * (CLOCK.r - 6));
      ctx.stroke();
    }
    // numerals / missing slots
    NUMERALS.forEach(function (num, i) {
      var p = numeralPos(i);
      var missing = L.TILES.indexOf(num) >= 0 && !state.tilesPlaced[num];
      if (missing) {
        var pulse = state.stage === 0 ? 0.5 + Math.sin(now / 300) * 0.3 : 0.35;
        rr(p.x - 30, p.y - 21, 60, 42, 8);
        ctx.fillStyle = 'rgba(122,84,32,.16)'; ctx.fill();
        ctx.save(); ctx.globalAlpha = pulse + 0.3;
        ctx.setLineDash([6, 5]); ctx.lineWidth = 2.5; ctx.strokeStyle = '#a03434'; ctx.stroke();
        ctx.restore();
        text('?', p.x, p.y + 1, 24, 'rgba(160,52,52,.65)');
      } else {
        var justPlaced = L.TILES.indexOf(num) >= 0;
        text(num, p.x, p.y + 1, num.length > 2 ? 30 : 36, justPlaced ? '#7e2727' : '#3a2c16');
      }
    });
    // hands: frozen at 3:30 until restored, then live + colour clue glow
    var restored = state.stage >= 1;
    var hourA = ((3 + 30 / 60) / 12) * Math.PI * 2;
    var minA = (30 / 60) * Math.PI * 2;
    var secA = restored ? ((now / 1000) % 60) / 60 * Math.PI * 2 : (42 / 60) * Math.PI * 2;
    function hand(angle, len, wdt, color) {
      ctx.save(); ctx.translate(CLOCK.x, CLOCK.y); ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(-wdt, 18); ctx.lineTo(0, -len); ctx.lineTo(wdt, 18); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    if (restored && state.stage === 1) {
      // colour clue: three glowing dots at 3 (red) 6 (blue) 9 (green)
      [[3, '#e04848'], [6, '#3f7fe0'], [9, '#3fae5a']].forEach(function (c) {
        var p = numeralPos(c[0]);
        glow(p.x, p.y, 44, c[1], 0.5 + Math.sin(now / 240) * 0.2);
        circle(p.x, p.y + 30, 8); ctx.fillStyle = c[1]; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      });
    }
    hand(hourA, 96, 11, '#2c2114');
    hand(minA, 142, 8, '#2c2114');
    ctx.strokeStyle = '#a03434'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(CLOCK.x - Math.sin(secA) * 34, CLOCK.y + Math.cos(secA) * 34);
    ctx.lineTo(CLOCK.x + Math.sin(secA) * 152, CLOCK.y - Math.cos(secA) * 152);
    ctx.stroke();
    circle(CLOCK.x, CLOCK.y, 13); ctx.fillStyle = '#8a6a2f'; ctx.fill();
    circle(CLOCK.x, CLOCK.y, 6); ctx.fillStyle = '#33240f'; ctx.fill();
    text('TEMPVS FVGIT', CLOCK.x, CLOCK.y - 78, 17, 'rgba(92,69,30,.75)', 'center', '700');
  }

  function drawBreakers(now) {
    ctx.fillStyle = '#26313d'; rr(BREAKER.x, BREAKER.y, BREAKER.w, BREAKER.h, 10); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#141c24'; ctx.stroke();
    text('POWER', BREAKER.x + BREAKER.w / 2, BREAKER.y + 24, 16, '#c8d4e2', 'center', '800', 'Arial, sans-serif');
    // brass wire showing the correct path (up-down-up)
    ctx.strokeStyle = state.stage >= 4 ? '#ffd98a' : 'rgba(200,162,74,.55)';
    ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath();
    var wy = BREAKER.y + 58;
    ctx.moveTo(BREAKER.x + 14, wy + 26);
    ctx.lineTo(BREAKER.x + 34, wy); ctx.lineTo(BREAKER.x + 59, wy + 26);
    ctx.lineTo(BREAKER.x + 84, wy); ctx.lineTo(BREAKER.x + 104, wy + 26);
    ctx.stroke();
    ['A', 'B', 'C'].forEach(function (label, i) {
      var cx = BREAKER.x + 34 + i * 25, cy = BREAKER.y + 128;
      var up = state.breakers[i];
      ctx.fillStyle = '#141c24'; rr(cx - 11, cy - 34, 22, 68, 6); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = state.stage === 4 ? '#ffd98a' : '#3d4c5c'; ctx.stroke();
      var hy = up ? cy - 17 : cy + 17;
      ctx.fillStyle = up ? '#3fae5a' : '#a03434'; rr(cx - 8, hy - 13, 16, 26, 5); ctx.fill();
      text(label, cx, cy + 52, 17, '#c8d4e2', 'center', '800', 'Arial, sans-serif');
    });
    if (state.powerOn) glow(BREAKER.x + BREAKER.w / 2, BREAKER.y + 90, 120, 'rgba(125,255,154,1)', 0.22);
    else if (state.stage === 4) glow(BREAKER.x + BREAKER.w / 2, BREAKER.y + 110, 110, 'rgba(255,210,120,1)', 0.16 + Math.sin(now / 300) * 0.06);
  }

  function drawCabinet(now) {
    ctx.fillStyle = '#33241a'; rr(CABINET.x, CABINET.y, CABINET.w, CABINET.h, 10); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = '#1d130c'; ctx.stroke();
    ctx.fillStyle = '#241a10'; rr(CABINET.x + 14, CABINET.y + 14, CABINET.w - 28, CABINET.h - 28, 8); ctx.fill();
    text('GEAR CABINET', CABINET.x + CABINET.w / 2, CABINET.y + 34, 16, '#c8a24a', 'center', '800', 'Arial, sans-serif');
    if (!state.cabinetOpen) {
      // glass doors + silver keyhole
      ctx.fillStyle = 'rgba(150,190,220,.10)';
      rr(CABINET.x + 22, CABINET.y + 52, CABINET.w / 2 - 28, CABINET.h - 74, 6); ctx.fill();
      rr(CABINET.x + CABINET.w / 2 + 6, CABINET.y + 52, CABINET.w / 2 - 28, CABINET.h - 74, 6); ctx.fill();
      PEGS.forEach(function (p, i) {
        ctx.save(); ctx.globalAlpha = 0.4;
        drawGear(p.x, p.y, p.r, now / 4000 + i, '#6b5326', '#3a2c16');
        ctx.restore();
      });
      var kx = CABINET.x + CABINET.w / 2, ky = CABINET.y + CABINET.h - 44;
      circle(kx, ky, 17); ctx.fillStyle = '#c9d2dc'; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#5c6a78'; ctx.stroke();
      circle(kx, ky - 3, 5); ctx.fillStyle = '#241a10'; ctx.fill();
      ctx.fillStyle = '#241a10'; ctx.fillRect(kx - 3, ky, 6, 11);
      if (state.stage === 3) glow(kx, ky, 52, 'rgba(255,210,120,1)', 0.3 + Math.sin(now / 280) * 0.14);
    } else {
      // pegs with size outlines
      PEGS.forEach(function (p, i) {
        ctx.save(); ctx.setLineDash([5, 5]);
        circle(p.x, p.y, p.r + 4);
        ctx.lineWidth = 2.5; ctx.strokeStyle = state.gearsPlaced[i] ? 'rgba(125,255,154,.7)' : 'rgba(255,217,138,.8)';
        ctx.stroke(); ctx.restore();
        circle(p.x, p.y, 7); ctx.fillStyle = '#8a6a2f'; ctx.fill();
        if (state.gearsPlaced[i]) {
          var spin = state.stage >= 4 ? now / 900 * (i % 2 ? -1 : 1) : 0.3;
          drawGear(p.x, p.y, p.r, spin, '#c8a24a', '#6b5326');
        }
      });
      text('small → medium → large', CABINET.x + CABINET.w / 2, CABINET.y + CABINET.h - 30, 15, '#a68d55');
    }
  }

  function drawBench(now) {
    // jars + books on cabinet top shelf area / bench back
    var jarCols = ['#3f7fe0', '#3fae5a', '#c33b3b'];
    jarCols.forEach(function (c, i) {
      var jx = 1168 + i * 0; // placeholder replaced below
    });
    // table
    ctx.fillStyle = '#4a3520'; rr(BENCH.x, BENCH.y, BENCH.w, BENCH.h, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,138,.25)'; ctx.fillRect(BENCH.x, BENCH.y, BENCH.w, 3);
    ctx.fillStyle = '#33241a';
    ctx.fillRect(BENCH.x + 18, BENCH.y + BENCH.h, 16, 122);
    ctx.fillRect(BENCH.x + BENCH.w - 34, BENCH.y + BENCH.h, 16, 122);
    // coloured jars
    jarCols.forEach(function (c, i) {
      var jx = 1182 + (i - 1) * 30, jy = BENCH.y - 34;
      ctx.fillStyle = 'rgba(200,220,240,.18)'; rr(jx - 13, jy - 26, 26, 52, 7); ctx.fill();
      ctx.fillStyle = c; rr(jx - 10, jy - 6, 20, 30, 5); ctx.fill();
      ctx.fillStyle = '#6b5326'; ctx.fillRect(jx - 11, jy - 32, 22, 8);
    });
    // desk lamp
    ctx.strokeStyle = '#1d130c'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(896, BENCH.y); ctx.lineTo(916, BENCH.y - 74); ctx.lineTo(956, BENCH.y - 96); ctx.stroke();
    ctx.fillStyle = '#2e5d4b';
    ctx.beginPath(); ctx.moveTo(934, BENCH.y - 78); ctx.lineTo(986, BENCH.y - 78); ctx.lineTo(968, BENCH.y - 112); ctx.lineTo(948, BENCH.y - 112); ctx.closePath(); ctx.fill();
    glow(960, BENCH.y - 60, 190, 'rgba(255,214,140,1)', 0.20);
    // toolbox with colour dials
    var tb = TOOLBOX;
    var tg = ctx.createLinearGradient(0, tb.y, 0, tb.y + tb.h);
    tg.addColorStop(0, state.toolboxOpen ? '#5d6b78' : '#8a3030');
    tg.addColorStop(1, state.toolboxOpen ? '#3d4854' : '#5d1f1f');
    ctx.fillStyle = tg; rr(tb.x, tb.y, tb.w, tb.h, 9); ctx.fill();
    ctx.lineWidth = 3.5; ctx.strokeStyle = '#241a10'; ctx.stroke();
    if (state.toolboxOpen) {
      ctx.fillStyle = '#2c343d'; rr(tb.x - 6, tb.y - 34, tb.w + 12, 30, 8); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#241a10'; ctx.stroke();
      text('MAGNET TAKEN', tb.x + tb.w / 2, tb.y + 44, 16, '#c9d2dc', 'center', '800', 'Arial, sans-serif');
    } else {
      ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(tb.x, tb.y + 22, tb.w, 4);
      ctx.strokeStyle = '#241a10'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(tb.x + tb.w / 2, tb.y + 4, 30, Math.PI, 0); ctx.stroke();
      // dials
      var colMap = { grey: '#7a8a9a', red: '#e04848', blue: '#3f7fe0', green: '#3fae5a', amber: '#e0a83f' };
      state.dials.forEach(function (d, i) {
        var dx = tb.x + 42 + i * 42, dy = tb.y + 52;
        circle(dx, dy, 16); ctx.fillStyle = colMap[L.DIAL_COLORS[d]]; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = state.stage === 1 ? '#ffe9b8' : '#241a10'; ctx.stroke();
        circle(dx, dy, 4.5); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fill();
      });
      // keyhole
      var kx = tb.x + tb.w - 30, ky = tb.y + 52;
      circle(kx, ky, 13); ctx.fillStyle = '#c8a24a'; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#241a10'; ctx.stroke();
      circle(kx, ky - 2, 4); ctx.fillStyle = '#241a10'; ctx.fill();
      ctx.fillRect(kx - 2.5, ky, 5, 9);
      if (state.stage === 1) glow(tb.x + tb.w / 2, tb.y + 48, 130, 'rgba(255,210,120,1)', 0.18 + Math.sin(now / 300) * 0.07);
    }
  }

  function drawShelfAndTiles(now) {
    // shelf under clock holding the brass tiles (stage 0)
    ctx.fillStyle = '#4a3520'; rr(356, 576, 330, 14, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,138,.22)'; ctx.fillRect(356, 576, 330, 3);
    L.TILES.forEach(function (num) {
      if (state.tilesPlaced[num]) return;
      if (drag && drag.kind === 'tile' && drag.id === num) return;
      var h = TILE_HOME[num];
      drawTile(num, h.x, h.y, state.stage === 0);
    });
    if (state.stage === 0) glow(521, 540, 210, 'rgba(255,210,120,1)', 0.13 + Math.sin(now / 320) * 0.05);
  }
  function drawTile(num, x, y, active) {
    ctx.save(); ctx.translate(x, y);
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
    var g = ctx.createLinearGradient(0, -24, 0, 24);
    g.addColorStop(0, '#e8c877'); g.addColorStop(1, '#a87f34');
    ctx.fillStyle = g; rr(-34, -24, 68, 48, 9); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.lineWidth = 2.5; ctx.strokeStyle = active ? '#ffe9b8' : '#6b5326'; ctx.stroke();
    text(num, 0, 2, 27, '#3a2c16');
    ctx.restore();
  }

  var grateKey = { x: GRATE.x + 46, y: GRATE.y + 32 };
  function drawGrate(now) {
    ctx.fillStyle = '#14181f'; rr(GRATE.x, GRATE.y, GRATE.w, GRATE.h, 8); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#3d4854'; ctx.stroke();
    // extraction slot
    circle(GRATE.x + GRATE.w - 34, GRATE.y + 32, 19);
    ctx.fillStyle = state.grateKeyOut ? '#1d3a24' : '#0c0f14'; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = state.stage === 2 ? '#7dff9a' : '#3d4854'; ctx.stroke();
    if (state.stage === 2) glow(GRATE.x + GRATE.w - 34, GRATE.y + 32, 46, 'rgba(125,255,154,1)', 0.3 + Math.sin(now / 280) * 0.13);
    // silver key under bars
    if (!state.grateKeyOut) drawKey(grateKey.x, grateKey.y, 0.95, '#d7e0ea', -0.25);
    // bars
    ctx.fillStyle = '#4a5866';
    for (var i = 0; i < 9; i++) ctx.fillRect(GRATE.x + 16 + i * 30, GRATE.y + 5, 9, GRATE.h - 10);
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    for (var j = 0; j < 9; j++) ctx.fillRect(GRATE.x + 16 + j * 30, GRATE.y + 5, 3, GRATE.h - 10);
    text('FLOOR GRATE', GRATE.x + 70, GRATE.y - 13, 12, 'rgba(200,212,226,.55)', 'center', '800', 'Arial, sans-serif');
  }

  function drawLooseGears(now) {
    if (!state.cabinetOpen || state.stage !== 3) return;
    L.GEARS.forEach(function (name) {
      var peg = L.GEARS.indexOf(name);
      if (state.gearsPlaced[peg]) return;
      if (drag && drag.kind === 'gear' && drag.id === name) return;
      var h = GEAR_HOME[name];
      drawGear(h.x, h.y, h.r, 0.4, '#c8a24a', '#6b5326');
    });
  }

  function drawInventory(now) {
    var items = [];
    if (state.hasBrassKey && !state.toolboxOpen) items.push(['key', '#e8c877', 'BRASS KEY']);
    if (state.hasMagnet && state.stage === 2) items.push(['magnet', '#e04848', 'MAGNET']);
    if (state.hasSilverKey && !state.cabinetOpen) items.push(['key', '#d7e0ea', 'SILVER KEY']);
    items.forEach(function (it, i) {
      var x = 66 + i * 118, y = 652;
      ctx.fillStyle = 'rgba(16,22,31,.82)'; rr(x - 52, y - 30, 104, 60, 10); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(200,162,74,.65)'; ctx.stroke();
      if (it[0] === 'key') drawKey(x, y - 8, 0.8, it[1], 0);
      else drawMagnet(x, y - 10, 0.85, 0);
      text(it[2], x, y + 19, 11.5, '#e8d9b0', 'center', '800', 'Arial, sans-serif');
    });
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }

  function drawHUD(now) {
    // top bar
    ctx.fillStyle = 'rgba(10,14,20,.78)'; ctx.fillRect(0, 0, W, 58);
    ctx.fillStyle = 'rgba(200,162,74,.5)'; ctx.fillRect(0, 58, W, 2);
    text('MINUTE HAND', 26, 30, 24, '#f3e5c3', 'left', '800');
    text('THE CLOCKMAKER\'S ESCAPE', 238, 31, 13, '#a68d55', 'left', '800', 'Arial, sans-serif');
    // progress pips
    for (var i = 0; i < 6; i++) {
      var px = 520 + i * 42;
      circle(px, 29, 13);
      ctx.fillStyle = state.stage > i ? '#3fae5a' : (state.stage === i ? '#e8c877' : '#2c3742'); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,233,184,.6)'; ctx.stroke();
      drawIcon(L.DOOR_ORDER[Math.min(i, 4)], px, 29, 0.55, state.stage >= i ? '#1d130c' : '#5c6a78');
      if (i === 5) { /* last pip is the door itself */ }
    }
    var remain = L.TIME_LIMIT - state.elapsed;
    var urgent = started && remain < 60 && !state.escaped;
    text('⏱ ' + fmtTime(remain), 920, 30, 27, urgent ? (Math.floor(now / 400) % 2 ? '#ff6b6b' : '#ffb3b3') : '#f3e5c3', 'center', '800', 'Arial, sans-serif');
    text('SCORE ' + L.score(state).toLocaleString('en-US'), 1064, 30, 19, '#e8d9b0', 'center', '800', 'Arial, sans-serif');
    // hint + mute buttons
    drawButton(1150, 10, 52, 38, '💡', 'hint');
    drawButton(1212, 10, 52, 38, A.isMuted() ? '🔇' : '🔊', 'mute');
    // objective banner
    if (started && !state.escaped && !state.timedOut) {
      ctx.fillStyle = 'rgba(10,14,20,.82)'; rr(290, 668, 700, 42, 21); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(200,162,74,.55)'; ctx.stroke();
      var obj = (hintStage === state.stage && hintLevel > 0)
        ? 'Hint: ' + HINTS[state.stage][hintLevel - 1]
        : OBJECTIVES[state.stage];
      text(obj, 640, 690, obj.length > 78 ? 16.5 : 18.5, hintStage === state.stage && hintLevel > 0 ? '#ffe9b8' : '#f3e5c3');
    }
    if (message && performance.now() < messageUntil) {
      ctx.save(); ctx.globalAlpha = Math.min(1, (messageUntil - performance.now()) / 500);
      ctx.fillStyle = 'rgba(20,14,8,.88)'; rr(390, 76, 500, 44, 12); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#c8a24a'; ctx.stroke();
      text(message, 640, 99, 20, '#ffe9b8');
      ctx.restore();
    }
  }
  function drawButton(x, y, w, h, label, id) {
    var hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    ctx.fillStyle = hover ? '#3d3423' : '#241f16'; rr(x, y, w, h, 9); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(200,162,74,.7)'; ctx.stroke();
    text(label, x + w / 2, y + h / 2 + 1, 19, '#f3e5c3');
  }

  function drawTitle(now) {
    ctx.fillStyle = 'rgba(8,10,15,.55)'; ctx.fillRect(0, 0, W, H);
    glow(640, 300, 520, 'rgba(255,196,110,1)', 0.20);
    text('THE CLOCKMAKER HAS LOCKED YOU IN', 640, 168, 21, '#e8c877', 'center', '800', 'Arial, sans-serif');
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    text('MINUTE HAND', 640, 248, 104, '#fdf6e0', 'center', '800');
    ctx.restore();
    text('— THE CLOCKMAKER\'S ESCAPE —', 640, 318, 26, '#e8c877', 'center', '700');
    text('Six chained puzzles. One giant clock. Eight minutes.', 640, 372, 23, '#e8d9b0');
    text('Drag the missing numerals home — then follow what each lock gives you.', 640, 406, 19, 'rgba(232,217,176,.85)');
    var pulse = 1 + Math.sin(now / 320) * 0.03;
    ctx.save(); ctx.translate(640, 492); ctx.scale(pulse, pulse);
    ctx.fillStyle = '#a03434'; rr(-170, -36, 340, 72, 16); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#ffe9b8'; ctx.stroke();
    text('▶  START THE CLOCK', 0, 2, 27, '#fff3cf', 'center', '800', 'Arial, sans-serif');
    ctx.restore();
    if (best) text('Best escape: ' + fmtTime(best.time) + '  ·  ' + best.score.toLocaleString('en-US') + ' pts', 640, 566, 18, '#a68d55', 'center', '700', 'Arial, sans-serif');
    text('Mouse / touch only · 💡 hints cost 250 · wrong moves cost 100', 640, 606, 16, 'rgba(200,212,226,.75)', 'center', '600', 'Arial, sans-serif');
  }

  function drawEnd(now) {
    if (state.escaped) {
      ctx.fillStyle = 'rgba(20,16,8,.45)'; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(700, 300); ctx.rotate(-0.06);
      ctx.lineWidth = 6; ctx.strokeStyle = '#7dff9a'; rr(-300, -78, 600, 156, 18); ctx.stroke();
      text('ESCAPED!', 0, -18, 84, '#c9ffd2', 'center', '800');
      text('in ' + fmtTime(state.elapsed) + '  ·  ' + L.score(state).toLocaleString('en-US') + ' points', 0, 44, 27, '#f3e5c3', 'center', '700', 'Arial, sans-serif');
      ctx.restore();
      if (best) text('Best: ' + fmtTime(best.time) + ' · ' + best.score.toLocaleString('en-US') + ' pts', 700, 448, 19, '#e8d9b0', 'center', '700', 'Arial, sans-serif');
      ctx.fillStyle = '#a03434'; rr(560, 486, 280, 62, 14); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffe9b8'; ctx.stroke();
      text('↻  PLAY AGAIN', 700, 518, 24, '#fff3cf', 'center', '800', 'Arial, sans-serif');
    } else if (state.timedOut) {
      ctx.fillStyle = 'rgba(8,10,15,.72)'; ctx.fillRect(0, 0, W, H);
      text('THE MINUTE HAND RAN OUT', 640, 280, 54, '#ffb3b3', 'center', '800');
      text('The workshop keeps its secret… this time.', 640, 340, 22, '#e8d9b0');
      ctx.fillStyle = '#a03434'; rr(500, 400, 280, 62, 14); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffe9b8'; ctx.stroke();
      text('↻  TRY AGAIN', 640, 432, 24, '#fff3cf', 'center', '800', 'Arial, sans-serif');
    }
  }

  function drawDrag(now) {
    if (!drag) return;
    if (drag.kind === 'tile') drawTile(drag.id, drag.x, drag.y, true);
    else if (drag.kind === 'gear') drawGear(drag.x, drag.y, GEAR_HOME[drag.id].r, now / 500, '#e8c877', '#6b5326');
    else if (drag.kind === 'magnet') {
      drawMagnet(drag.x, drag.y, 1.25, 0);
      // field rings
      ctx.save(); ctx.globalAlpha = 0.35 + Math.sin(now / 160) * 0.15;
      circle(drag.x, drag.y + 16, 44); ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffb3b3'; ctx.stroke();
      ctx.restore();
    }
  }
  function drawParticles(dt) {
    particles = particles.filter(function (p) { return p.life > 0; });
    particles.forEach(function (p) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
      ctx.save(); ctx.globalAlpha = Math.max(0, p.life);
      circle(p.x, p.y, p.r); ctx.fillStyle = p.color; ctx.fill();
      ctx.restore();
    });
  }

  // ---- interaction ------------------------------------------------------------
  function toGame(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function inRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

  function reset() {
    state = L.createState();
    started = true; drag = null; hintLevel = 0; hintStage = -1;
    doorOpenAnim = 0; grateKey = { x: GRATE.x + 46, y: GRATE.y + 32 };
    say('The clock is missing three numerals…', 3.4);
  }

  function onDown(p) {
    A.unlock();
    if (!started) {
      if (p.x > 470 && p.x < 810 && p.y > 456 && p.y < 528) {
        started = true; A.chime();
        say('Eight minutes. Restore the clock!', 3);
      }
      return;
    }
    if (state.escaped) {
      if (p.x > 560 && p.x < 840 && p.y > 486 && p.y < 548) { reset(); A.click(); }
      return;
    }
    if (state.timedOut) {
      if (p.x > 500 && p.x < 780 && p.y > 400 && p.y < 462) { reset(); A.click(); }
      return;
    }
    // HUD buttons
    if (inRect(p, { x: 1150, y: 10, w: 52, h: 38 })) {
      if (hintStage !== state.stage) { hintStage = state.stage; hintLevel = 0; }
      if (hintLevel < 3) { hintLevel++; L.useHint(state); }
      A.click(); return;
    }
    if (inRect(p, { x: 1212, y: 10, w: 52, h: 38 })) { A.toggleMute(); return; }

    if (state.stage === 0) {
      for (var i = 0; i < L.TILES.length; i++) {
        var num = L.TILES[i];
        if (state.tilesPlaced[num]) continue;
        if (dist(p, TILE_HOME[num]) < 46) {
          drag = { kind: 'tile', id: num, x: p.x, y: p.y };
          A.pick(); return;
        }
      }
    }
    if (state.stage === 1 && inRect(p, TOOLBOX)) {
      // dials first
      for (var d = 0; d < 3; d++) {
        var dx = TOOLBOX.x + 42 + d * 42, dy = TOOLBOX.y + 52;
        if (dist(p, { x: dx, y: dy }) < 24) {
          var col = L.cycleDial(state, d);
          A.click(); say('Dial ' + (d + 1) + ': ' + col, 1.4);
          return;
        }
      }
      var kx = TOOLBOX.x + TOOLBOX.w - 30, ky = TOOLBOX.y + 52;
      if (dist(p, { x: kx, y: ky }) < 26) {
        var r = L.tryToolbox(state);
        if (r === 'open') {
          A.unlockSound(); burst(TOOLBOX.x + TOOLBOX.w / 2, TOOLBOX.y, '#e8c877', 26);
          say('The toolbox springs open — a magnet!', 3.4);
        } else { A.wrong(); shake = 7; say('Locked. The dials must match the clock hands.', 2.8); }
        return;
      }
      say('Click the dials, then turn the brass key.', 2.4);
      return;
    }
    if (state.stage === 2) {
      // magnet lives in inventory / near grate; grab anywhere near grate or inventory
      if (inRect(p, { x: GRATE.x - 30, y: GRATE.y - 70, w: GRATE.w + 60, h: GRATE.h + 90 }) ||
          dist(p, { x: 66, y: 644 }) < 70) {
        drag = { kind: 'magnet', id: 'magnet', x: p.x, y: p.y };
        A.pick(); return;
      }
    }
    if (state.stage === 3) {
      if (!state.cabinetOpen && inRect(p, CABINET)) {
        if (L.openCabinet(state) === 'open') {
          A.unlockSound(); burst(CABINET.x + CABINET.w / 2, CABINET.y + 120, '#d7e0ea', 24);
          say('Cabinet open. Three gears, three pegs.', 3);
        }
        return;
      }
      if (state.cabinetOpen) {
        for (var gi = 0; gi < L.GEARS.length; gi++) {
          var name = L.GEARS[gi];
          if (state.gearsPlaced[gi]) continue;
          if (dist(p, GEAR_HOME[name]) < GEAR_HOME[name].r + 16) {
            drag = { kind: 'gear', id: name, x: p.x, y: p.y };
            A.pick(); return;
          }
        }
      }
    }
    if (state.stage === 4 && inRect(p, BREAKER)) {
      for (var bi = 0; bi < 3; bi++) {
        var bx = BREAKER.x + 34 + bi * 25;
        if (Math.abs(p.x - bx) < 16 && p.y > BREAKER.y + 80 && p.y < BREAKER.y + 180) {
          var br = L.flipBreaker(state, bi);
          A.breaker(state.breakers[bi]);
          if (br === 'power-on') {
            A.power(); burst(DOOR.x + DOOR.w / 2, DOOR.y + 250, '#7dff9a', 34);
            say('Power! The door lock is awake.', 3.4);
          }
          return;
        }
      }
      return;
    }
    if (state.stage === 5 && inRect(p, DOOR)) {
      var plateY = DOOR.y + 222;
      for (var di = 0; di < 5; di++) {
        var ix = DOOR.x + 40 + di * 40, iy = plateY + 31;
        if (dist(p, { x: ix, y: iy }) < 26) {
          var before = state.doorPresses.length;
          var dr = L.pressDoorIcon(state, L.DOOR_ORDER[di]);
          if (dr === 'accepted') { A.doorIcon(before); burst(ix, iy, '#7dff9a', 14); }
          else if (dr === 'escaped') {
            A.escape(); say('The door swings open!', 4);
            var sc = L.score(state);
            if (!best || sc > best.score) {
              best = { time: Math.floor(state.elapsed), score: sc };
              try { localStorage.setItem('minute-hand-best', JSON.stringify(best)); } catch (e) {}
            }
          } else { A.wrong(); shake = 8; say('Wrong order — the lock resets. Think back…', 3); }
          return;
        }
      }
      say('Press the five icons in the order you used them.', 2.6);
      return;
    }
    // flavour clicks
    if (dist(p, CLOCK) < CLOCK.r) say(state.stage === 0 ? 'Frozen at 3:30. Three numerals are gone.' : 'It ticks again. Red, blue, green…', 2.6);
    else if (inRect(p, DOOR)) say('Locked. Five brass sockets, no power.', 2.6);
    else if (inRect(p, CABINET)) say('A gear cabinet. Silver keyhole.', 2.4);
    else if (inRect(p, GRATE)) say('Something silver glints under the grate…', 2.4);
  }

  function onMove(p) {
    mouse = p;
    if (!drag) return;
    drag.x = p.x; drag.y = p.y;
    if (drag.kind === 'magnet' && state.stage === 2 && !state.grateKeyOut) {
      var target = { x: p.x, y: Math.min(Math.max(p.y + 26, GRATE.y + 14), GRATE.y + GRATE.h - 14) };
      var d = dist(grateKey, target);
      if (d < 120) {
        grateKey.x += (target.x - grateKey.x) * 0.24;
        grateKey.y += (target.y - grateKey.y) * 0.24;
        grateKey.x = Math.min(Math.max(grateKey.x, GRATE.x + 24), GRATE.x + GRATE.w - 24);
        if (Math.random() < 0.25) A.scrape();
      }
      var slot = { x: GRATE.x + GRATE.w - 34, y: GRATE.y + 32 };
      if (dist(grateKey, slot) < 36) {
        if (L.extractGrateKey(state, true) === 'key-out') {
          A.unlockSound(); burst(slot.x, slot.y, '#d7e0ea', 30);
          say('The silver key pops free!', 3.2);
          drag = null;
        }
      }
    }
  }

  function onUp(p) {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.kind === 'tile') {
      var slot = slotOf(d.id);
      var nearest = null, nd = 1e9;
      L.TILES.forEach(function (num) {
        var dd = dist(p, slotOf(num));
        if (dd < nd) { nd = dd; nearest = num; }
      });
      if (nd < 62) {
        var r = L.placeTile(state, d.id, nearest);
        if (r === 'placed') { A.place(); burst(slot.x, slot.y, '#e8c877', 18); say(d.id + ' clicks home.', 2); }
        else if (r === 'clock-complete') {
          A.chime(); burst(CLOCK.x, CLOCK.y, '#ffd98a', 46);
          say('The clock chimes — a brass key drops!', 3.6);
        } else { A.wrong(); shake = 7; say(d.id + ' does not belong there.', 2.4); }
      }
    } else if (d.kind === 'gear') {
      var peg = -1, pd = 1e9;
      PEGS.forEach(function (pg, i) {
        var dd = dist(p, pg);
        if (dd < pd) { pd = dd; peg = i; }
      });
      if (pd < 70) {
        var gr = L.placeGear(state, d.id, peg);
        if (gr === 'placed') { A.gear(); burst(PEGS[peg].x, PEGS[peg].y, '#e8c877', 18); }
        else if (gr === 'gears-complete') {
          A.chime(); burst(CABINET.x + CABINET.w / 2, CABINET.y + 110, '#ffd98a', 40);
          say('The gears mesh and turn! Now the breakers.', 3.6);
        } else { A.wrong(); shake = 7; say('That gear does not fit that peg.', 2.4); }
      }
    } else if (d.kind === 'magnet') {
      if (state.stage === 2) say('Keep dragging — walk the key to the green slot.', 2.6);
    }
  }

  canvas.addEventListener('pointerdown', function (e) { onDown(toGame(e)); });
  canvas.addEventListener('pointermove', function (e) { onMove(toGame(e)); });
  canvas.addEventListener('pointerup', function (e) { onUp(toGame(e)); });
  canvas.addEventListener('pointercancel', function () { drag = null; });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'm' || e.key === 'M') A.toggleMute();
    if ((e.key === 'Enter' || e.key === ' ') && !started) { started = true; A.unlock(); A.chime(); }
    if ((e.key === 'r' || e.key === 'R') && (state.escaped || state.timedOut)) reset();
  });

  // ---- screenshot staging -----------------------------------------------------
  function stageShot(name) {
    started = true;
    if (name === 'title') { started = false; return; }
    if (name === 'clock') { state.elapsed = 74; return; }
    // advance through puzzles for later shots
    L.TILES.forEach(function (t) { L.placeTile(state, t, t); });
    if (name === 'toolbox') { state.elapsed = 150; return; }
    L.cycleDial(state, 0); L.cycleDial(state, 1); L.cycleDial(state, 1);
    L.cycleDial(state, 2); L.cycleDial(state, 2); L.cycleDial(state, 2);
    L.tryToolbox(state);
    if (name === 'magnet') {
      state.elapsed = 226;
      grateKey = { x: GRATE.x + 176, y: GRATE.y + 32 };
      drag = { kind: 'magnet', id: 'magnet', x: GRATE.x + 176, y: GRATE.y - 34 };
      return;
    }
    L.extractGrateKey(state, true);
    L.openCabinet(state);
    L.placeGear(state, 'small', 0); L.placeGear(state, 'medium', 1);
    if (name === 'gears') { state.elapsed = 318; return; }
    L.placeGear(state, 'large', 2);
    L.flipBreaker(state, 0); L.flipBreaker(state, 2);
    if (name === 'door') {
      state.elapsed = 402;
      L.pressDoorIcon(state, 'clock'); L.pressDoorIcon(state, 'key'); L.pressDoorIcon(state, 'magnet');
      return;
    }
    if (name === 'win') {
      state.elapsed = 431;
      L.DOOR_ORDER.forEach(function (i) { L.pressDoorIcon(state, i); });
      doorOpenAnim = 1;
      best = { time: 431, score: L.score(state) };
    }
  }
  if (shot) stageShot(shot);

  // ---- main loop ----------------------------------------------------------------
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (started && !state.escaped && !state.timedOut && !shot) {
      L.tick(state, dt);
      var sec = Math.floor(state.elapsed);
      if (sec !== lastTickSecond) {
        lastTickSecond = sec;
        if (L.TIME_LIMIT - state.elapsed < 31) A.tick();
      }
      if (state.timedOut) { A.wrong(); }
    }
    if (state.escaped && doorOpenAnim < 1) doorOpenAnim = Math.min(1, doorOpenAnim + dt * 0.7);
    shake = Math.max(0, shake - dt * 26);

    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawRoom(now);
    drawDoor(now);
    drawBreakers(now);
    drawClock(now);
    drawCabinet(now);
    drawBench(now);
    drawShelfAndTiles(now);
    drawLooseGears(now);
    drawGrate(now);
    drawInventory(now);
    drawDrag(now);
    drawParticles(dt);
    ctx.restore();
    drawHUD(now);
    if (!started) drawTitle(now);
    drawEnd(now);
    if (shot) window.__shotReady = true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
