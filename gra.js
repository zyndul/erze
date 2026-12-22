/* Erze – gra do Szlamowych gier (Ściek nr 16, Oskar Żyndul).
   Pion 360x640, sterowanie: przeciąganie palcem / myszką albo strzałki. */
(function () {
'use strict';

// ---------- Podstawy ----------
var W = 360, H = 640;
var cv = document.getElementById('gra'), ctx = cv.getContext('2d');
cv.width = W * 2; cv.height = H * 2;
ctx.setTransform(2, 0, 0, 2, 0, 0);
ctx.imageSmoothingEnabled = false;

var P = { papier: '#f1e9d8', tusz: '#4a3f30', linia: '#8a7b66', krem: '#faf6ea', serce: '#e0404f', sercePuste: '#cfc6b4', zolty: '#f2c14e' };
// Czcionki zahardkodowane jako bezszeryfowe (na Androidzie "cursive" dawało nieczytelne zawijasy)
var HAND = 'Roboto, "Segoe UI", Arial, Helvetica, sans-serif', MONO = 'Roboto, "Segoe UI", Arial, Helvetica, sans-serif';
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

// ---------- SDK portalu (opcjonalne) ----------
var szlam = null, run = null;
function emit(typ, dane) { if (run) { try { run.event(typ, dane); } catch (e) {} } }
if (window.SzlamGry) {
  SzlamGry.init({ game: 'erze' }).then(function (c) { szlam = c; wczytajUstawienia(); }).catch(function () { wczytajUstawienia(); });
} else { wczytajUstawienia(); }

function makeRng() {
  try {
    if (run && run.random) {
      var r = typeof run.random === 'function' ? run.random() : run.random;
      if (r && typeof r.float === 'function') return r;
    }
  } catch (e) {}
  return { float: Math.random, int: function (n) { return Math.floor(Math.random() * n); } };
}

// ---------- Ustawienia (muzyka / dźwięki) ----------
var muzykaOn = true, dzwiekiOn = true;
function zapiszUstawienia() {
  var v = { m: muzykaOn, s: dzwiekiOn };
  if (szlam) { try { szlam.save('ustawienia', v); } catch (e) {} }
  else { try { localStorage.setItem('szlam-gry:erze:ustawienia', JSON.stringify(v)); } catch (e) {} }
}
function wczytajUstawienia() {
  function ust(v) { if (v) { muzykaOn = v.m !== false; dzwiekiOn = v.s !== false; ustawMuzyke(); } }
  if (szlam) { szlam.load('ustawienia').then(ust).catch(function () {}); }
  else { try { ust(JSON.parse(localStorage.getItem('szlam-gry:erze:ustawienia'))); } catch (e) {} }
}

// ---------- Dźwięk (8-bit, syntezowany) + muzyka w pętli ----------
var AC = null, gMuz = null, gSfx = null, muzEl = null;
var GL_MUZ = 0.36;   // głośność muzyki (efekty dźwiękowe są głośniejsze)
function uruchomMuzyke() {
  if (muzEl && muzykaOn && muzEl.paused) { var p = muzEl.play(); if (p && p.catch) p.catch(function () {}); }
}
function zwyklaMuzyka(url) {
  muzEl = new Audio(url); muzEl.loop = true; muzEl.volume = GL_MUZ; muzEl.muted = !muzykaOn;
  uruchomMuzyke();
}
function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); uruchomMuzyke(); return; }
  var Ctor = window.AudioContext || window.webkitAudioContext;
  var url = (document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"')) ? 'audio/muzyka.ogg' : 'audio/muzyka.mp3';
  if (!Ctor) { AC = {}; zwyklaMuzyka(url); AC = null; return; }
  AC = new Ctor();
  gMuz = AC.createGain(); gMuz.gain.value = muzykaOn ? GL_MUZ : 0; gMuz.connect(AC.destination);
  gSfx = AC.createGain(); gSfx.gain.value = 1; gSfx.connect(AC.destination);
  if (location.protocol === 'file:') { zwyklaMuzyka(url); return; }   // z pliku fetch nie działa – zwykły <audio loop>
  // z serwera: pętla bez przerwy przez Web Audio; gdy się nie uda – zwykły <audio loop>
  fetch(url).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
    .then(function (b) { return new Promise(function (ok, err) { AC.decodeAudioData(b, ok, err); }); })
    .then(function (buf) { var s = AC.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(gMuz); s.start(0); })
    .catch(function () { zwyklaMuzyka(url); });
}
function ustawMuzyke() {
  if (gMuz) gMuz.gain.value = muzykaOn ? GL_MUZ : 0;
  if (muzEl) { muzEl.muted = !muzykaOn; if (muzykaOn) uruchomMuzyke(); else muzEl.pause(); }
}

function ton(typ, f0, f1, dur, vol, opoz) {
  if (!AC || !dzwiekiOn) return;
  var t0 = AC.currentTime + (opoz || 0), o = AC.createOscillator(), g = AC.createGain();
  o.type = typ; o.frequency.setValueAtTime(f0, t0);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(vol || 0.12, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(gSfx); o.start(t0); o.stop(t0 + dur + 0.03);
}
function szum(dur, vol, hp) {
  if (!AC || !dzwiekiOn) return;
  var n = Math.floor(AC.sampleRate * dur), b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0);
  for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  var s = AC.createBufferSource(); s.buffer = b;
  var f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 2000;
  var g = AC.createGain(); g.gain.setValueAtTime(vol || 0.1, AC.currentTime); g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
  s.connect(f); f.connect(g); g.connect(gSfx); s.start();
}
var sfx = {
  // bzzzz: piła z szybkim drganiem częstotliwości (LFO), która opada i cichnie
  bzz: function (d) {
    if (!AC || !dzwiekiOn) return;
    d = d || 0.4; var t0 = AC.currentTime, o = AC.createOscillator(), l = AC.createOscillator(), lg = AC.createGain(), g = AC.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(250, t0); o.frequency.linearRampToValueAtTime(140, t0 + d);
    l.frequency.value = 45; lg.gain.value = 45; l.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.11, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + d);
    o.connect(g); g.connect(gSfx); o.start(t0); l.start(t0); o.stop(t0 + d + 0.03); l.stop(t0 + d + 0.03);
  },
  pacKomar: function () { sfx.bzz(0.4); ton('square', 900, 200, 0.05, 0.08); },
  pacCma: function () { ton('sine', 150, 50, 0.14, 0.25); szum(0.05, 0.06, 300); },
  muga: function () { szum(0.55, 0.12, 1500); ton('sawtooth', 120, 60, 0.4, 0.05); },
  pudlo: function () { ton('square', 140, 100, 0.05, 0.05); },
  aua: function () { ton('square', 560, 330, 0.12, 0.12); ton('square', 420, 220, 0.18, 0.12, 0.1); },
  syk: function () { szum(0.5, 0.1, 3000); },
  pickup: function () { [660, 880, 1320].forEach(function (f, i) { ton('square', f, 0, 0.09, 0.1, i * 0.07); }); },
  nuta: function (l) { ton('square', [330, 392, 466, 554][l], 0, 0.14, 0.1); },
  plusk: function () { szum(0.45, 0.12, 500); ton('sine', 220, 80, 0.3, 0.15); },
  klik: function () { ton('square', 520, 880, 0.09, 0.1); },
  pisk: function () { ton('sawtooth', 1900, 900, 0.3, 0.1); ton('square', 1400, 760, 0.3, 0.05); },
  zycie: function () { ton('square', 330, 70, 0.4, 0.16); },
  wygrana: function () { [523, 659, 784, 1047].forEach(function (f, i) { ton('square', f, 0, 0.14, 0.1, i * 0.12); }); },
  koniec: function () { [392, 330, 262, 196].forEach(function (f, i) { ton('square', f, 0, 0.2, 0.1, i * 0.18); }); }
};

