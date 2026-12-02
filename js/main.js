/* Boot, layout and input: drag/swipe, wheel, keys, hash links. */
(function () {
  'use strict';
  var O = window.ORBITAL;
  var planets = O.PLANETS;
  var N = planets.length;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var desktopMQ = window.matchMedia('(min-width: 900px) and (min-height: 560px)');

  var app = document.getElementById('app');
  var focusEl = document.getElementById('focus');
  var canvas = document.getElementById('gl');
  var panel = document.getElementById('panel');
  var list = document.getElementById('list');

  function wrap(i) { return ((i % N) + N) % N; }
  function indexFromHash() {
    var h = (location.hash || '').slice(1).toLowerCase();
    for (var i = 0; i < N; i++) if (planets[i].id === h) return i;
    return -1;
  }
  var initial = indexFromHash();
  if (initial < 0) initial = 2;

  var scene = null;
  try {
    scene = O.createScene(canvas, planets, { reduced: reduced, initial: initial });
  } catch (e) {
    if (window.console) console.error(e);
    scene = null;
  }

  var current = -1;
  var ui = O.createUI(planets, { reduced: reduced, onPick: function (i) { select(i); } });

  function apply(i) {
    if (i === current) return;
    current = i;
    ui.show(i);
    if (!scene) {
      var c = planets[i].visual.colors;
      app.style.setProperty('--c1', c[2]);
      app.style.setProperty('--c2', c[1]);
      app.style.setProperty('--c3', c[0]);
    }
    try { history.replaceState(null, '', '#' + planets[i].id); } catch (e) { /* sandboxed */ }
  }
  function select(i) { if (scene) scene.select(i); else apply(wrap(i)); }
  function step(d) { if (scene) scene.step(d); else apply(wrap(current + d)); }

  var uiTimer = 0;
  var lastHud = { fps: 60 };
  if (scene) {
    scene.onChange(function (i, dragging) {
      clearTimeout(uiTimer);
      if (dragging) uiTimer = setTimeout(function () { apply(i); }, 110);
      else apply(i);
    });
    scene.onFrame(function (h) { lastHud = h; ui.frame(h); });
  } else {
    app.classList.add('no-gl');
  }

  /* ---------- layout ---------- */
  function layout() {
    var a = app.getBoundingClientRect();
    var f = focusEl.getBoundingClientRect();
    var desk = desktopMQ.matches;
    var fx = f.left - a.left + f.width / 2;
    var fy = f.top - a.top + f.height / 2;
    var w = Math.max(1, Math.round(a.width));
    var h = Math.max(1, Math.round(desk ? a.height : f.bottom - a.top));
    app.style.setProperty('--gl-h', h + 'px');
    ui.layout({ x: fx, y: fy, w: f.width, h: f.height });
    if (scene) scene.resize(w, h, { x: fx, y: fy, hw: f.width / 2, hh: f.height / 2 }, 0.8);
  }
  var ro = new ResizeObserver(function () { layout(); });
  ro.observe(app);
  ro.observe(focusEl);
  window.addEventListener('resize', layout);
  layout();

  if (scene && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      scene.setPaused(!entries[0].isIntersecting);
    });
    io.observe(canvas);
  }

  /* ---------- drag / swipe / tap ---------- */
  var drag = null;
  function stepPx() { return Math.max(180, Math.min(420, app.clientWidth * (desktopMQ.matches ? 0.3 : 0.45))); }
  function local(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function hover(e) {
    var p = local(e);
    var info = scene.probe(p.x, p.y);
    if (info) {
      focusEl.style.cursor = 'crosshair';
      ui.probe(info, p.x, p.y);
      return;
    }
    var i = scene.pick(p.x, p.y);
    if (i >= 0 && i !== scene.getActive()) {
      focusEl.style.cursor = 'pointer';
      ui.probe({ label: 'SELECT ▸ ' + planets[i].name.toUpperCase() }, p.x, p.y);
    } else {
      focusEl.style.cursor = '';
      ui.probe(null);
    }
  }
  focusEl.addEventListener('pointerdown', function (e) {
    if (!scene || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { id: e.pointerId, x0: e.clientX, t0: scene.dragStart(), moved: false, hist: [{ x: e.clientX, t: performance.now() }] };
    try { focusEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  focusEl.addEventListener('pointermove', function (e) {
    if (drag && e.pointerId === drag.id) {
      var dx = e.clientX - drag.x0;
      if (!drag.moved && Math.abs(dx) > 6) {
        drag.moved = true;
        focusEl.classList.add('dragging');
        ui.probe(null);
      }
      if (drag.moved) scene.dragTo(drag.t0 - dx / stepPx());
      drag.hist.push({ x: e.clientX, t: performance.now() });
      if (drag.hist.length > 6) drag.hist.shift();
      return;
    }
    if (scene && e.pointerType === 'mouse') hover(e);
  });
  function end(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag;
    drag = null;
    focusEl.classList.remove('dragging');
    if (d.moved) {
      var a = d.hist[0], b = d.hist[d.hist.length - 1];
      var v = b.t - a.t > 0 ? (b.x - a.x) / (b.t - a.t) : 0;
      scene.dragEnd(Math.max(-0.6, Math.min(0.6, -v * 0.5)));
    } else {
      scene.dragEnd(0);
      if (!cancelled) {
        var p = local(e);
        var i = scene.pick(p.x, p.y);
        if (i >= 0 && i !== scene.getActive()) select(i);
      }
    }
  }
  focusEl.addEventListener('pointerup', function (e) { end(e, false); });
  focusEl.addEventListener('pointercancel', function (e) { end(e, true); });
  focusEl.addEventListener('pointerleave', function () { if (!drag) ui.probe(null); });

  window.addEventListener('pointermove', function (e) {
    if (!scene || e.pointerType !== 'mouse') return;
    scene.setParallax((e.clientX / window.innerWidth - 0.5) * 2, -(e.clientY / window.innerHeight - 0.5) * 2);
  });

  /* ---------- wheel (laptop layout only; the phone layout scrolls) ---------- */
  var wAcc = 0, wLast = 0, wTimer = 0;
  window.addEventListener('wheel', function (e) {
    if (!desktopMQ.matches) return;
    var t = e.target;
    if (t.closest) {
      if (t.closest('#panel') && panel.scrollHeight > panel.clientHeight + 2) return;
      if (t.closest('#list') && list.scrollHeight > list.clientHeight + 2) return;
    }
    e.preventDefault();
    wAcc += Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    clearTimeout(wTimer);
    wTimer = setTimeout(function () { wAcc = 0; }, 180);
    var now = performance.now();
    if (Math.abs(wAcc) >= 30 && now - wLast > 380) {
      step(wAcc > 0 ? 1 : -1);
      wAcc = 0;
      wLast = now;
    }
  }, { passive: false });

  /* ---------- keys ---------- */
  window.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key, desk = desktopMQ.matches;
    if (k === 'ArrowRight' || (desk && k === 'ArrowDown')) { e.preventDefault(); step(1); }
    else if (k === 'ArrowLeft' || (desk && k === 'ArrowUp')) { e.preventDefault(); step(-1); }
    else if (/^[1-8]$/.test(k)) select(+k - 1);
    else if (desk && k === 'Home') { e.preventDefault(); select(0); }
    else if (desk && k === 'End') { e.preventDefault(); select(N - 1); }
  });
  document.getElementById('prev').addEventListener('click', function () { step(-1); });
  document.getElementById('next').addEventListener('click', function () { step(1); });
  window.addEventListener('hashchange', function () {
    var i = indexFromHash();
    if (i >= 0 && i !== current) select(i);
  });

  /* ---------- status bar ---------- */
  var now0 = new Date();
  document.getElementById('side-date').textContent =
    '2077.' + String(now0.getMonth() + 1).padStart(2, '0') + '.' + String(now0.getDate()).padStart(2, '0') + ' — SOL SURVEY';
  function clock() {
    var d = new Date();
    document.getElementById('clock').textContent = [d.getHours(), d.getMinutes(), d.getSeconds()]
      .map(function (n) { return String(n).padStart(2, '0'); }).join(':');
    document.getElementById('fps').textContent = scene ? lastHud.fps : '--';
  }
  clock();
  setInterval(clock, 1000);

  /* ---------- boot ---------- */
  var boot = document.getElementById('boot');
  var t0 = performance.now();
  if (scene) scene.start();
  var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  var timeout = new Promise(function (res) { setTimeout(res, 2500); });
  Promise.race([fontsReady, timeout]).then(function () {
    layout();
    if (scene) {
      try { ui.setThumbs(scene.thumbnails(112)); } catch (e) { /* keep gradient placeholders */ }
    }
    var wait = reduced ? 0 : Math.max(0, 1000 - (performance.now() - t0));
    setTimeout(function () {
      boot.classList.add('done');
      select(initial);
      setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 800);
    }, wait);
  });
})();
