"""
FROM Series — Hyperrealistic AAA Character & Night Creature Sculpted Kit
Blender 5.3.1 + fromlib.py

Builds `characters_kit.blend` containing modular, ZERO-Roblox, true organic
anatomical meshes for all 23 canonical FROM characters:
  - 11 Human Survivors (Player + Boyd, Donna, Kenny, Tian-Chen, Kristi,
    Jade, Victor, Ellis, Fatima, Father Khatri)
  - 12 Night Creatures (Smiley, Milkman, Jasmine, Cowboy, Grandma, The Nurse,
    The Waitress, The Bride, The Mechanic, The Jock, The Cheerleader, Swing Coat Lady)
  - Transformed True Monster Form (sunken glowing yellow predator eyes,
    desiccated veined gray-green skin, wide-gaping bloody 20-fang horror maw,
    5 elongated bloody fingertip talons)

Every mesh uses smooth continuous subdivided quad/loft topology with
explicit UVs, anatomical sculpting landmarks (brow ridge, deep eye sockets,
upper/lower eyelids, nasal bridge/tip/alae/nostrils, cheekbones, philtrum,
Cupid's bow lips, jawline, sculpted ears, 5-fingered hands, contoured boots).
"""

import os
import sys
import math
import bpy
import bmesh
from mathutils import Vector, Euler
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fromlib as fl


def srgb(r, g, b, a=1.0):
    return (r ** 2.2, g ** 2.2, b ** 2.2, a)


def hex_rgb(h):
    return (((h >> 16) & 0xFF) / 255.0, ((h >> 8) & 0xFF) / 255.0, (h & 0xFF) / 255.0)


def g2(x, y, cx, cy, sx, sy):
    return math.exp(-((x - cx) / sx) ** 2 - ((y - cy) / sy) ** 2)