// ---------- Rysowanie: pomocnicze ----------
function rr(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(x, y, w, h, fill) { rr(x, y, w, h, 8); ctx.fillStyle = fill || P.krem; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = P.linia; ctx.stroke(); }
function tekst(s, x, y, rozm, kolor, al, mono) {
  ctx.font = 'bold ' + rozm + 'px ' + (mono ? MONO : HAND);
  ctx.fillStyle = kolor || P.tusz; ctx.textAlign = al || 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(s, x, y);
}
function zawin(s, maxW, rozm, mono) {
  ctx.font = 'bold ' + rozm + 'px ' + (mono ? MONO : HAND);
  var sl = s.split(' '), l = [], cur = '';
  sl.forEach(function (w) { var t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { l.push(cur); cur = w; } else cur = t; });
  if (cur) l.push(cur);
  return l;
}
function mk(w, h, f) { var c = document.createElement('canvas'); c.width = w; c.height = h; var g = c.getContext('2d'); f(function (col, x, y, ww, hh) { g.fillStyle = col; g.fillRect(x, y, ww, hh); }, g); return c; }
function serce(x, y, on) {
  ctx.fillStyle = on ? P.serce : P.sercePuste;
  [[1, 0, 2, 1], [4, 0, 2, 1], [0, 1, 7, 2], [1, 3, 5, 1], [2, 4, 3, 1], [3, 5, 1, 1]].forEach(function (r) { ctx.fillRect(x + r[0] * 3, y + r[1] * 3, r[2] * 3, r[3] * 3); });
}

// ---------- Sprity ----------
var SPR = {};
// Auto zza i z góry (v5): pług jest z przodu, więc auto przykrywa go i wystają tylko końcówki po bokach (+ 1 piksel nad szybą)
SPR.auto = mk(30, 17, function (R) {
  R('#f2c14e', 0, 1, 30, 8); R('#ffe08a', 0, 0, 30, 1); R('#b8860b', 0, 9, 30, 1);
  [0, 2, 27, 29].forEach(function (x) { R('#2b2f3a', x, 1, 1, 8); });
  R('#1d1f27', 4, 11, 3, 6); R('#1d1f27', 23, 11, 3, 6);
  R('#2b2f3a', 7, 1, 16, 2); R('#4a5a78', 8, 1, 3, 1);
  R('#5b8fe0', 6, 3, 18, 4); R('#8fb4f0', 6, 3, 18, 1);
  R('#2b2f3a', 6, 7, 18, 4); R('#3a6fc9', 13, 8, 4, 1); R('#5a3a24', 13, 9, 4, 2); R('#5a3a24', 12, 10, 1, 1); R('#5a3a24', 17, 10, 1, 1);
  R('#3a6fc9', 5, 11, 20, 4); R('#5b8fe0', 5, 11, 20, 1);
  R('#e0404f', 6, 12, 4, 2); R('#e0404f', 20, 12, 4, 2); R('#ff9a9a', 6, 12, 4, 1); R('#ff9a9a', 20, 12, 4, 1);
  R('#fff', 12, 13, 6, 2); R('#2b2f3a', 13, 14, 1, 1); R('#2b2f3a', 15, 14, 1, 1); R('#2b2f3a', 16, 14, 1, 1);
  R('#2d57a3', 5, 15, 20, 1);
});
// Dymek z myślami jak z komiksu: bardzo jasnoniebieski, falisty obrys, ogonek z kółek (pikselowo, liczone z sumy kół)
SPR.chmurka = mk(20, 13, function (R) {
  var K = [[5.5, 6.5, 4], [10, 4.2, 4.4], [14.5, 6.2, 4.2], [9, 8, 4], [3.5, 8, 2.8], [16.5, 8.5, 2.8], [8.5, 11.6, 1.3], [6.5, 12.3, 0.8]];
  function wew(x, y) { for (var i = 0; i < K.length; i++) { var dx = x + 0.5 - K[i][0], dy = y + 0.5 - K[i][1]; if (dx * dx + dy * dy <= K[i][2] * K[i][2]) return true; } return false; }
  for (var y = 0; y < 13; y++) for (var x = 0; x < 20; x++) {
    if (!wew(x, y)) continue;
    var brzeg = !wew(x - 1, y) || !wew(x + 1, y) || !wew(x, y - 1) || !wew(x, y + 1);
    R(brzeg ? '#6d8fb3' : '#e3f3ff', x, y, 1, 1);
  }
});

SPR.komar = mk(7, 5, function (R) { R('#2b2f3a', 1, 2, 5, 1); R('#2b2f3a', 0, 3, 1, 1); R('#cfd8e6', 2, 0, 2, 2); R('#cfd8e6', 4, 1, 2, 1); R('#e0404f', 6, 2, 1, 1); R('#2b2f3a', 2, 3, 1, 2); R('#2b2f3a', 4, 3, 1, 2); });
SPR.cma = mk(9, 6, function (R) { R('#5a3a24', 4, 1, 1, 4); R('#d6c3a0', 1, 0, 3, 4); R('#d6c3a0', 5, 0, 3, 4); R('#b59c78', 0, 3, 4, 2); R('#b59c78', 5, 3, 4, 2); R('#5a3a24', 2, 1, 1, 1); R('#5a3a24', 6, 1, 1, 1); });
SPR.packa = mk(10, 19, function (R) {
  R('#e0404f', 0, 0, 10, 10); R('#fbe3e3', 1, 1, 8, 8); R('#e0404f', 3, 1, 1, 8); R('#e0404f', 6, 1, 1, 8); R('#e0404f', 1, 3, 8, 1); R('#e0404f', 1, 6, 8, 1);
  R('#f2c14e', 4, 10, 2, 9); R('#c9962a', 4, 18, 2, 1);
});
SPR.twarz = mk(24, 28, function (R) {
  R('#1d1f27', 0, 21, 24, 7); R('#e3b68c', 8, 19, 8, 3);
  [[2, 8, 4, 14], [18, 8, 4, 14], [1, 10, 1, 3], [22, 12, 1, 3], [1, 16, 1, 3], [22, 18, 1, 3], [3, 22, 3, 1], [18, 22, 3, 1]].forEach(function (r) { R('#5a3a24', r[0], r[1], r[2], r[3]); });
  R('#f1c9a0', 6, 8, 12, 11); R('#e3b68c', 5, 12, 1, 3); R('#e3b68c', 18, 12, 1, 3);
  [[6, 16, 12, 4], [7, 15, 3, 1], [14, 15, 3, 1], [8, 20, 8, 1]].forEach(function (r) { R('#5a3a24', r[0], r[1], r[2], r[3]); });
  R('#a8565a', 10, 17, 4, 1); R('#d9a77c', 11, 14, 2, 2);
  [[7, 11, 4, 3], [13, 11, 4, 3], [11, 11, 2, 1], [6, 11, 1, 1], [17, 11, 1, 1]].forEach(function (r) { R('#1d1f27', r[0], r[1], r[2], r[3]); });
  R('#cfe8f5', 8, 12, 2, 1); R('#cfe8f5', 14, 12, 2, 1); R('#1d1f27', 9, 12, 1, 1); R('#1d1f27', 15, 12, 1, 1);
  R('#3a6fc9', 4, 0, 16, 6); R('#5b8fe0', 6, 1, 6, 1); R('#2d57a3', 3, 6, 18, 2);
});
SPR.rower = mk(18, 32, function (R) {
  R('#2b2f3a', 7, 0, 4, 10); R('#d9dce3', 8, 1, 2, 8); R('#2b2f3a', 7, 21, 4, 10); R('#d9dce3', 8, 22, 2, 8);
  R('#c0c4cc', 8, 9, 2, 3); R('#d7443f', 6, 11, 6, 3); R('#f06a60', 6, 11, 6, 1); R('#d7443f', 6, 19, 6, 3); R('#c0c4cc', 8, 22, 2, 1);
  R('#2b2f3a', 1, 10, 16, 2); R('#2b2f3a', 1, 8, 2, 4); R('#2b2f3a', 15, 8, 2, 4);
  R('#f1c9a0', 2, 8, 2, 3); R('#f1c9a0', 14, 8, 2, 3); R('#1d1f27', 3, 11, 3, 5); R('#1d1f27', 12, 11, 3, 5); R('#1d1f27', 5, 13, 8, 8);
  R('#1f2a44', 5, 20, 3, 3); R('#1f2a44', 10, 19, 3, 3); R('#6b4a2b', 3, 22, 3, 2); R('#6b4a2b', 12, 21, 3, 2);
  R('#5a3a24', 6, 12, 6, 2); R('#3a6fc9', 6, 8, 6, 5); R('#5b8fe0', 7, 9, 2, 1); R('#2d57a3', 7, 6, 4, 2);
});
SPR.mucha = mk(6, 6, function (R) { R('#2b2f3a', 2, 1, 2, 4); R('#cfd8e6', 0, 0, 2, 3); R('#cfd8e6', 4, 0, 2, 3); R('#e0404f', 2, 0, 2, 1); });
SPR.pszczola = mk(7, 7, function (R) { R('#ffd54a', 2, 1, 3, 5); R('#2b2f3a', 2, 2, 3, 1); R('#2b2f3a', 2, 4, 3, 1); R('#cfd8e6', 0, 0, 2, 3); R('#cfd8e6', 5, 0, 2, 3); R('#2b2f3a', 3, 6, 1, 1); });
SPR.butla = mk(5, 10, function (R) { R('#fff', 1, 0, 3, 2); R('#cfd8e6', 2, 2, 1, 1); R('#5b9bd5', 0, 3, 5, 7); R('#a9d1f5', 1, 4, 1, 5); R('#e6f1fa', 0, 6, 5, 2); });
SPR.zajac = mk(15, 11, function (R) {
  R('#fff', 0, 4, 2, 3); R('#b98a5a', 2, 3, 9, 5); R('#b98a5a', 3, 2, 6, 1); R('#b98a5a', 3, 8, 6, 1);
  R('#a47749', 1, 1, 3, 1); R('#a47749', 1, 9, 3, 1); R('#b98a5a', 11, 3, 4, 5); R('#222', 14, 4, 1, 1); R('#222', 14, 7, 1, 1);
  R('#a47749', 7, 0, 5, 1); R('#a47749', 7, 10, 5, 1); R('#b98a5a', 12, 1, 3, 1); R('#b98a5a', 12, 9, 3, 1);
});
// Kamienie: fasety (jasna góra, ciemny dół), cienki obrys, pęknięcie; dwa kształty dla różnorodności
function wiel(g, pts, col) { g.fillStyle = col; g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0] * 2, p[1] * 2); else g.moveTo(p[0] * 2, p[1] * 2); }); g.closePath(); g.fill(); }
SPR.kamien = mk(24, 18, function (R, g) {
  wiel(g, [[2, 1], [6, 0], [10, 1], [12, 4], [11, 8], [6, 9], [2, 8], [0, 5]], '#5b606b');
  wiel(g, [[2.6, 1.6], [6, 0.6], [9.6, 1.6], [11.4, 4], [10.5, 7.5], [6, 8.4], [2.5, 7.5], [0.7, 5]], '#8e939e');
  wiel(g, [[2.6, 1.6], [6, 0.6], [9.6, 1.6], [7, 4], [4, 5], [0.7, 5]], '#b9bdc7');
  wiel(g, [[7, 4], [11.4, 4], [10.5, 7.5], [6, 8.4], [5, 6]], '#666b77');
  g.strokeStyle = '#4a4e59'; g.lineWidth = 1; g.beginPath(); g.moveTo(11, 14); g.lineTo(13, 12); g.lineTo(12, 10); g.lineTo(15, 9); g.stroke();
  R('#e4e7ee', 8, 4, 2, 2);
});
SPR.kamien2 = mk(24, 16, function (R, g) {
  wiel(g, [[1, 2], [4, 0], [8, 1], [11, 3], [10, 6], [5, 7], [1, 6]], '#5b606b');
  wiel(g, [[1.6, 2.4], [4, 0.7], [7.8, 1.6], [10.4, 3.1], [9.6, 5.6], [5, 6.4], [1.6, 5.6]], '#8e939e');
  wiel(g, [[1.6, 2.4], [4, 0.7], [7.8, 1.6], [6, 3.5], [1.6, 4.4]], '#b9bdc7');
  wiel(g, [[6, 3.5], [10.4, 3.1], [9.6, 5.6], [5, 6.4]], '#666b77');
  R('#e4e7ee', 6, 3, 2, 2);
});
SPR.ucho = mk(2, 6, function (R) { R('#b98a5a', 0, 0, 2, 6); R('#e8b4b0', 0, 0, 1, 3); });
SPR.nuty = ['#e0404f', '#3a6fc9', '#f2c14e', '#4caf50'].map(function (c) {
  return mk(7, 9, function (R) { R(c, 3, 0, 1, 7); R(c, 4, 0, 3, 1); R(c, 5, 1, 2, 1); R(c, 6, 2, 1, 2); R(c, 0, 6, 4, 3); R(c, 1, 5, 2, 1); });
});

var MYSLI = ['Rzygam pracą', 'Dupa mnie boli', 'Jestem przegrywem', 'Znów się nie mogę zabrać', 'Nie stać mnie na koks', 'Stać mnie na koks',
  'Baba zła', 'Chłop zły', 'KAPITALIS!', 'AI odbiera nam radość z tworzenia', 'Nienawistna defekacja',
  'RAZEM znowu OSOBNO', 'Batyr jest najpiemkniejszy', 'Przemoc filosemicka', 'NO FUTURE', 'Oh shit, here we go again', 'Zawsze pod górkę :(',
  'Mdli mnie... to Polska', 'jestem PRAWDZIWYM STARYM ŚMIERDZĄCYM TIROWCEM', 'siedem dni na dupie gacie bez zmiany', 'Rozkraczył się Passat', 
  'chujnia', 'grzybnia', 'chujnia z grzybnią', 'ŁOJDYRYDY', 'Twoja stara pierze w rzece', 'Boga nie ma', 'buk jest', 'myśl chujowa testowa #1', 
  'myśl chujowa testowa #2', 'kociej mordy dostaniesz', 'czyraki na dupie', 'krzywa przegroda', 'premia roczna 21,37 zł', 'nie wiem co napisać', 
  'DOPRZO DUPOLSKO!1', 'Ksawery ma krzywe włosy', 'TROMTARDACJA!', 'no nie wiem'
];

// ---------- Stan gry ----------
var CONTINUE_START = 3;
var G = { poziom: 0, punkty: [0, 0, 0, 0, 0], continue_: CONTINUE_START, suma: 0 };
var scena = null, wstrzymana = false;
function idz(s) { scena = s; if (s.enter) s.enter(); }

// ---------- Poziomy: definicje ----------
var POZIOMY = [
  { tytul: ['„Wyczyścić łeb ze wszystkich', 'myśli chujowych.”'], instr: 'Przeciągnij palcem w lewo i w prawo i taranuj chmurki z myślami. Nie przepuść żadnej – za każdą ominiętą tracisz życie. Dojedź do chatki!', make: poziom1 },
  { tytul: ['„Zlatują się komary jebane.”'], instr: 'Stukaj w komary i ćmy, zanim dolecą do twarzy. Co 10 ubitych odpala się MUGA, która ubija wszystko naraz.', make: poziom2 },
  { tytul: ['„Rano ochoczo wsiadam na rower.”'], instr: 'Ukrywaj się w cieniu przed upałem, uciekaj przed muchami i pszczołami. Butelka daje życie.', make: poziom3 },
  { tytul: ['„Zając pod koła skoczył,', 'gdzie ja miałem oczy.”'], instr: 'Omijaj zające wyskakujące z krzaków i kamienie. Przetrwaj minutę.', make: poziom4 },
  { tytul: ['„Popełniłem tę głupią piosenkę.”'], instr: 'Stuknij kolumnę dokładnie wtedy, gdy nutka dotknie przerywanej linii. Za wcześnie albo za późno to skucha i strata życia. Każda trafiona nutka dopisuje kolejne słowa piosenki.', make: poziom5 }
];

