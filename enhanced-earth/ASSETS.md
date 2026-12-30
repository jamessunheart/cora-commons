# One World scene pieces

Claude's eight original GLBs are on hold from public distribution. They are not in this repository. `cora-commons` is public, so those originals must stay out of every commit.

Until a private source is configured, the shared village draws stand-in models. Each stand-in is marked here. In development, or when the page is opened with `?debug=1`, the village also shows a visible `stand-in` label on those pieces.

| Scene file | Status | Stand-in source |
| --- | --- | --- |
| `pieces/gate.glb` | stand-in | decoded `public/koh/welcome-arch.glb` |
| `pieces/stall.glb` | stand-in | decoded `public/koh/bench.glb` |
| `pieces/boulders.glb` | stand-in | decoded `public/koh/rock.glb` |
| `pieces/palm.glb` | stand-in | decoded `public/koh/palm.glb` |
| `pieces/lodge.glb` | stand-in | decoded `public/koh/bamboo-hut.glb` |
| `pieces/tree.glb` | stand-in | decoded `public/koh/palm.glb` |
| `pieces/boat.glb` | stand-in | decoded `public/koh/longtail-boat.glb` |
| `pieces/table.glb` | stand-in | decoded `public/koh/shared-table.glb` |
| `pieces/sign.glb` | generated | `scripts/make-one-sign.py` with the Chonburi font |

## Loading the originals later

Set the server-only variable `ONE_WORLD_PRIVATE_ASSETS` to a private directory on the server. The default is empty, so the app keeps using the stand-ins. The browser never receives that path, a signed URL, or a credential. When the directory is set, an owner or steward can load `gate.glb`, `stall.glb`, `boulders.glb`, `palm.glb`, `lodge.glb`, `tree.glb`, `boat.glb`, and `table.glb` through `/api/one-world-assets/[file]`. If a private file is missing or the reader is not allowed, the matching stand-in stays in place.

Do not commit Claude's original GLBs to this repository or to any other public repo.