# ---------------------------------------------------------------------------
# Low-level organic bmesh generators (ALL smooth shaded, zero hard box corners)
# ---------------------------------------------------------------------------
def _make_mesh_obj(col, name, bm, mat=None, origin=(0, 0, 0), per_object_mat=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = fl.t2b(*origin)
    col.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
        if per_object_mat and obj.material_slots:
            obj.material_slots[0].link = 'OBJECT'
            obj.material_slots[0].material = mat
    return obj


def build_loft_mesh(rings, radial_segs=24, cap_bot=True, cap_top=True, uv_scale=(1.0, 1.0), origin=(0, 0, 0)):
    """
    Build a smooth closed organic loft from Three.js cross-section rings:
    Each ring: (y, cx, cz, rx, rz, super_exp=2.0) or custom func(theta)->(x, y, z)
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    ring_verts = []
    nr = len(rings)

    for ri, r in enumerate(rings):
        row = []
        if callable(r):
            for si in range(radial_segs):
                th = (si / radial_segs) * math.pi * 2.0
                px, py, pz = r(th)
                row.append(bm.verts.new(fl.t2b(px - origin[0], py - origin[1], pz - origin[2])))
        else:
            y, cx, cz, rx, rz = r[:5]
            p = r[5] if len(r) > 5 else 2.0
            for si in range(radial_segs):
                th = (si / radial_segs) * math.pi * 2.0
                ct, st = math.cos(th), math.sin(th)
                sx = math.copysign(abs(st) ** (2.0 / p), st)
                sz = math.copysign(abs(ct) ** (2.0 / p), ct)
                px = cx + rx * sx
                pz = cz + rz * sz
                row.append(bm.verts.new(fl.t2b(px - origin[0], y - origin[1], pz - origin[2])))
        ring_verts.append(row)

    for ri in range(nr - 1):
        v0 = ri / max(1, nr - 1) * uv_scale[1]
        v1 = (ri + 1) / max(1, nr - 1) * uv_scale[1]
        r0, r1 = ring_verts[ri], ring_verts[ri + 1]
        for si in range(radial_segs):
            sn = (si + 1) % radial_segs
            u0 = (si / radial_segs) * uv_scale[0]
            u1 = ((si + 1) / radial_segs) * uv_scale[0]
            try:
                f = bm.faces.new([r0[si], r0[sn], r1[sn], r1[si]])
                uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                for lp, uv in zip(f.loops, uvs):
                    lp[uv_layer].uv = uv
            except ValueError:
                pass

    if cap_bot and nr >= 2:
        pts = [v.co for v in ring_verts[0]]
        ctr = sum(pts, Vector((0, 0, 0))) / len(pts)
        vc = bm.verts.new(ctr)
        for si in range(radial_segs):
            sn = (si + 1) % radial_segs
            try:
                f = bm.faces.new([vc, ring_verts[0][sn], ring_verts[0][si]])
                for lp in f.loops:
                    lp[uv_layer].uv = (0.5, 0.0)
            except ValueError:
                pass

    if cap_top and nr >= 2:
        pts = [v.co for v in ring_verts[-1]]
        ctr = sum(pts, Vector((0, 0, 0))) / len(pts)
        vc = bm.verts.new(ctr)
        for si in range(radial_segs):
            sn = (si + 1) % radial_segs
            try:
                f = bm.faces.new([vc, ring_verts[-1][si], ring_verts[-1][sn]])
                for lp in f.loops:
                    lp[uv_layer].uv = (0.5, 1.0)
            except ValueError:
                pass
    return bm


def add_curved_tube_to_bm(bm, uv_layer, pts, radii, radial_segs=10, origin=(0, 0, 0)):
    """Add a smooth contoured 3D finger/collar/strap/hair-lock tube to an existing bmesh."""
    if len(pts) < 2:
        return
    rings = []
    for i, pt in enumerate(pts):
        p = Vector(pt)
        if i == 0:
            tang = (Vector(pts[1]) - p).normalized()
        elif i == len(pts) - 1:
            tang = (p - Vector(pts[-2])).normalized()
        else:
            tang = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
        up = Vector((0, 1, 0)) if abs(tang.y) < 0.92 else Vector((1, 0, 0))
        n1 = tang.cross(up).normalized()
        n2 = tang.cross(n1).normalized()
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        row = []
        for s in range(radial_segs):
            a = (s / radial_segs) * math.pi * 2.0
            vp = p + (n1 * math.cos(a) + n2 * math.sin(a)) * r
            row.append(bm.verts.new(fl.t2b(vp.x - origin[0], vp.y - origin[1], vp.z - origin[2])))
        rings.append(row)

    for i in range(len(rings) - 1):
        for s in range(radial_segs):
            sn = (s + 1) % radial_segs
            try:
                f = bm.faces.new([rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]])
                for lp in f.loops:
                    lp[uv_layer].uv = (s / radial_segs, i / max(1, len(rings) - 1))
            except ValueError:
                pass
    # Rounded end caps
    for idx, rev in ((0, True), (-1, False)):
        c = sum((v.co for v in rings[idx]), Vector((0, 0, 0))) / radial_segs
        d = (rings[idx][0].co - c).normalized()
        # push tip slightly outward
        tip_off = Vector((0, 0, 0))
        if idx == 0:
            tang = (Vector(pts[1]) - Vector(pts[0])).normalized()
            tip_off = Vector(fl.t2b(*(-tang * (radii[0] if isinstance(radii, (list, tuple)) else radii) * 0.65)))
        else:
            tang = (Vector(pts[-1]) - Vector(pts[-2])).normalized()
            tip_off = Vector(fl.t2b(*(tang * (radii[-1] if isinstance(radii, (list, tuple)) else radii) * 0.65)))
        vc = bm.verts.new(c + tip_off)
        for s in range(radial_segs):
            sn = (s + 1) % radial_segs
            verts = [vc, rings[idx][sn], rings[idx][s]] if rev else [vc, rings[idx][s], rings[idx][sn]]
            try:
                f = bm.faces.new(verts)
                for lp in f.loops:
                    lp[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass


# ---------------------------------------------------------------------------
# High-Detail Sculpted Anatomical Head Builder (Craniofacial Landmarks + Ears)
# ---------------------------------------------------------------------------
def build_sculpted_head_mesh(
    col,
    name,
    skin_mat,
    eye_mat,
    tooth_mat,
    maw_mat,
    gender="male",
    age=0.0,
    grin=0.0,
    monster=False,
):
    """
    Build a high-resolution continuous sculpted head+neck mesh (`84 x 58` quad grid
    + sculpted external ears) with UV mapping synchronized 1:1 to `tex_human_face_pbr`
    and `tex_monster_face_pbr`. Also adds separate glossy 3D eyeballs inside
    orbital sockets and sculpted 3D teeth / fangs inside gaping mouths.
    """
    nu = 84
    nv = 56
    y_min = -0.045
    y_max = 0.335

    fem = 1.0 if gender == "female" else 0.0
    mon = 1.0 if monster else 0.0

    # Vertical cross-section envelope of human cranium + mandible + neck (smooth C1 continuous, balanced adult proportions)
    profile_pts = [
        (-0.045, 0.060, 0.058, -0.012, 2.00),  # Neck base flaring into collar
        ( 0.015, 0.052, 0.052, -0.010, 2.00),  # Mid neck
        ( 0.055, 0.051, 0.054, -0.006, 2.00),  # Upper neck / under-jaw
        ( 0.082, 0.052, 0.078,  0.014, 2.04),  # Chin & submental curve
        ( 0.108, 0.064, 0.094,  0.014, 2.08),  # Jawline & mandible corner
        ( 0.138, 0.073, 0.100,  0.012, 2.10),  # Lower cheek & mouth band
        ( 0.172, 0.081, 0.104,  0.008, 2.10),  # Mid cheek & nose base
        ( 0.196, 0.085, 0.105,  0.004, 2.10),  # Cheekbones & ears
        ( 0.222, 0.085, 0.108,  0.002, 2.08),  # Temples & brow line
        ( 0.265, 0.083, 0.107, -0.002, 2.04),  # Forehead
        ( 0.304, 0.066, 0.086, -0.008, 2.02),  # Upper cranium slope
        ( 0.332, 0.003, 0.003, -0.012, 2.00),  # Crown apex
    ]

    def base_profile(yv):
        if yv <= profile_pts[0][0]:
            _, rx, rz, cz, pe = profile_pts[0]
        elif yv >= profile_pts[-1][0]:
            _, rx, rz, cz, pe = profile_pts[-1]
        else:
            rx = rz = cz = pe = 0.0
            for k in range(len(profile_pts) - 1):
                y0, rx0, rz0, cz0, p0 = profile_pts[k]
                y1, rx1, rz1, cz1, p1 = profile_pts[k + 1]
                if y0 <= yv <= y1:
                    t = (yv - y0) / (y1 - y0)
                    s = t * t * (3.0 - 2.0 * t)
                    rx = rx0 + (rx1 - rx0) * s
                    rz = rz0 + (rz1 - rz0) * s
                    cz = cz0 + (cz1 - cz0) * s
                    pe = p0 + (p1 - p0) * s
                    break
        if yv > 0.06 and yv < 0.21:
            t_fem = 1.0 - min(1.0, abs(yv - 0.12) / 0.08)
            rx *= (1.0 - 0.065 * fem * t_fem - 0.055 * mon * t_fem)
        return rx, rz, cz, pe

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    grid = []

    mouth_y0 = 0.128 - 0.010 * mon
    mouth_hw = 0.029 + 0.014 * grin + 0.018 * mon
    mouth_open = 0.009 * grin + 0.029 * mon

    for vi in range(nv):
        t_lin = vi / (nv - 1)
        yv = y_min + t_lin * (y_max - y_min)
        v_uv = (yv + 0.055) / 0.390
        rx, rz, cz, p_exp = base_profile(yv)

        row = []
        for ui in range(nu):
            u_frac = ui / nu
            theta = (u_frac - 0.5) * 2.0 * math.pi  # 0 = dead front +Z
            ct, st = math.cos(theta), math.sin(theta)
            sx = math.copysign(abs(st) ** (2.0 / p_exp), st)
            sz = math.copysign(abs(ct) ** (2.0 / p_exp), ct)

            bx = rx * sx
            bz = cz + rz * sz
            by = yv

            # Sculpt craniofacial anatomy on front/side hemisphere (ct > -0.25)
            front_w = max(0.0, min(1.0, (ct + 0.20) / 0.55))
            if front_w > 0.0:
                ax = abs(bx)
                disp_z = 0.0
                disp_x = 0.0
                disp_y = 0.0

                # 1. Under-chin & Mandibular Jawline (clean natural chin, zero wing flare)
                if 0.055 <= by <= 0.125:
                    chin_t = g2(bx, by, 0.0, 0.088, 0.022, 0.020)
                    disp_z += (0.012 - 0.003 * fem) * chin_t
                    disp_y -= 0.008 * mon * chin_t
                    jaw_ang = g2(ax, by, 0.058, 0.104, 0.018, 0.020)
                    disp_x += (0.004 - 0.003 * fem) * jaw_ang
                    submental = g2(bx, by, 0.0, 0.062, 0.036, 0.012)
                    disp_z -= 0.009 * submental

                # 2. Supraorbital Brow Ridge & Glabella + Temple Hollows
                brow_y = 0.237 + 0.005 * g2(ax, by, 0.042, 0.237, 0.024, 0.016) - 0.005 * mon * g2(ax, by, 0.018, 0.234, 0.016, 0.014)
                brow_ridge = g2(ax, by, 0.033, brow_y, 0.022, 0.009)
                disp_z += (0.010 - 0.003 * fem + 0.006 * mon) * brow_ridge
                glab = g2(bx, by, 0.0, 0.230, 0.011, 0.009)
                disp_z -= (0.004 + 0.004 * mon) * glab
                temple_hollow = g2(ax, by, 0.068, 0.242, 0.016, 0.020)
                disp_x -= (0.004 + 0.005 * mon) * temple_hollow

                # 3. Orbital Eye Sockets, Open Almond Eye Aperture & Sculpted Eyelids
                eye_cx = 0.0335
                eye_cy = 0.212
                socket = g2(ax, by, eye_cx, eye_cy, 0.022, 0.015)
                disp_z -= (0.012 + 0.006 * mon) * socket

                # Carve crisp open almond aperture so full iris + sclera are cleanly visible!
                er2 = ((ax - eye_cx) / 0.0155) ** 2 + ((by - eye_cy) / 0.0072) ** 2
                if er2 < 1.0:
                    disp_z -= 0.024 * (1.0 - er2)

                eyelid_u_y = eye_cy + 0.0085 - 0.0025 * ((ax - eye_cx) / 0.017) ** 2
                eyelid_l_y = eye_cy - 0.0080 + 0.0020 * ((ax - eye_cx) / 0.017) ** 2
                in_eye_x = math.exp(-((ax - eye_cx) / 0.017) ** 2)
                up_lid = in_eye_x * math.exp(-((by - eyelid_u_y) / 0.0036) ** 2)
                lo_lid = in_eye_x * math.exp(-((by - eyelid_l_y) / 0.0034) ** 2)
                disp_z += 0.0085 * (up_lid + 0.85 * lo_lid)
                disp_y += 0.0015 * up_lid - 0.0015 * lo_lid

                # 4. Continuous Sculpted 3D Nose (Bridge, Tip, Wings/Alae & Recessed Nostrils)
                if 0.154 <= by <= 0.228 and ax < 0.036:
                    t_bridge = max(0.0, min(1.0, (0.218 - by) / (0.218 - 0.172)))
                    bridge_w = 0.0085 + 0.0025 * t_bridge - 0.0015 * fem
                    bridge = math.exp(-((bx) / bridge_w) ** 2) * (1.0 - max(0.0, by - 0.218) / 0.010) * max(0.0, 1.0 - max(0.0, 0.168 - by) / 0.012)
                    disp_z += (0.013 + 0.016 * t_bridge) * max(0.0, bridge)

                    # Rounded nasal tip
                    tip = g2(bx, by, 0.0, 0.173, 0.011, 0.010)
                    disp_z += (0.016 - 0.002 * fem) * tip
                    disp_y -= 0.002 * tip

                    # Flared nostril wings (alae)
                    alae = g2(ax, by, 0.0145, 0.168, 0.0065, 0.0065)
                    disp_z += 0.016 * alae
                    disp_x += 0.004 * alae

                    # Dark recessed nostril openings
                    nostril = g2(ax, by, 0.0085, 0.161, 0.0042, 0.0042)
                    disp_z -= 0.013 * nostril
                    disp_y += 0.004 * nostril

                # 5. Zygomatic Cheekbones, Cheek Hollows & Nasolabial Folds
                cheekbone = g2(ax, by, 0.056, 0.184, 0.022, 0.016)
                disp_z += (0.011 + 0.003 * fem + 0.004 * mon) * cheekbone
                disp_x += (0.007 + 0.003 * fem) * cheekbone

                hollow = g2(ax, by, 0.050, 0.142, 0.020, 0.020)
                disp_z -= (0.009 + 0.008 * age + 0.014 * mon) * hollow
                disp_x -= (0.004 + 0.006 * mon) * hollow

                # Nasolabial fold line curving from nostril wing past mouth corner
                if 0.118 <= by <= 0.168:
                    fn_x = 0.016 + (0.168 - by) * 0.42
                    fold = math.exp(-((ax - fn_x) / 0.0045) ** 2)
                    disp_z -= (0.004 + 0.004 * age + 0.005 * grin) * fold

                # 6. Philtrum, Cupid's Bow Upper Lip, Full Lower Lip & Open Mouth/Maw
                philtrum = g2(bx, by, 0.0, 0.152, 0.0045, 0.009)
                disp_z -= 0.004 * philtrum
                phil_ridge = g2(ax, by, 0.0055, 0.152, 0.003, 0.009)
                disp_z += 0.003 * phil_ridge

                if ax < mouth_hw * 1.35 and 0.075 <= by <= 0.168:
                    ux = min(1.0, ax / max(0.02, mouth_hw))
                    smile_curve = (0.012 * grin - 0.002 * mon) * (ux ** 2)
                    y_center = mouth_y0 + smile_curve
                    mouth_x_w = max(0.0, 1.0 - ux ** 2.4)

                    # Distinct upper/lower lip parting when smiling (Smiley) or roaring (Monster)
                    sep = mouth_open * (1.0 - 0.65 * (ux ** 2)) + 0.003
                    y_up = y_center + sep + 0.0025 * math.cos(ux * math.pi * 2.0) * (1.0 - ux)
                    y_lo = y_center - sep - 0.003 * (1.0 - ux)

                    lip_up = mouth_x_w * math.exp(-((by - y_up) / 0.0052) ** 2)
                    lip_lo = mouth_x_w * math.exp(-((by - y_lo) / 0.0058) ** 2)
                    disp_z += (0.013 + 0.003 * fem) * lip_up + (0.012 + 0.003 * fem) * lip_lo

                    # Deep oral mouth cavity recessed cleanly inward behind teeth/fangs
                    if abs(by - y_center) < sep * 1.15 and ux < 0.96:
                        cav_profile = math.cos((by - y_center) / max(0.002, sep * 1.15) * math.pi * 0.5)
                        cav_d = (0.010 + 0.028 * grin + 0.048 * mon) * cav_profile * (1.0 - ux ** 2)
                        disp_z -= cav_d

                    # Corner mouth dimples
                    corner = g2(ax, by, mouth_hw, mouth_y0 + 0.012 * grin, 0.006, 0.006)
                    disp_z -= 0.006 * corner

                    # Labiomental groove under lower lip
                    lm_groove = g2(bx, by, 0.0, y_lo - 0.011, 0.018, 0.005)
                    disp_z -= 0.007 * lm_groove

                bz += front_w * disp_z
                bx += front_w * (math.copysign(disp_x, bx) if abs(bx) > 1e-4 else 0.0)
                by += front_w * disp_y

            v = bm.verts.new(fl.t2b(bx, by, bz))
            row.append((v, u_frac, v_uv))
        grid.append(row)

    # Weld faces cleanly across circumference
    for vi in range(nv - 1):
        for ui in range(nu):
            un = (ui + 1) % nu
            v00, u00, w00 = grid[vi][ui]
            v10, u10, w10 = grid[vi][un]
            v11, u11, w11 = grid[vi + 1][un]
            v01, u01, w01 = grid[vi + 1][ui]
            if un == 0:
                u10, u11 = 1.0, 1.0
            f = bm.faces.new([v00, v10, v11, v01])
            for lp, uv in zip(f.loops, [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]):
                lp[uv_layer].uv = uv

    # Cap crown apex smoothly
    top_row = grid[-1]
    apex = bm.verts.new(fl.t2b(0.0, y_max + 0.003, -0.008))
    for ui in range(nu):
        un = (ui + 1) % nu
        v0, u0, w0 = top_row[ui]
        v1, u1, w1 = top_row[un]
        if un == 0:
            u1 = 1.0
        f = bm.faces.new([v0, v1, apex])
        for lp, uv in zip(f.loops, [(u0, w0), (u1, w1), (0.5 * (u0 + u1), 1.0)]):
            lp[uv_layer].uv = uv

    # Cap neck base cleanly
    bot_row = grid[0]
    nb = bm.verts.new(fl.t2b(0.0, y_min, -0.010))
    for ui in range(nu):
        un = (ui + 1) % nu
        v0, u0, _ = bot_row[ui]
        v1, u1, _ = bot_row[un]
        f = bm.faces.new([v1, v0, nb])
        for lp in f.loops:
            lp[uv_layer].uv = (0.5, 0.0)

    # Sculpted External Ears (helix rim + concha bowl + tragus + earlobe)
    for side in (-1.0, 1.0):
        ex_base = side * (0.088 - 0.004 * fem)
        ey_c, ez_c = 0.194, -0.004
        er_r, er_a = 14, 10
        ear_grid = []
        for ai in range(er_a):
            ta = ai / (er_a - 1)  # 0 inner attach -> 1 outer helix rim
            row_e = []
            for ri in range(er_r):
                ang = (ri / (er_r - 1)) * math.pi * 1.85 - math.pi * 0.55
                ca, sa = math.cos(ang), math.sin(ang)
                # Ear height ~5.2cm, width ~2.4cm, angled slightly backward
                h_ear = sa * 0.026 * ta
                d_ear = -ca * 0.014 * ta - 0.006 * ta
                # Outer helix thickens slightly & curls forward; concha is recessed
                concha = -0.005 * math.exp(-((ta - 0.45) / 0.22) ** 2)
                helix = 0.006 * math.exp(-((ta - 0.85) / 0.18) ** 2)
                px = ex_base + side * (0.006 * ta + concha + helix)
                py = ey_c + h_ear - 0.004 * (1.0 - ta)
                pz = ez_c + d_ear
                v = bm.verts.new(fl.t2b(px, py, pz))
                row_e.append(v)
            ear_grid.append(row_e)
        for ai in range(er_a - 1):
            for ri in range(er_r - 1):
                verts = [ear_grid[ai][ri], ear_grid[ai + 1][ri], ear_grid[ai + 1][ri + 1], ear_grid[ai][ri + 1]]
                if side < 0:
                    verts.reverse()
                try:
                    f = bm.faces.new(verts)
                    for lp in f.loops:
                        lp[uv_layer].uv = (0.75 if side > 0 else 0.25, 0.62)
                except ValueError:
                    pass

    head_obj = _make_mesh_obj(col, name, bm, skin_mat, per_object_mat=True)

    # Child 3D Spherical Eyeballs nested accurately inside open eye apertures
    eye_r = 0.0155
    eye_bm = bmesh.new()
    e_uv = eye_bm.loops.layers.uv.new("UVMap")
    for ex in (-0.0335, 0.0335):
        ey, ez = 0.212, 0.090
        rings_e = 14
        segs_e = 20
        e_rows = []
        for ri in range(rings_e + 1):
            phi = (ri / rings_e) * math.pi  # 0 (+Z cornea pole) .. pi (-Z back)
            sp, cp = math.sin(phi), math.cos(phi)
            row = []
            for si in range(segs_e):
                th = (si / segs_e) * math.pi * 2.0
                lx = sp * math.cos(th)
                ly = sp * math.sin(th)
                lz = cp
                px = ex + eye_r * lx
                py = ey + eye_r * ly
                pz = ez + eye_r * lz
                v = eye_bm.verts.new(fl.t2b(px, py, pz))
                # Orthographic front cornea UV mapped 1:1 to tex_eyeball (iris_r = 0.215)
                if lz >= -0.05:
                    eu = 0.50 + 0.42 * lx
                    ev = 0.50 + 0.42 * ly
                else:
                    eu, ev = 0.06, 0.06
                row.append((v, eu, ev))
            e_rows.append(row)
        for ri in range(rings_e):
            for si in range(segs_e):
                sn = (si + 1) % segs_e
                v00, u00, w00 = e_rows[ri][si]
                v10, u10, w10 = e_rows[ri][sn]
                v11, u11, w11 = e_rows[ri + 1][sn]
                v01, u01, w01 = e_rows[ri + 1][si]
                try:
                    f = eye_bm.faces.new([v00, v01, v11, v10])
                    for lp, uv in zip(f.loops, [(u00, w00), (u01, w01), (u11, w11), (u10, w10)]):
                        lp[e_uv].uv = uv
                except ValueError:
                    pass
    eye_obj = _make_mesh_obj(col, name + "_Eyes", eye_bm, eye_mat, per_object_mat=True)
    eye_obj.parent = head_obj

    # Dental Arches + Strictly Recessed Concave Inner Throat Backing (ZERO protruding box!)
    if grin > 0.1 or monster:
        teeth_bm = bmesh.new()
        t_uv = teeth_bm.loops.layers.uv.new("UVMap")

        # Recessed thin concave dark mouth/throat shell strictly BEHIND dental arch (z = 0.055..0.072)
        maw_bm = bmesh.new()
        m_uv = maw_bm.loops.layers.uv.new("UVMap")
        m_nu, m_nv = 14, 10
        m_grid = []
        z_front = 0.076 if monster else 0.088
        z_back = 0.048 if monster else 0.072
        for vi in range(m_nv):
            tv = (vi / (m_nv - 1)) * 2.0 - 1.0
            row_m = []
            for ui in range(m_nu):
                tu = (ui / (m_nu - 1)) * 2.0 - 1.0
                mx = tu * mouth_hw * 0.88
                my = mouth_y0 + tv * mouth_open * 0.92 * math.sqrt(max(0.05, 1.0 - tu ** 2))
                mz = z_front - (z_front - z_back) * (1.0 - tu ** 2) * (1.0 - tv ** 2 * 0.5)
                v = maw_bm.verts.new(fl.t2b(mx, my, mz))
                row_m.append(v)
            m_grid.append(row_m)
        for vi in range(m_nv - 1):
            for ui in range(m_nu - 1):
                f = maw_bm.faces.new([m_grid[vi][ui], m_grid[vi][ui + 1], m_grid[vi + 1][ui + 1], m_grid[vi + 1][ui]])
                for lp in f.loops:
                    lp[m_uv].uv = (0.5, 0.5)
        maw_obj = _make_mesh_obj(col, name + "_Maw", maw_bm, maw_mat, per_object_mat=True)
        maw_obj.parent = head_obj

        # Sculpted curved dental arch of individual human teeth or razor monster fangs
        if monster:
            n_teeth = 10
            for ti in range(n_teeth):
                frac = (ti / (n_teeth - 1)) * 2.0 - 1.0
                tx = frac * mouth_hw * 0.82
                tz = 0.092 - 0.022 * (frac ** 2)
                up_y = mouth_y0 + mouth_open * (0.85 - 0.30 * (frac ** 2))
                lo_y = mouth_y0 - mouth_open * (0.85 - 0.30 * (frac ** 2))
                flen = 0.020 if ti in (1, 2, 7, 8) else 0.015
                add_curved_tube_to_bm(
                    teeth_bm, t_uv,
                    [(tx, up_y + 0.004, tz), (tx, up_y - flen * 0.6, tz + 0.002), (tx * 0.98, up_y - flen, tz - 0.002)],
                    [0.0036, 0.0022, 0.0005], radial_segs=7,
                )
                add_curved_tube_to_bm(
                    teeth_bm, t_uv,
                    [(tx, lo_y - 0.004, tz), (tx, lo_y + flen * 0.55, tz + 0.002), (tx * 0.98, lo_y + flen * 0.9, tz - 0.002)],
                    [0.0033, 0.0020, 0.0005], radial_segs=7,
                )
        else:
            # Eerie packed upper/lower smile teeth cleanly tucked inside recessed mouth opening
            n_teeth = 10
            for ti in range(n_teeth):
                frac = (ti / (n_teeth - 1)) * 2.0 - 1.0
                tx = frac * mouth_hw * 0.80
                tz = 0.096 - 0.016 * (frac ** 2)
                up_y = mouth_y0 + mouth_open * 0.48 + 0.007 * (frac ** 2)
                add_curved_tube_to_bm(
                    teeth_bm, t_uv,
                    [(tx, up_y + 0.004, tz), (tx, up_y - 0.0055, tz)],
                    [0.0038, 0.0034], radial_segs=8,
                )
                if grin > 0.7:
                    lo_y = mouth_y0 - mouth_open * 0.45 + 0.005 * (frac ** 2)
                    add_curved_tube_to_bm(
                        teeth_bm, t_uv,
                        [(tx, lo_y - 0.0035, tz - 0.002), (tx, lo_y + 0.0045, tz - 0.002)],
                        [0.0034, 0.0030], radial_segs=7,
                    )

        teeth_obj = _make_mesh_obj(col, name + "_Teeth", teeth_bm, tooth_mat, per_object_mat=True)
        teeth_obj.parent = head_obj

    return head_obj


# ---------------------------------------------------------------------------
# Sculpted Organic Hairstyles, Beard & Period Hats (ZERO blocky hair!)
# ---------------------------------------------------------------------------
def build_hair_mesh(col, name, style, hair_mat):
    """Build smooth contoured anatomical hair shells + sleek side/back curtains (ZERO hairline spikes)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    nu, nv = 64, 30

    # Scalp cap covers forehead, temples, crown & nape cleanly without bald poke-through
    if style == "fade":
        y0, y1 = 0.205, 0.344
    else:
        y0, y1 = 0.165, 0.346

    grid = []
    for vi in range(nv):
        tv = vi / (nv - 1)
        yv = y0 + tv * (y1 - y0)
        row = []
        for ui in range(nu):
            u_frac = ui / nu
            theta = (u_frac - 0.5) * 2.0 * math.pi  # 0 = dead front forehead
            ct, st = math.cos(theta), math.sin(theta)
            ax = abs(st)

            # Smooth C2 hairline across forehead -> natural temple -> neat sideburn -> tucked nape
            hairline_y = 0.264 + 0.010 * (ax ** 1.4) - 0.005 * math.cos(theta * 3.0)
            if style in ("part", "scruffy", "fade"):
                hairline_y -= 0.056 * math.exp(-((theta - 0.92 * math.copysign(1.0, st)) / 0.18) ** 2) if ax > 0.3 else 0.0
                if ct < -0.25:
                    hairline_y = y0 + 0.015 * (-ct - 0.25)

            if yv < hairline_y and ct > -0.25:
                t_up = max(0.0, min(1.0, (hairline_y - yv) / 0.10))
                y_eff = yv + (hairline_y - yv) * (0.85 if ct > 0.15 else 0.45 * t_up)
            else:
                y_eff = yv
            edge_taper = min(1.0, max(0.0, (y_eff - hairline_y + 0.006) / 0.018)) if ct > 0.0 else 1.0

            if y_eff < 0.245:
                vol = 0.008 * edge_taper
                rx = (0.090 + vol) * (1.0 - 0.07 * max(0.0, 0.245 - y_eff))
                rz = 0.113 + vol
                cz = -0.002 - 0.010 * (1.0 - max(0.0, y_eff) / 0.245)
            else:
                t_top = min(1.0, (y_eff - 0.245) / (y1 - 0.245))
                rs = math.sqrt(max(0.0002, 1.0 - t_top ** 1.72))
                vol = (0.012 if style in ("part", "long", "bob") else 0.015 if style == "scruffy" else 0.011) * max(0.35, edge_taper)
                rx = (0.090 + vol) * rs
                rz = (0.112 + vol) * rs
                cz = -0.002 - 0.009 * (t_top ** 1.3)

            lock_wave = math.sin(theta * 10.0 + y_eff * 20.0) * (0.0032 if style == "scruffy" else 0.0020) * edge_taper
            part_crest = 0.004 * math.exp(-((theta - 0.35) / 0.28) ** 2) * edge_taper if (style in ("part", "long") and y_eff > 0.26) else 0.0

            px = (rx + lock_wave + part_crest) * st
            pz = cz + (rz + lock_wave + part_crest) * ct
            if 0.80 < ax and -0.20 < ct < 0.35 and y_eff < 0.228:
                px *= 0.89
            v = bm.verts.new(fl.t2b(px, y_eff, pz))
            row.append((v, u_frac * 2.0, tv * 1.5))
        grid.append(row)

    for vi in range(nv - 1):
        for ui in range(nu):
            un = (ui + 1) % nu
            v00, u00, w00 = grid[vi][ui]
            v10, u10, w10 = grid[vi][un]
            v11, u11, w11 = grid[vi + 1][un]
            v01, u01, w01 = grid[vi + 1][ui]
            f = bm.faces.new([v00, v10, v11, v01])
            for lp, uv in zip(f.loops, [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]):
                lp[uv_layer].uv = uv

    # Closed solid volumetric rear hair drape for bob & long styles (wrapped behind ears, ZERO paper fins!)
    if style in ("bob", "long"):
        c_y_bot = 0.075 if style == "bob" else -0.020
        c_nu, c_nv = 24, 12
        # Build closed double-layered curtain loop per ring (outer + inner surface closed smoothly at ends)
        curtain_rings = []
        for vi in range(c_nv):
            tv = vi / (c_nv - 1)
            cy = c_y_bot + tv * (0.245 - c_y_bot)
            taper_len = math.sin(tv * math.pi) ** 0.45 if style == "bob" else (0.75 + 0.25 * math.sin(tv * math.pi))
            flare = 0.010 * (1.0 - tv)
            r_x = 0.076 + flare * 0.5
            r_z = 0.098 + flare
            rings_pts = []
            # Closed loop around angular horseshoe (outer wall 98..262 deg, inner wall 262..98 deg)
            n_arc = c_nu
            for step in range(n_arc * 2):
                if step < n_arc:
                    frac = step / (n_arc - 1)
                    ang = math.radians(98.0 + frac * 164.0)
                    edge_pinch = math.sin(frac * math.pi) ** 0.35
                    thk = 0.011 * edge_pinch * taper_len + 0.003
                else:
                    frac = 1.0 - (step - n_arc) / (n_arc - 1)
                    ang = math.radians(98.0 + frac * 164.0)
                    edge_pinch = math.sin(frac * math.pi) ** 0.35
                    thk = -0.008 * edge_pinch
                st, ct = math.sin(ang), math.cos(ang)
                wob = math.sin(ang * 8.0 + cy * 14.0) * 0.002 * edge_pinch
                px = (r_x + thk + wob) * st
                pz = -0.014 + (r_z + thk + wob) * ct
                rings_pts.append((px, cy, pz, frac))
            curtain_rings.append(rings_pts)

        c_verts = []
        for vi, rpts in enumerate(curtain_rings):
            tv = vi / (c_nv - 1)
            row_c = []
            for px, cy, pz, frac in rpts:
                row_c.append((bm.verts.new(fl.t2b(px, cy, pz)), frac, tv))
            c_verts.append(row_c)
        nr_pts = len(c_verts[0])
        for vi in range(c_nv - 1):
            for ui in range(nr_pts):
                un = (ui + 1) % nr_pts
                v00, u00, w00 = c_verts[vi][ui]
                v10, u10, w10 = c_verts[vi][un]
                v11, u11, w11 = c_verts[vi + 1][un]
                v01, u01, w01 = c_verts[vi + 1][ui]
                try:
                    f = bm.faces.new([v00, v10, v11, v01])
                    for lp, uv in zip(f.loops, [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]):
                        lp[uv_layer].uv = uv
                except ValueError:
                    pass

    # Grandma bun coil on nape
    if style == "bun":
        bun_rings = [
            (0.215, 0.0, -0.128, 0.032, 0.018),
            (0.245, 0.0, -0.145, 0.056, 0.042),
            (0.275, 0.0, -0.142, 0.052, 0.038),
            (0.300, 0.0, -0.125, 0.028, 0.016),
        ]
        bm_bun = build_loft_mesh(bun_rings, radial_segs=18)
        for f in bm_bun.faces:
            verts_copy = [bm.verts.new(v.co) for v in f.verts]
            try:
                nf = bm.faces.new(verts_copy)
                for lp in nf.loops:
                    lp[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
        bm_bun.free()

    return _make_mesh_obj(col, name, bm, hair_mat, per_object_mat=True)


def build_beard_mesh(col, name, hair_mat):
    """Contoured sculpted mustache + jawline beard for Jade Herrera."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    # Curved jaw/chin beard shell hugging lower face
    rings = [
        (0.068, 0.0, 0.072, 0.048, 0.038, 2.1),
        (0.095, 0.0, 0.066, 0.064, 0.054, 2.2),
        (0.118, 0.0, 0.062, 0.074, 0.058, 2.2),
    ]
    bm_b = build_loft_mesh(rings, radial_segs=18)
    for f in bm_b.faces:
        # Keep front arc only
        avg_b_y = sum(v.co.y for v in f.verts) / len(f.verts)  # Blender Y = -ThreeZ
        if avg_b_y < -0.025:  # front +Z
            vc = [bm.verts.new(v.co * Vector((1.02, 1.04, 1.0))) for v in f.verts]
            try:
                nf = bm.faces.new(vc)
                for lp in nf.loops:
                    lp[uv_layer].uv = (0.5, 0.5)
            except ValueError:
                pass
    bm_b.free()
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    return _make_mesh_obj(col, name, bm, hair_mat, per_object_mat=True)


def build_hat_mesh(col, name, hat_type, mat, accent_mat=None):
    """Sculpted period hats (Cowboy, Visor Cap, Nurse Cap w/ Red Cross, Veil, Pillbox)."""
    if hat_type == "cowboy":
        # Snug closed 2-sided curved cowboy felt brim + pinched cattleman crown (seated firmly on forehead/scalp!)
        def brim_ring(r_x, r_z, y_base, dy=0.0):
            def fn(th):
                st, ct = math.sin(th), math.cos(th)
                curl = 0.028 * (abs(st) ** 1.6) - 0.012 * (ct ** 2)
                return r_x * st, y_base + dy + (curl if r_x > 0.13 else 0.0), -0.005 + r_z * ct
            return fn
        bm = build_loft_mesh([
            brim_ring(0.088, 0.106, 0.260, -0.004),
            brim_ring(0.210, 0.230, 0.266, -0.004),
            brim_ring(0.214, 0.234, 0.272,  0.002),
            brim_ring(0.092, 0.110, 0.269,  0.000),
            (0.328, 0.0, -0.005, 0.094, 0.112, 2.1),
            (0.388, 0.0, -0.002, 0.070, 0.102, 2.3),
            (0.392, 0.0, -0.002, 0.040, 0.084, 2.2),
        ], radial_segs=32, cap_bot=False)
        obj = _make_mesh_obj(col, name, bm, mat, per_object_mat=True)
        band_bm = build_loft_mesh([
            (0.270, 0.0, -0.005, 0.098, 0.115, 2.0),
            (0.288, 0.0, -0.005, 0.096, 0.113, 2.0),
        ], radial_segs=28, cap_bot=False, cap_top=False)
        b_obj = _make_mesh_obj(col, name + "_Band", band_bm, accent_mat or mat, per_object_mat=True)
        b_obj.parent = obj
        return obj
    elif hat_type == "cap":
        bm = build_loft_mesh([
            (0.268, 0.0, -0.006, 0.098, 0.116, 2.0),
            (0.312, 0.0, -0.006, 0.095, 0.113, 2.0),
            (0.344, 0.0, -0.008, 0.068, 0.084, 2.0),
        ], radial_segs=24)
        obj = _make_mesh_obj(col, name, bm, mat, per_object_mat=True)
        v_bm = build_loft_mesh([
            (0.268, 0.0, 0.118, 0.084, 0.062, 2.0),
            (0.278, 0.0, 0.118, 0.080, 0.058, 2.0),
        ], radial_segs=16)
        v_obj = _make_mesh_obj(col, name + "_Visor", v_bm, accent_mat or mat, per_object_mat=True)
        v_obj.parent = obj
        return obj
    elif hat_type == "nurse":
        bm = build_loft_mesh([
            (0.318, 0.0, -0.025, 0.095, 0.042, 2.2),
            (0.388, 0.0, -0.030, 0.108, 0.046, 2.2),
        ], radial_segs=18)
        obj = _make_mesh_obj(col, name, bm, mat, per_object_mat=True)
        # Crisp red cross emblem on front
        cr_bm = bmesh.new()
        uv_l = cr_bm.loops.layers.uv.new("UVMap")
        add_curved_tube_to_bm(cr_bm, uv_l, [(0, 0.332, 0.022), (0, 0.376, 0.022)], 0.008, 6)
        add_curved_tube_to_bm(cr_bm, uv_l, [(-0.022, 0.354, 0.022), (0.022, 0.354, 0.022)], 0.008, 6)
        cr_obj = _make_mesh_obj(col, name + "_Cross", cr_bm, accent_mat or mat, per_object_mat=True)
        cr_obj.parent = obj
        return obj
    elif hat_type == "veil":
        # Flowing translucent pleated bridal veil
        bm = build_loft_mesh([
            (-0.18, 0.0, -0.14, 0.22, 0.05, 2.0),
            (0.08, 0.0, -0.12, 0.16, 0.05, 2.0),
            (0.325, 0.0, -0.03, 0.108, 0.115, 2.0),
        ], radial_segs=22, cap_bot=False)
        for v in bm.verts:
            if v.co.y < 0.01:  # keep back arc open behind head
                v.co.y *= 0.2
        return _make_mesh_obj(col, name, bm, mat, per_object_mat=True)
    elif hat_type == "pillbox":
        bm = build_loft_mesh([
            (0.312, 0.0, -0.015, 0.102, 0.110, 2.0),
            (0.375, 0.0, -0.015, 0.094, 0.102, 2.0),
        ], radial_segs=22)
        return _make_mesh_obj(col, name, bm, mat, per_object_mat=True)
    return None


# ---------------------------------------------------------------------------
# Anatomical Organic Body Kit (Contoured Torso, 5-Finger Hand, Claws, Boots)
# ---------------------------------------------------------------------------
def build_anatomical_body_kit(col, mats):
    """Build reusable shared smooth-shaded anatomical body geometry meshes."""
    kit = {}
    default_mat = mats["Mat_CharDefaultCloth"]

    # 1. Sculpted Male & Female Torsos (smooth trapezius-deltoid shoulder curve, ZERO blocky shelves!)
    def make_torso(tname, fem=False):
        rings = [
            (0.00, 0.0, 0.00, 0.148, 0.102, 2.15),
            (0.11, 0.0, 0.00, 0.136 if fem else 0.152, 0.095 if fem else 0.105, 2.10),
            (0.24, 0.0, 0.01, 0.158 if fem else 0.174, 0.116 if fem else 0.114, 2.10),
            (0.37, 0.0, 0.006, 0.162 if fem else 0.180, 0.108 if fem else 0.114, 2.08),
            (0.425, 0.0, 0.002, 0.148 if fem else 0.166, 0.094 if fem else 0.098, 2.05),
            (0.47, 0.0, 0.00, 0.114 if fem else 0.128, 0.076 if fem else 0.080, 2.02),
            (0.51, 0.0, 0.00, 0.064, 0.062, 2.0),
        ]
        bm = build_loft_mesh(rings, radial_segs=28, uv_scale=(2.0, 2.0))
        return _make_mesh_obj(col, tname, bm, default_mat, per_object_mat=True)

    kit["Torso_Male"] = make_torso("CharKit_Torso_Male", fem=False)
    kit["Torso_Female"] = make_torso("CharKit_Torso_Female", fem=True)

    # 2. Tailored Jacket Lapels + Clean V-Placket Shirt Front (zero bottom protrusion!)
    bm_lap = bmesh.new()
    uv_l = bm_lap.loops.layers.uv.new("UVMap")
    for s in (-1.0, 1.0):
        lap_pts = [
            (0.245, s * 0.008, 0.114, s * 0.024, 0.114),
            (0.335, s * 0.022, 0.117, s * 0.064, 0.112),
            (0.420, s * 0.034, 0.100, s * 0.068, 0.094),
            (0.488, s * 0.040, 0.064, s * 0.058, 0.058),
        ]
        rows_l = []
        for ly, x_in, z_in, x_out, z_out in lap_pts:
            v0 = bm_lap.verts.new(fl.t2b(x_in, ly, z_in))
            v1 = bm_lap.verts.new(fl.t2b(x_out, ly, z_out))
            v2 = bm_lap.verts.new(fl.t2b(x_out, ly, z_out + 0.007))
            v3 = bm_lap.verts.new(fl.t2b(x_in, ly, z_in + 0.007))
            rows_l.append((v0, v1, v2, v3))
        for k in range(len(rows_l) - 1):
            a0, a1, a2, a3 = rows_l[k]
            b0, b1, b2, b3 = rows_l[k + 1]
            for quad in ([a3, a2, b2, b3], [a1, a2, b2, b1], [a0, a3, b3, b0]):
                if s < 0:
                    quad = list(reversed(quad))
                try:
                    f = bm_lap.faces.new(quad)
                    for lp in f.loops:
                        lp[uv_l].uv = (0.5, 0.5)
                except ValueError:
                    pass
    kit["JacketLapels"] = _make_mesh_obj(col, "CharKit_JacketLapels", bm_lap, default_mat, per_object_mat=True)

    kit["ShirtFront"] = _make_mesh_obj(col, "CharKit_ShirtFront", build_loft_mesh([
        (0.252, 0.0, 0.088, 0.002, 0.004, 2.0),
        (0.335, 0.0, 0.098, 0.026, 0.022, 2.0),
        (0.415, 0.0, 0.084, 0.044, 0.032, 2.0),
        (0.485, 0.0, 0.018, 0.058, 0.056, 2.0),
        (0.506, 0.0, 0.002, 0.062, 0.060, 2.0),
    ], radial_segs=16), mats["Mat_CharWhiteCloth"], per_object_mat=True)

    # 3. Sculpted Pelvis + Fitted Belt + Pleated Skirt
    kit["Pelvis"] = _make_mesh_obj(col, "CharKit_Pelvis", build_loft_mesh([
        (-0.08, 0.0, 0.0, 0.158, 0.104, 2.15),
        (0.00, 0.0, 0.0, 0.164, 0.110, 2.15),
        (0.09, 0.0, 0.0, 0.152, 0.102, 2.15),
    ], radial_segs=24), default_mat, per_object_mat=True)

    kit["Belt"] = _make_mesh_obj(col, "CharKit_Belt", build_loft_mesh([
        (0.054, 0.0, 0.0, 0.155, 0.105, 2.15),
        (0.086, 0.0, 0.0, 0.154, 0.104, 2.15),
    ], radial_segs=24), mats["Mat_CharBelt"], per_object_mat=True)

    def skirt_ring(y, r_base, amp):
        def fn(th):
            r = r_base + amp * math.sin(th * 20.0)
            return r * math.sin(th), y, r * math.cos(th) * 0.85
        return fn
    kit["Skirt"] = _make_mesh_obj(col, "CharKit_Skirt", build_loft_mesh([
        skirt_ring(-0.56, 0.29, 0.016),
        skirt_ring(-0.34, 0.23, 0.011),
        skirt_ring(-0.14, 0.18, 0.006),
        skirt_ring(0.04, 0.154, 0.002),
    ], radial_segs=48, cap_bot=False), default_mat, per_object_mat=True)

    # 4. Contoured Upper Arm with Hemispherical Deltoid Shoulder Dome (ZERO flat peg cap!)
    kit["UpperArm"] = _make_mesh_obj(col, "CharKit_UpperArm", build_loft_mesh([
        (-0.265, 0.0, 0.0, 0.041, 0.041, 2.0),
        (-0.150, 0.0, 0.002, 0.049, 0.048, 2.0),
        (-0.045, 0.0, 0.0, 0.055, 0.054, 2.0),
        ( 0.000, 0.0, 0.0, 0.056, 0.055, 2.0),
        ( 0.028, 0.0, 0.0, 0.047, 0.046, 2.0),
        ( 0.048, 0.0, 0.0, 0.028, 0.028, 2.0),
        ( 0.056, 0.0, 0.0, 0.004, 0.004, 2.0),
    ], radial_segs=18), default_mat, per_object_mat=True)

    # 5. Contoured Forearm with Hemispherical Elbow Ball
    kit["Forearm"] = _make_mesh_obj(col, "CharKit_Forearm", build_loft_mesh([
        (-0.255, 0.0, 0.0, 0.034, 0.031, 2.0),
        (-0.220, 0.0, 0.0, 0.039, 0.036, 2.0),
        (-0.100, 0.0, 0.0, 0.045, 0.043, 2.0),
        ( 0.000, 0.0, 0.0, 0.042, 0.041, 2.0),
        ( 0.022, 0.0, 0.0, 0.032, 0.031, 2.0),
        ( 0.036, 0.0, 0.0, 0.005, 0.005, 2.0),
    ], radial_segs=16), default_mat, per_object_mat=True)

    # 6. Anatomical 5-Fingered Hand (contoured palm + 4 curved fingers + opposable thumb!)
    def make_hand_and_claws(hname, with_claws=False):
        bm_h = bmesh.new()
        uv_h = bm_h.loops.layers.uv.new("UVMap")
        # Sculpted palm body
        bm_palm = build_loft_mesh([
            (-0.335, 0.0, 0.008, 0.017, 0.036, 2.2),
            (-0.295, 0.0, 0.004, 0.020, 0.040, 2.2),
            (-0.250, 0.0, 0.000, 0.024, 0.030, 2.0),
        ], radial_segs=16)
        for f in bm_palm.faces:
            verts_c = [bm_h.verts.new(v.co) for v in f.verts]
            try:
                nf = bm_h.faces.new(verts_c)
                for lp in nf.loops:
                    lp[uv_h].uv = (0.5, 0.5)
            except ValueError:
                pass
        bm_palm.free()

        # 4 articulated naturally curved fingers + thumb
        fingers = [
            ("index",  0.028, 0.068, 0.0085),
            ("middle", 0.010, 0.075, 0.0088),
            ("ring",  -0.010, 0.069, 0.0082),
            ("pinky", -0.028, 0.056, 0.0072),
        ]
        if not with_claws:
            for _, fz, flen, fr in fingers:
                add_curved_tube_to_bm(bm_h, uv_h, [
                    (0.0, -0.330, fz),
                    (0.005, -0.330 - flen * 0.55, fz),
                    (0.012, -0.330 - flen, fz),
                ], [fr, fr * 0.85, fr * 0.65], radial_segs=8)
            add_curved_tube_to_bm(bm_h, uv_h, [
                (0.008, -0.285, 0.034), (0.016, -0.315, 0.048), (0.020, -0.342, 0.050),
            ], [0.0105, 0.009, 0.0075], radial_segs=8)
        else:
            # 5 Long curved blood-soaked talons extending from fingertips
            for _, fz, flen, fr in fingers:
                tip_y = -0.330 - flen
                add_curved_tube_to_bm(bm_h, uv_h, [
                    (0.010, tip_y + 0.006, fz),
                    (0.020, tip_y - 0.045, fz),
                    (0.030, tip_y - 0.088, fz),
                ], [fr * 0.72, fr * 0.42, 0.0012], radial_segs=7)
            add_curved_tube_to_bm(bm_h, uv_h, [
                (0.020, -0.338, 0.050), (0.028, -0.375, 0.056), (0.034, -0.410, 0.052),
            ], [0.007, 0.004, 0.0012], radial_segs=7)
            bmesh.ops.remove_doubles(bm_h, verts=bm_h.verts, dist=0.0005)
            # Clear palm if claws-only mesh so talons overlay neatly
        bmesh.ops.remove_doubles(bm_h, verts=bm_h.verts, dist=0.0005)
        return _make_mesh_obj(col, hname, bm_h, mats["Mat_CharBlood"] if with_claws else mats["Mat_CharDefaultSkin"], per_object_mat=True)

    kit["Hand"] = make_hand_and_claws("CharKit_Hand", with_claws=False)

    # Separate clean Claws-only overlay mesh for Night Creatures
    bm_cl = bmesh.new()
    uv_cl = bm_cl.loops.layers.uv.new("UVMap")
    for fz, flen, fr in [(0.028, 0.068, 0.0085), (0.010, 0.075, 0.0088), (-0.010, 0.069, 0.0082), (-0.028, 0.056, 0.0072)]:
        tip_y = -0.330 - flen
        add_curved_tube_to_bm(bm_cl, uv_cl, [
            (0.010, tip_y + 0.005, fz), (0.020, tip_y - 0.048, fz), (0.032, tip_y - 0.095, fz),
        ], [fr * 0.72, fr * 0.38, 0.0010], radial_segs=7)
    add_curved_tube_to_bm(bm_cl, uv_cl, [
        (0.020, -0.340, 0.050), (0.028, -0.378, 0.054), (0.034, -0.412, 0.050),
    ], [0.007, 0.0038, 0.0010], radial_segs=7)
    kit["Claws"] = _make_mesh_obj(col, "CharKit_MonsterClaws", bm_cl, mats["Mat_CharBlood"], per_object_mat=True)

    # 7. Contoured Thigh & Calf with smooth rounded hip & knee caps
    kit["Thigh"] = _make_mesh_obj(col, "CharKit_Thigh", build_loft_mesh([
        (-0.425, 0.0, 0.0, 0.055, 0.055, 2.0),
        (-0.220, 0.0, 0.004, 0.068, 0.068, 2.0),
        (-0.040, 0.0, 0.0, 0.075, 0.075, 2.0),
        ( 0.000, 0.0, 0.0, 0.072, 0.072, 2.0),
        ( 0.042, 0.0, 0.0, 0.050, 0.050, 2.0),
    ], radial_segs=18), default_mat, per_object_mat=True)

    kit["Calf"] = _make_mesh_obj(col, "CharKit_Calf", build_loft_mesh([
        (-0.37, 0.0, 0.0, 0.042, 0.044, 2.0),
        (-0.22, 0.0, -0.005, 0.054, 0.056, 2.0),
        (-0.10, 0.0, -0.006, 0.058, 0.060, 2.0),
        ( 0.00, 0.0, 0.0, 0.054, 0.054, 2.0),
        ( 0.025, 0.0, 0.0, 0.036, 0.036, 2.0),
    ], radial_segs=18), default_mat, per_object_mat=True)

    # 8. Contoured Leather Boot / Dress Shoe (curved vamp, rounded toe box, ankle collar, sole)
    kit["Boot"] = _make_mesh_obj(col, "CharKit_Boot", build_loft_mesh([
        (-0.445, 0.0, 0.042, 0.058, 0.118, 2.3),
        (-0.415, 0.0, 0.044, 0.056, 0.115, 2.2),
        (-0.375, 0.0, 0.025, 0.052, 0.095, 2.1),
        (-0.325, 0.0, -0.002, 0.048, 0.052, 2.0),
    ], radial_segs=20), mats["Mat_CharBoot"], per_object_mat=True)

    # 9. Sculpted Accessories (Continuous Draped Stethoscope on top of collar/chest, Apron, Backpack, Tie, Badge)
    bm_st = bmesh.new()
    uv_st = bm_st.loops.layers.uv.new("UVMap")
    add_curved_tube_to_bm(bm_st, uv_st, [
        (-0.072, 0.275, 0.132), (-0.078, 0.365, 0.130), (-0.074, 0.438, 0.106),
        (-0.064, 0.488, 0.048), (-0.046, 0.510, -0.046), (0.0, 0.515, -0.075),
        (0.046, 0.510, -0.046), (0.064, 0.488, 0.048), (0.074, 0.438, 0.106),
        (0.078, 0.365, 0.130), (0.072, 0.252, 0.136),
    ], 0.0055, radial_segs=8)
    # Diaphragm chestpiece resting on left upper chest + binaural ear tip at right end
    add_curved_tube_to_bm(bm_st, uv_st, [(0.072, 0.246, 0.130), (0.072, 0.246, 0.146)], 0.018, radial_segs=12)
    add_curved_tube_to_bm(bm_st, uv_st, [(-0.072, 0.275, 0.132), (-0.068, 0.252, 0.136)], 0.009, radial_segs=8)
    kit["Stethoscope"] = _make_mesh_obj(col, "CharKit_Stethoscope", bm_st, mats["Mat_CharDarkMetal"], per_object_mat=True)

    kit["Apron"] = _make_mesh_obj(col, "CharKit_Apron", build_loft_mesh([
        (-0.22, 0.0, 0.085, 0.155, 0.042, 2.3),
        (0.08, 0.0, 0.092, 0.152, 0.040, 2.3),
        (0.32, 0.0, 0.105, 0.108, 0.026, 2.2),
    ], radial_segs=20), mats["Mat_CharWhiteCloth"], per_object_mat=True)

    kit["Backpack"] = _make_mesh_obj(col, "CharKit_Backpack", build_loft_mesh([
        (0.08, 0.0, -0.175, 0.132, 0.068, 2.4),
        (0.24, 0.0, -0.185, 0.138, 0.074, 2.4),
        (0.41, 0.0, -0.172, 0.124, 0.062, 2.3),
    ], radial_segs=22), default_mat, per_object_mat=True)

    kit["Tie"] = _make_mesh_obj(col, "CharKit_Tie", build_loft_mesh([
        (0.255, 0.0, 0.120, 0.017, 0.006, 2.0),
        (0.360, 0.0, 0.120, 0.014, 0.006, 2.0),
        (0.468, 0.0, 0.106, 0.017, 0.008, 2.0),
    ], radial_segs=10), default_mat, per_object_mat=True)

    bm_bg = bmesh.new()
    uv_bg = bm_bg.loops.layers.uv.new("UVMap")
    add_curved_tube_to_bm(bm_bg, uv_bg, [(-0.098, 0.355, 0.124), (-0.098, 0.355, 0.138)], 0.024, radial_segs=6)
    kit["Badge"] = _make_mesh_obj(col, "CharKit_Badge", bm_bg, mats["Mat_CharGold"], per_object_mat=True)

    return kit


# ---------------------------------------------------------------------------
# Full 23-Character Canonical Roster Definitions
# ---------------------------------------------------------------------------
SURVIVOR_ROSTER = [
    {"name": "Player Survivor", "gender": "male",   "skin": 0xd8a98a, "top": 0x3b4942, "bottom": 0x263445, "hair": 0x241c16, "hstyle": "scruffy", "backpack": 0x4b4336, "stubble": 0.45, "jacket": True},
    {"name": "Boyd Stevens",    "gender": "male",   "skin": 0x6f4b35, "top": 0x9c8c6c, "bottom": 0x2c323b, "hair": 0x1a1816, "hstyle": "fade",    "badge": 0xd9b84a, "stubble": 0.70, "age": 0.35, "jacket": True},
    {"name": "Donna Raines",    "gender": "female", "skin": 0xd8b59e, "top": 0x7c2e28, "bottom": 0x2c3b4c, "hair": 0x8d7968, "hstyle": "part",    "age": 0.55},
    {"name": "Kenny Liu",       "gender": "male",   "skin": 0xd7b394, "top": 0x2d3a4b, "bottom": 0x222730, "hair": 0x161618, "hstyle": "part",    "badge": 0xcfd6de, "jacket": True},
    {"name": "Tian-Chen Liu",   "gender": "female", "skin": 0xd6b090, "top": 0x6b5b4e, "bottom": 0x2b2b30, "hair": 0x1f1d1b, "hstyle": "bob",     "apron": 0xe6e2d8, "age": 0.45},
    {"name": "Kristi Miller",   "gender": "female", "skin": 0xdcb8a2, "top": 0x2c6e78, "bottom": 0x265b63, "hair": 0x2a1f1a, "hstyle": "bob",     "steth": True},
    {"name": "Jade Herrera",    "gender": "male",   "skin": 0xd4ae92, "top": 0x3b4450, "bottom": 0x262a30, "hair": 0x1c1816, "hstyle": "scruffy", "beard": True, "stubble": 0.75, "jacket": True},
    {"name": "Victor",          "gender": "male",   "skin": 0xd9b8a4, "top": 0xa27e3a, "bottom": 0x3a3734, "hair": 0x5c554f, "hstyle": "part",    "backpack": 0x5b3b24, "age": 0.75, "jacket": True},
    {"name": "Ellis Stevens",   "gender": "male",   "skin": 0x7a543c, "top": 0x4d5b44, "bottom": 0x2a3644, "hair": 0x1a1614, "hstyle": "fade",    "stubble": 0.55},
    {"name": "Fatima Hassan",   "gender": "female", "skin": 0xb68668, "top": 0x994a3c, "bottom": 0x353c48, "hair": 0x1e1714, "hstyle": "long"},
    {"name": "Father Khatri",   "gender": "male",   "skin": 0xb8896c, "top": 0x1e1f22, "bottom": 0x191a1d, "hair": 0x1a1816, "hstyle": "part",    "stubble": 0.35, "age": 0.30, "priest": True, "jacket": True},
]

CREATURE_ROSTER = [
    {"name": "Smiley",          "gender": "male",   "skin": 0xdcbcae, "top": 0x3b3028, "bottom": 0x2c2b29, "hair": 0x2a2018, "hstyle": "part",    "tie": 0x5c2424, "grin": 1.0, "jacket": True},
    {"name": "Milkman",         "gender": "male",   "skin": 0xd7c1b2, "top": 0xe2e2dc, "bottom": 0xdadbd4, "hair": 0x2c241d, "hstyle": "fade",    "hat": "cap", "tie": 0x181a1c, "grin": 0.75, "jacket": True},
    {"name": "Jasmine",         "gender": "female", "skin": 0xdfc4b5, "top": 0xd6cdb8, "bottom": 0x456078, "hair": 0x3a261a, "hstyle": "long",    "skirt": True, "grin": 0.85},
    {"name": "Cowboy",          "gender": "male",   "skin": 0xcfa991, "top": 0x5c3e26, "bottom": 0x2c3c52, "hair": 0x2e2218, "hstyle": "fade",    "hat": "cowboy", "tie": 0x992822, "grin": 0.75, "jacket": True},
    {"name": "Grandma",         "gender": "female", "skin": 0xd7c2b6, "top": 0x76747a, "bottom": 0x3d3b42, "hair": 0xcfd1d2, "hstyle": "bun",     "skirt": True, "age": 0.85, "grin": 0.80},
    {"name": "The Nurse",       "gender": "female", "skin": 0xddc3b4, "top": 0xe6e6e0, "bottom": 0xe0e0da, "hair": 0x4a3424, "hstyle": "bob",     "hat": "nurse", "skirt": True, "grin": 0.80},
    {"name": "The Waitress",    "gender": "female", "skin": 0xdac1b2, "top": 0xc99ca4, "bottom": 0xc2929a, "hair": 0x5a4228, "hstyle": "long",    "skirt": True, "grin": 0.80},
    {"name": "The Bride",       "gender": "female", "skin": 0xe1c8bc, "top": 0xe8e4d8, "bottom": 0xe2ded0, "hair": 0x281e18, "hstyle": "long",    "hat": "veil", "skirt": True, "grin": 0.85},
    {"name": "The Mechanic",    "gender": "male",   "skin": 0xcfb09c, "top": 0x283442, "bottom": 0x222c38, "hair": 0x241d18, "hstyle": "fade",    "hat": "cap", "stubble": 0.45, "grin": 0.75},
    {"name": "The Jock",        "gender": "male",   "skin": 0xd8bca8, "top": 0x6b2228, "bottom": 0x2b3b4e, "hair": 0x3b2c1e, "hstyle": "part",    "grin": 0.80, "jacket": True},
    {"name": "The Cheerleader", "gender": "female", "skin": 0xdec4b4, "top": 0x9c2828, "bottom": 0x8a2222, "hair": 0x6b4e2e, "hstyle": "long",    "skirt": True, "grin": 0.85},
    {"name": "Swing Coat Lady", "gender": "female", "skin": 0xdac0b2, "top": 0x59262e, "bottom": 0x362426, "hair": 0x33241c, "hstyle": "bob",     "hat": "pillbox", "skirt": True, "grin": 0.80},
]


def render_character_previews(
    preview_dir="/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535",
    batch=1,
):
    """Render batches of 2 studio preview PNGs each (stays well under 3m MCP timeout)."""
    sc = bpy.context.scene
    cam_obj = bpy.data.objects.get("PreviewCam")
    cam_data = cam_obj.data if cam_obj else None
    if not cam_obj:
        return

    def rv(fname, eye_t, target_t, lens=50.0):
        eye_b = fl.t2b(*eye_t)
        tgt_b = fl.t2b(*target_t)
        cam_obj.location = eye_b
        cam_obj.rotation_euler = (tgt_b - eye_b).to_track_quat('-Z', 'Y').to_euler()
        cam_data.lens = lens
        sc.render.filepath = os.path.join(preview_dir, fname)
        bpy.ops.render.render(write_still=True)

    os.makedirs(preview_dir, exist_ok=True)
    if batch == 1:
        # Stage 1 (x=20): Tight Macro Face Portraits (Boyd, Kristi, Smiley, Transformed Monster)
        rv("char_preview_01_faces_macro.png", (20.0, 1.71, 2.38), (20.0, 1.69, 0.0), lens=48.0)
        rv("char_preview_02_faces_profiles.png", (21.85, 1.77, 2.10), (20.0, 1.68, 0.0), lens=46.0)
    elif batch == 2:
        # Stage 2 (x=40) & Stage 3 (x=60): Full 11 Survivors + Full 12 Night Creatures Human Form
        rv("char_preview_03_survivors_lineup.png", (40.0, 1.15, 7.6), (40.0, 0.96, 0.0), lens=38.0)
        rv("char_preview_04_monsters_human_form.png", (60.0, 1.15, 8.2), (60.0, 0.96, 0.0), lens=38.0)
    elif batch == 3:
        # Stage 4 (x=80): Transformed Monster Horror Trio; Stage 5 (x=100): Full Raised Hands, Claws, Stethoscope & Lapel Closeup
        rv("char_preview_05_monsters_true_form.png", (80.0, 1.25, 3.85), (80.0, 1.12, 0.0), lens=42.0)
        rv("char_preview_06_anatomy_hands_closeup.png", (100.0, 1.38, 2.75), (100.0, 1.28, 0.10), lens=42.0)


def build_from_characters(
    blend_path="/home/yogesh/Videos/FROM/assets/blender/characters_kit.blend",
    preview_dir="/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535",
    setup_preview=True,
    render_batch=None,
    export_glb_path=None,
):
    cols = fl.new_scene(
        "CharKit_Heads_Col",
        "CharKit_Body_Col",
        "CharKit_HairHats_Col",
        "Preview_Studio",
    )
    rng = np.random.default_rng(1979)
    mats = fl.Mats()

    def reg_pbr(name, fn, metallic=0.0, roughness=0.65, nrm_strength=1.0, double=False):
        res = fn()
        if len(res) == 3:
            c, n, r = res
            r_img = fl.make_img(f"tex_{name}_r", r, fmt='PNG', noncolor=True)
        else:
            c, n = res
            r_img = None
        c_img = fl.make_img(f"tex_{name}_c", c, fmt='JPEG', noncolor=False)
        n_img = fl.make_img(f"tex_{name}_n", n, fmt='PNG', noncolor=True)
        return mats.add(
            name, metallic=metallic, roughness=roughness,
            img=c_img, nrm=n_img, rough_img=r_img, nrm_strength=nrm_strength, double=double,
        )

    # Core neutral-base PBR kit materials (tinted per character in Three.js while preserving 512px PBR maps!)
    mats.add("Mat_CharDefaultSkin", color=srgb(0.95, 0.93, 0.91), roughness=0.58)
    reg_pbr("Mat_CharDefaultCloth", lambda: fl.tex_fabric_weave(rng, S=512, base=(0.90, 0.90, 0.90)),
            roughness=0.80, nrm_strength=0.85)
    reg_pbr("Mat_CharDefaultHair", lambda: fl.tex_hair_strands(rng, S=512, base=(0.92, 0.92, 0.92)),
            roughness=0.52, nrm_strength=0.95)
    mats.add("Mat_CharBelt", color=srgb(0.14, 0.10, 0.08), roughness=0.58)
    mats.add("Mat_CharBoot", color=srgb(0.10, 0.08, 0.07), roughness=0.45)
    mats.add("Mat_CharDarkMetal", color=srgb(0.12, 0.13, 0.15), metallic=0.82, roughness=0.35)
    mats.add("Mat_CharGold", color=srgb(0.84, 0.70, 0.30), metallic=0.88, roughness=0.25)
    mats.add("Mat_CharWhiteCloth", color=srgb(0.90, 0.88, 0.83), roughness=0.80)
    mats.add("Mat_CharRedCross", color=srgb(0.72, 0.14, 0.12), roughness=0.48)
    mats.add("Mat_CharVeil", color=srgb(0.92, 0.90, 0.86), roughness=0.78, alpha=0.52, double=True)
    mats.add("Mat_CharTeeth", color=srgb(0.92, 0.89, 0.80), roughness=0.24)
    mats.add("Mat_CharFang", color=srgb(0.86, 0.80, 0.64), roughness=0.26)
    mats.add("Mat_CharMaw", color=srgb(0.18, 0.02, 0.02), roughness=0.38, double=True)
    mats.add("Mat_CharBlood", color=srgb(0.46, 0.03, 0.03), roughness=0.22,
             emit=srgb(0.24, 0.01, 0.01), emit_strength=0.25)

    # Neutral-base procedural PBR facial skin sets for runtime tinting per character
    face_kit_skin = (0.95, 0.93, 0.91)
    face_kit_lip = (0.86, 0.56, 0.54)
    face_kit_brow = (0.14, 0.11, 0.09)
    mat_face_male = reg_pbr(
        "Mat_FaceKit_Male",
        lambda: fl.tex_human_face_pbr(rng, S=512, skin_base=face_kit_skin, lip_tint=face_kit_lip, brow_col=face_kit_brow, age=0.10, stubble=0.45, grin=0.0),
        roughness=0.54, nrm_strength=0.90,
    )
    mat_face_female = reg_pbr(
        "Mat_FaceKit_Female",
        lambda: fl.tex_human_face_pbr(rng, S=512, skin_base=face_kit_skin, lip_tint=face_kit_lip, brow_col=face_kit_brow, age=0.05, stubble=0.0, grin=0.0),
        roughness=0.54, nrm_strength=0.90,
    )
    mat_face_elder = reg_pbr(
        "Mat_FaceKit_Elder",
        lambda: fl.tex_human_face_pbr(rng, S=512, skin_base=face_kit_skin, lip_tint=face_kit_lip, brow_col=face_kit_brow, age=0.75, stubble=0.15, grin=0.0),
        roughness=0.54, nrm_strength=0.90,
    )
    mat_face_creature = reg_pbr(
        "Mat_FaceKit_Creature",
        lambda: fl.tex_human_face_pbr(rng, S=512, skin_base=face_kit_skin, lip_tint=face_kit_lip, brow_col=face_kit_brow, age=0.10, stubble=0.0, grin=0.90),
        roughness=0.54, nrm_strength=0.90,
    )

    # High-detail eyeballs (human brown/hazel + predatory monster glowing yellow)
    img_eye_h = fl.make_img("tex_eye_human", fl.tex_eyeball(rng, 512, iris_col=(0.24, 0.30, 0.18), monster=False))
    mat_eye_human = mats.add("Mat_EyeHuman", img=img_eye_h, roughness=0.06)

    img_eye_m = fl.make_img("tex_eye_monster", fl.tex_eyeball(rng, 512, monster=True))
    mat_eye_monster = mats.add("Mat_EyeMonster", img=img_eye_m, roughness=0.06,
                               emit=srgb(0.92, 0.96, 0.42), emit_strength=1.8, emit_img=True)

    # High-detail Monster Face & Body PBR Materials
    mat_monster_skin = reg_pbr("Mat_MonsterFace", lambda: fl.tex_monster_face_pbr(rng, S=1024),
                               roughness=0.65, nrm_strength=1.15)
    mat_monster_body_skin = reg_pbr("Mat_MonsterBodySkin", lambda: fl.tex_monster_body_pbr(rng, S=512),
                                    roughness=0.68, nrm_strength=1.0)

    # Build Archetype Head Meshes & Sculpted Hair/Hat Meshes in CharKit collections
    head_specs = [
        ("CharKit_Head_Male",        "male",   0.0,  0.0,  False, mat_face_male,     mat_eye_human,   mats["Mat_CharTeeth"]),
        ("CharKit_Head_Female",      "female", 0.0,  0.0,  False, mat_face_female,   mat_eye_human,   mats["Mat_CharTeeth"]),
        ("CharKit_Head_Elder",       "male",   0.75, 0.0,  False, mat_face_elder,    mat_eye_human,   mats["Mat_CharTeeth"]),
        ("CharKit_Head_Smiley",      "male",   0.0,  1.0,  False, mat_face_creature, mat_eye_human,   mats["Mat_CharTeeth"]),
        ("CharKit_Head_CreatureF",   "female", 0.0,  0.82, False, mat_face_creature, mat_eye_human,   mats["Mat_CharTeeth"]),
        ("CharKit_Head_CreatureM",   "male",   0.0,  0.80, False, mat_face_creature, mat_eye_human,   mats["Mat_CharTeeth"]),
        ("CharKit_Head_MonsterTrue", "male",   0.8,  1.0,  True,  mat_monster_skin,  mat_eye_monster, mats["Mat_CharFang"]),
    ]
    heads = {}
    for hname, gnd, age_v, grin_v, mon_v, sk_m, ey_m, th_m in head_specs:
        heads[hname] = build_sculpted_head_mesh(
            cols["CharKit_Heads_Col"], hname, sk_m, ey_m, th_m, mats["Mat_CharMaw"],
            gender=gnd, age=age_v, grin=grin_v, monster=mon_v,
        )

    hairs = {
        st: build_hair_mesh(cols["CharKit_HairHats_Col"], f"CharKit_Hair_{st}", st, mats["Mat_CharDefaultHair"])
        for st in ("fade", "part", "scruffy", "bob", "long", "bun")
    }
    beard_obj = build_beard_mesh(cols["CharKit_HairHats_Col"], "CharKit_Beard_Jade", mats["Mat_CharDefaultHair"])
    hat_objs = {
        "cowboy":  build_hat_mesh(cols["CharKit_HairHats_Col"], "CharKit_Hat_Cowboy",  "cowboy",  mats["Mat_CharDefaultCloth"], mats["Mat_CharBelt"]),
        "cap":     build_hat_mesh(cols["CharKit_HairHats_Col"], "CharKit_Hat_Cap",     "cap",     mats["Mat_CharDefaultCloth"], mats["Mat_CharDarkMetal"]),
        "nurse":   build_hat_mesh(cols["CharKit_HairHats_Col"], "CharKit_Hat_Nurse",   "nurse",   mats["Mat_CharWhiteCloth"], mats["Mat_CharRedCross"]),
        "veil":    build_hat_mesh(cols["CharKit_HairHats_Col"], "CharKit_Hat_Veil",    "veil",    mats["Mat_CharVeil"]),
        "pillbox": build_hat_mesh(cols["CharKit_HairHats_Col"], "CharKit_Hat_Pillbox", "pillbox", mats["Mat_CharDefaultCloth"]),
    }

    body_kit = build_anatomical_body_kit(cols["CharKit_Body_Col"], mats)
    # Companion gray-green veined Monster hand sharing CharKit_Hand geometry for runtime switching
    mh_obj = bpy.data.objects.new("CharKit_MonsterHand", body_kit["Hand"].data)
    cols["CharKit_Body_Col"].objects.link(mh_obj)
    if mh_obj.material_slots:
        mh_obj.material_slots[0].link = 'OBJECT'
        mh_obj.material_slots[0].material = mat_monster_body_skin
    body_kit["MonsterHand"] = mh_obj

    # Save clean reusable kit BEFORE populating Preview_Studio
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # =========================================================================
    # STUDIO SHOWCASE LINEUP + LIGHTING (23 CHARACTERS + HERO CLOSE-UPS)
    # =========================================================================
    if setup_preview:
        for kn in ("CharKit_Heads_Col", "CharKit_Body_Col", "CharKit_HairHats_Col"):
            cols[kn].hide_render = True

        sc = bpy.context.scene
        pcol = cols["Preview_Studio"]

        sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [
            e.identifier for e in sc.render.bl_rna.properties['engine'].enum_items
        ] else 'BLENDER_EEVEE'
        if hasattr(sc.eevee, "taa_render_samples"):
            sc.eevee.taa_render_samples = 24
        sc.render.resolution_x = 1152
        sc.render.resolution_y = 648
        sc.view_settings.view_transform = 'AgX'
        try:
            sc.view_settings.look = 'AgX - Medium High Contrast'
        except Exception:
            pass
        sc.view_settings.exposure = 0.05

        world = bpy.data.worlds.new("CharStudioWorld")
        sc.world = world
        world.use_nodes = True
        nt = world.node_tree
        nt.nodes.clear()
        bg = nt.nodes.new("ShaderNodeBackground")
        bg.inputs["Color"].default_value = srgb(0.05, 0.055, 0.065)
        bg.inputs["Strength"].default_value = 0.65
        out = nt.nodes.new("ShaderNodeOutputWorld")
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

        # Dedicated aimed 3-point lighting for each showcase stage (x=20, 40, 60, 80, 100)
        for sx in (20.0, 40.0, 60.0, 80.0, 100.0):
            lights_cfg = [
                (f"Key_{int(sx)}",  650.0, (1.00, 0.95, 0.90), (sx + 2.5, 3.6, 5.2), (sx, 1.4, 0.0), 4.5),
                (f"Fill_{int(sx)}", 280.0, (0.76, 0.86, 1.00), (sx - 3.6, 2.5, 4.6), (sx, 1.4, 0.0), 5.0),
                (f"Rim_{int(sx)}",  520.0, (0.90, 0.95, 1.00), (sx, 3.8, -3.5),      (sx, 1.5, 0.0), 6.0),
            ]
            for lname, energy, col_rgb, loc_t, tgt_t, sz in lights_cfg:
                ld = bpy.data.lights.new(lname, 'AREA')
                ld.energy = energy
                ld.color = col_rgb
                ld.size = sz
                lo = bpy.data.objects.new(lname, ld)
                eb, tb = fl.t2b(*loc_t), fl.t2b(*tgt_t)
                lo.location = eb
                lo.rotation_euler = (tb - eb).to_track_quat('-Z', 'Y').to_euler()
                pcol.objects.link(lo)

        mb_stage = fl.MB(pcol, "Preview_StudioStage", mats)
        mats.add("Mat_StudioFloor", color=srgb(0.10, 0.105, 0.115), roughness=0.45)
        for sx in (20.0, 40.0, 60.0, 80.0, 100.0):
            w_st = 28.0 if sx == 20.0 else 18.0
            cx_st = 17.0 if sx == 20.0 else sx
            mb_stage.box(w_st, 0.2, 12.0, cx_st, -0.10, 0.0, "Mat_StudioFloor")
            mb_stage.box(w_st, 6.5, 0.2, cx_st, 3.15, -3.8, "Mat_StudioFloor")
        mb_stage.finish()

        # Material cache helpers for showcasing individual character textures cleanly
        hair_mat_cache = {}
        cloth_mat_cache = {}
        face_mat_cache = {}

        def get_hair_mat(col_hex):
            if col_hex not in hair_mat_cache:
                rgb = hex_rgb(col_hex)
                hair_mat_cache[col_hex] = reg_pbr(
                    f"Mat_Hair_{col_hex:06x}",
                    lambda r=rgb: fl.tex_hair_strands(rng, S=512, base=r),
                    roughness=0.52, nrm_strength=0.95,
                )
            return hair_mat_cache[col_hex]

        def get_cloth_mat(col_hex):
            if col_hex not in cloth_mat_cache:
                rgb = hex_rgb(col_hex)
                cloth_mat_cache[col_hex] = reg_pbr(
                    f"Mat_Cloth_{col_hex:06x}",
                    lambda r=rgb: fl.tex_fabric_weave(rng, S=512, base=r),
                    roughness=0.80, nrm_strength=0.85,
                )
            return cloth_mat_cache[col_hex]

        def get_face_mat(spec):
            key = (spec["skin"], spec["hair"], spec.get("age", 0), spec.get("stubble", 0), spec.get("grin", 0), spec["gender"])
            if key not in face_mat_cache:
                rgb_s = hex_rgb(spec["skin"])
                rgb_h = hex_rgb(spec["hair"])
                lip_c = (
                    min(1.0, rgb_s[0] * 0.72 + 0.14),
                    rgb_s[1] * 0.56 + 0.04,
                    rgb_s[2] * 0.56 + 0.04,
                )
                face_mat_cache[key] = reg_pbr(
                    f"Mat_Face_{spec['name'].replace(' ', '_')}",
                    lambda s=rgb_s, l=lip_c, h=rgb_h, a=spec.get("age", 0.0), st=spec.get("stubble", 0.0), g=spec.get("grin", 0.0):
                        fl.tex_human_face_pbr(rng, S=512, skin_base=s, lip_tint=l, brow_col=h, age=a, stubble=st, grin=g),
                    roughness=0.54, nrm_strength=0.90,
                )
            return face_mat_cache[key]

        def inst(src_obj, name, parent, mat=None, loc=(0, 0, 0), rot=(0, 0, 0)):
            ob = bpy.data.objects.new(name, src_obj.data)
            ob.location = fl.t2b(*loc)
            ob.rotation_euler = rot
            pcol.objects.link(ob)
            if parent is not None:
                ob.parent = parent
            if mat is not None and ob.material_slots:
                ob.material_slots[0].link = 'OBJECT'
                ob.material_slots[0].material = mat
            # Recursively clone eyeballs/teeth/visor children sharing same meshes
            for ch in src_obj.children:
                ch_m = mats["Mat_EyeMonster"] if ("MonsterTrue" in src_obj.name and "Eyes" in ch.name) else (
                    ch.data.materials[0] if ch.data.materials else None
                )
                c_ob = bpy.data.objects.new(name + "_" + ch.name, ch.data)
                pcol.objects.link(c_ob)
                c_ob.parent = ob
                c_ob.location = ch.location
                c_ob.rotation_euler = ch.rotation_euler
                if ch_m and c_ob.material_slots:
                    c_ob.material_slots[0].link = 'OBJECT'
                    c_ob.material_slots[0].material = ch_m
            return ob

        def spawn_character_instance(spec, wx, wz, yaw_deg=0.0, monster_form=False, claws_pose=False):
            tag = spec["name"].replace(" ", "_") + ("_Mon" if monster_form else "")
            root_empty = bpy.data.objects.new("Char_" + tag, None)
            root_empty.location = fl.t2b(wx, 0.0, wz)
            root_empty.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
            pcol.objects.link(root_empty)

            top_m = get_cloth_mat(spec["top"])
            bot_m = get_cloth_mat(spec["bottom"])
            hr_m = get_hair_mat(spec["hair"])
            sk_m = mat_monster_skin if monster_form else get_face_mat(spec)
            hand_m = mat_monster_body_skin if monster_form else sk_m

            # Hips (y=0.94), Torso (y=1.02), Head (y=1.53)
            inst(body_kit["Pelvis"], tag + "_Pelvis", root_empty, bot_m, loc=(0, 0.94, 0))
            inst(body_kit["Belt"], tag + "_Belt", root_empty, mats["Mat_CharBelt"], loc=(0, 0.94, 0))
            if spec.get("skirt"):
                inst(body_kit["Skirt"], tag + "_Skirt", root_empty, bot_m, loc=(0, 0.94, 0))

            torso_src = body_kit["Torso_Female"] if (spec["gender"] == "female" and not monster_form) else body_kit["Torso_Male"]
            inst(torso_src, tag + "_Torso", root_empty, top_m, loc=(0, 1.02, 0))
            if spec.get("jacket") or spec.get("tie"):
                inst(body_kit["ShirtFront"], tag + "_Shirt", root_empty, mats["Mat_CharWhiteCloth"], loc=(0, 1.02, 0))
                inst(body_kit["JacketLapels"], tag + "_Lapels", root_empty, top_m, loc=(0, 1.02, 0))

            if spec.get("tie"):
                inst(body_kit["Tie"], tag + "_Tie", root_empty, get_cloth_mat(spec["tie"]), loc=(0, 1.02, 0))
            if spec.get("badge"):
                inst(body_kit["Badge"], tag + "_Badge", root_empty, mats["Mat_CharGold"], loc=(0, 1.02, 0))
            if spec.get("steth"):
                inst(body_kit["Stethoscope"], tag + "_Steth", root_empty, mats["Mat_CharDarkMetal"], loc=(0, 1.02, 0))
            if spec.get("apron"):
                inst(body_kit["Apron"], tag + "_Apron", root_empty, get_cloth_mat(spec["apron"]), loc=(0, 0.94, 0))
            if spec.get("backpack"):
                inst(body_kit["Backpack"], tag + "_Pack", root_empty, get_cloth_mat(spec["backpack"]), loc=(0, 1.02, 0))

            # Select head archetype
            if monster_form:
                h_src = heads["CharKit_Head_MonsterTrue"]
            elif spec["name"] == "Smiley":
                h_src = heads["CharKit_Head_Smiley"]
            elif spec.get("grin", 0.0) > 0.1:
                h_src = heads["CharKit_Head_CreatureF"] if spec["gender"] == "female" else heads["CharKit_Head_CreatureM"]
            elif spec.get("age", 0.0) >= 0.7:
                h_src = heads["CharKit_Head_Elder"]
            elif spec["gender"] == "female":
                h_src = heads["CharKit_Head_Female"]
            else:
                h_src = heads["CharKit_Head_Male"]

            head_inst = inst(h_src, tag + "_Head", root_empty, sk_m, loc=(0, 1.53, 0))
            inst(hairs[spec["hstyle"]], tag + "_Hair", head_inst, hr_m)
            if spec.get("beard"):
                inst(beard_obj, tag + "_Beard", head_inst, hr_m)
            if spec.get("hat") and spec["hat"] in hat_objs:
                h_m = mats["Mat_CharWhiteCloth"] if spec["hat"] == "nurse" else mats["Mat_CharVeil"] if spec["hat"] == "veil" else top_m
                inst(hat_objs[spec["hat"]], tag + "_Hat", head_inst, h_m)

            # Articulated Arms blended seamlessly into torso shoulder sockets (spherical deltoid inside torso pocket)
            for s in (-1, 1):
                sx = s * (0.140 if (spec["gender"] == "female" and not monster_form) else 0.156)
                sh_rot = (math.radians(-68 if claws_pose else 4), 0.0, math.radians(s * (18 if claws_pose else -6)))
                elb_rot = (math.radians(-42 if claws_pose else -10), 0.0, 0.0)
                sh = bpy.data.objects.new(f"{tag}_Sh_{s}", None)
                sh.location = fl.t2b(sx, 1.425, 0.0)
                sh.rotation_euler = sh_rot
                pcol.objects.link(sh)
                sh.parent = root_empty
                inst(body_kit["UpperArm"], f"{tag}_UA_{s}", sh, top_m)

                el = bpy.data.objects.new(f"{tag}_El_{s}", None)
                el.location = fl.t2b(0.0, -0.26, 0.0)
                el.rotation_euler = elb_rot
                pcol.objects.link(el)
                el.parent = sh
                inst(body_kit["Forearm"], f"{tag}_FA_{s}", el, top_m)
                inst(body_kit["Hand"], f"{tag}_Hd_{s}", el, hand_m)
                if monster_form:
                    inst(body_kit["Claws"], f"{tag}_Cl_{s}", el, mats["Mat_CharBlood"])

                # Legs
                hp = bpy.data.objects.new(f"{tag}_Hp_{s}", None)
                hp.location = fl.t2b(s * 0.090, 0.89, 0.0)
                pcol.objects.link(hp)
                hp.parent = root_empty
                inst(body_kit["Thigh"], f"{tag}_Th_{s}", hp, bot_m)
                inst(body_kit["Calf"], f"{tag}_Cf_{s}", hp, bot_m, loc=(0, -0.44, 0))
                inst(body_kit["Boot"], f"{tag}_Bt_{s}", hp, mats["Mat_CharBoot"], loc=(0, -0.44, 0))

            return root_empty

        # Stage 1 (x = 20): 4 Hero Bust Heads for Tight Macro Close-ups (Shots 01 & 02, relaxed arms)
        hero_specs = [
            (SURVIVOR_ROSTER[1], 19.28,  6.0, False),  # Sheriff Boyd (Male Human)
            (SURVIVOR_ROSTER[5], 19.76,  2.0, False),  # Kristi Miller (Female Human)
            (CREATURE_ROSTER[0], 20.24, -2.0, False),  # Smiley (Human Wide Tooth Grin)
            (CREATURE_ROSTER[0], 20.72, -6.0, True),   # Transformed Night Monster (20 Fangs)
        ]
        for hs, hx, hyaw, mon_f in hero_specs:
            spawn_character_instance(hs, hx, 0.0, yaw_deg=hyaw, monster_form=mon_f, claws_pose=False)

        # Stage 2 (x = 40): All 11 Human Survivors Lineup (Shot 03)
        for idx, s in enumerate(SURVIVOR_ROSTER):
            spawn_character_instance(s, 40.0 + (idx - 5.0) * 0.58, 0.0, yaw_deg=0.0)

        # Stage 3 (x = 60): All 12 Night Creatures in Human Form (Shot 04)
        for idx, s in enumerate(CREATURE_ROSTER):
            spawn_character_instance(s, 60.0 + (idx - 5.5) * 0.56, 0.0, yaw_deg=0.0)

        # Stage 4 (x = 80): Transformed Monster Trio (Shot 05)
        spawn_character_instance(CREATURE_ROSTER[0], 78.82, 0.0, yaw_deg=14.0, monster_form=True, claws_pose=True)
        spawn_character_instance(CREATURE_ROSTER[3], 80.00, 0.0, yaw_deg=-4.0, monster_form=True, claws_pose=True)
        spawn_character_instance(CREATURE_ROSTER[7], 81.18, 0.0, yaw_deg=-16.0, monster_form=True, claws_pose=True)

        # Stage 5 (x = 100): Human vs Monster Hand, Lapel, Stethoscope & Talon Macro Pair (Shot 06)
        spawn_character_instance(SURVIVOR_ROSTER[5], 99.46, 0.0, yaw_deg=14.0, monster_form=False, claws_pose=True)
        spawn_character_instance(CREATURE_ROSTER[0], 100.54, 0.0, yaw_deg=-14.0, monster_form=True, claws_pose=True)

        cam_data = bpy.data.cameras.new("PreviewCam")
        cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
        pcol.objects.link(cam_obj)
        sc.camera = cam_obj

        if render_batch is not None:
            render_character_previews(preview_dir=preview_dir, batch=render_batch)

    if export_glb_path:
        for kn in ("CharKit_Heads_Col", "CharKit_Body_Col", "CharKit_HairHats_Col"):
            cols[kn].hide_viewport = False
            cols[kn].hide_render = False
        if not setup_preview and "Preview_Studio" in cols:
            p_col = cols["Preview_Studio"]
            for o in list(p_col.objects):
                bpy.data.objects.remove(o, do_unlink=True)
            bpy.data.collections.remove(p_col)
        fl.export_glb(blend_path, export_glb_path, "CharKit_Head_Male", jpeg_quality=84)
        if os.path.exists(export_glb_path) and os.path.getsize(export_glb_path) > 3_500_000:
            ob = bpy.data.objects.get("CharKit_Head_Male")
            wm = bpy.context.window_manager
            kw = dict(
                filepath=export_glb_path, export_format='GLB', export_yup=True,
                export_materials='EXPORT', export_texcoords=True, export_normals=True,
                export_image_format='WEBP', export_image_quality=82,
            )
            if wm.windows:
                win = wm.windows[0]
                scr = win.screen
                area = next((a for a in scr.areas if a.type == 'VIEW_3D'), scr.areas[0])
                region = next((r for r in area.regions if r.type == 'WINDOW'), area.regions[0])
                with bpy.context.temp_override(window=win, screen=scr, area=area, region=region, active_object=ob):
                    bpy.ops.export_scene.gltf(**kw)
            else:
                bpy.ops.export_scene.gltf(**kw)

    fl.report(blend_path, export_glb_path or blend_path)


if __name__ == "__main__":
    build_from_characters()
