"""
FROM Series — Hyperrealistic AAA Sculpted Vehicle Kit
Blender 5.3.1 + fromlib.py

Builds `vehicles_kit.blend` and exports `public/models/vehicles_kit.glb` containing
two authentic, zero-Roblox, stamped-metal & contoured-body FROM vehicles with full
hollow interiors, articulated swinging doors, turning/spinning wheels with brake assemblies,
separate head/tail/reverse/dash/dome emissive lights, and procedural PBR maps:

  1. 1971 Ford F-100 Ranger XLT "Bumpside" Pickup Truck (Town Truck / Salvage Trucks)
  2. 1996 Ford Crown Victoria 4-Door American Sedan (Colony Sedan / Motel / Junkyard Cars)

Three.js Local Coordinate Contract (via `fl.t2b(x, y, z)`):
  +Z = Front nose, -Z = Rear bumper, +X = Driver Left, -X = Passenger Right, +Y = Up.
"""

import os
import sys
import math
import bpy
import bmesh
from mathutils import Vector, Matrix
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fromlib as fl


def srgb(r, g, b, a=1.0):
    return (r ** 2.2, g ** 2.2, b ** 2.2, a)


def hex_rgb(h):
    return (((h >> 16) & 0xFF) / 255.0, ((h >> 8) & 0xFF) / 255.0, (h & 0xFF) / 255.0)


# ---------------------------------------------------------------------------
# Multi-Material Sculpted Car Mesh Builder (`t2b`-native, smooth + crisp edges)
# ---------------------------------------------------------------------------
class CarMesh:
    def __init__(self, col, name, origin=(0.0, 0.0, 0.0)):
        self.col = col
        self.name = name
        self.origin = Vector(origin)
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.mats = []
        self.mat_idx = {}

    def _mi(self, mat):
        if mat.name not in self.mat_idx:
            self.mat_idx[mat.name] = len(self.mats)
            self.mats.append(mat)
        return self.mat_idx[mat.name]

    def _v(self, x, y, z):
        return self.bm.verts.new(fl.t2b(x - self.origin.x, y - self.origin.y, z - self.origin.z))

    def _face(self, verts, mi, uvs=None):
        try:
            f = self.bm.faces.new(verts)
            f.material_index = mi
            f.smooth = True
            if uvs:
                for lp, u in zip(f.loops, uvs):
                    lp[self.uv].uv = u
            else:
                for lp in f.loops:
                    lp[self.uv].uv = (0.5, 0.5)
            return f
        except ValueError:
            return None

    def add_box_beveled(self, w, h, d, cx, cy, cz, mat, bevel=0.014, rx=0.0, ry=0.0, rz=0.0):
        """Crisp stamped-edge automotive panel / console / seat block (never sharp 90-deg box!)."""
        mi = self._mi(mat)
        b_res = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = b_res["verts"]
        scale_m = Matrix.Diagonal((w, d, h, 1.0))  # Blender X=w, Y=d(-Z), Z=h(Y)
        bmesh.ops.scale(self.bm, vec=(w, d, h), verts=verts)
        edges = list({e for v in verts for e in v.link_edges})
        faces_old = set(self.bm.faces)
        if bevel > 0.001 and bevel < min(w, h, d) * 0.42:
            bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
        new_faces = [f for f in self.bm.faces if f not in faces_old]
        all_v = list({v for f in new_faces for v in f.verts})
        if rx or ry or rz:
            # Apply Three.js Euler rotations mapped into Blender coords cleanly via t2b vertex rotation
            rot = Matrix.Identity(4)
            if rz:
                rot = Matrix.Rotation(rz, 4, 'Y') @ rot  # wait: safer direct 3D transform
        # Rotate & translate in Three-space cleanly
        from mathutils import Euler
        eul_t = Euler((rx, ry, rz), 'YXZ')
        t_off = fl.t2b(cx - self.origin.x, cy - self.origin.y, cz - self.origin.z)
        for v in all_v:
            # Blender -> Three: tx = bx, ty = bz, tz = -by
            pt = Vector((v.co.x, v.co.z, -v.co.y))
            pt.rotate(eul_t)
            v.co = Vector((pt.x, -pt.z, pt.y)) + t_off
        for f in new_faces:
            f.material_index = mi
            f.smooth = True
            n = f.normal
            for lp in f.loops:
                co = lp.vert.co
                if abs(n.z) > 0.55:
                    lp[self.uv].uv = (co.x * 0.65, co.y * 0.65)
                elif abs(n.x) > 0.55:
                    lp[self.uv].uv = (co.y * 0.65, co.z * 0.65)
                else:
                    lp[self.uv].uv = (co.x * 0.65, co.z * 0.65)

    def add_loft(self, rings, mat, radial_segs=20, cap_start=True, cap_end=True, uv_scale=(1.0, 1.0)):
        """Build closed sculpted multi-section loft: each ring is list of (x, y, z) or (y, cx, cz, rx, rz, p)."""
        mi = self._mi(mat)
        rows = []
        nr = len(rings)
        for ri, r in enumerate(rings):
            row = []
            if isinstance(r, (list, tuple)) and len(r) > 0 and isinstance(r[0], (list, tuple)):
                for px, py, pz in r:
                    row.append(self._v(px, py, pz))
            else:
                y, cx, cz, rx, rz = r[:5]
                p = r[5] if len(r) > 5 else 2.0
                for si in range(radial_segs):
                    th = (si / radial_segs) * math.pi * 2.0
                    st, ct = math.sin(th), math.cos(th)
                    sx = math.copysign(abs(st) ** (2.0 / p), st)
                    sz = math.copysign(abs(ct) ** (2.0 / p), ct)
                    row.append(self._v(cx + rx * sx, y, cz + rz * sz))
            rows.append(row)

        ns = len(rows[0])
        for ri in range(nr - 1):
            v0 = (ri / max(1, nr - 1)) * uv_scale[1]
            v1 = ((ri + 1) / max(1, nr - 1)) * uv_scale[1]
            for si in range(ns):
                sn = (si + 1) % ns
                u0 = (si / ns) * uv_scale[0]
                u1 = ((si + 1) / ns) * uv_scale[0]
                self._face(
                    [rows[ri][si], rows[ri][sn], rows[ri + 1][sn], rows[ri + 1][si]],
                    mi,
                    [(u0, v0), (u1, v0), (u1, v1), (u0, v1)],
                )

        if cap_start and len(rows[0]) >= 3:
            c0 = sum((v.co for v in rows[0]), Vector((0, 0, 0))) / ns
            vc0 = self.bm.verts.new(c0)
            for si in range(ns):
                sn = (si + 1) % ns
                self._face([vc0, rows[0][sn], rows[0][si]], mi, [(0.5, 0.0), (0.6, 0.0), (0.4, 0.0)])

        if cap_end and len(rows[-1]) >= 3:
            c1 = sum((v.co for v in rows[-1]), Vector((0, 0, 0))) / ns
            vc1 = self.bm.verts.new(c1)
            for si in range(ns):
                sn = (si + 1) % ns
                self._face([vc1, rows[-1][si], rows[-1][sn]], mi, [(0.5, 1.0), (0.4, 1.0), (0.6, 1.0)])
        return rows

    def add_grid(self, pt_grid, mat, uv_fn=None, flip=False):
        """Build smooth open sculpted surface sheet from M x N grid of Three-space (x,y,z) points."""
        mi = self._mi(mat)
        nr = len(pt_grid)
        nc = len(pt_grid[0])
        vgrid = []
        for ri in range(nr):
            row = []
            for ci in range(nc):
                x, y, z = pt_grid[ri][ci]
                row.append((self._v(x, y, z), (x, y, z)))
            vgrid.append(row)
        for ri in range(nr - 1):
            for ci in range(nc - 1):
                v00, p00 = vgrid[ri][ci]
                v10, p10 = vgrid[ri + 1][ci]
                v11, p11 = vgrid[ri + 1][ci + 1]
                v01, p01 = vgrid[ri][ci + 1]
                verts = [v00, v01, v11, v10] if flip else [v00, v10, v11, v01]
                pts = [p00, p01, p11, p10] if flip else [p00, p10, p11, p01]
                if uv_fn:
                    uvs = [uv_fn(*p, ri / max(1, nr - 1), ci / max(1, nc - 1)) for p in pts]
                else:
                    uvs = [(p[2] * 0.45, p[1] * 0.45) for p in pts]
                self._face(verts, mi, uvs)

    def add_cylinder(self, axis, cx, cy, cz, r1, r2, length, segs, mat, uv_scale=(1.0, 1.0)):
        """Add smooth capped cylinder aligned along axis 'x', 'y', or 'z'."""
        mi = self._mi(mat)
        hl = length * 0.5
        rings = []
        for t_end, rad in ((-hl, r1), (hl, r2)):
            row = []
            for si in range(segs):
                a = (si / segs) * math.pi * 2.0
                ca, sa = math.cos(a), math.sin(a)
                if axis == 'x':
                    row.append((cx + t_end, cy + rad * sa, cz + rad * ca))
                elif axis == 'z':
                    row.append((cx + rad * ca, cy + rad * sa, cz + t_end))
                else:
                    row.append((cx + rad * ca, cy + t_end, cz + rad * sa))
            rings.append(row)
        self.add_loft(rings, mat, radial_segs=segs, cap_start=True, cap_end=True, uv_scale=uv_scale)

    def add_tube(self, pts, radii, mat, radial_segs=10, cap=True):
        """Swept curved tubular member (mirrors, rollbars, exhaust pipes, bumper curves)."""
        if len(pts) < 2:
            return
        mi = self._mi(mat)
        rings = []
        for i, pt in enumerate(pts):
            p = Vector(pt)
            if i == 0:
                tang = (Vector(pts[1]) - p).normalized()
            elif i == len(pts) - 1:
                tang = (p - Vector(pts[-2])).normalized()
            else:
                tang = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
            up = Vector((0, 1, 0)) if abs(tang.y) < 0.9 else Vector((1, 0, 0))
            n1 = tang.cross(up).normalized()
            n2 = tang.cross(n1).normalized()
            r = radii[i] if isinstance(radii, (list, tuple)) else radii
            row = []
            for s in range(radial_segs):
                a = (s / radial_segs) * math.pi * 2.0
                vp = p + (n1 * math.cos(a) + n2 * math.sin(a)) * r
                row.append(self._v(vp.x, vp.y, vp.z))
            rings.append(row)
        for i in range(len(rings) - 1):
            for s in range(radial_segs):
                sn = (s + 1) % radial_segs
                self._face(
                    [rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]],
                    mi,
                    [(s / radial_segs, i / max(1, len(rings) - 1))] * 4,
                )
        if cap:
            for idx, rev in ((0, True), (-1, False)):
                c = sum((v.co for v in rings[idx]), Vector((0, 0, 0))) / radial_segs
                vc = self.bm.verts.new(c)
                for s in range(radial_segs):
                    sn = (s + 1) % radial_segs
                    self._face([vc, rings[idx][sn], rings[idx][s]] if rev else [vc, rings[idx][s], rings[idx][sn]], mi)

    def add_plane_quad(self, p0, p1, p2, p3, mat, uv_coords=((0, 0), (1, 0), (1, 1), (0, 1))):
        mi = self._mi(mat)
        self._face([self._v(*p0), self._v(*p1), self._v(*p2), self._v(*p3)], mi, uv_coords)

    def finish(self, parent=None, double_sided=False):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name + "_Mesh")
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        obj.location = fl.t2b(self.origin.x, self.origin.y, self.origin.z)
        for m in self.mats:
            mesh.materials.append(m)
        self.col.objects.link(obj)
        if parent is not None:
            obj.parent = parent
        return obj


