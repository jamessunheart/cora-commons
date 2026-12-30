# Shared scene

This folder stays empty until James approves a public export.

The shore layout, sea, sky, and hills come from Claude's shared scene, not from a second copy kept here:

- `village.scene.json` holds the shoreline, positions, light, colours, and camera spots.
- `village.js` is the three.js module that draws that scene.

The web window mounts those two files behind the `shared-scene` flag. The globe, labels, quests, records, invite flow, and controls stay in the web window.

Do not put map data, GLB files, or ZIP archives in this folder without James's approval.
