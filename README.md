# The Hollow Spire

A monochrome, portrait-first browser game built with vanilla JavaScript, Canvas 2D, and Web Audio. Guide a hooded traveller with a white-flamed torch up an endless spiralling tower, dodging traps and strange encounters rendered in 1-bit dithering and pixel/ASCII textures.

**Play online:** https://yxssir92.github.io/The-Hollow-Spire/ (works offline on iPhone via Safari → Share → Add to Home Screen)

## Features

- **1-Bit Monochrome Visuals:** 240px-wide internal canvas scaled with nearest-neighbour rendering, ordered Bayer dithering, dynamic torch lighting, cast wall shadows, and bitmap masonry textures.
- **Endless Spiral Tower & 7 Regions:** Climb through *The Forgotten Halls*, *The Hollow Gallery*, *The Overgrowth*, *The Frozen Stair*, *Above the Clouds*, *The Silent Observatory*, and *The Endless Void*.
- **Hazards & Encounters:** Wall spears, window ghosts, masked watchers, retracting bare stairs, crumbling steps, *The Sleeper*, *The Bell*, *The Mimic*, and a torch moth.
- **Rest Landings:** Safe widened landings at steps `100, 200, 500, 1,000, 2,000, 5,000…` with a bench, moonlit sky view, and a constellation that grows with height.
- **Modes & Sharing:** Standard seeded runs, a shared UTC **Daily Tower**, an isolated **Practice** mode, carved personal-best markers on the tower wall, and shareable PNG score cards.
- **Procedural Web Audio:** Local Web Audio synth for outdoor wind, gate cues, environment-aware footsteps, hazard telegraphs, and an original looping chiptune soundtrack with separate music and SFX sliders.

## Controls

- **Touch / Mouse:** Drag right to climb, drag left to retreat, release to stop immediately. Tap right/left to step one stair at a time.
- **Keyboard:** `Right` / `D` to climb, `Left` / `A` to retreat, `Enter` to start or retry, `Space` / `Esc` to pause.
- **Settings:** Pause menu lets you switch swipe sensitivity (`Gentle`, `Normal`, `Fast`), adjust music/SFX levels, or enter Practice mode.

## Running Locally

Build the static bundle into `public/` and serve it locally:

```sh
python3 build-public.py
python3 -m http.server 8080 --bind 0.0.0.0 --directory public
```

Then open `http://localhost:8080` in your browser (or `http://<your-local-ip>:8080` on a phone over the same Wi-Fi).

## iOS App (Xcode)

The `ios/` directory contains a native Swift `WKWebView` wrapper (`TheHollowSpire.xcodeproj`) with full-screen portrait framing, offline local asset loading via a custom URL scheme, native Taptic Engine haptics, and native score-card sharing.

To refresh the bundled web assets and 1024×1024 app icon after editing the game:

```sh
python3 ios/sync-web.py
```

Then open `ios/TheHollowSpire.xcodeproj` in Xcode, select your team under **Signing & Capabilities**, connect an iPhone, and press **Run**.

## Tests

Requires Node.js (no external dependencies):

```sh
node --test tests/*.test.mjs
```

## Project Structure

- `game-core.mjs` — Tower simulation, seeded layout generation, hazards, and drag/tap input
- `geometry.mjs` — Helical 3D/2.5D projection, treads, carpet gaps, and wall landmarks
- `renderer.mjs` — Tower rendering, 1-bit dithering, dynamic torch light, and HUD
- `boy.mjs` — Protagonist animation, gait cycle, cloak physics, and expressions
- `outdoor.mjs` — Moonlit meadow title screen, logo, and gate transition
- `arrival.mjs` — Title sequence and automatic tower entry state machine
- `audio.mjs` — Web Audio synthesizer, ambient wind, chiptune loop, and sound effects
- `game.js` — Browser integration, pointer/keyboard controls, menus, and score-card export
- `build-public.py` — Static export and cache-busting asset bundler
- `ios/` — Native iOS Xcode project (`WKWebView`, Taptic Engine haptics, asset sync script)
- `tests/` — Automated unit tests and visual test pages