// ---------- HUD ----------
var przyciskMuz = { x: 336, y: 22, r: 13 }, przyciskSfx = { x: 336, y: 52, r: 13 };
function ikonyPrzelacznikow() {
  [przyciskMuz, przyciskSfx].forEach(function (b, i) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.3); ctx.fillStyle = P.krem; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = P.linia; ctx.stroke();
    var on = i === 0 ? muzykaOn : dzwiekiOn;
    if (i === 0) {   // dwie ósemki połączone belką
      ctx.fillStyle = P.tusz;
      ctx.beginPath(); ctx.ellipse(b.x - 4, b.y + 5, 3.2, 2.4, -0.4, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.ellipse(b.x + 4.4, b.y + 3.5, 3.2, 2.4, -0.4, 0, 6.3); ctx.fill();
      ctx.fillRect(b.x - 2, b.y - 7, 1.8, 12.5); ctx.fillRect(b.x + 6.4, b.y - 8.5, 1.8, 12);
      ctx.beginPath(); ctx.moveTo(b.x - 2, b.y - 7); ctx.lineTo(b.x + 8.2, b.y - 8.5); ctx.lineTo(b.x + 8.2, b.y - 4.5); ctx.lineTo(b.x - 2, b.y - 3); ctx.closePath(); ctx.fill();
    }
    else {
      ctx.fillStyle = P.tusz; ctx.beginPath(); ctx.moveTo(b.x - 6, b.y - 2); ctx.lineTo(b.x - 2, b.y - 2); ctx.lineTo(b.x + 2, b.y - 6);
      ctx.lineTo(b.x + 2, b.y + 6); ctx.lineTo(b.x - 2, b.y + 2); ctx.lineTo(b.x - 6, b.y + 2); ctx.closePath(); ctx.fill();
      if (on) { ctx.beginPath(); ctx.arc(b.x + 3, b.y, 5, -1, 1); ctx.lineWidth = 1.5; ctx.strokeStyle = P.tusz; ctx.stroke(); }
    }
    if (!on) { ctx.beginPath(); ctx.moveTo(b.x - 9, b.y + 9); ctx.lineTo(b.x + 9, b.y - 9); ctx.lineWidth = 2.5; ctx.strokeStyle = P.serce; ctx.stroke(); }
  });
}
function trafiaPrzelacznik(x, y) {
  if (Math.hypot(x - przyciskMuz.x, y - przyciskMuz.y) < 18) { muzykaOn = !muzykaOn; ustawMuzyke(); zapiszUstawienia(); sfx.klik(); return true; }
  if (Math.hypot(x - przyciskSfx.x, y - przyciskSfx.y) < 18) { dzwiekiOn = !dzwiekiOn; zapiszUstawienia(); sfx.klik(); return true; }
  return false;
}
function plytkaTytulu(lines) {
  panel(12, 10, 300, 46, P.krem);
  if (lines.length === 1) tekst(lines[0], 162, 38, 13, P.tusz, 'center');
  else { tekst(lines[0], 162, 30, 12.5, P.tusz, 'center'); tekst(lines[1], 162, 47, 12.5, P.tusz, 'center'); }
}
function paskPostepu(p, ikonaDomek) {
  rr(24, 66, 276, 6, 3); ctx.fillStyle = '#e6e0d0'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = P.linia; ctx.stroke();
  ctx.fillStyle = '#7fae5e'; ctx.fillRect(25, 67, 274 * clamp(p, 0, 1), 4);
  ctx.fillStyle = '#3a6fc9'; ctx.fillRect(24 + 264 * clamp(p, 0, 1), 62, 12, 8);
  if (ikonaDomek) { ctx.fillStyle = '#d8c3a0'; ctx.fillRect(304, 62, 14, 10); ctx.fillStyle = '#c98f7a'; ctx.beginPath(); ctx.moveTo(302, 62); ctx.lineTo(311, 54); ctx.lineTo(320, 62); ctx.fill(); }
}
function zycia(n) { for (var i = 0; i < 5; i++) serce(12 + i * 26, 614, i < n); }
function przycisk(b) {
  rr(b.x, b.y, b.w, b.h, 10); ctx.fillStyle = b.kolor || P.zolty; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = P.linia; ctx.stroke();
  tekst(b.napis, b.x + b.w / 2, b.y + b.h / 2 + 6, 17, '#2b2418', 'center');
}
function wPrzycisku(b, x, y) { return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }
function tloPapier() { ctx.fillStyle = P.papier; ctx.fillRect(0, 0, W, H); }

// ---------- Poziom 1: auto ze spychaczem (fake-3D) ----------
function poziom1() {
  var rng = makeRng();
  var t = 0, zyc = 5, scroll = 0, carX = 180, target = 180, os = 0, etap = 'jazda', finT = 0;
  var chmurki = [], deco = [], iskry = [], blysk = 0, nastepna = 0.6, koniec = false, ostatnie = [];
  var HIT_Z = 1.02, CAR_Y = 540;   // chmurka jest oceniana na wysokości pługu (nowe auto jest niższe: pług ~y 540)
  function predkosc() { return 1.5 + 0.8 * Math.min(1, t / 60); }
  function pol(y) { return 4 + (y - 250) / 390 * 210; }   // szerokość drogi (połowa) w zależności od odległości
  function ekranY(z) { return 249 + 300 / z; }
  function rodzaj(tt) { return tt < 20 ? 'dom' : (tt < 40 ? 'drzewo' : (rng.float() < 0.3 ? 'jezioro' : 'las')); }
  function dodajDeco(z) { var s = rng.float() < 0.5 ? -1 : 1; deco.push({ z: z, u: s * (1.35 + rng.float() * 0.7), k: rodzaj(t + z / 1.3) }); }
  for (var z0 = 2.5; z0 < 30; z0 += 2.3) dodajDeco(z0);

  function losowaMysl() {
    var m; do { m = MYSLI[rng.int(MYSLI.length)]; } while (ostatnie.indexOf(m) >= 0);
    ostatnie.push(m); if (ostatnie.length > 5) ostatnie.shift();
    return m;
  }
  function nowaChmurka(u, z) {
    chmurki.push({ z: z, u: u, u0: u, amp: 0.05 + rng.float() * 0.22, w: 1.5 + rng.float() * 2, ph: rng.float() * 6.3, tekst: losowaMysl(), stan: 'jedzie', zdecydowana: false });
  }
  function spawn() {
    var u = (rng.float() * 2 - 1) * 0.85;
    nowaChmurka(u, 6);
    if (t > 12 && rng.float() < 0.3) nowaChmurka(u > 0 ? u - 0.95 : u + 0.95, 6.8);   // czasem para naraz
  }
  function utrataZycia() { zyc--; blysk = 0.35; sfx.zycie(); emit('zycie_stracone', { n: 1, zycia: zyc }); }
  function zakoncz(wygrana) { koniec = true; levelDone(wygrana, wygrana ? 40 * zyc : 0); }

  function update(dt) {
    t += dt; scroll += predkosc() * dt; blysk = Math.max(0, blysk - dt);
    os = osz(); if (os && etap === 'jazda') target = clamp(target + os * 280 * dt, 56, 304);
    if (etap === 'fin') target = 180;
    carX += (target - carX) * Math.min(1, dt * (etap === 'fin' ? 3 : 14));
    // spawn
    if (t < 54) { nastepna -= dt; if (nastepna <= 0) { spawn(); nastepna = 1.5 - 0.8 * (t / 54) + rng.float() * 0.3; } }
    // dekoracje
    var maxZ = 0;
    deco.forEach(function (d) { d.z -= predkosc() * dt; if (d.z > maxZ) maxZ = d.z; });
    deco = deco.filter(function (d) { return d.z > 0.5; });
    while (maxZ < 30) { maxZ += 2.3 * (0.7 + rng.float() * 0.6); dodajDeco(maxZ); }
    // chmurki
    chmurki.forEach(function (c) {
      if (c.stan === 'jedzie') {
        c.z -= predkosc() * dt;
        c.u = clamp(c.u0 + c.amp * Math.sin(t * c.w + c.ph), -0.95, 0.95);
        if (!c.zdecydowana && c.z <= HIT_Z) {
          c.zdecydowana = true;
          var cx = 180 + c.u * pol(ekranY(HIT_Z));
          if (Math.abs(cx - carX) < 72) {   // pług ma 120 px szerokości, chmurka ~120 px
            c.stan = 'leci'; c.x = cx; c.y = ekranY(HIT_Z) - 20; c.vx = (cx >= carX ? 1 : -1) * (300 + rng.float() * 140); c.vy = -120 - rng.float() * 80; c.rot = 0; c.vr = (cx >= carX ? 1 : -1) * 6;
            sfx.pisk(); emit('chmurka_trafiona', { n: 1 });
            for (var i = 0; i < 8; i++) iskry.push({ x: cx, y: c.y, vx: (rng.float() - 0.5) * 300, vy: (rng.float() - 0.7) * 260, t: 0.5 });
          } else { c.stan = 'ominieta'; utrataZycia(); }
        }
      } else if (c.stan === 'ominieta') { c.z -= predkosc() * dt; }
      else if (c.stan === 'leci') { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 500 * dt; c.rot += c.vr * dt; }
    });
    chmurki = chmurki.filter(function (c) { return c.stan === 'leci' ? (c.x > -120 && c.x < W + 120 && c.y < H + 80) : c.z > 0.65; });
    iskry.forEach(function (s) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 600 * dt; s.t -= dt; });
    iskry = iskry.filter(function (s) { return s.t > 0; });
    if (etap === 'fin') { finT += dt; if (finT >= 2.9 && !koniec) zakoncz(true); }   // finał: auto jedzie do końca drogi, do chatki
    else if (!koniec) {
      if (zyc <= 0) { zakoncz(false); }
      else if (t >= 60) { etap = 'fin'; finT = 0; }
    }
  }

  function skala(z) { return clamp(Math.round(11 / z), 2, 6); }
  function rysujChmurke(x, yDol, s, tx, rot) {
    var w = 20 * s, h = 13 * s;
    ctx.save(); ctx.translate(x, yDol - h / 2); if (rot) ctx.rotate(rot);
    ctx.drawImage(SPR.chmurka, -w / 2, -h / 2, w, h);
    if (s >= 3) {
      var wl = tx.length > 13 ? zawin(tx, 99999, 10).length : 1, lines = [tx];
      if (tx.length > 13) { var sl = tx.split(' '), best = 1, bd = 1e9; for (var i = 1; i < sl.length; i++) { var d = Math.abs(sl.slice(0, i).join(' ').length - sl.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } } lines = [sl.slice(0, best).join(' '), sl.slice(best).join(' ')]; }
      var mx = 0; lines.forEach(function (l) { mx = Math.max(mx, l.length); });
      var fs = Math.min(s * 2.9, (17 * s) / (mx * 0.6));
      if (fs >= 5.5) { ctx.font = 'bold ' + fs + 'px ' + MONO; ctx.fillStyle = '#2b3a55'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        lines.forEach(function (l, i) { ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * fs * 1.1 - 0.4 * s); }); }
    }
    ctx.restore();
  }
  function rysujDeco(d) {
    var y = ekranY(d.z), r = 45 / d.z, x = 180 + d.u * pol(y);
    if (r < 1.5) return;
    ctx.lineWidth = 2; ctx.strokeStyle = P.linia;
    if (d.k === 'dom') {
      ctx.fillStyle = '#d8c3a0'; ctx.fillRect(x - r * 0.8, y - r * 1.1, r * 1.6, r * 1.1); ctx.strokeRect(x - r * 0.8, y - r * 1.1, r * 1.6, r * 1.1);
      ctx.fillStyle = '#c98f7a'; ctx.beginPath(); ctx.moveTo(x - r * 0.95, y - r * 1.1); ctx.lineTo(x, y - r * 1.8); ctx.lineTo(x + r * 0.95, y - r * 1.1); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (d.k === 'jezioro') {
      ctx.fillStyle = '#bcd3da'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.7, r * 0.3, 0, 0, 6.3); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = '#bfae94'; ctx.fillRect(x - r * 0.11, y - r * 0.8, r * 0.22, r * 0.8);
      ctx.fillStyle = d.k === 'las' ? '#8fa77a' : '#a9bd93'; ctx.beginPath(); ctx.arc(x, y - r * 1.3, r, 0, 6.3); ctx.fill(); ctx.stroke();
    }
  }

  function draw() {
    var prog = t / 60;
    // niebo i horyzont
    ctx.fillStyle = '#d6e4e6'; ctx.fillRect(0, 0, W, 250);
    ctx.fillStyle = '#ecdfb4'; ctx.beginPath(); ctx.arc(276, 150, 26, 0, 6.3); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = P.linia; ctx.stroke();
    ctx.fillStyle = '#f8f4ea'; [[80, 110, 40, 12], [100, 102, 22, 11], [200, 70, 34, 10]].forEach(function (e) { ctx.beginPath(); ctx.ellipse(e[0], e[1], e[2], e[3], 0, 0, 6.3); ctx.fill(); ctx.stroke(); });
    var aMiasto = clamp((32 - t) / 12, 0, 1), aLas = clamp((t - 24) / 12, 0, 1);
    if (aMiasto > 0) { ctx.globalAlpha = aMiasto; ctx.fillStyle = '#cfcfd6';
      [[12, 215, 22, 35], [38, 198, 18, 52], [60, 222, 26, 28], [90, 208, 16, 42], [110, 228, 24, 22]].forEach(function (b) { ctx.fillRect(b[0], b[1], b[2], b[3]); ctx.strokeRect(b[0], b[1], b[2], b[3]); }); ctx.globalAlpha = 1; }
    if (aLas > 0) { ctx.globalAlpha = aLas; ctx.fillStyle = '#b3c79c'; ctx.beginPath(); ctx.moveTo(196, 250);
      [[205, 222], [220, 236], [232, 210], [248, 232], [262, 214], [276, 234], [292, 216], [306, 236], [328, 222], [360, 234]].forEach(function (p) { ctx.lineTo(p[0], p[1]); });
      ctx.lineTo(360, 250); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1; }
    // chatka na końcu drogi
    if (t > 40) { var sk = 1 + (t - 40) / 20 * 2.4; ctx.fillStyle = '#d8c3a0'; ctx.fillRect(180 - 4.5 * sk, 250 - 7 * sk, 9 * sk, 7 * sk); ctx.strokeRect(180 - 4.5 * sk, 250 - 7 * sk, 9 * sk, 7 * sk);
      ctx.fillStyle = '#c98f7a'; ctx.beginPath(); ctx.moveTo(180 - 5.5 * sk, 250 - 7 * sk); ctx.lineTo(180, 250 - 13 * sk); ctx.lineTo(180 + 5.5 * sk, 250 - 7 * sk); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    // grunt i droga wierszami (pasy zbliżają się do gracza)
    for (var y = 250; y < 640; y += 2) {
      var zz = 300 / (y - 249), faza = ((zz * 3 + scroll * 3) % 2 + 2) % 2 < 1;
      if (y < 268) faza = true;
      ctx.fillStyle = faza ? '#cfdcb4' : '#c3d4a4'; ctx.fillRect(0, y, W, 2);
      var p = pol(y);
      ctx.fillStyle = '#e6e6e8'; ctx.fillRect(180 - p, y, p * 2, 2);
      ctx.fillStyle = '#8a7b66'; ctx.fillRect(180 - p - 1, y, 2, 2); ctx.fillRect(180 + p - 1, y, 2, 2);
      if (y > 268 && ((zz * 1.5 + scroll * 1.5) % 2 + 2) % 2 < 1) { ctx.fillStyle = '#faf6ea'; ctx.fillRect(180 - Math.max(0.6, p * 0.03), y, Math.max(1.2, p * 0.06), 2); }
    }
    // obiekty z głębią (od najdalszych)
    var lista = [];
    deco.forEach(function (d) { lista.push({ z: d.z, f: function () { rysujDeco(d); } }); });
    chmurki.forEach(function (c) {
      if (c.stan === 'leci') lista.push({ z: 0.9, f: function () { rysujChmurke(c.x, c.y + 25, 6, c.tekst, c.rot); } });
      else lista.push({ z: c.z, f: function () { var s = skala(c.z); rysujChmurke(180 + c.u * pol(ekranY(c.z)), ekranY(c.z) + 4, s, c.tekst, 0); } });
    });
    lista.sort(function (a, b) { return b.z - a.z; });
    lista.forEach(function (o) { o.f(); });
    // auto
    var e = etap === 'fin' ? Math.min(1, finT / 2.5) : 0; e = e * e * (3 - 2 * e);
    var sc = 1 - 0.88 * e, aw = SPR.auto.width * 4 * sc, ah = SPR.auto.height * 4 * sc;
    var dol = 608 + (272 - 608) * e + Math.sin(t * 22) * 0.8 * (1 - e);   // na końcu auto odjeżdża w głąb drogi i maleje
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(carX, dol - 2, aw * 0.46, 6 * sc, 0, 0, 6.3); ctx.fill();
    ctx.drawImage(SPR.auto, carX - aw / 2, dol - ah, aw, ah);
    iskry.forEach(function (s) { ctx.fillStyle = '#f2c14e'; ctx.fillRect(s.x, s.y, 4, 4); });
    if (blysk > 0) { ctx.fillStyle = 'rgba(224,64,79,' + (blysk * 0.8) + ')'; ctx.fillRect(0, 0, W, H); }
    // HUD
    plytkaTytulu(POZIOMY[0].tytul); paskPostepu(prog, true); zycia(zyc); ikonyPrzelacznikow();
  }

  function ruch(x) { target = clamp(x, 56, 304); }
  return {
    update: update, draw: draw,
    ruch: function (x, y, wcisniety, mysz) { if (wcisniety || mysz) ruch(x); },
    klawisz: function (k, down) { if (k === 'ArrowLeft' || k === 'a') os = down ? -1 : (os === -1 ? 0 : os); if (k === 'ArrowRight' || k === 'd') os = down ? 1 : (os === 1 ? 0 : os); }
  };
}

