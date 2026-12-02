# Sigma // Orbital

A cyberpunk 3D planet selector for the eight planets of the Sol system.

The planets sit on a 3D ring. Turning the ring brings a world to the front, where a scan line decodes it from a wireframe hologram into its full surface. Its data file then decodes alongside it: the name glitches in behind the planet, figures count up, bars fill, and the orbit and axial-tilt dials move to the new values.

## Run it

It is a static site with no build step.

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly also works. Three.js and the fonts load from public CDNs, so you need an internet connection.

To host it, publish the repository root with GitHub Pages or any static host.

## Controls

| Action | Laptop | Phone |
| --- | --- | --- |
| Turn the ring | Drag, scroll wheel, ← → ↑ ↓ | Swipe on the planet |
| Jump to a planet | Click it in the index, on the track, or in 3D; keys 1–8 | Tap it in the strip or on the track |
| Read surface coordinates | Hover the selected planet | n/a |
| Link to a planet | `index.html#saturn` | same |

## What's inside

```
index.html        markup and layout
css/style.css     the poster-frame UI, giant type, HUD, responsive layout
js/data.js        planet records and derived bar lengths
js/shaders.js     GLSL for planets, clouds, rings, atmosphere, stars
js/scene.js       Three.js carousel, scan-line reveal, camera framing, picking
js/ui.js          index list, data file, dials, text decode effects
js/main.js        boot sequence, layout, drag/swipe/wheel/keys, hash links
```

Every planet surface is procedural (noise in the fragment shader), so the site uses no image textures:

- Mercury: craters with bump-mapped rims
- Venus: a swirling cloud deck
- Earth: oceans with specular glint, drifting clouds and neon city lights on the night side
- Mars: dust, dark albedo regions and a polar cap
- Jupiter: banded flow and the Great Red Spot
- Saturn: rings with the planet's shadow across them
- Uranus: tipped 98° with vertical rings
- Neptune: high white streaks and a dark spot

The sizes on screen are not to scale. Each selected planet is framed to fill the view.

When the browser asks for reduced motion, the scan, glitch and count-up animations are shortened or switched off.

## Data

Figures come from the [NASA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/). Moon counts are as of 2025.