# ---------------------------------------------------------------------------
# Sculpted Side Skirt / Fender Grid Helper with True Semi-Circular Wheel Arches
# ---------------------------------------------------------------------------
def build_arch_fender_side(cm, side, z_samples, y_sill, arch_centers, x_sill, profile_rows, paint_mat, tub_mat):
    """
    Build a contoured exterior body side sheet from z_rear -> z_front with TRUE smooth
    semi-circular wheel-arch cutouts + recessed dark wheelhouse tubs around `arch_centers`.
    `arch_centers`: list of (wz, wy, r_arch).
    `profile_rows`: list of (frac_height, x_offset_fn(z, arch_dist), y_fn(y_bot, y_top, frac))
    Wait — cleanly: pass fixed upper beltline profile rows + exact bottom y_bot(z)!
    """
    # Compute smooth bottom cutout height y_bot(z) and flare dx_arch(z) at each z station
    def eval_arch(zv):
        yb = y_sill
        dx_flare = 0.0
        for wz, wy, r_arch in arch_centers:
            dz = zv - wz
            if abs(dz) < r_arch:
                y_circ = wy + math.sqrt(max(0.0, r_arch * r_arch - dz * dz))
                if y_circ > yb:
                    yb = y_circ
            if abs(dz) < r_arch + 0.08:
                u = 1.0 - abs(dz) / (r_arch + 0.08)
                dx_flare = max(dx_flare, 0.024 * math.sin(u * math.pi * 0.5))
        return yb, dx_flare

    grid_outer = []
    for zv, y_mid_crest, y_belt, x_mid, x_belt, x_top in z_samples:
        yb, flare = eval_arch(zv)
        # 5 vertical stations from wheel-arch/sill bottom -> flared crease -> beltline -> rolled top shoulder
        row = [
            (side * (x_sill + flare * 0.6), yb, zv),
            (side * (x_mid + flare), max(yb + 0.03, y_mid_crest), zv),
            (side * (x_belt + flare * 0.5), y_belt, zv),
            (side * (x_top), y_belt + 0.045, zv),
        ]
        grid_outer.append(row)

    # Outer painted sheet (normal points +/-X)
    cm.add_grid(
        grid_outer,
        paint_mat,
        uv_fn=lambda x, y, z, rz, rc: (z * 0.35, y * 0.45),
        flip=(side > 0),
    )

    # Recessed dark wheel-arch lip & inner wheelhouse tub around each arch
    for wz, wy, r_arch in arch_centers:
        tub_pts = []
        n_a = 18
        for ai in range(n_a + 1):
            ang = (ai / n_a) * math.pi  # 0 (front +Z) -> pi (rear -Z)
            cz = wz + math.cos(ang) * r_arch
            cy = wy + math.sin(ang) * r_arch
            if cy < y_sill - 0.02:
                cy = y_sill - 0.02
            _, flare = eval_arch(cz)
            x_edge = side * (x_sill + flare * 0.6)
            x_lip = side * (x_sill - 0.035)
            x_in = side * (x_sill - 0.34)
            tub_pts.append([
                (x_edge, cy, cz),
                (x_lip, cy - 0.015, cz),
                (x_in, cy - 0.015, cz),
            ])
        cm.add_grid(tub_pts, tub_mat, flip=(side < 0))


# ---------------------------------------------------------------------------
# Sculpted Hood / Roof Crown Builder
# ---------------------------------------------------------------------------
def build_crowned_panel(cm, z0, z1, y0, y1, hw_fn, crown_fn, nx, nz, mat, flip=False):
    grid = []
    for iz in range(nz + 1):
        tz = iz / nz
        zv = z0 + (z1 - z0) * tz
        yv = y0 + (y1 - y0) * tz
        hw = hw_fn(tz)
        row = []
        for ix in range(nx + 1):
            tx = (ix / nx) * 2.0 - 1.0  # -1..+1
            xv = tx * hw
            dy = crown_fn(tz, tx)
            row.append((xv, yv + dy, zv))
        grid.append(row)
    cm.add_grid(grid, mat, uv_fn=lambda x, y, z, rz, rx: (x * 0.45, z * 0.35), flip=flip)


# ---------------------------------------------------------------------------
# Sculpted Wheel Assembly (Contoured Radial Tire + Alloy/Steelie Rim + Brake)
# ---------------------------------------------------------------------------
def build_detailed_wheel(col, name, radius, width, mats, style="alloy"):
    """Build hyperrealistic tire (32-seg radial cross-section) + sculpted rim + lugs + brake disc/drum."""
    cm = CarMesh(col, name)
    hw = width * 0.5
    r_rim = radius * 0.58

    # Sculpted toroidal radial tire profile (48 radial segments = ultra-smooth round rubber!)
    prof = [
        (r_rim,         -hw * 0.86),
        (r_rim + 0.055, -hw * 1.03),
        (radius * 0.92, -hw * 1.02),
        (radius * 0.99, -hw * 0.82),
        (radius,        -hw * 0.45),
        (radius,         0.0),
        (radius,         hw * 0.45),
        (radius * 0.99,  hw * 0.82),
        (radius * 0.92,  hw * 1.02),
        (r_rim + 0.055,  hw * 1.03),
        (r_rim,          hw * 0.86),
    ]
    n_seg = 48
    tire_grid = []
    for si in range(n_seg + 1):
        th = (si / n_seg) * math.pi * 2.0
        st, ct = math.sin(th), math.cos(th)
        row = []
        for pi_idx, (pr, px) in enumerate(prof):
            row.append((px, pr * st, pr * ct))
        tire_grid.append(row)
    cm.add_grid(
        tire_grid,
        mats["Mat_VehTire"],
        uv_fn=lambda x, y, z, u, v: (u * 2.5, 0.14 + v * 0.72),
    )

    rim_mat = mats["Mat_VehSteelie"] if style == "steelie" else mats["Mat_VehAlloy"]
    if style == "steelie":
        lip_prof = [
            (r_rim + 0.008,  hw * 0.88),
            (r_rim - 0.015,  hw * 0.82),
            (r_rim - 0.045,  hw * 0.56),
            (r_rim * 0.36,   hw * 0.44),
            (0.0,            hw * 0.48),
        ]
        rim_grid = []
        for si in range(n_seg + 1):
            th = (si / n_seg) * math.pi * 2.0
            st, ct = math.sin(th), math.cos(th)
            rim_grid.append([(px, pr * st, pr * ct) for pr, px in lip_prof])
        cm.add_grid(rim_grid, rim_mat)
        cm.add_cylinder('x', hw * 0.52, 0, 0, r_rim * 0.96, r_rim * 0.96, 0.05, 24, rim_mat)
        cap_rings = [
            (hw * 0.72, r_rim * 0.52),
            (hw * 0.86, r_rim * 0.48),
            (hw * 0.98, r_rim * 0.32),
            (hw * 1.02, r_rim * 0.02),
        ]
        c_grid = []
        for si in range(25):
            th = (si / 24) * math.pi * 2.0
            st, ct = math.sin(th), math.cos(th)
            c_grid.append([(cx, cr * st, cr * ct) for cx, cr in cap_rings])
        cm.add_grid(c_grid, mats["Mat_VehChrome"])
        cm.add_cylinder('x', -hw * 0.35, 0, 0, r_rim * 0.74, r_rim * 0.74, hw * 0.65, 18, mats["Mat_VehChassis"])
    else:
        # Open hollow alloy rim barrel (visible straight through 5 spokes to rotor & red brake caliper!)
        barrel_prof = [
            (r_rim + 0.010,  hw * 0.88),
            (r_rim - 0.016,  hw * 0.90),
            (r_rim - 0.022,  hw * 0.65),
            (r_rim - 0.024,  hw * 0.10),
            (r_rim - 0.020, -hw * 0.86),
        ]
        barrel_grid = []
        for si in range(n_seg + 1):
            th = (si / n_seg) * math.pi * 2.0
            st, ct = math.sin(th), math.cos(th)
            barrel_grid.append([(px, pr * st, pr * ct) for pr, px in barrel_prof])
        cm.add_grid(barrel_grid, rim_mat)
        # Recessed dark inner hub backplate + drilled metallic brake rotor + red brake caliper!
        cm.add_cylinder('x', hw * 0.20, 0, 0, r_rim * 0.80, r_rim * 0.80, 0.024, 32, mats["Mat_VehRotor"])
        cm.add_cylinder('x', hw * 0.24, 0, 0, r_rim * 0.44, r_rim * 0.44, 0.022, 20, mats["Mat_VehChassis"])
        cm.add_box_beveled(0.06, r_rim * 0.46, r_rim * 0.30, hw * 0.28, r_rim * 0.56, 0.0, mats["Mat_VehRedAccent"], bevel=0.010)
        # 5 sculpted tapered alloy spokes (open windows between them!)
        for k in range(5):
            ang = (k / 5.0) * math.pi * 2.0
            sy, sz = math.sin(ang), math.cos(ang)
            r_in = r_rim * 0.26
            r_out = r_rim * 0.94
            pts = [
                (hw * 0.80, sy * r_in, sz * r_in),
                (hw * 0.86, sy * (r_in + r_out) * 0.5, sz * (r_in + r_out) * 0.5),
                (hw * 0.82, sy * r_out, sz * r_out),
            ]
            cm.add_tube(pts, [0.026, 0.021, 0.017], rim_mat, radial_segs=8)
        # Center emblem hub + 5 chrome lug nuts
        cm.add_cylinder('x', hw * 0.82, 0, 0, r_rim * 0.26, r_rim * 0.24, 0.05, 18, mats["Mat_VehChrome"])
        for k in range(5):
            ang = (k / 5.0) * math.pi * 2.0 + math.pi * 0.2
            cm.add_cylinder('x', hw * 0.85, math.sin(ang) * r_rim * 0.18, math.cos(ang) * r_rim * 0.18, 0.011, 0.009, 0.032, 6, mats["Mat_VehChrome"])

    return cm.finish()


