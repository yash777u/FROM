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
from mathutils.geometry import tessellate_polygon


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
    ph, bw, m = S // rows, S // per, 2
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
        col[..., c] = color[c] * (0.87 + 0.22 * peel) * (0.94 + 0.08 * grain)
    col = np.where(block[..., None], col, col * 0.72)
    h = np.where(block, 0.72 + 0.15 * grain + 0.08 * _smooth(d, m, m + 4), 0.15)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 3.2)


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
    fiss = fbm(S, rng, 56, 2)
    fiss2 = fbm(S, rng, 20, 3)
    pit = np.clip((fiss - 0.66) * 4.5, 0, 1)
    v = (0.82 + 0.05 * fiss2) * (1 - 0.14 * pit)
    stain = np.clip((fbm(S, rng, 3, 3) - 0.58) * 2.2, 0, 1)
    col = np.stack([v * 0.94, v * 0.92, v * 0.86], -1)
    col *= (1 - 0.10 * stain)[..., None]
    tbar = (d < 3)[..., None]
    col = np.where(tbar, np.array([0.92, 0.92, 0.90]), col)
    h = np.where(d < 3, 1.0, 0.65 - 0.25 * pit + 0.08 * fiss2)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.2)


def tex_concrete(rng, S=512, tint=(0.52, 0.52, 0.49)):
    n1 = fbm(S, rng, 4, 5)
    n2 = fbm(S, rng, 56, 2)
    pits = np.clip((fbm(S, rng, 64, 1) - 0.75) * 4.5, 0, 1)
    v = 0.84 + 0.20 * n1 + 0.07 * n2
    col = np.stack([tint[0] * v, tint[1] * v, tint[2] * v], -1) * (1 - 0.14 * pits)[..., None]
    h = 0.5 * n1 + 0.5 * n2 - 0.3 * pits
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.4)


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


def rough_from_gray(r):
    """Pack a single-channel [0,1] roughness array into RGBA float32 for Non-Color image."""
    r = np.clip(r, 0.04, 0.99).astype(np.float32)
    out = np.ones(r.shape + (4,), dtype=np.float32)
    out[..., 0] = r
    out[..., 1] = r
    out[..., 2] = r
    return out


def tex_clapboard_weathered(rng, S=1024, base=(0.56, 0.50, 0.42), courses=10):
    """Lapped horizontal clapboard siding with beveled lap shadows, wood grain, peeling paint & rain streaks."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    row = (yy * courses).astype(np.int32)
    phase = (yy * courses) % 1.0
    lap_grad = 0.86 + 0.14 * phase
    shadow_band = np.where(phase < 0.12, 0.48 + 3.2 * phase, lap_grad)

    # Staggered vertical butt joints per course (long planks, subtle seams)
    butt_x = (xx * 2.0 + ((row * 37) % 11) * 0.13) % 1.0
    butt_seam = butt_x < 0.004
    board_var = ((row * 31 + (butt_x * 2.0).astype(np.int32) * 17) % 9) * 0.012 - 0.045

    grain_warp = fbm(S, rng, 6, 3)
    grain = np.sin((yy * 120.0 + grain_warp * 4.0) * math.pi) * 0.032
    fine = fbm(S, rng, 64, 2)
    weather = fbm(S, rng, 4, 5)
    # Vertical rain-wash streaks
    streak_x = np.repeat(fbm(S, rng, 16, 3)[:1, :], S, axis=0)
    streaks = np.clip((streak_x - 0.48) * 1.6, 0.0, 0.25)

    # Subtle weathered wood exposure where paint thins at board bottoms
    peel_mask = np.clip((weather - 0.56) * 3.2 + (0.18 - phase) * 1.4, 0.0, 1.0) * 0.35

    col = np.zeros((S, S, 3), dtype=np.float32)
    raw_wood = np.array([0.28, 0.22, 0.16])
    for c in range(3):
        painted = base[c] * (1.0 + board_var) * shadow_band * (0.92 + 0.14 * fine + grain)
        painted *= (1.0 - streaks * 0.55)
        col[..., c] = painted * (1.0 - peel_mask) + raw_wood[c] * peel_mask
    col = np.where(butt_seam[..., None], col * 0.76, col)

    h = np.where(butt_seam, 0.1, phase * 0.78 + 0.14 * grain + 0.10 * fine - peel_mask * 0.25)
    rough = 0.72 + 0.18 * peel_mask + 0.10 * (1.0 - fine) + streaks * 0.15
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 4.2), rough_from_gray(rough)


def tex_slate_mansard(rng, S=1024, rows=14, cols=10):
    """Second Empire weathered slate shingles with alternating scalloped/rectangular bands & lichen."""
    yy, xx = np.mgrid[0:S, 0:S]
    ph = S / rows
    pw = S / cols
    row = (yy // ph).astype(np.int32)
    xs = (xx + (row % 2) * (pw * 0.5)) % S
    col_i = (xs // pw).astype(np.int32)
    lx = (xs % pw) / pw
    ly = (yy % ph) / ph

    # Every 3rd row has classic Victorian hexagonal/scalloped bottom edge
    is_scallop = (row % 4) == 2
    cut_edge = np.where(is_scallop, 0.14 * (1.0 - np.abs(lx - 0.5) * 2.0), 0.0)
    seam_y = ly < (0.08 + cut_edge)
    seam_x = (lx < 0.035) | (lx > 0.965)

    tid = (row * 131 + col_i * 53) % (rows * cols * 3)
    rng_lut = rng.random(rows * cols * 3)
    t_var = rng_lut[tid]

    grain = fbm(S, rng, 32, 4)
    moss_n = fbm(S, rng, 6, 4)
    lichen = np.clip((moss_n - 0.62) * 3.8, 0.0, 1.0)

    # Cool blue-charcoal slate with purple/greenish mineral shifts
    base = np.zeros((S, S, 3), dtype=np.float32)
    base[..., 0] = 0.16 + 0.07 * t_var + 0.04 * grain
    base[..., 1] = 0.18 + 0.07 * t_var + 0.04 * grain
    base[..., 2] = 0.21 + 0.08 * t_var + 0.04 * grain
    # Occasional warm rusty slate tile
    warm = (t_var > 0.88)[..., None]
    base = np.where(warm, base * np.array([1.25, 1.05, 0.88]), base)
    # Shadow under overlapping bottom edge
    lap_shade = np.where(ly < (0.20 + cut_edge), 0.55 + 2.2 * np.maximum(0.0, ly - cut_edge), 1.0)
    base *= np.clip(lap_shade, 0.45, 1.0)[..., None]
    # Lichen & moss dusting
    lichen_col = np.array([0.24, 0.30, 0.18])
    base = base * (1.0 - lichen[..., None] * 0.55) + lichen_col * (lichen[..., None] * 0.55)
    base = np.where((seam_y | seam_x)[..., None], base * 0.48, base)

    h = np.where(seam_y | seam_x, 0.1, 0.48 + 0.32 * ly + 0.15 * grain + 0.08 * t_var)
    rough = 0.72 + 0.16 * (1.0 - grain) + 0.14 * lichen
    return np.clip(base, 0, 1).astype(np.float32), normal_from_height(h, 4.8), rough_from_gray(rough)


def tex_fieldstone_weathered(rng, S=1024, rows=10, cols=7):
    """Coursed rough-cut Nova Scotia granite & fieldstone foundation masonry with deep mortar & moss."""
    yy, xx = np.mgrid[0:S, 0:S]
    # Organic warp so courses aren't ruler-straight
    warp_y = (fbm(S, rng, 6, 3) - 0.5) * (S / rows) * 0.28
    warp_x = (fbm(S, rng, 8, 3) - 0.5) * (S / cols) * 0.32
    wy = (yy + warp_y) % S
    wx = (xx + warp_x) % S

    ph = S / rows
    pw = S / cols
    row = (wy // ph).astype(np.int32)
    xs = (wx + (row % 2) * (pw * 0.5)) % S
    col_i = (xs // pw).astype(np.int32)
    lx = (xs % pw)
    ly = (wy % ph)

    d = np.minimum.reduce([lx, pw - lx, ly, ph - ly])
    stone = d > (S * 0.008)
    bevel = _smooth(d, S * 0.008, S * 0.032)

    sid = (row * 97 + col_i * 41) % (rows * cols * 2)
    tint_lut = rng.random(rows * cols * 2)
    st = tint_lut[sid]

    rock = fbm(S, rng, 20, 5)
    fine = fbm(S, rng, 72, 2)
    moss = np.clip((fbm(S, rng, 5, 4) - 0.58) * 3.0, 0.0, 1.0) * (1.0 - 0.65 * bevel)

    col = np.zeros((S, S, 3), dtype=np.float32)
    col[..., 0] = (0.30 + 0.14 * st) * (0.78 + 0.38 * rock) * (0.85 + 0.15 * fine)
    col[..., 1] = (0.29 + 0.13 * st) * (0.78 + 0.38 * rock) * (0.85 + 0.15 * fine)
    col[..., 2] = (0.27 + 0.11 * st) * (0.78 + 0.38 * rock) * (0.85 + 0.15 * fine)
    col *= (0.72 + 0.28 * bevel)[..., None]

    mortar_col = np.array([0.42, 0.40, 0.36]) * (0.82 + 0.26 * fine)[..., None]
    col = np.where(stone[..., None], col, mortar_col)
    moss_col = np.array([0.16, 0.24, 0.12])
    col = col * (1.0 - moss[..., None] * 0.72) + moss_col * (moss[..., None] * 0.72)

    h = np.where(stone, 0.35 + 0.45 * bevel + 0.28 * rock + 0.08 * fine, 0.08 * fine)
    rough = np.where(stone, 0.76 + 0.18 * (1.0 - rock), 0.94) + moss * 0.10
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 5.5), rough_from_gray(rough)


def tex_copper_verdigris(rng, S=512, seams=10):
    """Standing-seam oxidized copper roofing with patina streaks and bronze undertones."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    sx = (xx * seams) % 1.0
    seam_ridge = np.exp(-((sx - 0.5) / 0.06) ** 2)
    patina = fbm(S, rng, 5, 5)
    streak = fbm(S, rng, 18, 3)

    ox = np.clip((patina - 0.32) * 1.7 + 0.25 * streak, 0.0, 1.0)
    bronze = np.array([0.22, 0.16, 0.11])
    verdigris = np.array([0.24, 0.49, 0.42])
    col = bronze * (1.0 - ox[..., None]) + verdigris * ox[..., None]
    col *= (0.88 + 0.20 * seam_ridge + 0.10 * streak)[..., None]

    h = 0.25 * patina + 0.75 * seam_ridge
    rough = 0.45 + 0.36 * ox
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 4.0), rough_from_gray(rough)


