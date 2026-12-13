"""
fromlib.py — shared realism toolkit for FROM (Fromville) Blender asset scripts.

* All builder methods take THREE.JS-SPACE coordinates (x right, y up, z toward viewer/front),
  and convert to Blender (bx=x, by=-z, bz=y) so glTF export (export_yup) lands 1:1 in the game.
* Procedural PBR textures with real tangent-space NORMAL MAPS (brick, CMU block, plaster, tile,
  acoustic ceiling, concrete, stone, wood, gravel roofing) for non-"Roblox" surface realism.
"""
import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler


# ---------------------------------------------------------------------------
# Coordinate helpers
# ---------------------------------------------------------------------------
def t2b(x, y, z):
    return Vector((x, -z, y))


# ---------------------------------------------------------------------------
# Noise / texture primitives (all tileable)
# ---------------------------------------------------------------------------
def _noise(S, cells, rng):
    g = rng.random((cells, cells))
    xs = np.arange(S) * cells / S
    i0 = np.floor(xs).astype(int) % cells
    i1 = (i0 + 1) % cells
    f = xs - np.floor(xs)
    f = f * f * (3 - 2 * f)
    fy, fx = f[:, None], f[None, :]
    v00 = g[np.ix_(i0, i0)]
    v01 = g[np.ix_(i0, i1)]
    v10 = g[np.ix_(i1, i0)]
    v11 = g[np.ix_(i1, i1)]
    return v00 * (1 - fy) * (1 - fx) + v01 * (1 - fy) * fx + v10 * fy * (1 - fx) + v11 * fy * fx


def fbm(S, rng, base=4, octaves=5, gain=0.5):
    out = np.zeros((S, S))
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        out += amp * _noise(S, base * (2 ** o), rng)
        tot += amp
        amp *= gain
    return out / tot