// ---------- Wspólne dla leveli 2–5 ----------
function czasTxt(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); }
// skr (-1..1): skręt kierownicy w stronę ruchu; przednie koło z kierownicą obraca się, a cały rower leciutko się przechyla
function rowerRys(x, y, rot, sk, mig, skr) {
  if (mig) return;
  skr = skr || 0;
  ctx.save(); ctx.translate(x, y); ctx.rotate((rot || 0) + skr * 0.08);
  ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.ellipse(4, 4, 11 * sk / 3, 30 * sk / 3, 0, 0, 6.3); ctx.fill();
  ctx.drawImage(SPR.rower, 0, 12, 18, 20, -9 * sk, -4 * sk, 18 * sk, 20 * sk);   // tył roweru
  ctx.save(); ctx.translate(0, -5 * sk); ctx.rotate(skr * 0.4);                    // przód obraca się wokół osi kierownicy
  ctx.drawImage(SPR.rower, 0, 0, 18, 12, -9 * sk, -11 * sk, 18 * sk, 12 * sk);
  ctx.restore();
  ctx.restore();
}
// Korona drzewa z prostego IFS: 3 przekształcenia (skala, obrót, przesunięcie), punkty orbity = środki elips (kępy z naturalnymi prześwitami)
function ifsKorona(rng, R) {
  var mapy = [], baza = rng.float() * 6.28;
  for (var i = 0; i < 3; i++) {
    var a = baza + i * 2.094 + (rng.float() - 0.5) * 0.6;
    mapy.push({ s: 0.5 + rng.float() * 0.12, r: (rng.float() - 0.5) * 1.4, tx: Math.cos(a) * (0.55 + rng.float() * 0.2), ty: Math.sin(a) * (0.55 + rng.float() * 0.2) });
  }
  var x = 0, y = 0, pts = [];
  for (var n = 0; n < 34; n++) {
    var m = mapy[rng.int(3)], c = Math.cos(m.r), s = Math.sin(m.r), nx = m.s * (c * x - s * y) + m.tx, ny = m.s * (s * x + c * y) + m.ty;
    x = nx; y = ny; if (n >= 5) pts.push({ x: x, y: y, k: (n - 5) / 28 });
  }
  var mx = 0.01; pts.forEach(function (p) { mx = Math.max(mx, Math.hypot(p.x, p.y)); });
  return pts.map(function (p) {
    return { ox: p.x / mx * R * 0.72, oy: p.y / mx * R * 0.72, rx: R * (0.2 + rng.float() * 0.13), ry: R * (0.17 + rng.float() * 0.11), rot: rng.float() * 3.14, k: p.k };   // k: głębokość iteracji (liście na końcach kołyszą się mocniej)
  });
}
function paskCzasu(t, dlug, ikona) {
  paskPostepu(t / dlug, false);
  tekst(czasTxt(dlug - t), 306, 76, 9, P.tusz, 'left', true);
}