# ---------------------------------------------------------------------------
# Seat, Door & Steering Wheel Sculptors
# ---------------------------------------------------------------------------
def add_sculpted_bucket_seat(cm, x, floor_y, z, mats):
    """Add contoured automotive bucket seat with side bolsters & dual-post headrest."""
    vmat = mats["Mat_VehSeat"]
    vdark = mats["Mat_VehSeatDark"]
    # Cushion + sculpted side bolsters
    cm.add_box_beveled(0.46, 0.13, 0.48, x, floor_y + 0.11, z, vmat, bevel=0.035)
    for sx in (-1, 1):
        cm.add_box_beveled(0.085, 0.16, 0.46, x + sx * 0.21, floor_y + 0.145, z, vdark, bevel=0.024)
        cm.add_box_beveled(0.08, 0.50, 0.13, x + sx * 0.21, floor_y + 0.43, z - 0.19, vdark, bevel=0.024, rx=-0.18)
    # Contoured backrest + lumbar pad
    cm.add_box_beveled(0.44, 0.56, 0.12, x, floor_y + 0.44, z - 0.22, vmat, bevel=0.035, rx=-0.18)
    # Twin chrome posts + contoured headrest
    for hx in (-0.08, 0.08):
        cm.add_cylinder('y', x + hx, floor_y + 0.76, z - 0.275, 0.009, 0.009, 0.14, 8, mats["Mat_VehChrome"])
    cm.add_box_beveled(0.24, 0.17, 0.10, x, floor_y + 0.86, z - 0.285, vdark, bevel=0.03, rx=-0.12)


def add_sculpted_bench_seat(cm, w, floor_y, z, back_h, mats):
    """Contoured 1970s pleated vinyl bench seat."""
    cm.add_box_beveled(w, 0.17, 0.54, 0, floor_y + 0.18, z, mats["Mat_VehSeat"], bevel=0.04)
    cm.add_box_beveled(w - 0.04, 0.05, 0.50, 0, floor_y + 0.245, z + 0.01, mats["Mat_VehSeatDark"], bevel=0.015)
    cm.add_box_beveled(w, back_h, 0.15, 0, floor_y + 0.18 + back_h * 0.55, z - 0.25, mats["Mat_VehSeat"], bevel=0.04, rx=-0.15)


def build_steering_wheel(col, name, origin, radius, spokes, mats):
    """Contoured steering wheel with local pivot at (0,0,0) and object placed at `origin` in car space."""
    cm = CarMesh(col, name)
    rim_pts = []
    n_r = 24
    for i in range(n_r + 1):
        a = (i / n_r) * math.pi * 2.0
        rim_pts.append((math.cos(a) * radius, math.sin(a) * radius, 0.0))
    cm.add_tube(rim_pts, 0.019, mats["Mat_VehTrimBlack"], radial_segs=8, cap=False)
    # Center horn hub
    cm.add_cylinder('z', 0, 0, 0.01, 0.052, 0.044, 0.05, 14, mats["Mat_VehTrimBlack"])
    cm.add_cylinder('z', 0, 0, -0.016, 0.032, 0.032, 0.012, 12, mats["Mat_VehChrome"])
    spoke_mat = mats["Mat_VehChrome"] if spokes == 2 else mats["Mat_VehTrimBlack"]
    cm.add_tube([(-radius + 0.015, 0, 0), (radius - 0.015, 0, 0)], 0.014, spoke_mat, radial_segs=6)
    if spokes >= 3:
        cm.add_tube([(0, 0, 0), (0, -radius + 0.015, 0)], 0.014, spoke_mat, radial_segs=6)
    else:
        # Classic 1971 F-100 chrome horn ring arc
        ring_pts = [(math.cos(a) * radius * 0.72, math.sin(a) * radius * 0.72, -0.008) for a in np.linspace(math.pi * 1.05, math.pi * 1.95, 12)]
        cm.add_tube(ring_pts, 0.007, mats["Mat_VehChrome"], radial_segs=6)
    obj = cm.finish()
    obj.location = fl.t2b(*origin)
    obj.rotation_euler = (-0.28, 0.0, 0.0) if spokes == 3 else (-0.36, 0.0, 0.0)
    return obj


