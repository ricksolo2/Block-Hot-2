# Architecture

The browser boots from `src/main.js`. It loads Level 1, the baked sprite
manifest, the stage background, input, audio, and the fixed-timestep loop.

`src/v2/core` owns the reusable runtime: input, fixed-step scheduling, level
loading and collision, camera behavior, audio, and math. `src/v2/entities`
owns player, enemy brain, enemy, and projectile behavior. `src/v2/render`
owns Canvas drawing and short-lived visual effects. All gameplay values live
in `src/v2/config/tuning.js`.

The simulation updates at 120 Hz and renders with `requestAnimationFrame`.
The logical view is 1280x720; the backing canvas uses device pixel ratio
capped at 2. Gameplay coordinates never depend on CSS or device resolution.

Player movement is a world-scale port of V1's proven controller constants and
rules, including variable jump, coyote time, jump buffering, wall movement,
double jump, air dash, drop-through platforms, and stationary blocking.

The imported V1 source is retained under `src/v1` as a read-only behavioral
reference. It is not loaded by the V2 runtime.