def tex_brick_weathered(rng, S=512, rows=14, per=5):
    """Colonial chimney brick with soot darkening, mortar recession, and rough granular clay."""
    col, nrm = tex_brick(rng, S=S, rows=rows, per=per, base=(0.46, 0.20, 0.15), mortar=(0.54, 0.51, 0.46))
    soot = fbm(S, rng, 4, 4)
    col *= (0.76 + 0.30 * soot)[..., None]
    rough = 0.82 + 0.14 * (1.0 - soot)
    return np.clip(col, 0, 1).astype(np.float32), nrm, rough_from_gray(rough)


def tex_wood_painted_trim(rng, S=512, tint=(0.84, 0.81, 0.74)):
    """Aged cream-ivory Victorian trim woodwork with fine brush grain and weathered crevices."""
    grain = fbm(S, rng, 32, 3)
    wear = fbm(S, rng, 5, 4)
    lines = 0.5 + 0.5 * np.sin(np.linspace(0, 1, S, endpoint=False)[:, None] * 120.0 + grain * 4.0)
    col = np.zeros((S, S, 3), dtype=np.float32)
    for c in range(3):
        col[..., c] = tint[c] * (0.90 + 0.10 * wear) * (0.94 + 0.08 * lines)
    h = 0.4 * grain + 0.35 * lines + 0.25 * wear
    rough = 0.58 + 0.24 * (1.0 - wear)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.0), rough_from_gray(rough)


def tex_hardwood_planks(rng, S=512, base=(0.38, 0.24, 0.14), planks=8):
    """Staggered oak hardwood floorboards with tongue-and-groove bevels, rings & worn varnish."""
    yy, xx = np.mgrid[0:S, 0:S]
    ph = S / planks
    row = (yy // ph).astype(np.int32)
    py = (yy % ph) / ph
    px = ((xx / S) * 2.5 + (row % 3) * 0.33) % 1.0
    seam = (py < 0.04) | (px < 0.012)

    pid = (row * 29 + (px * 2.5).astype(np.int32) * 13) % 64
    p_lut = rng.random(64)
    pv = p_lut[pid]

    warp = fbm(S, rng, 4, 4)
    rings = 0.5 + 0.5 * np.sin((py * 10.0 + warp * 5.0) * math.pi)
    fine = fbm(S, rng, 64, 2)
    wear = fbm(S, rng, 3, 4)

    col = np.zeros((S, S, 3), dtype=np.float32)
    for c in range(3):
        col[..., c] = base[c] * (0.78 + 0.38 * pv) * (0.84 + 0.22 * rings) * (0.90 + 0.16 * fine)
    col = np.where(seam[..., None], col * 0.28, col)

    h = np.where(seam, 0.0, 0.45 + 0.30 * rings + 0.20 * fine)
    rough = np.where(seam, 0.90, 0.42 + 0.28 * (1.0 - wear) + 0.10 * rings)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.8), rough_from_gray(rough)


def tex_timber_grain(rng, S=512, base=(0.24, 0.15, 0.09), rough_base=0.46):
    """Continuous-grain milled timber/walnut/mahogany without floorboard joints (for furniture, piano, beams, doors)."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    warp = fbm(S, rng, 4, 4)
    rings = 0.5 + 0.5 * np.sin((yy * 24.0 + warp * 5.0) * math.pi)
    fine = fbm(S, rng, 72, 2)
    patina = fbm(S, rng, 3, 4)
    col = np.zeros((S, S, 3), dtype=np.float32)
    for c in range(3):
        col[..., c] = base[c] * (0.82 + 0.24 * rings) * (0.90 + 0.16 * fine) * (0.88 + 0.18 * patina)
    h = 0.42 * rings + 0.48 * fine + 0.10 * patina
    rough = rough_base + 0.18 * (1.0 - patina) + 0.08 * rings
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.2), rough_from_gray(rough)


def tex_damask_wallpaper(rng, S=512, tint=(0.66, 0.64, 0.57), accent=(0.48, 0.50, 0.46)):
    """Aged Victorian damask wallpaper with subtle diamond motif, water staining & plaster texture."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    u = (xx * 8.0) % 1.0
    v = (yy * 8.0) % 1.0
    d = np.abs(u - 0.5) + np.abs(v - 0.5)
    motif = ((d < 0.34) & (d > 0.22)) | (d < 0.10)
    stripe = (u < 0.08) | (u > 0.92)
    pat = np.where(motif | stripe, 1.0, 0.0)

    stain = np.clip((fbm(S, rng, 3, 4) - 0.48) * 2.1, 0.0, 0.45)
    grain = fbm(S, rng, 40, 2)

    col = np.zeros((S, S, 3), dtype=np.float32)
    for c in range(3):
        col[..., c] = (tint[c] * (1.0 - 0.35 * pat) + accent[c] * (0.35 * pat)) * (0.92 + 0.12 * grain) * (1.0 - stain * 0.35)
    h = 0.25 * pat + 0.5 * grain + 0.25 * stain
    rough = 0.80 + 0.12 * pat + 0.08 * stain
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.0), rough_from_gray(rough)


