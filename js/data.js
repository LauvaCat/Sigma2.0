/* Planet records. Figures from the NASA Planetary Fact Sheet; moon counts as of 2025.
   Surface maps in assets/textures: Solar System Scope (solarsystemscope.com), CC BY 4.0.
   Stats are strings so the display keeps the source precision. */
(function () {
  'use strict';
  var O = (window.ORBITAL = window.ORBITAL || {});

  O.CLASSES = {
    Terrestrial: 'Rocky world with a solid surface over a metallic core.',
    'Gas giant': 'Mostly hydrogen and helium, with no solid surface to stand on.',
    'Ice giant': 'Water, ammonia and methane ices around a small rocky core.'
  };

  O.STATS = [
    { k: 'diameter', label: 'Diameter', unit: 'km', scale: 'log' },
    { k: 'mass', label: 'Mass', unit: '×10²⁴ kg', scale: 'log' },
    { k: 'gravity', label: 'Surface gravity', unit: 'm/s²', scale: 'lin' },
    { k: 'day', label: 'Length of day', unit: 'h', scale: 'log' },
    { k: 'year', label: 'Orbital period', unit: 'days', scale: 'log' },
    { k: 'temp', label: 'Mean temperature', unit: '°C', scale: 'lin' },
    { k: 'distance', label: 'From the Sun', unit: 'M km', scale: 'log' },
    { k: 'moons', label: 'Known moons', unit: '', scale: 'log1p' }
  ];

  var grey = ['#5b5955', '#8d8a85', '#bdb9b2', '#3e3c39'];

  O.PLANETS = [
    {
      id: 'mercury', name: 'Mercury', jp: '水星', code: 'SOL-01', cls: 'Terrestrial', accent: '#c77dff',
      blurb: 'Smallest planet and nearest the Sun. With almost no atmosphere to hold heat, days reach 430 °C and nights fall to −180 °C. One solar day lasts 176 Earth days.',
      stats: { diameter: '4879', mass: '0.330', gravity: '3.7', day: '4222.6', year: '88.0', temp: '167', distance: '57.9', moons: '0' },
      tilt: 0.03,
      atmo: [['Exosphere: O, Na, H, He, K', 100]],
      visual: {
        kind: 0, seed: 1.3, colors: ['#3d3a38', '#8b857f', '#cfc9c0', '#26231f'],
        maps: { map: 'mercury.jpg' },
        atmo: '#b9aea4', atmoStrength: 0.1, radius: 0.78, hero: 0.74, spin: 0.05, bump: 0.03,
        tiltX: 0.1, tiltZ: 0
      }
    },
    {
      id: 'venus', name: 'Venus', jp: '金星', code: 'SOL-02', cls: 'Terrestrial', accent: '#ffc23d',
      blurb: 'Wrapped in sulfuric-acid cloud over a CO₂ atmosphere 92 times the pressure of Earth\'s. The runaway greenhouse makes it the hottest planet, and it spins backwards.',
      stats: { diameter: '12104', mass: '4.87', gravity: '8.9', day: '2802.0', year: '224.7', temp: '464', distance: '108.2', moons: '0' },
      tilt: 177.4,
      atmo: [['CO₂', 96.5], ['N₂', 3.5]],
      visual: {
        kind: 1, seed: 4.7, colors: ['#c99b52', '#e8cf96', '#f8ecc8', '#9a6a33'],
        maps: { map: 'venus.jpg' }, flow: 1.0,
        atmo: '#ffd38a', atmoStrength: 0.85, radius: 0.96, hero: 0.84, spin: -0.03,
        tiltX: 0.1, tiltZ: 0.05
      }
    },
    {
      id: 'earth', name: 'Earth', jp: '地球', code: 'SOL-03', cls: 'Terrestrial', accent: '#2de2ff',
      blurb: 'The only world known to host life. Liquid water covers 71% of the surface, a magnetic field shields it, and one large moon steadies its 23.4° tilt.',
      stats: { diameter: '12756', mass: '5.97', gravity: '9.8', day: '24.0', year: '365.2', temp: '15', distance: '149.6', moons: '1' },
      tilt: 23.4,
      atmo: [['N₂', 78.1], ['O₂', 20.9], ['Ar', 0.9], ['Other', 0.1]],
      visual: {
        kind: 2, seed: 2.2, colors: ['#041a3d', '#0e5a8a', '#2f5a28', '#b49a64'],
        maps: { map: 'earth_day.jpg', mix: 'earth_mix.jpg' },
        atmo: '#4da6ff', atmoStrength: 1.0, radius: 1.0, hero: 0.86, spin: 0.14, bump: 0.012,
        clouds: true, tiltX: 0.18, tiltZ: 0.41,
        moons: [{ r: 0.27, dist: 2.35, speed: 0.32, incl: 0.09, colors: grey, seed: 8.1, map: 'moon.jpg' }]
      }
    },
    {
      id: 'mars', name: 'Mars', jp: '火星', code: 'SOL-04', cls: 'Terrestrial', accent: '#ff5a36',
      blurb: 'Cold desert of iron-oxide dust with polar ice caps and Olympus Mons, the tallest volcano in the solar system at about 22 km. Dust storms can wrap the whole planet.',
      stats: { diameter: '6792', mass: '0.642', gravity: '3.7', day: '24.7', year: '687.0', temp: '-65', distance: '228.0', moons: '2' },
      tilt: 25.2,
      atmo: [['CO₂', 95.3], ['N₂', 2.6], ['Ar', 1.9], ['Other', 0.2]],
      visual: {
        kind: 3, seed: 6.4, colors: ['#5e2412', '#b0502a', '#dc9363', '#3a1a10'],
        maps: { map: 'mars.jpg' },
        atmo: '#ff9a6a', atmoStrength: 0.35, radius: 0.86, hero: 0.8, spin: 0.13, bump: 0.02,
        tiltX: 0.15, tiltZ: 0.44,
        moons: [
          { r: 0.07, dist: 1.6, speed: 1.3, incl: 0.02, colors: ['#4b3f36', '#6e5f52', '#8e7d6e', '#3a302a'], seed: 3.3 },
          { r: 0.05, dist: 2.2, speed: 0.7, incl: 0.04, colors: ['#4b3f36', '#6e5f52', '#8e7d6e', '#3a302a'], seed: 5.9 }
        ]
      }
    },
    {
      id: 'jupiter', name: 'Jupiter', jp: '木星', code: 'SOL-05', cls: 'Gas giant', accent: '#ff9f43',
      blurb: 'Two and a half times the mass of every other planet combined. The Great Red Spot is a storm wider than Earth that has been raging for at least 190 years.',
      stats: { diameter: '142984', mass: '1898', gravity: '23.1', day: '9.9', year: '4331', temp: '-110', distance: '778.5', moons: '95' },
      tilt: 3.1,
      atmo: [['H₂', 89.8], ['He', 10.2]],
      visual: {
        kind: 4, seed: 3.9, colors: ['#dcc7a6', '#a2653c', '#f2ebdf', '#c1440e'],
        p1: [18, 1.5, 1.0, 1], p2: [-0.36, 0.2, 0.075, 0],
        maps: { map: 'jupiter.jpg' }, flow: 1.0,
        atmo: '#ffd8a8', atmoStrength: 0.45, radius: 1.36, hero: 0.92, spin: 0.2,
        tiltX: 0.12, tiltZ: 0.05,
        moons: [
          { r: 0.075, dist: 1.6, speed: 0.9, incl: 0.0, colors: ['#b0561e', '#e0c048', '#f4ee9a', '#7a3a12'], seed: 1.1 },
          { r: 0.065, dist: 1.9, speed: 0.65, incl: 0.01, colors: ['#8a6a4a', '#d9cdb8', '#f3ece0', '#6e5640'], seed: 2.7 },
          { r: 0.1, dist: 2.2, speed: 0.45, incl: 0.0, colors: ['#4a433b', '#8c8274', '#b8ae9e', '#3a342e'], seed: 4.4 },
          { r: 0.09, dist: 2.55, speed: 0.3, incl: 0.01, colors: ['#2c2824', '#5c544c', '#81786d', '#221f1c'], seed: 6.6 }
        ]
      }
    },
    {
      id: 'saturn', name: 'Saturn', jp: '土星', code: 'SOL-06', cls: 'Gas giant', accent: '#f4e04d',
      blurb: 'Light enough to float in water. Its main rings span about 280,000 km yet are mostly around 10 m thick, built from countless pieces of ice and rock.',
      stats: { diameter: '120536', mass: '568', gravity: '9.0', day: '10.7', year: '10747', temp: '-140', distance: '1432.0', moons: '274' },
      tilt: 26.7,
      atmo: [['H₂', 96.3], ['He', 3.25], ['Other', 0.45]],
      visual: {
        kind: 4, seed: 7.1, colors: ['#e9d7a4', '#c4a060', '#f6eed4', '#b08a4a'],
        p1: [13, 0.7, 0.55, 0], p2: [0, 0, 0, 0],
        maps: { map: 'saturn.jpg' }, flow: 0.6,
        atmo: '#ffe9b0', atmoStrength: 0.4, radius: 1.18, hero: 0.56, spin: 0.18,
        tiltX: 0.46, tiltZ: 0.3,
        ring: { inner: 1.13, outer: 2.35, colors: ['#e2cfa2', '#8a7350'], map: 'saturn_ring.png' },
        moons: [
          { r: 0.1, dist: 2.75, speed: 0.28, incl: 0.02, kind: 1, colors: ['#c98a2e', '#e0aa55', '#f0cc85', '#9a5f1c'], seed: 9.2 }
        ]
      }
    },
    {
      id: 'uranus', name: 'Uranus', jp: '天王星', code: 'SOL-07', cls: 'Ice giant', accent: '#5effe0',
      blurb: 'An ice giant knocked onto its side at 98°, so each pole gets about 42 years of sunlight and then 42 years of night. Methane absorbs red light and leaves it pale cyan.',
      stats: { diameter: '51118', mass: '86.8', gravity: '8.7', day: '17.2', year: '30589', temp: '-195', distance: '2867.0', moons: '29' },
      tilt: 97.8,
      atmo: [['H₂', 82.5], ['He', 15.2], ['CH₄', 2.3]],
      visual: {
        kind: 4, seed: 5.5, colors: ['#a6e2ea', '#86c9d6', '#d4f6f8', '#6fb6c6'],
        p1: [6, 0.3, 0.14, 0], p2: [0, 0, 0, 0],
        maps: { map: 'uranus.jpg' }, flow: 0.3,
        atmo: '#a4f6ff', atmoStrength: 0.75, radius: 1.04, hero: 0.82, spin: -0.12,
        tiltX: 0.28, tiltZ: 1.71,
        ring: { inner: 1.5, outer: 1.78, colors: ['#9fb3b8', '#4d5d62'], opacity: 0.75 },
        moons: [
          { r: 0.06, dist: 2.1, speed: 0.5, incl: 0.0, colors: ['#5e5751', '#9c918a', '#c2b9b1', '#45403b'], seed: 2.1 },
          { r: 0.06, dist: 2.5, speed: 0.36, incl: 0.0, colors: ['#4f4842', '#8a8079', '#b1a79e', '#3b3631'], seed: 7.7 }
        ]
      }
    },
    {
      id: 'neptune', name: 'Neptune', jp: '海王星', code: 'SOL-08', cls: 'Ice giant', accent: '#4f7dff',
      blurb: 'The farthest planet, with the fastest winds measured in the solar system at over 2,000 km/h. Its largest moon, Triton, orbits backwards and is slowly spiralling inward.',
      stats: { diameter: '49528', mass: '102', gravity: '11.0', day: '16.1', year: '59800', temp: '-200', distance: '4515.0', moons: '16' },
      tilt: 28.3,
      atmo: [['H₂', 80.0], ['He', 19.0], ['CH₄', 1.5]],
      visual: {
        kind: 4, seed: 8.8, colors: ['#3566d8', '#1d3a96', '#7aa4ff', '#0b1a52'],
        p1: [9, 0.85, 0.45, 2], p2: [-0.34, 0.15, 0.065, 1],
        maps: { map: 'neptune.jpg' }, flow: 0.8,
        atmo: '#5a86ff', atmoStrength: 0.85, radius: 1.02, hero: 0.84, spin: 0.16,
        tiltX: 0.15, tiltZ: 0.49,
        moons: [
          { r: 0.09, dist: 2.2, speed: -0.4, incl: 0.35, colors: ['#7f6a64', '#c9a99f', '#f0dcd4', '#5c4a45'], seed: 4.9 }
        ]
      }
    }
  ];

  /* Derived numbers: parsed values, display precision and 0..1 bar lengths. */
  var fns = {
    log: function (v) { return Math.log10(Math.max(v, 0.001)); },
    lin: function (v) { return v; },
    log1p: function (v) { return Math.log10(1 + v); }
  };
  O.PLANETS.forEach(function (p) {
    p.num = {}; p.dec = {}; p.bar = {};
    O.STATS.forEach(function (s) {
      var str = p.stats[s.k];
      p.num[s.k] = parseFloat(str);
      p.dec[s.k] = (str.split('.')[1] || '').length;
    });
  });
  O.STATS.forEach(function (s) {
    var f = fns[s.scale];
    var vals = O.PLANETS.map(function (p) { return f(p.num[s.k]); });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    O.PLANETS.forEach(function (p, i) {
      p.bar[s.k] = 0.05 + 0.95 * (vals[i] - lo) / (hi - lo || 1);
    });
  });
})();