# ---------------------------------------------------------------------------
# VEHICLE 1: 1971 FORD F-100 RANGER XLT "BUMPSIDE" PICKUP TRUCK
# ---------------------------------------------------------------------------
def build_1971_f100_truck(col, mats):
    """Build modular 1971 Navy Blue Ford F-100 Ranger XLT pickup (`VehKit_Truck_*`)."""
    paint = mats["Mat_VehPaint_Truck"]
    chrome = mats["Mat_VehChrome"]
    blk = mats["Mat_VehTrimBlack"]
    grille_dark = mats["Mat_VehGrilleDark"]
    chassis = mats["Mat_VehChassis"]
    carpet = mats["Mat_VehCarpet"]
    headliner = mats["Mat_VehHeadliner"]
    dash_blk = mats["Mat_VehInterior"]
    wood = mats["Mat_VehWoodgrain"]

    # Main Body Tub (Hollow Cab + Sculpted Hood + Real Wheel-Arch Fenders + Styleside Bed + Bumpers + Interior)
    cm = CarMesh(col, "VehKit_Truck_Body")

    # 1. Steel ladder frame + muffler/exhaust pipe
    for sx in (-0.56, 0.56):
        cm.add_box_beveled(0.11, 0.16, 4.72, sx, 0.48, 0.0, chassis, bevel=0.012)
    for cz_c in (-1.9, -0.6, 0.5, 1.8):
        cm.add_box_beveled(1.12, 0.11, 0.14, 0.0, 0.48, cz_c, chassis, bevel=0.01)
    cm.add_tube([(0.44, 0.44, -0.35), (0.58, 0.42, -1.75), (0.68, 0.40, -2.52)], [0.032, 0.034, 0.036], chrome, radial_segs=8)

    # 2. Outer Bumpside Fenders & Bed Side Panels w/ True Semi-Circular Wheel Arches (z = -2.48 .. +2.48)
    # Front clip & rear bed z-stations (leaving cab doorway open -0.42 .. +0.66!)
    arch_centers = [(1.58, 0.42, 0.51), (-1.52, 0.42, 0.51)]
    front_z_samples = [
        (0.66, 0.98, 1.24, 0.985, 0.955, 0.915),
        (0.95, 0.98, 1.25, 0.995, 0.960, 0.920),
        (1.25, 0.99, 1.25, 0.995, 0.960, 0.920),
        (1.58, 1.00, 1.24, 0.995, 0.960, 0.920),
        (1.92, 0.98, 1.22, 0.990, 0.955, 0.915),
        (2.22, 0.96, 1.20, 0.980, 0.945, 0.905),
        (2.47, 0.94, 1.18, 0.960, 0.925, 0.890),
    ]
    bed_z_samples = [
        (-2.47, 0.96, 1.26, 0.975, 0.945, 0.905),
        (-2.15, 0.98, 1.27, 0.990, 0.955, 0.915),
        (-1.82, 0.99, 1.27, 0.995, 0.960, 0.920),
        (-1.52, 1.00, 1.27, 0.995, 0.960, 0.920),
        (-1.20, 0.99, 1.27, 0.995, 0.960, 0.920),
        (-0.85, 0.98, 1.27, 0.990, 0.955, 0.915),
        (-0.48, 0.98, 1.27, 0.985, 0.950, 0.910),
    ]
    for side in (-1.0, 1.0):
        build_arch_fender_side(cm, side, front_z_samples, 0.62, arch_centers[:1], 0.935, None, paint, chassis)
        build_arch_fender_side(cm, side, bed_z_samples, 0.62, arch_centers[1:], 0.935, None, paint, chassis)
        # Cab rocker sill beneath door + bright chrome Bumpside XLT beltline trim bar!
        cm.add_box_beveled(0.14, 0.14, 1.16, side * 0.90, 0.66, 0.12, paint, bevel=0.015)
        cm.add_box_beveled(0.032, 0.048, 1.78, side * 0.995, 0.99, 1.56, chrome, bevel=0.008)
        cm.add_box_beveled(0.032, 0.048, 1.98, side * 0.995, 0.99, -1.48, chrome, bevel=0.008)
        # Black XLT trim insert inside beltline chrome strip
        cm.add_box_beveled(0.036, 0.020, 1.74, side * 0.997, 0.99, 1.56, blk, bevel=0.003)
        cm.add_box_beveled(0.036, 0.020, 1.94, side * 0.997, 0.99, -1.48, blk, bevel=0.003)

    # 3. Sculpted Contoured Hood w/ Raised Center Power Dome & Flush Nose Apron (ZERO gap above grille!)
    build_crowned_panel(
        cm, 0.68, 2.47, 1.26, 1.20,
        hw_fn=lambda tz: 0.918 - 0.030 * tz,
        crown_fn=lambda tz, tx: (0.048 * math.exp(-((tx / 0.42) ** 2)) + 0.018 * (1.0 - tx * tx)) * min(1.0, (1.03 - tz) / 0.18),
        nx=14, nz=10, mat=paint, flip=False,
    )
    # Front hood nose header panel + chrome lip molding closing cleanly onto grille top
    cm.add_box_beveled(1.78, 0.11, 0.12, 0.0, 1.18, 2.42, paint, bevel=0.02)
    cm.add_box_beveled(1.78, 0.028, 0.035, 0.0, 1.20, 2.48, chrome, bevel=0.005)
    # Cowl & firewall closing engine bay cleanly at z = 0.68..0.82 + underside bay pan
    cm.add_box_beveled(1.80, 0.56, 0.18, 0.0, 0.96, 0.72, paint, bevel=0.02)
    cm.add_box_beveled(1.66, 0.12, 1.74, 0.0, 0.62, 1.58, chassis, bevel=0.015)

    # 4. Sculpted Hollow Single Cab (Floor, Back Bulkhead, Roof Crown, Chrome Drip Rails, A-Pillars & Wipers)
    cm.add_box_beveled(1.80, 0.06, 1.18, 0.0, 0.72, 0.12, carpet, bevel=0.01)
    cm.add_box_beveled(0.32, 0.11, 1.10, 0.0, 0.77, 0.16, carpet, bevel=0.025)
    cm.add_box_beveled(1.86, 0.64, 0.12, 0.0, 1.01, -0.44, paint, bevel=0.025)
    for sx in (-1, 1):
        cm.add_box_beveled(0.24, 0.62, 0.12, sx * 0.81, 1.63, -0.44, paint, bevel=0.02)
    cm.add_box_beveled(1.82, 0.12, 0.12, 0.0, 1.91, -0.44, paint, bevel=0.025)
    build_crowned_panel(
        cm, -0.48, 0.64, 1.93, 1.92,
        hw_fn=lambda tz: 0.90 - 0.05 * tz,
        crown_fn=lambda tz, tx: 0.048 * (1.0 - tx * tx) * math.sin(0.15 + tz * 2.5),
        nx=12, nz=8, mat=paint, flip=False,
    )
    cm.add_box_beveled(1.68, 0.03, 1.06, 0.0, 1.90, 0.09, headliner, bevel=0.01)
    for sx in (-1.0, 1.0):
        cm.add_tube([(sx * 0.90, 1.91, -0.46), (sx * 0.86, 1.91, 0.60), (sx * 0.89, 1.33, 0.74)], 0.013, chrome, radial_segs=8)
        cm.add_box_beveled(0.085, 0.59, 0.085, sx * 0.87, 1.62, 0.67, paint, bevel=0.018, rx=-0.27)
    cm.add_box_beveled(1.72, 0.035, 0.045, 0.0, 1.91, 0.62, chrome, bevel=0.006)
    for wx in (-0.36, 0.36):
        cm.add_tube([(wx - 0.22, 1.33, 0.79), (wx + 0.18, 1.36, 0.78)], 0.010, chrome, radial_segs=6)

    # 5. Detailed 1970s XLT Cab Interior (Dash, Woodgrain Bezel, Pedals, Floor Shifter, Bench Seat, Mirror, Visors)
    cm.add_box_beveled(1.74, 0.34, 0.38, 0.0, 1.21, 0.56, paint, bevel=0.025)
    cm.add_box_beveled(1.76, 0.06, 0.42, 0.0, 1.39, 0.58, dash_blk, bevel=0.02)
    cm.add_box_beveled(0.98, 0.22, 0.03, 0.24, 1.24, 0.37, wood, bevel=0.008)  # Ranger XLT woodgrain bezel
    cm.add_box_beveled(0.46, 0.18, 0.03, -0.48, 1.23, 0.37, wood, bevel=0.008)  # Glovebox plaque
    # Steering column sleeve & 3 metal pedals
    cm.add_cylinder('z', 0.48, 1.31, 0.42, 0.038, 0.034, 0.34, 10, blk)
    for px, pw in ((0.64, 0.07), (0.48, 0.09), (0.34, 0.05)):
        cm.add_box_beveled(pw, 0.10, 0.02, px, 0.88, 0.66, chrome, bevel=0.004, rx=-0.4)
    # Floor-mounted 4-speed chrome stick shift & ball knob
    cm.add_tube([(0.06, 0.76, 0.38), (0.06, 1.02, 0.34), (0.08, 1.23, 0.29)], 0.013, chrome, radial_segs=8)
    cm.add_cylinder('y', 0.08, 1.25, 0.29, 0.034, 0.030, 0.055, 10, blk)
    # Full-width pleated bench seat + rearview mirror + sun visors
    add_sculpted_bench_seat(cm, 1.66, 0.72, -0.05, 0.56, mats)
    cm.add_box_beveled(0.22, 0.055, 0.025, 0.0, 1.79, 0.54, blk, bevel=0.006)
    cm.add_box_beveled(0.20, 0.042, 0.008, 0.0, 1.79, 0.525, mats["Mat_VehMirror"], bevel=0.002)
    for sx in (-0.42, 0.42):
        cm.add_box_beveled(0.42, 0.09, 0.022, sx, 1.84, 0.54, mats["Mat_VehSeatDark"], bevel=0.006, rx=-0.18)

    # 6. Pickup Bed Floor, Ribbed Tonneau Cover & Stamped Ranger XLT Tailgate
    cm.add_box_beveled(1.74, 0.08, 1.98, 0.0, 0.70, -1.48, chassis, bevel=0.01)
    cm.add_box_beveled(1.74, 0.055, 1.96, 0.0, 1.29, -1.48, blk, bevel=0.018)  # Tonneau cover
    cm.add_box_beveled(1.76, 0.64, 0.10, 0.0, 0.96, -2.44, paint, bevel=0.025)  # Tailgate
    cm.add_box_beveled(1.48, 0.22, 0.03, 0.0, 1.04, -2.485, chrome, bevel=0.006)  # XLT Tailgate bright trim panel
    cm.add_box_beveled(1.44, 0.12, 0.035, 0.0, 1.04, -2.488, blk, bevel=0.004)   # Black inlay stripe

    # 7. Wraparound Chrome Front & Rear Bumpers w/ Vertical Bumperettes & Plates
    cm.add_box_beveled(2.04, 0.21, 0.19, 0.0, 0.54, 2.55, chrome, bevel=0.025)
    cm.add_box_beveled(1.98, 0.19, 0.17, 0.0, 0.54, -2.54, chrome, bevel=0.025)
    for sx in (-0.46, 0.46):
        cm.add_box_beveled(0.085, 0.30, 0.11, sx, 0.58, 2.63, chrome, bevel=0.012)
        cm.add_box_beveled(0.075, 0.16, 0.06, sx, 0.58, 2.67, blk, bevel=0.006)
    cm.add_box_beveled(0.30, 0.16, 0.028, 0.0, 0.54, 2.65, mats["Mat_VehPlate"], bevel=0.004)
    cm.add_box_beveled(0.30, 0.16, 0.028, 0.0, 0.54, -2.63, mats["Mat_VehPlate"], bevel=0.004)

    truck_body = cm.finish()

    # Separate Sub-Objects Parented to Body for Lighting / Glass / Animated Controls
    # Grille (Anodized 1971 Egg-Crate + Bright Surround)
    cg = CarMesh(col, "VehKit_Truck_Grille")
    cg.add_box_beveled(1.88, 0.50, 0.07, 0.0, 0.94, 2.47, chrome, bevel=0.015)
    cg.add_box_beveled(1.22, 0.36, 0.08, 0.0, 0.93, 2.475, grille_dark, bevel=0.008)
    for gx in (-0.48, -0.32, -0.16, 0.16, 0.32, 0.48):
        cg.add_box_beveled(0.018, 0.32, 0.09, gx, 0.93, 2.48, chrome, bevel=0.003)
    cg.add_box_beveled(1.26, 0.036, 0.10, 0.0, 0.90, 2.485, chrome, bevel=0.005)
    for sx in (-1, 1):
        # Stamped chrome headlight bezels around round buckets
        cg.add_box_beveled(0.28, 0.28, 0.08, sx * 0.76, 0.90, 2.48, chrome, bevel=0.014)
        cg.add_cylinder('z', sx * 0.76, 0.90, 2.485, 0.108, 0.108, 0.08, 18, grille_dark)
    cg.finish(parent=truck_body)

    # Round Sealed-Beam Headlights (Mat_VehHeadlight)
    ch = CarMesh(col, "VehKit_Truck_Headlights")
    for sx in (-1, 1):
        ch.add_cylinder('z', sx * 0.76, 0.90, 2.495, 0.092, 0.092, 0.085, 18, mats["Mat_VehHeadlight"])
    ch.finish(parent=truck_body)

    # Wraparound Amber Front Turn Signals & Fender Markers
    cb = CarMesh(col, "VehKit_Truck_Blinkers")
    for sx in (-1, 1):
        cb.add_box_beveled(0.26, 0.095, 0.095, sx * 0.76, 1.12, 2.48, mats["Mat_VehAmber"], bevel=0.01)
        cb.add_box_beveled(0.038, 0.065, 0.17, sx * 0.99, 1.08, 2.15, mats["Mat_VehAmber"], bevel=0.006)
    cb.finish(parent=truck_body)

    # Vertical Rear Taillights & Backup White Lenses
    ct = CarMesh(col, "VehKit_Truck_Taillights")
    for sx in (-1, 1):
        ct.add_box_beveled(0.14, 0.28, 0.08, sx * 0.89, 1.00, -2.47, mats["Mat_VehTaillight"], bevel=0.01)
        ct.add_box_beveled(0.038, 0.065, 0.17, sx * 0.99, 1.08, -2.18, mats["Mat_VehTaillight"], bevel=0.006)
    ct.finish(parent=truck_body)

    cr = CarMesh(col, "VehKit_Truck_ReverseLights")
    for sx in (-1, 1):
        cr.add_box_beveled(0.13, 0.08, 0.08, sx * 0.89, 0.81, -2.47, mats["Mat_VehReverse"], bevel=0.008)
    cr.finish(parent=truck_body)

    # Front & Rear Windshield Glass
    cgl = CarMesh(col, "VehKit_Truck_Glass")
    cgl.add_plane_quad((-0.82, 1.32, 0.75), (0.82, 1.32, 0.75), (0.80, 1.90, 0.59), (-0.80, 1.90, 0.59), mats["Mat_VehGlass"])
    cgl.add_plane_quad((-0.70, 1.34, -0.44), (0.70, 1.34, -0.44), (0.70, 1.85, -0.44), (-0.70, 1.85, -0.44), mats["Mat_VehGlass"])
    cgl.finish(parent=truck_body)

    # Backlit Gauge Cluster + Dome Light
    cd = CarMesh(col, "VehKit_Truck_Dash")
    cd.add_plane_quad((0.68, 1.15, 0.36), (-0.22, 1.15, 0.36), (-0.22, 1.34, 0.36), (0.68, 1.34, 0.36), mats["Mat_VehDash"])
    cd.finish(parent=truck_body)

    cdm = CarMesh(col, "VehKit_Truck_Dome")
    cdm.add_box_beveled(0.20, 0.025, 0.13, 0.0, 1.875, 0.12, mats["Mat_VehDome"], bevel=0.006)
    cdm.finish(parent=truck_body)

    # Steering Wheel (exact pivot match to vehicles.js: (0.48, 1.38, 0.28))
    build_steering_wheel(col, "VehKit_Truck_SteerWheel", (0.48, 1.38, 0.28), 0.19, 2, mats).parent = truck_body

    # Hinged Left/Right Cab Doors pivoted at (sx * 0.95, 1.00, 0.66)
    for key, sx in (("FL", 1.0), ("FR", -1.0)):
        cm_d = CarMesh(col, f"VehKit_Truck_Door{key}", origin=(sx * 0.95, 1.00, 0.66))
        d_len = 1.08
        mid_z = 0.66 - d_len * 0.5
        # Sculpted Bumpside outer door skin + recessed lower rock guard
        cm_d.add_box_beveled(0.065, 0.66, d_len - 0.02, sx * 0.95, 1.00, mid_z, paint, bevel=0.015)
        cm_d.add_box_beveled(0.028, 0.048, d_len - 0.04, sx * 0.992, 0.99, mid_z, chrome, bevel=0.006)
        cm_d.add_box_beveled(0.034, 0.020, d_len - 0.08, sx * 0.994, 0.99, mid_z, blk, bevel=0.003)
        cm_d.add_box_beveled(0.04, 0.042, 0.14, sx * 0.995, 1.18, 0.66 - d_len + 0.18, chrome, bevel=0.008)
        # Interior door card + padded armrest + window crank
        cm_d.add_box_beveled(0.045, 0.58, d_len - 0.08, sx * 0.905, 1.00, mid_z, mats["Mat_VehDoorCard"], bevel=0.01)
        cm_d.add_box_beveled(0.065, 0.065, 0.42, sx * 0.875, 1.04, mid_z + 0.02, mats["Mat_VehSeatDark"], bevel=0.012)
        # Upper window frame + vent divider + tinted glass
        cm_d.add_box_beveled(0.05, 0.055, d_len - 0.08, sx * 0.91, 1.88, mid_z - 0.02, paint, bevel=0.01)
        cm_d.add_box_beveled(0.05, 0.58, 0.055, sx * 0.91, 1.60, 0.66 - d_len + 0.05, paint, bevel=0.01)
        cm_d.add_box_beveled(0.03, 0.56, 0.028, sx * 0.91, 1.60, 0.40, chrome, bevel=0.005)  # 70s vent window divider
        cm_d.add_plane_quad(
            (sx * 0.91, 1.32, 0.66 - d_len + 0.08),
            (sx * 0.91, 1.32, 0.60),
            (sx * 0.91, 1.86, 0.54),
            (sx * 0.91, 1.86, 0.66 - d_len + 0.08),
            mats["Mat_VehGlass"],
        )
        # Iconic 1970s Tripod Tow Side Mirror mounted to door!
        cm_d.add_tube([(sx * 0.97, 1.44, 0.48), (sx * 1.16, 1.44, 0.44)], 0.012, chrome, radial_segs=6)
        cm_d.add_tube([(sx * 0.97, 1.24, 0.48), (sx * 1.16, 1.41, 0.44)], 0.011, chrome, radial_segs=6)
        cm_d.add_box_beveled(0.055, 0.22, 0.14, sx * 1.17, 1.44, 0.44, chrome, bevel=0.012)
        cm_d.add_plane_quad((sx * 1.15, 1.35, 0.38), (sx * 1.15, 1.35, 0.50), (sx * 1.15, 1.53, 0.50), (sx * 1.15, 1.53, 0.38), mats["Mat_VehMirror"])
        cm_d.finish(parent=truck_body)

    return truck_body


