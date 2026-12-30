# Shared scene

This folder stays empty until James approves a public export.

The shore layout, sea, sky, and hills come from Claude's shared scene, not from a second copy kept here:

- `enhanced-earth/public/one/village.scene.json` holds the shoreline, positions, light, colours, and camera spots.
- `enhanced-earth/src/one/village.js` is the three.js module that draws that scene. `buildVillage` is the loader every window calls.
- `enhanced-earth/src/one/window.js` opens a walkable window with `openVillage`.

The web window mounts those files. The globe, labels, quests, records, invite flow, and controls stay in the web window.

Do not put map data, GLB files, or ZIP archives in this folder without James's approval.
