"""
FROM Series — AAA Hyperrealistic Second Empire Colony House Generator for Blender 5.3+
Builds the complete 5-level enterable Colony House (Stone Basement + Floors 1-3 + Rooftop Observatory)
with true curved Victorian porch arches, lathe-turned columns & balusters, concave bell-curved
mansard roof, 12 arched dormers, center-left widow's-walk tower, organic climbing ivy & ferns,
louvered shutters, and rich multi-map procedural PBR materials.

Coordinate contract (fromlib.t2b maps Three.js (x, y, z) -> Blender (x, -z, y)):
  - Front facade & wrap-around porch face +Z in Three.js (-Y in Blender)
  - BASEMENT_Y = -2.65, FLOOR1_Y = 0.85, FLOOR2_Y = 4.65, FLOOR3_Y = 8.45, ROOF_Y = 12.10
  - Footprint W = 22.0 (-11..+11), D = 13.6 (-6.8..+6.8), F3_HW = 9.8, F3_HD = 5.8
"""

import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

BLENDER_DIR = os.path.dirname(os.path.abspath(__file__))
if BLENDER_DIR not in sys.path:
    sys.path.insert(0, BLENDER_DIR)

import fromlib as fl


def srgb(r, g, b, a=1.0):
    """Convert sRGB 0..1 tuple to Blender Linear RGB."""
    return (r ** 2.2, g ** 2.2, b ** 2.2, a)


def render_colony_previews(
    preview_dir="/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535",
    which="interior",
):
    """Render exterior (01..04) or interior (05..07) preview angles from the live Blender scene."""
    sc = bpy.context.scene
    cam_obj = bpy.data.objects.get("PreviewCam")
    cam_data = cam_obj.data if cam_obj else None
    if not cam_obj:
        return

    FLOOR1_Y = 0.85
    FLOOR3_Y = 8.45
    BASEMENT_Y = -2.65

    def render_view(fname, eye_t, target_t, lens=32.0):
        eye_b = fl.t2b(*eye_t)
        tgt_b = fl.t2b(*target_t)
        cam_obj.location = eye_b
        direction = tgt_b - eye_b
        cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        cam_data.lens = lens
        sc.render.filepath = os.path.join(preview_dir, fname)
        bpy.ops.render.render(write_still=True)

    os.makedirs(preview_dir, exist_ok=True)
    if which in ("exterior", "all"):
        render_view("colony_preview_01_front_hero.png", (-22.0, 8.2, 26.5), (0.5, 6.2, 1.0), lens=32.0)
        render_view("colony_preview_02_east_porch.png", (25.5, 8.8, 22.0), (1.0, 6.0, 1.0), lens=32.0)
        render_view("colony_preview_03_rear_north.png", (-22.0, 9.2, -23.0), (0.0, 6.2, -1.0), lens=32.0)
        render_view("colony_preview_04_closeup_porch.png", (-8.8, 3.8, 17.5), (-2.2, 4.2, 8.8), lens=34.0)
    if which in ("interior", "all"):
        render_view("colony_preview_05_interior_parlor.png", (-0.6, FLOOR1_Y + 1.80, 4.4), (5.8, FLOOR1_Y + 1.50, -0.4), lens=23.0)
        render_view("colony_preview_06_interior_ellis_studio.png", (3.6, FLOOR3_Y + 1.75, -1.2), (8.8, FLOOR3_Y + 1.35, -2.6), lens=23.0)
        render_view("colony_preview_07_interior_basement.png", (5.6, BASEMENT_Y + 1.95, 3.8), (-1.6, BASEMENT_Y + 1.15, -2.4), lens=23.0)


