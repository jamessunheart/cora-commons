# Scene pieces for village 1.2.0

Claude's eight original GLBs were not in the handoff. Until his git binary patch arrives, these files stand in so the shared village can open.

| Scene file | Source used here | Claude original |
| --- | --- | --- |
| `palm.glb` | existing `public/koh/palm.glb` (name match) | `one-world-palm.glb` missing |
| `boat.glb` | existing `public/koh/longtail-boat.glb` (name match) | `one-world-longtail-boat.glb` missing |
| `table.glb` | existing `public/koh/shared-table.glb` (name match) | `one-world-shared-table.glb` missing |
| `gate.glb` | stand-in `public/koh/welcome-arch.glb` | `one-world-gate.glb` missing |
| `boulders.glb` | stand-in `public/koh/rock.glb` | `one-world-boulders.glb` missing |
| `lodge.glb` | stand-in `public/koh/bamboo-hut.glb` | `one-world-lodge.glb` missing |
| `stall.glb` | stand-in `public/koh/bench.glb` | `one-world-stall.glb` missing |
| `tree.glb` | stand-in `public/koh/palm.glb` | `one-world-tree-trunk.glb` missing |
| `sign.glb` | generated with `scripts/make-one-sign.py` and Chonburi | generated, not an attached GLB |

The shared loader draws only the first mesh of each GLB, and it reads uncompressed meshes. The shore copies above use Draco, so each stand-in was decoded before it was placed here. These files are not Claude's pieces.