def normal_from_height(h, strength=2.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    n = np.stack([-dx, -dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    rgb = n * 0.5 + 0.5
    out = np.ones(h.shape + (4,), dtype=np.float32)
    out[..., :3] = rgb
    return out


def make_img(name, arr, fmt='JPEG', noncolor=False):
    h, w = arr.shape[:2]
    if arr.shape[2] == 3:
        a4 = np.ones((h, w, 4), dtype=np.float32)
        a4[..., :3] = arr
        arr = a4
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    img.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
    img.pixels.foreach_set(np.clip(arr, 0, 1).astype(np.float32).ravel())
    img.file_format = fmt
    img.pack()
    return img


def _smooth(x, a, b):
    t = np.clip((x - a) / max(b - a, 1e-6), 0, 1)
    return t * t * (3 - 2 * t)


def tex_brick(rng, S=576, rows=12, per=4, base=(0.50, 0.22, 0.17), mortar=(0.62, 0.60, 0.55)):
    ph, bw, m = S // rows, S // per, 5
    yy, xx = np.mgrid[0:S, 0:S]
    row = yy // ph
    xs = (xx + (row % 2) * (bw // 2)) % S
    bx = xs // bw
    lx, ly = xs % bw, yy % ph
    bid = (row * per + bx) % (rows * per)
    tint = rng.random(rows * per)
    t = tint[bid]
    d = np.minimum.reduce([lx - m, bw - lx, ly - m, ph - ly]).astype(float)
    brick = d > 0
    edge = _smooth(d, 0, 5)
    grain = fbm(S, rng, 24, 3)
    soot = fbm(S, rng, 3, 4)
    col = np.zeros((S, S, 3))
    for c in range(3):
        v = base[c] * (0.78 + 0.45 * t) * (0.86 + 0.28 * grain)
        v = v * (0.80 + 0.20 * edge)
        col[..., c] = v
    # occasional dark clinker / pale bricks
    clink = (t > 0.93)[..., None]
    col = np.where(clink, col * np.array([0.62, 0.68, 0.78]), col)
    pale = (t < 0.07)[..., None]
    col = np.where(pale, col * np.array([1.25, 1.18, 1.05]), col)
    mort = np.zeros_like(col)
    for c in range(3):
        mort[..., c] = mortar[c] * (0.80 + 0.30 * grain)
    col = np.where(brick[..., None], col, mort)
    col *= (0.84 + 0.2 * soot)[..., None]
    h = np.where(brick, 0.55 + 0.35 * edge + 0.12 * grain, 0.0)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 5.0)


def tex_cmu(rng, S=512, per=2, rows=4, color=(0.34, 0.38, 0.35)):
    ph, bw, m = S // rows, S // per, 4
    yy, xx = np.mgrid[0:S, 0:S]
    row = yy // ph
    xs = (xx + (row % 2) * (bw // 2)) % S
    lx, ly = xs % bw, yy % ph
    d = np.minimum.reduce([lx, bw - lx, ly, ph - ly]).astype(float)
    block = d > m
    grain = fbm(S, rng, 32, 3)
    peel = fbm(S, rng, 10, 3)
    col = np.zeros((S, S, 3))
    for c in range(3):
        col[..., c] = color[c] * (0.85 + 0.25 * peel) * (0.93 + 0.1 * grain)
    col = np.where(block[..., None], col, col * 0.62)
    h = np.where(block, 0.7 + 0.15 * grain + 0.1 * _smooth(d, m, m + 6), 0.0)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 4.0)


def tex_plaster(rng, S=512, tint=(0.60, 0.64, 0.58), peel=0.5, stains=0.5):
    n1 = fbm(S, rng, 3, 5)
    n2 = fbm(S, rng, 40, 2)
    stain = np.clip((fbm(S, rng, 2, 4) - 0.45) * 2.2, 0, 1) * stains
    col = np.zeros((S, S, 3))
    for c in range(3):
        col[..., c] = tint[c] * (0.93 + 0.10 * n1) * (0.97 + 0.06 * n2) * (1 - 0.18 * stain)
    h = n2 * peel + 0.3 * n1
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.5 * peel + 0.5)


def tex_vct(rng, S=512, per=4, a=(0.50, 0.47, 0.41), b=(0.45, 0.43, 0.38)):
    ts = S // per
    yy, xx = np.mgrid[0:S, 0:S]
    tx, ty = xx // ts, yy // ts
    lx, ly = xx % ts, yy % ts
    d = np.minimum.reduce([lx, ts - lx, ly, ts - ly]).astype(float)
    tile_rand = rng.random((per, per))[ty % per, tx % per]
    chk = ((tx + ty) % 2 == 0)[..., None]
    base = np.where(chk, np.array(a), np.array(b))
    speck = fbm(S, rng, 64, 2)
    wear = fbm(S, rng, 4, 4)
    col = base * (0.88 + 0.22 * tile_rand)[..., None] * (0.90 + 0.18 * speck)[..., None] * (0.86 + 0.22 * wear)[..., None]
    grout = (d < 2)[..., None]
    col = np.where(grout, col * 0.45, col)
    h = np.where(d < 2, 0.0, 0.6 + 0.2 * speck)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.0)


def tex_acoustic(rng, S=512, per=2):
    ts = S // per
    yy, xx = np.mgrid[0:S, 0:S]
    lx, ly = xx % ts, yy % ts
    d = np.minimum.reduce([lx, ts - lx, ly, ts - ly]).astype(float)
    fiss = fbm(S, rng, 48, 2)
    fiss2 = fbm(S, rng, 14, 3)
    pit = np.clip((fiss - 0.62) * 6.0, 0, 1)
    v = (0.80 + 0.08 * fiss2) * (1 - 0.35 * pit)
    stain = np.clip((fbm(S, rng, 3, 3) - 0.55) * 3, 0, 1)
    col = np.stack([v * 0.93, v * 0.91, v * 0.84], -1)
    col *= (1 - 0.22 * stain)[..., None]
    tbar = (d < 3)[..., None]
    col = np.where(tbar, np.array([0.92, 0.92, 0.90]), col)
    h = np.where(d < 3, 1.0, 0.6 - 0.35 * pit + 0.1 * fiss2)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 3.0)


def tex_concrete(rng, S=512, tint=(0.52, 0.52, 0.49)):
    n1 = fbm(S, rng, 3, 5)
    n2 = fbm(S, rng, 48, 2)
    pits = np.clip((fbm(S, rng, 60, 1) - 0.72) * 6, 0, 1)
    v = 0.78 + 0.30 * n1 + 0.08 * n2
    col = np.stack([tint[0] * v, tint[1] * v, tint[2] * v], -1) * (1 - 0.35 * pits)[..., None]
    h = 0.6 * n1 + 0.5 * n2 - 0.4 * pits
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 3.0)


def tex_stone(rng, S=512, tint=(0.70, 0.67, 0.60)):
    n1 = fbm(S, rng, 4, 5)
    n2 = fbm(S, rng, 64, 2)
    v = 0.86 + 0.22 * n1
    col = np.stack([tint[0] * v, tint[1] * v, tint[2] * v], -1) * (0.95 + 0.07 * n2)[..., None]
    h = 0.5 * n1 + 0.6 * n2
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 3.0)


