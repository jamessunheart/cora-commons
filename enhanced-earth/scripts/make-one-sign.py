# One World: carves the welcome sign, "ONE WORLD" over "KOH PHANGAN", into one light GLB. By Claude, 30 Dec 2026. MIT.
# Needs numpy, scipy, pillow and the Chonburi font (SIL Open Font License, npm @fontsource/chonburi, saved as a .ttf).
#   python3 make_sign.py Chonburi.ttf sign.glb
# Metres, y up, the carved face looks along +z, 3.0 m wide. The pivot is the bottom centre. The carving is a normal map, so it costs no triangles.
import io, json, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

FONT, OUT = sys.argv[1], sys.argv[2]
W, H, T = 3.0, 0.74, 0.09                 # board size in metres
PX, FH, TH = 1024, 256, 384               # texture width, height of the carved face, full texture height
rng = np.random.default_rng(7)

# ---- Wood grain: noise pulled long along the board, with a few growth lines.
def noise(h, w, sy, sx):
    n = nd.gaussian_filter(rng.standard_normal((h, w)), (sy, sx), mode="wrap"); return (n - n.mean()) / n.std()
broad, fine = noise(TH, PX, 7, 150), noise(TH, PX, 0.9, 26)
rows = np.arange(TH)[:, None] + broad * 5
ring = np.sin(rows * 0.42) * 0.5 + 0.5
grain = np.clip(0.5 + 0.16 * broad + 0.10 * fine + 0.16 * (ring - 0.5), 0, 1)

# ---- Letters, cut to a flat bottom with sloping sides.
face = Image.new("L", (PX * 2, FH * 2), 0); d = ImageDraw.Draw(face)
def line(text, size, cy, track, fat):
    f = ImageFont.truetype(FONT, size); widths = [d.textlength(c, font=f) for c in text]
    x = PX - (sum(widths) + track * (len(text) - 1)) / 2
    for c, w in zip(text, widths): d.text((x, cy), c, font=f, fill=255, anchor="ls", stroke_width=fat, stroke_fill=255); x += w + track
    return PX - (sum(widths) + track * (len(text) - 1)) / 2
line("ONE WORLD", 232, 292, 14, 4)
left = line("KOH PHANGAN", 100, 434, 24, 3)
for s in (-1, 1):                         # a short cut line on each side of the region name
    a, b = PX + s * (PX - left + 50), PX + s * (PX - left + 210); d.rounded_rectangle((min(a, b), 392, max(a, b), 402), 5, fill=255)
mask = np.asarray(face.resize((PX, FH), Image.LANCZOS), float) / 255
cut = np.zeros((TH, PX)); cut[:FH] = np.clip(nd.distance_transform_edt(mask > 0.5) / 5.0, 0, 1) * 0.6 + np.clip(mask, 0, 1) * 0.4
cut = nd.gaussian_filter(cut, 0.6)

# ---- Colour: pale teak, burnt letters, a worn edge.
light, dark = np.array([214, 164, 102.]), np.array([150, 98, 52.])
col = dark + (light - dark) * grain[..., None]
burn = np.clip(cut * 1.15, 0, 1)[..., None]; col = col * (1 - burn) + np.array([44, 22, 10.]) * burn
yy, xx = np.mgrid[0:TH, 0:PX]; edge = np.minimum(np.minimum(xx, PX - 1 - xx), np.minimum(yy, FH - 1 - yy)); col[:FH] *= (0.72 + 0.28 * np.clip(edge[:FH] / 16, 0, 1))[..., None]
col[FH:FH + 64] *= 0.62                   # sides, back and brackets
rope = 0.6 + 0.4 * (np.sin((xx + yy * 1.6) * 0.5) * 0.5 + 0.5); col[FH + 64:] = (np.array([222, 200, 158.]) * rope[..., None])[FH + 64:]
# ---- Relief. glTF normal maps: red right, green up.
hgt = -cut * 7.0 + fine * 0.16 + ring * 0.35; hgt[FH + 64:] = rope[FH + 64:] * 2
gy, gx = np.gradient(hgt); n = np.dstack([-gx, gy, np.full_like(gx, 1.6)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
def jpg(a, q): b = io.BytesIO(); Image.fromarray(np.clip(a, 0, 255).astype("uint8")).save(b, "JPEG", quality=q, optimize=True); return b.getvalue()

# ---- Shape
P, N, U, I = [], [], [], []
def tri_fan(pts, nrm, uv):
    b = len(P); P.extend(pts); N.extend([nrm] * len(pts)); U.extend(uv); I.extend([v for k in range(1, len(pts) - 1) for v in (b, b + k, b + k + 1)])
def quad(a, b, c, e, uv):
    n = np.cross(np.subtract(b, a), np.subtract(c, a)); n = n / np.linalg.norm(n); tri_fan([a, b, c, e], tuple(n), uv)
SIDE = lambda u0, u1, v0=FH + 6, v1=FH + 58: [(u0, v1 / TH), (u1, v1 / TH), (u1, v0 / TH), (u0, v0 / TH)]
# Outline, anticlockwise from the front: straight long sides that wander a little, hand-cut ends.
top = [(x, H + dy) for x, dy in [(1.5, -.10), (1.43, 0), (.9, -.012), (.3, .004), (-.35, -.008), (-.95, .006), (-1.44, -.004), (-1.5, -.09)]]
bot = [(x, dy) for x, dy in [(-1.47, .36), (-1.5, .08), (-1.42, 0), (-.8, .012), (-.1, -.004) , (.6, .01), (1.44, 0), (1.5, .11), (1.465, .4)]]
ring_ = np.array(top + bot); ring_[:, 1] -= ring_[:, 1].min(); mid = np.array([0, H / 2]); B = 0.022
inner = mid + (ring_ - mid) * (1 - B / np.array([W / 2, H / 2]))
fuv = lambda p: (p[0] / W + 0.5, (1 - p[1] / H) * FH / TH)
clampuv = lambda p: (min(max(fuv(p)[0], .002), .998), min(max(fuv(p)[1], .003), FH / TH - .003))
tri_fan([(x, y, T / 2) for x, y in inner], (0, 0, 1), [clampuv(p) for p in inner])
tri_fan([(x, y, -T / 2) for x, y in ring_[::-1]], (0, 0, -1), [(0.02 + 0.96 * (x / W + .5), (FH + 6 + 50 * (1 - y / H)) / TH) for x, y in ring_[::-1]])
for k in range(len(ring_)):
    a, b, ia, ib = ring_[k], ring_[(k + 1) % len(ring_)], inner[k], inner[(k + 1) % len(ring_)]; u = k / len(ring_)
    quad((*a, T / 2 - B), (*b, T / 2 - B), (*ib, T / 2), (*ia, T / 2), SIDE(u, u + .05))
    quad((*a, -T / 2), (*b, -T / 2), (*b, T / 2 - B), (*a, T / 2 - B), SIDE(u, u + .05))
def box(x0, x1, y0, y1, z0, z1):
    c = lambda x, y, z: (x, y, z)
    for f in ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)], [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], [(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)]): quad(*f, SIDE(.1, .3))
