/* Everything around the 3D view: the index list, data file, dials, giant name,
   reticle, the jump HUD and the text effects that decode each record when the
   ship arrives at a planet. */
(function () {
  'use strict';
  var O = (window.ORBITAL = window.ORBITAL || {});
  var GLYPHS = '▓▒░<>/\\[]{}=+*#_01ΣΔΞ';

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function retrigger(e, cls) {
    e.classList.remove(cls);
    void e.offsetWidth;
    e.classList.add(cls);
  }
  function fmt(v, dec) {
    return v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace('-', '−');
  }

  O.createUI = function (planets, opts) {
    var reduced = !!opts.reduced;
    var N = planets.length;
    var root = document.documentElement;
    var app = $('app');
    var current = null;
    var tokens = new WeakMap();

    function token(e) { var t = (tokens.get(e) || 0) + 1; tokens.set(e, t); return t; }

    /* Characters resolve left to right out of random glyphs. */
    function scramble(e, text, dur) {
      var t = token(e);
      if (reduced) { e.textContent = text; return; }
      var start = performance.now();
      (function frame(now) {
        if (tokens.get(e) !== t) return;
        var k = Math.min(1, (now - start) / dur);
        var out = '';
        for (var i = 0; i < text.length; i++) {
          var ch = text[i];
          out += ch === ' ' || i / text.length < k ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        }
        e.textContent = out;
        if (k < 1) requestAnimationFrame(frame);
      })(start);
    }

    function typewrite(e, text, dur) {
      var t = token(e);
      if (reduced) { e.textContent = text; return; }
      var start = performance.now();
      (function frame(now) {
        if (tokens.get(e) !== t) return;
        var k = Math.min(1, (now - start) / dur);
        e.textContent = text.slice(0, Math.round(text.length * k));
        if (k < 1) requestAnimationFrame(frame);
      })(start);
    }

    function countTo(e, from, to, dec, dur, delay) {
      var t = token(e);
      if (reduced) { e.textContent = fmt(to, dec); return; }
      var start = performance.now() + delay;
      (function frame(now) {
        if (tokens.get(e) !== t) return;
        var k = Math.max(0, Math.min(1, (now - start) / dur));
        var ease = 1 - Math.pow(1 - k, 4);
        e.textContent = fmt(from + (to - from) * ease, dec);
        if (k < 1) requestAnimationFrame(frame);
      })(performance.now());
    }

    /* ---------- index list ---------- */
    var list = $('list');
    var listItems = planets.map(function (p, i) {
      var li = el('li');
      var b = el('button', 'pl');
      b.type = 'button';
      b.setAttribute('aria-label', p.name + ', ' + p.cls);
      var no = el('span', 'no', String(i + 1).padStart(2, '0'));
      var th = el('span', 'th');
      var c = p.visual.colors;
      th.style.background = 'radial-gradient(circle at 34% 32%, ' + c[2] + ', ' + c[1] + ' 45%, ' + c[0] + ' 72%, #000 100%)';
      var tx = el('span', 'tx');
      tx.appendChild(el('span', 'nm', p.name));
      tx.appendChild(el('span', 'cl', p.cls));
      b.appendChild(no); b.appendChild(th); b.appendChild(tx);
      b.addEventListener('click', function () { opts.onPick(i); });
      li.appendChild(b);
      list.appendChild(li);
      return { btn: b, th: th };
    });

    /* ---------- track ---------- */
    var ticks = $('ticks');
    var marker = $('marker');
    var tickBtns = planets.map(function (p, i) {
      var b = el('button', 'tick');
      b.type = 'button';
      b.setAttribute('aria-label', p.name);
      b.appendChild(el('span', 'tn', String(i + 1).padStart(2, '0')));
      b.addEventListener('click', function () { opts.onPick(i); });
      ticks.appendChild(b);
      return b;
    });

    /* ---------- stats ---------- */
    var stats = $('stats');
    var rows = O.STATS.map(function (s) {
      var row = el('div', 'stat');
      row.appendChild(el('dt', null, s.label));
      var dd = el('dd');
      var num = el('b', 'num', '0');
      dd.appendChild(num);
      if (s.unit) dd.appendChild(el('small', null, s.unit));
      row.appendChild(dd);
      var bar = el('i', 'bar');
      var fillEl = el('i');
      bar.appendChild(fillEl);
      row.appendChild(bar);
      stats.appendChild(row);
      return { num: num, fill: fillEl };
    });

    /* ---------- giant name behind the planet ---------- */
    var giant = $('giant');
    var focusBox = { w: 600, h: 400 };
    function fitWord(w) {
      w.style.fontSize = '100px';
      var tw = w.scrollWidth || 1;
      var fs = Math.min((100 * focusBox.w * 0.98) / tw, focusBox.h * 0.46);
      w.style.fontSize = Math.max(40, fs).toFixed(1) + 'px';
    }
    function clearGiant() {
      Array.prototype.forEach.call(giant.querySelectorAll('.word:not(.out)'), function (old) {
        old.classList.add('out');
        setTimeout(function () { old.remove(); }, 700);
      });
    }
    function setGiant(name) {
      clearGiant();
      var w = el('div', 'word');
      for (var i = 0; i < name.length; i++) {
        var ch = el('span', 'ch', name[i]);
        ch.style.setProperty('--i', i);
        w.appendChild(ch);
      }
      giant.appendChild(w);
      fitWord(w);
    }

    /* ---------- barcode ---------- */
    var SVGNS = 'http://www.w3.org/2000/svg';
    function barcode(n) {
      var svg = $('barcode');
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var s = n * 7919 + 17;
      function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
      var x = 0;
      while (x < 118) {
        var w = 1 + Math.floor(r() * 3);
        if (r() > 0.3) {
          var rect = document.createElementNS(SVGNS, 'rect');
          rect.setAttribute('x', x);
          rect.setAttribute('width', w);
          rect.setAttribute('height', 26);
          rect.style.animationDelay = ((x / 118) * 0.35).toFixed(2) + 's';
          svg.appendChild(rect);
        }
        x += w + 1 + Math.floor(r() * 2);
      }
    }

    /* ---------- atmosphere ---------- */
    function atmosphere(p) {
      var bar = $('atmo-bar'), key = $('atmo-key');
      bar.textContent = ''; key.textContent = '';
      var total = p.atmo.reduce(function (a, g) { return a + g[1]; }, 0);
      var shades = [1, 0.62, 0.38, 0.2];
      var trace = p.atmo.length === 1;
      p.atmo.forEach(function (g, i) {
        var seg = el('i', 'seg');
        seg.style.flexGrow = g[1] / total;
        seg.style.setProperty('--o', trace ? 0.25 : shades[i] || 0.15);
        seg.style.animationDelay = i * 90 + 'ms';
        bar.appendChild(seg);
        var li = el('li');
        var sw = el('i', 'sw');
        sw.style.setProperty('--o', trace ? 0.25 : shades[i] || 0.15);
        li.appendChild(sw);
        li.appendChild(el('span', null, trace ? g[0] : g[0] + ' ' + g[1] + '%'));
        key.appendChild(li);
      });
    }

    /* ---------- reticle ---------- */
    var reticle = $('reticle');
    var locked = false;

    /* ---------- jump HUD ---------- */
    var transit = $('transit'), trRoute = $('tr-route'), trFill = $('tr-fill');
    var trDist = $('tr-dist'), trLight = $('tr-light'), trEta = $('tr-eta');
    var glow = $('warp-glow'), punch = $('punch');
    var lastWarp = 0, styled = { glow: -1 };
    var routeBase = '', queued = -1;
    /* Screen readers hear one plain sentence per departure and arrival; the
       animated panel itself is not a live region. */
    var srStatus = $('sr-status');
    function announce(text) {
      if (!srStatus) return;
      srStatus.textContent = '';
      setTimeout(function () { srStatus.textContent = text; }, 60);
    }
    function fmtTime(sec) {
      if (sec < 60) return Math.round(sec) + ' s';
      var m = Math.floor(sec / 60), r = Math.round(sec % 60);
      if (r === 60) { m += 1; r = 0; }
      if (m < 60) return m + ' min ' + String(r).padStart(2, '0') + ' s';
      return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
    }
    function mark(i) {
      listItems.forEach(function (it, k) { it.btn.setAttribute('aria-current', k === i ? 'true' : 'false'); });
      tickBtns.forEach(function (b, k) { b.setAttribute('aria-current', k === i ? 'true' : 'false'); });
      var li = listItems[i].btn.parentNode;
      if (list.scrollWidth > list.clientWidth + 4) {
        list.scrollTo({ left: li.offsetLeft - list.clientWidth / 2 + li.offsetWidth / 2, behavior: reduced ? 'auto' : 'smooth' });
      }
    }
    /* A jump has started: name the route and light-time, highlight the target. */
    function depart(from, to, dur, total) {
      var a = from >= 0 ? planets[from].name.toUpperCase() : 'DEEP SPACE';
      routeBase = a + ' \u2192 ' + planets[to].name.toUpperCase();
      trRoute.textContent = routeBase;
      queued = -1;
      trLight.textContent = fmtTime(O.lightSeconds(total));
      transit.style.setProperty('--tr', planets[to].accent);
      app.style.setProperty('--warp-c', planets[to].accent);
      transit.classList.add('on');
      app.classList.add('in-transit');
      clearGiant();
      mark(to);
      announce('Jumping to ' + planets[to].name + ', ' + dur.toFixed(1) + ' seconds.');
    }
    /* A planet picked mid-jump that has to wait for this jump to finish. */
    function queue(i, to) {
      queued = i;
      if (i >= 0) {
        trRoute.textContent = routeBase + ' \u25B8 ' + planets[i].name.toUpperCase();
        mark(i);
        announce('Next: ' + planets[i].name + ', after this jump.');
      } else {
        trRoute.textContent = routeBase;
        if (to >= 0) mark(to);
      }
    }

    /* ---------- show a planet ---------- */
    function show(i) {
      var p = planets[i];
      var prev = current;
      current = i;
      app.classList.remove('pre');
      announce(p.name + '. ' + p.cls + '. ' + p.blurb);
      root.style.setProperty('--accent', p.accent);
      setGiant(p.name.toUpperCase());

      scramble($('p-code'), p.code, 500);
      scramble($('p-name'), p.name.toUpperCase(), 650);
      var jp = $('p-jp');
      jp.textContent = p.jp;
      retrigger(jp, 'pop');
      $('p-desc-ghost').textContent = p.blurb + ' \u2588';
      typewrite($('p-desc'), p.blurb, reduced ? 0 : 1100);

      O.STATS.forEach(function (s, k) {
        var from = prev == null ? 0 : planets[prev].num[s.k];
        countTo(rows[k].num, from, p.num[s.k], p.dec[s.k], 950, k * 55);
        rows[k].fill.style.transitionDelay = k * 55 + 'ms';
        rows[k].fill.style.setProperty('--w', p.bar[s.k]);
      });
      atmosphere(p);

      /* Orbit dial: lap time grows with the cube root of the real period. */
      var lap = 2.4 * Math.pow(p.num.year / 88, 0.33);
      $('orbiter').style.animationDuration = lap.toFixed(2) + 's';
      $('d-year').textContent = fmt(p.num.year, p.dec.year) + ' d';
      $('tilt-g').style.transform = 'rotate(' + p.tilt + 'deg)';
      $('d-tilt').textContent = p.tilt + '°';

      scramble($('cls-name'), p.cls, 500);
      $('cls-desc').textContent = O.CLASSES[p.cls];
      retrigger($('cls-arrow'), 'spin');

      mark(queued >= 0 ? queued : i);
      marker.style.left = (((i + 0.5) / N) * 100).toFixed(3) + '%';
      transit.classList.remove('on');
      app.classList.remove('in-transit');

      $('vol').textContent = String(i + 1).padStart(2, '0');
      barcode(i + 1);
      if (!reduced) retrigger($('barcode'), 'go');
      $('ret-name').textContent = p.name.toUpperCase();
      $('ret-no').textContent = String(i + 1).padStart(2, '0') + '/' + String(N).padStart(2, '0');
      if (!reduced) retrigger($('flash'), 'go');
      locked = false;
    }

    /* Per-frame HUD: reticle size and lock, track marker, jump readouts, warp glow. */
    function frame(h) {
      var rs = Math.max(60, h.pxR * 2.45);
      reticle.style.setProperty('--rs', rs.toFixed(1) + 'px');
      reticle.style.opacity = (h.lock * 0.9).toFixed(3);
      if (h.lock > 0.95 && !locked) { locked = true; if (!reduced) retrigger(reticle, 'lock'); }
      if (h.lock < 0.5) locked = false;
      marker.style.left = (((h.pos + 0.5) / N) * 100).toFixed(3) + '%';

      if (h.jump) {
        var j = h.jump;
        trFill.style.transform = 'scaleX(' + Math.min(1, j.p != null ? j.p : j.t / j.T).toFixed(4) + ')';
        trDist.textContent = fmt(j.remain, j.remain < 100 ? 1 : 0);
        trEta.textContent = Math.max(0, j.T - j.t).toFixed(1);
      }
      var w = Math.round(h.warp * 200) / 200;
      if (w !== styled.glow) {
        styled.glow = w;
        glow.style.opacity = (w * 0.85).toFixed(3);
        giant.style.opacity = (1 - w * 0.94).toFixed(3);
        giant.style.transform = w > 0 ? 'scale(' + (1 + w * 0.4).toFixed(3) + ')' : '';
      }
      if (!reduced && h.warp > 0.55 && lastWarp <= 0.55) retrigger(punch, 'go');
      lastWarp = h.warp;
    }

    function layout(f) {
      focusBox.w = f.w; focusBox.h = f.h;
      app.style.setProperty('--fx', f.x.toFixed(1) + 'px');
      app.style.setProperty('--fy', f.y.toFixed(1) + 'px');
      app.style.setProperty('--fh', f.h.toFixed(1) + 'px');
      var w = giant.querySelector('.word:not(.out)');
      if (w) fitWord(w);
    }

    function setThumbs(urls) {
      if (!urls) return;
      urls.forEach(function (u, i) {
        listItems[i].th.style.background = 'url(' + u + ') center / cover no-repeat';
        listItems[i].th.classList.add('rendered');
      });
    }

    function probe(info, x, y) {
      var pr = $('probe');
      if (!info) { pr.hidden = true; return; }
      pr.hidden = false;
      pr.style.transform = 'translate(' + (x + 16).toFixed(0) + 'px,' + (y + 14).toFixed(0) + 'px)';
      var lat = Math.abs(info.lat).toFixed(2) + '°' + (info.lat >= 0 ? 'N' : 'S');
      var lon = Math.abs(info.lon).toFixed(2) + '°' + (info.lon >= 0 ? 'E' : 'W');
      pr.textContent = info.label ? info.label : 'SCAN ' + lat + ' ' + lon;
    }

    return { show: show, depart: depart, queue: queue, frame: frame, layout: layout, setThumbs: setThumbs, probe: probe };
  };
})();