def build_from_colony_house(
    blend_path="/home/yogesh/Videos/FROM/assets/blender/colony_house.blend",
    preview_dir="/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535",
    render_mode="exterior",
    export_glb_path=None,
):
    cols = fl.new_scene(
        "Colony_Exterior_Col",
        "Colony_Interior_Arch_Col",
        "Colony_Interior_Props_Col",
        "Colony_Transparent_Col",
        "Colony_Doors_Col",
        "Preview_Studio",
    )

    rng = np.random.default_rng(1889)

    # =========================================================================
    # 1. PROCEDURAL HYPERREALISTIC PBR TEXTURE PACK & MATERIALS
    # =========================================================================
    mats = fl.Mats()

    def reg_pbr(name, gen_fn, metallic=0.0, roughness=0.75, nrm_strength=1.0, double=False, **kw):
        res = gen_fn(**kw)
        if len(res) == 3:
            col_arr, nrm_arr, rgh_arr = res
            rgh_img = fl.make_img(f"tex_{name}_r", rgh_arr, fmt='PNG', noncolor=True)
        else:
            col_arr, nrm_arr = res
            rgh_img = None
        col_img = fl.make_img(f"tex_{name}_c", col_arr, fmt='JPEG', noncolor=False)
        nrm_img = fl.make_img(f"tex_{name}_n", nrm_arr, fmt='PNG', noncolor=True)
        return mats.add(
            name,
            metallic=metallic,
            roughness=roughness,
            img=col_img,
            nrm=nrm_img,
            rough_img=rgh_img,
            nrm_strength=nrm_strength,
            double=double,
        )

    reg_pbr("Mat_ColonySiding", lambda: fl.tex_clapboard_weathered(rng, S=1024, base=(0.48, 0.43, 0.36), courses=10),
            roughness=0.80, nrm_strength=1.15)
    reg_pbr("Mat_ColonySlate", lambda: fl.tex_slate_mansard(rng, S=1024, rows=14, cols=10),
            roughness=0.76, nrm_strength=1.25)
    reg_pbr("Mat_ColonyFieldstone", lambda: fl.tex_fieldstone_weathered(rng, S=1024, rows=10, cols=7),
            roughness=0.88, nrm_strength=1.35)
    reg_pbr("Mat_ColonyTrim", lambda: fl.tex_wood_painted_trim(rng, S=512, tint=(0.82, 0.79, 0.72)),
            roughness=0.64, nrm_strength=0.65)
    reg_pbr("Mat_ColonyCopper", lambda: fl.tex_copper_verdigris(rng, S=512, seams=10),
            metallic=0.52, roughness=0.55, nrm_strength=1.0)
    reg_pbr("Mat_ColonyBrick", lambda: fl.tex_brick_weathered(rng, S=512, rows=14, per=5),
            roughness=0.88, nrm_strength=1.25)
    reg_pbr("Mat_ColonyHardwood", lambda: fl.tex_hardwood_planks(rng, S=512, base=(0.36, 0.23, 0.13), planks=8),
            roughness=0.52, nrm_strength=0.85)
    reg_pbr("Mat_ColonyDarkWood", lambda: fl.tex_timber_grain(rng, S=512, base=(0.21, 0.13, 0.08), rough_base=0.42),
            roughness=0.48, nrm_strength=0.75)
    reg_pbr("Mat_ColonyRawTimber", lambda: fl.tex_timber_grain(rng, S=512, base=(0.31, 0.22, 0.14), rough_base=0.72),
            roughness=0.78, nrm_strength=0.95)
    reg_pbr("Mat_ColonyPorchDeck", lambda: fl.tex_hardwood_planks(rng, S=512, base=(0.31, 0.26, 0.21), planks=10),
            roughness=0.82, nrm_strength=0.95)
    reg_pbr("Mat_ColonyPlaster", lambda: fl.tex_damask_wallpaper(rng, S=512, tint=(0.66, 0.63, 0.56), accent=(0.53, 0.50, 0.44)),
            roughness=0.84, nrm_strength=0.65)
    reg_pbr("Mat_ColonyBlueDamask", lambda: fl.tex_damask_wallpaper(rng, S=512, tint=(0.24, 0.32, 0.41), accent=(0.16, 0.22, 0.30)),
            roughness=0.82, nrm_strength=0.75)
    reg_pbr("Mat_ColonyAtticPlaster", lambda: fl.tex_plaster(rng, S=512, tint=(0.60, 0.55, 0.46), peel=0.7, stains=0.65),
            roughness=0.88, nrm_strength=0.85)
    reg_pbr("Mat_ColonyCeiling", lambda: fl.tex_plaster(rng, S=512, tint=(0.76, 0.73, 0.67), peel=0.3, stains=0.35),
            roughness=0.85, nrm_strength=0.45)
    reg_pbr("Mat_ColonyRoofDeck", lambda: fl.tex_roof_gravel(rng, S=512),
            roughness=0.92, nrm_strength=1.1)
    reg_pbr("Mat_ColonyRugRed", lambda: fl.tex_persian_rug(rng, S=512, primary=(0.42, 0.13, 0.12), border=(0.16, 0.22, 0.29), gold=(0.64, 0.49, 0.25)),
            roughness=0.90, nrm_strength=0.75)
    reg_pbr("Mat_ColonyRugBlue", lambda: fl.tex_persian_rug(rng, S=512, primary=(0.16, 0.26, 0.34), border=(0.38, 0.16, 0.14), gold=(0.62, 0.48, 0.24)),
            roughness=0.90, nrm_strength=0.75)
    reg_pbr("Mat_ColonyRugGold", lambda: fl.tex_persian_rug(rng, S=512, primary=(0.52, 0.39, 0.20), border=(0.35, 0.14, 0.13), gold=(0.72, 0.58, 0.32)),
            roughness=0.90, nrm_strength=0.75)

    # Specialty textures
    img_barber = fl.make_img("tex_barber_pole", fl.tex_barber_pole(256))
    mats.add("Mat_ColonyBarberPole", img=img_barber, roughness=0.22, metallic=0.05)

    img_ellis1 = fl.make_img("tex_ellis_1", fl.tex_ellis_canvas(rng, 256, 0))
    img_ellis2 = fl.make_img("tex_ellis_2", fl.tex_ellis_canvas(rng, 256, 1))
    mats.add("Mat_ColonyEllisArt1", img=img_ellis1, roughness=0.88)
    mats.add("Mat_ColonyEllisArt2", img=img_ellis2, roughness=0.88)

    img_vic1 = fl.make_img("tex_victor_1", fl.tex_victor_drawing(rng, 256, 0))
    img_vic2 = fl.make_img("tex_victor_2", fl.tex_victor_drawing(rng, 256, 1))
    mats.add("Mat_ColonyVictorArt1", img=img_vic1, roughness=0.92)
    mats.add("Mat_ColonyVictorArt2", img=img_vic2, roughness=0.92)

    # Solid & metallic PBR materials (sRGB -> Linear RGB)
    mats.add("Mat_ColonyWroughtIron", color=srgb(0.14, 0.15, 0.16), metallic=0.82, roughness=0.40)
    mats.add("Mat_ColonyBrass", color=srgb(0.76, 0.60, 0.28), metallic=0.88, roughness=0.28)
    mats.add("Mat_ColonyShutter", color=srgb(0.16, 0.20, 0.17), metallic=0.0, roughness=0.68)
    mats.add("Mat_ColonyIvy", color=srgb(0.16, 0.29, 0.14), roughness=0.66, double=True)
    mats.add("Mat_ColonyFern", color=srgb(0.24, 0.40, 0.19), roughness=0.70, double=True)
    mats.add("Mat_ColonyVineWood", color=srgb(0.26, 0.19, 0.13), roughness=0.90)
    mats.add("Mat_ColonyGlass", color=srgb(0.62, 0.74, 0.78), metallic=0.12, roughness=0.06,
             alpha=0.24, double=True, emit=srgb(1.0, 0.74, 0.36), emit_strength=0.08)
    mats.add("Mat_ColonySheerCurtain", color=srgb(0.88, 0.85, 0.78), roughness=0.88, alpha=0.68, double=True)
    mats.add("Mat_ColonyWarmGlow", color=srgb(1.0, 0.88, 0.65), roughness=0.25,
             emit=srgb(1.0, 0.72, 0.34), emit_strength=2.4)
    mats.add("Mat_ColonyCurtainF1", color=srgb(0.42, 0.16, 0.15), roughness=0.90, double=True)
    mats.add("Mat_ColonyCurtainF2", color=srgb(0.22, 0.30, 0.38), roughness=0.90, double=True)
    mats.add("Mat_ColonyCurtainF3", color=srgb(0.52, 0.31, 0.30), roughness=0.90, double=True)

    # Furniture & Prop materials (sRGB -> Linear RGB)
    mats.add("Mat_ColonyVelvetBlue", color=srgb(0.15, 0.23, 0.35), roughness=0.86)
    mats.add("Mat_ColonyBurgundy", color=srgb(0.36, 0.11, 0.13), roughness=0.86)
    mats.add("Mat_ColonySageFabric", color=srgb(0.24, 0.30, 0.22), roughness=0.88)
    mats.add("Mat_ColonyYellowVinyl", color=srgb(0.76, 0.58, 0.10), roughness=0.40)
    mats.add("Mat_ColonySheet", color=srgb(0.84, 0.81, 0.74), roughness=0.90)
    mats.add("Mat_ColonyPillow", color=srgb(0.90, 0.87, 0.81), roughness=0.88)
    mats.add("Mat_ColonyCeramic", color=srgb(0.84, 0.80, 0.72), roughness=0.35)
    mats.add("Mat_ColonyMirror", color=srgb(0.72, 0.78, 0.82), metallic=0.88, roughness=0.08)
    mats.add("Mat_ColonyPeachCan", color=srgb(0.82, 0.48, 0.18), metallic=0.35, roughness=0.38)
    mats.add("Mat_ColonyLeather", color=srgb(0.32, 0.18, 0.09), roughness=0.52)
    mats.add("Mat_ColonyRedPaint", color=srgb(0.58, 0.13, 0.12), metallic=0.25, roughness=0.44)
    mats.add("Mat_ColonyTalisman", color=srgb(0.50, 0.48, 0.43), roughness=0.88)

    # =========================================================================
    # 2. CANONICAL DIMENSIONS (1:1 WITH src/world/colonyHouse.js)
    # =========================================================================
    FND_BOTTOM_Y = -6.5
    BASEMENT_Y = -2.65
    FLOOR1_Y = 0.85
    STORY_H = 3.8
    FLOOR2_Y = FLOOR1_Y + STORY_H   # 4.65
    FLOOR3_Y = FLOOR2_Y + STORY_H   # 8.45
    MANSARD_H = 3.65
    ROOF_Y = FLOOR3_Y + MANSARD_H   # 12.10

    W = 22.0   # X: -11.0 .. +11.0
    D = 13.6   # Z: -6.8  .. +6.8
    HW = W * 0.5
    HD = D * 0.5
    F3_HW = 9.8
    F3_HD = 5.8
    WALL_T = 0.28

    S1_X_MIN, S1_X_MAX, S1_Z_BOT, S1_Z_TOP = -4.55, -2.25, 0.2, -5.6
    SB_X_MIN, SB_X_MAX, SB_Z_TOP, SB_Z_BOT = -4.45, -2.35, -3.6, 1.6
    S2_X_MIN, S2_X_MAX, S2_Z_BOT, S2_Z_TOP = -6.65, -4.75, -4.0, 1.8
    S3_X_MIN, S3_X_MAX, S3_Z_BOT, S3_Z_TOP = -1.95, 0.05, 1.2, -3.8

    mb_ext = fl.MB(cols["Colony_Exterior_Col"], "Colony_Exterior_Shell", mats)
    mb_int = fl.MB(cols["Colony_Interior_Arch_Col"], "Colony_Interior_Architecture", mats)
    mb_props = fl.MB(cols["Colony_Interior_Props_Col"], "Colony_Interior_Props", mats)
    mb_trans = fl.MB(cols["Colony_Transparent_Col"], "Colony_Transparent", mats)

    # =========================================================================
    # 3. ARCHITECTURAL DETAIL HELPERS (CURVES, TURNED PROFILES, LOUVERS, IVY)
    # =========================================================================
    def add_turned_column(mb, cx, y0, cz):
        """Victorian paneled pedestal + lathe-turned classical column + twin scroll brackets."""
        # Paneled square pedestal base (0 .. 0.94m)
        mb.box(0.52, 0.14, 0.52, cx, y0 + 0.07, cz, "Mat_ColonyTrim", bevel=0.015)
        mb.box(0.42, 0.68, 0.42, cx, y0 + 0.48, cz, "Mat_ColonyTrim", bevel=0.01)
        # Recessed panel moldings on 4 sides of pedestal
        for sx, sz in [(0, 0.215), (0, -0.215)]:
            mb.box(0.28, 0.46, 0.03, cx + sx, y0 + 0.48, cz + sz, "Mat_ColonyTrim", bevel=0.006)
        for sx, sz in [(0.215, 0), (-0.215, 0)]:
            mb.box(0.03, 0.46, 0.28, cx + sx, y0 + 0.48, cz + sz, "Mat_ColonyTrim", bevel=0.006)
        # Beveled pedestal cap
        mb.box(0.54, 0.08, 0.54, cx, y0 + 0.86, cz, "Mat_ColonyTrim", bevel=0.015)
        mb.box(0.48, 0.06, 0.48, cx, y0 + 0.93, cz, "Mat_ColonyTrim", bevel=0.01)

        # Twin lathe-turned classical shafts (x-offset or z-offset determined by caller? Use paired along X or corner)
        return y0 + 0.96

    def add_lathe_column_shaft(mb, cx, y_bot, cz, h=2.50):
        """16-segment classical turned wooden column with Attic base, entasis shaft, astragal & capital."""
        prof = [
            (0.14, 0.0),
            (0.14, 0.05),
            (0.12, 0.09),
            (0.10, 0.13),
            (0.115, 0.16),
            (0.092, 0.20),
            (0.088, h * 0.35),
            (0.080, h * 0.72),
            (0.072, h - 0.24),
            (0.088, h - 0.20),
            (0.074, h - 0.16),
            (0.115, h - 0.08),
            (0.145, h - 0.04),
            (0.145, h),
        ]
        mb.lathe(prof, 16, cx, y_bot, cz, "Mat_ColonyTrim", uv=0.8, smooth=True)
        mb.box(0.32, 0.06, 0.32, cx, y_bot + h + 0.03, cz, "Mat_ColonyTrim", bevel=0.01)

    def add_scroll_bracket(mb, cx, y_top, cz, drop_h=0.52, reach=0.38, thickness=0.09, rot_y=0.0, mat="Mat_ColonyTrim"):
        """Curved S-scroll Victorian corbel bracket."""
        pts = [
            (0.0, 0.0),
            (reach, 0.0),
            (reach, -0.07),
            (reach * 0.72, -0.10),
            (reach * 0.56, -drop_h * 0.38),
            (reach * 0.30, -drop_h * 0.62),
            (reach * 0.16, -drop_h * 0.85),
            (0.0, -drop_h),
        ]
        mb.extrude_2d(pts, thickness, cx, y_top, cz, mat, rot=(0.0, rot_y, 0.0), uv=1.0)

    def add_porch_arch(mb, cx, y_top, cz, span, drop_h=1.02, depth=0.20, rot_y=0.0):
        """Smooth 18-segment Victorian elliptical porch arch spandrel + molded archivolt + keystone."""
        hw = span * 0.5
        rx = hw - 0.04
        ry = drop_h * 0.92
        pts = [(-hw, 0.0), (hw, 0.0), (hw, -drop_h)]
        segs = 18
        for i in range(segs + 1):
            ang = (i / segs) * math.pi  # 0 -> pi (right to left across arch)
            px = math.cos(ang) * rx
            py = -drop_h + math.sin(ang) * ry
            pts.append((px, py))
        pts.append((-hw, -drop_h))
        mb.extrude_2d(pts, depth, cx, y_top, cz, "Mat_ColonyTrim", rot=(0.0, rot_y, 0.0), uv=0.8)

        # Projecting molded archivolt rim along the arch curve
        with mb.frame((cx, y_top, cz), rot_y):
            rim_segs = 16
            for i in range(rim_segs):
                a0 = (i / rim_segs) * math.pi
                a1 = ((i + 1) / rim_segs) * math.pi
                p0 = (math.cos(a0) * rx, -drop_h + math.sin(a0) * ry, 0.0)
                p1 = (math.cos(a1) * rx, -drop_h + math.sin(a1) * ry, 0.0)
                mb.pipe([p0, p1], 0.048, 8, "Mat_ColonyTrim", caps=True, smooth=True)
            # Carved central keystone & drop pendant
            mb.box(0.16, 0.24, depth + 0.07, 0.0, -drop_h + ry + 0.05, 0.0, "Mat_ColonyTrim", bevel=0.015)

    def add_baluster(mb, cx, y_bot, cz, h=0.72, mat="Mat_ColonyTrim"):
        """Lathe-turned Victorian vase baluster."""
        prof = [
            (0.036, 0.0),
            (0.036, 0.06),
            (0.022, 0.10),
            (0.042, 0.26),
            (0.020, 0.48),
            (0.034, 0.67),
            (0.034, h),
        ]
        mb.lathe(prof, 6, cx, y_bot, cz, mat, uv=1.0, smooth=True)

    def add_balustrade_span(mb, x0, z0, x1, z1, y_bot, h=0.78, spacing=0.25):
        """Profiled bottom rail, top handrail, and turned balusters between two points."""
        dx, dz = x1 - x0, z1 - z0
        length = math.hypot(dx, dz)
        if length < 0.1:
            return
        yaw = math.atan2(-dz, dx)
        mx, mz = (x0 + x1) * 0.5, (z0 + z1) * 0.5
        with mb.frame((mx, y_bot, mz), yaw):
            mb.box(length, 0.08, 0.14, 0.0, 0.10, 0.0, "Mat_ColonyTrim", bevel=0.01)
            mb.box(length, 0.07, 0.16, 0.0, h + 0.04, 0.0, "Mat_ColonyTrim", bevel=0.015)
            mb.box(length, 0.04, 0.11, 0.0, h - 0.01, 0.0, "Mat_ColonyTrim", bevel=0.008)
            count = max(2, int(length / spacing))
            for i in range(1, count):
                bx = -length * 0.5 + (i / count) * length
                add_baluster(mb, bx, 0.14, 0.0, h=h - 0.16, mat="Mat_ColonyTrim")

    def add_iron_railing_span(mb, x0, z0, x1, z1, y_bot, h=0.88, spacing=0.32):
        """Ornate wrought-iron balustrade with picket finials & horizontal rails."""
        dx, dz = x1 - x0, z1 - z0
        length = math.hypot(dx, dz)
        if length < 0.1:
            return
        yaw = math.atan2(-dz, dx)
        mx, mz = (x0 + x1) * 0.5, (z0 + z1) * 0.5
        with mb.frame((mx, y_bot, mz), yaw):
            mb.box(length, 0.045, 0.06, 0.0, 0.08, 0.0, "Mat_ColonyWroughtIron", bevel=0.005)
            mb.box(length, 0.045, 0.06, 0.0, h - 0.12, 0.0, "Mat_ColonyWroughtIron", bevel=0.005)
            mb.box(length, 0.05, 0.08, 0.0, h, 0.0, "Mat_ColonyWroughtIron", bevel=0.01)
            count = max(2, int(length / spacing))
            for i in range(1, count):
                px = -length * 0.5 + (i / count) * length
                mb.cyl(0.012, 0.012, h - 0.06, 5, px, (h + 0.04) * 0.5, 0.0, "Mat_ColonyWroughtIron")
                if i % 2 == 0:
                    mb.cyl(0.022, 0.002, 0.09, 4, px, h + 0.05, 0.0, "Mat_ColonyWroughtIron")

    def add_louvered_window(cx, floor_y, cz, win_w, win_h, axis='z', sill_h=0.96, wall_coord=0.0, with_shutters=True):
        """Recessed double-hung Victorian sash window with molded sill, drip hood, muntins & 3D louvered shutters."""
        wy = floor_y + sill_h + win_h * 0.5
        out_dir = 1.0 if wall_coord >= 0.0 else -1.0
        yaw = 0.0 if axis == 'z' else math.pi * 0.5
        # For X-axis walls, +Z_local rotates to +X_world if yaw = -pi/2! Let's check MB._xf:
        # x = v.x*cos(y) + v.z*sin(y), z = -v.x*sin(y) + v.z*cos(y)
        # So yaw = pi/2 sends local +Z -> +X, and yaw = -pi/2 sends local +Z -> -X!
        if axis == 'z':
            yaw = 0.0 if out_dir > 0 else math.pi
        else:
            yaw = math.pi * 0.5 if out_dir > 0 else -math.pi * 0.5

        with mb_ext.frame((cx, floor_y, cz), yaw):
            local_wy = sill_h + win_h * 0.5
            # Deep beveled projecting sill & under-apron
            mb_ext.box(win_w + 0.28, 0.08, WALL_T + 0.18, 0.0, sill_h - 0.02, 0.04, "Mat_ColonyTrim", bevel=0.012)
            mb_ext.box(win_w + 0.20, 0.09, 0.08, 0.0, sill_h - 0.10, WALL_T * 0.5 + 0.03, "Mat_ColonyTrim", bevel=0.01)
            # Fluted side casings
            for sx in (-1.0, 1.0):
                mb_ext.box(0.11, win_h + 0.06, WALL_T + 0.10, sx * (win_w * 0.5 + 0.03), local_wy, 0.01, "Mat_ColonyTrim", bevel=0.01)
            # Molded Victorian entablature drip-cap hood
            mb_ext.box(win_w + 0.24, 0.12, WALL_T + 0.14, 0.0, sill_h + win_h + 0.05, 0.02, "Mat_ColonyTrim", bevel=0.01)
            mb_ext.box(win_w + 0.34, 0.07, 0.16, 0.0, sill_h + win_h + 0.14, WALL_T * 0.5 + 0.06, "Mat_ColonyTrim", bevel=0.015)

            # Offset upper & lower double-hung sashes with crisp muntin grid
            sash_h = win_h * 0.5
            # Upper sash (slightly forward)
            uy = sill_h + win_h * 0.75
            mb_ext.box(win_w - 0.04, 0.05, 0.05, 0.0, sill_h + win_h - 0.025, 0.02, "Mat_ColonyTrim")
            mb_ext.box(win_w - 0.04, 0.05, 0.05, 0.0, sill_h + sash_h, 0.02, "Mat_ColonyTrim")
            mb_ext.box(0.035, sash_h, 0.04, 0.0, uy, 0.02, "Mat_ColonyTrim")
            if win_w > 1.8:
                for mx in (-win_w * 0.25, win_w * 0.25):
                    mb_ext.box(0.03, sash_h, 0.04, mx, uy, 0.02, "Mat_ColonyTrim")
            # Lower sash (slightly recessed)
            ly = sill_h + win_h * 0.25
            mb_ext.box(win_w - 0.04, 0.05, 0.05, 0.0, sill_h + 0.025, -0.02, "Mat_ColonyTrim")
            mb_ext.box(win_w - 0.04, 0.05, 0.05, 0.0, sill_h + sash_h - 0.01, -0.02, "Mat_ColonyTrim")
            mb_ext.box(0.035, sash_h, 0.04, 0.0, ly, -0.02, "Mat_ColonyTrim")
            if win_w > 1.8:
                for mx in (-win_w * 0.25, win_w * 0.25):
                    mb_ext.box(0.03, sash_h, 0.04, mx, ly, -0.02, "Mat_ColonyTrim")

            # 3D Louvered Exterior Shutters
            if with_shutters:
                sh_w = min(0.42, win_w * 0.26)
                sh_h = win_h - 0.02
                for side in (-1.0, 1.0):
                    sh_x = side * (win_w * 0.5 + 0.09 + sh_w * 0.5)
                    sh_z = WALL_T * 0.5 + 0.035
                    # Outer stiles & rails
                    mb_ext.box(0.05, sh_h, 0.045, sh_x - sh_w * 0.5 + 0.025, local_wy, sh_z, "Mat_ColonyShutter", bevel=0.005)
                    mb_ext.box(0.05, sh_h, 0.045, sh_x + sh_w * 0.5 - 0.025, local_wy, sh_z, "Mat_ColonyShutter", bevel=0.005)
                    for ry in (sill_h + 0.04, local_wy, sill_h + win_h - 0.04):
                        mb_ext.box(sh_w, 0.06, 0.045, sh_x, ry, sh_z, "Mat_ColonyShutter", bevel=0.005)
                    # Tilted louver slats
                    slat_n = 11
                    for k in range(slat_n):
                        sy_l = sill_h + 0.12 + (k / max(1, slat_n - 1)) * (sh_h - 0.24)
                        if abs(sy_l - local_wy) < 0.07:
                            continue
                        mb_ext.box(sh_w - 0.08, 0.035, 0.016, sh_x, sy_l, sh_z + 0.005, "Mat_ColonyShutter", rot=(0.45, 0.0, 0.0))

        # Glass pane inside transparent object
        with mb_trans.frame((cx, wy, cz), yaw):
            mb_trans.quad(
                (-(win_w * 0.5 - 0.04), -(win_h * 0.5 - 0.04), 0.0),
                (win_w * 0.5 - 0.04, -(win_h * 0.5 - 0.04), 0.0),
                (win_w * 0.5 - 0.04, win_h * 0.5 - 0.04, 0.0),
                (-(win_w * 0.5 - 0.04), win_h * 0.5 - 0.04, 0.0),
                "Mat_ColonyGlass",
                normal=(0.0, 0.0, 1.0),
            )

    def add_coach_lantern(mb, cx, cy, cz, yaw=0.0):
        """Hexagonal wrought-iron wall coach lantern with scroll bracket & glowing glass core."""
        with mb.frame((cx, cy, cz), yaw):
            mb.box(0.06, 0.16, 0.03, 0.0, 0.05, -0.10, "Mat_ColonyWroughtIron", bevel=0.005)
            mb.pipe([(0.0, 0.08, -0.09), (0.0, 0.14, -0.02), (0.0, 0.12, 0.04)], 0.014, 6, "Mat_ColonyWroughtIron")
            mb.cyl(0.075, 0.10, 0.18, 6, 0.0, -0.02, 0.04, "Mat_ColonyWarmGlow", smooth=False)
            mb.cyl(0.115, 0.02, 0.08, 6, 0.0, 0.10, 0.04, "Mat_ColonyWroughtIron", smooth=False)
            mb.cyl(0.03, 0.08, 0.05, 6, 0.0, -0.13, 0.04, "Mat_ColonyWroughtIron", smooth=False)
            mb.sphere(0.022, 8, 6, 0.0, 0.15, 0.04, "Mat_ColonyWroughtIron")

    def add_organic_ivy(mb, stem_pts, leaves_per_seg=18, leaf_size=0.24):
        """Organic woody climbing vine with varied-angle leaf clusters."""
        mb.pipe(stem_pts, 0.024, 5, "Mat_ColonyVineWood", smooth=True)
        n_leaves = max(8, leaves_per_seg // 2)
        for i in range(len(stem_pts) - 1):
            a = Vector(stem_pts[i])
            b = Vector(stem_pts[i + 1])
            for k in range(n_leaves):
                t = (k + 0.5) / n_leaves
                p = a.lerp(b, t)
                ang = (i * 7 + k * 2.39996)
                ox = math.cos(ang) * 0.16
                oy = math.sin(ang * 1.7) * 0.10
                oz = math.sin(ang) * 0.12
                s = leaf_size * (0.75 + 0.55 * ((k * 3 + i) % 4) / 3.0)
                mat_l = "Mat_ColonyIvy" if (k + i) % 3 != 0 else "Mat_ColonyFern"
                with mb.frame((p.x + ox, p.y + oy, p.z + oz), ang):
                    mb.poly([
                        (0.0, 0.0, -s * 0.45),
                        (s * 0.50, 0.05, 0.0),
                        (0.0, -0.04, s * 0.70),
                        (-s * 0.50, 0.05, 0.0),
                    ], mat_l, uv=2.0)

    def add_potted_fern(mb, cx, y0, cz, scale=1.0):
        """Terracotta urn planter with arching multi-frond fern crown."""
        prof = [
            (0.14 * scale, 0.0),
            (0.13 * scale, 0.06 * scale),
            (0.19 * scale, 0.30 * scale),
            (0.22 * scale, 0.36 * scale),
            (0.19 * scale, 0.38 * scale),
        ]
        mb.lathe(prof, 12, cx, y0, cz, "Mat_ColonyBrick", smooth=True)
        for i in range(20):
            ang = (i / 20.0) * math.pi * 2.0 + (i % 2) * 0.15
            tier = i % 3
            reach = (0.34 + tier * 0.12) * scale
            lift = (0.30 - tier * 0.08) * scale
            mat_l = "Mat_ColonyFern" if i % 2 == 0 else "Mat_ColonyIvy"
            with mb.frame((cx, y0 + 0.36 * scale, cz), ang):
                mb.poly([
                    (0.0, 0.0, 0.0),
                    (reach * 0.45, lift, 0.08 * scale),
                    (reach, lift * 0.25, 0.0),
                    (reach * 0.45, lift, -0.08 * scale),
                ], mat_l, uv=2.0)

    def add_hanging_fern(mb, cx, ceil_y, cz):
        """Iron chain, woven basket, and cascading 2-segment curving fern fronds."""
        mb.cyl(0.01, 0.01, 0.48, 6, cx, ceil_y - 0.24, cz, "Mat_ColonyWroughtIron")
        prof = [(0.08, 0.0), (0.18, 0.14), (0.20, 0.22), (0.17, 0.22)]
        mb.lathe(prof, 12, cx, ceil_y - 0.70, cz, "Mat_ColonyRawTimber", smooth=True)
        for i in range(24):
            ang = (i / 24.0) * math.pi * 2.0 + (i % 3) * 0.12
            tier = i % 3
            reach = 0.34 + tier * 0.10
            drop = 0.12 - tier * 0.16
            mat_l = "Mat_ColonyFern" if i % 2 == 0 else "Mat_ColonyIvy"
            with mb.frame((cx, ceil_y - 0.50, cz), ang):
                mb.poly([
                    (0.0, 0.0, 0.0),
                    (reach * 0.50, 0.12, 0.06),
                    (reach * 0.85, drop * 0.4, 0.04),
                    (reach * 1.10, drop - 0.10, 0.0),
                    (reach * 0.85, drop * 0.4, -0.04),
                    (reach * 0.50, 0.12, -0.06),
                ], mat_l, uv=2.0)

    # =========================================================================
    # 4. STONE FOUNDATION, PORCH DECKS, STAIRS, ARCHES, COLUMNS & RAILINGS
    # =========================================================================
    fnd_h = (FLOOR1_Y - 0.02) - FND_BOTTOM_Y
    fnd_mid_y = (FLOOR1_Y - 0.02 + FND_BOTTOM_Y) * 0.5
    # Deep fieldstone perimeter foundation (zero floating on hill slopes)
    mb_ext.box(W + 0.50, fnd_h, 0.56, 0.0, fnd_mid_y, HD, "Mat_ColonyFieldstone", uv=0.28)
    mb_ext.box(W + 0.50, fnd_h, 0.56, 0.0, fnd_mid_y, -HD, "Mat_ColonyFieldstone", uv=0.28)
    mb_ext.box(0.56, fnd_h, D + 0.50, -HW, fnd_mid_y, 0.0, "Mat_ColonyFieldstone", uv=0.28)
    mb_ext.box(0.56, fnd_h, D + 0.50, HW, fnd_mid_y, 0.0, "Mat_ColonyFieldstone", uv=0.28)

    # Molded water-table belt course & corner pilasters
    for sz in (-HD - 0.16, HD + 0.16):
        mb_ext.box(W + 0.58, 0.14, 0.16, 0.0, FLOOR1_Y - 0.03, sz, "Mat_ColonyTrim", bevel=0.015)
        mb_ext.box(W + 0.44, 0.14, 0.14, 0.0, FLOOR2_Y - 0.03, sz * 0.99, "Mat_ColonyTrim", bevel=0.015)
    for sx in (-HW - 0.16, HW + 0.16):
        mb_ext.box(0.16, 0.14, D + 0.58, sx, FLOOR1_Y - 0.03, 0.0, "Mat_ColonyTrim", bevel=0.015)
        mb_ext.box(0.14, 0.14, D + 0.44, sx * 0.99, FLOOR2_Y - 0.03, 0.0, "Mat_ColonyTrim", bevel=0.015)
    for sx in (-HW + 0.16, HW - 0.16):
        for sz in (-HD + 0.16, HD - 0.16):
            mb_ext.box(0.42, STORY_H * 2.0, 0.42, sx, FLOOR1_Y + STORY_H, sz, "Mat_ColonyTrim", bevel=0.015)

    # Wrap-Around Porch Deck + Stone Piers + Lattice Skirting
    mb_ext.box(19.0, 0.24, 4.1, 3.6, FLOOR1_Y - 0.12, 8.75, "Mat_ColonyPorchDeck", bevel=0.015, uv=0.45)
    mb_ext.box(19.1, 0.20, 4.2, 3.6, FLOOR1_Y - 0.26, 8.75, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(19.1, 5.2, 3.95, 3.6, -3.55, 8.7, "Mat_ColonyFieldstone", uv=0.28)
    mb_ext.box(2.5, 0.24, 9.0, 11.95, FLOOR1_Y - 0.12, 2.3, "Mat_ColonyPorchDeck", bevel=0.015, uv=0.45)
    mb_ext.box(2.6, 0.20, 9.1, 11.95, FLOOR1_Y - 0.26, 2.3, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(2.45, 5.2, 8.85, 11.95, -3.55, 2.3, "Mat_ColonyFieldstone", uv=0.28)

    # Front Porch Entry Steps (with overhanging bullnose treads, flanking stone cheeks, newels & sloped handrails)
    for s in range(4):
        step_top = 0.22 + s * 0.21
        step_h = step_top + 2.4
        sz = 12.15 - s * 0.48
        mb_ext.box(3.5, step_h, 0.50, -3.4, step_top - step_h * 0.5, sz, "Mat_ColonyFieldstone", uv=0.35)
        mb_ext.box(3.62, 0.06, 0.56, -3.4, step_top - 0.02, sz + 0.02, "Mat_ColonyPorchDeck", bevel=0.015, uv=0.5)
    for sx in (-5.25, -1.55):
        mb_ext.box(0.40, 3.4, 2.25, sx, -0.82, 11.4, "Mat_ColonyFieldstone", uv=0.35)
        mb_ext.box(0.46, 0.10, 2.32, sx, 0.88, 11.4, "Mat_ColonyTrim", bevel=0.015)
        # Flared step newel post with turned urn finial at bottom of stairs
        mb_ext.box(0.32, 0.92, 0.32, sx, 0.65, 12.35, "Mat_ColonyTrim", bevel=0.015)
        mb_ext.lathe([(0.12, 0.0), (0.05, 0.06), (0.11, 0.14), (0.07, 0.24), (0.01, 0.30)],
                     12, sx, 1.11, 12.35, "Mat_ColonyTrim", smooth=True)
        mb_ext.pipe([(sx, 1.05, 12.35), (sx, FLOOR1_Y + 0.88, 10.45)], 0.045, 8, "Mat_ColonyTrim")

    # Floor-2 Porch Roof Terrace Deck + Stepped Cornice + Dentil Molding
    mb_ext.box(19.2, 0.20, 4.25, 3.6, FLOOR2_Y - 0.10, 8.8, "Mat_ColonyRoofDeck", uv=0.4)
    mb_ext.box(19.5, 0.18, 4.50, 3.6, FLOOR2_Y - 0.25, 8.8, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(19.3, 0.18, 4.32, 3.6, FLOOR2_Y - 0.40, 8.8, "Mat_ColonyTrim", bevel=0.01)
    mb_ext.box(2.6, 0.20, 9.2, 11.95, FLOOR2_Y - 0.10, 2.25, "Mat_ColonyRoofDeck", uv=0.4)
    mb_ext.box(2.85, 0.18, 9.45, 11.95, FLOOR2_Y - 0.25, 2.25, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(2.70, 0.18, 9.30, 11.95, FLOOR2_Y - 0.40, 2.25, "Mat_ColonyTrim", bevel=0.01)

    # Porch Columns, Twin Lathe Shafts, Curved Arches & Brackets
    front_col_xs = [-5.4, -1.4, 2.6, 6.6, 10.6, 12.9]
    for i, cx in enumerate(front_col_xs):
        y_shaft = add_turned_column(mb_ext, cx, FLOOR1_Y, 10.45)
        if cx == 12.9:
            for ox, oz in [(-0.10, 0.10), (0.10, -0.10)]:
                add_lathe_column_shaft(mb_ext, cx + ox, y_shaft, 10.45 + oz, h=2.45)
        else:
            for ox in (-0.12, 0.12):
                add_lathe_column_shaft(mb_ext, cx + ox, y_shaft, 10.45, h=2.45)
        if i < len(front_col_xs) - 1:
            nx = front_col_xs[i + 1]
            span = nx - cx - 0.42
            mid_x = (cx + nx) * 0.5
            add_porch_arch(mb_ext, mid_x, FLOOR2_Y - 0.42, 10.45, span, drop_h=1.02, depth=0.20, rot_y=0.0)

    east_col_zs = [10.45, 6.4, 2.2, -2.0]
    for i, ez in enumerate(east_col_zs):
        if i > 0:
            y_shaft = add_turned_column(mb_ext, 12.9, FLOOR1_Y, ez)
            for oz in (-0.12, 0.12):
                add_lathe_column_shaft(mb_ext, 12.9, y_shaft, ez + oz, h=2.45)
        if i < len(east_col_zs) - 1:
            nz = east_col_zs[i + 1]
            span = ez - nz - 0.42
            mid_z = (ez + nz) * 0.5
            add_porch_arch(mb_ext, 12.9, FLOOR2_Y - 0.42, mid_z, span, drop_h=1.02, depth=0.20, rot_y=math.pi * 0.5)

    # Porch Turned Balustrades
    add_balustrade_span(mb_ext, -1.15, 10.45, 12.65, 10.45, FLOOR1_Y, h=0.84)
    add_balustrade_span(mb_ext, 12.9, 10.20, 12.9, -1.75, FLOOR1_Y, h=0.84)
    add_balustrade_span(mb_ext, 12.65, -2.0, 11.1, -2.0, FLOOR1_Y, h=0.84)

    # Iconic Barber Pole mounted on column x=-1.4, z=10.68
    bp_x, bp_y, bp_z = -1.4, FLOOR1_Y + 1.85, 10.74
    mb_ext.box(0.08, 0.12, 0.18, bp_x, bp_y + 0.25, bp_z - 0.14, "Mat_ColonyWroughtIron")
    mb_ext.box(0.08, 0.12, 0.18, bp_x, bp_y - 0.25, bp_z - 0.14, "Mat_ColonyWroughtIron")
    mb_ext.cyl(0.085, 0.085, 0.54, 16, bp_x, bp_y, bp_z, "Mat_ColonyBarberPole", uv=1.0)
    mb_ext.lathe([(0.10, 0.0), (0.11, 0.03), (0.06, 0.08), (0.01, 0.12)], 12, bp_x, bp_y + 0.27, bp_z, "Mat_ColonyBrass", smooth=True)
    mb_ext.lathe([(0.01, -0.12), (0.06, -0.08), (0.11, -0.03), (0.10, 0.0)], 12, bp_x, bp_y - 0.27, bp_z, "Mat_ColonyBrass", smooth=True)

    # Organic Climbing Ivy & Hanging Ferns & Porch Furniture
    add_organic_ivy(mb_ext, [(-1.45, FLOOR1_Y + 0.15, 10.56), (-1.54, FLOOR1_Y + 1.0, 10.60), (-1.36, FLOOR1_Y + 2.1, 10.56), (-1.55, FLOOR2_Y - 0.55, 10.58)], leaves_per_seg=18)
    add_organic_ivy(mb_ext, [(-1.35, FLOOR1_Y + 1.4, 10.56), (-0.80, FLOOR2_Y - 0.85, 10.56), (-0.10, FLOOR2_Y - 0.50, 10.58)], leaves_per_seg=14)
    add_organic_ivy(mb_ext, [(-1.6, FLOOR2_Y - 0.55, 10.58), (-2.6, FLOOR2_Y - 0.48, 10.57), (-3.9, FLOOR2_Y - 0.58, 10.56)], leaves_per_seg=16)
    add_organic_ivy(mb_ext, [(10.6, FLOOR1_Y + 0.2, 10.56), (10.48, FLOOR1_Y + 1.3, 10.60), (10.68, FLOOR1_Y + 2.5, 10.56), (10.52, FLOOR2_Y - 0.55, 10.58)], leaves_per_seg=18)
    add_organic_ivy(mb_ext, [(6.6, FLOOR1_Y + 0.2, 10.56), (6.52, FLOOR1_Y + 1.2, 10.58), (6.65, FLOOR1_Y + 2.1, 10.56)], leaves_per_seg=14)
    add_organic_ivy(mb_ext, [(2.6, FLOOR1_Y + 0.2, 10.56), (2.70, FLOOR1_Y + 1.3, 10.58), (2.55, FLOOR1_Y + 2.4, 10.56)], leaves_per_seg=12)

    for fx in (0.6, 4.6, 8.6):
        add_hanging_fern(mb_ext, fx, FLOOR2_Y - 0.48, 10.45)

    add_coach_lantern(mb_ext, -4.55, FLOOR1_Y + 2.05, 6.98, 0.0)
    add_coach_lantern(mb_ext, -2.25, FLOOR1_Y + 2.05, 6.98, 0.0)
    add_coach_lantern(mb_ext, 11.18, FLOOR1_Y + 2.05, 4.2, math.pi * 0.5)
    add_coach_lantern(mb_ext, 11.18, FLOOR1_Y + 2.05, 1.0, math.pi * 0.5)

    # Floor-2 Porch Roof Terrace Wrought-Iron Railings
    add_iron_railing_span(mb_ext, -5.55, 10.50, 12.92, 10.50, FLOOR2_Y, h=0.88)
    add_iron_railing_span(mb_ext, 12.92, 10.50, 12.92, -2.02, FLOOR2_Y, h=0.88)
    add_iron_railing_span(mb_ext, -5.55, 10.50, -5.55, 6.90, FLOOR2_Y, h=0.88)
    add_iron_railing_span(mb_ext, 12.92, -2.02, 11.10, -2.02, FLOOR2_Y, h=0.88)

    # =========================================================================
    # 5. PIERCED EXTERIOR WALLS (F1, F2, F3) + BAY WINDOW
    # =========================================================================
    def build_pierced_wall(axis, fixed_c, start, end, floor_y, story_h, openings, ext_mat, int_mat):
        uv_ext = 0.22 if ext_mat == "Mat_ColonySiding" else 0.35
        cursor = start
        for op in openings:
            op_s = op["c"] - op["w"] * 0.5
            op_e = op["c"] + op["w"] * 0.5
            if op_s - cursor > 0.02:
                length = op_s - cursor
                mid = (cursor + op_s) * 0.5
                if axis == 'z':
                    mb_ext.box(length, story_h, WALL_T, mid, floor_y + story_h * 0.5, fixed_c, ext_mat, uv=uv_ext)
                    in_z = fixed_c - (WALL_T * 0.5 + 0.02) if fixed_c > 0 else fixed_c + (WALL_T * 0.5 + 0.02)
                    mb_int.box(length, story_h, 0.04, mid, floor_y + story_h * 0.5, in_z, int_mat, uv=0.4)
                else:
                    mb_ext.box(WALL_T, story_h, length, fixed_c, floor_y + story_h * 0.5, mid, ext_mat, uv=uv_ext)
                    in_x = fixed_c - (WALL_T * 0.5 + 0.02) if fixed_c > 0 else fixed_c + (WALL_T * 0.5 + 0.02)
                    mb_int.box(0.04, story_h, length, in_x, floor_y + story_h * 0.5, mid, int_mat, uv=0.4)
            if op["type"] == "window":
                sill_h = op.get("sillH", 0.96)
                win_h = op.get("h", 2.0)
                head_h = story_h - (sill_h + win_h)
                if axis == 'z':
                    mb_ext.box(op["w"], sill_h, WALL_T, op["c"], floor_y + sill_h * 0.5, fixed_c, ext_mat, uv=uv_ext)
                    in_z = fixed_c - (WALL_T * 0.5 + 0.02) if fixed_c > 0 else fixed_c + (WALL_T * 0.5 + 0.02)
                    mb_int.box(op["w"], sill_h, 0.04, op["c"], floor_y + sill_h * 0.5, in_z, int_mat, uv=0.4)
                    if head_h > 0.02:
                        mb_ext.box(op["w"], head_h, WALL_T, op["c"], floor_y + sill_h + win_h + head_h * 0.5, fixed_c, ext_mat, uv=uv_ext)
                        mb_int.box(op["w"], head_h, 0.04, op["c"], floor_y + sill_h + win_h + head_h * 0.5, in_z, int_mat, uv=0.4)
                    add_louvered_window(op["c"], floor_y, fixed_c, op["w"], win_h, 'z', sill_h, fixed_c, op.get("shutters", True))
                else:
                    mb_ext.box(WALL_T, sill_h, op["w"], fixed_c, floor_y + sill_h * 0.5, op["c"], ext_mat, uv=uv_ext)
                    in_x = fixed_c - (WALL_T * 0.5 + 0.02) if fixed_c > 0 else fixed_c + (WALL_T * 0.5 + 0.02)
                    mb_int.box(0.04, sill_h, op["w"], in_x, floor_y + sill_h * 0.5, op["c"], int_mat, uv=0.4)
                    if head_h > 0.02:
                        mb_ext.box(WALL_T, head_h, op["w"], fixed_c, floor_y + sill_h + win_h + head_h * 0.5, op["c"], ext_mat, uv=uv_ext)
                        mb_int.box(0.04, head_h, op["w"], in_x, floor_y + sill_h + win_h + head_h * 0.5, op["c"], int_mat, uv=0.4)
                    add_louvered_window(fixed_c, floor_y, op["c"], op["w"], win_h, 'x', sill_h, fixed_c, op.get("shutters", True))
            elif op["type"] == "door":
                door_h = op.get("h", 2.48)
                head_h = story_h - door_h
                if axis == 'z':
                    mb_ext.box(op["w"], head_h, WALL_T, op["c"], floor_y + door_h + head_h * 0.5, fixed_c, ext_mat, uv=uv_ext)
                    in_z = fixed_c - (WALL_T * 0.5 + 0.02) if fixed_c > 0 else fixed_c + (WALL_T * 0.5 + 0.02)
                    mb_int.box(op["w"], head_h, 0.04, op["c"], floor_y + door_h + head_h * 0.5, in_z, int_mat, uv=0.4)
                    mb_ext.box(op["w"] + 0.24, 0.14, WALL_T + 0.14, op["c"], floor_y + door_h + 0.04, fixed_c, "Mat_ColonyTrim", bevel=0.015)
                    mb_ext.box(0.12, door_h + 0.04, WALL_T + 0.12, op_s - 0.04, floor_y + door_h * 0.5, fixed_c, "Mat_ColonyTrim", bevel=0.01)
                    mb_ext.box(0.12, door_h + 0.04, WALL_T + 0.12, op_e + 0.04, floor_y + door_h * 0.5, fixed_c, "Mat_ColonyTrim", bevel=0.01)
            elif op["type"] == "bay":
                bay_h = op.get("h", 3.12)
                head_h = story_h - bay_h
                if axis == 'z' and head_h > 0.02:
                    mb_ext.box(op["w"], head_h, WALL_T, op["c"], floor_y + bay_h + head_h * 0.5, fixed_c, ext_mat, uv=uv_ext)
                    in_z = fixed_c - (WALL_T * 0.5 + 0.02)
                    mb_int.box(op["w"], head_h, 0.04, op["c"], floor_y + bay_h + head_h * 0.5, in_z, int_mat, uv=0.4)
            cursor = op_e
        if end - cursor > 0.02:
            length = end - cursor
            mid = (cursor + end) * 0.5
            if axis == 'z':
                mb_ext.box(length, story_h, WALL_T, mid, floor_y + story_h * 0.5, fixed_c, ext_mat, uv=uv_ext)
                in_z = fixed_c - (WALL_T * 0.5 + 0.02) if fixed_c > 0 else fixed_c + (WALL_T * 0.5 + 0.02)
                mb_int.box(length, story_h, 0.04, mid, floor_y + story_h * 0.5, in_z, int_mat, uv=0.4)
            else:
                mb_ext.box(WALL_T, story_h, length, fixed_c, floor_y + story_h * 0.5, mid, ext_mat, uv=uv_ext)
                in_x = fixed_c - (WALL_T * 0.5 + 0.02) if fixed_c > 0 else fixed_c + (WALL_T * 0.5 + 0.02)
                mb_int.box(0.04, story_h, length, in_x, floor_y + story_h * 0.5, mid, int_mat, uv=0.4)

    # Floor 1 Exterior Walls
    build_pierced_wall('z', HD, -HW, HW, FLOOR1_Y, STORY_H, [
        {"type": "bay", "c": -8.6, "w": 3.2, "h": 3.12},
        {"type": "door", "c": -3.4, "w": 1.5, "h": 2.5},
        {"type": "window", "c": 0.6, "w": 1.5, "h": 2.0, "sillH": 0.96},
        {"type": "window", "c": 4.6, "w": 1.5, "h": 2.0, "sillH": 0.96},
        {"type": "window", "c": 8.6, "w": 1.5, "h": 2.0, "sillH": 0.96},
    ], "Mat_ColonySiding", "Mat_ColonyPlaster")

    # Sidelight fluted pilasters around front door
    for sx in (-4.4, -2.4):
        mb_ext.box(0.42, 2.52, 0.14, sx, FLOOR1_Y + 1.26, 6.94, "Mat_ColonyTrim", bevel=0.015)
        mb_trans.box(0.26, 1.55, 0.04, sx, FLOOR1_Y + 1.52, 6.94, "Mat_ColonyGlass")

    # SW Projecting Bay Window + Standing-Seam Copper Roof
    mb_ext.box(3.45, 0.24, 1.55, -8.6, FLOOR1_Y - 0.12, 7.52, "Mat_ColonyFieldstone", uv=0.35)
    mb_ext.box(3.40, 0.96, 1.50, -8.6, FLOOR1_Y + 0.48, 7.50, "Mat_ColonySiding", uv=0.22)
    mb_ext.box(3.56, 0.10, 1.62, -8.6, FLOOR1_Y + 0.04, 7.52, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(3.58, 0.12, 1.64, -8.6, FLOOR1_Y + 0.96, 7.52, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(3.68, 0.18, 1.76, -8.6, FLOOR1_Y + 3.10, 7.56, "Mat_ColonyTrim", bevel=0.015)
    # Hipped copper bay roof (4-sided pyramid frustum + standing seam ribs)
    bay_pts = [(-1.82, 0.0), (1.82, 0.0), (1.20, 0.56), (-1.20, 0.56)]
    mb_ext.extrude_2d(bay_pts, 1.72, -8.6, FLOOR1_Y + 3.19, 7.55, "Mat_ColonyCopper", uv=0.6)
    for rx in (-1.35, -0.45, 0.45, 1.35):
        mb_ext.box(0.05, 0.58, 0.05, -8.6 + rx * 0.85, FLOOR1_Y + 3.45, 7.80, "Mat_ColonyCopper", rot=(-0.72, 0, 0))
    mb_ext.box(2.5, 0.08, 0.10, -8.6, FLOOR1_Y + 3.76, 7.55, "Mat_ColonyCopper")
    mb_ext.box(0.36, 2.02, 0.24, -10.0, FLOOR1_Y + 1.94, 8.2, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(0.36, 2.02, 0.24, -7.2, FLOOR1_Y + 1.94, 8.2, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(0.24, 3.1, 1.45, -10.2, FLOOR1_Y + 1.55, 7.5, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(0.24, 3.1, 1.45, -7.0, FLOOR1_Y + 1.55, 7.5, "Mat_ColonyTrim", bevel=0.015)
    add_louvered_window(-8.6, FLOOR1_Y, 8.2, 2.4, 1.92, 'z', 0.96, 8.2, with_shutters=False)

    build_pierced_wall('z', -HD, -HW, HW, FLOOR1_Y, STORY_H, [
        {"type": "window", "c": -7.8, "w": 1.6, "h": 1.95, "sillH": 0.96},
        {"type": "window", "c": 1.5, "w": 1.8, "h": 1.95, "sillH": 0.96},
        {"type": "window", "c": 7.2, "w": 1.8, "h": 1.95, "sillH": 0.96},
    ], "Mat_ColonySiding", "Mat_ColonyPlaster")
    build_pierced_wall('x', -HW, -HD, HD, FLOOR1_Y, STORY_H, [
        {"type": "window", "c": -2.8, "w": 1.6, "h": 1.95, "sillH": 0.96},
        {"type": "window", "c": 2.6, "w": 1.6, "h": 1.95, "sillH": 0.96},
    ], "Mat_ColonySiding", "Mat_ColonyPlaster")
    build_pierced_wall('x', HW, -HD, HD, FLOOR1_Y, STORY_H, [
        {"type": "window", "c": -4.2, "w": 1.5, "h": 1.95, "sillH": 0.96},
        {"type": "window", "c": 4.2, "w": 1.5, "h": 1.95, "sillH": 0.96},
    ], "Mat_ColonySiding", "Mat_ColonyPlaster")

    # Floor 2 Exterior Walls
    build_pierced_wall('z', HD, -HW, HW, FLOOR2_Y, STORY_H, [
        {"type": "window", "c": -8.9, "w": 1.7, "h": 2.0, "sillH": 0.96},
        {"type": "window", "c": -3.4, "w": 1.85, "h": 2.0, "sillH": 0.96, "shutters": False},
        {"type": "window", "c": 1.9, "w": 1.6, "h": 2.0, "sillH": 0.96},
        {"type": "door", "c": 7.3, "w": 1.42, "h": 2.46},
        {"type": "window", "c": 9.4, "w": 2.1, "h": 2.2, "sillH": 0.84, "shutters": False},
    ], "Mat_ColonySiding", "Mat_ColonyPlaster")
    # Center-left projecting tower pavilion pilasters
    for px in (-5.55, -1.25):
        mb_ext.box(0.34, STORY_H * 2.0, 0.36, px, FLOOR1_Y + STORY_H, 6.96, "Mat_ColonyTrim", bevel=0.015)

    build_pierced_wall('z', -HD, -HW, HW, FLOOR2_Y, STORY_H, [
        {"type": "window", "c": -8.9, "w": 1.7, "h": 2.0, "sillH": 0.96},
        {"type": "window", "c": -3.4, "w": 1.7, "h": 2.0, "sillH": 0.96},
        {"type": "window", "c": 2.3, "w": 1.7, "h": 2.0, "sillH": 0.96},
        {"type": "window", "c": 7.6, "w": 2.2, "h": 2.1, "sillH": 0.9},
    ], "Mat_ColonySiding", "Mat_ColonyPlaster")
    build_pierced_wall('x', -HW, -HD, HD, FLOOR2_Y, STORY_H, [
        {"type": "window", "c": -3.6, "w": 1.7, "h": 2.0, "sillH": 0.96},
        {"type": "window", "c": 3.2, "w": 1.7, "h": 2.0, "sillH": 0.96},
    ], "Mat_ColonySiding", "Mat_ColonyPlaster")
    build_pierced_wall('x', HW, -HD, HD, FLOOR2_Y, STORY_H, [
        {"type": "window", "c": -4.1, "w": 3.2, "h": 2.2, "sillH": 0.84, "shutters": False},
        {"type": "window", "c": -0.05, "w": 1.7, "h": 2.05, "sillH": 0.92},
        {"type": "window", "c": 4.0, "w": 4.2, "h": 2.2, "sillH": 0.84, "shutters": False},
    ], "Mat_ColonySiding", "Mat_ColonyPlaster")

    # =========================================================================
    # 6. SECOND EMPIRE CONCAVE BELL-CURVED MANSARD ROOF, 12 ARCHED DORMERS, TOWER & CHIMNEYS
    # =========================================================================
    eave_out_x = HW + 0.65
    eave_out_z = HD + 0.65
    eave_ring_z = eave_out_z - F3_HD
    eave_ring_x = eave_out_x - F3_HW
    # Perimeter-only projecting eaves cornice (leaves F3 interior & S2 completely open!)
    mb_ext.box(eave_out_x * 2, 0.24, eave_ring_z, 0.0, FLOOR3_Y + 0.02, F3_HD + eave_ring_z * 0.5, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(eave_out_x * 2, 0.24, eave_ring_z, 0.0, FLOOR3_Y + 0.02, -(F3_HD + eave_ring_z * 0.5), "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(eave_ring_x, 0.24, F3_HD * 2, -(F3_HW + eave_ring_x * 0.5), FLOOR3_Y + 0.02, 0.0, "Mat_ColonyTrim", bevel=0.015)
    mb_ext.box(eave_ring_x, 0.24, F3_HD * 2, F3_HW + eave_ring_x * 0.5, FLOOR3_Y + 0.02, 0.0, "Mat_ColonyTrim", bevel=0.015)
    # Molded frieze band & paired S-scroll corbel brackets around all 4 eaves
    for sz in (7.12, -7.12):
        mb_ext.box(eave_out_x * 2, 0.34, 0.14, 0.0, FLOOR3_Y - 0.22, sz * 0.96, "Mat_ColonyTrim")
    for sx in (11.32, -11.32):
        mb_ext.box(0.14, 0.34, eave_out_z * 2, sx * 0.96, FLOOR3_Y - 0.22, 0.0, "Mat_ColonyTrim")

    for bx in np.arange(-10.5, 10.6, 1.75):
        for z_pos, r_y in [(6.84, -math.pi * 0.5), (-6.84, math.pi * 0.5)]:
            for off in (-0.12, 0.12):
                add_scroll_bracket(mb_ext, bx + off, FLOOR3_Y - 0.08, z_pos, drop_h=0.50, reach=0.48, thickness=0.08, rot_y=r_y)
    for bz in np.arange(-6.0, 6.1, 1.75):
        for x_pos, r_y in [(-11.04, math.pi), (11.04, 0.0)]:
            for off in (-0.12, 0.12):
                add_scroll_bracket(mb_ext, x_pos, FLOOR3_Y - 0.08, bz + off, drop_h=0.50, reach=0.48, thickness=0.08, rot_y=r_y)

    # Floor 3 Attic Perimeter Walls
    build_pierced_wall('z', F3_HD, -F3_HW, F3_HW, FLOOR3_Y, MANSARD_H, [
        {"type": "window", "c": -8.2, "w": 2.0, "h": 2.05, "sillH": 0.88, "shutters": False},
        {"type": "window", "c": -3.4, "w": 1.9, "h": 2.25, "sillH": 0.82, "shutters": False},
        {"type": "window", "c": 1.1, "w": 1.45, "h": 2.05, "sillH": 0.88, "shutters": False},
        {"type": "window", "c": 4.8, "w": 1.55, "h": 2.05, "sillH": 0.88, "shutters": False},
        {"type": "window", "c": 8.1, "w": 1.55, "h": 2.05, "sillH": 0.88, "shutters": False},
    ], "Mat_ColonySlate", "Mat_ColonyAtticPlaster")
    build_pierced_wall('z', -F3_HD, -F3_HW, F3_HW, FLOOR3_Y, MANSARD_H, [
        {"type": "window", "c": -8.2, "w": 1.7, "h": 2.0, "sillH": 0.88, "shutters": False},
        {"type": "window", "c": -3.4, "w": 1.7, "h": 2.0, "sillH": 0.88, "shutters": False},
        {"type": "window", "c": 6.0, "w": 2.2, "h": 2.05, "sillH": 0.88, "shutters": False},
    ], "Mat_ColonySlate", "Mat_ColonyAtticPlaster")
    build_pierced_wall('x', -F3_HW, -F3_HD, F3_HD, FLOOR3_Y, MANSARD_H, [
        {"type": "window", "c": -2.8, "w": 1.7, "h": 2.0, "sillH": 0.88, "shutters": False},
        {"type": "window", "c": 2.8, "w": 1.7, "h": 2.0, "sillH": 0.88, "shutters": False},
    ], "Mat_ColonySlate", "Mat_ColonyAtticPlaster")
    build_pierced_wall('x', F3_HW, -F3_HD, F3_HD, FLOOR3_Y, MANSARD_H, [
        {"type": "window", "c": -3.0, "w": 2.4, "h": 2.1, "sillH": 0.84, "shutters": False},
        {"type": "window", "c": 3.0, "w": 2.4, "h": 2.1, "sillH": 0.84, "shutters": False},
    ], "Mat_ColonySlate", "Mat_ColonyAtticPlaster")

    # True Concave Bell-Curved Mansard Skirts (flush at eaves base + smooth mitered corner hips!)
    MANSARD_RUN_Z = 1.24
    MANSARD_RUN_X = 1.44

    def mansard_out(t, run):
        return (1.0 - t) ** 1.75 * run + 0.14

    def add_bell_mansard_z(x1, x2, z_inner, sign):
        """Extrude concave Second Empire bell profile along X between x1..x2 (no bottom undercut)."""
        pts = [(sign * mansard_out(0.0, MANSARD_RUN_Z), 0.0)]
        for k in range(1, 7):
            t = k / 6.0
            pts.append((sign * mansard_out(t, MANSARD_RUN_Z), t * MANSARD_H))
        pts.append((0.0, MANSARD_H))
        pts.append((0.0, 0.0))
        length = x2 - x1
        mx = (x1 + x2) * 0.5
        mb_ext.extrude_2d(pts, length, mx, FLOOR3_Y, z_inner, "Mat_ColonySlate", rot=(0.0, -math.pi * 0.5, 0.0), uv=0.28)

    def add_bell_mansard_x(z1, z2, x_inner, sign):
        """Extrude concave Second Empire bell profile along Z between z1..z2 (no bottom undercut)."""
        pts = [(sign * mansard_out(0.0, MANSARD_RUN_X), 0.0)]
        for k in range(1, 7):
            t = k / 6.0
            pts.append((sign * mansard_out(t, MANSARD_RUN_X), t * MANSARD_H))
        pts.append((0.0, MANSARD_H))
        pts.append((0.0, 0.0))
        length = z2 - z1
        mz = (z1 + z2) * 0.5
        mb_ext.extrude_2d(pts, length, x_inner, FLOOR3_Y, mz, "Mat_ColonySlate", rot=(0.0, 0.0, 0.0), uv=0.28)

    for x1, x2 in [(-9.94, -9.20), (-7.20, -4.35), (-2.45, 0.35), (1.85, 4.00), (5.60, 7.30), (8.90, 9.94)]:
        add_bell_mansard_z(x1, x2, F3_HD + 0.14, 1.0)
    for x1, x2 in [(-9.94, -9.05), (-7.35, -4.25), (-2.55, 4.90), (7.10, 9.94)]:
        add_bell_mansard_z(x1, x2, -(F3_HD + 0.14), -1.0)
    for z1, z2 in [(-5.94, -3.65), (-1.95, 1.95), (3.65, 5.94)]:
        add_bell_mansard_x(z1, z2, -(F3_HW + 0.14), -1.0)
    for z1, z2 in [(-5.94, -4.20), (-1.80, 1.80), (4.20, 5.94)]:
        add_bell_mansard_x(z1, z2, F3_HW + 0.14, 1.0)

    # Smooth Mitered Concave Mansard Corner Hips + Standing-Seam Copper Hip Ribs
    for sx in (-1.0, 1.0):
        for sz in (-1.0, 1.0):
            x_in = sx * (F3_HW + 0.14)
            z_in = sz * (F3_HD + 0.14)
            for k in range(6):
                t0 = k / 6.0
                t1 = (k + 1) / 6.0
                y0 = FLOOR3_Y + t0 * MANSARD_H
                y1 = FLOOR3_Y + t1 * MANSARD_H
                ox0, oz0 = mansard_out(t0, MANSARD_RUN_X), mansard_out(t0, MANSARD_RUN_Z)
                ox1, oz1 = mansard_out(t1, MANSARD_RUN_X), mansard_out(t1, MANSARD_RUN_Z)
                c0 = (sx * (F3_HW + 0.14 + ox0), y0, sz * (F3_HD + 0.14 + oz0))
                c1 = (sx * (F3_HW + 0.14 + ox1), y1, sz * (F3_HD + 0.14 + oz1))
                ze0 = (x_in, y0, c0[2])
                ze1 = (x_in, y1, c1[2])
                xe0 = (c0[0], y0, z_in)
                xe1 = (c1[0], y1, z_in)
                nz_dir = (0.0, 0.35, sz)
                nx_dir = (sx, 0.35, 0.0)
                mb_ext.quad(ze0, c0, c1, ze1, "Mat_ColonySlate", uvs=((0, 0), (1, 0), (1, 1), (0, 1)), normal=nz_dir)
                mb_ext.quad(c0, xe0, xe1, c1, "Mat_ColonySlate", uvs=((0, 0), (1, 0), (1, 1), (0, 1)), normal=nx_dir)
            mb_ext.pipe([
                (sx * (F3_HW + 0.14 + mansard_out(0.0, MANSARD_RUN_X)), FLOOR3_Y + 0.04, sz * (F3_HD + 0.14 + mansard_out(0.0, MANSARD_RUN_Z))),
                (sx * (F3_HW + 0.14 + mansard_out(0.5, MANSARD_RUN_X)), FLOOR3_Y + MANSARD_H * 0.5, sz * (F3_HD + 0.14 + mansard_out(0.5, MANSARD_RUN_Z))),
                (sx * (F3_HW + 0.14 + mansard_out(1.0, MANSARD_RUN_X)), ROOF_Y + 0.04, sz * (F3_HD + 0.14 + mansard_out(1.0, MANSARD_RUN_Z))),
            ], 0.065, 8, "Mat_ColonyCopper")

    # 12 Ornate Arched Mansard Dormers (Front, Back, West & East) with clean HALF-ARCH Copper Bonnets
    def add_arched_dormer(cx, cz, dw, dh, sill_h, axis='z', sign=1.0):
        yaw = 0.0 if (axis == 'z' and sign > 0) else (math.pi if axis == 'z' else (math.pi * 0.5 if sign > 0 else -math.pi * 0.5))
        with mb_ext.frame((cx, FLOOR3_Y + sill_h, cz), yaw):
            for sx in (-1.0, 1.0):
                mb_ext.box(0.16, dh + 0.18, 1.05, sx * (dw * 0.5 + 0.06), dh * 0.5, 0.52, "Mat_ColonySlate", uv=0.35)
                mb_ext.box(0.14, dh + 0.10, 0.14, sx * (dw * 0.5 + 0.08), dh * 0.5, 1.00, "Mat_ColonyTrim", bevel=0.01)
                add_scroll_bracket(mb_ext, sx * (dw * 0.5 + 0.18), 0.55, 0.96, drop_h=0.52, reach=0.26, thickness=0.06, rot_y=-math.pi * 0.5)
            # Arched hood pediment + upper half-shell copper bonnet roof + spire finial
            r_arch = dw * 0.5 + 0.16
            h_arch = r_arch * 0.54
            pts = [(-r_arch, 0.0)]
            for i in range(15):
                a = math.pi - (i / 14.0) * math.pi
                pts.append((math.cos(a) * r_arch, math.sin(a) * h_arch))
            pts.append((r_arch, 0.0))
            mb_ext.extrude_2d(pts, 1.06, 0.0, dh - 0.02, 0.55, "Mat_ColonyTrim", uv=0.6)
            # Upper curved bonnet arch shell ONLY (never blocks the window below!)
            bonnet_pts = []
            for i in range(15):
                a = math.pi - (i / 14.0) * math.pi
                bonnet_pts.append((math.cos(a) * (r_arch + 0.05), math.sin(a) * (h_arch + 0.06)))
            for i in range(14, -1, -1):
                a = math.pi - (i / 14.0) * math.pi
                bonnet_pts.append((math.cos(a) * (r_arch - 0.06), math.sin(a) * (h_arch - 0.05)))
            mb_ext.extrude_2d(bonnet_pts, 1.14, 0.0, dh - 0.01, 0.56, "Mat_ColonyCopper", uv=0.5)
            mb_ext.lathe([(0.055, 0.0), (0.038, 0.14), (0.01, 0.42)], 8, 0.0, dh + h_arch + 0.05, 1.02, "Mat_ColonyCopper", smooth=True)

    for dx, dw, dh, sh in [(-8.2, 2.0, 2.05, 0.88), (-3.4, 1.9, 2.25, 0.82), (1.1, 1.45, 2.05, 0.88), (4.8, 1.55, 2.05, 0.88), (8.1, 1.55, 2.05, 0.88)]:
        add_arched_dormer(dx, F3_HD, dw, dh, sh, 'z', 1.0)
    for dx, dw in [(-8.2, 1.7), (-3.4, 1.7), (6.0, 2.2)]:
        add_arched_dormer(dx, -F3_HD, dw, 2.05, 0.88, 'z', -1.0)
    for dz in (-2.8, 2.8):
        add_arched_dormer(-F3_HW, dz, 1.7, 2.0, 0.88, 'x', -1.0)
    for dz in (-3.0, 3.0):
        add_arched_dormer(F3_HW, dz, 2.4, 2.1, 0.84, 'x', 1.0)

    # Center-Left Second Empire Tower Crown + Ornate Widow's Walk Cresting (firmly seated on ROOF_Y)
    tw_x = -3.4
    mb_ext.box(4.7, 0.28, 1.25, tw_x, FLOOR3_Y + 0.10, 6.72, "Mat_ColonyTrim", bevel=0.02)
    mb_ext.box(4.75, 0.22, 2.35, tw_x, ROOF_Y - 0.02, 6.18, "Mat_ColonyTrim", bevel=0.02)
    tw_pts = []
    for k in range(8):
        t = k / 7.0
        half_w = 1.45 + (1.0 - t) ** 1.65 * 0.85
        tw_pts.append((-half_w, t * 2.65))
    for k in range(7, -1, -1):
        t = k / 7.0
        half_w = 1.45 + (1.0 - t) ** 1.65 * 0.85
        tw_pts.append((half_w, t * 2.65))
    mb_ext.extrude_2d(tw_pts, 2.15, tw_x, ROOF_Y + 0.04, 6.18, "Mat_ColonySlate", uv=0.30)
    mb_ext.box(3.15, 0.22, 2.25, tw_x, ROOF_Y + 2.74, 6.18, "Mat_ColonyTrim", bevel=0.02)
    # Ornamental arched oculus dormer seated on tower crown front face
    add_arched_dormer(tw_x, 6.32, 1.18, 1.05, ROOF_Y - FLOOR3_Y + 0.30, 'z', 1.0)
    mb_ext.box(1.10, 0.95, 0.12, tw_x, ROOF_Y + 0.85, 7.22, "Mat_ColonyTrim", bevel=0.01)
    mb_ext.box(0.86, 0.74, 0.14, tw_x, ROOF_Y + 0.85, 7.23, "Mat_ColonyGlass")
    # Wrought-iron Widow's Walk cresting & 4 turned corner finials atop tower
    add_iron_railing_span(mb_ext, tw_x - 1.45, 7.22, tw_x + 1.45, 7.22, ROOF_Y + 2.85, h=0.52, spacing=0.18)
    add_iron_railing_span(mb_ext, tw_x - 1.45, 5.18, tw_x + 1.45, 5.18, ROOF_Y + 2.85, h=0.52, spacing=0.18)
    add_iron_railing_span(mb_ext, tw_x - 1.45, 5.18, tw_x - 1.45, 7.22, ROOF_Y + 2.85, h=0.52, spacing=0.18)
    add_iron_railing_span(mb_ext, tw_x + 1.45, 5.18, tw_x + 1.45, 7.22, ROOF_Y + 2.85, h=0.52, spacing=0.18)
    for fx in (tw_x - 1.45, tw_x + 1.45):
        for fz in (5.18, 7.22):
            mb_ext.lathe([(0.06, 0.0), (0.04, 0.15), (0.08, 0.32), (0.02, 0.65)], 10, fx, ROOF_Y + 2.85, fz, "Mat_ColonyWroughtIron", smooth=True)

    # Twin Tall Corbelled Brick Chimneys with Terracotta Pots
    for cz in (-3.2, 2.8):
        mb_ext.box(1.42, 3.45, 1.42, 8.6, ROOF_Y + 1.72, cz, "Mat_ColonyBrick", uv=0.45)
        mb_ext.box(1.56, 0.16, 1.56, 8.6, ROOF_Y + 3.48, cz, "Mat_ColonyBrick", uv=0.45)
        mb_ext.box(1.68, 0.18, 1.68, 8.6, ROOF_Y + 3.64, cz, "Mat_ColonyBrick", uv=0.45)
        mb_ext.box(1.74, 0.14, 1.74, 8.6, ROOF_Y + 3.78, cz, "Mat_ColonyFieldstone", bevel=0.02, uv=0.5)
        for pz in (-0.34, 0.34):
            mb_ext.lathe([(0.16, 0.0), (0.14, 0.25), (0.18, 0.38), (0.13, 0.42)], 12, 8.6, ROOF_Y + 3.85, cz + pz, "Mat_ColonyBrick", smooth=True)

    # =========================================================================
    # 7. INTERIOR SLABS, BASEMENT, GRAND STAIRCASES & FURNITURE
    # =========================================================================
    # Basement flagstone floor & raw timber ceiling joists
    mb_int.box(W - 0.4, 0.18, D - 0.4, 0.0, BASEMENT_Y - 0.09, 0.0, "Mat_ColonyFieldstone", uv=0.35)
    for bx in (-8.8, -5.2, 0.5, 4.4, 8.2):
        mb_int.box(0.28, 0.26, D - 0.6, bx, FLOOR1_Y - 0.24, 0.0, "Mat_ColonyRawTimber", uv=0.5)

    # Ground floor wood slab with Basement Stairwell SB hole
    f1_w_west = SB_X_MIN - (-10.88)
    mb_int.box(f1_w_west, 0.12, D - 0.25, -10.88 + f1_w_west * 0.5, FLOOR1_Y - 0.06, 0.0, "Mat_ColonyHardwood", uv=0.45)
    f1_w_east = 10.88 - SB_X_MAX
    mb_int.box(f1_w_east, 0.12, D - 0.25, SB_X_MAX + f1_w_east * 0.5, FLOOR1_Y - 0.06, 0.0, "Mat_ColonyHardwood", uv=0.45)
    f1_d_south = 6.68 - S1_Z_BOT
    mb_int.box(SB_X_MAX - SB_X_MIN, 0.12, f1_d_south, (SB_X_MIN + SB_X_MAX) * 0.5, FLOOR1_Y - 0.06, S1_Z_BOT + f1_d_south * 0.5, "Mat_ColonyHardwood", uv=0.45)
    f1_d_north = SB_Z_TOP - (-6.68)
    mb_int.box(SB_X_MAX - SB_X_MIN, 0.12, f1_d_north, (SB_X_MIN + SB_X_MAX) * 0.5, FLOOR1_Y - 0.06, -6.68 + f1_d_north * 0.5, "Mat_ColonyHardwood", uv=0.45)

    # Basement 14-step stone & timber staircase + fieldstone cheek walls + voussoir arch
    sb_steps = 14
    sb_run = SB_Z_BOT - SB_Z_TOP
    sb_step_d = sb_run / sb_steps
    sb_mid_x = (SB_X_MIN + SB_X_MAX) * 0.5
    sb_w = SB_X_MAX - SB_X_MIN
    for s in range(sb_steps):
        t = (s + 0.5) / sb_steps
        sz = SB_Z_TOP + t * sb_run
        step_top_y = FLOOR1_Y - t * (FLOOR1_Y - BASEMENT_Y)
        solid_h = max(0.18, step_top_y - BASEMENT_Y)
        mb_int.box(sb_w - 0.04, solid_h, sb_step_d + 0.04, sb_mid_x, BASEMENT_Y + solid_h * 0.5, sz, "Mat_ColonyFieldstone", uv=0.35)
        mb_int.box(sb_w + 0.04, 0.07, sb_step_d + 0.08, sb_mid_x, step_top_y - 0.035, sz + 0.01, "Mat_ColonyRawTimber", bevel=0.01)

    for side in (-1.0, 1.0):
        wall_x = SB_X_MIN - 0.22 if side < 0 else SB_X_MAX + 0.22
        rail_x = SB_X_MIN + 0.04 if side < 0 else SB_X_MAX - 0.04
        stair_h = FLOOR1_Y - BASEMENT_Y
        mb_int.box(0.36, stair_h, sb_run + 0.5, wall_x, BASEMENT_Y + stair_h * 0.5, (SB_Z_TOP + SB_Z_BOT) * 0.5, "Mat_ColonyFieldstone", uv=0.3)
        for pz in (SB_Z_TOP + 0.15, (SB_Z_TOP + SB_Z_BOT) * 0.5, SB_Z_BOT + 0.05):
            mb_int.box(0.16, stair_h, 0.16, rail_x + side * 0.06, BASEMENT_Y + stair_h * 0.5, pz, "Mat_ColonyDarkWood")
        mb_int.pipe([(rail_x, FLOOR1_Y + 0.88, SB_Z_TOP), (rail_x, BASEMENT_Y + 0.88, SB_Z_BOT)], 0.04, 8, "Mat_ColonyRawTimber")

    # Basement stone archway header at bottom of stairs + North cellar voussoir arch (x=0, z=-6.2)
    mb_int.box(sb_w + 0.8, 0.24, 0.36, sb_mid_x, BASEMENT_Y + 2.55, SB_Z_BOT + 0.12, "Mat_ColonyRawTimber")
    for a in range(7):
        ang = math.pi * (0.12 + (a / 6.0) * 0.76)
        mb_int.box(0.26, 0.28, 0.42, sb_mid_x - math.cos(ang) * (sb_w * 0.48), BASEMENT_Y + 2.38 + math.sin(ang) * 0.32, SB_Z_BOT + 0.14, "Mat_ColonyFieldstone", rot=(0, 0, ang - math.pi * 0.5))

    mb_int.box(1.5, 2.35, 0.6, 0.0, BASEMENT_Y + 1.18, -6.48, "Mat_ColonyDarkWood")
    for a in range(11):
        ang = math.pi * (0.08 + (a / 10.0) * 0.84)
        mb_int.box(0.24, 0.34, 0.46, -math.cos(ang) * 0.95, BASEMENT_Y + 1.85 + math.sin(ang) * 0.72, -6.28, "Mat_ColonyFieldstone", rot=(0, 0, ang - math.pi * 0.5))
    # High cellar daylight window (NOTE: x=4.5, z=-6.25 left clear below y=2.0 for undergroundTunnels secret door!)
    mb_int.box(1.25, 0.72, 0.25, 4.6, BASEMENT_Y + 2.75, -6.32, "Mat_ColonyWarmGlow")
    mb_int.box(1.38, 0.1, 0.36, 4.6, BASEMENT_Y + 2.36, -6.26, "Mat_ColonyDarkWood")

    # Jade's Drop-Leaf Artifact Table + Toolbox + Board Games + Yellow Vinyl Chair
    tab_x, tab_z = 2.8, 0.9
    mb_props.box(2.15, 0.08, 1.35, tab_x, BASEMENT_Y + 0.76, tab_z, "Mat_ColonyRawTimber", bevel=0.015)
    for lx, lz in [(-0.88, -0.52), (0.88, -0.52), (-0.88, 0.52), (0.88, 0.52)]:
        mb_props.lathe([(0.04, 0), (0.055, 0.4), (0.045, 0.72)], 10, tab_x + lx, BASEMENT_Y, tab_z + lz, "Mat_ColonyDarkWood", smooth=True)
    mb_props.box(0.56, 0.07, 0.34, tab_x + 0.52, BASEMENT_Y + 0.84, tab_z + 0.18, "Mat_ColonyCeramic")
    mb_props.box(0.46, 0.07, 0.30, tab_x + 0.52, BASEMENT_Y + 0.91, tab_z + 0.18, "Mat_ColonySageFabric")
    mb_props.box(0.44, 0.18, 0.24, tab_x + 0.52, BASEMENT_Y + 1.03, tab_z + 0.18, "Mat_ColonyRedPaint", bevel=0.015)
    mb_props.box(0.14, 0.05, 0.04, tab_x + 0.52, BASEMENT_Y + 1.14, tab_z + 0.18, "Mat_ColonyBrass")
    mb_props.box(0.05, 0.04, 0.02, tab_x + 0.52, BASEMENT_Y + 1.03, tab_z + 0.305, "Mat_ColonyBrass")
    mb_props.box(0.24, 0.16, 0.20, tab_x - 0.45, BASEMENT_Y + 0.89, tab_z + 0.32, "Mat_ColonyRedPaint", bevel=0.01)
    mb_props.lathe([(0.10, 0), (0.16, 0.08), (0.15, 0.16), (0.07, 0.22), (0.08, 0.24)], 14, tab_x - 0.72, BASEMENT_Y + 0.80, tab_z - 0.18, "Mat_ColonyWroughtIron", smooth=True)
    mb_props.pipe([(tab_x - 0.60, BASEMENT_Y + 0.94, tab_z - 0.18), (tab_x - 0.50, BASEMENT_Y + 1.02, tab_z - 0.18)], 0.018, 6, "Mat_ColonyWroughtIron")
    # Bright Yellow Vintage Chrome/Vinyl Chair
    mb_props.box(0.48, 0.07, 0.48, tab_x + 1.45, BASEMENT_Y + 0.46, tab_z + 0.85, "Mat_ColonyYellowVinyl", bevel=0.025)
    mb_props.box(0.46, 0.32, 0.07, tab_x + 1.45, BASEMENT_Y + 0.76, tab_z + 1.06, "Mat_ColonyYellowVinyl", bevel=0.025)
    for lx, lz in [(-0.2, -0.2), (0.2, -0.2), (-0.2, 0.2), (0.2, 0.2)]:
        mb_props.cyl(0.016, 0.016, 0.45, 8, tab_x + 1.45 + lx, BASEMENT_Y + 0.225, tab_z + 0.85 + lz, "Mat_ColonyBrass")
    # Piped Iron Saddle Rack + Curved Leather Saddle, Medical Scale, Apothecary Cabinet & Electric Organ
    for sz_off in (-0.24, 0.24):
        mb_props.pipe([(-1.65, BASEMENT_Y, -4.6 + sz_off), (-1.35, BASEMENT_Y + 1.25, -4.6 + sz_off), (-1.05, BASEMENT_Y, -4.6 + sz_off)], 0.022, 8, "Mat_ColonyWroughtIron")
    mb_props.pipe([(-1.35, BASEMENT_Y + 1.25, -4.90), (-1.35, BASEMENT_Y + 1.25, -4.30)], 0.026, 8, "Mat_ColonyWroughtIron")
    mb_props.cyl(0.22, 0.22, 0.52, 12, -1.35, BASEMENT_Y + 1.26, -4.6, "Mat_ColonyLeather", axis='z')
    mb_props.box(0.42, 1.65, 0.42, -6.2, BASEMENT_Y + 0.82, -4.4, "Mat_ColonyCeramic", bevel=0.02)
    mb_props.box(0.65, 2.0, 2.8, 10.1, BASEMENT_Y + 1.0, -0.6, "Mat_ColonyDarkWood", bevel=0.02)
    mb_props.box(0.62, 0.92, 1.65, -10.1, BASEMENT_Y + 0.46, 1.8, "Mat_ColonyDarkWood", bevel=0.02)
    mb_props.box(0.28, 0.06, 1.45, -9.82, BASEMENT_Y + 0.86, 1.8, "Mat_ColonyCeramic")

    # Sloped triangular spandrel walls under Grand Staircase S1
    s1_run = S1_Z_BOT - S1_Z_TOP
    b_door_h, b_door_w = 1.98, 1.24
    for x_pos, with_cutout in [(S1_X_MAX, True), (S1_X_MIN, False)]:
        pts = [(0.0, 0.0)]
        if with_cutout:
            u1 = -4.96 - S1_Z_TOP
            u2 = -3.72 - S1_Z_TOP
            pts += [(u1, 0.0), (u1, b_door_h), (u2, b_door_h), (u2, 0.0)]
        pts += [(s1_run, 0.0), (0.0, STORY_H)]
        # Extrude in (u=z, v=y), centered along X at x_pos
        mb_int.extrude_2d(pts, 0.14, x_pos, FLOOR1_Y, S1_Z_TOP, "Mat_ColonyDarkWood", rot=(0.0, -math.pi * 0.5, 0.0))
    mb_int.box(0.18, 0.08, b_door_w + 0.16, S1_X_MAX, FLOOR1_Y + b_door_h + 0.04, -4.34, "Mat_ColonyTrim")
    mb_int.box(0.18, b_door_h, 0.08, S1_X_MAX, FLOOR1_Y + b_door_h * 0.5, -4.96, "Mat_ColonyTrim")
    mb_int.box(0.18, b_door_h, 0.08, S1_X_MAX, FLOOR1_Y + b_door_h * 0.5, -3.72, "Mat_ColonyTrim")
    mb_int.box(S1_X_MAX - S1_X_MIN, STORY_H, 0.14, (S1_X_MIN + S1_X_MAX) * 0.5, FLOOR1_Y + STORY_H * 0.5, S1_Z_TOP, "Mat_ColonyDarkWood")

    # Staircase Builder (Turned Balusters, Crimson Runner, Brass Rods, Carved Newel Posts)
    def build_staircase(x_min, x_max, z_bot, z_top, y_bot, y_top, steps=19, runner=True, hollow_under=False):
        sw = x_max - x_min
        mid_x = (x_min + x_max) * 0.5
        dir_z = -1.0 if z_top < z_bot else 1.0
        run = abs(z_top - z_bot)
        step_d = run / steps
        step_r = (y_top - y_bot) / steps
        for i in range(steps):
            top_y = y_bot + (i + 1) * step_r
            sz = z_bot + dir_z * (i + 0.5) * step_d
            solid_h = top_y - y_bot
            if not hollow_under:
                mb_int.box(sw, solid_h, step_d + 0.03, mid_x, y_bot + solid_h * 0.5, sz, "Mat_ColonyRawTimber")
            else:
                mb_int.box(sw, step_r + 0.08, step_d + 0.04, mid_x, top_y - step_r * 0.5 - 0.04, sz, "Mat_ColonyRawTimber")
            mb_int.box(sw + 0.06, 0.05, step_d + 0.08, mid_x, top_y - 0.025, sz, "Mat_ColonyDarkWood", bevel=0.008)
            if runner:
                mb_int.box(sw * 0.58, 0.022, step_d + 0.03, mid_x, top_y + 0.011, sz, "Mat_ColonyRugRed", uv=1.5)
                mb_int.cyl(0.012, 0.012, sw * 0.62, 6, mid_x, top_y + 0.024, sz - dir_z * step_d * 0.45, "Mat_ColonyBrass", axis='x')

        mid_z = (z_bot + z_top) * 0.5
        for rx in (x_min + 0.06, x_max - 0.06):
            mb_int.pipe([(rx, y_bot + 0.94, z_bot), (rx, y_top + 0.94, z_top)], 0.048, 8, "Mat_ColonyDarkWood")
            for py, pz in [(y_bot, z_bot), (y_top, z_top)]:
                mb_int.box(0.16, 1.05, 0.16, rx, py + 0.525, pz, "Mat_ColonyDarkWood", bevel=0.015)
                mb_int.sphere(0.09, 10, 8, rx, py + 1.12, pz, "Mat_ColonyDarkWood")
            for b in range(1, steps, 2):
                t = b / steps
                add_baluster(mb_int, rx, y_bot + t * (y_top - y_bot), z_bot + dir_z * t * run, h=0.88, mat="Mat_ColonyDarkWood")

        # Upper-floor 3-sided balustrade around stairwell opening
        end_z = z_bot + (0.05 if dir_z < 0 else -0.05)
        mb_int.box(sw + 0.2, 0.09, 0.12, mid_x, y_top + 0.96, end_z, "Mat_ColonyDarkWood", bevel=0.01)
        for bx in np.arange(x_min + 0.16, x_max - 0.12, 0.24):
            add_baluster(mb_int, bx, y_top + 0.04, end_z, h=0.88, mat="Mat_ColonyDarkWood")
        for gx in (x_min - 0.04, x_max + 0.04):
            mb_int.box(0.10, 0.09, run + 0.12, gx, y_top + 0.96, mid_z, "Mat_ColonyDarkWood", bevel=0.01)
            for gz in np.arange(min(z_bot, z_top) + 0.25, max(z_bot, z_top) - 0.15, 0.28):
                add_baluster(mb_int, gx, y_top + 0.04, gz, h=0.88, mat="Mat_ColonyDarkWood")

    build_staircase(S1_X_MIN, S1_X_MAX, S1_Z_BOT, S1_Z_TOP, FLOOR1_Y, FLOOR2_Y, hollow_under=True)

    # =========================================================================
    # 8. FLOOR 1 INTERIOR (FOYER, TALISMAN, ARCHES, FIREPLACE, PIANO, DINING)
    # =========================================================================
    # Double-gate entry foyer
    mb_int.box(0.18, STORY_H, 2.4, -5.4, FLOOR1_Y + STORY_H * 0.5, 5.6, "Mat_ColonyPlaster")
    mb_int.box(0.18, STORY_H, 2.4, -1.4, FLOOR1_Y + STORY_H * 0.5, 5.6, "Mat_ColonyPlaster")
    mb_int.box(1.36, STORY_H, 0.18, -4.72, FLOOR1_Y + STORY_H * 0.5, 4.4, "Mat_ColonyPlaster")
    mb_int.box(1.36, STORY_H, 0.18, -2.08, FLOOR1_Y + STORY_H * 0.5, 4.4, "Mat_ColonyPlaster")
    mb_int.box(1.32, STORY_H - 2.34, 0.18, -3.4, FLOOR1_Y + 2.34 + (STORY_H - 2.34) * 0.5, 4.4, "Mat_ColonyPlaster")
    mb_int.box(1.36, 0.09, 0.22, -3.4, FLOOR1_Y + 2.34, 4.4, "Mat_ColonyTrim")
    mb_int.box(0.08, 2.34, 0.22, -4.04, FLOOR1_Y + 1.17, 4.4, "Mat_ColonyTrim")
    mb_int.box(0.08, 2.34, 0.22, -2.76, FLOOR1_Y + 1.17, 4.4, "Mat_ColonyTrim")

    # Carved Stone Talisman hanging in Foyer + Foyer Rug + Console + Coat Rack + Mirror
    mb_props.lathe([(0.0, 0.0), (0.11, 0.08), (0.12, 0.22), (0.04, 0.30), (0.0, 0.32)], 8, -1.54, FLOOR1_Y + 1.50, 5.85, "Mat_ColonyTalisman", smooth=False)
    mb_props.box(1.9, 0.025, 1.4, -3.4, FLOOR1_Y + 0.012, 5.6, "Mat_ColonyRugRed", uv=0.6)
    mb_props.cyl(0.03, 0.04, 1.75, 8, -5.05, FLOOR1_Y + 0.88, 4.75, "Mat_ColonyDarkWood")
    mb_props.box(0.32, 0.78, 0.95, -1.68, FLOOR1_Y + 0.39, 5.2, "Mat_ColonyDarkWood", bevel=0.015)
    mb_props.box(0.05, 0.88, 0.62, -1.52, FLOOR1_Y + 1.55, 5.2, "Mat_ColonyBrass", bevel=0.01)
    mb_props.box(0.06, 0.76, 0.50, -1.53, FLOOR1_Y + 1.55, 5.2, "Mat_ColonyMirror")

    # Wainscoting & Blue Damask Wallpaper Accents (strictly between North back windows — zero overlap!)
    mb_int.box(W - 0.4, 0.92, 0.05, 0.0, FLOOR1_Y + 0.46, -6.62, "Mat_ColonyRawTimber")
    mb_int.box(0.05, 0.92, D - 0.4, -10.82, FLOOR1_Y + 0.46, 0.0, "Mat_ColonyRawTimber")
    mb_int.box(0.05, 0.92, D - 0.4, 10.82, FLOOR1_Y + 0.46, 0.0, "Mat_ColonyRawTimber")
    mb_int.box(4.6, 2.4, 0.04, -3.25, FLOOR1_Y + 2.15, -6.58, "Mat_ColonyBlueDamask", uv=0.5)
    mb_int.box(2.6, 2.4, 0.04, 4.35, FLOOR1_Y + 2.15, -6.58, "Mat_ColonyBlueDamask", uv=0.5)
    mb_int.box(1.7, 2.4, 0.04, 9.55, FLOOR1_Y + 2.15, -6.58, "Mat_ColonyBlueDamask", uv=0.5)

    # Grand Curved Parlor Archways + Turned Fluted Columns + Tiffany Pendant Shades
    for ax in (1.8, -1.6):
        add_porch_arch(mb_int, ax, FLOOR2_Y - 0.18, 0.0, 4.6, drop_h=1.15, depth=0.28, rot_y=math.pi * 0.5)
        for cz in (-2.4, 2.4):
            y_sh = add_turned_column(mb_int, ax, FLOOR1_Y, cz)
            add_lathe_column_shaft(mb_int, ax, y_sh, cz, h=2.58)
        mb_props.cyl(0.014, 0.014, 0.72, 6, ax, FLOOR2_Y - 0.56, 0.0, "Mat_ColonyWroughtIron")
        mb_props.lathe([(0.34, 0.0), (0.30, 0.10), (0.14, 0.22), (0.04, 0.26)], 14, ax, FLOOR2_Y - 1.06, 0.0, "Mat_ColonyWarmGlow", smooth=True)

    # Hanging Brass Dinner Bell on S1 Newel Post
    mb_props.lathe([(0.13, 0.0), (0.08, 0.12), (0.06, 0.20), (0.02, 0.24)], 14, -2.22, FLOOR1_Y + 1.40, S1_Z_BOT - 0.08, "Mat_ColonyBrass", smooth=True)
    mb_props.box(0.28, 0.04, 0.04, -2.32, FLOOR1_Y + 1.66, S1_Z_BOT - 0.08, "Mat_ColonyWroughtIron")

    # Reusable Multi-Arm Brass Chandelier & Floor Lamp & Furniture Props
    def add_chandelier(cx, ceil_y, cz):
        mb_props.cyl(0.02, 0.02, 0.62, 8, cx, ceil_y - 0.31, cz, "Mat_ColonyWroughtIron")
        for i in range(6):
            a = (i * math.pi * 2.0) / 6.0
            sx, sz = math.cos(a) * 0.55, math.sin(a) * 0.55
            mb_props.pipe([(cx, ceil_y - 0.64, cz), (cx + sx, ceil_y - 0.60, cz + sz)], 0.018, 6, "Mat_ColonyBrass")
            mb_props.lathe([(0.04, 0.0), (0.06, 0.06), (0.045, 0.14), (0.01, 0.18)], 10, cx + sx, ceil_y - 0.58, cz + sz, "Mat_ColonyWarmGlow", smooth=True)

    def add_floor_lamp(cx, y0, cz):
        mb_props.lathe([(0.20, 0.0), (0.16, 0.04), (0.04, 0.08), (0.024, 1.55)], 12, cx, y0, cz, "Mat_ColonyBrass", smooth=True)
        mb_props.lathe([(0.28, 0.0), (0.18, 0.34)], 14, cx, y0 + 1.48, cz, "Mat_ColonyWarmGlow", smooth=True)

    def add_table_lamp(cx, y0, cz):
        mb_props.lathe([(0.10, 0.0), (0.06, 0.08), (0.09, 0.16), (0.04, 0.22)], 10, cx, y0, cz, "Mat_ColonyBrass", smooth=True)
        mb_props.lathe([(0.18, 0.0), (0.11, 0.22)], 12, cx, y0 + 0.18, cz, "Mat_ColonyWarmGlow", smooth=True)

    def add_armchair(cx, y0, cz, yaw, mat_fab):
        with mb_props.frame((cx, y0, cz), yaw):
            mb_props.box(0.84, 0.24, 0.80, 0.0, 0.26, 0.0, mat_fab, bevel=0.05)
            mb_props.box(0.86, 0.58, 0.20, 0.0, 0.64, -0.32, mat_fab, bevel=0.06)
            for sx in (-0.37, 0.37):
                mb_props.box(0.16, 0.34, 0.80, sx, 0.44, 0.0, mat_fab, bevel=0.05)
            for lx, lz in [(-0.34, -0.32), (0.34, -0.32), (-0.34, 0.32), (0.34, 0.32)]:
                mb_props.lathe([(0.022, 0.0), (0.036, 0.10), (0.032, 0.14)], 8, lx, 0.0, lz, "Mat_ColonyDarkWood", smooth=True)

    def add_bed(cx, y0, cz, yaw, mat_wood, mat_quilt, mat_accent):
        with mb_props.frame((cx, y0, cz), yaw):
            mb_props.box(1.48, 0.22, 2.08, 0.0, 0.25, 0.0, mat_wood, bevel=0.015)
            for px, pz, ph in [(-0.72, -1.02, 1.24), (0.72, -1.02, 1.24), (-0.72, 1.02, 0.72), (0.72, 1.02, 0.72)]:
                mb_props.box(0.08, ph, 0.08, px, ph * 0.5, pz, mat_wood, bevel=0.01)
                mb_props.sphere(0.055, 8, 6, px, ph + 0.04, pz, mat_wood)
            mb_props.box(1.44, 0.94, 0.08, 0.0, 0.62, -1.02, mat_wood, bevel=0.02)
            mb_props.box(1.44, 0.44, 0.07, 0.0, 0.36, 1.02, mat_wood, bevel=0.015)
            mb_props.box(1.38, 0.22, 1.94, 0.0, 0.47, 0.0, "Mat_ColonySheet", bevel=0.04)
            mb_props.box(1.41, 0.09, 1.32, 0.0, 0.60, 0.28, mat_quilt, bevel=0.03)
            mb_props.box(1.42, 0.06, 0.42, 0.0, 0.64, 0.72, mat_accent, bevel=0.02)
            mb_props.box(0.54, 0.14, 0.36, -0.34, 0.64, -0.70, "Mat_ColonyPillow", bevel=0.04)
            mb_props.box(0.54, 0.14, 0.36, 0.34, 0.64, -0.70, "Mat_ColonyPillow", bevel=0.04)

    def add_bookshelf(cx, y0, cz, yaw, width=1.45):
        with mb_props.frame((cx, y0, cz), yaw):
            mb_props.box(width, 2.05, 0.38, 0.0, 1.025, -0.04, "Mat_ColonyDarkWood", bevel=0.01)
            mb_props.box(width + 0.08, 0.09, 0.44, 0.0, 2.09, 0.0, "Mat_ColonyRawTimber", bevel=0.015)
            bmats = ["Mat_ColonyRugRed", "Mat_ColonyRugBlue", "Mat_ColonySageFabric", "Mat_ColonyRugGold", "Mat_ColonyBurgundy"]
            for s in range(4):
                sy = 0.28 + s * 0.44
                mb_props.box(width - 0.08, 0.04, 0.34, 0.0, sy, 0.02, "Mat_ColonyRawTimber")
                cnt = max(4, int((width - 0.2) / 0.14))
                for b in range(cnt):
                    bx = -(width - 0.24) * 0.5 + b * ((width - 0.24) / max(1, cnt - 1))
                    bh = 0.22 + ((b * 7 + s * 3) % 4) * 0.03
                    mb_props.box(0.08, bh, 0.22, bx, sy + 0.02 + bh * 0.5, 0.06, bmats[(b + s) % len(bmats)])

    def add_dresser(cx, y0, cz, yaw):
        with mb_props.frame((cx, y0, cz), yaw):
            mb_props.box(1.32, 0.84, 0.54, 0.0, 0.42, 0.0, "Mat_ColonyDarkWood", bevel=0.015)
            mb_props.box(1.38, 0.06, 0.58, 0.0, 0.86, 0.0, "Mat_ColonyRawTimber", bevel=0.015)
            mb_props.box(0.84, 0.96, 0.07, 0.0, 1.38, -0.20, "Mat_ColonyDarkWood", bevel=0.015)
            mb_props.box(0.70, 0.82, 0.08, 0.0, 1.38, -0.19, "Mat_ColonyMirror")

    def add_desk(cx, y0, cz, yaw):
        with mb_props.frame((cx, y0, cz), yaw):
            mb_props.box(1.55, 0.07, 0.78, 0.0, 0.74, 0.0, "Mat_ColonyDarkWood", bevel=0.015)
            mb_props.box(0.42, 0.72, 0.68, -0.52, 0.36, 0.0, "Mat_ColonyRawTimber", bevel=0.01)
            mb_props.box(0.42, 0.72, 0.68, 0.52, 0.36, 0.0, "Mat_ColonyRawTimber", bevel=0.01)
            mb_props.box(0.48, 0.06, 0.48, 0.0, 0.45, 0.62, "Mat_ColonyDarkWood", bevel=0.015)
            mb_props.box(0.48, 0.52, 0.07, 0.0, 0.72, 0.84, "Mat_ColonyDarkWood", bevel=0.015)

    def add_telescope(cx, y0, cz, yaw):
        with mb_props.frame((cx, y0, cz), yaw):
            for i in range(3):
                a = i * math.pi * 2.0 / 3.0
                mb_props.pipe([(math.sin(a) * 0.36, 0.0, math.cos(a) * 0.36), (0.0, 1.20, 0.0)], 0.018, 6, "Mat_ColonyDarkWood")
            mb_props.cyl(0.05, 0.06, 0.12, 10, 0.0, 1.22, 0.0, "Mat_ColonyBrass")
            mb_props.cyl(0.045, 0.068, 1.08, 14, 0.0, 1.40, 0.08, "Mat_ColonyBrass", rot=(-0.92, 0.0, 0.0))

    # Ceiling Beams & Chandeliers on F1
    for bx in (-8.0, 0.2, 4.6, 8.6):
        mb_int.box(0.24, 0.22, D - 0.5, bx, FLOOR2_Y - 0.28, 0.0, "Mat_ColonyDarkWood")
    add_chandelier(-7.6, FLOOR2_Y - 0.2, -1.2)
    add_chandelier(6.2, FLOOR2_Y - 0.2, 0.2)

    # East Brick Fireplace (true recessed firebox, glowing logs, mantel corbels, clock, candlesticks & 1:1 painting)
    mb_int.box(0.92, 3.65, 0.72, 10.45, FLOOR1_Y + 1.825, -1.04, "Mat_ColonyBrick", uv=0.45)
    mb_int.box(0.92, 3.65, 0.72, 10.45, FLOOR1_Y + 1.825, 1.04, "Mat_ColonyBrick", uv=0.45)
    mb_int.box(0.45, 1.25, 1.36, 10.68, FLOOR1_Y + 0.625, 0.0, "Mat_ColonyWroughtIron")
    mb_int.box(0.92, 2.40, 1.36, 10.45, FLOOR1_Y + 2.45, 0.0, "Mat_ColonyBrick", uv=0.45)
    mb_props.box(1.16, 0.14, 3.12, 10.32, FLOOR1_Y + 1.56, 0.0, "Mat_ColonyDarkWood", bevel=0.02)
    for mz in (-1.25, 1.25):
        add_scroll_bracket(mb_props, 9.98, FLOOR1_Y + 1.48, mz, drop_h=0.38, reach=0.22, thickness=0.10, rot_y=math.pi, mat="Mat_ColonyDarkWood")
    # Charred firewood logs & glowing embers inside hearth
    for lz, ly, ry in [(-0.22, 0.14, 0.2), (0.20, 0.14, -0.2), (0.0, 0.24, 0.0)]:
        mb_props.cyl(0.075, 0.085, 0.72, 8, 10.22, FLOOR1_Y + ly, lz, "Mat_ColonyRawTimber", axis='z', rot=(0, ry, 0))
    mb_props.box(0.32, 0.12, 0.66, 10.22, FLOOR1_Y + 0.08, 0.0, "Mat_ColonyWarmGlow")
    # Brass fireplace screen fender + mantel clock & candlesticks
    mb_props.box(0.04, 0.24, 1.48, 9.86, FLOOR1_Y + 0.12, 0.0, "Mat_ColonyBrass", bevel=0.008)
    mb_props.box(0.22, 0.34, 0.38, 10.12, FLOOR1_Y + 1.80, 0.0, "Mat_ColonyDarkWood", bevel=0.015)
    mb_props.cyl(0.08, 0.08, 0.04, 14, 10.00, FLOOR1_Y + 1.82, 0.0, "Mat_ColonyCeramic", axis='x')
    for mz in (-1.05, 1.05):
        mb_props.lathe([(0.06, 0), (0.03, 0.14), (0.05, 0.22), (0.015, 0.30)], 10, 10.12, FLOOR1_Y + 1.63, mz, "Mat_ColonyBrass", smooth=True)
    # 1:1 UV-mapped framed parlor painting above mantel
    mb_props.box(0.08, 1.06, 1.46, 9.96, FLOOR1_Y + 2.48, 0.0, "Mat_ColonyBrass", bevel=0.015)
    mb_props.quad((9.91, FLOOR1_Y + 2.04, 0.64), (9.91, FLOOR1_Y + 2.04, -0.64), (9.91, FLOOR1_Y + 2.92, -0.64), (9.91, FLOOR1_Y + 2.92, 0.64), "Mat_ColonyEllisArt1", normal=(-1, 0, 0))

    # Sculpted Victorian Parlor Sofas (with rolled bolster armrests, plump cushions & turned legs)
    def add_victorian_sofa(cx, y0, cz, yaw, length, mat_fab):
        with mb_props.frame((cx, y0, cz), yaw):
            mb_props.box(length, 0.16, 0.86, 0.0, 0.20, 0.0, "Mat_ColonyDarkWood", bevel=0.02)
            # 3 plump seat cushions
            cw = (length - 0.36) / 3.0
            for k in range(3):
                mb_props.box(cw - 0.02, 0.18, 0.74, -(length - 0.36) * 0.5 + (k + 0.5) * cw, 0.36, 0.04, mat_fab, bevel=0.05)
            # Tufted arched backrest
            mb_props.box(length - 0.12, 0.56, 0.22, 0.0, 0.64, -0.32, mat_fab, bevel=0.06)
            # Rolled bolster armrests
            for sx in (-1.0, 1.0):
                mb_props.box(0.18, 0.34, 0.84, sx * (length * 0.5 - 0.09), 0.42, 0.0, mat_fab, bevel=0.05)
                mb_props.cyl(0.11, 0.11, 0.82, 12, sx * (length * 0.5 - 0.09), 0.58, 0.0, mat_fab, axis='z')
            for lx in (-length * 0.44, length * 0.44):
                for lz in (-0.34, 0.34):
                    mb_props.lathe([(0.022, 0), (0.04, 0.08), (0.035, 0.14)], 8, lx, 0.0, lz, "Mat_ColonyDarkWood", smooth=True)

    mb_props.box(4.8, 0.03, 5.4, 6.2, FLOOR1_Y + 0.015, 0.2, "Mat_ColonyRugRed", uv=0.35)
    add_victorian_sofa(4.4, FLOOR1_Y, 0.2, math.pi * 0.5, 2.6, "Mat_ColonySageFabric")
    add_victorian_sofa(6.8, FLOOR1_Y, 2.6, math.pi, 2.2, "Mat_ColonySageFabric")
    mb_props.box(1.1, 0.08, 1.65, 6.6, FLOOR1_Y + 0.48, 0.2, "Mat_ColonyDarkWood", bevel=0.015)
    for tx, tz in [(-0.44, -0.68), (0.44, -0.68), (-0.44, 0.68), (0.44, 0.68)]:
        mb_props.lathe([(0.03, 0), (0.045, 0.22), (0.04, 0.44)], 8, 6.6 + tx, FLOOR1_Y, 0.2 + tz, "Mat_ColonyDarkWood", smooth=True)
    add_armchair(9.4, FLOOR1_Y, -5.2, -0.7, "Mat_ColonyBurgundy")
    add_bookshelf(9.5, FLOOR1_Y, -6.38, 0.0, 1.6)
    add_potted_fern(mb_props, 10.1, FLOOR1_Y, 5.7, 1.0)
    add_armchair(6.6, FLOOR1_Y, -2.5, 0.05, "Mat_ColonyVelvetBlue")
    add_bookshelf(2.5, FLOOR1_Y, 6.38, math.pi, 1.6)

    # Upright Piano (placed on solid back pier between windows) & Grandfather Clock
    mb_props.box(1.55, 1.28, 0.62, 4.35, FLOOR1_Y + 0.64, -6.15, "Mat_ColonyDarkWood", bevel=0.02)
    mb_props.box(1.48, 0.08, 0.28, 4.35, FLOOR1_Y + 0.74, -5.76, "Mat_ColonyCeramic")
    mb_props.box(0.95, 0.48, 0.36, 4.35, FLOOR1_Y + 0.24, -5.15, "Mat_ColonyRawTimber", bevel=0.015)
    mb_props.box(0.56, 2.28, 0.42, -1.2, FLOOR1_Y + 1.14, -6.25, "Mat_ColonyDarkWood", bevel=0.02)
    mb_props.box(0.36, 0.36, 0.05, -1.2, FLOOR1_Y + 1.88, -6.02, "Mat_ColonyCeramic")
    mb_props.box(0.05, 0.58, 0.05, -1.2, FLOOR1_Y + 1.15, -6.02, "Mat_ColonyBrass")

    # West Banquet Dining Table & Chairs + Bay Reading Nook
    mb_props.box(3.8, 0.025, 6.2, -7.8, FLOOR1_Y + 0.012, -1.2, "Mat_ColonyRugBlue", uv=0.35)
    mb_props.box(2.1, 0.10, 5.2, -7.8, FLOOR1_Y + 0.78, -1.2, "Mat_ColonyDarkWood", bevel=0.02)
    for lx, lz in [(-0.85, -2.2), (0.85, -2.2), (-0.85, 2.2), (0.85, 2.2)]:
        mb_props.lathe([(0.05, 0), (0.07, 0.42), (0.055, 0.74)], 10, -7.8 + lx, FLOOR1_Y, -1.2 + lz, "Mat_ColonyDarkWood", smooth=True)
    for cz in (-2.8, -1.7, -0.6, 0.5):
        for sx in (-1.25, 1.25):
            mb_props.box(0.46, 0.06, 0.46, -7.8 + sx, FLOOR1_Y + 0.45, cz, "Mat_ColonyRawTimber", bevel=0.01)
            mb_props.box(0.07, 0.54, 0.46, -7.8 + sx + (0.20 if sx > 0 else -0.20), FLOOR1_Y + 0.72, cz, "Mat_ColonyRawTimber", bevel=0.01)
            for clx, clz in [(-0.18, -0.18), (0.18, -0.18), (-0.18, 0.18), (0.18, 0.18)]:
                mb_props.cyl(0.02, 0.025, 0.44, 6, -7.8 + sx + clx, FLOOR1_Y + 0.22, cz + clz, "Mat_ColonyDarkWood")

    mb_props.box(2.6, 0.025, 1.4, -8.6, FLOOR1_Y + 0.012, 7.2, "Mat_ColonyRugGold", uv=0.5)
    add_armchair(-9.1, FLOOR1_Y, 7.15, 0.35, "Mat_ColonyVelvetBlue")
    add_floor_lamp(-10.1, FLOOR1_Y, 4.4)
    add_floor_lamp(9.6, FLOOR1_Y, 4.8)

    # =========================================================================
    # 9. FLOOR 2 & FLOOR 3 SLABS, PARTITIONS, ELLIS & FATIMA STUDIO, VICTOR ROOM, ROOFTOP
    # =========================================================================
    def add_slab_with_hole(slab_y, ceil_y, min_x, max_x, min_z, max_z, hx0, hx1, hz0, hz1, top_mat):
        for x1, x2, z1, z2 in [
            (min_x, hx0, min_z, max_z),
            (hx1, max_x, min_z, max_z),
            (hx0, hx1, min_z, hz0),
            (hx0, hx1, hz1, max_z),
        ]:
            if x2 - x1 > 0.04 and z2 - z1 > 0.04:
                mb_int.box(x2 - x1, 0.16, z2 - z1, (x1 + x2) * 0.5, slab_y, (z1 + z2) * 0.5, top_mat, uv=0.45)
                if ceil_y is not None:
                    mb_int.box(x2 - x1, 0.06, z2 - z1, (x1 + x2) * 0.5, ceil_y, (z1 + z2) * 0.5, "Mat_ColonyCeiling", uv=0.5)

    add_slab_with_hole(FLOOR2_Y - 0.08, FLOOR2_Y - 0.18, -10.9, 10.9, -6.7, 6.7, S1_X_MIN, S1_X_MAX, S1_Z_TOP, S1_Z_BOT, "Mat_ColonyHardwood")
    add_slab_with_hole(FLOOR3_Y - 0.08, FLOOR3_Y - 0.18, -10.9, 10.9, -6.7, 6.7, S2_X_MIN, S2_X_MAX, S2_Z_BOT, S2_Z_TOP, "Mat_ColonyHardwood")
    add_slab_with_hole(ROOF_Y - 0.08, ROOF_Y - 0.18, -F3_HW, F3_HW, -F3_HD, F3_HD, S3_X_MIN, S3_X_MAX, S3_Z_TOP, S3_Z_BOT, "Mat_ColonyRoofDeck")

    def add_part_z(x1, x2, z, floor_y, story_h, mat, door_x=None, door_w=1.45):
        if door_x is None:
            mb_int.box(x2 - x1, story_h, 0.16, (x1 + x2) * 0.5, floor_y + story_h * 0.5, z, mat, uv=0.4)
            return
        l_len = door_x - door_w * 0.5 - x1
        r_len = x2 - (door_x + door_w * 0.5)
        if l_len > 0.05:
            mb_int.box(l_len, story_h, 0.16, x1 + l_len * 0.5, floor_y + story_h * 0.5, z, mat, uv=0.4)
        if r_len > 0.05:
            mb_int.box(r_len, story_h, 0.16, x2 - r_len * 0.5, floor_y + story_h * 0.5, z, mat, uv=0.4)
        mb_int.box(door_w + 0.04, story_h - 2.38, 0.16, door_x, floor_y + 2.38 + (story_h - 2.38) * 0.5, z, mat, uv=0.4)
        mb_int.box(door_w + 0.14, 0.08, 0.20, door_x, floor_y + 2.38, z, "Mat_ColonyTrim")

    def add_part_x(z1, z2, x, floor_y, story_h, mat, door_z=None, door_w=1.45):
        if door_z is None:
            mb_int.box(0.16, story_h, z2 - z1, x, floor_y + story_h * 0.5, (z1 + z2) * 0.5, mat, uv=0.4)
            return
        b_len = door_z - door_w * 0.5 - z1
        f_len = z2 - (door_z + door_w * 0.5)
        if b_len > 0.05:
            mb_int.box(0.16, story_h, b_len, x, floor_y + story_h * 0.5, z1 + b_len * 0.5, mat, uv=0.4)
        if f_len > 0.05:
            mb_int.box(0.16, story_h, f_len, x, floor_y + story_h * 0.5, z2 - f_len * 0.5, mat, uv=0.4)
        mb_int.box(0.16, story_h - 2.38, door_w + 0.04, x, floor_y + 2.38 + (story_h - 2.38) * 0.5, door_z, mat, uv=0.4)
        mb_int.box(0.20, 0.08, door_w + 0.14, x, floor_y + 2.38, door_z, "Mat_ColonyTrim")

    # Floor 2 Partitions & Rooms
    add_part_z(-10.9, -6.8, -0.6, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster")
    add_part_x(-6.7, -0.6, -6.8, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster", -5.3)
    add_part_x(-0.6, 6.7, -6.8, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster", 4.4)
    add_part_x(1.4, 6.7, -0.6, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster")
    add_part_z(-0.6, 4.4, 1.4, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster", 1.9)
    add_part_z(4.4, 10.9, 1.4, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster", 6.2, 1.5)
    add_part_x(1.4, 6.7, 4.4, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster")
    add_part_x(-6.7, -1.5, 0.2, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster")
    add_part_z(0.2, 4.4, -1.5, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster", 2.3)
    add_part_z(4.4, 10.9, -1.5, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster", 7.4)
    add_part_x(-6.7, -1.5, 4.4, FLOOR2_Y, STORY_H, "Mat_ColonyPlaster")

    build_staircase(S2_X_MIN, S2_X_MAX, S2_Z_BOT, S2_Z_TOP, FLOOR2_Y, FLOOR3_Y)

    # F2 Furniture (matching exact beds.js coordinates!)
    mb_props.box(11.6, 0.025, 1.25, 4.6, FLOOR2_Y + 0.012, -0.05, "Mat_ColonyRugRed", uv=0.35)
    add_bed(-9.5, FLOOR2_Y, -3.2, math.pi * 0.5, "Mat_ColonyDarkWood", "Mat_ColonyRugBlue", "Mat_ColonyRugGold")
    add_dresser(-7.35, FLOOR2_Y, -2.2, -math.pi * 0.5)
    add_bed(-9.5, FLOOR2_Y, 1.6, math.pi * 0.5, "Mat_ColonyRawTimber", "Mat_ColonyRugRed", "Mat_ColonyVelvetBlue")
    add_desk(-10.1, FLOOR2_Y, 4.9, math.pi * 0.5)
    add_bed(3.0, FLOOR2_Y, 4.6, math.pi, "Mat_ColonyDarkWood", "Mat_ColonySageFabric", "Mat_ColonyRugGold")
    add_desk(2.2, FLOOR2_Y, -5.5, 0.0)
    add_bookshelf(3.95, FLOOR2_Y, -3.9, -math.pi * 0.5, 1.8)
    add_bed(5.9, FLOOR2_Y, -4.4, math.pi * 0.5, "Mat_ColonyDarkWood", "Mat_ColonyVelvetBlue", "Mat_ColonyRugRed")
    add_dresser(9.2, FLOOR2_Y, -2.05, math.pi)
    # Moon Suite
    mb_props.box(4.8, 0.03, 3.8, 7.6, FLOOR2_Y + 0.015, 4.1, "Mat_ColonyRugBlue", uv=0.4)
    mb_props.box(0.68, 0.44, 3.6, 10.35, FLOOR2_Y + 0.22, 4.0, "Mat_ColonyVelvetBlue", bevel=0.04)
    add_telescope(9.35, FLOOR2_Y, 5.15, 0.72)
    add_bed(5.55, FLOOR2_Y, 4.55, math.pi * 0.5, "Mat_ColonyDarkWood", "Mat_ColonyVelvetBlue", "Mat_ColonyRugGold")
    add_chandelier(7.6, FLOOR3_Y - 0.2, 4.1)

    # Floor 3 Attic Partitions & Exposed Timber Rafters
    add_part_x(-5.8, 5.8, -6.8, FLOOR3_Y, MANSARD_H, "Mat_ColonyAtticPlaster", 3.4)
    add_part_x(-5.8, 0.0, 2.6, FLOOR3_Y, MANSARD_H, "Mat_ColonyAtticPlaster", -3.0)
    add_part_x(0.0, 5.8, 2.6, FLOOR3_Y, MANSARD_H, "Mat_ColonyAtticPlaster", 3.0)
    add_part_z(2.6, 9.8, 0.0, FLOOR3_Y, MANSARD_H, "Mat_ColonyAtticPlaster")

    for bx in (-8.2, -5.0, -2.2, 0.6, 4.4, 7.8):
        mb_int.box(0.18, 0.20, F3_HD * 2 - 0.3, bx, ROOF_Y - 0.24, 0.0, "Mat_ColonyRawTimber")
    mb_int.box(7.6, 0.20, 0.20, -5.85, ROOF_Y - 0.24, -2.4, "Mat_ColonyRawTimber")
    mb_int.box(9.5, 0.20, 0.20, 4.90, ROOF_Y - 0.24, -2.4, "Mat_ColonyRawTimber")
    mb_int.box(F3_HW * 2 - 0.3, 0.20, 0.20, 0.0, ROOF_Y - 0.24, 2.4, "Mat_ColonyRawTimber")

    # Victor's Attic Room (Sketches + Peach Cans + Bed + Desk)
    add_bed(-8.5, FLOOR3_Y, -3.4, math.pi * 0.5, "Mat_ColonyDarkWood", "Mat_ColonyRugBlue", "Mat_ColonyRugGold")
    add_desk(-8.3, FLOOR3_Y, 0.8, 0.0)
    for idx, (py, pz) in enumerate([(1.75, -0.4), (1.62, 0.2), (1.9, 0.75), (1.45, -0.9), (1.82, -1.4), (1.32, 0.45), (2.1, -0.1), (1.55, 1.25)]):
        m_art = "Mat_ColonyVictorArt1" if idx % 2 == 0 else "Mat_ColonyVictorArt2"
        mb_props.quad((-6.90, FLOOR3_Y + py - 0.19, pz - 0.14), (-6.90, FLOOR3_Y + py - 0.19, pz + 0.14), (-6.90, FLOOR3_Y + py + 0.19, pz + 0.14), (-6.90, FLOOR3_Y + py + 0.19, pz - 0.14), m_art, normal=(1, 0, 0))
    mb_props.box(0.4, 1.75, 1.25, -7.12, FLOOR3_Y + 0.875, -3.8, "Mat_ColonyRawTimber")
    for row in range(2):
        for p in range(4):
            mb_props.cyl(0.055, 0.055, 0.13, 10, -7.15, FLOOR3_Y + 1.82 - row * 0.44, -4.18 + p * 0.23, "Mat_ColonyPeachCan")

    # NE Attic Studio: Ellis & Fatima's Room (A-frame rafters, lath, arched window, sheer drapes, easel, artist stool, gooseneck lamp)
    for rx in (3.3, 4.45, 5.6, 6.75, 7.9, 9.05):
        mb_int.box(0.14, 3.68, 0.14, rx, FLOOR3_Y + 1.78, -5.32, "Mat_ColonyRawTimber", rot=(0.27, 0.0, 0.0))
        mb_int.box(0.14, 3.68, 0.14, rx, FLOOR3_Y + 1.78, -0.48, "Mat_ColonyRawTimber", rot=(-0.27, 0.0, 0.0))
    for ly in np.arange(0.35, 2.95, 0.24):
        # Split North lath strips cleanly outside the North dormer window (x=4.9..7.1)
        mb_int.box(1.75, 0.05, 0.025, 3.85, FLOOR3_Y + ly, -5.66, "Mat_ColonyRawTimber")
        mb_int.box(2.20, 0.05, 0.025, 8.35, FLOOR3_Y + ly, -5.66, "Mat_ColonyRawTimber")
        mb_int.box(6.6, 0.05, 0.025, 6.2, FLOOR3_Y + ly, -0.14, "Mat_ColonyRawTimber")
    for sz in (-5.2, -4.55, -3.9, -1.9, -1.25, -0.6):
        mb_int.box(0.12, 3.55, 0.11, 9.62, FLOOR3_Y + 1.78, sz, "Mat_ColonyRawTimber")
    add_porch_arch(mb_int, 9.6, FLOOR3_Y + 2.92, -2.9, 1.85, drop_h=0.55, depth=0.16, rot_y=math.pi * 0.5)

    # Sculpted pleated sheer curtains hanging from brass rod at East studio window
    mb_props.cyl(0.016, 0.016, 2.6, 8, 9.48, FLOOR3_Y + 2.92, -2.9, "Mat_ColonyBrass", axis='z')
    for k in range(5):
        pz_l = -3.85 + k * 0.12
        off_x = 9.48 + (0.025 if k % 2 == 0 else -0.025)
        mb_trans.quad((off_x, FLOOR3_Y + 0.22, pz_l), (off_x, FLOOR3_Y + 0.22, pz_l + 0.14), (off_x, FLOOR3_Y + 2.92, pz_l + 0.14), (off_x, FLOOR3_Y + 2.92, pz_l), "Mat_ColonySheerCurtain", normal=(-1, 0, 0))
    for k in range(6):
        t = k / 5.0
        pz_top = -2.75 + t * 0.55
        pz_bot = -1.95 + t * 0.42
        off_x = 9.46 + (0.03 if k % 2 == 0 else -0.03)
        mb_trans.quad((off_x - 0.04, FLOOR3_Y + 0.35, pz_bot), (off_x - 0.04, FLOOR3_Y + 0.35, pz_bot + 0.14), (off_x, FLOOR3_Y + 2.92, pz_top + 0.14), (off_x, FLOOR3_Y + 2.92, pz_top), "Mat_ColonySheerCurtain", normal=(-1, 0, 0))

    add_bed(4.85, FLOOR3_Y, -4.15, math.pi * 0.5, "Mat_ColonyRawTimber", "Mat_ColonyRugGold", "Mat_ColonyBurgundy")
    # Easel + 1:1 UV-mapped Charcoal Portraits
    with mb_props.frame((8.35, FLOOR3_Y, -3.72), -1.55):
        mb_props.box(0.05, 1.65, 0.05, -0.24, 0.80, 0.08, "Mat_ColonyRawTimber", rot=(-0.12, 0, 0.14))
        mb_props.box(0.05, 1.65, 0.05, 0.24, 0.80, 0.08, "Mat_ColonyRawTimber", rot=(-0.12, 0, -0.14))
        mb_props.box(0.05, 1.55, 0.05, 0.0, 0.74, -0.32, "Mat_ColonyRawTimber", rot=(0.34, 0, 0))
        mb_props.box(0.76, 0.06, 0.10, 0.0, 0.76, 0.14, "Mat_ColonyDarkWood")
    def add_tilted_canvas(cx, cy, cz, h_c, w_c, tilt_z, art_mat):
        mb_props.box(0.03, h_c, w_c, cx, cy, cz, "Mat_ColonyDarkWood", rot=(0, 0, tilt_z))
        # Tilt quad face around local Z by +tilt_z, offset -0.022 along normal (-X)
        ct, st = math.cos(tilt_z), math.sin(tilt_z)
        hh, hw = h_c * 0.46, w_c * 0.45
        def pt(ly, lz):
            lx = -0.022
            return (cx + lx * ct - ly * st, cy + lx * st + ly * ct, cz + lz)
        mb_props.quad(pt(-hh, hw), pt(-hh, -hw), pt(hh, -hw), pt(hh, hw), art_mat, normal=(-ct, -st, 0))

    add_tilted_canvas(8.32, FLOOR3_Y + 1.68, -3.72, 1.15, 0.64, 0.16, "Mat_ColonyEllisArt1")
    add_tilted_canvas(8.58, FLOOR3_Y + 0.46, -3.28, 0.92, 0.54, 0.12, "Mat_ColonyEllisArt2")
    # Artist Stool & Tapestry Armchair & Gooseneck Studio Lamp
    mb_props.cyl(0.24, 0.24, 0.055, 14, 8.68, FLOOR3_Y + 0.68, -2.65, "Mat_ColonyRawTimber")
    mb_props.cyl(0.045, 0.055, 0.58, 10, 8.68, FLOOR3_Y + 0.36, -2.65, "Mat_ColonyDarkWood")
    for i in range(4):
        ang = i * math.pi * 0.5 + math.pi * 0.25
        mb_props.pipe([(8.68, FLOOR3_Y + 0.36, -2.65), (8.68 + math.cos(ang) * 0.28, FLOOR3_Y, -2.65 + math.sin(ang) * 0.28)], 0.024, 8, "Mat_ColonyDarkWood")
    add_armchair(8.22, FLOOR3_Y, -1.48, -1.45, "Mat_ColonyBurgundy")
    mb_props.pipe([(8.62, FLOOR3_Y + 0.02, -0.92), (8.62, FLOOR3_Y + 1.52, -0.92), (8.52, FLOOR3_Y + 1.68, -1.16), (8.46, FLOOR3_Y + 1.52, -1.30)], 0.018, 8, "Mat_ColonyWroughtIron")
    mb_props.lathe([(0.16, 0.0), (0.05, 0.18), (0.02, 0.22)], 12, 8.46, FLOOR3_Y + 1.44, -1.30, "Mat_ColonyWroughtIron", rot=(0.42, 0, 0), smooth=True)
    mb_props.sphere(0.06, 10, 8, 8.46, FLOOR3_Y + 1.44, -1.32, "Mat_ColonyWarmGlow")

    # SE Attic Bedroom
    add_bed(6.2, FLOOR3_Y, 4.0, math.pi * 0.5, "Mat_ColonyRawTimber", "Mat_ColonyRugRed", "Mat_ColonyVelvetBlue")
    add_dresser(6.2, FLOOR3_Y, 0.48, 0.0)
    add_armchair(8.65, FLOOR3_Y, 2.2, -1.4, "Mat_ColonyBurgundy")

    # Staircase 3 (F3 -> Rooftop) + Level 4 Rooftop Observatory + Penthouse + Iron Railings
    build_staircase(S3_X_MIN, S3_X_MAX, S3_Z_BOT, S3_Z_TOP, FLOOR3_Y, ROOF_Y, steps=17, runner=False)

    rw, rd = F3_HW - 0.15, F3_HD - 0.15
    add_iron_railing_span(mb_ext, -rw, rd, rw, rd, ROOF_Y, h=0.96)
    add_iron_railing_span(mb_ext, -rw, -rd, rw, -rd, ROOF_Y, h=0.96)
    add_iron_railing_span(mb_ext, -rw, -rd, -rw, rd, ROOF_Y, h=0.96)
    add_iron_railing_span(mb_ext, rw, -rd, rw, rd, ROOF_Y, h=0.96)

    ph_h = 2.6
    ph_mid_x = (S3_X_MIN + S3_X_MAX) * 0.5
    ph_mid_z = (S3_Z_BOT + S3_Z_TOP) * 0.5
    ph_len = S3_Z_BOT - S3_Z_TOP + 0.25
    mb_ext.box(2.55, 0.18, ph_len + 0.35, ph_mid_x, ROOF_Y + ph_h + 0.09, ph_mid_z, "Mat_ColonySlate", uv=0.4)
    mb_ext.box(0.18, ph_h, ph_len, S3_X_MIN - 0.08, ROOF_Y + ph_h * 0.5, ph_mid_z, "Mat_ColonySlate", uv=0.4)
    mb_ext.box(0.18, ph_h, ph_len, S3_X_MAX + 0.08, ROOF_Y + ph_h * 0.5, ph_mid_z, "Mat_ColonySlate", uv=0.4)
    mb_ext.box(2.35, ph_h, 0.18, ph_mid_x, ROOF_Y + ph_h * 0.5, S3_Z_BOT + 0.08, "Mat_ColonySlate", uv=0.4)
    mb_ext.box(2.35, 0.36, 0.18, ph_mid_x, ROOF_Y + ph_h - 0.18, S3_Z_TOP - 0.04, "Mat_ColonySlate", uv=0.4)
    mb_ext.box(0.45, ph_h, 0.18, S3_X_MIN + 0.16, ROOF_Y + ph_h * 0.5, S3_Z_TOP - 0.04, "Mat_ColonySlate", uv=0.4)
    mb_ext.box(0.45, ph_h, 0.18, S3_X_MAX - 0.16, ROOF_Y + ph_h * 0.5, S3_Z_TOP - 0.04, "Mat_ColonySlate", uv=0.4)
    add_telescope(6.2, ROOF_Y, -3.6, 0.72)

    # Finalize static merged meshes
    mb_ext.finish()
    mb_int.finish()
    mb_props.finish()
    mb_trans.finish()

    # =========================================================================
    # 10. FIVE SEPARATE HINGED DOOR LEAVES (EXACT PIVOT ORIGINS)
    # =========================================================================
    def make_door_leaf(name, hx, hy, hz, door_w, door_h, axis='z', with_glass=True, mat="Mat_ColonyDarkWood"):
        mb_d = fl.MB(cols["Colony_Doors_Col"], name, mats, origin=(hx, hy, hz))
        cx = hx + (door_w * 0.5 if axis == 'z' else 0.0)
        cz = hz + (0.0 if axis == 'z' else door_w * 0.5)
        if axis == 'z':
            mb_d.box(door_w, door_h, 0.08, cx, hy + door_h * 0.5, cz, mat, bevel=0.008)
            mb_d.box(door_w * 0.74, door_h * 0.32, 0.10, cx, hy + door_h * 0.24, cz, mat, bevel=0.01)
            if with_glass:
                mb_d.box(door_w * 0.62, door_h * 0.40, 0.04, cx, hy + door_h * 0.68, cz, "Mat_ColonyGlass")
            mb_d.box(0.06, 0.16, 0.16, hx + door_w * 0.86, hy + 1.02, cz, "Mat_ColonyBrass", bevel=0.01)
        else:
            mb_d.box(0.08, door_h, door_w, cx, hy + door_h * 0.5, cz, mat, bevel=0.008)
            mb_d.box(0.10, door_h * 0.32, door_w * 0.74, cx, hy + door_h * 0.24, cz, mat, bevel=0.01)
            if with_glass:
                mb_d.box(0.04, door_h * 0.40, door_w * 0.62, cx, hy + door_h * 0.68, cz, "Mat_ColonyGlass")
            mb_d.box(0.16, 0.16, 0.06, cx, hy + 1.02, hz + door_w * 0.86, "Mat_ColonyBrass", bevel=0.01)
        return mb_d.finish()

    make_door_leaf("DoorLeaf_colony_main_front_door", -4.15, FLOOR1_Y, 6.8, 1.50, 2.48, 'z', True, "Mat_ColonyDarkWood")
    make_door_leaf("DoorLeaf_colony_inner_foyer_door", -4.04, FLOOR1_Y, 4.4, 1.28, 2.32, 'z', True, "Mat_ColonyRawTimber")
    make_door_leaf("DoorLeaf_colony_basement_door", S1_X_MAX, FLOOR1_Y, -4.96, 1.24, 1.98, 'x', False, "Mat_ColonyDarkWood")
    make_door_leaf("DoorLeaf_colony_roof_terrace_door", 6.59, FLOOR2_Y, 6.8, 1.42, 2.44, 'z', True, "Mat_ColonyTrim")
    make_door_leaf("DoorLeaf_colony_rooftop_door", S3_X_MIN + 0.36, ROOF_Y, S3_Z_TOP - 0.04, 1.28, 2.22, 'z', True, "Mat_ColonyDarkWood")

    # Save clean blend file BEFORE adding temporary preview studio environment
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # =========================================================================
    # 11. PREVIEW STUDIO LIGHTING, HILLSIDE TERRAIN & MULTI-ANGLE RENDERS
    # =========================================================================
    if render_mode:
        sc = bpy.context.scene
        pcol = cols["Preview_Studio"]

        # Safe engine selection (Blender 5.3.1 EEVEE)
        try:
            sc.render.engine = 'BLENDER_EEVEE_NEXT'
        except TypeError:
            try:
                sc.render.engine = 'BLENDER_EEVEE'
            except TypeError as exc:
                print("Engine note:", exc)

        sc.render.resolution_x = 1152
        sc.render.resolution_y = 648
        sc.render.resolution_percentage = 100
        if hasattr(sc, "eevee") and hasattr(sc.eevee, "taa_render_samples"):
            sc.eevee.taa_render_samples = 24
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.look = 'AgX - Medium High Contrast'
        sc.view_settings.exposure = -0.35

        # Naturalistic Nova Scotia late-afternoon sky world (calibrated strength)
        w = bpy.data.worlds.new("PreviewWorld")
        sc.world = w
        w.use_nodes = True
        nt = w.node_tree
        nt.nodes.clear()
        bg = nt.nodes.new("ShaderNodeBackground")
        bg.inputs["Strength"].default_value = 0.14
        sky = nt.nodes.new("ShaderNodeTexSky")
        try:
            sky.sky_type = 'NISHITA'
        except TypeError:
            pass
        if hasattr(sky, "sun_elevation"):
            sky.sun_elevation = math.radians(24.0)
        if hasattr(sky, "sun_rotation"):
            sky.sun_rotation = math.radians(142.0)
        out = nt.nodes.new("ShaderNodeOutputWorld")
        nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

        # Key sunlight + cool sky fill
        sun_data = bpy.data.lights.new("PreviewSun", 'SUN')
        sun_data.energy = 1.8
        sun_data.color = (1.0, 0.92, 0.80)
        sun_data.angle = math.radians(2.2)
        sun_obj = bpy.data.objects.new("PreviewSun", sun_data)
        sun_obj.rotation_euler = (math.radians(56.0), math.radians(12.0), math.radians(-38.0))
        pcol.objects.link(sun_obj)

        # Interior warm fill lights for atmospheric window glow & interior renders
        for lname, pos_t, energy, rad in [
            ("L_Foyer", (-3.4, FLOOR1_Y + 2.8, 5.4), 140.0, 0.4),
            ("L_Hall", (-1.5, FLOOR1_Y + 3.0, 0.0), 260.0, 0.6),
            ("L_Parlor", (6.2, FLOOR1_Y + 3.0, 0.2), 280.0, 0.6),
            ("L_Dining", (-7.6, FLOOR1_Y + 3.0, -1.0), 240.0, 0.6),
            ("L_Ellis", (7.0, FLOOR3_Y + 2.4, -2.8), 240.0, 0.5),
            ("L_EllisLamp", (8.2, FLOOR3_Y + 1.3, -1.4), 110.0, 0.25),
            ("L_Bsmt1", (2.2, BASEMENT_Y + 2.5, 1.0), 420.0, 0.6),
            ("L_Bsmt2", (-1.5, BASEMENT_Y + 2.4, -2.5), 380.0, 0.6),
            ("L_BsmtStair", (-3.4, BASEMENT_Y + 2.3, 1.2), 260.0, 0.5),
        ]:
            ld = bpy.data.lights.new(lname, 'POINT')
            ld.energy = energy
            ld.color = (1.0, 0.78, 0.50)
            ld.shadow_soft_size = rad
            lo = bpy.data.objects.new(lname, ld)
            lo.location = fl.t2b(*pos_t)
            pcol.objects.link(lo)

        # Colony Hill grassy terrain pad (around foundation at y = -0.15)
        mb_ground = fl.MB(pcol, "Preview_HillGround", mats)
        mats.add("Mat_PreviewGrass", color=srgb(0.18, 0.24, 0.13), roughness=0.95)
        mb_ground.box(90.0, 0.4, 90.0, 0.0, -0.25, 0.0, "Mat_PreviewGrass", uv=0.1)
        mb_ground.finish()

        # Camera helper using Three.js space coordinates -> Blender t2b
        cam_data = bpy.data.cameras.new("PreviewCam")
        cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
        pcol.objects.link(cam_obj)
        sc.camera = cam_obj

        render_colony_previews(preview_dir=preview_dir, which=render_mode)

    if export_glb_path:
        fl.export_glb(blend_path, export_glb_path, "Colony_Exterior_Shell")

    fl.report(blend_path, export_glb_path or blend_path)


if __name__ == "__main__":
    build_from_colony_house()
