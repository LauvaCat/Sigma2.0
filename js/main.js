/* Boot, layout and input: swipe, wheel, keys, buttons and hash links. Every
   input asks the scene for a jump; the scene reports departures, arrivals and
   per-frame HUD numbers back to the UI. */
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
  var bootTarget = initial;   /* follows hash edits made during the boot screen */

  var scene = null;
  try {
    scene = O.createScene(canvas, planets, { reduced: reduced, initial: initial });
  } catch (e) {
    if (window.console) console.error(e);
    scene = null;
  }

  var current = -1;
  var booted = false;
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
  function select(i) {
    if (!booted) return;
    if (scene) scene.select(wrap(i)); else apply(wrap(i));
  }
  function step(d) {
    if (!booted) return;
    if (scene) scene.step(d); else apply(wrap(current + d));
  }

  var lastHud = { fps: 60 };
  if (scene) {
    scene.onChange(function (i) { apply(i); });
    scene.onDepart(function (from, to, dur, total) { ui.depart(from, to, dur, total); });
    scene.onQueue(function (i, to) { ui.queue(i, to); });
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
  window.addEventListener('orientationchange', function () { setTimeout(layout, 250); });
  layout();

  if (scene && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      scene.setPaused(!entries[entries.length - 1].isIntersecting);
    });
    io.observe(canvas);
  }

  /* ---------- swipe: drag pulls the view with resistance, release jumps ---------- */
  var drag = null;
  function local(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function hover(e) {
    if (!scene) return;
    var p = local(e);
    var info = scene.probe(p.x, p.y);
    focusEl.style.cursor = info ? 'crosshair' : '';
    ui.probe(info, p.x, p.y);
  }
  focusEl.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag) {
      /* A second finger: this is a pinch, not a swipe. */
      drag.multi = true;
      focusEl.classList.remove('dragging');
      if (scene) scene.nudge(0);
      return;
    }
    drag = { id: e.pointerId, x0: e.clientX, moved: false, hist: [{ x: e.clientX, t: performance.now() }] };
    try { focusEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  focusEl.addEventListener('pointermove', function (e) {
    if (drag && e.pointerId === drag.id) {
      if (drag.multi) return;
      var dx = e.clientX - drag.x0;
      if (!drag.moved && Math.abs(dx) > 8) {
        drag.moved = true;
        focusEl.classList.add('dragging');
        ui.probe(null);
      }
      if (drag.moved && scene) scene.nudge(Math.tanh(dx / Math.max(200, app.clientWidth * 0.45)) * 0.5);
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
    if (scene) scene.nudge(0);
    if (!d.moved || cancelled || d.multi) return;
    var dx = e.clientX - d.x0;
    var a = d.hist[0], b = d.hist[d.hist.length - 1];
    var v = b.t - a.t > 0 ? (b.x - a.x) / (b.t - a.t) : 0;
    var far = Math.abs(dx) > Math.min(90, app.clientWidth * 0.12);
    var flick = Math.abs(v) > 0.45 && Math.abs(dx) > 24;
    if (far || flick) step(dx < 0 ? 1 : -1);
  }
  focusEl.addEventListener('pointerup', function (e) { end(e, false); });
  focusEl.addEventListener('pointercancel', function (e) { end(e, true); });
  focusEl.addEventListener('pointerleave', function () { if (!drag) ui.probe(null); });

  window.addEventListener('pointermove', function (e) {
    if (!scene || e.pointerType !== 'mouse') return;
    scene.setParallax((e.clientX / window.innerWidth - 0.5) * 2, -(e.clientY / window.innerHeight - 0.5) * 2);
  });

  /* ---------- wheel (laptop layout only; the phone layout scrolls) ----------
     One scroll gesture is one jump: momentum from a trackpad flick keeps
     firing wheel events, so the next jump waits for a short pause, and jumps
     from the wheel are at least 600 ms apart. */
  var wAcc = 0, wPrev = 0, wArmed = true, wStep = -1e9;
  window.addEventListener('wheel', function (e) {
    if (e.ctrlKey || !desktopMQ.matches) return;
    var t = e.target;
    if (t.closest) {
      if (t.closest('#panel') && panel.scrollHeight > panel.clientHeight + 2) return;
      if (t.closest('#list') && list.scrollHeight > list.clientHeight + 2) return;
    }
    e.preventDefault();
    var now = performance.now();
    if (now - wPrev > 260) { wArmed = true; wAcc = 0; }
    wPrev = now;
    wAcc += Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (wArmed && Math.abs(wAcc) >= 40 && now - wStep > 600) {
      step(wAcc > 0 ? 1 : -1);
      wArmed = false;
      wStep = now;
    }
  }, { passive: false });

  /* ---------- keys ---------- */
  window.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key, desk = desktopMQ.matches;
    var t = e.target;
    /* Arrows scroll the data panel when it has focus and something to scroll. */
    if (t && t.closest && t.closest('#panel') && panel.scrollHeight > panel.clientHeight + 2 &&
        /^(Arrow(Up|Down)|Home|End|PageUp|PageDown| )$/.test(k)) return;
    /* Holding a step key would otherwise run through the whole ring; other keys keep their repeat. */
    var stepKey = k === 'ArrowRight' || k === 'ArrowLeft' || (desk && /^(ArrowUp|ArrowDown|Home|End)$/.test(k));
    if (e.repeat && stepKey) { e.preventDefault(); return; }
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
    if (i < 0) return;
    if (!booted) { bootTarget = i; return; }
    var dest = scene ? scene.getDestination() : current;
    if (i !== dest) select(i);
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

  /* ---------- boot: wait for fonts and the first planet's maps (up to 3.5 s),
     then drop out of warp at the first planet ---------- */
  var boot = document.getElementById('boot');
  var t0 = performance.now();
  function thumbs() {
    if (!scene) return;
    try { ui.setThumbs(scene.thumbnails(112)); } catch (e) { /* keep gradient placeholders */ }
  }
  /* Re-rendering the thumbnails costs a frame or two: wait until no jump is running. */
  function thumbsIdle() {
    if (scene && scene.isJumping()) { setTimeout(thumbsIdle, 500); return; }
    thumbs();
  }
  var firstMaps = new Promise(function (res) {
    if (!scene) { res(); return; }
    scene.start();
    scene.loadTextures('assets/textures/', initial, function () {
      if (booted) setTimeout(thumbsIdle, 300);
    }, res);
    setTimeout(res, 3500);
  });
  var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  var fontWait = Promise.race([fontsReady, new Promise(function (res) { setTimeout(res, 2500); })]);
  /* Boot only waits 2.5 s for the fonts; if they arrive later, refit the layout. */
  fontsReady.then(function () { layout(); });
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { layout(); });
  Promise.all([fontWait, firstMaps]).then(function () {
    layout();
    thumbs();
    var wait = reduced ? 0 : Math.max(0, 1000 - (performance.now() - t0));
    setTimeout(function () {
      booted = true;
      boot.classList.add('done');
      if (scene) scene.arrive(bootTarget); else apply(bootTarget);
      setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 800);
    }, wait);
  });
})();