for x in (-1.06, 1.06): box(x - .05, x + .05, .10, .20, -.82, -T / 2 + .005)   # two timbers reach back to the gate's lintel
def binding(x):                            # rope wound round the board and its timber
    r, S = .021, 6
    for dx in (-.042, 0, .042):
        path = [(-.012, T / 2 + .012), (H + .012, T / 2 + .012), (H + .012, -T / 2 - .012), (-.012, -T / 2 - .012)]
        for k in range(4):
            (ya, za), (yb, zb) = path[k], path[(k + 1) % 4]; ax = np.array([0, yb - ya, zb - za]); L = np.linalg.norm(ax); ax = ax / L; e1 = np.array([1., 0, 0]); e2 = np.cross(ax, e1); b = len(P)
            for end, (y, z) in enumerate(((ya, za), (yb, zb))):
                for s in range(S): a = s * 6.2832 / S; o = e1 * np.cos(a) + e2 * np.sin(a); P.append((x + dx + o[0] * r, y + o[1] * r, z + o[2] * r)); N.append(tuple(o)); U.append((end * L * .9 + .02, (FH + 72 + 48 * s / S) / TH))
            for s in range(S): t = (s + 1) % S; I.extend([b + s, b + t, b + S + t, b + s, b + S + t, b + S + s])
for x in (-1.34, 1.34): binding(x)

P, N, U = np.array(P, "f4"), np.array(N, "f4"), np.array(U, "f4"); I = np.array(I, "u2")
blobs = [P.tobytes(), N.tobytes(), U.tobytes(), I.tobytes(), jpg(col, 80), jpg((n * .5 + .5) * 255, 74)]; views, buf = [], b""
for i, b in enumerate(blobs): views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(b), **({"target": 34963 if i == 3 else 34962} if i < 4 else {})}); buf += b + b"\0" * (-len(b) % 4)
acc = lambda v, c, n, t, **k: {"bufferView": v, "componentType": c, "count": n, "type": t, **k}
g = {"asset": {"version": "2.0", "generator": "One World make_sign.py"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": "one-world-sign"}],
     "meshes": [{"name": "one-world-sign", "primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2}, "indices": 3, "material": 0}]}],
     "accessors": [acc(0, 5126, len(P), "VEC3", min=P.min(0).tolist(), max=P.max(0).tolist()), acc(1, 5126, len(N), "VEC3"), acc(2, 5126, len(U), "VEC2"), acc(3, 5123, len(I), "SCALAR")],
     "bufferViews": views, "buffers": [{"byteLength": len(buf)}], "images": [{"bufferView": 4, "mimeType": "image/jpeg"}, {"bufferView": 5, "mimeType": "image/jpeg"}], "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 33071}],
     "textures": [{"source": 0, "sampler": 0}, {"source": 1, "sampler": 0}], "materials": [{"name": "carved-timber", "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0, "roughnessFactor": 0.9}, "normalTexture": {"index": 1}}]}
j = json.dumps(g, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
open(OUT, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(buf)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(buf), b"BIN\0") + buf)
print(len(I) // 3, "triangles,", len(buf) // 1024, "KB, bounds", P.min(0).round(3).tolist(), P.max(0).round(3).tolist())
if len(sys.argv) > 3: Image.fromarray(np.clip(col, 0, 255).astype("uint8")).save(sys.argv[3])