# ---------------------------------------------------------------------------
# VEHICLE 2: 1996 FORD CROWN VICTORIA 4-DOOR AMERICAN SEDAN
# ---------------------------------------------------------------------------
def build_1996_crown_vic_sedan(col, mats):
    """Build modular 1996 Forest Green Crown Victoria 4-door sedan (`VehKit_Sedan_*`)."""
    paint = mats["Mat_VehPaint_Sedan"]
    chrome = mats["Mat_VehChrome"]
    blk = mats["Mat_VehTrimBlack"]
    grille_dark = mats["Mat_VehGrilleDark"]
    chassis = mats["Mat_VehChassis"]
    carpet = mats["Mat_VehCarpet"]
    headliner = mats["Mat_VehHeadliner"]
    dash_blk = mats["Mat_VehInterior"]

    cm = CarMesh(col, "VehKit_Sedan_Body")

    # 1. Underbody tray + dual chrome exhaust tips
    cm.add_box_beveled(1.66, 0.14, 4.32, 0.0, 0.34, 0.0, chassis, bevel=0.02)
    for sx in (-0.48, 0.48):
        cm.add_tube([(sx, 0.33, -1.75), (sx, 0.34, -2.36)], 0.028, chrome, radial_segs=8)

    # 2. Contoured Aero Front & Rear Fender Flanks w/ Real Wheel Arches (seamless flush edge to hood & trunk!)
    arch_centers = [(1.42, 0.34, 0.42), (-1.42, 0.34, 0.42)]
    front_z_samples = [
        (0.90, 0.72, 1.00, 0.925, 0.905, 0.855),
        (1.18, 0.72, 1.00, 0.935, 0.910, 0.852),
        (1.42, 0.73, 0.98, 0.935, 0.910, 0.844),
        (1.72, 0.72, 0.94, 0.925, 0.895, 0.825),
        (2.02, 0.70, 0.89, 0.905, 0.870, 0.802),
        (2.26, 0.67, 0.84, 0.870, 0.830, 0.780),
    ]
    rear_z_samples = [
        (-2.26, 0.70, 0.95, 0.880, 0.845, 0.790),
        (-1.92, 0.72, 0.98, 0.915, 0.885, 0.818),
        (-1.68, 0.72, 0.99, 0.930, 0.900, 0.836),
        (-1.42, 0.73, 1.00, 0.935, 0.905, 0.848),
        (-1.14, 0.72, 1.00, 0.930, 0.905, 0.855),
        (-0.98, 0.72, 1.00, 0.925, 0.905, 0.855),
    ]
    for side in (-1.0, 1.0):
        build_arch_fender_side(cm, side, front_z_samples, 0.42, arch_centers[:1], 0.865, None, paint, chassis)
        build_arch_fender_side(cm, side, rear_z_samples, 0.42, arch_centers[1:], 0.865, None, paint, chassis)
        cm.add_box_beveled(0.13, 0.14, 2.02, side * 0.84, 0.44, -0.05, paint, bevel=0.02)
        cm.add_box_beveled(0.025, 0.045, 0.42, side * 0.935, 0.56, 1.98, blk, bevel=0.005)
        cm.add_box_beveled(0.025, 0.045, 0.52, side * 0.925, 0.56, -1.98, blk, bevel=0.005)

    # 3. Sculpted Tapered Aero Hood (z = 0.88 .. 2.27) & Notchback Trunk Decklid (z = -2.27 .. -1.16) — ZERO slit gaps!
    build_crowned_panel(
        cm, 0.88, 2.27, 1.03, 0.86,
        hw_fn=lambda tz: 0.855 - 0.075 * (tz ** 1.4),
        crown_fn=lambda tz, tx: (0.036 * math.exp(-((tx / 0.50) ** 2)) + 0.015 * (1.0 - tx * tx)) * min(1.0, (1.03 - tz) / 0.18),
        nx=14, nz=10, mat=paint, flip=False,
    )
    build_crowned_panel(
        cm, -2.27, -1.16, 0.97, 1.03,
        hw_fn=lambda tz: 0.79 + 0.065 * tz,
        crown_fn=lambda tz, tx: 0.022 * (1.0 - tx * tx),
        nx=12, nz=6, mat=paint, flip=False,
    )
    # Full front fascia core + rear taillight valence core closing ALL under-hood/trunk gaps!
    cm.add_box_beveled(1.66, 0.44, 0.18, 0.0, 0.70, 0.90, paint, bevel=0.015)
    cm.add_box_beveled(1.64, 0.34, 0.18, 0.0, 0.72, 2.20, paint, bevel=0.02)
    cm.add_box_beveled(1.64, 0.46, 0.18, 0.0, 0.77, -2.20, paint, bevel=0.02)
    cm.add_box_beveled(1.56, 0.10, 1.34, 0.0, 0.42, 1.56, chassis, bevel=0.01)

    # 4. Hollow Sedan Cabin Interior (Floor, Console, Shifter, Wraparound Dash, 4 Sculpted Seats, Visors, Mirror)
    cm.add_box_beveled(1.58, 0.04, 2.02, 0.0, 0.44, -0.06, carpet, bevel=0.008)
    cm.add_box_beveled(0.28, 0.13, 1.98, 0.0, 0.51, -0.06, carpet, bevel=0.025)
    # Center console + cupholders + PRNDL automatic shifter
    cm.add_box_beveled(0.25, 0.24, 0.86, 0.0, 0.67, 0.28, dash_blk, bevel=0.025)
    cm.add_cylinder('y', 0.0, 0.88, 0.48, 0.014, 0.018, 0.22, 8, chrome)
    cm.add_box_beveled(0.085, 0.042, 0.045, 0.0, 0.98, 0.46, blk, bevel=0.01)
    # Wraparound 1996 Crown Vic Dashboard & Steering Column + Pedals
    cm.add_box_beveled(1.60, 0.34, 0.42, 0.0, 0.88, 0.83, dash_blk, bevel=0.028)
    cm.add_box_beveled(1.62, 0.06, 0.46, 0.0, 1.05, 0.85, blk, bevel=0.025)
    cm.add_cylinder('z', 0.42, 0.95, 0.64, 0.036, 0.042, 0.32, 10, blk)
    cm.add_box_beveled(0.06, 0.11, 0.02, 0.32, 0.56, 0.86, blk, bevel=0.004, rx=-0.35)
    cm.add_box_beveled(0.10, 0.08, 0.02, 0.44, 0.58, 0.86, blk, bevel=0.004, rx=-0.35)
    # 2 Front Bucket Seats + Contoured Rear Bench w/ Center Armrest & Headrests
    add_sculpted_bucket_seat(cm, 0.42, 0.44, 0.08, mats)
    add_sculpted_bucket_seat(cm, -0.42, 0.44, 0.08, mats)
    add_sculpted_bench_seat(cm, 1.46, 0.44, -0.74, 0.52, mats)
    cm.add_box_beveled(0.22, 0.11, 0.36, 0.0, 0.76, -0.74, mats["Mat_VehSeatDark"], bevel=0.02)
    for rx_h in (-0.42, 0.42):
        cm.add_box_beveled(0.24, 0.16, 0.09, rx_h, 1.21, -1.03, mats["Mat_VehSeatDark"], bevel=0.025)
    cm.add_box_beveled(1.48, 0.06, 0.34, 0.0, 1.03, -1.16, dash_blk, bevel=0.015)

    # 5. Formal Curved Greenhouse Roof, Pillars, Headliner, Mirror, Visors & Wipers
    build_crowned_panel(
        cm, -1.12, 0.76, 1.54, 1.54,
        hw_fn=lambda tz: 0.76 + 0.02 * math.sin(tz * math.pi),
        crown_fn=lambda tz, tx: 0.042 * (1.0 - tx * tx) * math.sin(0.12 + tz * 2.6),
        nx=12, nz=8, mat=paint, flip=False,
    )
    cm.add_box_beveled(1.46, 0.03, 1.76, 0.0, 1.50, -0.15, headliner, bevel=0.01)
    cm.add_box_beveled(0.21, 0.055, 0.025, 0.0, 1.38, 0.68, blk, bevel=0.006)
    cm.add_box_beveled(0.19, 0.042, 0.008, 0.0, 1.38, 0.665, mats["Mat_VehMirror"], bevel=0.002)
    for sx in (-0.42, 0.42):
        cm.add_box_beveled(0.40, 0.09, 0.02, sx, 1.44, 0.72, headliner, bevel=0.006, rx=-0.18)
    for sx in (-1.0, 1.0):
        # Sculpted A-pillar, slim B-pillar, formal C-pillar recessed flush into roof line
        cm.add_box_beveled(0.070, 0.56, 0.080, sx * 0.75, 1.27, 0.91, paint, bevel=0.015, rx=-0.62)
        cm.add_box_beveled(0.085, 0.56, 0.120, sx * 0.78, 1.24, -0.08, blk, bevel=0.014)
        cm.add_box_beveled(0.080, 0.58, 0.140, sx * 0.75, 1.27, -1.16, paint, bevel=0.016, rx=0.56)
    for wx in (-0.34, 0.34):
        cm.add_tube([(wx - 0.20, 1.04, 1.08), (wx + 0.18, 1.07, 1.06)], 0.009, blk, radial_segs=6)

    # 6. Contoured Front & Rear Wraparound Bumpers + Lower Air Dam + Plates
    cm.add_box_beveled(1.84, 0.22, 0.21, 0.0, 0.48, 2.29, paint, bevel=0.035)
    cm.add_box_beveled(1.86, 0.06, 0.22, 0.0, 0.53, 2.30, blk, bevel=0.008)  # Rubbing strip
    cm.add_box_beveled(1.84, 0.22, 0.21, 0.0, 0.48, -2.29, paint, bevel=0.035)
    cm.add_box_beveled(1.86, 0.06, 0.22, 0.0, 0.53, -2.30, blk, bevel=0.008)
    cm.add_box_beveled(0.32, 0.16, 0.028, 0.0, 0.47, 2.39, mats["Mat_VehPlate"], bevel=0.004)
    cm.add_box_beveled(0.32, 0.16, 0.028, 0.0, 0.72, -2.30, mats["Mat_VehPlate"], bevel=0.004)

    sedan_body = cm.finish()

    # Sub-Objects Parented to Body: Grille, Composite Headlights, Blinkers, Taillights, Reverse, Glass, Dash, Dome, SteerWheel
    cg = CarMesh(col, "VehKit_Sedan_Grille")
    cg.add_box_beveled(0.84, 0.22, 0.08, 0.0, 0.74, 2.27, chrome, bevel=0.015)
    cg.add_box_beveled(0.76, 0.17, 0.085, 0.0, 0.74, 2.275, grille_dark, bevel=0.008)
    for gx in (-0.30, -0.20, -0.10, 0.0, 0.10, 0.20, 0.30):
        cg.add_box_beveled(0.014, 0.16, 0.09, gx, 0.74, 2.28, chrome, bevel=0.002)
    cg.add_box_beveled(0.78, 0.02, 0.092, 0.0, 0.74, 2.28, chrome, bevel=0.003)
    cg.finish(parent=sedan_body)

    ch = CarMesh(col, "VehKit_Sedan_Headlights")
    for sx in (-1, 1):
        ch.add_box_beveled(0.34, 0.16, 0.08, sx * 0.61, 0.74, 2.26, mats["Mat_VehHeadlight"], bevel=0.014)
    ch.finish(parent=sedan_body)

    cb = CarMesh(col, "VehKit_Sedan_Blinkers")
    for sx in (-1, 1):
        cb.add_box_beveled(0.11, 0.15, 0.10, sx * 0.83, 0.74, 2.24, mats["Mat_VehAmber"], bevel=0.012)
    cb.finish(parent=sedan_body)

    ct = CarMesh(col, "VehKit_Sedan_Taillights")
    for sx in (-1, 1):
        ct.add_box_beveled(0.46, 0.16, 0.08, sx * 0.64, 0.79, -2.26, mats["Mat_VehTaillight"], bevel=0.015)
    ct.finish(parent=sedan_body)

    cr = CarMesh(col, "VehKit_Sedan_ReverseLights")
    for sx in (-1, 1):
        cr.add_box_beveled(0.18, 0.10, 0.085, sx * 0.30, 0.79, -2.26, mats["Mat_VehReverse"], bevel=0.008)
    cr.finish(parent=sedan_body)

    cgl = CarMesh(col, "VehKit_Sedan_Glass")
    cgl.add_plane_quad((-0.74, 1.04, 1.12), (0.74, 1.04, 1.12), (0.72, 1.52, 0.74), (-0.72, 1.52, 0.74), mats["Mat_VehGlass"])
    cgl.add_plane_quad((-0.72, 1.52, -1.06), (0.72, 1.52, -1.06), (0.74, 1.04, -1.36), (-0.74, 1.04, -1.36), mats["Mat_VehGlass"])
    cgl.finish(parent=sedan_body)

    cd = CarMesh(col, "VehKit_Sedan_Dash")
    cd.add_plane_quad((0.66, 0.85, 0.625), (-0.22, 0.85, 0.625), (-0.22, 1.04, 0.625), (0.66, 1.04, 0.625), mats["Mat_VehDash"])
    cd.finish(parent=sedan_body)

    cdm = CarMesh(col, "VehKit_Sedan_Dome")
    cdm.add_box_beveled(0.20, 0.025, 0.13, 0.0, 1.485, 0.06, mats["Mat_VehDome"], bevel=0.006)
    cdm.finish(parent=sedan_body)

    # Steering Wheel (exact pivot match to vehicles.js: (0.42, 1.01, 0.49))
    build_steering_wheel(col, "VehKit_Sedan_SteerWheel", (0.42, 1.01, 0.49), 0.16, 3, mats).parent = sedan_body

    # 4 Hinged Side Doors (FL, FR, RL, RR pivoted at (sx * 0.89, 0.76, hingeZ))
    door_specs = [
        ("FL", 1.0, 0.92, 1.00, True),
        ("FR", -1.0, 0.92, 1.00, True),
        ("RL", 1.0, -0.10, 0.96, False),
        ("RR", -1.0, -0.10, 0.96, False),
    ]
    for key, sx, hinge_z, d_len, has_mirror in door_specs:
        cm_d = CarMesh(col, f"VehKit_Sedan_Door{key}", origin=(sx * 0.89, 0.76, hinge_z))
        mid_z = hinge_z - d_len * 0.5
        cm_d.add_box_beveled(0.06, 0.52, d_len - 0.03, sx * 0.89, 0.76, mid_z, paint, bevel=0.015)
        cm_d.add_box_beveled(0.024, 0.042, d_len - 0.05, sx * 0.925, 0.68, mid_z, chrome, bevel=0.005)
        cm_d.add_box_beveled(0.032, 0.038, 0.14, sx * 0.93, 0.88, hinge_z - d_len + 0.18, chrome, bevel=0.006)
        cm_d.add_box_beveled(0.04, 0.46, d_len - 0.09, sx * 0.85, 0.76, mid_z, mats["Mat_VehDoorCard"], bevel=0.01)
        cm_d.add_box_beveled(0.065, 0.06, d_len * 0.44, sx * 0.82, 0.78, mid_z, dash_blk, bevel=0.01)
        # Upper tumbled-in sash frame + tinted door window glass
        cm_d.add_box_beveled(0.05, 0.05, d_len - 0.06, sx * 0.83, 1.48, mid_z, paint, bevel=0.01)
        cm_d.add_box_beveled(0.05, 0.48, 0.05, sx * 0.84, 1.25, hinge_z - d_len + 0.05, blk, bevel=0.008)
        cm_d.add_plane_quad(
            (sx * 0.84, 1.02, hinge_z - d_len + 0.06),
            (sx * 0.84, 1.02, hinge_z - 0.06),
            (sx * 0.84, 1.47, hinge_z - 0.06),
            (sx * 0.84, 1.47, hinge_z - d_len + 0.06),
            mats["Mat_VehGlass"],
        )
        if has_mirror:
            cm_d.add_box_beveled(0.15, 0.095, 0.105, sx * 0.99, 1.04, hinge_z - 0.18, paint, bevel=0.018)
            cm_d.add_plane_quad((sx * 0.95, 1.00, hinge_z - 0.235), (sx * 1.05, 1.00, hinge_z - 0.235), (sx * 1.05, 1.08, hinge_z - 0.235), (sx * 0.95, 1.08, hinge_z - 0.235), mats["Mat_VehMirror"])
        cm_d.finish(parent=sedan_body)

    return sedan_body


