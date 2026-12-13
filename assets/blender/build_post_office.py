"""
FROM Series — AAA Hyperrealistic Post Office / Sheriff's Office Generator for Blender 5.3+
Builds Boyd's flat-roofed 1960s civic brick & porcelain-enamel slate-teal Sheriff Station:
  - Exterior: Weathered brick + teal curtain-wall bays, 3D extruded POST OFFICE signage,
    mid-century box lantern, "NIGHTS WITHOUT INCIDENT" signboard, blue USPS mailbox,
    organic evergreen shrubs in mulch bed, tapered aluminum flagpole, rooftop HVAC & vents
  - 3-Zone Interior:
    1) Enclosed Postal Vestibule (Hanging Talisman, Postal Counter, 4x5 Brass PO Boxes,
       Pass-through Cabin Partition, Water Cooler)
    2) Boyd's Sheriff Office (Twin Tanker Desks, Interactive Drawer + Revolver + Cartridges,
       Gooseneck Bar Lamps, Swivel Chairs, Radio & Red Toolbox Table, US Traveler Pin Map
       Corkboard, Credenza, Filing Cabinets, Oscillating Fan, 6x8 Mail Cubbies, Clock)
    3) Holding Cell & Back Room (Iron Cell Cot, Stainless Utility Sink & Mirror,
       Interrogation Table & Chair, Industrial Steel Shelving)

Coordinate contract (fromlib.t2b maps Three.js (x, y, z) -> Blender (x, -z, y)):
  - Front facade faces +Z in Three.js (-Y in Blender), fz = +5.1
  - FLOOR_Y = 0.24, WALL_H = 3.35, W = 14.4 (-7.2..+7.2), D = 10.2 (-5.1..+5.1)
"""

import math
import os
import sys
import bpy
import numpy as np
from mathutils import Vector

BLENDER_DIR = os.path.dirname(os.path.abspath(__file__))
if BLENDER_DIR not in sys.path:
    sys.path.insert(0, BLENDER_DIR)

import fromlib as fl


def srgb(r, g, b, a=1.0):
    """Convert sRGB 0..1 tuple to Blender Linear RGB."""
    return (r ** 2.2, g ** 2.2, b ** 2.2, a)


def render_po_previews(
    preview_dir="/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535",
    which="all",
):
    """Render exterior (01..03) or interior/closeup (04..06) preview angles from live scene."""
    sc = bpy.context.scene
    cam_obj = bpy.data.objects.get("PreviewCam")
    cam_data = cam_obj.data if cam_obj else None
    if not cam_obj:
        return

    FLOOR_Y = 0.24

    def rv(fname, eye_t, target_t, lens=32.0):
        eye_b = fl.t2b(*eye_t)
        tgt_b = fl.t2b(*target_t)
        cam_obj.location = eye_b
        cam_obj.rotation_euler = (tgt_b - eye_b).to_track_quat('-Z', 'Y').to_euler()
        cam_data.lens = lens
        sc.render.filepath = os.path.join(preview_dir, fname)
        bpy.ops.render.render(write_still=True)

    os.makedirs(preview_dir, exist_ok=True)
    if which in ("exterior", "all"):
        rv("po_preview_01_front_hero.png", (-2.6, 4.6, 22.5), (-0.4, 4.6, 1.5), lens=23.0)
        rv("po_preview_02_east_front.png", (15.0, 4.8, 15.5), (0.5, 2.2, 1.0), lens=32.0)
        rv("po_preview_03_rear_roof.png", (-14.5, 5.4, -14.0), (0.0, 2.2, 0.0), lens=32.0)
    if which in ("interior", "all"):
        rv("po_preview_04_closeup_entry.png", (-5.2, 2.2, 11.4), (-2.6, 1.75, 5.2), lens=35.0)
        rv("po_preview_05_interior_office.png", (-0.4, FLOOR_Y + 1.85, 4.2), (4.6, FLOOR_Y + 1.35, 0.6), lens=23.0)
        rv("po_preview_06_interior_cell.png", (-5.2, FLOOR_Y + 1.82, -1.6), (2.2, FLOOR_Y + 1.05, -3.7), lens=23.0)