def tex_persian_rug(rng, S=512, primary=(0.42, 0.14, 0.13), border=(0.18, 0.24, 0.30), gold=(0.66, 0.51, 0.26)):
    """Detailed woven Victorian Persian rug with multi-band borders, central medallion & pile weave."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    dx = np.abs(xx - 0.5)
    dy = np.abs(yy - 0.5)
    m = np.maximum(dx, dy)

    outer_b = (m > 0.40) & (m < 0.48)
    gold_trim = ((m >= 0.385) & (m <= 0.40)) | ((m >= 0.32) & (m <= 0.335))
    medallion = (dx * 1.3 + dy) < 0.20
    med_ring = ((dx * 1.3 + dy) >= 0.20) & ((dx * 1.3 + dy) < 0.23)
    floral = (np.sin(xx * 44.0) * np.sin(yy * 44.0)) > 0.52
    weave = 0.5 + 0.5 * np.sin(xx * 260.0) * np.sin(yy * 260.0)
    wear = fbm(S, rng, 4, 4)

    col = np.zeros((S, S, 3), dtype=np.float32)
    for c in range(3):
        base = primary[c]
        base = np.where(floral & (m < 0.34), base * 0.72 + gold[c] * 0.28, base)
        base = np.where(outer_b, border[c] * np.where(floral, 1.15, 0.85), base)
        base = np.where(gold_trim | med_ring, gold[c], base)
        base = np.where(medallion, border[c] * 0.75 + gold[c] * 0.25, base)
        col[..., c] = base * (0.86 + 0.18 * weave) * (0.84 + 0.24 * wear)

    h = 0.55 * weave + 0.25 * (gold_trim | med_ring).astype(np.float32) + 0.2 * wear
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.2), rough_from_gray(0.92 - 0.08 * wear)


def tex_barber_pole(S=256):
    """Helical red, white, and navy barber pole stripes."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    phase = (xx * 2.0 + yy * 3.0) % 1.0
    col = np.ones((S, S, 3), dtype=np.float32) * np.array([0.92, 0.90, 0.86])
    red = phase < 0.28
    blue = (phase >= 0.50) & (phase < 0.78)
    col = np.where(red[..., None], np.array([0.68, 0.11, 0.11]), col)
    col = np.where(blue[..., None], np.array([0.11, 0.22, 0.46]), col)
    return col.astype(np.float32)


def tex_ellis_canvas(rng, S=256, seed=0):
    """Moody painterly charcoal & oil portrait/landscape canvas for Colony House & Ellis's studio."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    weave = fbm(S, rng, 48, 2)
    brush = fbm(S, rng, 6, 4)
    fine_b = fbm(S, rng, 18, 3)

    if seed % 2 == 0:
        # Moody misty pine forest & colonial silhouette oil painting
        sky = np.array([0.46, 0.43, 0.36]) * (0.75 + 0.45 * brush)[..., None]
        mist = np.exp(-((yy - 0.52) / 0.16) ** 2) * 0.25
        col = sky + mist[..., None]
        ridge_y = 0.46 + 0.10 * np.sin(xx * 9.0 + 0.5) + 0.08 * (brush - 0.5)
        trees = yy < ridge_y
        col = np.where(trees[..., None], np.array([0.13, 0.16, 0.11]) * (0.7 + 0.6 * fine_b)[..., None], col)
        ground = yy < (0.28 + 0.04 * (fine_b - 0.5))
        col = np.where(ground[..., None], np.array([0.20, 0.16, 0.11]) * (0.8 + 0.4 * brush)[..., None], col)
    else:
        # Expressive charcoal & sepia figure study with organic brushwork
        bg = np.array([0.68, 0.61, 0.50]) * (0.85 + 0.25 * brush)[..., None]
        col = bg
        w_n = (brush - 0.5) * 0.10 + (fine_b - 0.5) * 0.04
        head = np.hypot((xx - 0.5 + w_n) * 1.35, yy - 0.68 + w_n * 0.6) < 0.13
        hair = np.hypot((xx - 0.5 + w_n) * 1.15, yy - 0.71 + w_n * 0.5) < 0.16
        body = np.hypot((xx - 0.5 + w_n) * 0.85, yy - 0.28 + w_n) < 0.26
        col = np.where((hair | body)[..., None], np.array([0.16, 0.12, 0.09]) * (0.75 + 0.5 * fine_b)[..., None], col)
        col = np.where(head[..., None], np.array([0.56, 0.48, 0.39]) * (0.85 + 0.3 * brush)[..., None], col)

    col *= (0.90 + 0.14 * weave)[..., None]
    vig = np.clip((np.hypot(xx - 0.5, (yy - 0.5) * 0.85) - 0.32) * 1.5, 0.0, 0.55)
    col *= (1.0 - vig)[..., None]
    return np.clip(col, 0, 1).astype(np.float32)


def tex_victor_drawing(rng, S=256, seed=0):
    """Eerie childlike crayon/pencil sketch on yellowed paper for Victor's attic room."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    paper = fbm(S, rng, 20, 3)
    col = np.ones((S, S, 3), dtype=np.float32) * np.array([0.88, 0.83, 0.72]) * (0.92 + 0.12 * paper)[..., None]
    # Dark twisted tree trunk & branches or talisman spiral depending on seed
    if seed % 2 == 0:
        trunk = (np.abs(xx - 0.5 + 0.04 * np.sin(yy * 12.0)) < 0.05) & (yy < 0.62)
        canopy = np.hypot(xx - 0.5, yy - 0.68) < 0.24
        col = np.where(canopy[..., None], np.array([0.16, 0.24, 0.14]), col)
        col = np.where(trunk[..., None], np.array([0.15, 0.11, 0.08]), col)
    else:
        r = np.hypot(xx - 0.5, yy - 0.5)
        ring = np.abs(r - 0.30) < 0.025
        rays = (np.abs(xx - 0.5) < 0.018) | (np.abs(yy - 0.5) < 0.018)
        col = np.where((ring | rays)[..., None], np.array([0.18, 0.14, 0.12]), col)
    return np.clip(col, 0, 1).astype(np.float32)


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
    'J': ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
    'K': ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    'L': ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    'M': ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    'N': ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    'O': ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    'P': ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    'Q': ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
    'R': ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    'S': ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    'T': ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    'U': ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    'V': ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    'W': ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    'X': ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
    'Y': ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    'Z': ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
    '/': ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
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


