// MINUTE HAND — fully synthesized WebAudio, no assets.
(function (global) {
  'use strict';
  var ctx = null, muted = false, master = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return ctx;
  }

  function tone(freq, dur, type, vol, when, slideTo) {
    if (muted || !ensure()) return;
    var t = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, when) {
    if (muted || !ensure()) return;
    var t = ctx.currentTime + (when || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.value = filterFreq || 1200; f.Q.value = 0.8;
    var g = ctx.createGain(); g.gain.value = vol || 0.15;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }

  var api = {
    unlock: function () { ensure(); },
    toggleMute: function () { muted = !muted; return muted; },
    isMuted: function () { return muted; },
    click: function () { tone(880, 0.06, 'triangle', 0.12); noise(0.03, 0.05, 3000); },
    pick: function () { tone(520, 0.09, 'triangle', 0.14, 0, 760); },
    place: function () { tone(340, 0.12, 'triangle', 0.2); tone(680, 0.16, 'sine', 0.16, 0.05); noise(0.05, 0.08, 900); },
    wrong: function () { tone(150, 0.22, 'sawtooth', 0.1, 0, 110); noise(0.08, 0.06, 300); },
    chime: function () { [659, 784, 988, 1319].forEach(function (f, i) { tone(f, 0.5, 'sine', 0.16, i * 0.09); }); },
    unlockSound: function () { noise(0.06, 0.12, 2400); tone(1180, 0.1, 'square', 0.05, 0.05); tone(790, 0.18, 'triangle', 0.16, 0.12); },
    scrape: function () { noise(0.18, 0.07, 700); },
    gear: function () { tone(220, 0.08, 'square', 0.07); tone(330, 0.1, 'square', 0.06, 0.07); noise(0.05, 0.08, 1600, 0.02); },
    breaker: function (up) { noise(0.04, 0.16, 2000); tone(up ? 420 : 260, 0.1, 'square', 0.08, 0.03); },
    power: function () { tone(98, 0.7, 'sawtooth', 0.06, 0, 196); [523, 659, 784].forEach(function (f, i) { tone(f, 0.4, 'triangle', 0.14, 0.15 + i * 0.1); }); },
    doorIcon: function (i) { tone(440 * Math.pow(1.122, i * 2), 0.25, 'sine', 0.18); },
    escape: function () {
      noise(0.8, 0.1, 500);
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.7, 'triangle', 0.18, 0.2 + i * 0.13); });
    },
    tick: function () { tone(1500, 0.03, 'square', 0.035); }
  };
  global.MinuteHandAudio = api;
})(typeof window !== 'undefined' ? window : globalThis);