def tex_wood(rng, S=512, base=(0.36, 0.24, 0.15), planks=1):
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    warp = fbm(S, rng, 3, 4)
    rings = 0.5 + 0.5 * np.sin((yy * 28 + warp * 6.0) * math.pi)
    fine = fbm(S, rng, 90, 2)
    v = 0.78 + 0.22 * rings
    v = v * (0.92 + 0.12 * fine)
    col = np.stack([base[0] * v, base[1] * v, base[2] * v], -1)
    h = 0.35 * rings + 0.5 * fine
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.5)


def tex_roof_gravel(rng, S=512):
    g = fbm(S, rng, 96, 2)
    g2 = fbm(S, rng, 40, 3)
    v = 0.18 + 0.26 * g + 0.10 * g2
    col = np.stack([v, v * 1.0, v * 1.02], -1)
    h = g * 0.9 + g2 * 0.4
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 4.0)


# ---------------------------------------------------------------------------
# Tiny bitmap font for decals / signs
# ---------------------------------------------------------------------------
FONT5X7 = {
    'A': ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    'B': ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    'C': ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
    'D': ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    'E': ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    'F': ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    'G': ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
    'H': ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    'I': ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
    'K': ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    'L': ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    'M': ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    'N': ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    'O': ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    'P': ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    'R': ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    'S': ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    'T': ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    'U': ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    'V': ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    'W': ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    'Y': ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
    ' ': ["00000"] * 7,
    '-': ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    '.': ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
    '0': ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
    '1': ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    '2': ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    '3': ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    '4': ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    '5': ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    '6': ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
    '7': ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    '8': ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    '9': ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
}


def draw_text(buf, text, cx, cy, sx, sy, color):
    h, w, _ = buf.shape
    text = text.upper()
    cw = 6 * sx
    total = len(text) * cw - sx
    x0 = int(cx - total / 2)
    y0 = int(cy - (7 * sy) / 2)
    for ci, ch in enumerate(text):
        g = FONT5X7.get(ch, FONT5X7[' '])
        gx = x0 + ci * cw
        for r in range(7):
            row = g[6 - r]
            for c in range(5):
                if row[c] == '1':
                    px0, py0 = gx + c * sx, y0 + r * sy
                    a, b = max(0, px0), max(0, py0)
                    e, f = min(w, px0 + sx), min(h, py0 + sy)
                    if e > a and f > b:
                        buf[b:f, a:e] = color


