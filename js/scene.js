/* The 3D carousel: eight procedural planets on a ring that turns to bring the
   selected world to the front, where a scan line decodes it from hologram to surface. */
(function () {
  'use strict';
  var O = (window.ORBITAL = window.ORBITAL || {});

  O.createScene = function (canvas, planets, opts) {
    var T = window.THREE;
    if (!T) return null;
    var renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      return null;
    }
    if (!renderer.getContext()) return null;
    if (T.ColorManagement) T.ColorManagement.enabled = false;
    renderer.outputColorSpace = T.LinearSRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    var S = O.SHADERS;
    var reduced = !!opts.reduced;
    var N = planets.length;
    var STEP = (Math.PI * 2) / N;
    var R = 4.6; /* recomputed in resize() so neighbours sit at the focus edges */
    var ELEV = 0.1;

    var scene = new T.Scene();
    var camera = new T.PerspectiveCamera(30, 1, 0.1, 500);
    var uTime = { value: 0 };
    var uLight = { value: new T.Vector3(-0.72, 0.34, 0.6).normalize() };
    var uPR = { value: 1 };
    var uAccentGlobal = { value: new T.Color(planets[0].accent) };
    var sphereGeo = new T.SphereGeometry(1, 96, 64);
    var moonGeo = new T.SphereGeometry(1, 40, 28);
    var col = function (h) { return new T.Color(h); };

    function planetMaterial(v, accent, opt) {
      var u = {
        uTime: uTime,
        uLight: uLight,
        uKind: { value: v.kind || 0 },
        uSeed: { value: v.seed || 0 },
        uState: opt.state,
        uThumb: opt.thumb,
        uSweep: { value: opt.sweep },
        uA: { value: col(v.colors[0]) },
        uB: { value: col(v.colors[1]) },
        uC: { value: col(v.colors[2]) },
        uD: { value: col(v.colors[3]) },
        uAccent: opt.accent,
        uAtmo: { value: col(v.atmo || '#000000') },
        uAtmoStrength: { value: v.atmoStrength || 0 },
        uP1: { value: new T.Vector4().fromArray(v.p1 || [0, 0, 0, 0]) },
        uP2: { value: new T.Vector4().fromArray(v.p2 || [0, 0, 0, 0]) },
        uBump: { value: v.bump || 0 },
        uFade: opt.fade
      };
      return new T.ShaderMaterial({
        uniforms: u,
        vertexShader: S.planetVert,
        fragmentShader: S.planetFrag,
        transparent: true,
        extensions: { derivatives: true }
      });
    }

    function circlePoints(r, n) {
      var pts = [];
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2;
        pts.push(new T.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      }
      return pts;
    }

    function buildPlanet(def, thumb) {
      var v = def.visual;
      var shared = {
        state: { value: thumb ? 1 : 0 },
        thumb: { value: thumb ? 1 : 0 },
        accent: { value: col(def.accent) },
        fade: { value: 1 },
        sweep: v.ring ? v.ring.outer * 1.05 : 1.15
      };
      var node = {
        def: def, v: v, state: 0, uState: shared.state, uFade: shared.fade, mats: [], moons: [], lines: [], geos: []
      };
      var root = new T.Group();
      var tilt = new T.Group();
      tilt.rotation.set(v.tiltX || 0, 0, v.tiltZ || 0);
      root.add(tilt);
      var mat = planetMaterial(v, def.accent, shared);
      var body = new T.Mesh(sphereGeo, mat);
      body.rotation.y = v.seed * 3.0;
      tilt.add(body);
      node.mats.push(mat);

      if (v.clouds) {
        var cm = new T.ShaderMaterial({
          uniforms: { uTime: uTime, uLight: uLight, uState: shared.state, uThumb: shared.thumb, uSweep: { value: shared.sweep }, uSeed: { value: v.seed + 4.0 }, uFade: shared.fade },
          vertexShader: S.planetVert,
          fragmentShader: S.cloudFrag,
          transparent: true,
          depthWrite: false
        });
        var cl = new T.Mesh(sphereGeo, cm);
        cl.scale.setScalar(1.014);
        cl.renderOrder = 1;
        tilt.add(cl);
        node.clouds = cl;
        node.mats.push(cm);
      }

      if (v.ring) {
        var ru = {
          uLight: uLight, uState: shared.state, uThumb: shared.thumb, uSweep: { value: shared.sweep }, uAccent: shared.accent,
          uA: { value: col(v.ring.colors[0]) }, uB: { value: col(v.ring.colors[1]) },
          uInner: { value: v.ring.inner }, uOuter: { value: v.ring.outer }, uOpacity: { value: v.ring.opacity || 1 },
          uCenter: { value: new T.Vector3() }, uRadius: { value: 1 }, uFade: shared.fade
        };
        var rm = new T.ShaderMaterial({
          uniforms: ru,
          vertexShader: S.ringVert,
          fragmentShader: S.ringFrag,
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          extensions: { derivatives: true }
        });
        var rg = new T.RingGeometry(v.ring.inner, v.ring.outer, 180, 1);
        var ring = new T.Mesh(rg, rm);
        ring.rotation.x = -Math.PI / 2;
        ring.renderOrder = 1;
        tilt.add(ring);
        node.ringU = ru;
        node.mats.push(rm);
        node.geos.push(rg);
      }

      var shell = 1.09;
      var am = new T.ShaderMaterial({
        uniforms: {
          uLight: uLight, uState: shared.state, uAccent: shared.accent, uAtmo: { value: col(v.atmo) },
          uStrength: { value: v.atmoStrength }, uShell: { value: shell }, uFade: shared.fade
        },
        vertexShader: S.planetVert,
        fragmentShader: S.atmoFrag,
        transparent: true,
        depthWrite: false,
        side: T.BackSide,
        blending: T.AdditiveBlending
      });
      var atmo = new T.Mesh(sphereGeo, am);
      atmo.scale.setScalar(shell);
      atmo.renderOrder = 2;
      root.add(atmo);
      node.mats.push(am);

      if (!thumb) {
        /* Moons orbit in the planet's equatorial plane, tipped toward the viewer
           so the orbits read as ellipses. Each orbit gets a HUD trace. */
        (v.moons || []).forEach(function (m, k) {
          var inc = new T.Group();
          inc.rotation.x = 0.38 + (m.incl || 0);
          tilt.add(inc);
          var spin = new T.Group();
          spin.rotation.y = k * 2.1 + v.seed;
          inc.add(spin);
          var mm = planetMaterial(
            { kind: m.kind || 0, seed: m.seed, colors: m.colors, bump: 0.02 },
            def.accent,
            { state: shared.state, thumb: shared.thumb, accent: shared.accent, fade: shared.fade, sweep: 1.15 }
          );
          var moon = new T.Mesh(moonGeo, mm);
          moon.scale.setScalar(m.r);
          moon.position.x = m.dist;
          spin.add(moon);
          var lg = new T.BufferGeometry().setFromPoints(circlePoints(m.dist, 160));
          var lm = new T.LineBasicMaterial({ color: col(def.accent), transparent: true, opacity: 0, depthWrite: false });
          inc.add(new T.LineLoop(lg, lm));
          node.moons.push({ spin: spin, speed: m.speed });
          node.lines.push(lm);
          node.mats.push(mm, lm);
          node.geos.push(lg);
        });
        if (!v.ring) {
          /* Dashed equatorial scan ring. */
          var eg = new T.BufferGeometry().setFromPoints(circlePoints(1.42, 220));
          var em = new T.LineDashedMaterial({ color: col(def.accent), dashSize: 0.045, gapSize: 0.07, transparent: true, opacity: 0, depthWrite: false });
          var eq = new T.LineLoop(eg, em);
          eq.computeLineDistances();
          eq.rotation.x = 0.38;
          tilt.add(eq);
          node.eq = eq;
          node.lines.push(em);
          node.mats.push(em);
          node.geos.push(eg);
        }
      }

      node.root = root;
      node.tilt = tilt;
      node.body = body;
      return node;
    }

    /* ---------- carousel ---------- */
    var carousel = new T.Group();
    scene.add(carousel);

    var items = planets.map(function (p, i) {
      var n = buildPlanet(p, false);
      n.root.rotation.y = i * STEP;
      carousel.add(n.root);
      return n;
    });
    var guides = new T.Group();
    carousel.add(guides);
    function placeRing(r) {
      R = r;
      items.forEach(function (n, i) { n.root.position.set(Math.sin(i * STEP) * R, 0, Math.cos(i * STEP) * R); });
      guides.scale.setScalar(R);
    }
    placeRing(R);

    (function ringGuides() {
      var pts = [];
      for (var i = 0; i <= 256; i++) {
        var a = (i / 256) * Math.PI * 2;
        pts.push(new T.Vector3(Math.sin(a), 0, Math.cos(a)));
      }
      var line = new T.Line(
        new T.BufferGeometry().setFromPoints(pts),
        new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false })
      );
      guides.add(line);
      var tp = [];
      for (var k = 0; k < 128; k++) {
        var b = (k / 128) * Math.PI * 2;
        var l = k % 16 === 8 ? 0.05 : 0.015;
        tp.push(
          new T.Vector3(Math.sin(b) * (1 - l), 0, Math.cos(b) * (1 - l)),
          new T.Vector3(Math.sin(b) * (1 + l), 0, Math.cos(b) * (1 + l))
        );
      }
      guides.add(new T.LineSegments(
        new T.BufferGeometry().setFromPoints(tp),
        new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false })
      ));
    })();

    /* ---------- stars and motes ---------- */
    var seed = 1234567;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

    var stars = (function () {
      var n = 1600;
      var pos = new Float32Array(n * 3), colr = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n);
      var tints = [[1, 1, 1], [0.72, 0.82, 1], [1, 0.86, 0.66]];
      for (var i = 0; i < n; i++) {
        var u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, rr = 90 + rnd() * 70;
        var s = Math.sqrt(1 - u * u);
        pos[i * 3] = Math.cos(th) * s * rr;
        pos[i * 3 + 1] = u * rr;
        pos[i * 3 + 2] = Math.sin(th) * s * rr;
        var t = tints[rnd() < 0.82 ? 0 : rnd() < 0.6 ? 1 : 2];
        var b = 0.55 + rnd() * 0.45;
        colr[i * 3] = t[0] * b; colr[i * 3 + 1] = t[1] * b; colr[i * 3 + 2] = t[2] * b;
        size[i] = 0.8 + Math.pow(rnd(), 4) * 2.6;
        ph[i] = rnd();
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('aColor', new T.BufferAttribute(colr, 3));
      g.setAttribute('aSize', new T.BufferAttribute(size, 1));
      g.setAttribute('aPhase', new T.BufferAttribute(ph, 1));
      var m = new T.ShaderMaterial({
        uniforms: { uTime: uTime, uPR: uPR },
        vertexShader: S.starVert,
        fragmentShader: S.starFrag,
        transparent: true,
        depthWrite: false
      });
      var pts = new T.Points(g, m);
      pts.renderOrder = -1;
      pts.frustumCulled = false;
      scene.add(pts);
      return pts;
    })();

    (function motes() {
      var n = 170;
      var pos = new Float32Array(n * 3), sd = new Float32Array(n);
      for (var i = 0; i < n; i++) {
        var a = rnd() * Math.PI * 2, rr = 1.5 + rnd() * 7.5;
        pos[i * 3] = Math.cos(a) * rr;
        pos[i * 3 + 1] = rnd() * 10 - 5;
        pos[i * 3 + 2] = Math.sin(a) * rr;
        sd[i] = rnd();
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('aSeed', new T.BufferAttribute(sd, 1));
      var m = new T.ShaderMaterial({
        uniforms: { uTime: uTime, uPR: uPR, uAccent: uAccentGlobal },
        vertexShader: S.moteVert,
        fragmentShader: S.moteFrag,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      var p = new T.Points(g, m);
      p.frustumCulled = false;
      carousel.add(p);
    })();

    /* ---------- state ---------- */
    var rot = opts.initial || 0;
    var target = rot;
    var active = -1;
    var dragging = false;
    var paused = false;
    var size = { w: 1, h: 1 };
    var focus = { x: 0.5, y: 0.5, hw: 100, hh: 100 };
    var fill = 0.74;
    var par = { x: 0, y: 0, tx: 0, ty: 0 };
    var listeners = [];
    var frameCb = null;
    var hud = { pxR: 0, lock: 0, rot: rot, fps: 60 };
    var tmp = new T.Vector3();
    var tmp2 = new T.Vector3();
    var ray = new T.Raycaster();
    var ndc = new T.Vector2();

    function wrap(x) { return ((x % N) + N) % N; }
    function sdist(a, b) { var d = wrap(a - b); return d > N / 2 ? d - N : d; }
    function smooth(x) { return x * x * (3 - 2 * x); }
    function heroR(i) { var v = items[i].v; return v.radius / v.hero; }

    function setActive(i) {
      i = wrap(i);
      if (i === active) return;
      active = i;
      uAccentGlobal.value.set(planets[i].accent);
      listeners.forEach(function (fn) { fn(i, dragging); });
    }

    function resize(w, h, f, fillFrac) {
      var pr = Math.min(window.devicePixelRatio || 1, w < 700 ? 2 : 1.75);
      if (w !== size.w || h !== size.h || pr !== uPR.value) {
        renderer.setPixelRatio(pr);
        renderer.setSize(w, h, false);
        uPR.value = pr;
      }
      size.w = w; size.h = h;
      focus.x = f.x; focus.y = f.y; focus.hw = f.hw; focus.hh = f.hh;
      fill = fillFrac;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      /* Pick the ring radius that puts the next planet's centre just past the
         focus box edge, measured for an Earth-sized hero. */
      var tanH = Math.tan((camera.fov * Math.PI) / 360);
      var K = h / 2 / tanH;
      var pxR = Math.max(40, Math.min(f.hw, f.hh) * fill);
      var refDist = (K * 1.16) / pxR;
      var want = Math.max(f.hw * 0.92, pxR * 1.6);
      var denom = Math.sin(STEP) * K - want * (1 - Math.cos(STEP));
      placeRing(denom > 0 ? Math.max(2.2, Math.min(9, (want * refDist) / denom)) : 6);
    }

    var last = performance.now();
    var frames = 0, fpsT = 0;

    function tick(now) {
      requestAnimationFrame(tick);
      var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      frames++; fpsT += dt;
      if (fpsT >= 1) { hud.fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
      if (paused) return;
      uTime.value += dt;

      rot += (target - rot) * (1 - Math.exp(-dt * (dragging ? 16 : 6.5)));
      if (Math.abs(target - rot) < 1e-4) rot = target;
      carousel.rotation.y = -rot * STEP;
      par.x += (par.tx - par.x) * (1 - Math.exp(-dt * 3));
      par.y += (par.ty - par.y) * (1 - Math.exp(-dt * 3));

      for (var i = 0; i < N; i++) {
        var it = items[i];
        var d = Math.abs(sdist(i, rot));
        var k = 1 - 0.5 * smooth(Math.min(d, 1));
        it.root.scale.setScalar(it.v.radius * k);
        var fade = d < 1 ? 1 - 0.35 * d : d < 2 ? 0.65 - 0.51 * (d - 1) : d < 3 ? 0.14 - 0.1 * (d - 2) : Math.max(0, 0.04 * (4 - d));
        it.uFade.value = fade;
        it.root.visible = fade > 0.005;
        var tgt = i === active ? 1 : 0;
        var rate = reduced ? 8 : 0.85;
        var diff = tgt - it.state;
        it.state += Math.sign(diff) * Math.min(Math.abs(diff), dt * rate);
        var e = smooth(it.state);
        it.uState.value = e;
        var spinRate = reduced ? 0.4 : 1;
        it.body.rotation.y += it.v.spin * dt * spinRate;
        if (it.clouds) it.clouds.rotation.y += it.v.spin * 1.3 * dt * spinRate;
        if (it.eq) it.eq.rotation.y -= dt * 0.15;
        for (var m = 0; m < it.moons.length; m++) it.moons[m].spin.rotation.y += it.moons[m].speed * dt * spinRate;
        for (var l = 0; l < it.lines.length; l++) it.lines[l].opacity = e * 0.42;
        if (it.ringU) {
          it.root.getWorldPosition(it.ringU.uCenter.value);
          it.ringU.uRadius.value = it.root.scale.x;
        }
      }

      /* Frame the planet nearest the front inside the focus box. */
      var fi = Math.floor(rot), fr = rot - fi;
      var F = heroR(wrap(fi)) * (1 - fr) + heroR(wrap(fi + 1)) * fr;
      var tanH = Math.tan((camera.fov * Math.PI) / 360);
      var pxR = Math.max(40, Math.min(focus.hw, focus.hh) * fill);
      var dist = (F * (size.h / 2)) / (tanH * pxR);
      camera.position.set(par.x * 0.35, Math.sin(ELEV) * dist + par.y * 0.25, R + Math.cos(ELEV) * dist);
      camera.lookAt(0, 0, R);
      camera.setViewOffset(size.w, size.h, size.w / 2 - focus.x, size.h / 2 - focus.y, size.w, size.h);
      stars.rotation.y = -rot * STEP * 0.08 + uTime.value * 0.003;

      renderer.render(scene, camera);

      var a = active < 0 ? 0 : active;
      hud.pxR = (items[a].v.radius * (size.h / 2)) / (tanH * dist);
      hud.lock = active < 0 ? 0 : 1 - Math.min(1, Math.abs(sdist(active, rot)) * 2.5);
      hud.rot = rot;
      if (frameCb) frameCb(hud);
    }

    function castRay(x, y) {
      ndc.set((x / size.w) * 2 - 1, -(y / size.h) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.ray;
    }
    function hitSphere(r, c, rad) {
      var oc = tmp.copy(r.origin).sub(c);
      var b = oc.dot(r.direction);
      var cc = oc.lengthSq() - rad * rad;
      var disc = b * b - cc;
      if (disc < 0) return -1;
      var t = -b - Math.sqrt(disc);
      return t > 0 ? t : -1;
    }

    var api = {
      count: N,
      start: function () { last = performance.now(); requestAnimationFrame(tick); },
      resize: resize,
      onChange: function (fn) { listeners.push(fn); },
      onFrame: function (fn) { frameCb = fn; },
      getActive: function () { return active; },
      getTarget: function () { return target; },
      setPaused: function (p) { paused = p; },
      setParallax: function (x, y) { par.tx = x; par.ty = y; },
      select: function (i) {
        var base = Math.round(target);
        target = base + sdist(i, base);
        setActive(i);
      },
      step: function (dir) {
        target = Math.round(target) + dir;
        setActive(Math.round(target));
      },
      dragStart: function () { dragging = true; return target; },
      dragTo: function (t) { target = t; setActive(Math.round(t)); },
      dragEnd: function (fling) {
        dragging = false;
        target = Math.round(target + Math.max(-2, Math.min(2, fling || 0)));
        setActive(target);
      },
      /* Index of the planet under a point on the canvas, or -1. */
      pick: function (x, y) {
        var r = castRay(x, y), best = -1, bt = 1e9;
        items.forEach(function (it, i) {
          if (it.uFade.value < 0.1) return;
          it.root.getWorldPosition(tmp2);
          var t = hitSphere(r, tmp2, it.root.scale.x * 1.05);
          if (t > 0 && t < bt) { bt = t; best = i; }
        });
        return best;
      },
      /* Latitude and longitude under a point on the active planet. */
      probe: function (x, y) {
        if (active < 0) return null;
        var it = items[active];
        var r = castRay(x, y);
        it.root.getWorldPosition(tmp2);
        var t = hitSphere(r, tmp2, it.root.scale.x);
        if (t < 0) return null;
        var p = r.at(t, new T.Vector3());
        it.body.worldToLocal(p);
        p.normalize();
        return { lat: (Math.asin(p.y) * 180) / Math.PI, lon: (Math.atan2(-p.z, p.x) * 180) / Math.PI };
      },
      /* Small transparent portraits of each planet for the index list. */
      thumbnails: function (px) {
        var c = document.createElement('canvas');
        c.width = c.height = px;
        var r2;
        try {
          r2 = new T.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true });
        } catch (e) {
          return null;
        }
        r2.outputColorSpace = T.LinearSRGBColorSpace;
        r2.setClearColor(0x000000, 0);
        var sc = new T.Scene();
        var cam = new T.PerspectiveCamera(30, 1, 0.1, 50);
        var urls = planets.map(function (p) {
          var n = buildPlanet(p, true);
          n.body.rotation.y += 1.2;
          sc.add(n.root);
          if (n.ringU) n.ringU.uRadius.value = 1;
          var ext = p.visual.ring ? p.visual.ring.outer * 0.98 : 1.18;
          var dd = ext / Math.tan((15 * Math.PI) / 180);
          cam.position.set(0, dd * 0.12, dd);
          cam.lookAt(0, 0, 0);
          r2.clear();
          r2.render(sc, cam);
          var url = c.toDataURL('image/png');
          sc.remove(n.root);
          n.mats.forEach(function (m) { m.dispose(); });
          n.geos.forEach(function (g) { g.dispose(); });
          return url;
        });
        r2.dispose();
        if (r2.forceContextLoss) r2.forceContextLoss();
        return urls;
      }
    };
    return api;
  };
})();
