/* Intro « Un seul trait »
   Un point rouille dessine une bulle de message, devient les trois points « en train d'écrire », écrit Sarah BEETS
   en touchant chaque lettre, devient le point final des mots qui défilent, se pose après « digitale » puis
   s'ouvre en rond sur la photo de Sarah en noir et blanc.
   Tout est calculé depuis le temps T (0 à 20 temps) dans window.seek(T), sans état gardé d'une image à l'autre. */
(function () {
  "use strict";
  var root = document.querySelector(".intro");
  if (!root) return;
  var doc = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, c) { return (c || root).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || root).querySelectorAll(s)); };

  var rimEl = $(".intro__rim"), pin = $(".intro__pin"), stage = $(".intro__stage"), type = $(".intro__type"), photo = $(".intro__photo");
  var qPath = $(".intro__q"), mPath = $(".intro__m"), dot = $(".intro__dot"), cue = $(".intro__cue");
  var nameEl = $(".intro__name"), list = $(".intro__list"), digi = $(".intro__digi");
  var nameCh = $$(".ch", nameEl).filter(function (c) { return !c.classList.contains("ch--sp"); });
  var words = $$(".intro__w", list), comCh = $$(".ch", words[0]), digiCh = $$(".ch", digi);
  var match = document.querySelector(".intro + .match");
  var fin = match ? {
    kicker: match.querySelector(".match__kicker"), cta: match.querySelector(".match__cta"),
    lines: Array.prototype.slice.call(match.querySelectorAll(".match__title .line > span"))
  } : null;

  /* ---------- Courbes, toutes fonctions du temps ---------- */
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var lerp = function (a, b, u) { return a + (b - a) * u; };
  var seg = function (t, a, b) { return clamp((t - a) / (b - a), 0, 1); };
  var expoInOut = function (u) { return u <= 0 ? 0 : u >= 1 ? 1 : u < .5 ? Math.pow(2, 20 * u - 10) / 2 : (2 - Math.pow(2, -20 * u + 10)) / 2; };
  var expoOut = function (u) { return u >= 1 ? 1 : 1 - Math.pow(2, -10 * u); };
  var expoIn = function (u) { return u <= 0 ? 0 : Math.pow(2, 10 * u - 10); };
  var sineInOut = function (u) { return -(Math.cos(Math.PI * u) - 1) / 2; };
  /* ressort amorti, sans rebond marqué */
  function spring(t, w, z) {
    if (t <= 0) return 0;
    w = w || 11; z = z || .74;
    var wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
  }
  /* petite impulsion qui retombe, pour les impacts */
  function kick(t, w) { if (t <= 0) return 0; w = w || 14; return Math.exp(-6 * t) * Math.sin(w * t); }

  /* ---------- Mesures (mise en page, refaites au redimensionnement) ---------- */
  var M = null, ctx = document.createElement("canvas").getContext("2d");
  function fontOf(el) { var cs = getComputedStyle(el); return cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily; }
  function baseline(el, top, h) {
    ctx.font = fontOf(el);
    var size = parseFloat(getComputedStyle(el).fontSize), m = ctx.measureText("Hxg");
    var fa = m.fontBoundingBoxAscent || size * .92, fd = m.fontBoundingBoxDescent || size * .24;
    return top + (h - size) / 2 + (size - (fa + fd)) / 2 + fa;
  }
  function glyphTop(el, ch) { ctx.font = fontOf(el); var m = ctx.measureText(ch); return m.actualBoundingBoxAscent || parseFloat(getComputedStyle(el).fontSize) * .7; }
  function measure() {
    var m = {};
    m.len = qPath.getTotalLength();
    var tmp = document.createElementNS("http://www.w3.org/2000/svg", "path");
    tmp.setAttribute("d", qPath.getAttribute("data-q")); qPath.parentNode.appendChild(tmp);
    m.lenQ = tmp.getTotalLength(); tmp.parentNode.removeChild(tmp);
    var nb = baseline(nameEl, nameEl.offsetTop, nameEl.offsetHeight);
    m.lineY = nb + 10;
    /* le gribouillis échantillonné, et sa cible : cinq lignes horizontales parcourues en zigzag (les virages tombent hors écran) */
    var N = 640, G = 5, per = N / G;
    m.samp = []; m.tgt = [];
    for (var i = 0; i < N; i++) {
      var pt = qPath.getPointAtLength(m.len * i / (N - 1)); m.samp.push([pt.x, pt.y]);
      var g = Math.min(G - 1, Math.floor(i / per)), f = (i - g * per) / (per - 1);
      if (g % 2) f = 1 - f;
      m.tgt.push([lerp(-520, 1620, f), 290 + g * 55]);
    }
    m.name = nameCh.map(function (c) { return { x: c.offsetLeft + c.offsetWidth / 2, y: nb - glyphTop(nameEl, c.textContent) - 15 }; });
    m.nameOrigin = { x: nameEl.offsetWidth, y: nameEl.offsetTop + nameEl.offsetHeight };
    var lb = baseline(words[0], list.offsetTop, list.offsetHeight);
    m.period = { x: words[0].offsetWidth + 30, y: lb - 15 };
    m.period2 = { x: m.period.x, y: baseline(digi, digi.offsetTop, digi.offsetHeight) - 15 };
    m.center = { x: 550, y: 400 };
    m.gap = list.offsetHeight;
    M = m;
  }

  /* ---------- Chronologie, en temps (120 BPM, un temps par cran) ---------- */
  var DRAW0 = .6, DRAWQ = 1.6, DRAW1 = 3.4, COMB0 = 3.5, COMB1 = 4.4, CONV1 = 5.05, LINE0 = 7.95, LINE1 = 8.5;
  var HOP0 = 5.5, HOPD = .27;
  var NAME_UP = 8.2, LAND = 9.05;
  var TURN = [9.7, 10.7, 11.7, 12.7, 13.7, 14.7], TURND = .5;
  var CLEAN0 = 15.25, DIGI0 = 15.45, JUMP0 = 16.3, JUMP1 = 17.1, SHRINK0 = 17.45, SHRINK1 = 18.3, CENTER1 = 18.8, OPEN0 = 18.8, OPEN1 = 19.85;

  function hop(t, t0, t1, a, b, h) {
    var u = seg(t, t0, t1);
    return { x: lerp(a.x, b.x, sineInOut(u)), y: lerp(a.y, b.y, u) - h * 4 * u * (1 - u) };
  }
  function drawLen(t) {
    /* d'abord le point d'interrogation, puis le trait s'emballe en accélérant */
    if (t < DRAWQ) return M.lenQ * sineInOut(seg(t, DRAW0, DRAWQ));
    var u = seg(t, DRAWQ, DRAW1);
    return M.lenQ + (M.len - M.lenQ) * u * u * (1.4 - .4 * u);
  }
  function step(t) { var s = 0; for (var k = 0; k < TURN.length; k++) s += expoInOut(seg(t, TURN[k], TURN[k] + TURND)); return s; }
  function nameShift(t) { return expoInOut(seg(t, NAME_UP, NAME_UP + .85)); }
  function dotPos(t) {
    if (t < HOP0 - .45) return M.center;
    if (t < HOP0) return hop(t, HOP0 - .45, HOP0, M.center, M.name[0], 160);
    var last = nameCh.length - 1;
    if (t < HOP0 + last * HOPD) {
      var k = Math.floor((t - HOP0) / HOPD), a = M.name[k], b = M.name[k + 1];
      return hop(t, HOP0 + k * HOPD, HOP0 + (k + 1) * HOPD, a, b, 70 + Math.abs(b.x - a.x) * .25);
    }
    if (t < NAME_UP) return M.name[last];
    if (t < LAND) return hop(t, NAME_UP, LAND, M.name[last], M.period, 170);
    if (t < JUMP0) return M.period;
    if (t < JUMP1) return hop(t, JUMP0, JUMP1, M.period, M.period2, 230);
    if (t < SHRINK1) return M.period2;
    var c = expoInOut(seg(t, SHRINK1, CENTER1));
    return { x: lerp(M.period2.x, M.center.x, c), y: lerp(M.period2.y, M.center.y, c) };
  }
  function dotSize() { return 1; }

  /* ---------- La fonction qui pose une image ---------- */
  window.seek = function (t) {
    if (!M) return;
    var s = parseFloat(stage.style.getPropertyValue("--s")) || 1;
    cue.style.opacity = 1 - seg(t, .15, .5);
    cue.style.transform = "translateY(" + (expoIn(seg(t, .15, .5)) * 30) + "px)";

    /* le trait : un point d'interrogation qui s'emballe, se peigne en lignes, puis se resserre en ligne de base */
    var Ld = t < DRAW1 ? drawLen(t) : M.len;
    var drawing = t < COMB0;
    qPath.style.visibility = drawing && Ld > .5 ? "visible" : "hidden";
    qPath.style.strokeDasharray = Math.max(Ld, .01) + " " + (M.len * 2 + 1);
    var u1 = expoInOut(seg(t, COMB0, COMB1)), u2 = expoInOut(seg(t, COMB1 + .05, CONV1)), u3 = expoInOut(seg(t, LINE0, LINE1));
    if (!drawing && u3 < 1) {
      var d = "";
      for (var i = 0; i < M.samp.length; i++) {
        var a = M.samp[i], b = M.tgt[i];
        var x = lerp(a[0], b[0], u1), y = lerp(lerp(a[1], b[1], u1), M.lineY, u2);
        x = lerp(x, 990, u3);
        d += (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
      }
      mPath.setAttribute("d", d);
      mPath.style.visibility = "visible";
      mPath.style.strokeWidth = lerp(4, 3, u1);
    } else mPath.style.visibility = "hidden";

    /* Sarah BEETS : chaque lettre se dresse quand le point la touche */
    var up = nameShift(t);
    nameEl.style.transform = "translateY(" + lerp(0, -320, up) + "px) scale(" + lerp(1, .4, up) + ")";
    nameCh.forEach(function (c, k) {
      var tk = HOP0 + k * HOPD, sp = spring(t - tk + .02, 13, .74), d = kick(t - tk, 16) * .12;
      c.style.opacity = sp > 0 ? 1 : 0;
      c.style.transform = "translateY(" + ((1 - sp) * 55) + "%) scaleY(" + (sp * (1 - d)).toFixed(4) + ")";
    });

    /* la liste des mots : le mot actif en noir, les voisins en gris clair, le point en point final */
    var st = step(t), eps = .02, vel = Math.abs(step(t + eps) - step(t - eps)) / (2 * eps);
    var clean = 1 - expoInOut(seg(t, CLEAN0, CLEAN0 + .45)), listIn = expoOut(seg(t, LAND - .1, LAND + .5));
    words.forEach(function (w, k) {
      var d = Math.abs(k - st);
      var op = d < 1 ? lerp(1, .16, d) : d < 1.6 ? lerp(.16, 0, (d - 1) / .6) : 0;
      if (k > 0) op *= listIn;
      if (k !== 6 && k !== 0) op *= clean;
      if (k === 0 && st > .5) op *= clean;
      w.style.opacity = op.toFixed(3);
      w.style.transform = "translateY(" + ((k - st) * M.gap).toFixed(2) + "px)";
      w.style.visibility = op < .005 ? "hidden" : "visible";
    });
    comCh.forEach(function (c, k) {
      var tk = NAME_UP + .2 + k * .04, sp = spring(t - tk, 12, .74);
      c.style.opacity = sp > 0 ? 1 : 0;
      c.style.transform = "translateY(" + ((1 - sp) * 70) + "%) scaleY(" + sp.toFixed(4) + ")";
    });

    /* digitale se lève sous communication, puis une vague quand le point s'y pose */
    digiCh.forEach(function (c, k) {
      var tk = DIGI0 + k * .06, sp = spring(t - tk, 12, .74), wave = kick(t - JUMP1 - k * .03, 15) * .1;
      c.style.opacity = sp > 0 ? 1 : 0;
      c.style.transform = "translateY(" + ((1 - sp) * 70 + wave * 40) + "%) scaleY(" + sp.toFixed(4) + ")";
    });

    /* le point : position, taille, étirement selon la vitesse, petit tassement à chaque mot */
    var P = dotPos(t), Pa = dotPos(t - .01), Pb = dotPos(t + .01);
    var vx = (Pb.x - Pa.x) / .02, vy = (Pb.y - Pa.y) / .02, speed = Math.sqrt(vx * vx + vy * vy);
    var str = t >= OPEN0 ? 0 : Math.min(speed / 1800, .9), ang = str > 0 ? Math.atan2(vy, vx) * 180 / Math.PI : 0;
    var tap = 0;
    TURN.forEach(function (tk) { tap += kick(t - (tk + TURND * .55), 16) * .22; });
    tap += kick(t - LAND, 15) * .25 + kick(t - JUMP1, 15) * .25;

    /* tout se resserre dans le point final */
    var sh = expoIn(seg(t, SHRINK0, SHRINK1));
    type.style.transformOrigin = M.period2.x + "px " + M.period2.y + "px";
    type.style.transform = "scale(" + (1 - sh).toFixed(4) + ")";
    type.style.visibility = sh >= .999 ? "hidden" : "visible";

    /* puis il s'ouvre en rond sur la photo : un liseré rouille autour, la photo dedans */
    var vw = window.innerWidth, vh = window.innerHeight;
    var X = vw / 2 + (P.x - 550) * s, Y = vh / 2 + (P.y - 400) * s;
    var far = Math.max(Math.hypot(X, Y), Math.hypot(vw - X, Y), Math.hypot(X, vh - Y), Math.hypot(vw - X, vh - Y));
    var o = expoIn(seg(t, OPEN0, OPEN1));
    var rPx = o * (far + 40);
    var rim = 6 * s;
    photo.style.clipPath = o > 0 ? "circle(" + Math.max(0, rPx - rim).toFixed(1) + "px at " + X.toFixed(1) + "px " + Y.toFixed(1) + "px)" : "circle(0px at 50% 50%)";
    photo.style.visibility = o > 0 ? "visible" : "hidden";
    rimEl.style.clipPath = "circle(" + rPx.toFixed(1) + "px at " + X.toFixed(1) + "px " + Y.toFixed(1) + "px)";
    rimEl.style.visibility = o > 0 ? "visible" : "hidden";
    /* le point saute sur Sarah BEETS puis se rétracte pendant son dernier saut, il ne se pose plus après les mots */
    var gone = expoIn(seg(t, NAME_UP + .15, LAND - .1));
    dot.style.visibility = gone >= .999 ? "hidden" : "visible";
    var scale = 1 - gone;
    dot.style.transform = "translate(" + P.x.toFixed(2) + "px," + P.y.toFixed(2) + "px) rotate(" + ang.toFixed(1) + "deg) scale(" + ((1 + str + tap) * scale).toFixed(4) + "," + ((1 - str * .45 - tap) * scale).toFixed(4) + ")";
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
  /* la question de fin se lève quand on continue à défiler sur la photo */
  function finale(past) {
    if (!fin) return;
    var e = function (k) { return expoOut(seg(past, k * .12, k * .12 + .55)); };
    if (fin.kicker) { fin.kicker.style.opacity = e(0); fin.kicker.style.transform = "translateY(" + ((1 - e(0)) * 24) + "px)"; }
    fin.lines.forEach(function (l, k) { l.style.transform = "translateY(" + ((1 - e(k + 1)) * 108) + "%)"; });
    if (fin.cta) { fin.cta.style.opacity = e(3); fin.cta.style.transform = "translateY(" + ((1 - e(3)) * 24) + "px)"; }
  }
  var lastT = -1, lastPast = -1;
  function frame() {
    var pr = progress(), vh = window.innerHeight;
    var t = typeof window.__introT === "number" ? window.__introT : reduce ? 17.2 : pr.p * T_END;
    if (t !== lastT) { lastT = t; window.seek(t); }
    var done = !reduce && pr.p >= 1 && typeof window.__introT !== "number";
    pin.style.opacity = done ? "0" : "1";
    var past = reduce ? 1 : clamp((vh - pr.bottom) / (vh * .3), 0, 1);
    if (past !== lastPast) { lastPast = past; finale(past); }
    var on = !reduce && pr.p < .995 && pr.bottom > 0;
    if (on !== lastOn) { lastOn = on; doc.classList.toggle("intro-on", on); }
    if (!useTicker) requestAnimationFrame(frame);
  }
  var lastOn = null, useTicker = !!(window.gsap && window.gsap.ticker && window.Lenis && !reduce);
  function start() {
    fit(); lastT = -1;
    if (useTicker) window.gsap.ticker.add(frame); else requestAnimationFrame(frame);
  }
  var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  ready.then(start, start);
  window.addEventListener("resize", function () { fit(); lastT = -1; });
})();
