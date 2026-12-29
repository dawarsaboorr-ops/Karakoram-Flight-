# Karakoram Flight Club

[Play the live game](https://lahore-flight-club-ds26.dawarsaboorr.chatgpt.site)

Select the JF-17 Thunder, J-10C or Su-57 Felon and fly through the Karakoram mountains in free flight, a 12-gate climb toward K2, or a two-player duel. Quick Match pairs waiting pilots. Private rooms use six-character codes.

## Local play

Run `python3 -m http.server 8080 --directory dist/client` from the repository root. Open [localhost](http://localhost:8080) in a modern browser for solo play.

## Multiplayer

Serve the files in `dist/client` at the web root and route POST requests to `/duel` through the Worker in `dist/server/index.js`. Bind static assets as `ASSETS` and a Cloudflare D1 database as `DB`. Apply `drizzle/0000_duels.sql` once to a new database. GitHub Pages alone supports the solo game. The duel server relies on client-reported damage and is intended for casual play.

## Controls

Move the mouse to steer, hold C to look around and scroll to zoom. Use W and S for throttle and braking, A and D to bank, Q and E for yaw and the up and down arrows for continuous pitch. Hold Up for a full vertical loop and release to hold your attitude. Leave enough altitude for a dive. Fire with left click or Space. M toggles sound. P pauses solo flight or exits a duel.

## Aircraft

| Aircraft | Nominal speed limit | Flight tuning |
| --- | --- | --- |
| JF-17 Thunder | Mach 1.6 | Quickest roll response |
| J-10C | Mach 1.8 | Tightest banked turns |
| Su-57 Felon | Mach 2.0 | Twin afterburners, strongest acceleration and pitch authority |

This is an arcade flight model. The local speed of sound varies with height. The control rates and acceleration curves are gameplay settings. All pilots use the same damage and gun rules.

## Assets

See [aircraft, terrain and audio credits](dist/client/terrain.txt) and the [Three.js license](dist/client/LICENSE). The JF-17 mesh and textures were supplied separately by the project owner. Check their redistribution terms before publishing the source or reusing these assets.