# ---------------------------------------------------------------------------
# Multi-Angle Studio Previews + Blend/GLB Builder Entrypoint
# ---------------------------------------------------------------------------
def render_vehicle_previews(
    preview_dir="/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535",
    batch=1,
):
    sc = bpy.context.scene
    cam_obj = bpy.data.objects.get("PreviewCam")
    cam_data = cam_obj.data if cam_obj else None
    if not cam_obj:
        return

    def rv(fname, eye_t, target_t, lens=42.0):
        eye_b = fl.t2b(*eye_t)
        tgt_b = fl.t2b(*target_t)
        cam_obj.location = eye_b
        cam_obj.rotation_euler = (tgt_b - eye_b).to_track_quat('-Z', 'Y').to_euler()
        cam_data.lens = lens
        sc.render.filepath = os.path.join(preview_dir, fname)
        bpy.ops.render.render(write_still=True)

    os.makedirs(preview_dir, exist_ok=True)
    if batch == 1:
        # Stage 1 (x=0): 1971 Navy Blue F-100 Hero; Stage 2 (x=20): 1996 Forest Green Crown Vic Hero
        rv("veh_preview_01_truck_hero.png", (-4.8, 2.25, 5.4), (0.0, 1.05, 0.0), lens=44.0)
        rv("veh_preview_02_sedan_hero.png", (15.4, 2.05, 5.2), (20.0, 0.85, 0.0), lens=44.0)
    elif batch == 2:
        # Stage 3 (x=40): Front Grille & Rear Taillight comparison; Stage 4 (x=60): Swung Open Doors & Interiors
        rv("veh_preview_03_front_rear_comparison.png", (42.8, 2.35, 6.8), (40.0, 0.90, 0.0), lens=42.0)
        rv("veh_preview_04_interiors_open_doors.png", (56.2, 2.85, 4.2), (60.0, 1.05, 0.1), lens=36.0)
    elif batch == 3:
        # Stage 5 (x=80): Tight Macro on Steelie + Dog-Dish vs 5-Spoke Alloy + Brake Disc/Caliper & Arches
        rv("veh_preview_05_wheels_detail_closeup.png", (79.1, 0.56, 2.35), (80.0, 0.42, 0.0), lens=50.0)
        # Stage 6 (x=100): Full Color Lineup (Navy Truck, Red Truck, Green Sedan, Silver Sedan, White Sedan)
        rv("veh_preview_06_fleet_colors.png", (98.0, 3.8, 12.2), (100.0, 0.95, 0.0), lens=38.0)


