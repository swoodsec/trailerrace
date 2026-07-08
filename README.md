# Trailer Race

A top-down 2D dirt-track racing game in a single HTML file. No build step, no dependencies — open `trailer-race.html` in a browser and race.

## The Gimmick

A truck hauling a flatbed trailer circles a half-mile dirt oval. First car to drive up the rear ramp and onto the trailer bed wins. That's it. That's the sport.

## Features

- **30-level career** with prize money, a garage, repairs, and upgrades (engine / tires / armor)
- **13 cars**, from a rusty '71 muscle car to a winged 410 sprint car, each with its own stats, damage state, and upgrade build
- **Boss races every 5th level** — 1v1 against a named rival in a ridiculous machine: a full-size school bus, a lizard car, a monster truck, a rocket kart, an armored hearse, and a nitrous-burning super stocker
- **Dirt physics**: low grip, deep slides, and momentum recovery — backing it in and staying on the throttle is the fast way around (verified ~38% faster per lap than lifting)
- **Evolving wet line**: the dark groove follows a real racing line (high entry, low apex) that re-rolls every race and gives up to +18% bite when you ride it
- **8 rivals with personalities**, hand-drawn vector driver portraits, southern trash-talk dialogue that evolves as you beat them
- **Live crowds**: four bleacher sections of individually animated fans who wave, cheer, blast air horns, and roar (WebAudio) as you fly past each lap
- Damage model with performance loss, skid marks, dust, sparks, smoke, screen shake, minimap, engine/skid/crash audio, and localStorage save

## Controls

| Key | Action |
|-----|--------|
| WASD / Arrows | Drive |
| Space | Handbrake (start a slide) |
| Esc / P | Pause |
| M | Mute |

## Development

Everything lives in `trailer-race.html` (HTML + CSS + canvas JS). `smoke.js` is a headless Node test harness that stubs the DOM/canvas and simulates full races:

```
node smoke.js trailer-race.html
```