// ---------- Poziom 2: komary i ćmy (stukanie) ----------
function poziom2() {
  var rng = makeRng();
  var t = 0, zyc = 5, ubite = 0, odMugi = 0, RAZEM = 96, wyp = 0, atak = 0, nast = 0.8, wr = [], packi = [], blysk = 0, mBlysk = 0, koniec = false;
  var TW = { x: 180, y: 520 }, LAMPA = { x: 180, y: 128 }, MUGA = { x: 300, y: 566, r: 34 };
  function strac() { zyc--; blysk = 0.35; sfx.zycie(); emit('zycie_stracone', { zycia: zyc }); }
  function spawn() {
    var typ = rng.float() < 0.55 ? 'komar' : 'cma', ucieka = rng.float() < 0.3;
    var w = { typ: typ, ucieka: ucieka, stan: 'leci', ph: rng.float() * 6.3, ang: rng.float() * 6.3, orb: 0, jt: 0, jx: 0, jy: 0,
      wa: typ === 'komar' ? 30 + rng.float() * 70 : 55 + rng.float() * 80, pf: typ === 'komar' ? 5 + rng.float() * 8 : 3 + rng.float() * 5 };
    if (typ === 'cma' && rng.float() < 0.5) { w.stan = 'orbita'; w.orb = 0.8 + rng.float() * 1.2; w.x = LAMPA.x; w.y = LAMPA.y; }   // część ciem krąży przy lampie, reszta leci prosto do twarzy
    else {
      var s = rng.int(5);   // z góry, z boków, a czasem z dołu po bokach
      if (s <= 1) { w.x = rng.float() * 360; w.y = -20; }
      else if (s === 2) { w.x = -20; w.y = 40 + rng.float() * 260; }
      else if (s === 3) { w.x = 380; w.y = 40 + rng.float() * 260; }
      else { w.x = rng.float() < 0.5 ? -20 : 380; w.y = 360 + rng.float() * 220; }
    }
    w.v = typ === 'komar' ? 85 + rng.float() * 40 + t * 0.5 : 66 + rng.float() * 28 + t * 0.4;
    w.flee = 190 + rng.float() * 70;
    wr.push(w); wyp++; if (!ucieka) atak++;
    emit('wrog', { typ: typ, ucieka: ucieka ? 1 : 0 });
  }
  function fala() {   // czasem kilka robali naraz
    var n = 1 + (rng.float() < 0.6 ? rng.int(3) : 0) + (t > 12 && rng.float() < 0.4 ? 1 : 0) + (t > 30 && rng.float() < 0.3 ? 1 : 0);
    for (var i = 0; i < n && wyp < RAZEM; i++) spawn();
  }
  function zabij(w, muga) {
    w.usun = true; ubite++; if (!muga) odMugi++;
    emit('ubity', { typ: w.typ, muga: muga ? 1 : 0 });
  }
  function uzyjMuge() {
    var n = 0, ginace = []; wr.forEach(function (w) { if (!w.usun) { zabij(w, true); n++; ginace.push(w.typ); } });
    ginace.slice(0, 7).forEach(function (typ, i) { setTimeout(function () { if (typ === 'komar') sfx.bzz(0.22); else sfx.pacCma(); }, 90 + i * 85); });   // seria dźwięków, nie jeden wrzask
    odMugi = 0; mBlysk = 0.45; sfx.muga(); emit('muga', { n: n });
  }
  function update(dt) {
    t += dt; blysk = Math.max(0, blysk - dt); mBlysk = Math.max(0, mBlysk - dt);
    if (wyp < RAZEM) { nast -= dt; if (nast <= 0) { fala(); nast = 1.3 - 0.6 * (wyp / RAZEM) + rng.float() * 0.35; } }
    wr.forEach(function (w) {
      if (w.usun) return;
      if (w.stan === 'orbita') { w.ang += 3 * dt; w.x = LAMPA.x + Math.cos(w.ang) * 55; w.y = LAMPA.y + Math.sin(w.ang) * 26; w.orb -= dt; if (w.orb <= 0) w.stan = 'leci'; return; }
      if (w.stan === 'ucieka') { w.x += w.dx * dt; w.y += w.dy * dt; if (w.x < -60 || w.x > 420 || w.y < -60 || w.y > 700) w.usun = true; return; }
      var dx = TW.x - w.x, dy = TW.y - w.y, d = Math.hypot(dx, dy) || 1;
      w.ph += dt * w.pf;
      var wob = Math.sin(w.ph) * w.wa;
      w.jt -= dt; if (w.jt <= 0) { w.jt = 0.3 + rng.float() * 0.7; w.jx = (rng.float() - 0.5) * 170; w.jy = (rng.float() - 0.5) * 170; }   // losowe zrywy w bok
      w.x += (dx / d * w.v - dy / d * wob + w.jx) * dt; w.y += (dy / d * w.v + dx / d * wob + w.jy) * dt;
      if (w.ucieka && d < w.flee) { w.stan = 'ucieka'; var a = Math.atan2(-dy, -dx); w.dx = Math.cos(a) * 240; w.dy = Math.sin(a) * 240 - 40; }
      else if (d < 54) { w.usun = true; strac(); }   // twarz ma ~120 px szerokości, robal liczy się, gdy dotknie jej obrysu
    });
    wr = wr.filter(function (w) { return !w.usun; });
    packi.forEach(function (p) { p.t -= dt; }); packi = packi.filter(function (p) { return p.t > 0; });
    if (!koniec) {
      if (zyc <= 0) { koniec = true; levelDone(false, 0); }
      else if (wyp >= RAZEM && wr.length === 0) { koniec = true; levelDone(true, 20 * zyc + Math.round(100 * Math.min(1, ubite / RAZEM))); }   // uciekinierów nie da się ubić, więc 200 pkt prawie nikt nie dostanie
    }
  }
  function draw() {
    for (var i = 0; i < 12; i++) { ctx.fillStyle = i % 2 ? '#c3d3ae' : '#b9cba4'; ctx.fillRect(-5, i * 58 - 10, 370, 58); ctx.strokeStyle = P.linia; ctx.lineWidth = 2; ctx.strokeRect(-5, i * 58 - 10, 370, 58); }
    ctx.strokeStyle = P.linia; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(180, 0); ctx.lineTo(180, 94); ctx.stroke();
    var gl = ctx.createRadialGradient(180, 128, 0, 180, 128, 130); gl.addColorStop(0, 'rgba(255,240,176,.9)'); gl.addColorStop(1, 'rgba(255,240,176,0)');
    ctx.fillStyle = gl; ctx.fillRect(0, 0, W, 300);
    ctx.fillStyle = '#e9c46a'; ctx.beginPath(); ctx.moveTo(156, 94); ctx.lineTo(204, 94); ctx.lineTo(220, 122); ctx.lineTo(140, 122); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff6c4'; ctx.beginPath(); ctx.arc(180, 128, 10, 0, 6.3); ctx.fill(); ctx.strokeStyle = '#e9c46a'; ctx.stroke();
    var vg = ctx.createRadialGradient(180, 200, 120, 180, 300, 480); vg.addColorStop(0, 'rgba(59,63,107,0)'); vg.addColorStop(1, 'rgba(59,63,107,.4)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.setLineDash([3, 5]); ctx.strokeStyle = 'rgba(138,123,102,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(180, 130, 55, 26, 0, 0, 6.3); ctx.stroke(); ctx.setLineDash([]);
    wr.forEach(function (w) { var sp = w.typ === 'komar' ? SPR.komar : SPR.cma, sw = sp.width * 4, sh = sp.height * 4; ctx.drawImage(sp, w.x - sw / 2, w.y - sh / 2, sw, sh); });
    ctx.drawImage(SPR.twarz, 120, 460, 120, 140);
    tekst('Wstyd', 180, 580, 12, '#fff', 'center', true); tekst('zostaje', 180, 594, 12, '#fff', 'center', true);
    packi.forEach(function (p) { ctx.save(); ctx.globalAlpha = Math.min(1, p.t / 0.15); ctx.translate(p.x, p.y); ctx.rotate(0.45); ctx.drawImage(SPR.packa, -20, -20, 40, 76); ctx.restore(); });
    // MUGA
    var gotowa = odMugi >= 10;
    ctx.save(); ctx.globalAlpha = gotowa ? 1 : 0.4;
    if (gotowa) { ctx.setLineDash([4, 5]); ctx.strokeStyle = P.serce; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(MUGA.x, MUGA.y, 41 + Math.sin(t * 8) * 2, 0, 6.3); ctx.stroke(); ctx.setLineDash([]); }
    ctx.beginPath(); ctx.arc(MUGA.x, MUGA.y, MUGA.r, 0, 6.3); ctx.fillStyle = P.zolty; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = P.linia; ctx.stroke();
    ctx.fillStyle = '#e0404f'; ctx.fillRect(MUGA.x - 8, MUGA.y - 22, 16, 22); ctx.fillStyle = '#2b2f3a'; ctx.fillRect(MUGA.x - 4, MUGA.y - 28, 8, 6); ctx.fillStyle = '#fff'; ctx.fillRect(MUGA.x - 6, MUGA.y - 14, 12, 6);
    tekst('MUGA', MUGA.x, MUGA.y + 24, 12, '#2b2f3a', 'center', true);
    ctx.restore();
    if (!gotowa) { ctx.beginPath(); ctx.arc(MUGA.x, MUGA.y, MUGA.r + 5, -1.57, -1.57 + 6.283 * odMugi / 10); ctx.strokeStyle = '#7fae5e'; ctx.lineWidth = 4; ctx.stroke(); }
    if (mBlysk > 0) { ctx.fillStyle = 'rgba(255,255,255,' + mBlysk * 1.4 + ')'; ctx.fillRect(0, 0, W, H); }
    if (blysk > 0) { ctx.fillStyle = 'rgba(224,64,79,' + (blysk * 0.8) + ')'; ctx.fillRect(0, 0, W, H); }
    plytkaTytulu(POZIOMY[1].tytul); tekst('Ubite: ' + ubite, 16, 82, 13, P.tusz); zycia(zyc); ikonyPrzelacznikow();
  }
  return {
    update: update, draw: draw, ruch: function () {},
    klik: function (x, y) {
      if (koniec) return;
      if (odMugi >= 10 && Math.hypot(x - MUGA.x, y - MUGA.y) < MUGA.r + 8) { uzyjMuge(); return; }
      var best = null, bd = 30 * 30;
      wr.forEach(function (w) { var d2 = (w.x - x) * (w.x - x) + (w.y - y) * (w.y - y); if (!w.usun && d2 < bd) { bd = d2; best = w; } });
      packi.push({ x: x, y: y, t: 0.25 });
      if (best) { zabij(best, false); if (best.typ === 'komar') sfx.pacKomar(); else sfx.pacCma(); }
      else { sfx.pudlo(); emit('pudlo', {}); }
    }
  };
}

// ---------- Poziom 3: rower, upał, muchy (widok z góry) ----------
function poziom3() {
  var rng = makeRng();
  var t = 0, zyc = 5, heat = 0, px = 180, target = 180, os = 0, inv = 0, blysk = 0, koniec = false, scroll = 0, dymT = 0;
  var faza = 'jazda', finT = 0, by3 = 500, skr = 0, pxPrev = 180;
  var SP = 165, PY = 500;
  var drzewa = [], muchy = [], butle = [], boki = [], dym = [], kur = 640, kurB = 680, nastM = 1.0, nastBut = 8;
  // cień w punkcie: suma elips rzucanych przez korony drzew (te same elipsy, co rysowana korona, przesunięte w stronę drogi)
  var SKALA_CIENIA = 1.3;   // cień jest większy od samej korony
  function elCienia(d, e, sway) { return { x: d.x + (d.side < 0 ? d.reach : -d.reach) + e.ox * SKALA_CIENIA + sway, y: d.y + d.sdy + e.oy * SKALA_CIENIA + sway * 0.6, rx: e.rx * SKALA_CIENIA, ry: e.ry * SKALA_CIENIA }; }
  function wCieniu(x, y) {
    for (var i = 0; i < drzewa.length; i++) {
      var d = drzewa[i]; if (Math.abs(d.y + d.sdy - y) > d.R * 1.7) continue;
      for (var j = 0; j < d.el.length; j++) {
        var e = d.el[j], c = elCienia(d, e, 0), dx = x - c.x, dy = y - c.y, co = Math.cos(-e.rot), si = Math.sin(-e.rot);
        var u = (dx * co - dy * si) / c.rx, v = (dx * si + dy * co) / c.ry;
        if (u * u + v * v < 0.85) return true;
      }
    }
    return false;
  }
  function gen() {
    while (kur > -500) {
      kur -= 330 + rng.float() * 250;
      // kępa drzew po jednej albo obu stronach drogi; cień każdej korony pada na drogę (zasięg decyduje, jak daleko sięga)
      var len = 220 + rng.float() * 160, typ = rng.int(5), n = Math.max(2, Math.round(len / 105));
      var strony = typ === 0 ? [-1] : (typ === 1 ? [1] : [-1, 1]);
      var zasieg = typ >= 3 ? 170 + rng.float() * 50 : 110 + rng.float() * 70;
      for (var s = 0; s < strony.length; s++) for (var q = 0; q < n; q++) {
        var R = 46 + rng.float() * 22;
        drzewa.push({ side: strony[s], x: strony[s] < 0 ? 14 + rng.float() * 16 : 330 + rng.float() * 16, y: kur - len + (q + 0.5 + (rng.float() - 0.5) * 0.5) * len / n,
          R: R, reach: zasieg * (0.9 + rng.float() * 0.2), sdy: rng.float() * 24, ph: rng.float() * 6.3, el: ifsKorona(rng, R) });
      }
      kur -= len;
    }
    while (kurB > -200) { kurB -= 80 + rng.float() * 110; var l = rng.float() < 0.5; boki.push({ x: l ? 8 + rng.float() * 44 : 308 + rng.float() * 44, y: kurB, r: 16 + rng.float() * 22, d: rng.float() < 0.5 }); }
  }
  gen();
  function strata(powod) {
    zyc--; inv = powod === 'upal' ? 0.6 : 1.2; blysk = 0.35; emit('zycie_stracone', { powod: powod, zycia: zyc });
    if (powod === 'upal') sfx.syk(); else sfx.aua();
  }
  function update(dt) {
    t += dt; scroll += SP * dt; inv = Math.max(0, inv - dt); blysk = Math.max(0, blysk - dt);
    os = osz(); if (os && faza === 'jazda') target = clamp(target + os * 260 * dt, 84, 276);
    px += (target - px) * Math.min(1, dt * 12);
    skr += (clamp((px - pxPrev) / Math.max(dt, 0.001) / 220, -1, 1) - skr) * Math.min(1, dt * 12); pxPrev = px;
    var dy = SP * dt; kur += dy; kurB += dy;
    drzewa.forEach(function (d) { d.y += dy; }); drzewa = drzewa.filter(function (d) { return d.y < 800; });
    boki.forEach(function (b) { b.y += dy; }); boki = boki.filter(function (b) { return b.y < 700; });
    gen();
    nastM -= dt;
    if (nastM <= 0 && t < 58) {
      muchy.push({ x: 90 + rng.float() * 200, y: -20, vx: (rng.float() - 0.5) * 60, vy: SP + 30 + rng.float() * 90, bee: rng.float() < 0.4, ph: rng.float() * 6 });
      nastM = 0.95 - 0.35 * (t / 60) + rng.float() * 0.45;
    }
    muchy.forEach(function (m) {
      if (m.bee) m.vx = clamp((px - m.x) * 0.9, -75, 75); else m.vx += Math.sin(t * 6 + m.ph) * 4;
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (faza === 'jazda' && inv <= 0 && !koniec && Math.abs(m.x - px) < 25 && Math.abs(m.y - PY) < 46) { m.usun = true; strata(m.bee ? 'pszczola' : 'mucha'); }   // prostokąt dopasowany do roweru (±15 × ±36) + owad (±10)
    });
    muchy = muchy.filter(function (m) { return !m.usun && m.y < 700; });
    nastBut -= dt;
    if (nastBut <= 0 && t < 52) { butle.push({ x: 100 + rng.float() * 160, y: -20 }); nastBut = 11 + rng.float() * 6; }
    butle.forEach(function (b) {
      b.y += dy;
      if (Math.abs(b.x - px) < 28 && Math.abs(b.y - by3) < 48) { b.usun = true; if (zyc < 5) zyc++; sfx.pickup(); emit('butelka', {}); }
    });
    butle = butle.filter(function (b) { return !b.usun && b.y < 700; });
    // rower ma ~96 px długości: jest w cieniu, jeśli cień pada na środek albo na przód / tył roweru
    var cien = faza === 'jazda' ? (wCieniu(px, PY) || wCieniu(px, PY - 18) || wCieniu(px, PY + 18)) : true;
    heat = clamp(heat + (cien ? -45 : 25) * dt, 0, 100);
    if (heat >= 100 && !koniec && faza === 'jazda') { heat = 45; strata('upal'); }
    if (heat > 65) { dymT -= dt; if (dymT <= 0) { dym.push({ x: px + (rng.float() - 0.5) * 20, y: by3 + 52, t: 0.9 }); dymT = 0.08; } }
    dym.forEach(function (d) { d.y += dy * 0.6; d.t -= dt; }); dym = dym.filter(function (d) { return d.t > 0; });
    if (faza === 'fin') {   // finał: rower odjeżdża prosto w górę, poza ekran
      finT += dt; by3 -= (110 + 460 * finT) * dt;
      if (by3 < -110 && !koniec) { koniec = true; levelDone(true, 40 * zyc); }
    } else if (!koniec) {
      if (zyc <= 0) { koniec = true; levelDone(false, 0); }
      else if (t >= 60) { faza = 'fin'; finT = 0; }
    }
  }
  function draw() {
    ctx.fillStyle = '#cfdcb4'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#c3d4a4'; for (var y = -160 + (scroll % 160); y < H; y += 160) ctx.fillRect(0, y + 80, W, 80);
    ctx.fillStyle = '#e6e6e8'; ctx.fillRect(70, 0, 220, H);
    ctx.fillStyle = P.linia; ctx.fillRect(68, 0, 2, H); ctx.fillRect(290, 0, 2, H);
    ctx.fillStyle = '#faf6ea'; for (var y2 = -48 + (scroll % 48); y2 < H; y2 += 48) ctx.fillRect(178, y2, 4, 26);
    boki.forEach(function (b) { ctx.fillStyle = b.d ? '#8fa77a' : '#a9bd93'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.3); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = P.linia; ctx.stroke(); });
    // cienie koron: wszystkie elipsy w jednej ścieżce = jedno wypełnienie (bez podwójnego przyciemniania); liście na końcach kołyszą się na wietrze
    ctx.beginPath();
    drzewa.forEach(function (d) {
      if (d.y < -d.R * 2 || d.y > H + d.R * 2) return;
      d.el.forEach(function (e) {
        var c = elCienia(d, e, Math.sin(t * 1.3 + d.ph + e.k * 4) * (0.6 + 2.4 * e.k));
        ctx.moveTo(c.x + c.rx * Math.cos(e.rot), c.y + c.rx * Math.sin(e.rot)); ctx.ellipse(c.x, c.y, c.rx, c.ry, e.rot, 0, 6.2832);
      });
    });
    ctx.fillStyle = 'rgba(47,53,96,.36)'; ctx.fill();
    // same korony przy drodze (te same elipsy, od środka na zewnątrz)
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#6f8a5f';
    drzewa.forEach(function (d) {
      if (d.y < -d.R * 2 || d.y > H + d.R * 2) return;
      d.el.forEach(function (e) {
        var sw = Math.sin(t * 1.3 + d.ph + e.k * 4) * (0.6 + 2.4 * e.k);
        ctx.fillStyle = e.k < 0.5 ? '#86a074' : '#a3bb8e';
        ctx.beginPath(); ctx.ellipse(d.x + e.ox + sw, d.y + e.oy + sw * 0.6, e.rx, e.ry, e.rot, 0, 6.2832); ctx.fill(); ctx.stroke();
      });
    });
    butle.forEach(function (b) { ctx.drawImage(SPR.butla, b.x - 10, b.y - 20, 20, 40); ctx.fillStyle = '#ffd54a'; var s = Math.sin(t * 6) * 3; ctx.fillRect(b.x - 18 + s, b.y - 10, 3, 3); ctx.fillRect(b.x + 16 - s, b.y + 4, 3, 3); });
    muchy.forEach(function (m) { var sp = m.bee ? SPR.pszczola : SPR.mucha, k = 4; ctx.drawImage(sp, m.x - sp.width * k / 2, m.y - sp.height * k / 2, sp.width * k, sp.height * k); });
    dym.forEach(function (d) { ctx.fillStyle = 'rgba(154,154,166,' + d.t * 0.8 + ')'; ctx.fillRect(d.x - 4, d.y, 9, 9); });
    rowerRys(px, by3, 0, 3, inv > 0 && Math.floor(t * 12) % 2 === 0, skr);
    if (blysk > 0) { ctx.fillStyle = 'rgba(224,64,79,' + (blysk * 0.7) + ')'; ctx.fillRect(0, 0, W, H); }
    plytkaTytulu(POZIOMY[2].tytul); paskCzasu(t, 60);
    tekst('UPAŁ', 16, 99, 10, P.tusz, 'left', true);
    rr(52, 88, 110, 12, 3); ctx.fillStyle = P.krem; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = P.linia; ctx.stroke();
    var gr = ctx.createLinearGradient(54, 0, 160, 0); gr.addColorStop(0, '#ffd54a'); gr.addColorStop(1, '#e0404f');
    ctx.fillStyle = gr; ctx.fillRect(54, 90, 106 * heat / 100, 8);
    zycia(zyc); ikonyPrzelacznikow();
  }
  return {
    update: update, draw: draw,
    ruch: function (x, y, w, m) { if (w || m) target = clamp(x, 84, 276); },
    klawisz: function (k, down) { if (k === 'ArrowLeft' || k === 'a') os = down ? -1 : (os === -1 ? 0 : os); if (k === 'ArrowRight' || k === 'd') os = down ? 1 : (os === 1 ? 0 : os); }
  };
}

// ---------- Poziom 4: zające i kamienie (widok z góry) ----------
function poziom4() {
  var rng = makeRng();
  var t = 0, zyc = 5, px = 180, target = 180, os = 0, inv = 0, blysk = 0, koniec = false, scroll = 0, SP = 190, PY = 500, ZAJAC_V = 250;
  var kamienie = [], krzaki = [], zajace = [], deko = [], pluski = [], razem = 0, omin = 0, nastO = 1.2, kurD = 680;
  var faza = 'jazda', animT = 0, rot = 0, bx = 180, by = PY, bsk = 3, plusnal = false, duzy = null, dzT = 0, skr = 0, pxPrev = 180;
  function genDeko() { while (kurD > -100) { kurD -= 70 + rng.float() * 90; var l = rng.float() < 0.5; deko.push({ x: l ? 6 + rng.float() * 14 : 306 + rng.float() * 44, y: kurD, r: 12 + rng.float() * 14 }); } }
  genDeko();
  function strata() { zyc--; inv = 1.2; blysk = 0.35; sfx.aua(); emit('zycie_stracone', { zycia: zyc }); }
  function spawnPrzeszkoda() {
    razem++;
    if (rng.float() < 0.72) {
      var kx = 98 + rng.float() * 168;
      kamienie.push({ x: kx, y: -20, v: rng.int(2) }); emit('przeszkoda', { typ: 'kamien' });
      if (rng.float() < 0.35) {   // czasem dwa kamienie obok siebie z przerwą na przejazd
        var kx2 = kx > 180 ? kx - 70 - rng.float() * 40 : kx + 70 + rng.float() * 40; razem++;
        kamienie.push({ x: clamp(kx2, 92, 272), y: -20 - rng.float() * 60, v: rng.int(2) }); emit('przeszkoda', { typ: 'kamien' });
      }
    }
    else { var s = rng.float() < 0.5 ? -1 : 1; krzaki.push({ side: s, x: s < 0 ? 22 : 318, y: -30, trigger: 260 + rng.float() * 160, stan: 'czeka' }); emit('przeszkoda', { typ: 'zajac' }); }
  }
  function pkt() { return 20 * zyc + Math.round(100 * Math.min(1, omin / Math.max(1, razem))); }
  function update(dt) {
    t += dt; scroll += SP * dt; inv = Math.max(0, inv - dt); blysk = Math.max(0, blysk - dt);
    var dy = SP * dt;
    if (faza === 'jazda') {
      os = osz(); if (os) target = clamp(target + os * 260 * dt, 90, 270);
      px += (target - px) * Math.min(1, dt * 12); bx = px;
      skr += (clamp((px - pxPrev) / Math.max(dt, 0.001) / 220, -1, 1) - skr) * Math.min(1, dt * 12); pxPrev = px;
      if (t < 54) { nastO -= dt; if (nastO <= 0) { spawnPrzeszkoda(); nastO = 0.95 - 0.35 * (t / 54) + rng.float() * 0.22; } }
    }
    deko.forEach(function (d) { d.y += dy; }); deko = deko.filter(function (d) { return d.y < 700; }); kurD += dy; genDeko();
    kamienie.forEach(function (k) {
      k.y += dy;
      if (faza === 'jazda' && !k.trafiony && inv <= 0 && Math.abs(k.x - px) < 30 && Math.abs(k.y - PY) < 48) { k.trafiony = true; strata(); }   // rower ±14 × ±36, kamień ±16 × ±12
      if (!k.liczony && k.y > PY + 70) { k.liczony = true; if (!k.trafiony) { omin++; emit('ominiete', { typ: 'kamien' }); } }
    });
    kamienie = kamienie.filter(function (k) { return k.y < 700; });
    krzaki.forEach(function (k) {
      k.y += dy;
      if (k.stan === 'czeka' && k.y >= k.trigger) { k.stan = 'pusty'; zajace.push({ x: k.x, y: k.y, vx: -k.side * ZAJAC_V }); }
    });
    krzaki = krzaki.filter(function (k) { return k.y < 700; });
    zajace.forEach(function (z) {
      z.x += z.vx * dt; z.y += dy * 0.9;
      if (faza === 'jazda' && !z.trafiony && inv <= 0 && Math.abs(z.x - px) < 34 && Math.abs(z.y - PY) < 48) { z.trafiony = true; strata(); }   // zając ±20 × ±12
      if (!z.liczony && (z.x < 8 || z.x > 352 || z.y > PY + 70)) { z.liczony = true; if (!z.trafiony) { omin++; emit('ominiete', { typ: 'zajac' }); } }
    });
    zajace = zajace.filter(function (z) { return z.x > -40 && z.x < 400 && z.y < 700; });
    // finał: wielki zając, którego nie da się uniknąć (sterowanie zablokowane), wpycha bohatera do rowu
    if (faza === 'zajac') {
      dzT += dt;
      by += (330 - by) * Math.min(1, dt * 2.2); skr += (0 - skr) * Math.min(1, dt * 8);   // po końcu rozgrywki rower wyjeżdża na środek ekranu
      if (dzT <= 0.9) duzy.y = by - 4;
      if (dzT > 0.9) {
        duzy.x += duzy.vx * dt;
        if (duzy.x - px < 70) { faza = 'rów'; animT = 0; blysk = 0.5; sfx.aua(); emit('zajac_koncowy', {}); }
      }
    } else if (faza === 'rów' && duzy) { duzy.x += duzy.vx * dt; }
    if (faza === 'rów') {
      animT += dt; bx += (48 - bx) * Math.min(1, dt * 3); by += 55 * dt; rot -= dt * 3.4; bsk = 3 * (1 - 0.2 * Math.min(1, animT / 1.6));
      if (animT > 0.9 && !plusnal) { plusnal = true; sfx.plusk(); for (var i = 0; i < 14; i++) pluski.push({ x: 48, y: by, vx: (rng.float() - 0.5) * 240, vy: -rng.float() * 260, t: 0.7 }); }
      pluski.forEach(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; p.t -= dt; }); pluski = pluski.filter(function (p) { return p.t > 0; });
      if (animT >= 1.9 && !koniec) { koniec = true; levelDone(true, pkt()); }
    } else if (!koniec) {
      if (zyc <= 0) { koniec = true; levelDone(false, 0); }
      else if (t >= 60 && faza === 'jazda') { faza = 'zajac'; dzT = 0; duzy = { x: 450, y: PY - 4, vx: -600 }; }
    }
  }
  function krzakRys(x, y, r) {
    ctx.fillStyle = '#a9bd93'; ctx.lineWidth = 2; ctx.strokeStyle = P.linia;
    [[0, 0, r], [r * 0.7, r * 0.6, r * 0.7]].forEach(function (c) { ctx.beginPath(); ctx.arc(x + c[0], y + c[1], c[2], 0, 6.3); ctx.fill(); ctx.stroke(); });
  }
  function draw() {
    ctx.fillStyle = '#cfdcb4'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#c3d4a4'; for (var y = -160 + (scroll % 160); y < H; y += 160) ctx.fillRect(0, y + 80, W, 80);
    ctx.fillStyle = '#d0b898'; ctx.fillRect(26, 0, 50, H); ctx.fillStyle = P.linia; ctx.fillRect(24, 0, 2, H); ctx.fillRect(76, 0, 2, H);
    ctx.fillStyle = '#c0d6dc'; for (var i = 0; i < 3; i++) { var py = ((scroll * 1 + i * 240) % 720) - 40; ctx.beginPath(); ctx.ellipse(50, py, 11, 26, 0, 0, 6.3); ctx.fill(); }
    ctx.fillStyle = '#e6e6e8'; ctx.fillRect(78, 0, 210, H); ctx.fillStyle = P.linia; ctx.fillRect(288, 0, 2, H);
    ctx.fillStyle = '#faf6ea'; for (var y2 = -48 + (scroll % 48); y2 < H; y2 += 48) ctx.fillRect(181, y2, 4, 26);
    deko.forEach(function (d) { krzakRys(d.x, d.y, d.r); });
    krzaki.forEach(function (k) {
      krzakRys(k.x, k.y, 24);
      if (k.stan === 'czeka') {
        var sh = Math.sin(t * 25) * 1.5;
        ctx.drawImage(SPR.ucho, k.x - 10 + sh, k.y - 40, 8, 24); ctx.drawImage(SPR.ucho, k.x + 2 + sh, k.y - 38, 8, 24);
        tekst('!', k.x - 22 * k.side, k.y - 20, 26, P.serce, 'center');
      }
    });
    kamienie.forEach(function (k) {
      var sp = k.v ? SPR.kamien2 : SPR.kamien, w2 = 42, h2 = sp.height * 1.75;
      ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.beginPath(); ctx.ellipse(k.x + 2, k.y + h2 * 0.42, w2 * 0.45, 5, 0, 0, 6.3); ctx.fill();
      ctx.drawImage(sp, k.x - w2 / 2, k.y - h2 / 2, w2, h2);
    });
    zajace.forEach(function (z) { ctx.save(); ctx.translate(z.x, z.y); if (z.vx < 0) ctx.scale(-1, 1); ctx.drawImage(SPR.zajac, -30, -22, 60, 44); ctx.restore(); });
    rowerRys(bx, by, rot, bsk, faza === 'jazda' && inv > 0 && Math.floor(t * 12) % 2 === 0, faza === 'rów' ? 0 : skr);
    if (duzy && duzy.x > -150) { ctx.save(); ctx.translate(duzy.x, duzy.y); ctx.scale(-1, 1); ctx.drawImage(SPR.zajac, -75, -55, 150, 110); ctx.restore(); }
    if (faza === 'zajac' && dzT < 0.9) { tekst('!', 340 + Math.sin(t * 40) * 3, by - 40, 70, P.serce, 'center'); }
    pluski.forEach(function (p) { ctx.fillStyle = '#9fc4d6'; ctx.fillRect(p.x, p.y, 5, 5); });
    if (faza === 'rów' && animT < 1.4) tekst('Aaaaa!', 150, 440, 22, P.serce, 'center');
    if (blysk > 0) { ctx.fillStyle = 'rgba(224,64,79,' + (blysk * 0.7) + ')'; ctx.fillRect(0, 0, W, H); }
    plytkaTytulu(POZIOMY[3].tytul); paskCzasu(Math.min(t, 60), 60);
    tekst('Ominięte: ' + omin, 16, 98, 12, P.tusz);
    zycia(zyc); ikonyPrzelacznikow();
  }
  return {
    update: update, draw: draw,
    ruch: function (x, y, w, m) { if ((w || m) && faza === 'jazda') target = clamp(x, 90, 270); },
    klawisz: function (k, down) { if (k === 'ArrowLeft' || k === 'a') os = down ? -1 : (os === -1 ? 0 : os); if (k === 'ArrowRight' || k === 'd') os = down ? 1 : (os === 1 ? 0 : os); }
  };
}