def tex_enamel_panel(rng, S=512, base=(0.15, 0.34, 0.39), panels_x=2, panels_y=2):
    """1960s porcelain-enamel slate-teal curtain-wall panels with recessed seams & subtle weathering."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    px = (xx * panels_x) % 1.0
    py = (yy * panels_y) % 1.0
    d = np.minimum(np.minimum(px, 1.0 - px), np.minimum(py, 1.0 - py))
    seam = d < 0.025
    bevel = _smooth(d, 0.025, 0.055)

    weather = fbm(S, rng, 5, 4)
    streak = np.repeat(fbm(S, rng, 18, 3)[:1, :], S, axis=0)
    fine = fbm(S, rng, 48, 2)
    rust_mask = np.clip((weather - 0.66) * 3.5 + (0.06 - d) * 2.5, 0.0, 1.0) * 0.45

    col = np.zeros((S, S, 3), dtype=np.float32)
    rust = np.array([0.28, 0.16, 0.10])
    for c in range(3):
        p_col = base[c] * (0.86 + 0.24 * weather) * (0.94 + 0.12 * fine) * (1.0 - 0.18 * np.clip(streak - 0.4, 0, 1))
        col[..., c] = p_col * (1.0 - rust_mask) + rust[c] * rust_mask
    col *= (0.78 + 0.22 * bevel)[..., None]
    col = np.where(seam[..., None], col * 0.38, col)

    h = np.where(seam, 0.08, 0.55 + 0.30 * bevel + 0.12 * fine)
    rough = np.where(seam, 0.88, 0.42 + 0.28 * (1.0 - weather) + 0.35 * rust_mask)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 3.0), rough_from_gray(rough)


def tex_us_pin_map(rng, S=512):
    """Aged US Traveler Pin Map board for Sheriff Boyd's office wall."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    paper = fbm(S, rng, 16, 3)
    col = np.ones((S, S, 3), dtype=np.float32) * np.array([0.84, 0.80, 0.70]) * (0.92 + 0.12 * paper)[..., None]

    # Ocean / border tint
    ocean = (xx < 0.08) | (xx > 0.92) | (yy < 0.10) | (yy > 0.84)
    col = np.where(ocean[..., None], np.array([0.66, 0.74, 0.76]) * (0.92 + 0.12 * paper)[..., None], col)

    # Stylized contiguous US landmass silhouette
    in_us = (
        (xx > 0.12) & (xx < 0.88) & (yy > 0.20) & (yy < 0.76)
        & ~((xx < 0.28) & (yy < 0.34))
        & ~((xx > 0.78) & (yy < 0.30))
        & ~((xx > 0.50) & (xx < 0.72) & (yy < 0.24))
    )
    land_col = np.array([0.87, 0.81, 0.66]) * (0.90 + 0.16 * fbm(S, rng, 8, 3))[..., None]
    col = np.where(in_us[..., None], land_col, col)

    # State grid & highway lines inside US
    state_line = in_us & (((np.abs((xx * 9.0) % 1.0 - 0.5) > 0.48) | (np.abs((yy * 7.0) % 1.0 - 0.5) > 0.48)))
    col = np.where(state_line[..., None], np.array([0.52, 0.46, 0.36]), col)

    # Header banner
    col[int(S * 0.86):int(S * 0.96), :] = np.array([0.18, 0.25, 0.29])
    draw_text(col, "FROMVILLE TRAVELERS", S // 2, int(S * 0.91), 3, 4, np.array([0.92, 0.89, 0.82]))

    # Colored pin dots & red string markers
    pts = [(0.20, 0.62), (0.34, 0.54), (0.48, 0.45), (0.66, 0.58), (0.78, 0.64), (0.58, 0.36), (0.40, 0.32), (0.74, 0.44)]
    pcols = [np.array([0.82, 0.18, 0.14]), np.array([0.90, 0.72, 0.16]), np.array([0.18, 0.45, 0.82]), np.array([0.16, 0.62, 0.28])]
    for idx, (px, py) in enumerate(pts):
        d_p = np.hypot(xx - px, yy - py)
        col = np.where((d_p < 0.016)[..., None], pcols[idx % len(pcols)], col)
    return np.clip(col, 0, 1).astype(np.float32)


def tex_incident_sign(rng, S=512):
    """Weathered painted timber chalkboard sign reading NIGHTS WITHOUT INCIDENT + chalk 0."""
    grain = fbm(S, rng, 28, 3)
    wear = fbm(S, rng, 4, 4)
    col = np.ones((S, S, 3), dtype=np.float32) * np.array([0.14, 0.15, 0.14]) * (0.85 + 0.25 * grain)[..., None]

    # Cream border & chalk slate box
    yy, xx = np.mgrid[0:S, 0:S]
    border = (xx < 18) | (xx > S - 18) | (yy < 18) | (yy > S - 18)
    col = np.where(border[..., None], np.array([0.74, 0.70, 0.62]) * (0.9 + 0.15 * wear)[..., None], col)

    # Chalk tally lower box
    col[40:230, 140:S - 140] = np.array([0.09, 0.10, 0.09])
    box_rim = ((xx >= 136) & (xx <= S - 136) & (yy >= 36) & (yy <= 234)) & ~((xx >= 144) & (xx <= S - 144) & (yy >= 44) & (yy <= 226))
    col = np.where(box_rim[..., None], np.array([0.65, 0.62, 0.55]), col)

    chalk = np.array([0.86, 0.84, 0.78])
    draw_text(col, "NIGHTS WITHOUT", S // 2, int(S * 0.78), 4, 5, chalk)
    draw_text(col, "INCIDENT", S // 2, int(S * 0.60), 5, 6, chalk)
    # Smooth hand-drawn chalk '0' inside the lower tally slate
    jitter = fbm(S, rng, 24, 2) - 0.5
    r_zero = np.hypot((xx - S * 0.5) / 42.0, (yy - 135.0) / 56.0) + jitter * 0.045
    ring = np.clip(1.0 - np.abs(r_zero - 0.80) / 0.22, 0.0, 1.0) * (0.85 + 0.30 * fbm(S, rng, 48, 2))
    ring_m = np.clip(ring, 0.0, 1.0)[..., None]
    col = col * (1.0 - ring_m) + chalk * ring_m
    return np.clip(col, 0, 1).astype(np.float32)


def tex_tattered_us_flag(rng, S=512):
    """Sun-faded, wind-frayed American flag RGBA texture for preview renders."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    weave = fbm(S, rng, 64, 2)
    dirt = fbm(S, rng, 4, 4)

    stripe = ((yy * 13.0).astype(np.int32) % 2) == 0
    col = np.where(stripe[..., None], np.array([0.58, 0.13, 0.13]), np.array([0.82, 0.79, 0.72]))
    canton = (xx < 0.42) & (yy > 0.46)
    col = np.where(canton[..., None], np.array([0.11, 0.18, 0.34]), col)
    # Stars inside canton
    sx = (xx / 0.42 * 6.0) % 1.0
    sy = ((yy - 0.46) / 0.54 * 5.0) % 1.0
    star = canton & (np.hypot(sx - 0.5, sy - 0.5) < 0.16)
    col = np.where(star[..., None], np.array([0.86, 0.84, 0.78]), col)

    col *= ((0.85 + 0.18 * weave) * (0.80 + 0.25 * dirt))[..., None]

    # Tattered fray along right edge
    tear = fbm(S, rng, 14, 3)
    alpha = np.where(xx > (0.86 + 0.12 * (tear - 0.3)), 0.0, 1.0)
    rgba = np.ones((S, S, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(col, 0, 1)
    rgba[..., 3] = alpha
    return rgba


def tex_school_siding(rng, S=1024, rows=14, cols=6, base=(0.74, 0.72, 0.65)):
    """Weathered peeling institutional schoolhouse clapboard/panel siding (col, nrm, rough)."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]

    ry = (yy * rows) % 1.0
    row_idx = (yy * rows).astype(np.int32)
    rx = ((xx * cols) + (row_idx % 2) * 0.5) % 1.0

    shadow_lip = ry < 0.08
    vert_seam = (rx < 0.014) | (rx > 0.986)
    bevel = np.clip(ry / 0.92, 0.0, 1.0)

    weather = fbm(S, rng, 5, 4)
    peel_n = fbm(S, rng, 12, 4)
    fine = fbm(S, rng, 56, 2)
    streak = np.repeat(fbm(S, rng, 20, 3)[:1, :], S, axis=0)

    peel_mask = np.clip((peel_n - 0.67) * 4.5, 0.0, 1.0) * 0.42
    streak_mask = np.clip((streak - 0.48) * 1.6, 0.0, 1.0) * np.clip(1.0 - yy * 0.75, 0.15, 1.0)

    paint_var = (0.91 + 0.12 * weather) * (0.95 + 0.08 * fine)
    col = np.zeros((S, S, 3), dtype=np.float32)
    bare_wood = np.array([0.55, 0.52, 0.46])
    for c in range(3):
        c_paint = base[c] * paint_var * (0.86 + 0.14 * bevel)
        col[..., c] = c_paint * (1.0 - peel_mask) + bare_wood[c] * peel_mask

    # Weather staining & seam shadows
    col *= (1.0 - 0.22 * streak_mask)[..., None]
    col = np.where(shadow_lip[..., None], col * 0.58, col)
    col = np.where(vert_seam[..., None], col * 0.68, col)

    h = np.where(shadow_lip, 0.12, 0.42 + 0.48 * bevel) - 0.24 * peel_mask + 0.08 * fine
    h = np.where(vert_seam, h * 0.5, h)
    rough = np.where(peel_mask > 0.25, 0.94, 0.74 + 0.16 * (1.0 - weather) + 0.10 * streak_mask)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 3.2), rough_from_gray(rough)


def tex_clinic_sign(rng, line1, line2="", bg=(0.16, 0.20, 0.21), fg=(0.83, 0.86, 0.84), S=512):
    """Weathered painted school/clinic signboard (col, nrm, rough)."""
    W, H = S, S // 2
    yy, xx = np.mgrid[0:H, 0:W]
    grain = fbm(S, rng, 18, 3)[:H, :W]
    wear = fbm(S, rng, 5, 4)[:H, :W]
    grime = np.clip((wear - 0.52) * 1.9, 0.0, 1.0)

    col = np.ones((H, W, 3), dtype=np.float32) * np.array(bg, dtype=np.float32)
    col *= (0.86 + 0.24 * grain)[..., None] * (1.0 - 0.22 * grime)[..., None]

    # Beveled inner trim border
    border = (xx >= 10) & (xx <= W - 10) & (yy >= 8) & (yy <= H - 8) & (
        (xx < 15) | (xx > W - 15) | (yy < 13) | (yy > H - 13)
    )
    fg_arr = np.array(fg, dtype=np.float32)
    col = np.where(border[..., None], fg_arr * 0.72, col)

    if line2:
        draw_text(col, line1, W // 2, int(H * 0.65), 5, 7, fg_arr)
        draw_text(col, line2, W // 2, int(H * 0.34), 5, 7, fg_arr)
    else:
        draw_text(col, line1, W // 2, H // 2, 3, 7, fg_arr)

    h = 0.6 + 0.15 * grain - 0.2 * grime
    rough = 0.68 + 0.22 * grime
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 1.5), rough_from_gray(rough)


def tex_wall_clock(rng, S=256):
    """Analog schoolhouse wall clock dial."""
    yy = np.linspace(-1.0, 1.0, S)[:, None]
    xx = np.linspace(-1.0, 1.0, S)[None, :]
    r = np.hypot(xx, yy)
    ang = np.arctan2(yy, xx)
    col = np.ones((S, S, 3), dtype=np.float32) * np.array([0.85, 0.82, 0.74])
    ink = np.array([0.12, 0.12, 0.12])
    # Outer rim & hour ticks
    col = np.where((r > 0.88)[..., None], ink, col)
    for h in range(12):
        a = h * math.pi / 6.0
        tx, ty = math.cos(a), math.sin(a)
        proj = xx * tx + yy * ty
        perp = np.abs(-xx * ty + yy * tx)
        tick = (proj > 0.72) & (proj < 0.85) & (perp < 0.028)
        col = np.where(tick[..., None], ink, col)
    # Hands (10:10-ish)
    min_hand = (yy > 0.0) & (yy < 0.68) & (np.abs(xx) < 0.022)
    hr_hand = (xx > 0.0) & (xx < 0.48) & (np.abs(yy) < 0.028)
    hub = r < 0.055
    col = np.where((min_hand | hr_hand | hub)[..., None], ink, col)
    return np.clip(col, 0, 1).astype(np.float32)


def tex_exit_sign(rng, S=256):
    """Backlit glowing red institutional EXIT sign face."""
    W, H = S, S // 2
    col = np.ones((H, W, 3), dtype=np.float32) * np.array([0.88, 0.14, 0.10])
    yy, xx = np.mgrid[0:H, 0:W]
    frame = (xx < 8) | (xx > W - 8) | (yy < 8) | (yy > H - 8)
    col = np.where(frame[..., None], np.array([0.22, 0.22, 0.23]), col)
    draw_text(col, "EXIT", W // 2, H // 2, 7, 10, np.array([0.98, 0.95, 0.90]))
    return np.clip(col, 0, 1).astype(np.float32)


def tex_ambulance_livery(rng, S=1024):
    """Weathered T.R.O.Y. AMBULANCE #45 box-body side livery (col, nrm, rough)."""
    W, H = S, S // 2
    yy = np.linspace(0, 1, H, endpoint=False)[:, None]
    xx = np.linspace(0, 1, W, endpoint=False)[None, :]

    dirt = fbm(S, rng, 6, 4)[:H, :W]
    fine = fbm(S, rng, 48, 2)[:H, :W]
    road_spray = np.clip((0.28 - yy) * 4.2, 0.0, 1.0) * (0.45 + 0.55 * dirt)

    col = np.ones((H, W, 3), dtype=np.float32) * np.array([0.87, 0.85, 0.78])
    col *= (0.94 + 0.08 * fine)[..., None]

    # Diagonal swept stripe curving up cleanly toward front hood (u=0 -> rear, u=1 -> front)
    # Wait: keep horizontal stripe + diagonal kick at front/rear symmetric/clear:
    stripe_y = np.where(xx < 0.22, 0.10 + (0.22 - xx) * 1.45, 0.42)
    navy_band = (yy >= stripe_y) & (yy < stripe_y + 0.09)
    red_band = (yy >= stripe_y - 0.055) & (yy < stripe_y - 0.01)
    col = np.where(navy_band[..., None], np.array([0.11, 0.25, 0.44]), col)
    col = np.where(red_band[..., None], np.array([0.66, 0.14, 0.12]), col)

    # Medical cross emblem on rear upper panel
    cx_m, cy_m = 0.62, 0.72
    cross = (
        ((np.abs(xx - cx_m) < 0.018) & (np.abs(yy - cy_m) < 0.10))
        | ((np.abs(xx - cx_m) < 0.055) & (np.abs(yy - cy_m) < 0.036))
    )
    col = np.where(cross[..., None], np.array([0.11, 0.25, 0.44]), col)

    # Compartment door panel grooves
    seam = (
        (np.abs(xx - 0.34) < 0.004)
        | (np.abs(xx - 0.76) < 0.004)
        | ((xx > 0.34) & (xx < 0.76) & (np.abs(yy - 0.06) < 0.006))
    )
    col = np.where(seam[..., None], col * 0.45, col)

    # Crisp lettering in normalized orientation
    navy = np.array([0.12, 0.24, 0.40])
    draw_text(col, "T.R.O.Y.", int(W * 0.30), int(H * 0.78), 6, 8, navy)
    draw_text(col, "AMBULANCE", int(W * 0.42), int(H * 0.60), 6, 8, navy)
    draw_text(col, "45", int(W * 0.88), int(H * 0.22), 7, 10, navy)

    # Road grime near lower rocker panel
    mud = np.array([0.36, 0.31, 0.24])
    col = col * (1.0 - 0.45 * road_spray)[..., None] + mud * (0.45 * road_spray)[..., None]

    h = 0.70 - 0.45 * seam.astype(np.float32) + 0.08 * fine
    rough = 0.36 + 0.42 * road_spray + 0.12 * (1.0 - dirt)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.0), rough_from_gray(rough)


def tex_medical_curtain(rng, S=512):
    """Pleated institutional ivory drape fabric (col, nrm)."""
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    fold = 0.5 + 0.5 * np.sin(xx * math.pi * 24.0)
    weave = fbm(S, rng, 64, 2)
    col = np.ones((S, S, 3), dtype=np.float32) * np.array([0.82, 0.79, 0.71])
    col *= (0.86 + 0.18 * fold)[..., None] * (0.94 + 0.10 * weave)[..., None]
    h = 0.65 * fold + 0.20 * weave
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.5)


def tex_halloween_backdrop(rng, S=512):
    """Black school-stage theater curtain with glowing orange pumpkin & black cat silhouette."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    fold = 0.5 + 0.5 * np.sin(xx * math.pi * 22.0)
    col = np.ones((S, S, 3), dtype=np.float32) * np.array([0.04, 0.04, 0.05]) * (0.75 + 0.35 * fold)[..., None]

    # Large carved orange pumpkin
    pr = np.hypot((xx - 0.52) / 0.19, (yy - 0.46) / 0.22)
    pumpkin = pr < 1.0
    stem = (np.abs(xx - 0.52) < 0.025) & (yy >= 0.66) & (yy < 0.75)
    col = np.where(stem[..., None], np.array([0.18, 0.26, 0.10]), col)
    p_shade = 0.85 + 0.15 * np.cos((xx - 0.52) * 38.0)
    col = np.where(pumpkin[..., None], np.array([0.86, 0.42, 0.08]) * p_shade[..., None], col)

    # Black cat silhouette in front of pumpkin
    cat_body = np.hypot((xx - 0.50) / 0.08, (yy - 0.36) / 0.11) < 1.0
    cat_head = np.hypot((xx - 0.50) / 0.055, (yy - 0.50) / 0.065) < 1.0
    ear_l = (xx > 0.445) & (xx < 0.485) & (yy > 0.54) & (yy < 0.60 - (xx - 0.445) * 1.2)
    ear_r = (xx > 0.515) & (xx < 0.555) & (yy > 0.54) & (yy < 0.60 - (0.555 - xx) * 1.2)
    cat = cat_body | cat_head | ear_l | ear_r
    col = np.where(cat[..., None], np.array([0.03, 0.03, 0.04]), col)
    return np.clip(col, 0, 1).astype(np.float32)


def tex_eye_chart(rng, S=256):
    """Clinical Snellen vision test chart poster for Kristi's Exam Room."""
    paper = fbm(S, rng, 14, 2)
    col = np.ones((S, S, 3), dtype=np.float32) * np.array([0.88, 0.86, 0.80]) * (0.95 + 0.08 * paper)[..., None]
    ink = np.array([0.12, 0.13, 0.14])
    draw_text(col, "E", S // 2, int(S * 0.82), 6, 7, ink)
    draw_text(col, "F P", S // 2, int(S * 0.65), 4, 4, ink)
    draw_text(col, "T O Z", S // 2, int(S * 0.50), 3, 3, ink)
    col[int(S * 0.41):int(S * 0.42), int(S * 0.22):int(S * 0.78)] = np.array([0.16, 0.48, 0.26])
    draw_text(col, "L P E D", S // 2, int(S * 0.32), 2, 2, ink)
    col[int(S * 0.23):int(S * 0.24), int(S * 0.22):int(S * 0.78)] = np.array([0.74, 0.18, 0.16])
    draw_text(col, "P E C F D", S // 2, int(S * 0.14), 2, 2, ink)
    return np.clip(col, 0, 1).astype(np.float32)


def tex_human_face_pbr(
    rng,
    S=1024,
    skin_base=(0.76, 0.56, 0.45),
    lip_tint=(0.55, 0.28, 0.27),
    brow_col=(0.14, 0.10, 0.08),
    age=0.0,
    stubble=0.0,
    grin=0.0,
):
    """UV-aligned craniofacial PBR skin map (col, nrm, rough) with pores, brows, lashes, blush & lips."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    dx = xx - 0.50
    adx = np.abs(dx)

    pores = fbm(S, rng, 110, 2)
    mottle = fbm(S, rng, 10, 3)
    fine = fbm(S, rng, 42, 3)

    col = np.ones((S, S, 3), dtype=np.float32) * np.array(skin_base, dtype=np.float32)
    col *= (0.94 + 0.08 * mottle)[..., None] * (0.96 + 0.06 * fine)[..., None]

    # Subsurface warmth across cheeks, nose tip, chin & ears
    cheek_warm = np.exp(-((adx - 0.082) ** 2 / 0.0022 + (yy - 0.605) ** 2 / 0.0032))
    nose_warm = np.exp(-((dx) ** 2 / 0.00055 + (yy - 0.585) ** 2 / 0.0018))
    ear_warm = np.exp(-((adx - 0.25) ** 2 / 0.0025 + (yy - 0.62) ** 2 / 0.0045))
    warm_mask = np.clip(0.55 * cheek_warm + 0.50 * nose_warm + 0.45 * ear_warm, 0.0, 1.0)
    blush = np.array([min(1.0, skin_base[0] * 1.08 + 0.10), skin_base[1] * 0.80, skin_base[2] * 0.76], dtype=np.float32)
    col = col * (1.0 - 0.42 * warm_mask)[..., None] + blush * (0.42 * warm_mask)[..., None]

    # Orbital shadow & under-eye soft crease around sockets (u=0.5 +- 0.056, v=0.685)
    eye_s = np.exp(-((adx - 0.056) ** 2 / 0.00075 + (yy - 0.682) ** 2 / 0.00085))
    undereye = np.exp(-((adx - 0.056) ** 2 / 0.00060 + (yy - 0.652) ** 2 / 0.00018))
    col *= (1.0 - 0.14 * eye_s - (0.10 + 0.14 * age) * undereye)[..., None]

    # Darkened eyelid lash rim + subtle lower lash line around almond eye apertures
    lash_u = np.exp(-((adx - 0.056) ** 2 / 0.00038 + (yy - 0.700) ** 2 / 0.000055))
    lash_l = np.exp(-((adx - 0.056) ** 2 / 0.00034 + (yy - 0.672) ** 2 / 0.000040))
    lash = np.clip(lash_u + 0.45 * lash_l, 0.0, 1.0)
    lash_col = np.array([brow_col[0] * 0.45, brow_col[1] * 0.45, brow_col[2] * 0.45], dtype=np.float32)
    col = col * (1.0 - 0.72 * lash)[..., None] + lash_col * (0.72 * lash)[..., None]

    # Crisp expressive arched eyebrows (v ~ 0.750)
    brow_y = 0.750 + 0.013 * np.exp(-((adx - 0.062) ** 2 / 0.00045)) - 0.008 * grin * np.exp(-((adx - 0.036) ** 2 / 0.00025))
    brow_mask = np.clip(1.0 - np.abs(yy - brow_y) / 0.014, 0.0, 1.0) * np.clip(1.0 - np.abs(adx - 0.058) / 0.034, 0.0, 1.0)
    brow_mask = np.clip(brow_mask * 1.45, 0.0, 1.0)
    brow_strands = 0.68 + 0.32 * np.clip(fbm(S, rng, 140, 2) * 1.4, 0.0, 1.0)
    bm = np.clip(brow_mask * brow_strands, 0.0, 1.0)[..., None]
    deep_brow = np.array([brow_col[0] * 0.65, brow_col[1] * 0.65, brow_col[2] * 0.65], dtype=np.float32)
    col = col * (1.0 - 0.92 * bm) + deep_brow * (0.92 * bm)

    # Recessed nostril shadows (u=0.5 +- 0.013, v=0.558)
    nostril = np.exp(-((adx - 0.013) ** 2 / 0.000045 + (yy - 0.558) ** 2 / 0.00008))
    col *= (1.0 - 0.68 * nostril)[..., None]

    # Vermilion lips (centered v=0.474, wider on Smiley/creatures with grin)
    mouth_hw = 0.044 + 0.022 * grin
    upper_bow = 0.484 + 0.004 * np.cos(adx / max(0.02, mouth_hw) * math.pi * 2.0)
    lower_bow = 0.464 - 0.003 * np.cos(adx / max(0.02, mouth_hw) * math.pi)
    in_lips = (adx < mouth_hw) & (yy >= lower_bow - 0.011) & (yy <= upper_bow + 0.010)
    lip_soft = np.clip(1.0 - (adx / mouth_hw) ** 2, 0.0, 1.0) * np.clip(1.0 - np.abs(yy - 0.474) / 0.019, 0.0, 1.0)
    lm = np.where(in_lips, lip_soft, lip_soft * 0.4)[..., None]
    col = col * (1.0 - 0.65 * lm) + np.array(lip_tint, dtype=np.float32) * (0.65 * lm)
    mouth_crease = np.exp(-((yy - 0.474) ** 2 / 0.000020)) * (adx < mouth_hw * 1.05)
    col *= (1.0 - 0.42 * mouth_crease)[..., None]

    # Optional male facial stubble along jaw/chin/upper lip
    if stubble > 0.01:
        jaw_mask = np.clip(1.0 - (yy - 0.43) / 0.14, 0.0, 1.0) * np.clip((yy - 0.25) / 0.06, 0.0, 1.0) * (adx < 0.16)
        stache = np.exp(-((yy - 0.515) ** 2 / 0.00030)) * (adx < 0.050)
        sb = np.clip((jaw_mask + stache) * (0.45 + 0.55 * pores) * stubble, 0.0, 0.65)[..., None]
        col *= (1.0 - sb * 0.55)

    # Age lines (crow's feet, nasolabial fold & forehead creases)
    if age > 0.01:
        fold = np.exp(-((adx - (0.022 + (0.58 - yy) * 0.35)) ** 2 / 0.00006)) * (yy > 0.44) * (yy < 0.58)
        fhead = (np.sin(yy * 220.0) ** 8) * (yy > 0.77) * (yy < 0.84) * (adx < 0.09)
        col *= (1.0 - age * np.clip(0.28 * fold + 0.16 * fhead, 0.0, 0.35))[..., None]

    # Micro pore + lip crease height -> normal map & oil/T-zone roughness map
    h = 0.50 + 0.14 * (pores - 0.5) + 0.08 * (mottle - 0.5) - 0.22 * nostril + 0.16 * np.squeeze(bm) + 0.14 * np.squeeze(lm)
    rough = 0.56 - 0.18 * np.squeeze(lm) - 0.08 * nose_warm + 0.10 * np.squeeze(bm) + 0.06 * (pores - 0.5)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.2), rough_from_gray(rough)


def tex_monster_face_pbr(rng, S=1024):
    """Cadaverous veined gray-green desiccated Night Creature face (col, nrm, rough)."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    dx = xx - 0.50
    adx = np.abs(dx)

    parch = fbm(S, rng, 18, 4)
    pores = fbm(S, rng, 120, 2)
    vein_f = fbm(S, rng, 14, 3)
    vein = np.exp(-((np.abs(vein_f - 0.50) / 0.028) ** 2)) * (adx < 0.22) * (yy > 0.30)

    col = np.ones((S, S, 3), dtype=np.float32) * np.array([0.46, 0.50, 0.45])
    col *= (0.82 + 0.32 * parch)[..., None] * (0.94 + 0.10 * pores)[..., None]
    col = col * (1.0 - 0.42 * vein[..., None]) + np.array([0.16, 0.20, 0.22]) * (0.42 * vein[..., None])

    # Deeply blackened gaunt eye sockets & sunken cheeks
    eye_pit = np.exp(-((adx - 0.056) ** 2 / 0.0012 + (yy - 0.685) ** 2 / 0.0014))
    cheek_hollow = np.exp(-((adx - 0.090) ** 2 / 0.0016 + (yy - 0.54) ** 2 / 0.0035))
    col *= (1.0 - 0.58 * eye_pit - 0.28 * cheek_hollow)[..., None]

    # Crimson blood & raw tissue streaking around ripped mouth & chin
    maw_halo = np.exp(-((dx / 0.088) ** 2 + ((yy - 0.455) / 0.052) ** 2))
    drip = np.repeat(fbm(S, rng, 40, 2)[:1, :], S, axis=0)
    blood = np.clip(maw_halo * 1.15 + np.clip(drip - 0.56, 0, 1) * np.clip(0.50 - yy, 0, 1) * 4.5 * (adx < 0.075), 0.0, 0.92)
    blood_col = np.array([0.36, 0.03, 0.03], dtype=np.float32)
    col = col * (1.0 - blood[..., None]) + blood_col * blood[..., None]

    h = 0.52 + 0.24 * (parch - 0.5) + 0.12 * (pores - 0.5) - 0.18 * eye_pit + 0.14 * vein
    rough = np.where(blood > 0.25, 0.24, 0.72 + 0.18 * (1.0 - parch))
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 3.2), rough_from_gray(rough)


def tex_monster_body_pbr(rng, S=512):
    """Cadaverous veined gray-green monster body/hand skin without mouth-blood halo."""
    parch = fbm(S, rng, 16, 4)
    pores = fbm(S, rng, 96, 2)
    vein_f = fbm(S, rng, 14, 3)
    vein = np.exp(-((np.abs(vein_f - 0.50) / 0.032) ** 2))

    col = np.ones((S, S, 3), dtype=np.float32) * np.array([0.46, 0.50, 0.45])
    col *= (0.84 + 0.28 * parch)[..., None] * (0.95 + 0.08 * pores)[..., None]
    col = col * (1.0 - 0.36 * vein[..., None]) + np.array([0.16, 0.20, 0.22]) * (0.36 * vein[..., None])

    h = 0.52 + 0.22 * (parch - 0.5) + 0.10 * (pores - 0.5) + 0.12 * vein
    rough = 0.68 + 0.18 * (1.0 - parch)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.8), rough_from_gray(rough)


def tex_eyeball(rng, S=512, iris_col=(0.24, 0.34, 0.22), monster=False):
    """High-detail human or jaundiced predator eyeball map (iris fibers, limbal ring, sclera veins)."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    rx = xx - 0.50
    ry = yy - 0.50
    r = np.hypot(rx, ry)
    ang = np.arctan2(ry, rx)

    iris_r = 0.215 if not monster else 0.225
    pupil_r = 0.092 if not monster else 0.086

    vein_n = fbm(S, rng, 18, 3)
    sclera_vein = np.exp(-((np.abs(vein_n - 0.50) / 0.025) ** 2)) * np.clip((r - iris_r) * 5.0, 0.0, 1.0)
    sclera_col = np.array([0.88, 0.85, 0.81] if not monster else [0.76, 0.74, 0.34], dtype=np.float32)
    col = np.ones((S, S, 3), dtype=np.float32) * sclera_col
    col *= (1.0 - 0.14 * np.clip(r - iris_r, 0, 0.3))[..., None]
    # Soft upper-eyelid ambient shadow gradient on upper sclera & iris
    lid_shadow = np.clip((ry - 0.08) * 3.2, 0.0, 0.42)
    col *= (1.0 - lid_shadow)[..., None]
    col = col * (1.0 - 0.30 * sclera_vein[..., None]) + np.array([0.62, 0.16, 0.16]) * (0.30 * sclera_vein[..., None])

    # Radial iris fibers + rich collarette ring + dark limbal border
    fibers = 0.78 + 0.34 * np.sin(ang * 48.0 + vein_n * 5.0) * 0.5
    limbus = np.exp(-((r - iris_r) / 0.024) ** 2)
    iris_rgb = np.array([0.85, 0.75, 0.18] if monster else iris_col, dtype=np.float32) * fibers[..., None]
    in_iris = r < iris_r
    col = np.where(in_iris[..., None], iris_rgb, col)
    col = np.where((r < iris_r + 0.016)[..., None], col * (1.0 - 0.62 * limbus)[..., None], col)
    in_pupil = r < pupil_r if not monster else (np.abs(rx) < 0.032) & (np.abs(ry) < 0.135)
    col = np.where(in_pupil[..., None], np.array([0.02, 0.02, 0.025]), col)
    return np.clip(col, 0, 1).astype(np.float32)


def tex_hair_strands(rng, S=512, base=(0.16, 0.12, 0.09)):
    """Soft natural multi-scale combed hair locks (col, nrm, rough) without harsh ribs."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    warp = fbm(S, rng, 10, 3)
    locks = np.sin(xx * math.pi * 36.0 + warp * 4.5) * 0.5 + 0.5
    wisps = fbm(S, rng, 42, 3)
    clump = np.repeat(fbm(S, rng, 14, 3)[:1, :], S, axis=0)
    v = (0.82 + 0.22 * clump) * (0.90 + 0.14 * locks) * (0.93 + 0.10 * wisps)
    col = np.stack([base[0] * v, base[1] * v, base[2] * v], -1)
    h = 0.45 * locks + 0.30 * clump + 0.25 * wisps
    rough = 0.44 + 0.20 * (1.0 - locks)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 1.8), rough_from_gray(rough)


def tex_fabric_weave(rng, S=512, base=(0.28, 0.26, 0.24), wear=0.35):
    """Fine tailored cloth PBR albedo + subtle weave normal + roughness map (moire-free)."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    warp = 0.5 + 0.5 * np.sin(xx * math.pi * 56.0)
    weft = 0.5 + 0.5 * np.sin(yy * math.pi * 56.0)
    weave = 0.5 * (warp + weft)
    fold = fbm(S, rng, 6, 4)
    col = np.zeros((S, S, 3), dtype=np.float32)
    for c in range(3):
        col[..., c] = base[c] * (0.88 + 0.16 * fold) * (0.96 + 0.06 * weave)
    h = 0.30 * weave + 0.50 * fold
    rough = 0.80 + 0.12 * (1.0 - fold) - 0.10 * wear
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 1.1), rough_from_gray(rough)


def tex_car_paint_pbr(rng, S=512, base=(0.92, 0.92, 0.92), dust=0.14):
    """Neutral-base glossy metallic clearcoat paint PBR + subtle micro-flake & road patina."""
    flake = fbm(S, rng, 180, 2)
    peel = fbm(S, rng, 14, 3)
    patina = fbm(S, rng, 8, 4)
    col = np.zeros((S, S, 3), dtype=np.float32)
    dust_w = dust * np.clip(patina - 0.42, 0.0, 0.58)
    for c in range(3):
        v = base[c] * (0.94 + 0.08 * flake) * (0.96 + 0.06 * peel)
        col[..., c] = v * (1.0 - dust_w) + 0.48 * dust_w
    h = 0.50 + 0.08 * (peel - 0.5) + 0.06 * (flake - 0.5)
    rough = 0.22 + 0.14 * patina + 0.12 * dust_w
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 0.65), rough_from_gray(rough)


def tex_tire_tread_pbr(rng, S=512):
    """Molded radial rubber tire tread lugs, sipes & sidewall grain (col, nrm, rough)."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    grain = fbm(S, rng, 140, 2)
    block = np.sin(xx * math.pi * 44.0 + np.abs(yy - 0.5) * 14.0) * 0.5 + 0.5
    rib = (
        np.exp(-((yy - 0.34) / 0.020) ** 2)
        + np.exp(-((yy - 0.50) / 0.018) ** 2)
        + np.exp(-((yy - 0.66) / 0.020) ** 2)
    )
    in_tread = np.clip(1.0 - np.abs(yy - 0.50) / 0.36, 0.0, 1.0)
    lug = np.clip(block * (1.0 - 0.72 * rib) * in_tread, 0.0, 1.0)
    v = 0.095 + 0.025 * lug + 0.018 * (grain - 0.5)
    col = np.stack([v, v * 1.01, v * 1.03], -1)
    h = 0.28 + 0.52 * lug + 0.08 * (grain - 0.5)
    rough = 0.84 + 0.10 * (1.0 - lug) + 0.04 * (grain - 0.5)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 3.0), rough_from_gray(rough)


def tex_vinyl_pleats_pbr(rng, S=512, base=(0.24, 0.22, 0.20)):
    """Classic pleated automotive vinyl & cloth upholstery (col, nrm, rough)."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    pleat = np.abs(np.sin(xx * math.pi * 16.0)) ** 0.55
    stitch = np.exp(-((np.sin(xx * math.pi * 16.0)) / 0.09) ** 2) * (0.5 + 0.5 * np.sin(yy * math.pi * 90.0))
    grain = fbm(S, rng, 110, 2)
    col = np.zeros((S, S, 3), dtype=np.float32)
    for c in range(3):
        col[..., c] = base[c] * (0.76 + 0.30 * pleat) * (0.94 + 0.12 * grain) * (1.0 - 0.25 * stitch)
    h = 0.25 + 0.58 * pleat - 0.18 * stitch + 0.08 * (grain - 0.5)
    rough = 0.68 + 0.18 * (1.0 - pleat)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.2), rough_from_gray(rough)


def tex_dash_gauges(W=512, H=128):
    """Crisp illuminated speedometer, tachometer, auxiliary dials & cassette deck albedo."""
    yy = np.linspace(0, H, H, endpoint=False)[:, None]
    xx = np.linspace(0, W, W, endpoint=False)[None, :]
    col = np.ones((H, W, 3), dtype=np.float32) * np.array([0.075, 0.082, 0.092])

    dials = [(92.0, 64.0, 44.0, -2.25), (206.0, 64.0, 44.0, -2.05),
             (294.0, 46.0, 22.0, -0.70), (350.0, 46.0, 22.0, -1.55)]
    for cx, cy, r, needle_ang in dials:
        dx = xx - cx
        dy = yy - cy
        rad = np.hypot(dx, dy)
        ang = np.arctan2(-dy, dx)
        rim = np.exp(-((rad - r) / 2.2) ** 2)
        face = (rad < r - 1.5)
        col = np.where(face[..., None], np.array([0.04, 0.055, 0.055]), col)
        col += np.array([0.52, 0.56, 0.60]) * rim[..., None]

        ticks = ((rad > r - 11.0) & (rad < r - 3.0) & (np.abs(np.sin(ang * 12.0)) > 0.94) & (ang > -2.45) & (ang < 0.95))
        col = np.where(ticks[..., None], np.array([0.78, 0.94, 0.84]), col)

        ux, uy = math.cos(needle_ang), -math.sin(needle_ang)
        proj = dx * ux + dy * uy
        perp = np.abs(dx * (-uy) + dy * ux)
        needle = (proj >= -4.0) & (proj <= r - 7.0) & (perp < 2.2)
        col = np.where(needle[..., None], np.array([0.96, 0.24, 0.16]), col)
        hub = rad < 5.5
        col = np.where(hub[..., None], np.array([0.62, 0.65, 0.68]), col)

    # Amber odometer bar + classic cassette radio deck on right
    odo = (np.abs(xx - 149.0) < 26.0) & (np.abs(yy - 98.0) < 7.0)
    col = np.where(odo[..., None], np.array([0.16, 0.26, 0.22]), col)
    radio_bezel = (xx > 394.0) & (xx < 496.0) & (yy > 24.0) & (yy < 104.0)
    col = np.where(radio_bezel[..., None], np.array([0.12, 0.13, 0.15]), col)
    lcd = (xx > 408.0) & (xx < 482.0) & (yy > 34.0) & (yy < 54.0)
    col = np.where(lcd[..., None], np.array([0.18, 0.56, 0.34]), col)
    slot = (xx > 408.0) & (xx < 482.0) & (yy > 66.0) & (yy < 80.0)
    col = np.where(slot[..., None], np.array([0.03, 0.03, 0.04]), col)
    return np.clip(col, 0, 1).astype(np.float32)


def tex_headlight_lens_pbr(rng, S=256):
    """Fluted multi-reflector sealed-beam automotive lens (col, nrm, rough)."""
    yy = np.linspace(0, 1, S, endpoint=False)[:, None]
    xx = np.linspace(0, 1, S, endpoint=False)[None, :]
    r = np.hypot(xx - 0.5, yy - 0.5)
    flute_v = 0.5 + 0.5 * np.sin(xx * math.pi * 26.0)
    flute_h = 0.5 + 0.5 * np.sin(yy * math.pi * 18.0)
    ring = 0.5 + 0.5 * np.sin(r * math.pi * 24.0)
    col = np.ones((S, S, 3), dtype=np.float32) * (0.76 + 0.16 * flute_v * ring)[..., None]
    h = 0.45 * flute_v + 0.25 * flute_h + 0.30 * ring
    rough = 0.10 + 0.10 * (1.0 - flute_v)
    return np.clip(col, 0, 1).astype(np.float32), normal_from_height(h, 2.4), rough_from_gray(rough)
# Materials
# ---------------------------------------------------------------------------
class Mats:
    def __init__(self):
        self.m = {}

    def add(self, name, color=(0.8, 0.8, 0.8, 1.0), metallic=0.0, roughness=0.6, img=None, nrm=None,
            rough_img=None, nrm_strength=1.0, emit=None, emit_strength=0.0, alpha=1.0, double=False, emit_img=False):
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
        if rough_img is not None:
            tr = nt.nodes.new('ShaderNodeTexImage')
            tr.image = rough_img
            tr.location = (-420, 20)
            nt.links.new(tr.outputs['Color'], bsdf.inputs['Roughness'])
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

    def lathe(self, profile, segs, cx, cy, cz, mat, uv=1.0, smooth=True, rot=(0, 0, 0)):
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
        self._place(allv, (cx, cy, cz), rot)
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

    def extrude_2d(self, profile_xy, thickness, cx, cy, cz, mat, rot=(0, 0, 0), uv=1.0, smooth=False):
        """Extrude any (even concave!) 2D profile (x, y in three-space) along three Z centered on origin."""
        mid = self._mi(mat)
        n = len(profile_xy)
        tris = tessellate_polygon([[Vector((x, y, 0.0)) for x, y in profile_xy]])
        f_ = [self.bm.verts.new((x, -thickness * 0.5, y)) for x, y in profile_xy]
        b_ = [self.bm.verts.new((x, thickness * 0.5, y)) for x, y in profile_xy]
        for a, b, c in tris:
            try:
                self.bm.faces.new((f_[a], f_[c], f_[b]))
            except ValueError:
                pass
            try:
                self.bm.faces.new((b_[a], b_[b], b_[c]))
            except ValueError:
                pass
        for i in range(n):
            j = (i + 1) % n
            try:
                self.bm.faces.new((f_[i], f_[j], b_[j], b_[i]))
            except ValueError:
                pass
        verts = f_ + b_
        self._place(verts, (cx, cy, cz), rot)
        faces = self._finish_faces(verts, mid, smooth, uv)
        bmesh.ops.recalc_face_normals(self.bm, faces=[f for f in faces if f.is_valid])
        return faces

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
