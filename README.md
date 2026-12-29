# Karakoram Flight Club

[Play the live game](https://lahore-flight-club-ds26.dawarsaboorr.chatgpt.site)

Select the JF-17 Thunder, J-10C or Su-57 Felon and fly through the Karakoram mountains in free flight, a 12-gate climb toward K2, a duel against the computer, or an online duel. Quick Match pairs waiting pilots. Private rooms use six-character codes.

## Local play

Run `python3 -m http.server 8080 --directory dist/client` from the repository root. Open [localhost](http://localhost:8080) in a modern browser for solo play.

## Multiplayer

Serve the files in `dist/client` at the web root and route POST requests to `/duel` through the Worker in `dist/server/index.js`. Bind static assets as `ASSETS` and a Cloudflare D1 database as `DB`. Apply `drizzle/0000_duels.sql` once to a new database. GitHub Pages alone supports the solo game. The duel server relies on client-reported damage and is intended for casual play.

## Controls

Move the mouse to steer, hold C to look around and scroll to zoom. Use W and S for throttle and braking, A and D for continuous axial rolls, Q and E for yaw and the up and down arrows for continuous pitch. Release roll to hold bank. Press F (LEVEL on touch) to level the wings. Hold Up for a full vertical loop. Bank first and pull up to turn in the direction of the bank. Leave enough altitude for a dive. Fire with left click or Space. M toggles sound. P pauses solo flight and computer duels, or exits an online duel. V switches between cockpit and chase views. Toggle radar with R or right click, launch with Shift when locked, and use G for flares. In solo flight, radar summons a practice target.

On phones, drag the left stick to steer and swipe the open sky to look around. Tap THRUST to toggle acceleration, hold BRAKE to slow down and hold FIRE for the cannon. RADAR, MSL, FLARE and VIEW control targeting, launch, countermeasures and the cockpit.

## Aircraft

| Aircraft | Nominal speed limit | Flight tuning |
| --- | --- | --- |
| JF-17 Thunder | Mach 1.6 | Quickest roll response |
| J-10C | Mach 1.8 | Tightest banked turns |
| Su-57 Felon | Mach 2.0 | Twin afterburners, strongest acceleration and pitch authority |

This is an arcade flight model. The local speed of sound varies with height. The control rates and acceleration curves are gameplay settings. The JF-17 carries 180 cannon rounds, the J-10C carries 200 and the Su-57 carries 150. Each jet has four missiles and eight flare deployments per life.

## Flight physics

Manual controls rotate around the aircraft’s own axes. Angular rates build and decay over time. Mouse input resumes assisted steering. The BANK readout is in degrees and DRAG shows the deceleration due to air resistance alone. The acceleration above it includes thrust and gravity.

The game estimates density from altitude and computes drag from dynamic pressure, profile drag, lift demand, control inputs, braking and a drag rise near Mach 1. At low dynamic pressure the controls soften and the nose drops. Ease off the pull and add power to recover. The engine has assisted cruise trim. The model uses tuned coefficients, simplified stall behavior and a speed floor.

Run `node tests/dynamics.cjs` from the repository root with Node 22 or newer to check roll, recovery, local pitch, energy, drag and low-speed behavior for all three jets. These are headless simulations with a stub renderer.

References from NASA Glenn include [aircraft rotations](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/aircraft-rotations/), [turns](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/aircraft-motion-turns/), [drag](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/), [induced drag](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/induced-drag-coefficient/) and the [atmosphere](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/earth-atmosphere-equation-metric/).

## Assets

See [aircraft, terrain and audio credits](dist/client/terrain.txt) and the [Three.js license](dist/client/LICENSE). The JF-17 mesh and textures were supplied separately by the project owner. Check their redistribution terms before publishing the source or reusing these assets.