// ---------- Poziom 5: piosenka w zeszycie (rytm) ----------
var WERSY = ['Więc do końca tej mej eskapadki,', 'Czubka nosa nie wyściubiłem z chatki', 'Z jedną rzeczą chociaż nie wymiękłem,', 'Popełniłem tę głupią piosenkę',
  'Teraz wracam do domu, nie opowiem nikomu', 'Jak mnie kontakt z naturą upodlił', 'Niewykonane plany, łeb mam poobijany,', 'Jedną parę mniej rowerowych spodni',
  'Puentę mam też w dupie szczerze', 'Bo w puenty nie wierzę'];
function poziom5() {
  var rng = makeRng();
  var slowa = []; WERSY.forEach(function (l, i) { l.split(' ').forEach(function (w) { slowa.push({ s: w, li: i, st: 0 }); }); });
  var N = slowa.length, krok = 60 / 115 / 2, VEL = 190, YS = 330, YL = 520, OKNO = 30;
  var plan = [], s = 6, last = -1;
  for (var i = 0; i < N; i++) {
    s += [2, 3, 3, 4, 4, 5][rng.int(6)]; var lane = rng.int(4);
    if (lane === last) lane = (lane + 1 + rng.int(3)) % 4; last = lane; plan.push({ lane: lane, t: s * krok });
  }
  var t = 0, zyc = 5, nast = 0, nuty = [], res = 0, trafione = 0, flash = [0, 0, 0, 0], efekty = [], blysk = 0, koniec = false, kl = {};
  function strac() { zyc--; blysk = 0.3; sfx.zycie(); }
  function stuknij(l) {
    if (koniec) return;
    flash[l] = 0.15; var best = null, bd = 1e9, blisko = false;
    nuty.forEach(function (n) { if (n.lane === l && n.stan === 'leci') { var d = Math.abs(n.y - YL); if (d < bd) { bd = d; best = n; } if (d < 70) blisko = true; } });
    if (best && bd <= OKNO) {
      best.stan = 'trafiona'; trafione++; if (res < N) slowa[res].st = 1; res++;
      var ideal = bd < 12; efekty.push({ x: 24 + l * 78 + 39, y: YL - 30, t: 0.6, txt: ideal ? 'idealnie!' : 'dobrze' });
      sfx.nuta(l); emit('nuta_trafiona', { dokl: ideal ? 1 : 0 });
    } else {   // stuknięcie bez nutki na linii (za wcześnie, za późno, w pustą kolumnę) = skucha
      strac(); sfx.pudlo(); efekty.push({ x: 24 + l * 78 + 39, y: YL - 30, t: 0.7, txt: 'Skucha!', zle: true }); emit('nuta_pudlo', { typ: 'zla' });
    }
  }
  var MAPA = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3, d: 0, f: 1, j: 2, k: 3 };
  function update(dt) {
    t += dt; blysk = Math.max(0, blysk - dt);
    while (nast < N && t >= plan[nast].t) { nuty.push({ lane: plan[nast].lane, y: YS, stan: 'leci' }); nast++; }
    nuty.forEach(function (n) {
      if (n.stan === 'leci') {
        n.y += VEL * dt;
        if (n.y > YL + OKNO) { n.stan = 'pudlo'; if (res < N) slowa[res].st = 2; res++; strac(); sfx.pudlo(); efekty.push({ x: 24 + n.lane * 78 + 39, y: YL - 30, t: 0.7, txt: 'Skucha!', zle: true }); emit('nuta_pudlo', { typ: 'przeciek' }); }
      } else if (n.stan === 'trafiona') { n.y = -999; }
    });
    nuty = nuty.filter(function (n) { return n.y < 700 && n.y > -100; });
    for (var l = 0; l < 4; l++) flash[l] = Math.max(0, flash[l] - dt);
    efekty.forEach(function (e) { e.t -= dt; e.y -= 30 * dt; }); efekty = efekty.filter(function (e) { return e.t > 0; });
    if (!koniec) {
      if (zyc <= 0) { koniec = true; levelDone(false, 0); }
      else if (nast >= N && !nuty.some(function (n) { return n.stan === 'leci'; })) { koniec = true; levelDone(true, Math.round(200 * trafione / N)); }
    }
  }
  function draw() {
    ctx.fillStyle = '#d8c8aa'; ctx.fillRect(0, 0, W, H);
    // kartka z zeszytu
    rr(18, 86, 324, 236, 4); ctx.fillStyle = '#fbf8ee'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = P.linia; ctx.stroke();
    ctx.strokeStyle = '#b9cfe0'; ctx.lineWidth = 1.5; for (var k = 0; k < 7; k++) { ctx.beginPath(); ctx.moveTo(24, 128 + k * 30); ctx.lineTo(336, 128 + k * 30); ctx.stroke(); }
    ctx.strokeStyle = '#e3a2a2'; ctx.beginPath(); ctx.moveTo(50, 90); ctx.lineTo(50, 318); ctx.stroke();
    ctx.fillStyle = '#e6e0d0'; ctx.strokeStyle = P.linia; ctx.lineWidth = 2; [48, 96, 144, 192, 240, 288, 324].forEach(function (x) { ctx.beginPath(); ctx.arc(x, 86, 5, 0, 6.3); ctx.fill(); ctx.stroke(); });
    // wypisany tekst (okno 6 linii)
    var cur = slowa[Math.min(res, N - 1)].li, first = Math.max(0, cur - 5);
    ctx.font = 'bold 13px ' + HAND; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    var spacja = ctx.measureText(' ').width + 1, pioro = null;
    for (var li = first; li <= cur; li++) {
      var x = 56, yb = 150 + 30 * (li - first);
      slowa.forEach(function (w, wi) {
        if (w.li !== li) return;
        var sz = ctx.measureText(w.s).width;
        if (w.st === 1) { ctx.fillStyle = '#2b3a6b'; ctx.fillText(w.s, x, yb); }
        else if (w.st === 2) { ctx.fillStyle = '#a8b0bf'; ctx.fillText(w.s, x, yb); ctx.fillRect(x, yb - 4, sz, 1.5); }
        else { ctx.fillStyle = '#c9d4de'; ctx.fillRect(x, yb + 2, sz, 2); if (wi === res) pioro = { x: x, y: yb }; }
        x += sz + spacja;
      });
    }
    if (pioro) { ctx.save(); ctx.translate(pioro.x + 4, pioro.y - 6); ctx.rotate(0.5); ctx.fillStyle = '#f2c14e'; ctx.fillRect(0, -4, 22, 6); ctx.fillStyle = '#e0404f'; ctx.fillRect(18, -4, 4, 6); ctx.fillStyle = '#f1c9a0'; ctx.fillRect(-4, -3, 4, 4); ctx.restore(); }
    tekst('napisane: ' + trafione + '/' + N + ' słów', 326, 312, 9, P.linia, 'right', true);
    // kolumny
    for (var l = 0; l < 4; l++) {
      ctx.fillStyle = (l % 2 ? 'rgba(138,123,102,.07)' : 'rgba(138,123,102,.16)'); ctx.fillRect(24 + l * 78, 336, 78, 256);
      if (flash[l] > 0) { ctx.fillStyle = 'rgba(255,233,168,' + flash[l] * 3 + ')'; ctx.fillRect(24 + l * 78, 336, 78, 256); }
    }
    ctx.setLineDash([8, 5]); ctx.strokeStyle = '#8a6a10'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(24, YL); ctx.lineTo(336, YL); ctx.stroke(); ctx.setLineDash([]);   // linia = tu trzeba stuknąć
    ctx.fillStyle = '#8a6a10'; [[24, 1], [336, -1]].forEach(function (a) { ctx.beginPath(); ctx.moveTo(a[0] - a[1] * 12, YL - 9); ctx.lineTo(a[0] + a[1] * 2, YL); ctx.lineTo(a[0] - a[1] * 12, YL + 9); ctx.fill(); });
    nuty.forEach(function (n) { if (n.stan === 'leci' || n.stan === 'pudlo') { ctx.globalAlpha = n.stan === 'pudlo' ? 0.4 : 1; ctx.drawImage(SPR.nuty[n.lane], 24 + n.lane * 78 + 39 - 14, n.y - 18, 28, 36); ctx.globalAlpha = 1; } });
    efekty.forEach(function (e) { ctx.globalAlpha = Math.min(1, e.t * 2); tekst(e.txt, e.x, e.y, 13, e.zle ? P.serce : '#8a6a10', 'center'); ctx.globalAlpha = 1; });
    var znaki = ['←', '↓', '↑', '→'];
    for (var p = 0; p < 4; p++) {
      var cx = 63 + p * 78; ctx.beginPath(); ctx.arc(cx, 566, 26, 0, 6.3); ctx.fillStyle = flash[p] > 0 ? '#ffd877' : P.krem; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = P.linia; ctx.stroke();
      tekst(znaki[p], cx, 574, 22, P.tusz, 'center', true);
    }
    if (blysk > 0) { ctx.fillStyle = 'rgba(224,64,79,' + (blysk * 0.7) + ')'; ctx.fillRect(0, 0, W, H); }
    plytkaTytulu(POZIOMY[4].tytul); zycia(zyc); ikonyPrzelacznikow();
  }
  return {
    update: update, draw: draw, ruch: function () {},
    klik: function (x, y) { if (x >= 24 && x < 336 && y >= 330 && y <= 600) stuknij(Math.floor((x - 24) / 78)); },
    klawisz: function (k, down) { if (!down) { kl[k] = false; return; } if (kl[k]) return; kl[k] = true; if (MAPA[k] !== undefined) stuknij(MAPA[k]); }
  };
}