# ---------------------------------------------------------------------------
# Materials
# ---------------------------------------------------------------------------
class Mats:
    def __init__(self):
        self.m = {}

    def add(self, name, color=(0.8, 0.8, 0.8, 1.0), metallic=0.0, roughness=0.6, img=None, nrm=None,
            nrm_strength=1.0, emit=None, emit_strength=0.0, alpha=1.0, double=False, emit_img=False):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.use_backface_culling = not double
        nt = mat.node_tree
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        bsdf.inputs['Base Color'].default_value = color
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness
        bsdf.inputs['Alpha'].default_value = alpha
        if emit is not None:
            bsdf.inputs['Emission Color'].default_value = emit
            bsdf.inputs['Emission Strength'].default_value = emit_strength
        if img is not None:
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = img
            t.location = (-420, 240)
            nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
            if emit_img:
                nt.links.new(t.outputs['Color'], bsdf.inputs['Emission Color'])
            if alpha < 1.0 or img.name.endswith('_a'):
                nt.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
        if nrm is not None:
            t2 = nt.nodes.new('ShaderNodeTexImage')
            t2.image = nrm
            t2.location = (-700, -120)
            nm = nt.nodes.new('ShaderNodeNormalMap')
            nm.inputs['Strength'].default_value = nrm_strength
            nm.location = (-300, -120)
            nt.links.new(t2.outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        self.m[name] = mat
        return mat

    def __getitem__(self, k):
        return self.m[k]


# ---------------------------------------------------------------------------
# Mesh builder (three-space API)
# ---------------------------------------------------------------------------
class Frame:
    def __init__(self, b, pos, yaw):
        self.b, self.pos, self.yaw = b, Vector(pos), yaw

    def __enter__(self):
        self.b._frames.append((self.pos, self.yaw))
        return self.b

    def __exit__(self, *a):
        self.b._frames.pop()


class MB:
    def __init__(self, col, name, mats, origin=(0, 0, 0)):
        self.col, self.name, self.mats = col, name, mats
        self.origin_t = Vector(origin)
        self.origin = t2b(*origin)
        self.bm = bmesh.new()
        self.uvl = self.bm.loops.layers.uv.new('UVMap')
        self.midx, self.mlist = {}, []
        self.open_quads = []
        self._frames = []

    # -- internals
    def frame(self, pos=(0, 0, 0), yaw=0.0):
        return Frame(self, pos, yaw)

    def _xf(self, c):
        v = Vector(c)
        yaw = 0.0
        for pos, y in reversed(self._frames):
            cy_, sy_ = math.cos(y), math.sin(y)
            x = v.x * cy_ + v.z * sy_
            z = -v.x * sy_ + v.z * cy_
            v = Vector((x, v.y, z)) + pos
            yaw += y
        return v, yaw

    def _mi(self, name):
        if name not in self.midx:
            self.midx[name] = len(self.mlist)
            self.mlist.append(self.mats[name])
        return self.midx[name]

    def _uv(self, faces, scale):
        uv = self.uvl
        for f in faces:
            if not f.is_valid:
                continue
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for l in f.loops:
                p = l.vert.co + self.origin
                if az >= ax and az >= ay:
                    u, v = p.x, p.y
                elif ax >= ay:
                    u, v = p.y, p.z
                else:
                    u, v = p.x, p.z
                l[uv].uv = (u * scale, v * scale)

    @staticmethod
    def _rot(rot, yaw):
        rx, ry, rz = rot
        Rz = Matrix.Rotation(ry + yaw, 4, 'Z')
        Rx = Matrix.Rotation(rx, 4, 'X')
        Ry = Matrix.Rotation(-rz, 4, 'Y')
        return Rz @ Rx @ Ry

    def _place(self, verts, c_t, rot, yaw_extra=0.0):
        cw, fyaw = self._xf(c_t)
        R = self._rot(rot, fyaw + yaw_extra)
        M = Matrix.Translation(t2b(*cw) - self.origin) @ R
        bmesh.ops.transform(self.bm, matrix=M, verts=verts)

    def _finish_faces(self, verts, mid, smooth, uv):
        faces = list({f for v in verts if v.is_valid for f in v.link_faces})
        for f in faces:
            f.material_index = mid
            f.smooth = smooth
            f.normal_update()
        self._uv(faces, uv)
        return faces

    # -- primitives
    def box(self, sx, sy, sz, cx, cy, cz, mat, bevel=0.0, rot=(0, 0, 0), uv=1.0):
        mid = self._mi(mat)
        res = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = res['verts']
        bmesh.ops.transform(self.bm, matrix=Matrix.Diagonal((sx, sz, sy, 1.0)), verts=verts)
        if bevel > 0:
            edges = list({e for v in verts for e in v.link_edges})
            b = bmesh.ops.bevel(self.bm, geom=edges, offset=min(bevel, min(sx, sy, sz) * 0.45), segments=1,
                                affect='EDGES', clamp_overlap=True)
            verts = [v for v in b['verts'] if v.is_valid]
        self._place(verts, (cx, cy, cz), rot)
        return self._finish_faces(verts, mid, False, uv)

    def cyl(self, r1, r2, h, segs, cx, cy, cz, mat, axis='y', rot=(0, 0, 0), uv=1.0, smooth=True, caps=True):
        mid = self._mi(mat)
        res = bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
        verts = res['verts']
        if axis == 'x':
            bmesh.ops.transform(self.bm, matrix=Matrix.Rotation(math.pi / 2, 4, 'Y'), verts=verts)
        elif axis == 'z':
            bmesh.ops.transform(self.bm, matrix=Matrix.Rotation(math.pi / 2, 4, 'X'), verts=verts)
        self._place(verts, (cx, cy, cz), rot)
        return self._finish_faces(verts, mid, smooth, uv)

    def sphere(self, r, us, vs, cx, cy, cz, mat, scale=(1, 1, 1), rot=(0, 0, 0), half=False, uv=1.0):
        mid = self._mi(mat)
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=us, v_segments=vs, radius=r)
        verts = res['verts']
        if half:
            dv = [v for v in verts if v.co.z < -1e-4]
            bmesh.ops.delete(self.bm, geom=dv, context='VERTS')
            verts = [v for v in verts if v.is_valid]
        bmesh.ops.transform(self.bm, matrix=Matrix.Diagonal((scale[0], scale[2], scale[1], 1.0)), verts=verts)
        self._place(verts, (cx, cy, cz), rot)
        return self._finish_faces(verts, mid, True, uv)

    def lathe(self, profile, segs, cx, cy, cz, mat, uv=1.0, smooth=True):
        """profile: [(radius, height_up)] revolved around vertical axis."""
        mid = self._mi(mat)
        rings = []
        allv = []
        for r, h in profile:
            if r <= 1e-5:
                v = self.bm.verts.new((0, 0, h))
                rings.append([v])
                allv.append(v)
            else:
                ring = [self.bm.verts.new((r * math.cos(i / segs * 6.283185), r * math.sin(i / segs * 6.283185), h)) for i in range(segs)]
                rings.append(ring)
                allv += ring
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            for j in range(segs):
                jn = (j + 1) % segs
                try:
                    if len(a) == 1 and len(b) > 1:
                        self.bm.faces.new((a[0], b[jn], b[j]))
                    elif len(a) > 1 and len(b) == 1:
                        self.bm.faces.new((a[j], a[jn], b[0]))
                    elif len(a) > 1:
                        self.bm.faces.new((a[j], a[jn], b[jn], b[j]))
                except ValueError:
                    pass
        # cap bottom/top open rings with fans
        for ring in (rings[0], rings[-1]):
            if len(ring) > 1:
                try:
                    self.bm.faces.new(ring)
                except ValueError:
                    pass
        self._place(allv, (cx, cy, cz), (0, 0, 0))
        faces = self._finish_faces(allv, mid, smooth, uv)
        bmesh.ops.recalc_face_normals(self.bm, faces=[f for f in faces if f.is_valid])
        return faces

    def pipe(self, pts, r, segs, mat, caps=True, smooth=True, uv=1.0):
        mid = self._mi(mat)
        wpts = [self._xf(p)[0] for p in pts]
        for a, b in zip(wpts[:-1], wpts[1:]):
            A, B = t2b(*a), t2b(*b)
            d = B - A
            L = d.length
            if L < 1e-5:
                continue
            res = bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=segs, radius1=r, radius2=r, depth=L)
            verts = res['verts']
            q = Vector((0, 0, 1)).rotation_difference(d.normalized())
            M = Matrix.Translation((A + B) * 0.5 - self.origin) @ q.to_matrix().to_4x4()
            bmesh.ops.transform(self.bm, matrix=M, verts=verts)
            for f in {f for v in verts for f in v.link_faces}:
                f.material_index = mid
                f.smooth = smooth
                f.normal_update()

    def quad(self, p0, p1, p2, p3, mat, uvs=((0, 0), (1, 0), (1, 1), (0, 1)), normal=None):
        mid = self._mi(mat)
        vs = [self.bm.verts.new(t2b(*self._xf(p)[0]) - self.origin) for p in (p0, p1, p2, p3)]
        f = self.bm.faces.new(vs)
        f.material_index = mid
        f.normal_update()
        for l, uvv in zip(f.loops, uvs):
            l[self.uvl].uv = uvv
        if normal is not None:
            wn = Vector(self._xf(normal)[0]) - Vector(self._xf((0, 0, 0))[0])
            self.open_quads.append((f, t2b(*wn)))
        return f

    def poly(self, pts, mat, uv=1.0, smooth=False):
        """Closed convex/simple polygon from three-space points (single face)."""
        mid = self._mi(mat)
        vs = [self.bm.verts.new(t2b(*self._xf(p)[0]) - self.origin) for p in pts]
        f = self.bm.faces.new(vs)
        f.material_index = mid
        f.smooth = smooth
        f.normal_update()
        self._uv([f], uv)
        return f

    def prism(self, profile_xy, thickness, cx, cy, cz, mat, rot=(0, 0, 0), uv=1.0):
        """Extrude a 2D profile (x,y in three-space plane) along three Z by thickness (profile centered on origin)."""
        mid = self._mi(mat)
        n = len(profile_xy)
        f_ = [self.bm.verts.new((x, 0.0 * 0 - (-thickness * 0.5), y)) for x, y in profile_xy]
        b_ = [self.bm.verts.new((x, thickness * 0.5, y)) for x, y in profile_xy]
        # blender coords: x, by(depth) ,bz(up)
        faces = [self.bm.faces.new(f_[::-1]), self.bm.faces.new(b_)]
        for i in range(n):
            j = (i + 1) % n
            faces.append(self.bm.faces.new((f_[i], f_[j], b_[j], b_[i])))
        verts = f_ + b_
        self._place(verts, (cx, cy, cz), rot)
        return self._finish_faces(verts, mid, False, uv)

    def text(self, s, cx, cy, cz, size, mat, extrude=0.03, bevel=0.004, space=1.0, rot_y=0.0, uv=1.0):
        mid = self._mi(mat)
        cu = bpy.data.curves.new('tmp_txt', 'FONT')
        cu.body = s
        cu.align_x = 'CENTER'
        cu.align_y = 'CENTER'
        cu.size = size
        cu.space_character = space
        cu.extrude = extrude
        cu.bevel_depth = bevel
        cu.bevel_resolution = 1
        cu.resolution_u = 3
        ob = bpy.data.objects.new('tmp_txt', cu)
        bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.context.scene.collection.objects.unlink(ob)
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(cu)
        cw, fyaw = self._xf((cx, cy, cz))
        # text plane XY(+Z normal) -> faces three +Z : Rx(90deg) sends +Z_b to -Y_b
        R = Matrix.Rotation(rot_y + fyaw, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
        M = Matrix.Translation(t2b(*cw) - self.origin) @ R
        vm = {}
        for v in me.vertices:
            vm[v.index] = self.bm.verts.new(M @ v.co)
        faces = []
        for p in me.polygons:
            try:
                f = self.bm.faces.new([vm[i] for i in p.vertices])
                f.material_index = mid
                f.smooth = True
                faces.append(f)
            except ValueError:
                pass
        bpy.data.meshes.remove(me)
        for f in faces:
            f.normal_update()
        self._uv(faces, uv)
        return faces

    def finish(self):
        oq = {f for f, _ in self.open_quads}
        solid = [f for f in self.bm.faces if f not in oq]
        if solid:
            bmesh.ops.recalc_face_normals(self.bm, faces=solid)
        for f, n in self.open_quads:
            if f.is_valid:
                f.normal_update()
                if f.normal.dot(n) < 0:
                    f.normal_flip()
        me = bpy.data.meshes.new(self.name)
        for m in self.mlist:
            me.materials.append(m)
        self.bm.to_mesh(me)
        self.bm.free()
        me.validate()
        ob = bpy.data.objects.new(self.name, me)
        ob.location = self.origin
        self.col.objects.link(ob)
        return ob


# ---------------------------------------------------------------------------
# Scene + export
# ---------------------------------------------------------------------------
def new_scene(*col_names):
    bpy.ops.wm.read_homefile(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    cols = {}
    for n in col_names:
        c = bpy.data.collections.new(n)
        sc.collection.children.link(c)
        cols[n] = c
    return cols


def export_glb(blend_path, glb_path, active_name, jpeg_quality=88):
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    ob = bpy.data.objects.get(active_name)
    wm = bpy.context.window_manager
    kw = dict(filepath=glb_path, export_format='GLB', export_yup=True, export_materials='EXPORT',
              export_texcoords=True, export_normals=True, export_image_format='AUTO',
              export_jpeg_quality=jpeg_quality)
    if wm.windows:
        win = wm.windows[0]
        scr = win.screen
        area = next((a for a in scr.areas if a.type == 'VIEW_3D'), scr.areas[0])
        region = next((r for r in area.regions if r.type == 'WINDOW'), area.regions[0])
        with bpy.context.temp_override(window=win, screen=scr, area=area, region=region, active_object=ob):
            bpy.ops.export_scene.gltf(**kw)
    else:
        bpy.ops.export_scene.gltf(**kw)


def report(blend_path, glb_path):
    tot = 0
    for o in bpy.data.objects:
        if o.type == 'MESH':
            t = sum(max(1, len(p.vertices) - 2) for p in o.data.polygons)
            tot += t
            print(f"  {o.name}: tris={t} mats={len(o.data.materials)} loc=({o.location.x:.2f},{o.location.y:.2f},{o.location.z:.2f})")
    print('TOTAL TRIS', tot)
    print('blend', os.path.getsize(blend_path), 'glb', os.path.getsize(glb_path))