def build_from_vehicles(
    blend_path="/home/yogesh/Videos/FROM/assets/blender/vehicles_kit.blend",
    preview_dir="/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535",
    setup_preview=True,
    render_batch=None,
    export_glb_path=None,
):
    cols = fl.new_scene(
        "VehKit_Truck_Col",
        "VehKit_Sedan_Col",
        "VehKit_Wheels_Col",
        "Preview_Studio",
    )
    rng = np.random.default_rng(1971)
    mats_reg = fl.Mats()

    def reg_pbr(name, fn, metallic=0.0, roughness=0.5, nrm_strength=1.0, double=False):
        res = fn()
        if len(res) == 3:
            c, n, r = res
            r_img = fl.make_img(f"tex_{name}_r", r, fmt='PNG', noncolor=True)
        else:
            c, n = res
            r_img = None
        c_img = fl.make_img(f"tex_{name}_c", c, fmt='JPEG', noncolor=False)
        n_img = fl.make_img(f"tex_{name}_n", n, fmt='PNG', noncolor=True)
        return mats_reg.add(
            name, metallic=metallic, roughness=roughness,
            img=c_img, nrm=n_img, rough_img=r_img, nrm_strength=nrm_strength, double=double,
        )

    # Neutral light automotive clearcoat paints so runtime hex tinting matches every car color cleanly!
    mats_reg.add("Mat_VehChrome", color=srgb(0.86, 0.89, 0.92), metallic=0.92, roughness=0.16)
    mats_reg.add("Mat_VehTrimBlack", color=srgb(0.11, 0.12, 0.14), metallic=0.15, roughness=0.56)
    mats_reg.add("Mat_VehGrilleDark", color=srgb(0.08, 0.09, 0.11), metallic=0.35, roughness=0.68)
    mats_reg.add("Mat_VehChassis", color=srgb(0.09, 0.10, 0.11), metallic=0.25, roughness=0.82)
    mats_reg.add("Mat_VehInterior", color=srgb(0.17, 0.18, 0.20), roughness=0.86)
    mats_reg.add("Mat_VehCarpet", color=srgb(0.12, 0.13, 0.14), roughness=0.96)
    mats_reg.add("Mat_VehHeadliner", color=srgb(0.66, 0.64, 0.59), roughness=0.92)
    mats_reg.add("Mat_VehDoorCard", color=srgb(0.21, 0.22, 0.24), roughness=0.84)
    mats_reg.add("Mat_VehWoodgrain", color=srgb(0.32, 0.17, 0.08), roughness=0.45)
    mats_reg.add("Mat_VehMirror", color=srgb(0.75, 0.83, 0.88), metallic=0.92, roughness=0.06)
    mats_reg.add("Mat_VehPlate", color=srgb(0.87, 0.89, 0.85), roughness=0.58)
    mat_glass = mats_reg.add("Mat_VehGlass", color=srgb(0.65, 0.78, 0.84), metallic=0.12, roughness=0.05, alpha=0.22, double=True)
    if hasattr(mat_glass, "surface_render_method"):
        mat_glass.surface_render_method = 'BLENDED'
    mats_reg.add("Mat_VehSteelie", color=srgb(0.60, 0.64, 0.68), metallic=0.58, roughness=0.42)
    mats_reg.add("Mat_VehAlloy", color=srgb(0.74, 0.78, 0.82), metallic=0.82, roughness=0.26)
    mats_reg.add("Mat_VehRotor", color=srgb(0.55, 0.57, 0.60), metallic=0.88, roughness=0.34)
    mats_reg.add("Mat_VehRedAccent", color=srgb(0.68, 0.10, 0.08), metallic=0.45, roughness=0.38)

    # Emissive lighting surfaces (toggled & brightened dynamically in Three.js)
    mats_reg.add("Mat_VehAmber", color=srgb(0.84, 0.44, 0.06), roughness=0.28)
    mats_reg.add("Mat_VehTaillight", color=srgb(0.52, 0.06, 0.06), roughness=0.28)
    mats_reg.add("Mat_VehReverse", color=srgb(0.82, 0.84, 0.86), roughness=0.25)
    mats_reg.add("Mat_VehDome", color=srgb(0.92, 0.88, 0.76), roughness=0.28)
    img_dash = fl.make_img("tex_veh_dash", fl.tex_dash_gauges(512, 128), fmt='JPEG')
    mats_reg.add("Mat_VehDash", img=img_dash, roughness=0.38, emit=srgb(0.65, 0.90, 0.72), emit_strength=0.15, emit_img=True)

    reg_pbr("Mat_VehHeadlight", lambda: fl.tex_headlight_lens_pbr(rng, 256), metallic=0.25, roughness=0.14, nrm_strength=0.9)
    reg_pbr("Mat_VehPaint_Truck", lambda: fl.tex_car_paint_pbr(rng, 512, (0.94, 0.94, 0.94), dust=0.16), metallic=0.42, roughness=0.32, nrm_strength=0.45)
    reg_pbr("Mat_VehPaint_Sedan", lambda: fl.tex_car_paint_pbr(rng, 512, (0.94, 0.94, 0.94), dust=0.10), metallic=0.38, roughness=0.28, nrm_strength=0.40)
    reg_pbr("Mat_VehTire", lambda: fl.tex_tire_tread_pbr(rng, 512), roughness=0.88, nrm_strength=1.2)
    reg_pbr("Mat_VehSeat", lambda: fl.tex_vinyl_pleats_pbr(rng, 512, (0.28, 0.25, 0.23)), roughness=0.76, nrm_strength=0.95)
    reg_pbr("Mat_VehSeatDark", lambda: fl.tex_vinyl_pleats_pbr(rng, 512, (0.19, 0.17, 0.16)), roughness=0.78, nrm_strength=0.85)

    mats = mats_reg.m

    # Build Kit Master Assets
    truck_master = build_1971_f100_truck(cols["VehKit_Truck_Col"], mats)
    sedan_master = build_1996_crown_vic_sedan(cols["VehKit_Sedan_Col"], mats)
    truck_wheel = build_detailed_wheel(cols["VehKit_Wheels_Col"], "VehKit_Truck_Wheel", 0.42, 0.26, mats, style="steelie")
    sedan_wheel = build_detailed_wheel(cols["VehKit_Wheels_Col"], "VehKit_Sedan_Wheel", 0.34, 0.22, mats, style="alloy")

    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    if setup_preview:
        for kn in ("VehKit_Truck_Col", "VehKit_Sedan_Col", "VehKit_Wheels_Col"):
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
        sc.view_settings.exposure = 0.15

        world = bpy.data.worlds.new("VehStudioWorld")
        sc.world = world
        world.use_nodes = True
        nt = world.node_tree
        nt.nodes.clear()
        bg = nt.nodes.new("ShaderNodeBackground")
        bg.inputs["Color"].default_value = srgb(0.10, 0.11, 0.13)
        bg.inputs["Strength"].default_value = 0.90
        out = nt.nodes.new("ShaderNodeOutputWorld")
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

        # Studio cyclorama floors + crisp automotive softbox overhead + key/fill/rim lights for every stage
        mb_stage = fl.MB(pcol, "Preview_StudioStage", mats_reg)
        mats_reg.add("Mat_StudioRoad", color=srgb(0.14, 0.145, 0.155), roughness=0.48)
        for sx in (0.0, 20.0, 40.0, 60.0, 80.0, 100.0):
            mb_stage.box(24.0, 0.2, 20.0, sx, -0.10, 0.0, "Mat_StudioRoad")
            mb_stage.box(24.0, 7.0, 0.2, sx, 3.40, -7.8, "Mat_StudioRoad")
            mb_stage.box(0.2, 7.0, 20.0, sx + 11.8, 3.40, 0.0, "Mat_StudioRoad")
            for lname, energy, col_rgb, loc_t, tgt_t, sz in [
                (f"SoftTop_{int(sx)}", 1200.0, (1.00, 0.98, 0.95), (sx, 5.2, 1.5), (sx, 0.8, 0.0), 8.0),
                (f"Key_{int(sx)}",     950.0,  (1.00, 0.95, 0.90), (sx - 4.5, 3.6, 5.8), (sx, 0.8, 0.0), 5.0),
                (f"Fill_{int(sx)}",    520.0,  (0.80, 0.88, 1.00), (sx + 5.0, 2.8, 5.2), (sx, 0.8, 0.0), 5.5),
            ]:
                ld = bpy.data.lights.new(lname, 'AREA')
                ld.energy = energy
                ld.color = col_rgb
                ld.size = sz
                lo = bpy.data.objects.new(lname, ld)
                eb, tb = fl.t2b(*loc_t), fl.t2b(*tgt_t)
                lo.location = eb
                lo.rotation_euler = (tb - eb).to_track_quat('-Z', 'Y').to_euler()
                pcol.objects.link(lo)
        mb_stage.finish()

        # Paint tint helper per preview vehicle
        paint_cache = {}
        def make_tinted_paint(hex_col, is_truck):
            key = (hex_col, is_truck)
            if key not in paint_cache:
                base_m = mats["Mat_VehPaint_Truck"] if is_truck else mats["Mat_VehPaint_Sedan"]
                cm_p = base_m.copy()
                r, g, b = hex_rgb(hex_col)
                # Multiply tint cleanly via Hue/Saturation/Value or RGB Mix in Blender node tree for preview accuracy
                nt_m = cm_p.node_tree
                bsdf = next(n for n in nt_m.nodes if n.type == 'BSDF_PRINCIPLED')
                tex_node = next((n for n in nt_m.nodes if n.type == 'TEX_IMAGE' and n.outputs['Color'].is_linked), None)
                mix_n = nt_m.nodes.new("ShaderNodeMix")
                mix_n.data_type = 'RGBA'
                mix_n.blend_type = 'MULTIPLY'
                mix_n.inputs["Factor"].default_value = 1.0
                mix_n.inputs[7].default_value = srgb(r, g, b)
                if tex_node:
                    nt_m.links.new(tex_node.outputs["Color"], mix_n.inputs[6])
                else:
                    mix_n.inputs[6].default_value = (1, 1, 1, 1)
                nt_m.links.new(mix_n.outputs[2], bsdf.inputs["Base Color"])
                paint_cache[key] = cm_p
            return paint_cache[key]

        def clone_veh_part(src_obj, name, parent, paint_override=None, loc=(0, 0, 0), rot=(0, 0, 0)):
            ob = bpy.data.objects.new(name, src_obj.data.copy())
            ob.location = ch_loc = (fl.t2b(*loc) if loc is not None else src_obj.location.copy())
            ob.rotation_euler = rot if rot is not None else src_obj.rotation_euler.copy()
            pcol.objects.link(ob)
            if parent is not None:
                ob.parent = parent
            if paint_override is not None:
                src_p = mats["Mat_VehPaint_Truck"] if "Truck" in src_obj.name else mats["Mat_VehPaint_Sedan"]
                for i, slot in enumerate(ob.data.materials):
                    if slot == src_p:
                        ob.data.materials[i] = paint_override
            for ch in src_obj.children:
                clone_veh_part(ch, f"{name}_{ch.name}", ob, paint_override=paint_override, loc=None, rot=None)
            return ob

        def spawn_preview_vehicle(kind, wx, wz, yaw_deg, color_hex, doors_open=False, steer_deg=0.0):
            root = bpy.data.objects.new(f"Prev_{kind}_{int(wx)}", None)
            root.location = fl.t2b(wx, 0.0, wz)
            root.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
            pcol.objects.link(root)

            is_truck = (kind == "truck")
            pm = make_tinted_paint(color_hex, is_truck)
            src_body = truck_master if is_truck else sedan_master
            src_wheel = truck_wheel if is_truck else sedan_wheel
            body_inst = clone_veh_part(src_body, f"Body_{kind}_{int(wx)}", root, paint_override=pm)

            # Open doors / turn steering wheel on showcase
            if doors_open:
                for ch in body_inst.children:
                    if "_DoorFL" in ch.name or "_DoorRL" in ch.name:
                        ch.rotation_euler = (0, 0, math.radians(-52))
                    elif "_DoorFR" in ch.name or "_DoorRR" in ch.name:
                        ch.rotation_euler = (0, 0, math.radians(52))

            half_track = 0.94 if is_truck else 0.88
            wy = 0.42 if is_truck else 0.34
            wz_list = [1.58, -1.52] if is_truck else [1.42, -1.42]
            for wz_w in wz_list:
                for sx in (-1.0, 1.0):
                    w_obj = bpy.data.objects.new(f"W_{kind}_{int(wx)}_{sx}_{wz_w}", src_wheel.data)
                    w_obj.location = fl.t2b(sx * half_track, wy, wz_w)
                    yaw_w = (math.pi if sx < 0 else 0.0) + (math.radians(steer_deg) if wz_w > 0 else 0.0)
                    w_obj.rotation_euler = (0.0, 0.0, yaw_w)
                    pcol.objects.link(w_obj)
                    w_obj.parent = root
            return root

        # Stage 1 (x=0): 1971 Navy Blue F-100 Hero (front wheels turned slightly for dynamic stance)
        spawn_preview_vehicle("truck", 0.0, 0.0, 22.0, 0x1b3068, steer_deg=18.0)

        # Stage 2 (x=20): 1996 Forest Green Crown Victoria Hero
        spawn_preview_vehicle("sedan", 20.0, 0.0, 22.0, 0x26483b, steer_deg=16.0)

        # Stage 3 (x=40): Front Grille & Rear Taillight comparison (facing +Z and -Z angled side by side)
        spawn_preview_vehicle("truck", 38.4, 0.2, 8.0, 0x1b3068)
        spawn_preview_vehicle("sedan", 41.4, -0.2, 186.0, 0x26483b)

        # Stage 4 (x=60): Hinged Doors Swung Open + Sculpted Hollow Interiors
        spawn_preview_vehicle("truck", 58.6, 0.0, 32.0, 0x1b3068, doors_open=True)
        spawn_preview_vehicle("sedan", 61.6, 0.0, -32.0, 0x26483b, doors_open=True)

        # Stage 5 (x=80): Tight Macro Pair of Steelie Dog-Dish Wheel vs 5-Spoke Alloy + Brake Rotor/Caliper
        for idx, (src_w, wx_off, wy_w) in enumerate([(truck_wheel, 79.48, 0.42), (sedan_wheel, 80.52, 0.34)]):
            wo = bpy.data.objects.new(f"MacroWheel_{idx}", src_w.data)
            wo.location = fl.t2b(wx_off, wy_w, 0.0)
            wo.rotation_euler = (0.0, 0.0, math.radians(-78.0))
            pcol.objects.link(wo)

        # Stage 6 (x=100): Full 5-Color Town & Junkyard Fleet Variants
        spawn_preview_vehicle("truck", 95.6, 0.0, 12.0, 0x1b3068)   # Navy F-100
        spawn_preview_vehicle("truck", 97.9, 0.0, 10.0, 0x7d2924)   # Junkyard Red F-100
        spawn_preview_vehicle("sedan", 100.1, 0.0, 8.0, 0x26483b)   # Colony Green Sedan
        spawn_preview_vehicle("sedan", 102.3, 0.0, 6.0, 0x768591)   # Silver Sedan
        spawn_preview_vehicle("sedan", 104.5, 0.0, 4.0, 0xe2e4de)   # Motel White Sedan

        cam_data = bpy.data.cameras.new("PreviewCam")
        cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
        pcol.objects.link(cam_obj)
        sc.camera = cam_obj

        if render_batch is not None:
            render_vehicle_previews(preview_dir=preview_dir, batch=render_batch)

    if export_glb_path:
        for kn in ("VehKit_Truck_Col", "VehKit_Sedan_Col", "VehKit_Wheels_Col"):
            cols[kn].hide_viewport = False
            cols[kn].hide_render = False
        if not setup_preview and "Preview_Studio" in cols:
            p_col = cols["Preview_Studio"]
            for o in list(p_col.objects):
                bpy.data.objects.remove(o, do_unlink=True)
            bpy.data.collections.remove(p_col)
        fl.export_glb(blend_path, export_glb_path, "VehKit_Truck_Body", jpeg_quality=84)
        if os.path.exists(export_glb_path) and os.path.getsize(export_glb_path) > 3_500_000:
            ob = bpy.data.objects.get("VehKit_Truck_Body")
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
    build_from_vehicles()
