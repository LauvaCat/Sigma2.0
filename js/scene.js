/* The 3D scene. The eight planets sit in order on one straight line running out
   from the Sun, spaced by their real distances, so from any world the next one
   is far too distant to see. The camera rests behind the selected planet.

   Choosing another world fires a lightspeed jump down the line: the camera
   pulls back (swinging round first if the target lies behind it), the stars
   stretch into streaks under a radial motion blur, the departing planet
   whips past, and the ship drops out of warp in front of the target, which
   decodes from hologram to surface. Trip time follows the real distance and
   stays under 10 seconds. */
(function () {
  'use strict';
  var O = (window.ORBITAL = window.ORBITAL || {});

  var KM = 3;              /* world units per million km along the line */
  var SPAN = 4515 - 57.9;  /* Mercury to Neptune, million km */
  var ELEV = 0.1;          /* camera elevation above the line at rest, radians */
  var FOV = 30;
  var LUTN = 512;
  var STREAKS = 900;
  var TUNNEL = 140;        /* depth of the streak tunnel, world units */

  /* Seconds for a jump of d million km. It grows with the square root of the
     real distance, so longer trips always take longer: about 2.5 s between
     neighbours up to 9 s for Mercury to Neptune. A swing-round adds 0.9 s;
     the total is capped at 9.8 s. */
  O.tripSeconds = function (d) { return 1.8 + 7.2 * Math.sqrt(Math.min(1, Math.abs(d) / SPAN)); };
  O.lightSeconds = function (d) { return (Math.abs(d) * 1e6) / 299792.458; };

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function sstep(a, b, x) { return smooth((x - a) / (b - a)); }
  function mix(a, b, t) { return a + (b - a) * t; }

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
    var Z = planets.map(function (p) { return -p.num.distance * KM; });

    var scene = new T.Scene();
    var FAR = 900;
    var camera = new T.PerspectiveCamera(FOV, 1, 0.1, FAR);
    scene.add(camera);
    var uTime = { value: 0 };
    var uLight = { value: new T.Vector3(-0.72, 0.34, 0.6).normalize() };
    var uPR = { value: 1 };
    var uStarDim = { value: 1 };
    var uMoteDim = { value: 1 };
    var uAccentGlobal = { value: new T.Color(planets[0].accent) };
    var sphereGeo = new T.SphereGeometry(1, 96, 64);
    var moonGeo = new T.SphereGeometry(1, 48, 32);
    var col = function (h) { return new T.Color(h); };
    var maxAniso = renderer.capabilities.getMaxAnisotropy ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;

    /* ---------- photo map slots, shared by the live planets and the thumbnails ---------- */
    var BLANK = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    BLANK.needsUpdate = true;
    function slot() { return { map: { value: BLANK }, mix: { value: BLANK }, amount: { value: 0 }, target: 0 }; }
    var tex = planets.map(function (p) {
      var v = p.visual;
      return {
        state: 0,
        surf: slot(),
        ring: v.ring && v.ring.map ? slot() : null,
        moons: (v.moons || []).map(function (m) { return m.map ? slot() : null; })
      };
    });
    function allSlots(i) {
      var t = tex[i], out = [t.surf];
      if (t.ring) out.push(t.ring);
      t.moons.forEach(function (m) { if (m) out.push(m); });
      return out;
    }

    function planetMaterial(v, opt, ts) {
      ts = ts || slot();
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
        uFade: opt.fade,
        uMap: ts.map,
        uMix: ts.mix,
        uMapMix: ts.amount,
        uFlow: { value: v.flow || 0 },
        uTexBump: { value: v.texBump != null ? v.texBump : 0.8 }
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

    function buildPlanet(def, idx, thumb) {
      var v = def.visual;
      var ts = tex[idx];
      var shared = {
        state: { value: thumb ? 1 : 0 },
        thumb: { value: thumb ? 1 : 0 },
        accent: { value: col(def.accent) },
        fade: { value: thumb ? 1 : 0 },
        sweep: v.ring ? v.ring.outer * 1.05 : 1.15
      };
      var node = {
        def: def, v: v, state: 0, uState: shared.state, uFade: shared.fade, mats: [], moons: [], lines: [], geos: []
      };
      var root = new T.Group();
      var tilt = new T.Group();
      tilt.rotation.set(v.tiltX || 0, 0, v.tiltZ || 0);
      root.add(tilt);
      var mat = planetMaterial(v, shared, ts.surf);
      var body = new T.Mesh(sphereGeo, mat);
      body.rotation.y = v.seed * 3.0;
      tilt.add(body);
      node.mats.push(mat);

      if (v.clouds) {
        var cm = new T.ShaderMaterial({
          uniforms: {
            uTime: uTime, uLight: uLight, uState: shared.state, uThumb: shared.thumb, uSweep: { value: shared.sweep },
            uSeed: { value: v.seed + 4.0 }, uFade: shared.fade, uMix: ts.surf.mix, uMapMix: ts.surf.amount
          },
          vertexShader: S.planetVert,
          fragmentShader: S.cloudFrag,
          transparent: true,
          depthWrite: false
        });
        var cl = new T.Mesh(sphereGeo, cm);
        cl.scale.setScalar(1.012);
        cl.rotation.y = body.rotation.y;
        cl.renderOrder = 1;
        tilt.add(cl);
        node.clouds = cl;
        node.mats.push(cm);
      }

      if (v.ring) {
        var rs = ts.ring || slot();
        var ru = {
          uLight: uLight, uState: shared.state, uThumb: shared.thumb, uSweep: { value: shared.sweep }, uAccent: shared.accent,
          uA: { value: col(v.ring.colors[0]) }, uB: { value: col(v.ring.colors[1]) },
          uInner: { value: v.ring.inner }, uOuter: { value: v.ring.outer }, uOpacity: { value: v.ring.opacity || 1 },
          uCenter: { value: new T.Vector3() }, uRadius: { value: 1 }, uFade: shared.fade,
          uRingMap: rs.map, uRingMix: rs.amount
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
      if (thumb) {
        /* Thumbnails are read back from a transparent target: add colour as
           usual but blend alpha normally, so un-premultiplying keeps the hue. */
        am.blending = T.CustomBlending;
        am.blendEquation = T.AddEquation;
        am.blendSrc = T.SrcAlphaFactor;
        am.blendDst = T.OneFactor;
        am.blendSrcAlpha = T.OneFactor;
        am.blendDstAlpha = T.OneMinusSrcAlphaFactor;
      }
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
            { kind: m.kind || 0, seed: m.seed, colors: m.colors, bump: 0.02, texBump: 0.7 },
            { state: shared.state, thumb: shared.thumb, accent: shared.accent, fade: shared.fade, sweep: 1.15 },
            ts.moons[k]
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

    /* ---------- the planets, strung along the line ---------- */
    var items = planets.map(function (p, i) {
      var n = buildPlanet(p, i, false);
      n.root.position.set(0, 0, Z[i]);
      n.root.scale.setScalar(p.visual.radius);
      n.root.visible = false;
      scene.add(n.root);
      return n;
    });

    /* Guide rails under the line, with a cross-bar at every planet. */
    var railU = { uColor: uAccentGlobal, uOpacity: { value: 0.3 }, uFar: { value: 150 } };
    (function rails() {
      var W = 3.2, H = -2.7, z0 = 80, z1 = Z[N - 1] - 600;
      var pts = [];
      [-W, W].forEach(function (x) { pts.push(new T.Vector3(x, H, z0), new T.Vector3(x, H, z1)); });
      for (var z = 0; z > z1; z -= 8) {
        pts.push(new T.Vector3(-W, H, z), new T.Vector3(-W + 0.35, H, z));
        pts.push(new T.Vector3(W, H, z), new T.Vector3(W - 0.35, H, z));
      }
      Z.forEach(function (z) { pts.push(new T.Vector3(-W, H, z), new T.Vector3(W, H, z)); });
      var m = new T.ShaderMaterial({ uniforms: railU, vertexShader: S.railVert, fragmentShader: S.railFrag, transparent: true, depthWrite: false });
      var l = new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), m);
      l.frustumCulled = false;
      l.renderOrder = -2;
      scene.add(l);
    })();

    /* ---------- stars, dust and the warp streaks ---------- */
    var seed = 1234567;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

    var stars = (function () {
      var n = 1600;
      var pos = new Float32Array(n * 3), colr = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n);
      var tints = [[1, 1, 1], [0.72, 0.82, 1], [1, 0.86, 0.66]];
      for (var i = 0; i < n; i++) {
        var u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, rr = 300 + rnd() * 200;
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
        uniforms: { uTime: uTime, uPR: uPR, uDim: uStarDim },
        vertexShader: S.starVert,
        fragmentShader: S.starFrag,
        transparent: true,
        depthWrite: false
      });
      var pts = new T.Points(g, m);
      pts.renderOrder = -3;
      pts.frustumCulled = false;
      scene.add(pts);
      return pts;
    })();

    var motes = (function () {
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
        uniforms: { uTime: uTime, uPR: uPR, uAccent: uAccentGlobal, uDim: uMoteDim },
        vertexShader: S.moteVert,
        fragmentShader: S.moteFrag,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending
      });
      var p = new T.Points(g, m);
      p.frustumCulled = false;
      scene.add(p);
      return p;
    })();

    var warpU = {
      uScroll: { value: 0 }, uLen: { value: TUNNEL }, uStretch: { value: 0 }, uWarp: { value: 0 },
      uRes: { value: new T.Vector2(1, 1) }, uPR: uPR, uAccent: { value: col(planets[0].accent) }
    };
    (function streaks() {
      if (reduced) return;
      var n = STREAKS;
      var pos = new Float32Array(n * 12), corner = new Float32Array(n * 8), rand = new Float32Array(n * 4), idx = new Uint16Array(n * 6);
      for (var i = 0; i < n; i++) {
        var a = rnd() * Math.PI * 2, r = 0.9 + Math.pow(rnd(), 0.8) * 34, z = rnd() * TUNNEL, rr = rnd();
        for (var c = 0; c < 4; c++) {
          var v = i * 4 + c;
          pos[v * 3] = Math.cos(a) * r;
          pos[v * 3 + 1] = Math.sin(a) * r;
          pos[v * 3 + 2] = z;
          corner[v * 2] = c < 2 ? 0 : 1;
          corner[v * 2 + 1] = c % 2 ? 1 : -1;
          rand[v] = rr;
        }
        idx.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3], i * 6);
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('aCorner', new T.BufferAttribute(corner, 2));
      g.setAttribute('aRand', new T.BufferAttribute(rand, 1));
      g.setIndex(new T.BufferAttribute(idx, 1));
      var m = new T.ShaderMaterial({
        uniforms: warpU,
        vertexShader: S.warpVert,
        fragmentShader: S.warpFrag,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending
      });
      var mesh = new T.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = -1;
      camera.add(mesh);
    })();

    /* Radial motion blur: while jumping, the scene renders to a texture that is
       drawn back with a zoom blur toward the focus centre. */
    var post = { rt: null, scene: new T.Scene(), cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    post.mat = new T.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uCenter: { value: new T.Vector2(0.5, 0.5) }, uAmt: { value: 0 } },
      vertexShader: S.blurVert,
      fragmentShader: S.blurFrag,
      depthTest: false,
      depthWrite: false,
      blending: T.NoBlending
    });
    (function () {
      var q = new T.Mesh(new T.PlaneGeometry(2, 2), post.mat);
      q.frustumCulled = false;
      post.scene.add(q);
    })();
    var bufSize = new T.Vector2();
    function ensureRT() {
      renderer.getDrawingBufferSize(bufSize);
      if (!post.rt) post.rt = new T.WebGLRenderTarget(bufSize.x, bufSize.y, { depthBuffer: true });
      else if (post.rt.width !== bufSize.x || post.rt.height !== bufSize.y) post.rt.setSize(bufSize.x, bufSize.y);
      post.mat.uniforms.tSrc.value = post.rt.texture;
    }

    /* ---------- state ---------- */
    var initial = opts.initial || 0;
    var restIdx = -1;      /* planet the camera is parked at (or leaving) */
    var active = -1;       /* planet whose data file is shown */
    var side = 1;          /* +1: camera sits sunward of the planet, looking out */
    var J = null;          /* the jump in progress */
    var pending = -1;      /* a target queued behind the current jump */
    var paused = false;
    var size = { w: 1, h: 1 };
    var focus = { x: 0.5, y: 0.5, hw: 100, hh: 100 };
    var fill = 0.8;
    var par = { x: 0, y: 0, tx: 0, ty: 0 };
    var nudge = { x: 0, t: 0 };
    var listeners = [], departs = [], queues = [], frameCb = null;
    var upQ = [];          /* loaded photo maps waiting for a quiet frame to reach the GPU */
    var hud = { pxR: 0, lock: 0, pos: initial, fps: 60, warp: 0, jump: null };
    var tmp = new T.Vector3(), tmp2 = new T.Vector3(), look = new T.Vector3();
    var ray = new T.Raycaster();
    var ndc = new T.Vector2();
    var pre = { x: 2.4, y: 1.6, z: Z[initial] + 330 };   /* parked in deep space before the intro jump */
    var cam = { x: pre.x, y: pre.y, z: pre.z };

    function wrap(i) { return ((i % N) + N) % N; }

    /* Camera distance that frames planet i inside the focus box. */
    function restDist(i) {
      if (i < 0) return 8;
      var v = planets[i].visual;
      var F = v.radius / v.hero;
      var tanH = Math.tan((FOV * Math.PI) / 360);
      var pxR = Math.max(40, Math.min(focus.hw, focus.hh) * fill);
      return (F * (size.h / 2)) / (tanH * pxR);
    }
    function extent(i) {
      var v = planets[i].visual;
      return v.radius * (v.ring ? v.ring.outer : 1.3);
    }
    function idxAtZ(z) {
      if (z >= Z[0]) return 0;
      for (var i = 0; i < N - 1; i++) if (z >= Z[i + 1]) return i + (z - Z[i]) / (Z[i + 1] - Z[i]);
      return N - 1;
    }

    /* ---------- jumps ---------- */
    function vel(j, t) {
      var up = j.cont ? mix(j.v0, 1, sstep(0, 0.35, t)) : sstep(j.dep - 0.15, j.dep + 0.5, t);
      return up * (1 - sstep(j.T - j.arr, j.T - 0.02, t));
    }
    function buildProfile(j) {
      var P = new Float32Array(LUTN + 1), V = new Float32Array(LUTN + 1);
      var dt = j.T / LUTN, acc = 0, prev = vel(j, 0);
      V[0] = prev;
      for (var k = 1; k <= LUTN; k++) {
        var v = vel(j, k * dt);
        acc += (prev + v) * 0.5 * dt;
        P[k] = acc;
        V[k] = v;
        prev = v;
      }
      for (k = 0; k <= LUTN; k++) P[k] = acc > 0 ? P[k] / acc : k / LUTN;
      j.P = P;
      j.V = V;
    }
    function sample(arr, j, t) {
      var x = clamp(t / j.T, 0, 1) * LUTN, k = Math.floor(x);
      return k >= LUTN ? arr[LUTN] : mix(arr[k], arr[k + 1], x - k);
    }

    function makeJourney(from, to, o) {
      o = o || {};
      var cont = !!o.cont;
      var zA = cont ? o.anchorZ : Z[from];
      var zB = Z[to];
      var dir = zB < zA ? -1 : 1;
      var swing = !cont && !reduced && side !== -dir;
      var Tt = Math.min(9.8, O.tripSeconds(Math.abs(zB - zA) / KM) + (swing ? 0.9 : 0));
      if (o.maxT) Tt = Math.min(Tt, o.maxT);
      if (reduced) Tt = 0.7;
      var j = {
        from: from, to: to, routeFrom: o.routeFrom != null ? o.routeFrom : from,
        zA: zA, zB: zB, dir: dir, cont: cont,
        total: o.total != null ? o.total : Math.abs(zB - zA) / KM,
        T: Tt, t: 0,
        sw: swing ? 0.9 : 0,
        arr: Math.min(1.35, Math.max(0.8, 0.3 * Tt)),
        v0: o.v0 || 0, x0: o.x0 || 0, y0: o.y0 || 0,
        t0: o.t0 || 0, fTo: 0, f0: o.f0 || 0, ts: o.ts || 0,
        ghost: o.ghost != null ? o.ghost : -1, ghostF: o.ghostF || 0,
        latMax: cont ? 0 : Math.max(2.6, extent(from) * 1.7),
        decoded: false, passed: cont, entered: false
      };
      j.dep = cont ? 0 : j.sw + 0.55;
      buildProfile(j);
      return j;
    }

    function begin(j) {
      J = j;
      warpU.uAccent.value.set(planets[j.to].accent);
      prioritize(j.to);
      departs.forEach(function (fn) { fn(j.routeFrom, j.to, j.T, j.total); });
    }

    /* Camera pose for jump j at time t, written into cam and look. */
    function jumpPose(j, t) {
      var e = ELEV, ce = Math.cos(e), se = Math.sin(e);
      var P = sample(j.P, j, t);
      var dB = restDist(j.to);
      var span = Math.abs(j.zB - j.zA);
      var sB = span - ce * dB;
      var s, x, y;
      if (reduced) {
        /* No flight: fade out, cut, fade in. */
        var first = t < j.T / 2 && j.from >= 0;
        var at = first ? j.from : j.to;
        var d = restDist(at);
        cam.x = 0; cam.y = se * d; cam.z = Z[at] + (first ? side : -j.dir) * ce * d;
        look.set(0, 0, Z[at]);
        j.s = first ? -ce * d : sB;
        return 0;
      }
      if (j.cont) {
        s = sB * P;
        var k = 1 - sstep(j.T - j.arr * 1.1, j.T - j.arr * 0.15, t);
        x = j.x0 * k;
        y = mix(j.y0, se * dB, P);
      } else {
        var dA = restDist(j.from);
        var sA = -ce * dA;
        s = mix(sA, sB, P) - 0.5 * dA * sstep(0, j.dep, t) * (1 - P);
        var lat = j.latMax * sstep(j.sw * 0.3, j.dep, t) * (1 - sstep(j.T - j.arr * 1.1, j.T - j.arr * 0.15, t));
        x = lat * 0.78;
        y = mix(se * dA, se * dB, P) + lat * 0.62;
      }
      j.s = s;
      var k1 = j.cont ? 1 : sstep(j.dep - 0.2, j.dep + 0.35, t);
      var sLook = mix(0, Math.min(s + 90, span), k1);
      cam.x = x;
      cam.y = y;
      cam.z = j.zA + j.dir * s;
      look.set(0, 0, j.zA + j.dir * sLook);
      if (j.sw > 0 && t < j.sw) {
        /* Swing round the planet so the target ends up straight ahead. */
        var psi = Math.PI * (1 - smooth(t / j.sw));
        var c = Math.cos(psi), sn = Math.sin(psi), dz = cam.z - j.zA;
        cam.x = x * c + dz * sn;
        cam.z = j.zA - x * sn + dz * c;
      }
      return sample(j.V, j, t);
    }

    function setPending(i) {
      if (i === pending) return;
      pending = i;
      var to = J ? J.to : restIdx;
      queues.forEach(function (fn) { fn(i, to); });
    }
    /* Progress shown in the HUD bar: it never moves backwards when a jump is
       retargeted or extended, it just has further to go. */
    function shownFrac(j) {
      return j.f0 + (1 - j.f0) * clamp((j.t - j.ts) / Math.max(1e-3, j.T - j.ts), 0, 1);
    }
    /* Still at warp, past the planet we left, and the new target lies further
       along the line: the jump can simply be extended, as long as the whole
       trip still lands inside the 10 s budget (at least MIN_LEG for the rest). */
    var MIN_LEG = 2.2;
    function canExtend(i) {
      return !reduced && !!J && J.passed && !J.decoded && J.t < J.T - J.arr &&
        J.t0 + J.t <= 9.8 - MIN_LEG && (Z[i] - cam.z) * J.dir > 160;
    }
    function extend(i) {
      begin(makeJourney(-1, i, {
        cont: true, anchorZ: cam.z, v0: sample(J.V, J, J.t), x0: cam.x, y0: cam.y,
        routeFrom: J.routeFrom, total: Math.abs(Z[i] - (J.routeFrom >= 0 ? Z[J.routeFrom] : cam.z)) / KM,
        t0: J.t0 + J.t, maxT: 9.8 - (J.t0 + J.t), f0: shownFrac(J), ghost: J.to, ghostF: J.fTo
      }));
    }
    function travel(i) {
      i = wrap(i);
      if (restIdx < 0 && !J) { arrive(i); return; }
      if (!J) {
        if (i !== restIdx) begin(makeJourney(restIdx, i));
        return;
      }
      if (i === J.to) { setPending(-1); return; }
      if (canExtend(i)) { setPending(-1); extend(i); return; }
      if (!reduced && !J.cont && J.from >= 0 && i !== J.from && J.t < J.dep - 0.15 && (Z[i] - Z[J.from]) * J.dir > 0) {
        /* Just set off and nothing has moved toward the target yet (the pose
           here depends only on the planet being left): swap in the new one. */
        var nj = makeJourney(J.from, i, { f0: shownFrac(J), ts: J.t });
        nj.t = J.t;
        setPending(-1);
        begin(nj);
        return;
      }
      setPending(i);
    }
    function destination() { return pending >= 0 ? pending : J ? J.to : restIdx >= 0 ? restIdx : initial; }

    /* The intro: drop out of warp at the first planet. */
    function arrive(i) {
      cam.x = pre.x; cam.y = pre.y; cam.z = Z[i] + 330;
      begin(makeJourney(-1, i, { cont: true, anchorZ: cam.z, v0: reduced ? 0 : 1, x0: pre.x, y0: pre.y }));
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
      renderer.getDrawingBufferSize(bufSize);
      warpU.uRes.value.copy(bufSize);
    }

    var last = performance.now();
    var frames = 0, fpsT = 0, scroll = 0;
    var right = new T.Vector3(), up = new T.Vector3(), back = new T.Vector3();

    function tick(now) {
      requestAnimationFrame(tick);
      var raw = Math.max(0, (now - last) / 1000);
      var dt = Math.min(0.05, raw);
      last = now;
      frames++; fpsT += dt;
      if (fpsT >= 1) { hud.fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
      /* Off screen, stop drawing at rest, but let a jump run to the end so
         the data file still decodes. */
      if (paused && !J && pending < 0) return;
      uTime.value += dt;

      /* One photo map per frame goes to the GPU, never in the middle of a jump
         unless the jump's target needs it, so uploads don't stall the warp. */
      if (upQ.length && renderer.initTexture) {
        var uq = -1;
        for (var u = 0; u < upQ.length; u++) if (!J || upQ[u].p === J.to) { uq = u; break; }
        if (uq >= 0) renderer.initTexture(upQ.splice(uq, 1)[0].t);
      }

      /* ---- advance the jump ---- */
      var V = 0;
      var fades = [];
      for (var f = 0; f < N; f++) fades[f] = 0;
      if (J && pending >= 0 && canExtend(pending)) {
        /* A target queued before we passed the planet we left can now extend the jump. */
        var pq = pending;
        setPending(-1);
        extend(pq);
      }
      if (J) {
        /* The jump clock runs on real time so a trip ends on schedule even
           when frames drop; only a long stall (tab hidden) is clipped. */
        J.t = Math.min(J.T, J.t + Math.min(0.25, raw));
        V = jumpPose(J, J.t);
        if (!J.passed && J.s > 0) J.passed = true;
        if (reduced) {
          var half = J.T / 2;
          if (J.t < half) { if (J.from >= 0) fades[J.from] = 1 - J.t / half; }
          else fades[J.to] = (J.t - half) / half;
        } else {
          if (J.from >= 0 && !J.cont) fades[J.from] = 1 - sstep(8, 30, J.s);
          /* The target shows up as a dot near the far plane and swells; its
             rise is rate-limited so it never pops in. */
          var dB = Math.abs(J.zB - cam.z);
          var want = J.passed || J.cont ? sstep(FAR - 20, FAR * 0.5, dB) : 0;
          J.fTo = Math.min(want, J.fTo + dt * 3);
          fades[J.to] = Math.max(fades[J.to], J.fTo);
          if (J.ghost >= 0 && J.ghost !== J.to) {
            /* The target of a jump that was just extended dissolves instead of vanishing. */
            J.ghostF = Math.max(0, J.ghostF - dt * 5);
            var eg = extent(J.ghost);
            fades[J.ghost] = Math.max(fades[J.ghost], J.ghostF * sstep(eg * 1.5, eg * 5, Math.abs(Z[J.ghost] - cam.z)));
          }
        }
        if (!J.entered && V > 0.6) { J.entered = true; }
        if (!J.decoded && J.t >= (reduced ? J.T * 0.5 : J.T - 0.4)) {
          J.decoded = true;
          active = J.to;
          uAccentGlobal.value.set(planets[active].accent);
          listeners.forEach(function (fn) { fn(active); });
        }
        if (J.t >= J.T) {
          restIdx = J.to;
          side = -J.dir;
          J = null;
          if (pending >= 0) {
            var p = pending;
            setPending(-1);
            if (p !== restIdx) begin(makeJourney(restIdx, p));
          }
        }
      }
      if (!J) {
        if (restIdx >= 0) {
          var d = restDist(restIdx);
          cam.x = 0;
          cam.y = Math.sin(ELEV) * d;
          cam.z = Z[restIdx] + side * Math.cos(ELEV) * d;
          look.set(0, 0, Z[restIdx]);
          fades[restIdx] = 1;
        } else {
          cam.x = pre.x; cam.y = pre.y; cam.z = pre.z;
          look.set(0, 0, pre.z - 100);
        }
      }

      /* ---- camera ---- */
      par.x += (par.tx - par.x) * (1 - Math.exp(-dt * 3));
      par.y += (par.ty - par.y) * (1 - Math.exp(-dt * 3));
      nudge.x += (nudge.t - nudge.x) * (1 - Math.exp(-dt * 14));
      camera.position.set(cam.x, cam.y, cam.z);
      camera.lookAt(look);
      var near = restIdx >= 0 ? restDist(J ? J.to : restIdx) : 8;
      camera.translateX(par.x * 0.35 * (1 - V) - nudge.x * near * 0.22);
      camera.translateY(par.y * 0.25 * (1 - V));
      if (V > 0.01) camera.rotateZ(0.006 * V * Math.sin(uTime.value * 23.0) + 0.004 * V * Math.sin(uTime.value * 37.0));
      camera.fov = FOV + (reduced ? 0 : 22 * Math.pow(V, 1.5));
      camera.setViewOffset(size.w, size.h, size.w / 2 - focus.x, size.h / 2 - focus.y, size.w, size.h);
      camera.updateMatrixWorld();

      /* Light from the upper left of the view, whichever way the camera faces. */
      var me = camera.matrixWorld.elements;
      right.set(me[0], me[1], me[2]);
      up.set(me[4], me[5], me[6]);
      back.set(me[8], me[9], me[10]);
      uLight.value.copy(right).multiplyScalar(-0.72).addScaledVector(up, 0.34).addScaledVector(back, 0.6).normalize();

      /* ---- warp effects ---- */
      scroll += Math.pow(V, 1.3) * 230 * dt;
      warpU.uScroll.value = scroll % 100000;
      warpU.uWarp.value = V;
      warpU.uStretch.value = 36 * Math.pow(V, 1.2);
      uStarDim.value = 1 - 0.85 * V;
      stars.position.copy(camera.position);
      stars.rotation.y = uTime.value * 0.003;
      railU.uOpacity.value = 0.3 * (1 - V);
      var moteAt = J ? (J.passed ? J.to : J.from) : restIdx;
      if (moteAt >= 0) motes.position.set(0, 0, Z[moteAt]);
      uMoteDim.value = (1 - V) * (moteAt >= 0 ? fades[moteAt] : 0);

      /* ---- planets ---- */
      var spinRate = reduced ? 0.4 : 1;
      for (var i = 0; i < N; i++) {
        var it = items[i];
        it.uFade.value = fades[i];
        it.root.visible = fades[i] > 0.004;
        var tgt = (!J && i === restIdx) || (J && J.decoded && i === J.to) ? 1 : 0;
        var diff = tgt - it.state;
        var rate = reduced ? 8 : diff > 0 ? 0.85 : 2.2;
        it.state += Math.sign(diff) * Math.min(Math.abs(diff), dt * rate);
        var e = smooth(it.state);
        it.uState.value = e;
        var slots = allSlots(i);
        for (var q = 0; q < slots.length; q++) {
          var sl = slots[q];
          if (!it.root.visible) sl.amount.value = sl.target;
          else sl.amount.value += Math.sign(sl.target - sl.amount.value) * Math.min(Math.abs(sl.target - sl.amount.value), dt * 1.6);
        }
        if (!it.root.visible) continue;
        it.body.rotation.y += it.v.spin * dt * spinRate;
        if (it.clouds) it.clouds.rotation.y += it.v.spin * 1.15 * dt * spinRate;
        if (it.eq) it.eq.rotation.y -= dt * 0.15;
        for (var m = 0; m < it.moons.length; m++) it.moons[m].spin.rotation.y += it.moons[m].speed * dt * spinRate;
        for (var l = 0; l < it.lines.length; l++) it.lines[l].opacity = e * 0.42 * fades[i];
        if (it.ringU) {
          it.ringU.uCenter.value.set(0, 0, Z[i]);
          it.ringU.uRadius.value = it.v.radius;
        }
      }

      /* ---- render ---- */
      var blur = reduced ? 0 : 0.16 * Math.pow(V, 1.4);
      if (blur > 0.003) {
        ensureRT();
        renderer.setRenderTarget(post.rt);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        post.mat.uniforms.uAmt.value = blur;
        post.mat.uniforms.uCenter.value.set(focus.x / size.w, 1 - focus.y / size.h);
        renderer.render(post.scene, post.cam);
      } else {
        renderer.render(scene, camera);
      }

      /* ---- HUD ---- */
      var shown = J ? J.to : restIdx;
      var tanH = Math.tan((camera.fov * Math.PI) / 360);
      if (shown >= 0) {
        var dist = Math.max(0.5, tmp.set(cam.x, cam.y, cam.z).distanceTo(tmp2.set(0, 0, Z[shown])));
        hud.pxR = (planets[shown].visual.radius * (size.h / 2)) / (tanH * dist);
      }
      hud.lock = !J && restIdx >= 0 && active === restIdx ? smooth(items[restIdx].state) : 0;
      hud.warp = V;
      hud.pos = J ? idxAtZ(mix(J.zA, J.zB, sample(J.P, J, J.t))) : restIdx >= 0 ? restIdx : initial;
      hud.jump = J ? {
        from: J.routeFrom, to: J.to, t: J.t, T: J.T, p: shownFrac(J), total: J.total,
        remain: Math.max(0, Math.abs(J.zB - cam.z) - restDist(J.to)) / KM
      } : null;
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

    /* ---------- photo maps ---------- */
    var loader = new T.TextureLoader();
    var texBase = 'assets/textures/';
    var texQueue = [], texBusy = false, texCb = null, texReported = false, firstIdx = -1, firstCb = null;
    function loadInto(name, uni, ring, idx, done) {
      loader.load(texBase + name, function (t) {
        t.anisotropy = maxAniso;
        if (!ring) t.wrapS = T.RepeatWrapping;
        t.needsUpdate = true;
        uni.value = t;
        upQ.push({ t: t, p: idx });
        done(true);
      }, undefined, function () { done(false); });
    }
    function loadPlanet(i, done) {
      var v = planets[i].visual, st = tex[i];
      st.state = 1;
      var jobs = [];
      var ok = { map: false, mix: !(v.maps && v.maps.mix) };
      if (v.maps) {
        jobs.push(function (k) { loadInto(v.maps.map, st.surf.map, false, i, function (r) { ok.map = r; k(); }); });
        if (v.maps.mix) jobs.push(function (k) { loadInto(v.maps.mix, st.surf.mix, false, i, function (r) { ok.mix = r; k(); }); });
      }
      if (st.ring) jobs.push(function (k) { loadInto(v.ring.map, st.ring.map, true, i, function (r) { if (r) st.ring.target = 1; k(); }); });
      st.moons.forEach(function (ms, mk) {
        if (ms) jobs.push(function (k) { loadInto(v.moons[mk].map, ms.map, false, i, function (r) { if (r) ms.target = 1; k(); }); });
      });
      var left = jobs.length;
      function fin() {
        if (ok.map && ok.mix) st.surf.target = 1;
        st.state = 2;
        done();
      }
      if (!left) { fin(); return; }
      jobs.forEach(function (job) { job(function () { if (--left === 0) fin(); }); });
    }
    function pump() {
      if (texBusy) return;
      var i = texQueue.shift();
      while (i != null && tex[i].state) i = texQueue.shift();
      if (i == null) {
        if (!texReported && tex.every(function (t) { return t.state === 2; })) {
          texReported = true;
          if (texCb) texCb();
        }
        return;
      }
      texBusy = true;
      loadPlanet(i, function () {
        texBusy = false;
        if (i === firstIdx && firstCb) { var f = firstCb; firstCb = null; f(); }
        pump();
      });
    }
    function prioritize(i) {
      if (tex[i].state) return;
      texQueue.unshift(i);
      pump();
    }

    var api = {
      count: N,
      start: function () { last = performance.now(); requestAnimationFrame(tick); },
      resize: resize,
      onChange: function (fn) { listeners.push(fn); },
      onDepart: function (fn) { departs.push(fn); },
      /* A target queued behind the current jump (-1 when the queue clears). */
      onQueue: function (fn) { queues.push(fn); },
      onFrame: function (fn) { frameCb = fn; },
      getActive: function () { return active; },
      getDestination: destination,
      isJumping: function () { return !!J; },
      setPaused: function (p) { paused = p; },
      setParallax: function (x, y) { par.tx = x; par.ty = y; },
      select: function (i) { travel(i); },
      step: function (d) { travel(destination() + d); },
      arrive: function (i) { if (restIdx < 0 && !J) arrive(wrap(i)); },
      /* Rubber-band offset while a swipe is in progress, in screen widths. */
      nudge: function (x) { nudge.t = clamp(x, -0.6, 0.6); },
      /* Load the photo maps one planet at a time, nearest the first planet
         first; a jump's target jumps the queue. */
      loadTextures: function (base, first, done, firstDone) {
        texBase = base;
        texCb = done;
        firstIdx = first;
        firstCb = firstDone || null;
        var order = [first];
        for (var k = 1; k < N; k++) {
          if (first + k < N) order.push(first + k);
          if (first - k >= 0) order.push(first - k);
        }
        texQueue = order;
        pump();
      },
      /* Latitude and longitude under a point on the parked planet. */
      probe: function (x, y) {
        if (J || restIdx < 0) return null;
        var it = items[restIdx];
        var r = castRay(x, y);
        var t = hitSphere(r, tmp2.set(0, 0, Z[restIdx]), it.v.radius);
        if (t < 0) return null;
        var p = r.at(t, new T.Vector3());
        it.body.worldToLocal(p);
        p.normalize();
        var phi = Math.atan2(p.z, -p.x);
        if (phi < 0) phi += Math.PI * 2;
        var lon = (phi * 180) / Math.PI - 180;
        return { lat: (Math.asin(clamp(p.y, -1, 1)) * 180) / Math.PI, lon: lon };
      },
      /* Small transparent portraits of each planet for the index list, drawn with
         the main renderer into an offscreen target (no second WebGL context). */
      thumbnails: function (px) {
        var rt = new T.WebGLRenderTarget(px, px);
        var sc = new T.Scene();
        var cm = new T.PerspectiveCamera(30, 1, 0.1, 50);
        var buf = new Uint8Array(px * px * 4);
        var c2 = document.createElement('canvas');
        c2.width = c2.height = px;
        var ctx = c2.getContext('2d');
        if (!ctx) return null;
        var img = ctx.createImageData(px, px);
        var keep = uLight.value.clone();
        uLight.value.set(-0.72, 0.34, 0.6).normalize();
        var urls = planets.map(function (p, i) {
          var slots = allSlots(i);
          var saved = slots.map(function (sl) { return sl.amount.value; });
          slots.forEach(function (sl) { sl.amount.value = sl.target; });
          var n = buildPlanet(p, i, true);
          n.body.rotation.y += 1.2;
          if (n.clouds) n.clouds.rotation.y = n.body.rotation.y;
          sc.add(n.root);
          if (n.ringU) n.ringU.uRadius.value = 1;
          var ext = p.visual.ring ? p.visual.ring.outer * 0.98 : 1.18;
          var dd = ext / Math.tan((15 * Math.PI) / 180);
          cm.position.set(0, dd * 0.12, dd);
          cm.lookAt(0, 0, 0);
          renderer.setRenderTarget(rt);
          renderer.clear();
          renderer.render(sc, cm);
          renderer.readRenderTargetPixels(rt, 0, 0, px, px, buf);
          slots.forEach(function (sl, k) { sl.amount.value = saved[k]; });
          for (var y = 0; y < px; y++) {
            for (var x = 0; x < px; x++) {
              var si = ((px - 1 - y) * px + x) * 4, di = (y * px + x) * 4, a = buf[si + 3];
              var k = a > 0 ? 255 / a : 0;
              img.data[di] = Math.min(255, buf[si] * k);
              img.data[di + 1] = Math.min(255, buf[si + 1] * k);
              img.data[di + 2] = Math.min(255, buf[si + 2] * k);
              img.data[di + 3] = a;
            }
          }
          ctx.putImageData(img, 0, 0);
          sc.remove(n.root);
          n.mats.forEach(function (m) { m.dispose(); });
          n.geos.forEach(function (g) { g.dispose(); });
          return c2.toDataURL('image/png');
        });
        renderer.setRenderTarget(null);
        rt.dispose();
        uLight.value.copy(keep);
        return urls;
      }
    };
    return api;
  };
})();
