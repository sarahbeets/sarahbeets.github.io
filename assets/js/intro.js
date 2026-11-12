/* Intro « Un seul trait »
   Un point rouille dessine le visage de Sarah, se rétracte, écrit Sarah BEETS en touchant chaque lettre,
   se pose sur le i de communication, fait tourner le cylindre des expertises, devient le point final de
   « communication digitale. » puis grandit jusqu'au noir de la photo qui suit.
   Tout est calculé depuis le temps T (0 à 20 temps) dans window.seek(T), sans état gardé d'une image à l'autre. */
(function () {
  "use strict";
  var root = document.querySelector(".intro");
  if (!root) return;
  var doc = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, c) { return (c || root).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || root).querySelectorAll(s)); };

  var pin = $(".intro__pin"), stage = $(".intro__stage"), face = $(".intro__face"), type = $(".intro__type");
  var dot = $(".intro__dot"), cue = $(".intro__cue"), nameEl = $(".intro__name"), drum = $(".intro__drum"), rot = $(".intro__rot");
  var digi = $(".intro__digi"), ui = $(".intro__ui"), bar = $(".intro__bar"), fill = $(".intro__bar i"), num = $(".intro__num"), count = $(".intro__count");
  var paths = $$("path", face);
  var nameCh = $$(".ch", nameEl).filter(function (c) { return !c.classList.contains("ch--sp"); });
  var words = $$(".intro__w", rot);
  var comCh = $$(".ch", words[0]);
  var iCh = $(".ch--i", words[0]);
  var digiCh = $$(".ch", digi);

  /* ---------- Courbes, toutes fonctions du temps ---------- */
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var lerp = function (a, b, u) { return a + (b - a) * u; };
  var seg = function (t, a, b) { return clamp((t - a) / (b - a), 0, 1); };
  var expoInOut = function (u) { return u <= 0 ? 0 : u >= 1 ? 1 : u < .5 ? Math.pow(2, 20 * u - 10) / 2 : (2 - Math.pow(2, -20 * u + 10)) / 2; };
  var expoOut = function (u) { return u >= 1 ? 1 : 1 - Math.pow(2, -10 * u); };
  var expoIn = function (u) { return u <= 0 ? 0 : Math.pow(2, 10 * u - 10); };
  var sineInOut = function (u) { return -(Math.cos(Math.PI * u) - 1) / 2; };
  /* ressort amorti, sans rebond marqué : dépassement d'environ 4 % */
  function spring(t, w, z) {
    if (t <= 0) return 0;
    w = w || 11; z = z || .72;
    var wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
  }
  /* petite impulsion qui retombe, pour l'impact du point sur une lettre */
  function kick(t, w) { if (t <= 0) return 0; w = w || 14; return Math.exp(-6 * t) * Math.sin(w * t); }

  /* ---------- Mesures (mise en page, refaites au redimensionnement) ---------- */
  var M = null;
  var ctx = document.createElement("canvas").getContext("2d");
  function fontOf(el) { var cs = getComputedStyle(el); return cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily; }
  function lineMetrics(el, top, h) {
    ctx.font = fontOf(el);
    var size = parseFloat(getComputedStyle(el).fontSize);
    var m = ctx.measureText("Hxg");
    var fa = m.fontBoundingBoxAscent || size * .92, fd = m.fontBoundingBoxDescent || size * .24;
    var lineTop = top + (h - size) / 2;
    return { base: lineTop + (size - (fa + fd)) / 2 + fa, size: size };
  }
  function glyphTop(el, ch) { ctx.font = fontOf(el); var m = ctx.measureText(ch); return m.actualBoundingBoxAscent || parseFloat(getComputedStyle(el).fontSize) * .7; }
  function cx(el, parent) { return parent.offsetLeft + el.offsetLeft + el.offsetWidth / 2; }

  function measure() {
    var fcs = getComputedStyle(face);
    var m = { faceX: parseFloat(fcs.left), faceY: parseFloat(fcs.top), faceK: parseFloat(fcs.width) / 800 };
    var lens = paths.map(function (p) { return p.getTotalLength(); }), cum = [], acc = 0;
    lens.forEach(function (l) { cum.push(acc); acc += l; });
    m.lens = lens; m.cum = cum; m.total = acc;
    var nl = lineMetrics(nameEl, nameEl.offsetTop, nameEl.offsetHeight);
    m.name = nameCh.map(function (c) { return { x: cx(c, nameEl), y: nl.base - glyphTop(nameEl, c.textContent) - 15 }; });
    var cl = lineMetrics(words[0], drum.offsetTop, drum.offsetHeight);
    var iTop = glyphTop(words[0], "i");
    m.tittle = { x: cx(iCh, words[0]), y: cl.base - iTop + 8 };
    m.comBase = cl.base;
    var dl = lineMetrics(digi, digi.offsetTop, digi.offsetHeight);
    var last = digiCh[digiCh.length - 1];
    m.period = { x: digi.offsetLeft + last.offsetLeft + last.offsetWidth + 24, y: dl.base - 14 };
    m.barX = ui.offsetLeft + bar.offsetLeft; m.barW = bar.offsetWidth; m.barY = ui.offsetTop + bar.offsetTop + 1.5;
    m.p0 = paths[0].getPointAtLength(0);
    var pl = paths[paths.length - 1]; m.pE = pl.getPointAtLength(lens[lens.length - 1]);
    m.center = { x: 550, y: 400 };
    M = m;
  }
  function toStage(pt) { return { x: M.faceX + pt.x * M.faceK, y: M.faceY + pt.y * M.faceK }; }

  /* ---------- Chronologie, en temps (120 BPM, un temps par cran) ---------- */
  var DRAW0 = 1, DRAW1 = 4, RET1 = 4.8;
  var HOP0 = 5.2, HOPD = 0.3;                 /* touche de la première lettre, puis une lettre tous les 0,3 temps */
  var NAME_UP = 8, LAND_I = 8.9;
  var TO_BAR0 = 9.25, TO_BAR1 = 9.7;
  var TURN = [9.7, 10.7, 11.7, 12.7, 13.7, 14.7], TURND = .55;
  var BACK0 = 14.85, BACK1 = 15.35;
  var DIGI0 = 15.35, JUMP0 = 16.3, JUMP1 = 17.2, SHRINK0 = 17.6, SHRINK1 = 18.7, GROW0 = 18.7, GROW1 = 19.9;

  function hop(t, t0, t1, a, b, h) {
    var u = seg(t, t0, t1);
    return { x: lerp(a.x, b.x, sineInOut(u)), y: lerp(a.y, b.y, u) - h * 4 * u * (1 - u) };
  }
  function drawLen(t) { return M.total * sineInOut(seg(t, DRAW0, DRAW1)); }
  function penAt(L) {
    for (var i = M.lens.length - 1; i >= 0; i--) if (L >= M.cum[i]) return toStage(paths[i].getPointAtLength(Math.min(M.lens[i], L - M.cum[i])));
    return toStage(M.p0);
  }
  function step(t) { var s = 0; for (var k = 0; k < TURN.length; k++) s += expoInOut(seg(t, TURN[k], TURN[k] + TURND)); return s; }
  function nameShift(t) { return expoInOut(seg(t, NAME_UP, NAME_UP + .85)); }
  function namePos(k, t) {
    var u = nameShift(t), p = M.name[k];
    var oy = nameEl.offsetTop + nameEl.offsetHeight, ox = 550;
    var sc = lerp(1, .42, u), ty = lerp(0, -250, u);
    return { x: ox + (p.x - ox) * sc, y: oy + ty + (p.y - oy) * sc };
  }
  function barPoint(t) { var f = Math.min(step(t), 5) / 5; return { x: M.barX + f * M.barW, y: M.barY }; }

  function dotPos(t) {
    if (t < .5) return M.center;
    var p0s = toStage(M.p0);
    if (t < DRAW0) { var u = expoInOut(seg(t, .5, DRAW0)); return { x: lerp(M.center.x, p0s.x, u), y: lerp(M.center.y, p0s.y, u) }; }
    if (t < DRAW1) return penAt(drawLen(t));
    var pE = toStage(M.pE);
    if (t < RET1) return pE;
    if (t < HOP0) return hop(t, RET1, HOP0, pE, M.name[0], 220);
    var last = nameCh.length - 1;
    if (t < HOP0 + last * HOPD) {
      var k = Math.floor((t - HOP0) / HOPD), a = M.name[k], b = M.name[k + 1];
      return hop(t, HOP0 + k * HOPD, HOP0 + (k + 1) * HOPD, a, b, 70 + Math.abs(b.x - a.x) * .25);
    }
    if (t < NAME_UP) return M.name[last];
    if (t < LAND_I) return hop(t, NAME_UP, LAND_I, M.name[last], M.tittle, 150);
    if (t < TO_BAR0) return M.tittle;
    if (t < TO_BAR1) return hop(t, TO_BAR0, TO_BAR1, M.tittle, { x: M.barX, y: M.barY }, 60);
    if (t < BACK0) return barPoint(t);
    if (t < BACK1) return hop(t, BACK0, BACK1, { x: M.barX + M.barW, y: M.barY }, M.tittle, 120);
    if (t < JUMP0) return M.tittle;
    if (t < JUMP1) return hop(t, JUMP0, JUMP1, M.tittle, M.period, 260);
    return M.period;
  }

  /* ---------- La fonction qui pose une image ---------- */
  var DARK = [15, 13, 14], RUST = [168, 67, 9];
  window.seek = function (t) {
    if (!M) return;
    /* point de départ, consigne */
    cue.style.opacity = 1 - seg(t, .15, .5);
    cue.style.transform = "translateY(" + (expoIn(seg(t, .15, .5)) * 30) + "px)";

    /* le trait : dessin puis rétraction dans le point */
    var Ld = t < DRAW1 ? drawLen(t) : M.total;
    var Lr = M.total * expoInOut(seg(t, DRAW1, RET1));
    for (var i = 0; i < paths.length; i++) {
      var len = M.lens[i], a = clamp(Lr - M.cum[i], 0, len), b = clamp(Ld - M.cum[i], 0, len);
      var vis = b - a;
      paths[i].style.visibility = vis <= .01 ? "hidden" : "visible";
      paths[i].style.strokeDasharray = Math.max(vis, .01) + " " + (len * 2 + 1);
      paths[i].style.strokeDashoffset = -a;
    }
    face.style.visibility = t >= RET1 || t < DRAW0 ? "hidden" : "visible";

    /* Sarah BEETS : chaque lettre se dresse quand le point la touche */
    var up = nameShift(t);
    nameEl.style.transform = "translateY(" + lerp(0, -250, up) + "px) scale(" + lerp(1, .42, up) + ")";
    nameCh.forEach(function (c, k) {
      var tk = HOP0 + k * HOPD, s = spring(t - tk + .02, 13, .74), d = kick(t - tk, 16) * .12;
      c.style.opacity = s > 0 ? 1 : 0;
      c.style.transform = "translateY(" + ((1 - s) * 55) + "%) scaleY(" + (s * (1 - d)).toFixed(4) + ")";
    });

    /* communication se lève, le point vient faire le i */
    comCh.forEach(function (c, k) {
      var tk = NAME_UP + .2 + k * .04, s = spring(t - tk, 12, .74);
      var land = c === iCh ? kick(t - LAND_I, 15) * .16 : 0;
      var wave = kick(t - JUMP1 - k * .025, 15) * .1;
      c.style.opacity = s > 0 ? 1 : 0;
      c.style.transform = "translateY(" + ((1 - s) * 70 + wave * 40) + "%) scaleY(" + (s * (1 - land)).toFixed(4) + ")";
    });

    /* le cylindre : passage en 3D puis un mot par temps */
    var st = step(t), eps = .02, vel = Math.abs(step(t + eps) - step(t - eps)) / (2 * eps);
    rot.style.transform = "translateZ(-130px) rotateX(" + (st * 60) + "deg)";
    words.forEach(function (w, k) {
      var ang = (st - k) * 60, c = Math.cos(ang * Math.PI / 180);
      w.style.transform = "rotateX(" + (-k * 60) + "deg) translateZ(130px)";
      w.style.opacity = k === 0 && t < TURN[0] ? 1 : clamp((c - .5) / .5, 0, 1);
    });
    drum.style.filter = vel > .05 ? "blur(" + Math.min(vel * 2.4, 7).toFixed(2) + "px)" : "none";

    /* l'interface : compteur et barre dont le point est la tête */
    var uiIn = expoOut(seg(t, TO_BAR0 + .1, TO_BAR1 + .2)), uiOut = expoInOut(seg(t, BACK0, BACK0 + .45));
    ui.style.opacity = uiIn > 0 && uiOut < 1 ? 1 : 0;
    bar.style.transformOrigin = uiOut > 0 ? "100% 50%" : "0 50%";
    bar.style.transform = "scaleX(" + (uiOut > 0 ? 1 - uiOut : uiIn) + ")";
    fill.style.setProperty("--f", (Math.min(st, 5) / 5).toFixed(4));
    var n = clamp(Math.round(st), 1, 5), fr = st - Math.round(st);
    num.textContent = "0" + n;
    num.style.transform = "translateY(" + (st < 5.5 ? -fr * 40 : 0) + "%)";
    count.style.transform = "translateY(" + ((1 - uiIn) * 100 + uiOut * 100) + "%)";
    count.style.opacity = (1 - uiOut) * uiIn;

    /* digitale se lève sous communication */
    digiCh.forEach(function (c, k) {
      var tk = DIGI0 + k * .06, s = spring(t - tk, 12, .74), wave = kick(t - JUMP1 - (13 + k) * .025, 15) * .1;
      c.style.opacity = s > 0 ? 1 : 0;
      c.style.transform = "translateY(" + ((1 - s) * 70 + wave * 40) + "%) scaleY(" + s.toFixed(4) + ")";
    });

    /* le point : position, étirement selon la vitesse */
    var P = dotPos(t), Pa = dotPos(t - .01), Pb = dotPos(t + .01);
    var vx = (Pb.x - Pa.x) / .02, vy = (Pb.y - Pa.y) / .02, sp = Math.sqrt(vx * vx + vy * vy);
    var str = t >= GROW0 ? 0 : Math.min(sp / 1800, .9), angle = Math.atan2(vy, vx) * 180 / Math.PI;

    /* tout se resserre dans le point final */
    var sh = expoIn(seg(t, SHRINK0, SHRINK1));
    type.style.transformOrigin = M.period.x + "px " + M.period.y + "px";
    type.style.transform = "scale(" + (1 - sh).toFixed(4) + ")";
    type.style.visibility = sh >= .999 ? "hidden" : "visible";
    type.style.filter = sh > .02 && sh < .98 ? "blur(" + (sh * 6).toFixed(2) + "px)" : "none";

    /* puis il grandit jusqu'au noir de la photo */
    var g = expoIn(seg(t, GROW0, GROW1));
    var s = parseFloat(getComputedStyle(stage).getPropertyValue("--s")) || 1;
    var cover = Math.hypot(window.innerWidth, window.innerHeight) / s / 13 * 1.1;
    var scale = 1 + g * cover;
    var cm = seg(t, GROW0, GROW0 + .5);
    var col = RUST.map(function (v, k) { return Math.round(lerp(v, DARK[k], cm)); });
    dot.style.background = "rgb(" + col.join(",") + ")";
    dot.style.transform = "translate(" + P.x.toFixed(2) + "px," + P.y.toFixed(2) + "px) rotate(" + (str > 0 ? angle : 0).toFixed(1) + "deg) scale(" + ((1 + str) * scale).toFixed(4) + "," + ((1 - str * .45) * scale).toFixed(4) + ")";
    dot.style.filter = str > .2 ? "blur(" + ((str - .2) * 3).toFixed(2) + "px)" : "none";
    pin.style.background = g >= 1 ? "#0F0D0E" : "#fff";
  };

  /* ---------- Défilement -> temps ---------- */
  var T_END = 20;
  function fit() {
    var s = Math.min(window.innerWidth / 1000, window.innerHeight / 800);
    stage.style.setProperty("--s", s.toFixed(4));
    measure();
  }
  function progress() {
    var r = root.getBoundingClientRect(), span = r.height - window.innerHeight;
    return { p: span > 0 ? clamp(-r.top / span, 0, 1) : 1, bottom: r.bottom };
  }
  var lastT = -1;
  function frame() {
    var pr = progress(), t = typeof window.__introT === "number" ? window.__introT : reduce ? 17.3 : pr.p * T_END;
    if (t !== lastT) { lastT = t; window.seek(t); }
    doc.classList.toggle("intro-on", !reduce && pr.bottom > window.innerHeight * .5 && t < 19.7);
    requestAnimationFrame(frame);
  }
  function start() { fit(); lastT = -1; requestAnimationFrame(frame); }
  var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  ready.then(start, start);
  window.addEventListener("resize", function () { fit(); lastT = -1; });
})();
