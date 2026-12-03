# Sigma // Orbital

A cyberpunk 3D planet selector for the eight planets of the Sol system.

The planets sit in order on one straight line out from the Sun, spaced by their real distances, so from any world the next one is too far away to see. Pick another world and the ship makes a lightspeed jump down the line:

1. The current planet drops back to a wireframe hologram and the camera pulls back. If the target lies behind you, the camera first swings round the planet.
2. The stars stretch into streaks, a radial motion blur kicks in, and the planet you are leaving whips past.
3. The target appears as a dot at the vanishing point and swells as the ship drops out of warp. It only shows up after the camera has passed the planet it left, so no planet is ever visible from another one.
4. A scan line decodes the target from hologram to its photographic surface, and its data file decodes alongside: the name glitches in behind the planet, figures count up, bars fill, and the orbit and axial-tilt dials move to the new values.

A HUD shows the route, the distance left, how long light takes to cover it, and a countdown.

Picking another planet mid-jump:

- Right after setting off, a planet further along the same direction simply replaces the target.
- At warp, a planet further along the line stretches the jump to it.
- Anything else is queued. The HUD shows it (`EARTH → MARS ▸ JUPITER`) and the next jump starts on arrival.

Trip time follows the real distance between the two planets and is always under 10 seconds. It is `1.8 + 7.2 × √(distance ÷ 4,457 million km)` seconds, plus 0.9 s when the camera has to swing round, capped at 9.8 s:

| Jump | Real distance | Trip |
| --- | --- | --- |
| Venus → Earth | 41 M km | 2.5 s |
| Earth → Mars | 78 M km | 2.8 s |
| Jupiter → Saturn | 654 M km | 4.6 s |
| Uranus → Neptune | 1,648 M km | 6.2 s |
| Mercury → Neptune | 4,457 M km | 9.0 s |

## Run it

It is a static site with no build step.

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly also works, but browsers block the photo maps from disk, so you get the procedural surfaces. Three.js and the fonts load from public CDNs, so you need an internet connection.

To host it, publish the repository root with GitHub Pages or any static host.

## Controls

| Action | Laptop | Phone |
| --- | --- | --- |
| Jump one world out or back | Scroll wheel, ← → ↑ ↓, the arrow buttons | Swipe across the planet, the arrow buttons |
| Jump to any planet | Click it in the index or on the track; keys 1–8 | Tap it in the strip or on the track |
| Read surface coordinates | Hover the selected planet | n/a |
| Link to a planet | `index.html#saturn` | same |

## What's inside

```
index.html        markup and layout
css/style.css     the poster-frame UI, giant type, HUD, responsive layout
js/data.js        planet records and derived bar lengths
js/shaders.js     GLSL for planets, clouds, rings, atmosphere, stars, warp streaks, motion blur
js/scene.js       Three.js scene: planets on a line, lightspeed jumps, scan-line reveal, framing
assets/textures/  planet photo maps
js/ui.js          index list, data file, dials, text decode effects
js/main.js        boot sequence, layout, drag/swipe/wheel/keys, hash links
```

The planet surfaces use photographic maps built from NASA imagery:

- Earth: day map, ocean gloss, drifting clouds and city lights on the night side, tinted neon
- Mercury, Mars and the Moon: surface relief shaded from the map
- Jupiter, Saturn, Uranus and Neptune: the cloud bands drift and churn slowly
- Saturn: the real ring map, with the planet's shadow across it
- Uranus: tipped 98° with vertical rings

Each planet starts with a procedural surface (noise in the fragment shader) and fades to its photo map once it has loaded. If the maps cannot load, for example when `index.html` is opened straight from disk, the procedural surfaces stay. The first planet's maps load during the boot screen; the rest follow in the background, and a jump's target moves to the front of the queue.

The sizes on screen are not to scale. Each selected planet is framed to fill the view.

When the browser asks for reduced motion, jumps become a 0.7-second cross-fade with no streaks or blur, and the scan, glitch, spin and count-up animations are shortened or switched off.

Screen readers hear one short message when a jump starts and one when a planet arrives; the animated data file itself is not a live region.

## Data

Figures come from the [NASA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/). Moon counts are as of 2025.

Planet textures: [Solar System Scope](https://www.solarsystemscope.com/textures/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Earth's specular, night-lights and cloud maps are packed into the three channels of `earth_mix.jpg`; Venus, Uranus and Neptune are downsized to 1024 × 512, and the Saturn ring map to 1024 × 16.