// ---------- Poziom zastępczy (nieużywany) ----------
function poziomZastepczy(idx) {
  var t = 0;
  return {
    update: function (dt) { t += dt; },
    draw: function () {
      tloPapier(); plytkaTytulu(POZIOMY[idx].tytul); ikonyPrzelacznikow(); zycia(5);
      tekst('Level ' + (idx + 1) + ' jest w budowie', 180, 300, 18, P.tusz, 'center');
      tekst('stuknij, żeby przeskoczyć', 180, 330, 14, P.linia, 'center');
    },
    ruch: function () {},
    klik: function () { levelDone(true, 0); }
  };
}

// ---------- Przepływ gry ----------
function levelDone(wygrana, pkt) {
  if (wygrana) {
    G.punkty[G.poziom] = pkt; G.suma = G.punkty.reduce(function (a, b) { return a + b; }, 0);
    emit('koniec_levelu', { n: G.poziom + 1, pkt: pkt });
    sfx.wygrana(); idz(sceneLevelOk(pkt));
  } else {
    emit('porazka', { n: G.poziom + 1 });
    sfx.koniec(); idz(sceneGameOver());
  }
}
function startGry() {
  G.poziom = 0; G.punkty = [0, 0, 0, 0, 0]; G.continue_ = CONTINUE_START; G.suma = 0; run = null;
  var p = null;
  if (szlam) { try { p = szlam.start(); } catch (e) { p = null; } }
  if (p && p.then) p.then(function (r) { run = r; }).catch(function () { run = null; });
  idz(scenaInstrukcja(0));
}
function koniecGry(cb) {
  var r = run; run = null;
  if (!r) { cb(null); return; }
  r.finish({ score: G.suma }).then(cb).catch(function (e) { cb({ status: 'blad', komunikat: (e && e.message) || '' }); });
}