def build_from_post_office(
    blend_path="/home/yogesh/Videos/FROM/assets/blender/post_office.blend",
    preview_dir="/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535",
    render_mode="exterior",
    export_glb_path=None,
):
    cols = fl.new_scene(
        "PO_Exterior_Col",
        "PO_Interior_Arch_Col",
        "PO_Interior_Props_Col",
        "PO_Transparent_Col",
        "PO_Doors_Col",
        "Preview_Studio",
    )

    rng = np.random.default_rng(1972)

    # =========================================================================
    # 1. PROCEDURAL HYPERREALISTIC PBR TEXTURE PACK & MATERIALS
    # =========================================================================
    mats = fl.Mats()

    def reg_pbr(name, gen_fn, metallic=0.0, roughness=0.75, nrm_strength=1.0, double=False):
        res = gen_fn()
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

    reg_pbr("Mat_POBrick", lambda: fl.tex_brick_weathered(rng, S=1024, rows=16, per=6),
            roughness=0.88, nrm_strength=1.3)
    reg_pbr("Mat_POTealPanel", lambda: fl.tex_enamel_panel(rng, S=512, base=(0.14, 0.34, 0.40), panels_x=2, panels_y=2),
            metallic=0.18, roughness=0.52, nrm_strength=0.9)
    reg_pbr("Mat_POConcrete", lambda: fl.tex_concrete(rng, S=512, tint=(0.48, 0.48, 0.44)),
            roughness=0.92, nrm_strength=1.0)
    reg_pbr("Mat_PORoofGravel", lambda: fl.tex_roof_gravel(rng, S=512),
            roughness=0.94, nrm_strength=1.2)
    reg_pbr("Mat_POCMU", lambda: fl.tex_cmu(rng, S=512, per=4, rows=8, color=(0.34, 0.38, 0.36)),
            roughness=0.90, nrm_strength=0.9)
    reg_pbr("Mat_POInteriorWall", lambda: fl.tex_plaster(rng, S=512, tint=(0.50, 0.53, 0.49), peel=0.45, stains=0.45),
            roughness=0.86, nrm_strength=0.7)
    reg_pbr("Mat_POCeiling", lambda: fl.tex_acoustic(rng, S=512, per=3),
            roughness=0.92, nrm_strength=0.9)
    reg_pbr("Mat_POFloorVCT", lambda: fl.tex_vct(rng, S=512, per=4, a=(0.48, 0.45, 0.39), b=(0.43, 0.41, 0.36)),
            roughness=0.56, nrm_strength=0.65)
    reg_pbr("Mat_POWood", lambda: fl.tex_timber_grain(rng, S=512, base=(0.34, 0.23, 0.14), rough_base=0.56),
            roughness=0.58, nrm_strength=0.8)
    reg_pbr("Mat_PODarkWood", lambda: fl.tex_timber_grain(rng, S=512, base=(0.18, 0.11, 0.07), rough_base=0.46),
            roughness=0.48, nrm_strength=0.75)
    reg_pbr("Mat_POWhiteTrim", lambda: fl.tex_wood_painted_trim(rng, S=512, tint=(0.82, 0.80, 0.74)),
            roughness=0.58, nrm_strength=0.55)

    # Specialty sign & map textures
    img_map = fl.make_img("tex_us_pin_map", fl.tex_us_pin_map(rng, 512))
    mats.add("Mat_POMapBoard", img=img_map, roughness=0.82)

    img_inc = fl.make_img("tex_incident_sign", fl.tex_incident_sign(rng, 512))
    mats.add("Mat_POIncidentSign", img=img_inc, roughness=0.86)

    # Solid & metallic PBR materials (all sRGB -> Linear)
    mats.add("Mat_POFascia", color=srgb(0.18, 0.16, 0.15), roughness=0.78)
    mats.add("Mat_POBaseboard", color=srgb(0.22, 0.24, 0.22), roughness=0.75)
    mats.add("Mat_POChrome", color=srgb(0.78, 0.81, 0.83), metallic=0.90, roughness=0.22)
    mats.add("Mat_POIron", color=srgb(0.14, 0.16, 0.17), metallic=0.80, roughness=0.44)
    mats.add("Mat_POGunSteel", color=srgb(0.26, 0.29, 0.33), metallic=0.90, roughness=0.28)
    mats.add("Mat_POBrass", color=srgb(0.72, 0.57, 0.26), metallic=0.86, roughness=0.30)
    mats.add("Mat_POTanSteel", color=srgb(0.70, 0.61, 0.49), metallic=0.28, roughness=0.54)
    mats.add("Mat_PODarkSteel", color=srgb(0.27, 0.24, 0.20), metallic=0.32, roughness=0.56)
    mats.add("Mat_POLaminate", color=srgb(0.76, 0.74, 0.68), roughness=0.44)
    mats.add("Mat_POSlateFile", color=srgb(0.29, 0.39, 0.42), metallic=0.35, roughness=0.52)
    mats.add("Mat_POCharcoalFile", color=srgb(0.21, 0.23, 0.25), metallic=0.35, roughness=0.54)
    mats.add("Mat_POTealVinyl", color=srgb(0.17, 0.42, 0.36), roughness=0.44)
    mats.add("Mat_POTanVinyl", color=srgb(0.72, 0.61, 0.45), roughness=0.46)
    mats.add("Mat_POBlind", color=srgb(0.78, 0.77, 0.72), metallic=0.20, roughness=0.48)
    mats.add("Mat_POCork", color=srgb(0.56, 0.42, 0.27), roughness=0.92)
    mats.add("Mat_POPaperWhite", color=srgb(0.86, 0.84, 0.77), roughness=0.88)
    mats.add("Mat_POPaperYellow", color=srgb(0.80, 0.71, 0.39), roughness=0.86)
    mats.add("Mat_POBlotter", color=srgb(0.60, 0.52, 0.31), roughness=0.84)
    mats.add("Mat_PORedToolbox", color=srgb(0.56, 0.16, 0.13), metallic=0.28, roughness=0.42)
    mats.add("Mat_POBeigePlastic", color=srgb(0.82, 0.78, 0.69), roughness=0.48)
    mats.add("Mat_POYellowRadio", color=srgb(0.78, 0.64, 0.22), roughness=0.48)
    mats.add("Mat_POBlueFan", color=srgb(0.18, 0.41, 0.51), metallic=0.42, roughness=0.38)
    mats.add("Mat_POMailboxBlue", color=srgb(0.12, 0.26, 0.46), metallic=0.38, roughness=0.44)
    mats.add("Mat_POBlanket", color=srgb(0.78, 0.71, 0.48), roughness=0.92)
    mats.add("Mat_PONoticeBlue", color=srgb(0.15, 0.34, 0.47), roughness=0.58)
    mats.add("Mat_POMirror", color=srgb(0.72, 0.78, 0.82), metallic=0.92, roughness=0.06)
    mats.add("Mat_POTalisman", color=srgb(0.50, 0.48, 0.43), roughness=0.88)
    mats.add("Mat_POPineDark", color=srgb(0.13, 0.22, 0.11), roughness=0.72, double=True)
    mats.add("Mat_POPineLight", color=srgb(0.20, 0.32, 0.16), roughness=0.74, double=True)
    mats.add("Mat_POMulch", color=srgb(0.19, 0.13, 0.08), roughness=0.95)
    mats.add("Mat_POGlass", color=srgb(0.58, 0.72, 0.76), metallic=0.14, roughness=0.06,
             alpha=0.26, double=True, emit=srgb(1.0, 0.74, 0.36), emit_strength=0.06)
    mats.add("Mat_POWaterJug", color=srgb(0.45, 0.72, 0.88), roughness=0.10, alpha=0.55, double=True)
    mats.add("Mat_POWarmGlow", color=srgb(1.0, 0.88, 0.65), roughness=0.22,
             emit=srgb(1.0, 0.74, 0.38), emit_strength=2.2)
    mats.add("Mat_POFluorTube", color=srgb(0.92, 0.96, 0.94), roughness=0.18,
             emit=srgb(0.84, 0.94, 0.88), emit_strength=2.2)
    mats.add("Mat_POPinRed", color=srgb(0.85, 0.20, 0.15), roughness=0.35)
    mats.add("Mat_POPinYellow", color=srgb(0.94, 0.76, 0.22), roughness=0.35)
    mats.add("Mat_POPinBlue", color=srgb(0.18, 0.48, 0.90), roughness=0.35)

    # =========================================================================
    # 2. CANONICAL DIMENSIONS (1:1 WITH src/world/postOffice.js)
    # =========================================================================
    FLOOR_Y = 0.24
    WALL_H = 3.35
    W = 14.4   # X: -7.2 .. +7.2
    D = 10.2   # Z: -5.1 .. +5.1
    HW = W * 0.5
    FZ = D * 0.5
    WALL_T = 0.26

    mb_ext = fl.MB(cols["PO_Exterior_Col"], "PO_Exterior_Shell", mats)
    mb_int = fl.MB(cols["PO_Interior_Arch_Col"], "PO_Interior_Architecture", mats)
    mb_props = fl.MB(cols["PO_Interior_Props_Col"], "PO_Interior_Props", mats)
    mb_trans = fl.MB(cols["PO_Transparent_Col"], "PO_Transparent", mats)

    # =========================================================================
    # 3. REUSABLE ARCHITECTURAL & FURNITURE PROP BUILDERS
    # =========================================================================
    def add_venetian_blinds(cx, cy, cz, width, height, axis='z', slat_count=13):
        if axis == 'z':
            mb_int.box(width, 0.055, 0.055, cx, cy + height * 0.5 - 0.025, cz, "Mat_POWhiteTrim", bevel=0.006)
            step = (height - 0.1) / slat_count
            for i in range(slat_count):
                mb_int.box(width - 0.04, 0.012, 0.032, cx, cy + height * 0.5 - 0.08 - i * step, cz, "Mat_POBlind", rot=(0.30, 0, 0))
        else:
            mb_int.box(0.055, 0.055, width, cx, cy + height * 0.5 - 0.025, cz, "Mat_POWhiteTrim", bevel=0.006)
            step = (height - 0.1) / slat_count
            for i in range(slat_count):
                mb_int.box(0.032, 0.012, width - 0.04, cx, cy + height * 0.5 - 0.08 - i * step, cz, "Mat_POBlind", rot=(0, 0, 0.30))

    def add_office_chair(cx, y0, cz, yaw, seat_mat):
        """Mid-century institutional swivel chair with 5-spoke chrome base, casters, cushioned seat & back."""
        with mb_props.frame((cx, y0, cz), yaw):
            mb_props.cyl(0.024, 0.030, 0.34, 10, 0.0, 0.22, 0.0, "Mat_POChrome")
            for i in range(5):
                a = i * math.pi * 2.0 / 5.0
                mb_props.pipe([(0.0, 0.08, 0.0), (math.cos(a) * 0.27, 0.045, math.sin(a) * 0.27)], 0.015, 6, "Mat_POChrome")
                mb_props.cyl(0.022, 0.022, 0.02, 8, math.cos(a) * 0.27, 0.02, math.sin(a) * 0.27, "Mat_POIron", axis='x', rot=(0, a, 0))
            mb_props.box(0.52, 0.09, 0.50, 0.0, 0.43, 0.0, seat_mat, bevel=0.03)
            mb_props.box(0.04, 0.38, 0.03, 0.0, 0.62, -0.24, "Mat_POChrome", bevel=0.006)
            mb_props.box(0.48, 0.38, 0.08, 0.0, 0.78, -0.22, seat_mat, bevel=0.03)
            for sx in (-0.25, 0.25):
                mb_props.pipe([(sx, 0.44, 0.08), (sx, 0.64, 0.08), (sx, 0.64, -0.20)], 0.012, 6, "Mat_POChrome")
                mb_props.box(0.06, 0.035, 0.32, sx, 0.65, -0.04, seat_mat, bevel=0.012)

    def add_bar_desk_lamp(cx, y0, cz, yaw, metal_mat="Mat_POCharcoalFile"):
        """Iconic mid-century curved-neck fluorescent bar desk lamp."""
        with mb_props.frame((cx, y0, cz), yaw):
            mb_props.box(0.15, 0.035, 0.19, 0.0, 0.018, 0.0, metal_mat, bevel=0.008)
            mb_props.pipe([(0.0, 0.03, -0.04), (0.0, 0.24, -0.05), (0.0, 0.39, 0.04)], 0.012, 8, "Mat_POChrome")
            mb_props.box(0.46, 0.055, 0.11, 0.0, 0.39, 0.04, metal_mat, bevel=0.012)
            mb_props.cyl(0.016, 0.016, 0.42, 8, 0.0, 0.36, 0.04, "Mat_POWarmGlow", axis='x')

    def add_organic_shrub(cx, y0, cz, radius=0.85, height=1.35):
        """Naturalistic multi-stemmed evergreen shrub with layered needle sprays (zero geometric cones)."""
        for b in range(5):
            ang = b * math.pi * 2.0 / 5.0
            mb_ext.pipe([
                (cx, y0, cz),
                (cx + math.cos(ang) * radius * 0.35, y0 + height * 0.45, cz + math.sin(ang) * radius * 0.35),
                (cx + math.cos(ang) * radius * 0.55, y0 + height * 0.80, cz + math.sin(ang) * radius * 0.55),
            ], 0.025, 6, "Mat_PODarkWood")
        for tier in range(4):
            ty = y0 + 0.22 + (tier / 3.0) * (height - 0.30)
            tr = radius * (1.0 - tier * 0.20)
            cnt = 14 - tier * 2
            for i in range(cnt):
                ang = (i / cnt) * math.pi * 2.0 + tier * 0.45
                mat_l = "Mat_POPineDark" if (i + tier) % 2 == 0 else "Mat_POPineLight"
                with mb_ext.frame((cx, ty, cz), ang):
                    mb_ext.poly([
                        (0.0, -0.06, 0.0),
                        (tr * 0.55, 0.12, tr * 0.18),
                        (tr, -0.04, 0.0),
                        (tr * 0.55, 0.12, -tr * 0.18),
                    ], mat_l, uv=2.0)

    # =========================================================================
    # 4. EXTERIOR SHELL, SIGNAGE, SHRUBS, FLAGPOLE & ROOFTOP HVAC
    # =========================================================================
    # Concrete foundation plinth & front entry apron/steps
    mb_ext.box(W + 0.34, 0.88, D + 0.34, 0.0, -0.20, 0.0, "Mat_POConcrete", bevel=0.02, uv=0.4)
    mb_int.box(W - 0.35, 0.06, D - 0.35, 0.0, FLOOR_Y - 0.03, 0.0, "Mat_POFloorVCT", uv=0.45)
    mb_ext.box(2.20, 0.24, 1.25, -1.85, 0.12, FZ + 0.60, "Mat_POConcrete", bevel=0.02, uv=0.5)
    mb_ext.box(2.36, 0.10, 1.32, -1.85, 0.05, FZ + 0.66, "Mat_POConcrete", bevel=0.015, uv=0.5)

    # Left Brick Front Facade (x: -7.2 .. -2.5)
    mb_ext.box(4.70, WALL_H, WALL_T, -4.85, FLOOR_Y + WALL_H * 0.5, FZ, "Mat_POBrick", uv=0.35)
    mb_int.box(4.60, WALL_H, 0.06, -4.85, FLOOR_Y + WALL_H * 0.5, FZ - 0.15, "Mat_POInteriorWall", uv=0.45)
    # Stone water-table sill along brick base
    mb_ext.box(4.78, 0.12, WALL_T + 0.08, -4.85, FLOOR_Y + 0.06, FZ, "Mat_POConcrete", bevel=0.015)

    # Crisp 3D Extruded "POST" / "OFFICE" Aluminum Standoff Letters + Box Wall Lantern
    mb_ext.text("POST", -4.75, FLOOR_Y + 2.34, FZ + 0.16, 0.54, "Mat_POWhiteTrim", extrude=0.04, bevel=0.008, space=1.08)
    mb_ext.text("OFFICE", -4.75, FLOOR_Y + 1.72, FZ + 0.16, 0.54, "Mat_POWhiteTrim", extrude=0.04, bevel=0.008, space=1.08)

    # Mid-century brushed box exterior lantern by doorway
    mb_ext.box(0.28, 0.44, 0.14, -3.05, FLOOR_Y + 2.00, FZ + 0.17, "Mat_POFascia", bevel=0.01)
    mb_ext.box(0.20, 0.28, 0.16, -3.05, FLOOR_Y + 2.02, FZ + 0.20, "Mat_POWarmGlow")

    # Doorway Header, Transom Window & Aluminum Jambs (-2.5 .. -1.16)
    mb_ext.box(1.36, 0.48, WALL_T, -1.86, FLOOR_Y + WALL_H - 0.24, FZ, "Mat_POTealPanel", uv=0.45)
    mb_ext.box(1.32, 0.09, 0.14, -1.86, FLOOR_Y + 2.415, FZ, "Mat_POWhiteTrim", bevel=0.01)
    mb_ext.box(1.24, 0.45, 0.08, -1.86, FLOOR_Y + 2.66, FZ, "Mat_POWhiteTrim", bevel=0.008)
    mb_trans.box(1.14, 0.36, 0.03, -1.86, FLOOR_Y + 2.66, FZ, "Mat_POGlass")
    mb_ext.box(0.14, WALL_H, WALL_T + 0.06, -2.50, FLOOR_Y + WALL_H * 0.5, FZ, "Mat_POWhiteTrim", bevel=0.01)
    mb_ext.box(0.18, WALL_H, WALL_T + 0.08, -1.16, FLOOR_Y + WALL_H * 0.5, FZ, "Mat_POWhiteTrim", bevel=0.01)

    # Right 3 Slate-Teal Porcelain-Enamel & Plate-Glass Bays
    bay_centers = [0.24, 3.02, 5.80]
    bay_w = 2.68
    for bx in bay_centers:
        mb_ext.box(bay_w, 1.18, WALL_T, bx, FLOOR_Y + 0.59, FZ, "Mat_POTealPanel", uv=0.4)
        mb_ext.box(bay_w + 0.04, 0.09, WALL_T + 0.08, bx, FLOOR_Y + 1.21, FZ + 0.02, "Mat_POWhiteTrim", bevel=0.012)
        mb_ext.box(bay_w, 0.50, WALL_T, bx, FLOOR_Y + 3.10, FZ, "Mat_POTealPanel", uv=0.4)
        mb_ext.box(bay_w + 0.04, 0.07, WALL_T + 0.06, bx, FLOOR_Y + 2.86, FZ + 0.01, "Mat_POWhiteTrim", bevel=0.008)
        mb_trans.quad(
            (bx - bay_w * 0.48, FLOOR_Y + 1.25, FZ),
            (bx + bay_w * 0.48, FLOOR_Y + 1.25, FZ),
            (bx + bay_w * 0.48, FLOOR_Y + 2.85, FZ),
            (bx - bay_w * 0.48, FLOOR_Y + 2.85, FZ),
            "Mat_POGlass",
            normal=(0, 0, 1),
        )
        mb_ext.box(0.18, WALL_H, WALL_T + 0.08, bx + bay_w * 0.5 + 0.05, FLOOR_Y + WALL_H * 0.5, FZ, "Mat_POWhiteTrim", bevel=0.01)

    # Iconic "NIGHTS WITHOUT INCIDENT" Sign Stand + Vintage Blue USPS Corner Mailbox
    # Sign Stand at (-4.35, 0, FZ + 1.05) facing front (+Z)
    for sx in (-4.80, -3.90):
        mb_ext.box(0.10, 1.55, 0.10, sx, 0.775, FZ + 1.05, "Mat_POWood", bevel=0.01)
    mb_ext.box(1.12, 0.96, 0.07, -4.35, 1.06, FZ + 1.05, "Mat_PODarkWood", bevel=0.015)
    mb_ext.quad(
        (-4.85, 0.62, FZ + 1.092), (-3.85, 0.62, FZ + 1.092),
        (-3.85, 1.50, FZ + 1.092), (-4.85, 1.50, FZ + 1.092),
        "Mat_POIncidentSign", normal=(0, 0, 1),
    )

    # Vintage Blue Steel USPS Mailbox at (-0.65, 0, FZ + 0.85)
    mb_ext.box(0.54, 0.86, 0.50, -0.65, 0.52, FZ + 0.85, "Mat_POMailboxBlue", bevel=0.02)
    mb_ext.cyl(0.25, 0.25, 0.54, 14, -0.65, 0.95, FZ + 0.85, "Mat_POMailboxBlue", axis='x')
    for lx, lz in [(-0.22, -0.20), (0.22, -0.20), (-0.22, 0.20), (0.22, 0.20)]:
        mb_ext.box(0.06, 0.14, 0.06, -0.65 + lx, 0.07, FZ + 0.85 + lz, "Mat_POMailboxBlue")
    mb_ext.box(0.42, 0.09, 0.06, -0.65, 0.88, FZ + 1.11, "Mat_POWhiteTrim", bevel=0.008)

    # Organic Foundation Evergreen Shrubs in Timber-Edged Mulch Bed at Far-Right Bay
    mb_ext.box(2.35, 0.14, 1.45, 5.85, 0.07, FZ + 0.85, "Mat_POWood", bevel=0.015)
    mb_ext.box(2.15, 0.16, 1.25, 5.85, 0.08, FZ + 0.85, "Mat_POMulch", uv=0.6)
    add_organic_shrub(5.85, 0.14, FZ + 0.85, radius=0.82, height=1.42)
    add_organic_shrub(5.15, 0.14, FZ + 0.78, radius=0.58, height=1.02)
    add_organic_shrub(6.48, 0.14, FZ + 0.74, radius=0.62, height=1.08)

    # Left Brick Side Wall (-X) with exact window spans at z = -2.1 and z = +1.6
    mb_ext.box(WALL_T, 1.25, D, -HW, FLOOR_Y + 0.625, 0.0, "Mat_POBrick", uv=0.35)
    mb_ext.box(WALL_T, 0.60, D, -HW, FLOOR_Y + 3.05, 0.0, "Mat_POBrick", uv=0.35)
    for pz, p_len in [(-3.895, 2.41), (-0.25, 2.52), (3.645, 2.91)]:
        mb_ext.box(WALL_T, 1.54, p_len, -HW, FLOOR_Y + 2.00, pz, "Mat_POBrick", uv=0.35)
        mb_int.box(0.06, 1.54, p_len, -HW + 0.16, FLOOR_Y + 2.00, pz, "Mat_POInteriorWall", uv=0.45)
    mb_int.box(0.06, 1.25, D - 0.3, -HW + 0.16, FLOOR_Y + 0.625, 0.0, "Mat_POInteriorWall", uv=0.45)
    mb_int.box(0.06, 0.60, D - 0.3, -HW + 0.16, FLOOR_Y + 3.05, 0.0, "Mat_POInteriorWall", uv=0.45)

    for wz in (-2.1, 1.6):
        mb_ext.box(WALL_T + 0.12, 0.09, 1.32, -HW - 0.01, FLOOR_Y + 1.25, wz, "Mat_POConcrete", bevel=0.015)
        mb_ext.box(WALL_T + 0.10, 0.10, 1.30, -HW - 0.01, FLOOR_Y + 2.75, wz, "Mat_POBrick", uv=0.45)
        mb_ext.box(WALL_T + 0.08, 1.54, 0.07, -HW + 0.02, FLOOR_Y + 2.00, wz - 0.59, "Mat_POWhiteTrim", bevel=0.008)
        mb_ext.box(WALL_T + 0.08, 1.54, 0.07, -HW + 0.02, FLOOR_Y + 2.00, wz + 0.59, "Mat_POWhiteTrim", bevel=0.008)
        mb_ext.box(0.05, 0.04, 1.14, -HW, FLOOR_Y + 2.00, wz, "Mat_POWhiteTrim")
        mb_trans.box(0.03, 1.46, 1.14, -HW, FLOOR_Y + 2.00, wz, "Mat_POGlass")

    # Right Wall (+X) & Rear Wall (-Z) + Service Downspout / Electric Meter
    mb_ext.box(WALL_T, WALL_H, D, HW, FLOOR_Y + WALL_H * 0.5, 0.0, "Mat_POTealPanel", uv=0.4)
    mb_int.box(0.08, WALL_H, D - 0.3, HW - 0.15, FLOOR_Y + WALL_H * 0.5, 0.0, "Mat_POCMU", uv=0.45)
    mb_ext.box(W, WALL_H, WALL_T, 0.0, FLOOR_Y + WALL_H * 0.5, -FZ, "Mat_POBrick", uv=0.35)
    mb_int.box(W - 0.3, WALL_H, 0.08, 0.0, FLOOR_Y + WALL_H * 0.5, -FZ + 0.15, "Mat_POCMU", uv=0.45)
    # Rear aluminum downspout & electric meter box
    mb_ext.cyl(0.05, 0.05, WALL_H + 0.1, 8, -HW + 0.35, FLOOR_Y + WALL_H * 0.5, -FZ - 0.18, "Mat_POWhiteTrim")
    mb_ext.box(0.36, 0.48, 0.16, -4.8, FLOOR_Y + 1.55, -FZ - 0.18, "Mat_POSlateFile", bevel=0.01)
    mb_ext.cyl(0.09, 0.09, 0.12, 12, -4.8, FLOOR_Y + 1.55, -FZ - 0.28, "Mat_POChrome", axis='z')

    # Flat Overhanging Mid-Century Roof, Stepped Fascia, Gravel Deck, Soffit Lights & Rooftop HVAC
    roof_y = FLOOR_Y + WALL_H
    mb_ext.box(W + 1.65, 0.18, D + 1.65, 0.0, roof_y + 0.08, 0.10, "Mat_POWhiteTrim", bevel=0.015)
    mb_ext.box(W + 1.82, 0.40, D + 1.82, 0.0, roof_y + 0.32, 0.10, "Mat_POFascia", bevel=0.02)
    mb_ext.box(W + 1.86, 0.08, D + 1.86, 0.0, roof_y + 0.54, 0.10, "Mat_POChrome", bevel=0.01)
    mb_ext.box(W + 1.50, 0.04, D + 1.50, 0.0, roof_y + 0.53, 0.10, "Mat_PORoofGravel", uv=0.25)
    for lx in (-4.75, -1.86, 3.0):
        mb_ext.box(0.34, 0.08, 0.24, lx, roof_y - 0.02, FZ + 0.45, "Mat_POFascia")
        mb_ext.box(0.28, 0.04, 0.18, lx, roof_y - 0.04, FZ + 0.45, "Mat_POWarmGlow")

    # Rooftop HVAC Unit, Galvanized Ducts, Vent Stacks & Roof Access Hatch
    hvac_y = roof_y + 0.55
    mb_ext.box(1.85, 0.92, 1.45, 2.2, hvac_y + 0.46, -1.8, "Mat_POSlateFile", bevel=0.025)
    mb_ext.box(1.92, 0.08, 1.52, 2.2, hvac_y + 0.94, -1.8, "Mat_POChrome", bevel=0.01)
    for gx in np.arange(1.45, 2.95, 0.14):
        mb_ext.box(0.04, 0.54, 0.06, gx, hvac_y + 0.46, -1.06, "Mat_POIron")
    mb_ext.box(0.55, 0.42, 1.65, 2.2, hvac_y + 0.24, -0.25, "Mat_POChrome", bevel=0.01)
    mb_ext.box(0.95, 0.26, 0.95, -2.5, hvac_y + 0.13, -2.2, "Mat_POCharcoalFile", bevel=0.02)
    for vx, vz in [(-5.4, -2.8), (-4.2, -3.4)]:
        mb_ext.cyl(0.06, 0.06, 0.72, 10, vx, hvac_y + 0.36, vz, "Mat_POIron")

    # Tapered Aluminum Flagpole (-5.55, 0, FZ + 2.35)
    pole_x, pole_z, pole_h = -5.55, FZ + 2.35, 11.4
    mb_ext.cyl(0.32, 0.28, 0.35, 14, pole_x, 0.08, pole_z, "Mat_POConcrete")
    mb_ext.cyl(0.125, 0.062, pole_h, 16, pole_x, pole_h * 0.5 - 0.25, pole_z, "Mat_POChrome")
    mb_ext.cyl(0.11, 0.11, 0.16, 14, pole_x, pole_h - 1.30, pole_z, "Mat_POFascia")
    mb_ext.sphere(0.13, 12, 10, pole_x, pole_h - 0.16, pole_z, "Mat_POBrass")

    # =========================================================================
    # 5. 3-ZONE INTERIOR ARCHITECTURE & FURNITURE
    # =========================================================================
    # Ceiling + cove baseboards + exterior window blinds
    mb_int.box(W - 0.3, 0.06, D - 0.3, 0.0, roof_y - 0.03, 0.0, "Mat_POCeiling", uv=0.35)
    mb_int.box(W - 0.36, 0.12, 0.04, 0.0, FLOOR_Y + 0.06, -FZ + 0.21, "Mat_POBaseboard")
    mb_int.box(0.04, 0.12, D - 0.36, HW - 0.21, FLOOR_Y + 0.06, 0.0, "Mat_POBaseboard")
    mb_int.box(0.04, 0.12, D - 0.36, -HW + 0.21, FLOOR_Y + 0.06, 0.0, "Mat_POBaseboard")

    for bx in bay_centers:
        mb_int.box(bay_w, 1.18, 0.06, bx, FLOOR_Y + 0.59, FZ - 0.15, "Mat_POInteriorWall", uv=0.45)
        mb_int.box(bay_w, 0.50, 0.06, bx, FLOOR_Y + 3.10, FZ - 0.15, "Mat_POInteriorWall", uv=0.45)
        mb_int.box(bay_w + 0.04, 0.08, 0.10, bx, FLOOR_Y + 1.21, FZ - 0.18, "Mat_POWhiteTrim")
        mb_int.box(bay_w + 0.04, 0.07, 0.08, bx, FLOOR_Y + 2.86, FZ - 0.17, "Mat_POWhiteTrim")
        add_venetian_blinds(bx, FLOOR_Y + 2.04, FZ - 0.18, bay_w - 0.14, 1.56, 'z', 14)
    for wz in (-2.1, 1.6):
        add_venetian_blinds(-HW + 0.2, FLOOR_Y + 2.0, wz, 1.1, 1.4, 'x', 11)

    # 6 Twin-Tube Ceiling Fluorescent Troffers
    for fx, fz_pos, ry in [(0.4, 2.0, 0.0), (2.9, 2.0, 0.0), (5.4, 2.0, 0.0), (-4.2, 2.6, 0.0), (-3.2, -3.1, math.pi * 0.5), (2.8, -3.1, math.pi * 0.5)]:
        with mb_int.frame((fx, roof_y - 0.09, fz_pos), ry):
            mb_int.box(0.26, 0.07, 1.48, 0.0, 0.0, 0.0, "Mat_POWhiteTrim", bevel=0.008)
            mb_int.cyl(0.02, 0.02, 1.34, 8, -0.055, -0.045, 0.0, "Mat_POFluorTube", axis='z')
            mb_int.cyl(0.02, 0.02, 1.34, 8, 0.055, -0.045, 0.0, "Mat_POFluorTube", axis='z')

    # Zone 1: Postal Vestibule & Cabin Partition (x = -1.15, backwall z = -1.35)
    part_x = -1.15
    back_wall_z = -1.35

    # Hanging Stone Talisman inside front doorway
    mb_props.lathe([(0.0, 0.0), (0.10, 0.07), (0.11, 0.20), (0.04, 0.28), (0.0, 0.30)], 8, -2.68, FLOOR_Y + 1.42, FZ - 0.22, "Mat_POTalisman", smooth=False)

    # Solid vestibule back wall at z = +0.55
    mb_int.box(5.98, WALL_H, 0.16, -4.06, FLOOR_Y + WALL_H * 0.5, 0.55, "Mat_POInteriorWall", uv=0.45)
    mb_int.box(5.90, 0.12, 0.04, -4.06, FLOOR_Y + 0.06, 0.65, "Mat_POBaseboard")
    mb_int.box(5.90, 0.12, 0.04, -4.06, FLOOR_Y + 0.06, 0.45, "Mat_POBaseboard")

    # Cabin partition: pass-through bay + doorway + stub
    mb_int.box(0.16, 1.12, 2.9, part_x, FLOOR_Y + 0.56, 3.5, "Mat_POInteriorWall", uv=0.45)
    mb_int.box(0.22, 0.08, 2.92, part_x, FLOOR_Y + 1.14, 3.5, "Mat_POWhiteTrim", bevel=0.01)
    mb_int.box(0.20, 0.07, 2.92, part_x, FLOOR_Y + 2.81, 3.5, "Mat_POWhiteTrim", bevel=0.008)
    mb_int.box(0.16, 0.55, 2.9, part_x, roof_y - 0.275, 3.5, "Mat_POInteriorWall", uv=0.45)
    mb_int.box(0.18, 1.72, 0.10, part_x, FLOOR_Y + 1.98, 4.92, "Mat_POWhiteTrim")
    mb_int.box(0.18, 1.72, 0.10, part_x, FLOOR_Y + 1.98, 2.08, "Mat_POWhiteTrim")
    mb_trans.box(0.03, 1.66, 2.74, part_x, FLOOR_Y + 1.98, 3.5, "Mat_POGlass")
    add_venetian_blinds(part_x + 0.11, FLOOR_Y + 2.44, 3.5, 2.66, 0.66, 'x', 7)

    # Open interior cabin doorway (z: 0.68..2.02) + swung-open glass door
    mb_int.box(0.16, 0.44, 1.38, part_x, roof_y - 0.22, 1.35, "Mat_POInteriorWall", uv=0.45)
    mb_int.box(0.18, 0.10, 1.34, part_x, FLOOR_Y + 2.43, 1.35, "Mat_POWhiteTrim")
    mb_int.box(0.18, 0.46, 1.30, part_x, FLOOR_Y + 2.70, 1.35, "Mat_POWhiteTrim")
    mb_trans.box(0.03, 0.36, 1.18, part_x, FLOOR_Y + 2.70, 1.35, "Mat_POGlass")
    mb_int.box(0.18, WALL_H, 0.10, part_x, FLOOR_Y + WALL_H * 0.5, 0.64, "Mat_POWhiteTrim")

    with mb_int.frame((part_x - 0.06, FLOOR_Y, 2.0), 1.48):
        mb_int.box(0.07, 2.38, 0.10, 0.0, 1.19, -0.05, "Mat_POWhiteTrim", bevel=0.008)
        mb_int.box(0.07, 2.38, 0.10, 0.0, 1.19, -1.16, "Mat_POWhiteTrim", bevel=0.008)
        mb_int.box(0.07, 0.14, 1.20, 0.0, 2.31, -0.60, "Mat_POWhiteTrim")
        mb_int.box(0.07, 0.20, 1.20, 0.0, 0.96, -0.60, "Mat_POWhiteTrim")
        mb_int.box(0.07, 0.22, 1.20, 0.0, 0.11, -0.60, "Mat_POWhiteTrim")
        mb_trans.box(0.025, 1.16, 0.98, 0.0, 1.66, -0.60, "Mat_POGlass")
        mb_trans.box(0.025, 0.64, 0.98, 0.0, 0.54, -0.60, "Mat_POGlass")

    mb_int.box(0.16, WALL_H, 2.07, part_x, FLOOR_Y + WALL_H * 0.5, -0.395, "Mat_POInteriorWall", uv=0.45)

    # Emergency light, clipboards, water cooler w/ translucent blue jug, postal counter & 4x5 PO boxes
    mb_props.box(0.16, 0.22, 0.26, part_x + 0.14, FLOOR_Y + 2.86, 0.2, "Mat_POBeigePlastic", bevel=0.01)
    for ez in (0.1, 0.3):
        mb_props.cyl(0.055, 0.04, 0.10, 10, part_x + 0.16, FLOOR_Y + 3.02, ez, "Mat_POWhiteTrim", axis='x')
    for cz in (-0.08, 0.28):
        mb_props.box(0.02, 0.34, 0.25, part_x + 0.095, FLOOR_Y + 2.02, cz, "Mat_PODarkWood")
        mb_props.box(0.024, 0.28, 0.21, part_x + 0.10, FLOOR_Y + 2.00, cz, "Mat_POPaperWhite")
        mb_props.box(0.03, 0.035, 0.09, part_x + 0.105, FLOOR_Y + 2.16, cz, "Mat_POChrome")
    mb_props.box(0.42, 0.98, 0.44, part_x + 0.32, FLOOR_Y + 0.49, -0.1, "Mat_POBeigePlastic", bevel=0.02)
    mb_props.box(0.44, 0.06, 0.46, part_x + 0.32, FLOOR_Y + 1.00, -0.1, "Mat_POChrome")
    mb_trans.lathe([(0.15, 0.0), (0.16, 0.34), (0.06, 0.44), (0.06, 0.52)], 12, part_x + 0.32, FLOOR_Y + 1.03, -0.1, "Mat_POWaterJug", smooth=True)

    mb_props.box(0.72, 1.04, 2.90, -4.65, FLOOR_Y + 0.52, 2.08, "Mat_POWood", bevel=0.015)
    mb_props.box(0.82, 0.07, 3.00, -4.65, FLOOR_Y + 1.06, 2.08, "Mat_POLaminate", bevel=0.015)
    mb_props.box(0.32, 0.24, 0.40, -4.65, FLOOR_Y + 1.21, 1.40, "Mat_POCork", bevel=0.01)
    mb_props.box(0.30, 1.55, 2.20, -6.82, FLOOR_Y + 1.55, 3.60, "Mat_PODarkWood", bevel=0.015)
    for row in range(4):
        for col in range(5):
            px_d = -6.65
            py_d = FLOOR_Y + 1.02 + row * 0.33
            pz_d = 2.80 + col * 0.40
            mb_props.box(0.04, 0.25, 0.32, px_d, py_d, pz_d, "Mat_POBrass", bevel=0.004)
            mb_props.cyl(0.025, 0.025, 0.02, 8, px_d + 0.025, py_d - 0.04, pz_d, "Mat_POChrome", axis='x')
    mb_props.box(0.46, 0.88, 0.46, -3.55, FLOOR_Y + 0.44, 0.95, "Mat_POBeigePlastic", bevel=0.02)
    mb_props.box(0.48, 0.18, 0.48, -3.55, FLOOR_Y + 0.96, 0.95, "Mat_POBeigePlastic", bevel=0.02)

    # Zone 2: Side Table, Twin Boyd/Deputy Tanker Desks, Swivel Chairs, Clerk Desk & US Pin Map Wall
    side_x, side_z = -0.68, 3.45
    mb_props.box(0.72, 0.05, 2.25, side_x, FLOOR_Y + 0.74, side_z, "Mat_POLaminate", bevel=0.015)
    for lz in (-1.02, 1.02):
        mb_props.box(0.64, 0.72, 0.05, side_x, FLOOR_Y + 0.36, side_z + lz, "Mat_PODarkSteel")
    mb_props.box(0.24, 0.22, 0.48, side_x + 0.04, FLOOR_Y + 0.88, 2.85, "Mat_PORedToolbox", bevel=0.015)
    mb_props.box(0.04, 0.05, 0.16, side_x + 0.04, FLOOR_Y + 1.01, 2.85, "Mat_POChrome")
    mb_props.box(0.32, 0.18, 0.44, side_x + 0.02, FLOOR_Y + 0.86, 3.85, "Mat_POCharcoalFile", bevel=0.01)
    mb_props.box(0.03, 0.09, 0.32, side_x + 0.18, FLOOR_Y + 0.88, 3.85, "Mat_POBeigePlastic")
    mb_props.cyl(0.005, 0.003, 0.55, 6, side_x - 0.10, FLOOR_Y + 1.22, 3.70, "Mat_POChrome")
    add_bar_desk_lamp(side_x + 0.08, FLOOR_Y + 0.77, 4.25, math.pi * 0.5)
    mb_props.box(0.44, 0.36, 0.42, side_x, FLOOR_Y + 0.18, 3.15, "Mat_POCork")
    mb_props.box(0.40, 0.32, 0.38, side_x, FLOOR_Y + 0.16, 3.75, "Mat_POCork")

    # Twin Back-to-Back Tanker Desks
    desk_x, desk_z, desk2_z = 2.55, 1.15, 2.16
    mb_props.box(2.02, 0.06, 1.00, desk_x, FLOOR_Y + 0.75, desk_z, "Mat_POLaminate", bevel=0.018)
    mb_props.box(0.56, 0.72, 0.92, desk_x - 0.68, FLOOR_Y + 0.36, desk_z, "Mat_PODarkSteel", bevel=0.01)
    for d in range(3):
        mb_props.box(0.14, 0.025, 0.03, desk_x - 0.68, FLOOR_Y + 0.18 + d * 0.22, desk_z - 0.47, "Mat_POChrome")
    mb_props.box(0.56, 0.52, 0.92, desk_x + 0.68, FLOOR_Y + 0.26, desk_z, "Mat_PODarkSteel", bevel=0.01)
    mb_props.box(0.14, 0.025, 0.03, desk_x + 0.68, FLOOR_Y + 0.36, desk_z - 0.47, "Mat_POChrome")
    mb_props.box(0.80, 0.58, 0.05, desk_x, FLOOR_Y + 0.42, desk_z + 0.42, "Mat_PODarkSteel")

    mb_props.box(2.02, 0.06, 1.00, desk_x, FLOOR_Y + 0.75, desk2_z, "Mat_POLaminate", bevel=0.018)
    mb_props.box(0.56, 0.72, 0.92, desk_x - 0.68, FLOOR_Y + 0.36, desk2_z, "Mat_POTanSteel", bevel=0.01)
    mb_props.box(0.56, 0.72, 0.92, desk_x + 0.68, FLOOR_Y + 0.36, desk2_z, "Mat_POTanSteel", bevel=0.01)
    mb_props.box(0.80, 0.58, 0.05, desk_x, FLOOR_Y + 0.42, desk2_z - 0.42, "Mat_POTanSteel")
    for d in range(3):
        mb_props.box(0.14, 0.025, 0.03, desk_x - 0.68, FLOOR_Y + 0.18 + d * 0.22, desk2_z + 0.47, "Mat_POChrome")
        mb_props.box(0.14, 0.025, 0.03, desk_x + 0.68, FLOOR_Y + 0.18 + d * 0.22, desk2_z + 0.47, "Mat_POChrome")

    # Desktop props (Blotter, Rotary Phone, Tray, Gooseneck Lamps, Globe, Folders)
    top_y = FLOOR_Y + 0.78
    mb_props.box(0.86, 0.012, 0.54, desk_x - 0.05, top_y + 0.006, desk_z - 0.14, "Mat_POBlotter")
    mb_props.box(0.22, 0.09, 0.24, desk_x - 0.52, top_y + 0.045, desk_z + 0.22, "Mat_POBeigePlastic", bevel=0.015)
    mb_props.box(0.26, 0.045, 0.06, desk_x - 0.52, top_y + 0.11, desk_z + 0.18, "Mat_POBeigePlastic", bevel=0.01)
    mb_props.lathe([(0.06, 0), (0.11, 0.05), (0.10, 0.06)], 12, desk_x + 0.15, top_y, desk_z + 0.16, "Mat_PODarkWood", smooth=True)
    add_bar_desk_lamp(desk_x + 0.76, top_y, desk_z - 0.22, -0.65)
    add_bar_desk_lamp(desk_x - 0.74, top_y, desk2_z + 0.20, 2.40)
    mb_props.box(0.28, 0.05, 0.21, desk_x - 0.78, top_y + 0.025, desk_z - 0.16, "Mat_PODarkWood")
    mb_props.box(0.26, 0.04, 0.19, desk_x - 0.77, top_y + 0.07, desk_z - 0.15, "Mat_POTealVinyl")
    mb_props.lathe([(0.07, 0), (0.02, 0.04), (0.02, 0.08)], 10, desk_x + 0.55, top_y, desk2_z + 0.22, "Mat_POChrome", smooth=True)
    mb_props.sphere(0.11, 14, 10, desk_x + 0.55, top_y + 0.18, desk2_z + 0.22, "Mat_POSlateFile")
    mb_props.box(0.48, 0.09, 0.38, desk_x - 0.05, top_y + 0.045, desk2_z + 0.08, "Mat_POBlanket", bevel=0.015)

    add_office_chair(desk_x - 0.08, FLOOR_Y, desk_z - 0.88, 0.15, "Mat_POTealVinyl")
    add_office_chair(desk_x + 0.12, FLOOR_Y, desk2_z + 0.88, math.pi - 0.22, "Mat_POTealVinyl")

    # Front-window clerk desk + tan chair + corner floor lamp
    mb_props.box(1.52, 0.05, 0.74, 4.65, FLOOR_Y + 0.74, 4.35, "Mat_POLaminate", bevel=0.015)
    mb_props.box(0.46, 0.72, 0.68, 5.12, FLOOR_Y + 0.36, 4.35, "Mat_POTanSteel", bevel=0.01)
    mb_props.box(0.05, 0.72, 0.68, 3.94, FLOOR_Y + 0.36, 4.35, "Mat_POTanSteel")
    for t in range(5):
        mb_props.box(0.32, 0.05, 0.26, 5.05, FLOOR_Y + 0.80 + t * 0.095, 4.32, "Mat_POCharcoalFile")
    add_office_chair(4.55, FLOOR_Y, 3.55, -0.35, "Mat_POTanVinyl")
    mb_props.lathe([(0.20, 0), (0.04, 0.05), (0.02, 1.48)], 12, 6.52, FLOOR_Y, 4.48, "Mat_POBrass", smooth=True)
    mb_props.lathe([(0.28, 0), (0.18, 0.34)], 14, 6.52, FLOOR_Y + 1.40, 4.48, "Mat_POWarmGlow", smooth=True)

    # East Wall: US Traveler Pin Map Corkboard, Credenza, Filing Cabinets & Oscillating Fan
    map_x, map_z, map_y = HW - 0.21, 1.65, FLOOR_Y + 2.02
    mb_props.box(0.03, 0.14, 0.96, map_x, map_y + 0.96, map_z, "Mat_PONoticeBlue")
    mb_props.box(0.04, 1.64, 2.58, map_x, map_y, map_z, "Mat_POWhiteTrim", bevel=0.01)
    mb_props.box(0.05, 1.54, 2.48, map_x - 0.01, map_y, map_z, "Mat_POCork")
    mb_props.quad(
        (map_x - 0.042, map_y - 0.40, map_z - 0.78),
        (map_x - 0.042, map_y - 0.40, map_z + 0.90),
        (map_x - 0.042, map_y + 0.68, map_z + 0.90),
        (map_x - 0.042, map_y + 0.68, map_z - 0.78),
        "Mat_POMapBoard", normal=(-1, 0, 0),
    )
    for idx, (pz, py) in enumerate([(-0.58, 0.28), (-0.42, -0.12), (-0.22, 0.18), (0.04, -0.22), (0.18, 0.14), (0.36, 0.04), (0.54, 0.26), (0.62, -0.16)]):
        pm = ["Mat_POPinRed", "Mat_POPinYellow", "Mat_POPinBlue"][idx % 3]
        mb_props.sphere(0.022, 8, 6, map_x - 0.058, map_y + 0.14 + py, map_z + 0.06 + pz, pm)
    for bh, bd, dy, dz, m_n, rx in [
        (0.28, 0.22, -0.46, 0.76, "Mat_POPaperYellow", 0.06),
        (0.34, 0.24, -0.44, 0.42, "Mat_POPaperWhite", -0.08),
        (0.30, 0.26, -0.46, -0.35, "Mat_POPaperWhite", -0.04),
        (0.42, 0.22, -0.46, -0.96, "Mat_POPaperYellow", 0.04),
    ]:
        mb_props.box(0.015, bh, bd, map_x - 0.044, map_y + dy, map_z + dz, m_n, rot=(rx, 0, 0))

    cred_x = 6.62
    mb_props.box(0.68, 0.84, 2.35, cred_x, FLOOR_Y + 0.42, map_z, "Mat_PODarkSteel", bevel=0.01)
    mb_props.box(0.72, 0.05, 2.40, cred_x, FLOOR_Y + 0.86, map_z, "Mat_POLaminate", bevel=0.012)
    mb_props.box(0.28, 0.14, 0.34, cred_x - 0.04, FLOOR_Y + 0.95, map_z - 0.18, "Mat_POYellowRadio", bevel=0.01)
    mb_props.cyl(0.055, 0.055, 0.34, 12, cred_x - 0.04, FLOOR_Y + 1.05, map_z - 0.82, "Mat_POChrome")
    for ty in (0.96, 1.18):
        mb_props.box(0.32, 0.12, 0.42, cred_x - 0.02, FLOOR_Y + ty, map_z + 0.58, "Mat_PODarkWood")
        mb_props.box(0.26, 0.02, 0.36, cred_x - 0.02, FLOOR_Y + ty - 0.03, map_z + 0.58, "Mat_POPaperWhite")

    # Twin 4-drawer steel filing cabinets + vintage blue oscillating fan + table lamp
    for fz_c, f_mat in [(-0.15, "Mat_POSlateFile"), (-0.82, "Mat_POCharcoalFile")]:
        mb_props.box(0.64, 1.38, 0.56, 6.62, FLOOR_Y + 0.69, fz_c, f_mat, bevel=0.01)
        for d in range(4):
            dy = FLOOR_Y + 0.20 + d * 0.32
            mb_props.box(0.02, 0.06, 0.14, 6.29, dy + 0.06, fz_c, "Mat_POPaperWhite")
            mb_props.box(0.04, 0.025, 0.14, 6.28, dy - 0.03, fz_c, "Mat_POChrome")
    mb_props.lathe([(0.12, 0), (0.04, 0.08), (0.03, 0.24)], 10, 6.58, FLOOR_Y + 1.38, -0.15, "Mat_POBlueFan", smooth=True)
    mb_props.cyl(0.18, 0.18, 0.08, 16, 6.54, FLOOR_Y + 1.66, -0.15, "Mat_POBlueFan", axis='x')
    mb_props.lathe([(0.09, 0), (0.06, 0.22)], 10, 6.58, FLOOR_Y + 1.38, -0.82, "Mat_POSlateFile", smooth=True)
    mb_props.lathe([(0.20, 0), (0.14, 0.24)], 12, 6.58, FLOOR_Y + 1.60, -0.82, "Mat_POWarmGlow", smooth=True)

    # Rear Office Wall (z = -1.35): CMU partition, mail/key rack, clock & 6x8 sorting cubby grid
    mb_int.box(2.69, WALL_H, 0.18, 0.195, FLOOR_Y + WALL_H * 0.5, back_wall_z, "Mat_POCMU", uv=0.45)
    mb_int.box(1.16, 0.97, 0.18, 2.10, FLOOR_Y + 2.865, back_wall_z, "Mat_POCMU", uv=0.45)
    mb_int.box(1.16, 0.09, 0.22, 2.10, FLOOR_Y + 2.41, back_wall_z, "Mat_POWhiteTrim")
    mb_int.box(0.09, 2.44, 0.22, 1.54, FLOOR_Y + 1.22, back_wall_z, "Mat_POWhiteTrim")
    mb_int.box(0.09, 2.44, 0.22, 2.66, FLOOR_Y + 1.22, back_wall_z, "Mat_POWhiteTrim")
    mb_int.box(4.39, WALL_H, 0.18, 4.855, FLOOR_Y + WALL_H * 0.5, back_wall_z, "Mat_POCMU", uv=0.45)

    mb_props.box(1.45, 0.85, 0.14, 0.18, FLOOR_Y + 1.98, back_wall_z + 0.15, "Mat_PODarkWood")
    for r in range(5):
        mb_props.box(1.38, 0.025, 0.16, 0.18, FLOOR_Y + 1.66 + r * 0.16, back_wall_z + 0.17, "Mat_POWood")
    mb_props.cyl(0.20, 0.20, 0.07, 18, -0.15, FLOOR_Y + 2.84, back_wall_z + 0.13, "Mat_POCharcoalFile", axis='z')
    mb_props.cyl(0.16, 0.16, 0.08, 18, -0.15, FLOOR_Y + 2.84, back_wall_z + 0.14, "Mat_POPaperWhite", axis='z')
    mb_props.box(0.02, 0.11, 0.02, -0.15, FLOOR_Y + 2.89, back_wall_z + 0.185, "Mat_POIron")
    mb_props.box(0.09, 0.02, 0.02, -0.11, FLOOR_Y + 2.84, back_wall_z + 0.185, "Mat_POIron")

    grid_x, grid_z = 4.65, back_wall_z + 0.27
    mb_props.box(2.36, 2.55, 0.34, grid_x, FLOOR_Y + 1.275, grid_z, "Mat_PODarkWood")
    for col in range(7):
        mb_props.box(0.035, 2.52, 0.36, grid_x - 1.16 + col * 0.386, FLOOR_Y + 1.275, grid_z + 0.02, "Mat_POIron")
    for row in range(9):
        mb_props.box(2.36, 0.032, 0.36, grid_x, FLOOR_Y + 0.08 + row * 0.31, grid_z + 0.02, "Mat_POIron")

    # Zone 3: Holding Cell & Back Room (Cot at exact beds.js coord, Sink, Mirror, Table, Shelving)
    rear_z = -FZ + 0.22
    # Tubular iron cot + tufted mattress + folded blanket + pillow (5.45, FLOOR_Y, -4.28)
    mb_props.box(1.98, 0.06, 0.88, 5.45, FLOOR_Y + 0.33, -4.28, "Mat_POIron")
    for lx, lz in [(-0.94, -0.40), (0.94, -0.40), (-0.94, 0.40), (0.94, 0.40)]:
        mb_props.cyl(0.025, 0.025, 0.68, 8, 5.45 + lx, FLOOR_Y + 0.34, -4.28 + lz, "Mat_POIron")
    mb_props.box(1.90, 0.14, 0.80, 5.45, FLOOR_Y + 0.43, -4.28, "Mat_POWhiteTrim", bevel=0.03)
    mb_props.box(0.56, 0.09, 0.74, 6.04, FLOOR_Y + 0.52, -4.28, "Mat_POBlanket", bevel=0.02)
    mb_props.box(0.32, 0.10, 0.48, 4.72, FLOOR_Y + 0.54, -4.28, "Mat_POPaperWhite", bevel=0.03)

    # Stainless utility sink with gooseneck faucet, P-trap plumbing, towel dispenser & mirror
    mb_props.box(0.68, 0.18, 0.46, 3.15, FLOOR_Y + 0.86, rear_z + 0.25, "Mat_POChrome", bevel=0.02)
    mb_props.box(0.14, 0.84, 0.16, 3.15, FLOOR_Y + 0.42, rear_z + 0.22, "Mat_POCharcoalFile")
    mb_props.pipe([(3.15, FLOOR_Y + 0.95, rear_z + 0.10), (3.15, FLOOR_Y + 1.14, rear_z + 0.10), (3.15, FLOOR_Y + 1.12, rear_z + 0.24)], 0.015, 8, "Mat_POChrome")
    mb_props.pipe([(3.07, FLOOR_Y + 0.77, rear_z + 0.20), (3.07, FLOOR_Y + 0.54, rear_z + 0.20), (3.07, FLOOR_Y + 0.54, rear_z + 0.04)], 0.014, 8, "Mat_POChrome")
    mb_props.pipe([(3.23, FLOOR_Y + 0.77, rear_z + 0.20), (3.23, FLOOR_Y + 0.54, rear_z + 0.20), (3.23, FLOOR_Y + 0.54, rear_z + 0.04)], 0.014, 8, "Mat_POBrass")
    mb_props.box(0.28, 0.36, 0.12, 2.52, FLOOR_Y + 1.46, rear_z + 0.08, "Mat_POChrome", bevel=0.01)
    mb_props.box(0.58, 0.72, 0.03, 3.15, FLOOR_Y + 1.62, rear_z + 0.03, "Mat_POChrome")
    mb_props.box(0.52, 0.66, 0.04, 3.15, FLOOR_Y + 1.62, rear_z + 0.04, "Mat_POMirror")

    # Institutional interrogation steel table, case folder, clipboard, mug & swivel chair
    mb_props.box(1.45, 0.05, 0.82, -0.45, FLOOR_Y + 0.74, -4.15, "Mat_POLaminate", bevel=0.015)
    for lx, lz in [(-0.66, -0.35), (0.66, -0.35), (-0.66, 0.35), (0.66, 0.35)]:
        mb_props.box(0.05, 0.72, 0.05, -0.45 + lx, FLOOR_Y + 0.36, -4.15 + lz, "Mat_POCharcoalFile")
    mb_props.box(0.26, 0.025, 0.34, -0.72, FLOOR_Y + 0.78, -4.12, "Mat_POBlotter", bevel=0.004)
    mb_props.box(0.22, 0.018, 0.29, -0.72, FLOOR_Y + 0.80, -4.12, "Mat_POPaperWhite")
    mb_props.box(0.24, 0.015, 0.32, -0.22, FLOOR_Y + 0.775, -4.02, "Mat_PODarkWood", rot=(0, 0.18, 0))
    mb_props.box(0.20, 0.018, 0.27, -0.22, FLOOR_Y + 0.786, -4.02, "Mat_POPaperYellow", rot=(0, 0.18, 0))
    mb_props.lathe([(0.042, 0), (0.045, 0.095), (0.040, 0.095)], 12, 0.05, FLOOR_Y + 0.765, -4.22, "Mat_POWhiteTrim")
    mb_props.cyl(0.045, 0.045, 0.014, 14, -0.10, FLOOR_Y + 0.775, -3.88, "Mat_POIron")
    add_office_chair(-0.45, FLOOR_Y, -3.28, math.pi, "Mat_POCharcoalFile")

    # Wall-mounted fire extinguisher & electrical conduit beside back cell doorway
    mb_props.cyl(0.075, 0.075, 0.44, 14, 0.92, FLOOR_Y + 1.25, back_wall_z - 0.17, "Mat_POPinRed")
    mb_props.cyl(0.03, 0.02, 0.10, 10, 0.92, FLOOR_Y + 1.50, back_wall_z - 0.17, "Mat_POBrass")
    mb_props.cyl(0.014, 0.014, WALL_H - 0.3, 8, -2.85, FLOOR_Y + WALL_H * 0.5, rear_z + 0.025, "Mat_POChrome")
    mb_props.box(0.12, 0.18, 0.06, -2.85, FLOOR_Y + 1.35, rear_z + 0.035, "Mat_POSlateFile", bevel=0.005)
    mb_int.box(W - 0.3, 0.12, 0.03, 0.0, FLOOR_Y + 0.06, rear_z + 0.01, "Mat_POBaseboard")
    mb_int.box(W - 0.3, 0.12, 0.03, 0.0, FLOOR_Y + 0.06, back_wall_z - 0.095, "Mat_POBaseboard")

    # Industrial steel shelving racks
    for sx, sz, ry in [(-5.0, rear_z + 0.32, 0.0), (-6.55, -0.35, math.pi * 0.5)]:
        with mb_props.frame((sx, FLOOR_Y, sz), ry):
            for px, pz in [(-0.68, -0.22), (0.68, -0.22), (-0.68, 0.22), (0.68, 0.22)]:
                mb_props.box(0.04, 1.95, 0.04, px, 0.975, pz, "Mat_POCharcoalFile")
            for sy in (0.18, 0.74, 1.30, 1.88):
                mb_props.box(1.40, 0.04, 0.48, 0.0, sy, 0.0, "Mat_POSlateFile", bevel=0.006)
            mb_props.box(0.42, 0.32, 0.38, -0.36, 0.92, 0.0, "Mat_POCork", bevel=0.01)
            mb_props.box(0.38, 0.28, 0.36, 0.32, 0.90, 0.0, "Mat_POCork", bevel=0.01)
            mb_props.box(0.46, 0.30, 0.38, -0.10, 1.47, 0.0, "Mat_POBeigePlastic", bevel=0.01)

    mb_ext.finish()
    mb_int.finish()
    mb_props.finish()
    mb_trans.finish()

    # =========================================================================
    # 6. SEPARATE DYNAMIC DOOR LEAVES, REVOLVER DRAWER & REVOLVER PROP
    # =========================================================================
    # Front glass-paneled storefront door (hinge at -2.48, FLOOR_Y, FZ)
    hx, hy, hz = -2.48, FLOOR_Y, FZ
    dw, dh = 1.24, 2.38
    mb_fd = fl.MB(cols["PO_Doors_Col"], "DoorLeaf_post_office_front_door", mats, origin=(hx, hy, hz))
    cx = hx + dw * 0.5
    mb_fd.box(0.11, dh, 0.08, cx - dw * 0.5 + 0.055, hy + dh * 0.5, hz, "Mat_POWhiteTrim", bevel=0.006)
    mb_fd.box(0.11, dh, 0.08, cx + dw * 0.5 - 0.055, hy + dh * 0.5, hz, "Mat_POWhiteTrim", bevel=0.006)
    mb_fd.box(dw, 0.14, 0.08, cx, hy + dh - 0.07, hz, "Mat_POWhiteTrim", bevel=0.006)
    mb_fd.box(dw, 0.18, 0.08, cx, hy + 1.02, hz, "Mat_POWhiteTrim", bevel=0.006)
    mb_fd.box(dw, 0.20, 0.08, cx, hy + 0.10, hz, "Mat_POWhiteTrim", bevel=0.006)
    mb_fd.box(dw - 0.22, 1.18, 0.03, cx, hy + 1.72, hz, "Mat_POGlass")
    mb_fd.box(dw - 0.22, 0.72, 0.03, cx, hy + 0.56, hz, "Mat_POGlass")
    mb_fd.box(0.06, 0.18, 0.15, cx + dw * 0.38, hy + 1.02, hz, "Mat_POIron", bevel=0.01)
    mb_fd.finish()

    # Back Cell Room Door (hinge at 1.57, FLOOR_Y, -1.35)
    bhx, bhy, bhz = 1.57, FLOOR_Y, back_wall_z
    bdw, bdh = 1.06, 2.36
    mb_bd = fl.MB(cols["PO_Doors_Col"], "DoorLeaf_back_cell_door", mats, origin=(bhx, bhy, bhz))
    bcx = bhx + bdw * 0.5
    mb_bd.box(bdw, bdh, 0.07, bcx, bhy + bdh * 0.5, bhz, "Mat_POInteriorWall", bevel=0.006)
    mb_bd.box(bdw, 0.08, 0.08, bcx, bhy + bdh - 0.04, bhz, "Mat_POWhiteTrim")
    mb_bd.box(bdw, 0.08, 0.08, bcx, bhy + 0.04, bhz, "Mat_POWhiteTrim")
    mb_bd.box(0.62, 0.68, 0.09, bcx, bhy + 1.76, bhz, "Mat_POWhiteTrim")
    mb_bd.box(0.52, 0.58, 0.04, bcx, bhy + 1.76, bhz, "Mat_POGlass")
    mb_bd.box(0.06, 0.06, 0.15, bhx + bdw - 0.12, bhy + 1.04, bhz, "Mat_POChrome", bevel=0.008)
    mb_bd.finish()

    # Interactive Sliding Revolver Drawer + Revolver & 5 Brass Cartridges
    drw_x, drw_y, drw_z = desk_x + 0.68, FLOOR_Y + 0.61, desk_z
    mb_drw = fl.MB(cols["PO_Doors_Col"], "Drawer_boyd_revolver", mats, origin=(drw_x, drw_y, drw_z))
    mb_drw.box(0.52, 0.03, 0.86, drw_x, drw_y - 0.07, drw_z, "Mat_PODarkWood")
    mb_drw.box(0.52, 0.16, 0.04, drw_x, drw_y, drw_z - 0.43, "Mat_PODarkSteel", bevel=0.006)
    mb_drw.box(0.04, 0.14, 0.86, drw_x - 0.24, drw_y - 0.01, drw_z, "Mat_PODarkWood")
    mb_drw.box(0.04, 0.14, 0.86, drw_x + 0.24, drw_y - 0.01, drw_z, "Mat_PODarkWood")
    mb_drw.box(0.52, 0.14, 0.04, drw_x, drw_y - 0.01, drw_z + 0.43, "Mat_PODarkWood")
    mb_drw.box(0.14, 0.028, 0.04, drw_x, drw_y, drw_z - 0.46, "Mat_POChrome")
    for c in range(5):
        mb_drw.cyl(0.006, 0.006, 0.032, 8, drw_x - 0.14, drw_y - 0.048, drw_z - 0.22 + c * 0.022, "Mat_POBrass", axis='x')
    mb_drw.finish()

    mb_gun = fl.MB(cols["PO_Doors_Col"], "Prop_boyd_revolver", mats, origin=(drw_x, drw_y, drw_z))
    gx, gy, gz = drw_x + 0.02, drw_y - 0.035, drw_z - 0.14
    mb_gun.cyl(0.014, 0.016, 0.16, 10, gx + 0.09, gy, gz - 0.03, "Mat_POGunSteel", axis='x')
    mb_gun.box(0.12, 0.014, 0.012, gx + 0.08, gy, gz - 0.016, "Mat_POGunSteel")
    mb_gun.box(0.08, 0.024, 0.045, gx - 0.01, gy, gz - 0.022, "Mat_POGunSteel")
    mb_gun.cyl(0.022, 0.022, 0.045, 12, gx - 0.005, gy, gz - 0.024, "Mat_POGunSteel", axis='x')
    mb_gun.box(0.042, 0.026, 0.085, gx - 0.055, gy, gz + 0.022, "Mat_PODarkWood", bevel=0.005)
    mb_gun.finish()

    # Save clean blend file BEFORE adding temporary preview studio environment
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # =========================================================================
    # 7. PREVIEW STUDIO LIGHTING, WAVING FLAG & MULTI-ANGLE RENDERS
    # =========================================================================
    if render_mode:
        sc = bpy.context.scene
        pcol = cols["Preview_Studio"]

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

        sun_data = bpy.data.lights.new("PreviewSun", 'SUN')
        sun_data.energy = 1.8
        sun_data.color = (1.0, 0.92, 0.80)
        sun_data.angle = math.radians(2.2)
        sun_obj = bpy.data.objects.new("PreviewSun", sun_data)
        sun_obj.rotation_euler = (math.radians(56.0), math.radians(12.0), math.radians(-38.0))
        pcol.objects.link(sun_obj)

        # Interior lights (cool fluorescent office + warm desk accent)
        for lname, pos_t, energy, col_rgb in [
            ("L_Vestibule", (-4.2, FLOOR_Y + 2.7, 2.6), 180.0, (0.88, 0.96, 0.92)),
            ("L_Office1", (1.6, FLOOR_Y + 2.8, 2.2), 280.0, (0.88, 0.96, 0.92)),
            ("L_Office2", (4.6, FLOOR_Y + 2.8, 1.4), 280.0, (0.88, 0.96, 0.92)),
            ("L_DeskWarm", (2.6, FLOOR_Y + 1.5, 1.6), 120.0, (1.0, 0.78, 0.48)),
            ("L_Cell1", (-2.6, FLOOR_Y + 2.7, -3.2), 220.0, (0.86, 0.94, 0.90)),
            ("L_Cell2", (3.2, FLOOR_Y + 2.7, -3.2), 240.0, (0.86, 0.94, 0.90)),
        ]:
            ld = bpy.data.lights.new(lname, 'POINT')
            ld.energy = energy
            ld.color = col_rgb
            ld.shadow_soft_size = 0.45
            lo = bpy.data.objects.new(lname, ld)
            lo.location = fl.t2b(*pos_t)
            pcol.objects.link(lo)

        # Preview asphalt/grass ground + waving tattered US flag on flagpole
        mb_prev = fl.MB(pcol, "Preview_Environment", mats)
        mats.add("Mat_PreviewGround", color=srgb(0.18, 0.22, 0.14), roughness=0.94)
        mats.add("Mat_PreviewAsphalt", color=srgb(0.14, 0.14, 0.15), roughness=0.88)
        img_flag = fl.make_img("tex_tattered_flag", fl.tex_tattered_us_flag(rng, 512), fmt='PNG')
        mats.add("Mat_PreviewFlag", img=img_flag, roughness=0.88, alpha=0.99, double=True)

        mb_prev.box(70.0, 0.4, 70.0, 0.0, -0.22, 0.0, "Mat_PreviewGround", uv=0.1)
        mb_prev.box(26.0, 0.04, 10.0, 0.0, 0.0, FZ + 5.8, "Mat_PreviewAsphalt", uv=0.2)

        # Rippled flag ribbon from flagpole
        fw, fh, segs = 2.35, 1.32, 12
        fy0 = pole_h - 1.1 - fh * 0.5
        with mb_prev.frame((pole_x + 0.07, fy0, pole_z), -0.35):
            for i in range(segs):
                u0, u1 = i / segs, (i + 1) / segs
                x0, x1 = u0 * fw, u1 * fw
                z0 = math.sin(u0 * 5.0) * 0.14 * u0
                z1 = math.sin(u1 * 5.0) * 0.14 * u1
                mb_prev.quad((x0, 0.0, z0), (x1, 0.0, z1), (x1, fh, z1), (x0, fh, z0),
                             "Mat_PreviewFlag", uvs=((u0, 0), (u1, 0), (u1, 1), (u0, 1)), normal=(0, 0, 1))
        mb_prev.finish()

        cam_data = bpy.data.cameras.new("PreviewCam")
        cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
        pcol.objects.link(cam_obj)
        sc.camera = cam_obj

        render_po_previews(preview_dir=preview_dir, which=render_mode)

    if export_glb_path:
        fl.export_glb(blend_path, export_glb_path, "PO_Exterior_Shell")

    fl.report(blend_path, export_glb_path or blend_path)


if __name__ == "__main__":
    build_from_post_office()