// ---------- Sceny ----------
var wynikKoncowy = null;
function scenaTytul() {
  var btn = { x: 90, y: 400, w: 180, h: 54, napis: 'START' };
  var btnLogin = { x: 90, y: 480, w: 180, h: 40, napis: 'Zaloguj się', kolor: '#e6e0d0' };
  return {
    draw: function () {
      tloPapier();
      tekst('ERZE', 180, 220, 76, P.tusz, 'center');
      tekst('Oskar Żyndul · Ściek nr 16', 180, 600, 12, P.linia, 'center');
      przycisk(btn);
      if (szlam && szlam.online && !szlam.player) przycisk(btnLogin);
      if (szlam && szlam.player) tekst('Gracz: ' + szlam.player.name, 180, 500, 14, P.tusz, 'center');
      ikonyPrzelacznikow();
    },
    klik: function (x, y) {
      if (wPrzycisku(btn, x, y)) { initAudio(); sfx.klik(); startGry(); }
      else if (szlam && szlam.online && !szlam.player && wPrzycisku(btnLogin, x, y)) { szlam.login(); }
    }
  };
}
function scenaInstrukcja(idx) {
  var btn = { x: 90, y: 470, w: 180, h: 54, napis: 'START' };
  return {
    enter: function () { G.poziom = idx; },
    draw: function () {
      tloPapier(); ikonyPrzelacznikow();
      tekst('Level ' + (idx + 1) + ' / 5', 180, 90, 16, P.linia, 'center');
      panel(24, 120, 312, 320, P.krem);
      var tyt = POZIOMY[idx].tytul; tyt.forEach(function (l, i) { tekst(l, 180, 160 + i * 24, 17, P.tusz, 'center'); });
      var y0 = 160 + tyt.length * 24 + 20;
      zawin(POZIOMY[idx].instr, 270, 15).forEach(function (l, i) { tekst(l, 180, y0 + i * 22, 15, P.tusz, 'center'); });
      tekst(idx === 1 || idx === 4 ? '👆 stukaj' : '↔ przeciągaj palcem / myszką', 180, 415, 13, P.linia, 'center');
      przycisk(btn); zycia(5);
    },
    klik: function (x, y) { if (wPrzycisku(btn, x, y)) { sfx.klik(); idz(scenaGra(idx)); } }
  };
}
function scenaGra(idx) {
  var lvl = null;
  return {
    enter: function () { lvl = POZIOMY[idx].make ? POZIOMY[idx].make() : poziomZastepczy(idx); emit('start_levelu', { n: idx + 1 }); },
    update: function (dt) { lvl.update(dt); },
    draw: function () { lvl.draw(); },
    ruch: function (x, y, w, m) { lvl.ruch(x, y, w, m); },
    klik: function (x, y) { if (lvl.klik) lvl.klik(x, y); },
    klawisz: function (k, d) { if (lvl.klawisz) lvl.klawisz(k, d); }
  };
}
function sceneLevelOk(pkt) {
  var idx = G.poziom, btn = { x: 90, y: 470, w: 180, h: 54, napis: idx >= 4 ? 'WYNIK' : 'DALEJ' };
  return {
    draw: function () {
      tloPapier(); ikonyPrzelacznikow();
      panel(24, 140, 312, 280, P.krem);
      tekst('Level ' + (idx + 1) + ' ukończony!', 180, 200, 22, P.tusz, 'center');
      tekst('+' + pkt + ' pkt', 180, 270, 40, '#2e8b3e', 'center');
      tekst('Razem: ' + G.suma, 180, 320, 18, P.tusz, 'center');
      przycisk(btn);
    },
    klik: function (x, y) { if (wPrzycisku(btn, x, y)) { sfx.klik(); if (idx >= 4) idz(scenaKoniec()); else idz(scenaInstrukcja(idx + 1)); } }
  };
}
function sceneGameOver() {
  var idx = G.poziom, mozna = G.continue_ > 0;
  var bCont = { x: 70, y: 380, w: 220, h: 54, napis: 'KONTYNUUJ (' + G.continue_ + ')' };
  var bKoniec = { x: 90, y: 450, w: 180, h: 44, napis: 'KONIEC', kolor: '#e6e0d0' };
  return {
    draw: function () {
      tloPapier(); ikonyPrzelacznikow();
      panel(24, 140, 312, 200, P.krem);
      tekst('GAME OVER', 180, 210, 34, P.serce, 'center');
      tekst(mozna ? 'Level ' + (idx + 1) + ' zacznie się od nowa.' : 'Skończyły się continue.', 180, 260, 15, P.tusz, 'center');
      tekst('Zdobyte punkty: ' + G.suma, 180, 300, 15, P.linia, 'center');
      if (mozna) przycisk(bCont);
      przycisk(mozna ? bKoniec : { x: 90, y: 400, w: 180, h: 54, napis: 'KONIEC' });
    },
    klik: function (x, y) {
      if (mozna && wPrzycisku(bCont, x, y)) { sfx.klik(); G.continue_--; emit('continue', { n: idx + 1 }); idz(scenaGra(idx)); }
      else if (wPrzycisku(mozna ? bKoniec : { x: 90, y: 400, w: 180, h: 54 }, x, y)) { sfx.klik(); idz(scenaKoniec()); }
    }
  };
}
function scenaKoniec() {
  var btn = { x: 90, y: 520, w: 180, h: 50, napis: 'JESZCZE RAZ' };
  var btnLogin = { x: 90, y: 462, w: 180, h: 40, napis: 'Zaloguj się', kolor: '#e6e0d0' };
  var wynik = null, czeka = true;
  return {
    enter: function () { koniecGry(function (out) { wynik = out; czeka = false; }); },
    draw: function () {
      tloPapier(); ikonyPrzelacznikow();
      tekst('KONIEC', 180, 100, 34, P.tusz, 'center');
      panel(24, 120, 312, 320, P.krem);
      for (var i = 0; i < 5; i++) { tekst('Level ' + (i + 1), 48, 160 + i * 30, 15, P.tusz); tekst(String(G.punkty[i]), 312, 160 + i * 30, 15, P.tusz, 'right'); }
      ctx.fillStyle = P.linia; ctx.fillRect(48, 322, 264, 2);
      tekst('Razem', 48, 356, 20, P.tusz); tekst(String(G.suma), 312, 356, 20, P.tusz, 'right');
      var info = czeka ? 'zapisuję wynik…' : (!wynik ? 'wynik zostaje u Ciebie (offline)' :
        wynik.status === 'verified' ? 'wynik oficjalny: ' + wynik.score + (wynik.rank ? ' · miejsce ' + wynik.rank : '') :
        wynik.status === 'rejected' ? 'wynik odrzucony: ' + (wynik.reason || '') : wynik.status === 'local' ? 'wynik zapisany lokalnie' : 'nie udało się zapisać wyniku');
      zawin(info, 280, 13).forEach(function (l, i) { tekst(l, 180, 394 + i * 18, 13, P.linia, 'center'); });
      if (szlam && szlam.online && !szlam.player) przycisk(btnLogin);
      przycisk(btn);
    },
    klik: function (x, y) {
      if (szlam && szlam.online && !szlam.player && wPrzycisku(btnLogin, x, y)) { szlam.login(); }
      else if (wPrzycisku(btn, x, y)) { sfx.klik(); startGry(); }
    }
  };
}

// ---------- Wejście ----------
// Stan wciśniętych klawiszy: oś lewo/prawo liczona z aktualnie trzymanych klawiszy (nie "zatnie się" przy puszczaniu drugiego klawisza)
var klaw = {};
function osz() {
  var l = klaw.ArrowLeft || klaw.a || klaw.A, r = klaw.ArrowRight || klaw.d || klaw.D;
  return (r ? 1 : 0) - (l ? 1 : 0);
}
function pozycja(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
var wcisniety = false;
cv.addEventListener('pointerdown', function (e) {
  e.preventDefault(); wcisniety = true; try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  initAudio();
  var p = pozycja(e);
  if (trafiaPrzelacznik(p.x, p.y)) return;
  if (scena && scena.ruch) scena.ruch(p.x, p.y, true, e.pointerType === 'mouse');
  if (scena && scena.klik) scena.klik(p.x, p.y);
});
cv.addEventListener('pointermove', function (e) { var p = pozycja(e); if (scena && scena.ruch) scena.ruch(p.x, p.y, wcisniety, e.pointerType === 'mouse'); });
function puszczono() { wcisniety = false; }
cv.addEventListener('pointerup', puszczono); cv.addEventListener('pointercancel', puszczono);
cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
window.addEventListener('keydown', function (e) {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].indexOf(e.key) >= 0) e.preventDefault();
  klaw[e.key] = true;
  if (scena && scena.klawisz) scena.klawisz(e.key, true);
});
window.addEventListener('keyup', function (e) { klaw[e.key] = false; if (scena && scena.klawisz) scena.klawisz(e.key, false); });
window.addEventListener('blur', function () { klaw = {}; });
document.addEventListener('visibilitychange', function () {
  wstrzymana = document.hidden;
  if (run) { try { if (document.hidden) run.pause(); else run.resume(); } catch (e) {} }
});

// ---------- Pętla ----------
var ostatni = 0;
function petla(ts) {
  var dt = Math.min(0.05, (ts - ostatni) / 1000 || 0); ostatni = ts;
  if (!wstrzymana && scena) { if (scena.update) scena.update(dt); scena.draw(); }
  requestAnimationFrame(petla);
}

// Skrót deweloperski: ?poziom=N uruchamia od razu dany level (do testów)
var qp = /[?&]poziom=(\d)/.exec(location.search);
if (qp) {
  G.poziom = +qp[1] - 1; idz(scenaGra(G.poziom));
  var sk = /[?&]skok=(\d+)/.exec(location.search);   // ?skok=S – przewija S sekund (do testów)
  if (sk) for (var i = 0; i < +sk[1] * 60 && scena.update; i++) scena.update(1 / 60);
} else { idz(scenaTytul()); }
requestAnimationFrame(petla);
})();


