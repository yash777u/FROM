"""
FROM Series — Hyperrealistic AAA Clinic (Former Elementary/High School) Asset Builder
Blender 5.3.1 + fromlib.py

Builds `clinic.blend` (and optional preview renders / `.glb`) at 1:1 canonical
dimensions and gameplay coordinates matching `src/world/clinic.js`:
  W = 28.0 (X: -14.0..+14.0), D = 18.0 (Z: -9.0..+9.0),
  FLOOR_Y = 0.92, CEIL_Y = 4.92, WALL_H = 4.00, BASEMENT_Y = -2.65.

Named object hierarchy for Three.js GLB export:
  - Clinic_Exterior_Shell        : Peeling schoolhouse siding, foundation plinths,
                                   recessed vestibule & transom sign, steps, ADA ramp
                                   with tubular rails, flat roof, chimney, vents,
                                   monkey bars & sculpted T.R.O.Y. Ambulance #45
  - Clinic_Interior_Architecture : Split floor slabs, CMU/plaster walls, acoustic
                                   ceiling grid, partition spine & room walls, West
                                   raised wood stage, concrete basement stairwell
  - Clinic_Interior_Props        : Auditorium folding chairs, Halloween stage
                                   backdrop & PAR truss, recovery bed, spoked
                                   wheelchair, round table/chair, Kristi's bedroom,
                                   medical exam room, autopsy basement & sleeping room
  - Clinic_Transparent           : Window glass, ambulance windows, interior drapes
  - DoorLeaf_clinic_front_door          (hinge -2.45, 0.92, +6.65)
  - DoorLeaf_clinic_bedroom_door        (hinge +5.20, 0.92, -6.26)
  - DoorLeaf_clinic_exam_door           (hinge +5.20, 0.92, +0.14)
  - DoorLeaf_clinic_basement_door       (hinge +5.20, 0.92, +5.82)
  - DoorLeaf_clinic_basement_sleep_door (hinge -5.50, -2.65, -5.66)
"""

import os
import sys
import math
import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fromlib as fl


def srgb(r, g, b, a=1.0):
    """Convert sRGB 0..1 triple to Blender Linear RGB for solid Principled BSDF materials."""
    return (r ** 2.2, g ** 2.2, b ** 2.2, a)


def render_clinic_previews(
    preview_dir="/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535",
    which="all",
):
    """Render exterior (01..03) or interior/basement (04..06) preview angles from live scene."""
    sc = bpy.context.scene
    cam_obj = bpy.data.objects.get("PreviewCam")
    cam_data = cam_obj.data if cam_obj else None
    if not cam_obj:
        return

    FLOOR_Y = 0.92
    BASEMENT_Y = -2.65

    def rv(fname, eye_t, target_t, lens=28.0):
        eye_b = fl.t2b(*eye_t)
        tgt_b = fl.t2b(*target_t)
        cam_obj.location = eye_b
        cam_obj.rotation_euler = (tgt_b - eye_b).to_track_quat('-Z', 'Y').to_euler()
        cam_data.lens = lens
        sc.render.filepath = os.path.join(preview_dir, fname)
        bpy.ops.render.render(write_still=True)

    os.makedirs(preview_dir, exist_ok=True)
    if which in ("exterior", "all"):
        rv("clinic_preview_01_front_hero.png", (-4.8, 5.4, 30.2), (1.5, 2.2, 1.5), lens=24.0)
        rv("clinic_preview_02_west_playground.png", (-28.5, 5.6, 13.5), (-11.0, 2.4, 0.5), lens=28.0)
        rv("clinic_preview_03_closeup_ambulance_entry.png", (7.6, 2.5, 20.6), (11.8, 1.45, 11.0), lens=26.0)
    if which in ("interior", "all"):
        rv("clinic_preview_04_interior_auditorium.png", (3.8, FLOOR_Y + 2.15, -5.8), (-9.5, FLOOR_Y + 1.45, 0.2), lens=22.0)
        rv("clinic_preview_05_interior_exam_room.png", (5.8, FLOOR_Y + 1.85, 3.3), (11.5, FLOOR_Y + 1.08, -0.3), lens=22.0)
        rv("clinic_preview_06_interior_basement.png", (-0.2, BASEMENT_Y + 2.10, 5.2), (4.4, BASEMENT_Y + 1.15, -3.5), lens=21.0)


def build_from_clinic(
    blend_path="/home/yogesh/Videos/FROM/assets/blender/clinic.blend",
    preview_dir="/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535",
    render_mode="exterior",
    export_glb_path=None,
):
    cols = fl.new_scene(
        "Clinic_Exterior_Col",
        "Clinic_Interior_Arch_Col",
        "Clinic_Interior_Props_Col",
        "Clinic_Transparent_Col",
        "Clinic_Doors_Col",
        "Preview_Studio",
    )

    rng = np.random.default_rng(1978)

    # =========================================================================
    # 1. PROCEDURAL HYPERREALISTIC PBR TEXTURE PACK & MATERIALS
    # =========================================================================
    mats = fl.Mats()

    def reg_pbr(name, gen_fn, metallic=0.0, roughness=0.78, nrm_strength=1.0, double=False):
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

    reg_pbr("Mat_ClinicSiding", lambda: fl.tex_school_siding(rng, S=1024, rows=14, cols=6),
            roughness=0.86, nrm_strength=1.15)
    reg_pbr("Mat_ClinicBrick", lambda: fl.tex_brick_weathered(rng, S=512, rows=12, per=5),
            roughness=0.88, nrm_strength=1.2)
    reg_pbr("Mat_ClinicConcrete", lambda: fl.tex_concrete(rng, S=512, tint=(0.48, 0.47, 0.43)),
            roughness=0.92, nrm_strength=1.0)
    reg_pbr("Mat_ClinicBaseFloor", lambda: fl.tex_concrete(rng, S=512, tint=(0.33, 0.34, 0.31)),
            roughness=0.94, nrm_strength=1.0)
    reg_pbr("Mat_ClinicRoofTar", lambda: fl.tex_roof_gravel(rng, S=512),
            roughness=0.95, nrm_strength=1.25)
    reg_pbr("Mat_ClinicCMU", lambda: fl.tex_cmu(rng, S=512, per=4, rows=8, color=(0.31, 0.36, 0.37)),
            roughness=0.90, nrm_strength=0.95)
    reg_pbr("Mat_ClinicPlaster", lambda: fl.tex_plaster(rng, S=512, tint=(0.56, 0.60, 0.58), peel=0.42, stains=0.42),
            roughness=0.88, nrm_strength=0.7)
    reg_pbr("Mat_ClinicCeiling", lambda: fl.tex_acoustic(rng, S=512, per=3),
            roughness=0.92, nrm_strength=0.85)
    reg_pbr("Mat_ClinicFloorTile", lambda: fl.tex_vct(rng, S=512, per=4, a=(0.52, 0.50, 0.44), b=(0.46, 0.45, 0.39)),
            roughness=0.58, nrm_strength=0.65)
    reg_pbr("Mat_ClinicStagePlanks", lambda: fl.tex_hardwood_planks(rng, S=512, base=(0.30, 0.20, 0.12), planks=8),
            roughness=0.56, nrm_strength=0.9)
    reg_pbr("Mat_ClinicWood", lambda: fl.tex_timber_grain(rng, S=512, base=(0.36, 0.24, 0.14), rough_base=0.55),
            roughness=0.58, nrm_strength=0.8)
    reg_pbr("Mat_ClinicDarkWood", lambda: fl.tex_timber_grain(rng, S=512, base=(0.20, 0.13, 0.08), rough_base=0.46),
            roughness=0.50, nrm_strength=0.75)
    reg_pbr("Mat_ClinicRug", lambda: fl.tex_persian_rug(rng, 512),
            roughness=0.94, nrm_strength=0.5)
    reg_pbr("Mat_ClinicDrape", lambda: fl.tex_medical_curtain(rng, 512),
            roughness=0.88, nrm_strength=0.75, double=True)
    reg_pbr("Mat_ClinicAmbLivery", lambda: fl.tex_ambulance_livery(rng, 1024),
            metallic=0.14, roughness=0.44, nrm_strength=0.7)
    reg_pbr("Mat_ClinicTransomSign", lambda: fl.tex_clinic_sign(rng, "ELEMENTARY", "HIGH SCHOOL", bg=(0.14, 0.18, 0.19), fg=(0.84, 0.88, 0.85)),
            roughness=0.68, nrm_strength=0.5)
    reg_pbr("Mat_ClinicWestSign", lambda: fl.tex_clinic_sign(rng, "ELEMENTARY HIGH SCHOOL", "", bg=(0.43, 0.39, 0.31), fg=(0.86, 0.83, 0.74)),
            roughness=0.86, nrm_strength=0.7)

    # Specialty textures (Clock, Exit Sign, Stage Backdrop)
    img_clk = fl.make_img("tex_clinic_clock", fl.tex_wall_clock(rng, 256))
    mats.add("Mat_ClinicClock", img=img_clk, roughness=0.38)

    img_exit = fl.make_img("tex_clinic_exit", fl.tex_exit_sign(rng, 256))
    mats.add("Mat_ClinicExitSign", img=img_exit, roughness=0.28, emit=srgb(0.95, 0.12, 0.08), emit_strength=2.2, emit_img=True)

    img_hallow = fl.make_img("tex_clinic_halloween", fl.tex_halloween_backdrop(rng, 512))
    mats.add("Mat_ClinicBackdrop", img=img_hallow, roughness=0.92, double=True)

    img_eye = fl.make_img("tex_clinic_eyechart", fl.tex_eye_chart(rng, 256))
    mats.add("Mat_ClinicEyeChart", img=img_eye, roughness=0.78)

    # Solid & metallic PBR materials (sRGB -> Linear)
    mats.add("Mat_ClinicFascia", color=srgb(0.68, 0.67, 0.62), roughness=0.78)
    mats.add("Mat_ClinicTrimWhite", color=srgb(0.82, 0.80, 0.74), roughness=0.56)
    mats.add("Mat_ClinicDripEdge", color=srgb(0.38, 0.39, 0.38), metallic=0.45, roughness=0.64)
    mats.add("Mat_ClinicBaseboard", color=srgb(0.16, 0.18, 0.19), roughness=0.82)
    mats.add("Mat_ClinicAlum", color=srgb(0.74, 0.76, 0.77), metallic=0.75, roughness=0.34)
    mats.add("Mat_ClinicSteel", color=srgb(0.75, 0.78, 0.80), metallic=0.90, roughness=0.24)
    mats.add("Mat_ClinicDarkMetal", color=srgb(0.11, 0.12, 0.14), metallic=0.72, roughness=0.46)
    mats.add("Mat_ClinicRustIron", color=srgb(0.36, 0.24, 0.17), metallic=0.55, roughness=0.82)
    mats.add("Mat_ClinicCopper", color=srgb(0.56, 0.32, 0.20), metallic=0.82, roughness=0.42)
    mats.add("Mat_ClinicBrass", color=srgb(0.72, 0.56, 0.24), metallic=0.86, roughness=0.32)
    mats.add("Mat_ClinicTire", color=srgb(0.08, 0.08, 0.09), roughness=0.88)
    mats.add("Mat_ClinicAmbBody", color=srgb(0.87, 0.85, 0.78), metallic=0.14, roughness=0.42)
    mats.add("Mat_ClinicAmbNavy", color=srgb(0.11, 0.24, 0.42), metallic=0.18, roughness=0.40)
    mats.add("Mat_ClinicRedCross", color=srgb(0.68, 0.14, 0.12), roughness=0.48)
    mats.add("Mat_ClinicAmberLight", color=srgb(0.92, 0.46, 0.10), roughness=0.18, emit=srgb(1.0, 0.48, 0.10), emit_strength=1.5)
    mats.add("Mat_ClinicRedLight", color=srgb(0.86, 0.12, 0.10), roughness=0.20, emit=srgb(1.0, 0.12, 0.10), emit_strength=1.5)
    mats.add("Mat_ClinicCurtainBlack", color=srgb(0.06, 0.06, 0.07), roughness=0.94, double=True)
    mats.add("Mat_ClinicSageQuilt", color=srgb(0.23, 0.33, 0.29), roughness=0.90)
    mats.add("Mat_ClinicOchreBed", color=srgb(0.69, 0.54, 0.24), roughness=0.92)
    mats.add("Mat_ClinicWhiteSheet", color=srgb(0.88, 0.86, 0.81), roughness=0.84)
    mats.add("Mat_ClinicExamPad", color=srgb(0.19, 0.39, 0.44), roughness=0.48)
    mats.add("Mat_ClinicBeigeChair", color=srgb(0.58, 0.54, 0.44), roughness=0.84)
    mats.add("Mat_ClinicWoodChip", color=srgb(0.24, 0.17, 0.10), roughness=0.96)

    mats.add("Mat_ClinicGlass", color=srgb(0.58, 0.70, 0.76), metallic=0.12, roughness=0.06,
             alpha=0.24, double=True, emit=srgb(1.0, 0.78, 0.42), emit_strength=0.06)
    mats.add("Mat_ClinicFluorTube", color=srgb(0.92, 0.98, 0.94), roughness=0.18,
             emit=srgb(0.86, 0.96, 0.90), emit_strength=2.2)
    mats.add("Mat_ClinicWarmGlow", color=srgb(1.0, 0.88, 0.64), roughness=0.22,
             emit=srgb(1.0, 0.72, 0.34), emit_strength=2.2)

    # =========================================================================
    # 2. CANONICAL DIMENSIONS (1:1 WITH src/world/clinic.js)
    # =========================================================================
    W = 28.0       # X: -14.0 .. +14.0
    D = 18.0       # Z: -9.0 .. +9.0 (+Z = Front facing Clinic road)
    HW = W * 0.5   # 14.0
    HD = D * 0.5   # 9.0
    FLOOR_Y = 0.92
    CEIL_Y = 4.92
    WALL_H = CEIL_Y - FLOOR_Y  # 4.00
    BASEMENT_Y = -2.65

    BS_X_TOP = 6.2
    BS_X_BOT = 11.4
    BS_Z_MIN = 5.4
    BS_Z_MAX = 7.6

    mb_ext = fl.MB(cols["Clinic_Exterior_Col"], "Clinic_Exterior_Shell", mats)
    mb_int = fl.MB(cols["Clinic_Interior_Arch_Col"], "Clinic_Interior_Architecture", mats)
    mb_props = fl.MB(cols["Clinic_Interior_Props_Col"], "Clinic_Interior_Props", mats)
    mb_trans = fl.MB(cols["Clinic_Transparent_Col"], "Clinic_Transparent", mats)

    # Helpers for repeated props & architectural framing
    def add_framed_window(cx, cy, cz, w, h, axis='z', mullions=2, with_drape=True, drape_in=-0.16):
        """Beveled aluminum-framed multi-pane school window + sill + interior drape."""
        if axis == 'z':
            mb_ext.box(w + 0.14, 0.08, 0.36, cx, cy - h * 0.5 - 0.03, cz, "Mat_ClinicConcrete", bevel=0.012)
            mb_ext.box(w + 0.10, 0.07, 0.34, cx, cy + h * 0.5 + 0.03, cz, "Mat_ClinicTrimWhite", bevel=0.008)
            mb_ext.box(0.07, h, 0.30, cx - w * 0.5 - 0.03, cy, cz, "Mat_ClinicAlum", bevel=0.006)
            mb_ext.box(0.07, h, 0.30, cx + w * 0.5 + 0.03, cy, cz, "Mat_ClinicAlum", bevel=0.006)
            for mi in range(1, mullions):
                my = cy - h * 0.5 + (mi / mullions) * h
                mb_ext.box(w, 0.06, 0.14, cx, my, cz, "Mat_ClinicAlum")
            mb_trans.box(w - 0.04, h - 0.04, 0.04, cx, cy, cz, "Mat_ClinicGlass")
            if with_drape:
                mb_trans.box(w * 0.24, h - 0.08, 0.05, cx - w * 0.34, cy, cz + drape_in, "Mat_ClinicDrape", uv=0.5)
                mb_trans.box(w * 0.24, h - 0.08, 0.05, cx + w * 0.34, cy, cz + drape_in, "Mat_ClinicDrape", uv=0.5)
        else:
            mb_ext.box(0.36, 0.08, w + 0.14, cx, cy - h * 0.5 - 0.03, cz, "Mat_ClinicConcrete", bevel=0.012)
            mb_ext.box(0.34, 0.07, w + 0.10, cx, cy + h * 0.5 + 0.03, cz, "Mat_ClinicTrimWhite", bevel=0.008)
            mb_ext.box(0.30, h, 0.07, cx, cy, cz - w * 0.5 - 0.03, "Mat_ClinicAlum", bevel=0.006)
            mb_ext.box(0.30, h, 0.07, cx, cy, cz + w * 0.5 + 0.03, "Mat_ClinicAlum", bevel=0.006)
            for mi in range(1, mullions):
                my = cy - h * 0.5 + (mi / mullions) * h
                mb_ext.box(0.14, 0.06, w, cx, my, cz, "Mat_ClinicAlum")
            mb_trans.box(0.04, h - 0.04, w - 0.04, cx, cy, cz, "Mat_ClinicGlass")
            if with_drape:
                mb_trans.box(0.05, h - 0.08, w * 0.24, cx + drape_in, cy, cz - w * 0.34, "Mat_ClinicDrape", uv=0.5)
                mb_trans.box(0.05, h - 0.08, w * 0.24, cx + drape_in, cy, cz + w * 0.34, "Mat_ClinicDrape", uv=0.5)

    def add_partition_wall(axis, fixed_coord, start, end, floor_y, wall_h, door_center, door_w=1.32, door_h=2.25, mat="Mat_ClinicPlaster"):
        mid_y = floor_y + wall_h * 0.5
        d1, d2 = door_center - door_w * 0.5, door_center + door_w * 0.5
        seg1, seg2 = d1 - start, end - d2
        head_h = wall_h - door_h
        if axis == 'x':
            if seg1 > 0.05:
                mb_int.box(0.18, wall_h, seg1, fixed_coord, mid_y, start + seg1 * 0.5, mat, uv=0.28)
                mb_int.box(0.21, 0.12, seg1, fixed_coord, floor_y + 0.06, start + seg1 * 0.5, "Mat_ClinicBaseboard")
            if seg2 > 0.05:
                mb_int.box(0.18, wall_h, seg2, fixed_coord, mid_y, d2 + seg2 * 0.5, mat, uv=0.28)
                mb_int.box(0.21, 0.12, seg2, fixed_coord, floor_y + 0.06, d2 + seg2 * 0.5, "Mat_ClinicBaseboard")
            if head_h > 0.05:
                mb_int.box(0.18, head_h, door_w, fixed_coord, floor_y + door_h + head_h * 0.5, door_center, mat, uv=0.28)
            mb_int.box(0.22, door_h, 0.08, fixed_coord, floor_y + door_h * 0.5, d1, "Mat_ClinicDarkWood", bevel=0.008)
            mb_int.box(0.22, door_h, 0.08, fixed_coord, floor_y + door_h * 0.5, d2, "Mat_ClinicDarkWood", bevel=0.008)
            mb_int.box(0.22, 0.08, door_w + 0.16, fixed_coord, floor_y + door_h + 0.04, door_center, "Mat_ClinicDarkWood", bevel=0.008)

    def add_wooden_folding_chair(cx, y0, cz, yaw=0.0):
        with mb_props.frame((cx, y0, cz), yaw):
            mb_props.box(0.46, 0.04, 0.45, 0.0, 0.45, 0.0, "Mat_ClinicWood", bevel=0.006)
            for s in (-0.18, 0.18):
                mb_props.box(0.035, 0.48, 0.035, 0.19, 0.24, s, "Mat_ClinicDarkWood", rot=(0, 0, -0.08))
                mb_props.box(0.035, 0.90, 0.035, -0.19, 0.44, s, "Mat_ClinicDarkWood", rot=(0, 0, 0.08))
            for by in (0.64, 0.78, 0.87):
                mb_props.box(0.03, 0.08, 0.40, 0.21, by, 0.0, "Mat_ClinicWood", bevel=0.004)

    def add_door_leaf(door_id, hx, hy, hz, dw, dh, axis, door_mat, with_glass=False, push_bar=False):
        mb_d = fl.MB(cols["Clinic_Doors_Col"], f"DoorLeaf_{door_id}", mats, origin=(hx, hy, hz))
        if axis == 'z':
            cx = hx + dw * 0.5
            mb_d.box(dw, 0.20, 0.07, cx, hy + 0.10, hz, door_mat, bevel=0.006)
            mb_d.box(dw, 0.22, 0.07, cx, hy + 1.02, hz, door_mat, bevel=0.006)
            mb_d.box(dw, 0.16, 0.07, cx, hy + dh - 0.08, hz, door_mat, bevel=0.006)
            mb_d.box(0.13, dh, 0.07, hx + 0.065, hy + dh * 0.5, hz, door_mat, bevel=0.006)
            mb_d.box(0.13, dh, 0.07, hx + dw - 0.065, hy + dh * 0.5, hz, door_mat, bevel=0.006)
            if dw > 1.45:
                mb_d.box(0.08, dh, 0.075, cx, hy + dh * 0.5, hz, door_mat)
            if with_glass:
                mb_d.box(dw - 0.28, dh - 1.24, 0.025, cx, hy + 1.66, hz, "Mat_ClinicGlass")
                mb_d.box(dw - 0.28, 0.70, 0.025, cx, hy + 0.56, hz, "Mat_ClinicGlass")
            if push_bar:
                mb_d.cyl(0.016, 0.016, dw * 0.76, 8, cx, hy + 1.02, hz - 0.07, "Mat_ClinicSteel", axis='x')
                mb_d.box(0.08, 0.16, 0.14, hx + dw * 0.88, hy + 1.02, hz, "Mat_ClinicDarkMetal")
        else:
            cz = hz + dw * 0.5
            mb_d.box(0.065, dh, dw, hx, hy + dh * 0.5, cz, door_mat, bevel=0.006)
            mb_d.box(0.08, dh, 0.10, hx, hy + dh * 0.5, hz + 0.05, door_mat)
            mb_d.box(0.08, dh, 0.10, hx, hy + dh * 0.5, hz + dw - 0.05, door_mat)
            if with_glass:
                mb_d.box(0.085, 0.68, dw * 0.58, hx, hy + 1.65, cz, "Mat_ClinicGlass")
            mb_d.sphere(0.034, 10, 8, hx - 0.065, hy + 1.02, hz + dw * 0.85, "Mat_ClinicBrass")
            mb_d.sphere(0.034, 10, 8, hx + 0.065, hy + 1.02, hz + dw * 0.85, "Mat_ClinicBrass")
        mb_d.finish()

    # =========================================================================
    # 3. EXTERIOR SHELL, FOUNDATION, STEPS, WHEELCHAIR RAMP & FLAT ROOF
    # =========================================================================
    fnd_bot, fnd_top = -4.2, FLOOR_Y - 0.02
    bwall_h = fnd_top - fnd_bot
    bwall_mid_y = (fnd_bot + fnd_top) * 0.5
    mb_ext.box(W + 0.40, bwall_h, 0.48, 0.0, bwall_mid_y, HD, "Mat_ClinicConcrete", uv=0.22)
    mb_ext.box(W + 0.40, bwall_h, 0.48, 0.0, bwall_mid_y, -HD, "Mat_ClinicConcrete", uv=0.22)
    mb_ext.box(0.48, bwall_h, D + 0.40, -HW, bwall_mid_y, 0.0, "Mat_ClinicConcrete", uv=0.22)
    mb_ext.box(0.48, bwall_h, D + 0.40, HW, bwall_mid_y, 0.0, "Mat_ClinicConcrete", uv=0.22)
    # Architectural concrete water-table belt course at FLOOR_Y
    mb_ext.box(W + 0.52, 0.10, 0.54, 0.0, FLOOR_Y - 0.04, HD, "Mat_ClinicConcrete", bevel=0.015)
    mb_ext.box(W + 0.52, 0.10, 0.54, 0.0, FLOOR_Y - 0.04, -HD, "Mat_ClinicConcrete", bevel=0.015)
    mb_ext.box(0.54, 0.10, D + 0.52, -HW, FLOOR_Y - 0.04, 0.0, "Mat_ClinicConcrete", bevel=0.015)
    mb_ext.box(0.54, 0.10, D + 0.52, HW, FLOOR_Y - 0.04, 0.0, "Mat_ClinicConcrete", bevel=0.015)

    # Split ground-floor slab around Basement Stairwell (BS_X_TOP..BS_X_BOT, BS_Z_MIN..BS_Z_MAX)
    mb_int.box(W - 0.4, 0.18, D - 0.4, 0.0, BASEMENT_Y - 0.09, 0.0, "Mat_ClinicBaseFloor", uv=0.25)
    f_west_w = BS_X_TOP - (-HW)
    mb_int.box(f_west_w, 0.14, D - 0.2, -HW + f_west_w * 0.5, FLOOR_Y - 0.07, 0.0, "Mat_ClinicFloorTile", uv=0.35)
    f_east_w = HW - BS_X_BOT
    mb_int.box(f_east_w, 0.14, D - 0.2, BS_X_BOT + f_east_w * 0.5, FLOOR_Y - 0.07, 0.0, "Mat_ClinicFloorTile", uv=0.35)
    f_north_d = BS_Z_MIN - (-HD)
    mb_int.box(BS_X_BOT - BS_X_TOP, 0.14, f_north_d, (BS_X_TOP + BS_X_BOT) * 0.5, FLOOR_Y - 0.07, -HD + f_north_d * 0.5, "Mat_ClinicFloorTile", uv=0.35)
    f_south_d = HD - BS_Z_MAX
    mb_int.box(BS_X_BOT - BS_X_TOP, 0.14, f_south_d, (BS_X_TOP + BS_X_BOT) * 0.5, FLOOR_Y - 0.07, BS_Z_MAX + f_south_d * 0.5, "Mat_ClinicFloorTile", uv=0.35)

    # Basement interior CMU walls
    mb_int.box(W - 0.5, FLOOR_Y - BASEMENT_Y, 0.08, 0.0, (FLOOR_Y + BASEMENT_Y) * 0.5, -HD + 0.24, "Mat_ClinicCMU", uv=0.28)
    mb_int.box(W - 0.5, FLOOR_Y - BASEMENT_Y, 0.08, 0.0, (FLOOR_Y + BASEMENT_Y) * 0.5, HD - 0.24, "Mat_ClinicCMU", uv=0.28)
    mb_int.box(0.08, FLOOR_Y - BASEMENT_Y, D - 0.5, -HW + 0.24, (FLOOR_Y + BASEMENT_Y) * 0.5, 0.0, "Mat_ClinicCMU", uv=0.28)
    mb_int.box(0.08, FLOOR_Y - BASEMENT_Y, D - 0.5, HW - 0.24, (FLOOR_Y + BASEMENT_Y) * 0.5, 0.0, "Mat_ClinicCMU", uv=0.28)

    # Flat overhanging school roof + fascia + drip edge + acoustic drop ceiling + chimney + rooftop HVAC
    mb_ext.box(W + 1.85, 0.44, D + 1.85, 0.0, CEIL_Y + 0.28, 0.0, "Mat_ClinicFascia", bevel=0.015)
    mb_ext.box(W + 1.98, 0.10, D + 1.98, 0.0, CEIL_Y + 0.52, 0.0, "Mat_ClinicDripEdge", bevel=0.008)
    mb_ext.box(W + 1.30, 0.12, D + 1.30, 0.0, CEIL_Y + 0.60, 0.0, "Mat_ClinicRoofTar", uv=0.22)
    mb_int.box(W - 0.3, 0.08, D - 0.3, 0.0, CEIL_Y, 0.0, "Mat_ClinicCeiling", uv=0.30)

    # Brick Boiler Chimney + stone cap + terracotta flue liner
    mb_ext.box(0.95, 1.55, 0.95, 12.2, CEIL_Y + 1.00, -7.0, "Mat_ClinicBrick", uv=0.45)
    mb_ext.box(1.12, 0.12, 1.12, 12.2, CEIL_Y + 1.80, -7.0, "Mat_ClinicConcrete", bevel=0.018)
    mb_ext.cyl(0.22, 0.24, 0.32, 12, 12.2, CEIL_Y + 1.96, -7.0, "Mat_ClinicRustIron")
    # Rooftop HVAC condenser & spun exhaust ventilators
    mb_ext.box(1.85, 0.85, 1.35, -3.5, CEIL_Y + 1.05, -2.5, "Mat_ClinicAlum", bevel=0.025)
    mb_ext.cyl(0.45, 0.45, 0.14, 16, -3.5, CEIL_Y + 1.52, -2.5, "Mat_ClinicDarkMetal")
    for vx, vz in [(5.5, -4.5), (-9.2, 1.5)]:
        mb_ext.cyl(0.18, 0.24, 0.36, 12, vx, CEIL_Y + 0.78, vz, "Mat_ClinicAlum")
        mb_ext.cyl(0.32, 0.20, 0.18, 12, vx, CEIL_Y + 1.02, vz, "Mat_ClinicAlum")

    mid_y = FLOOR_Y + WALL_H * 0.5

    # Front-Left Wing (x: -14.0 .. -4.4): 4 Tall Multi-Pane School Windows (watertight piers)
    mb_ext.box(9.6, 1.05, 0.28, -9.2, FLOOR_Y + 0.52, HD, "Mat_ClinicSiding", uv=0.22)
    mb_int.box(9.6, 1.05, 0.08, -9.2, FLOOR_Y + 0.52, HD - 0.18, "Mat_ClinicCMU", uv=0.28)
    mb_ext.box(9.6, 0.72, 0.28, -9.2, CEIL_Y - 0.36, HD, "Mat_ClinicSiding", uv=0.22)
    mb_int.box(9.6, 0.72, 0.08, -9.2, CEIL_Y - 0.36, HD - 0.18, "Mat_ClinicCMU", uv=0.28)
    for px, pw in [(-13.65, 0.72), (-11.40, 0.62), (-9.20, 0.62), (-7.00, 0.62), (-4.75, 0.72)]:
        mb_ext.box(pw, WALL_H, 0.30, px, mid_y, HD, "Mat_ClinicSiding", uv=0.22)
        mb_int.box(pw, WALL_H, 0.08, px, mid_y, HD - 0.18, "Mat_ClinicCMU", uv=0.28)
    for wx in (-12.5, -10.3, -8.1, -5.9):
        add_framed_window(wx, FLOOR_Y + 2.16, HD, 1.60, 2.24, axis='z', mullions=3, with_drape=True, drape_in=-0.16)

    # Recessed Corner Entry Vestibule (x: -4.4..+1.2, z: +6.65..+9.0) + Square White Corner Column
    mb_ext.box(0.28, WALL_H, 2.40, -4.4, mid_y, HD - 1.2, "Mat_ClinicSiding", uv=0.22)
    mb_int.box(0.08, WALL_H, 2.40, -4.22, mid_y, HD - 1.2, "Mat_ClinicCMU", uv=0.28)
    mb_ext.box(0.28, WALL_H, 2.40, 1.2, mid_y, HD - 1.2, "Mat_ClinicSiding", uv=0.22)
    mb_int.box(0.08, WALL_H, 2.40, 1.02, mid_y, HD - 1.2, "Mat_ClinicCMU", uv=0.28)
    mb_ext.box(0.32, WALL_H, 0.32, -4.22, mid_y, HD - 0.16, "Mat_ClinicSiding", uv=0.22, bevel=0.012)
    mb_ext.box(0.40, 0.12, 0.40, -4.22, FLOOR_Y + 0.06, HD - 0.16, "Mat_ClinicConcrete", bevel=0.01)
    # Recessed vestibule soffit downlights
    for vx in (-3.0, -1.6, -0.2):
        mb_ext.box(0.26, 0.06, 0.26, vx, CEIL_Y - 0.03, HD - 1.15, "Mat_ClinicDarkMetal")
        mb_ext.box(0.18, 0.04, 0.18, vx, CEIL_Y - 0.05, HD - 1.15, "Mat_ClinicWarmGlow")

    vest_z = HD - 2.35  # +6.65
    for sx, sw in [(-3.45, 1.85), (0.25, 1.85)]:
        mb_ext.box(sw, 1.05, 0.16, sx, FLOOR_Y + 0.52, vest_z, "Mat_ClinicAlum", bevel=0.01)
        mb_trans.box(sw - 0.08, 1.25, 0.05, sx, FLOOR_Y + 1.68, vest_z, "Mat_ClinicGlass")
        mb_trans.box(sw * 0.42, 1.15, 0.04, sx, FLOOR_Y + 1.68, vest_z - 0.12, "Mat_ClinicDrape")
        mb_ext.box(sw, 0.10, 0.18, sx, FLOOR_Y + 2.32, vest_z, "Mat_ClinicAlum")
        mb_trans.box(sw - 0.08, 1.55, 0.05, sx, FLOOR_Y + 3.15, vest_z, "Mat_ClinicGlass")
    # Clean anodized vestibule transom spandrel + horizontal mullion + signboard
    mb_ext.box(1.90, 1.58, 0.16, -1.6, CEIL_Y - 0.79, vest_z, "Mat_ClinicDarkMetal")
    mb_ext.box(5.40, 0.10, 0.20, -1.6, FLOOR_Y + 2.32, vest_z, "Mat_ClinicAlum")
    mb_ext.box(3.32, 0.88, 0.08, -1.6, FLOOR_Y + 2.86, vest_z + 0.08, "Mat_ClinicDarkMetal", bevel=0.012)
    mb_ext.quad(
        (-3.20, FLOOR_Y + 2.47, vest_z + 0.125), (-0.00, FLOOR_Y + 2.47, vest_z + 0.125),
        (-0.00, FLOOR_Y + 3.25, vest_z + 0.125), (-3.20, FLOOR_Y + 3.25, vest_z + 0.125),
        "Mat_ClinicTransomSign", normal=(0, 0, 1),
    )

    # Front-Right Wing (x: +1.2..+14.0): 3 Horizontal Clerestory Windows (watertight edge-to-edge piers)
    mb_ext.box(12.8, 1.85, 0.28, 7.6, FLOOR_Y + 0.92, HD, "Mat_ClinicSiding", uv=0.22)
    mb_int.box(12.8, 1.85, 0.08, 7.6, FLOOR_Y + 0.92, HD - 0.18, "Mat_ClinicCMU", uv=0.28)
    mb_ext.box(12.8, 0.85, 0.28, 7.6, CEIL_Y - 0.42, HD, "Mat_ClinicSiding", uv=0.22)
    mb_int.box(12.8, 0.85, 0.08, 7.6, CEIL_Y - 0.42, HD - 0.18, "Mat_ClinicCMU", uv=0.28)
    for px, pw in [(1.55, 0.72), (5.38, 1.18), (9.52, 1.38), (13.55, 0.92)]:
        mb_ext.box(pw, WALL_H, 0.30, px, mid_y, HD, "Mat_ClinicSiding", uv=0.22)
        mb_int.box(pw, WALL_H, 0.08, px, mid_y, HD - 0.18, "Mat_ClinicCMU", uv=0.28)
    for wx in (3.35, 7.40, 11.65):
        add_framed_window(wx, FLOOR_Y + 2.48, HD, 2.90, 1.25, axis='z', mullions=2, with_drape=False)

    # 4 Wide Concrete Front Steps + Cheek Wall + ADA Steel Wheelchair Ramp w/ Tubular Railing
    for s in range(4):
        h = FLOOR_Y * ((4 - s) / 4.0)
        mb_ext.box(5.40, h + 1.20, 0.55, -1.5, h * 0.5 - 0.60, HD + 0.28 + s * 0.54, "Mat_ClinicConcrete", bevel=0.015, uv=0.28)
    mb_ext.box(0.28, 1.40, 2.20, -4.3, 0.15, HD + 1.10, "Mat_ClinicConcrete", bevel=0.015)

    ramp_len = 7.0
    ramp_pitch = math.atan2(FLOOR_Y, ramp_len)
    mb_ext.box(ramp_len, 0.16, 1.65, 4.7, FLOOR_Y * 0.5 - 0.05, HD + 0.88, "Mat_ClinicDarkMetal", rot=(0, 0, -ramp_pitch), bevel=0.012)
    for ry in (0.50, 0.94):
        mb_ext.cyl(0.028, 0.028, ramp_len + 0.25, 10, 4.7, FLOOR_Y * 0.5 + ry, HD + 1.66, "Mat_ClinicRustIron", axis='x', rot=(0, 0, -ramp_pitch))
    for p in range(9):
        px = 1.25 + p * 0.86
        py = FLOOR_Y * (1.0 - p / 8.0)
        mb_ext.cyl(0.024, 0.024, 0.98, 8, px, py + 0.49, HD + 1.66, "Mat_ClinicRustIron")
        mb_ext.cyl(0.055, 0.055, 0.06, 8, px, py + 0.02, HD + 1.66, "Mat_ClinicDarkMetal")

    # West Wall (-X = -14.0): Band of 5 Tall School Windows + "ELEMENTARY HIGH SCHOOL" Signboard
    mb_ext.box(0.28, 1.05, D, -HW, FLOOR_Y + 0.52, 0.0, "Mat_ClinicSiding", uv=0.22)
    mb_ext.box(0.28, 0.82, D, -HW, CEIL_Y - 0.41, 0.0, "Mat_ClinicSiding", uv=0.22)
    for wz in (-8.5, -5.1, -1.7, 1.7, 5.1, 8.5):
        mb_ext.box(0.32, WALL_H, 0.55, -HW, mid_y, wz, "Mat_ClinicSiding", uv=0.22)
    for wz in (-6.8, -3.4, 0.0, 3.4, 6.8):
        add_framed_window(-HW, FLOOR_Y + 2.12, wz, 2.75, 2.12, axis='x', mullions=2, with_drape=False)

    mb_ext.box(0.06, 0.84, 5.72, -HW - 0.16, CEIL_Y - 0.40, 0.0, "Mat_ClinicWood", bevel=0.01)
    mb_ext.quad(
        (-HW - 0.195, CEIL_Y - 0.77, -2.80), (-HW - 0.195, CEIL_Y - 0.77, 2.80),
        (-HW - 0.195, CEIL_Y - 0.03, 2.80), (-HW - 0.195, CEIL_Y - 0.03, -2.80),
        "Mat_ClinicWestSign", normal=(-1, 0, 0),
    )

    # East Wall (+X = +14.0): Windows for Kristi's Bedroom (-5.5) & Medical Exam Room (+0.8)
    mb_ext.box(0.28, 1.15, D, HW, FLOOR_Y + 0.58, 0.0, "Mat_ClinicSiding", uv=0.22)
    mb_ext.box(0.28, 0.75, D, HW, CEIL_Y - 0.38, 0.0, "Mat_ClinicSiding", uv=0.22)
    for wz in (-8.5, -2.4, 4.0, 8.5):
        mb_ext.box(0.30, WALL_H, 1.20, HW, mid_y, wz, "Mat_ClinicSiding", uv=0.22)
    for wz in (-5.5, 0.8):
        add_framed_window(HW, FLOOR_Y + 2.15, wz, 2.40, 2.00, axis='x', mullions=2, with_drape=True, drape_in=-0.18)
    mb_ext.box(0.28, WALL_H, 5.20, HW, mid_y, 6.4, "Mat_ClinicSiding", uv=0.22)

    # North Rear Wall (-Z = -9.0) + Interior Cinderblock Lining & Baseboards
    mb_ext.box(W, WALL_H, 0.28, 0.0, mid_y, -HD, "Mat_ClinicSiding", uv=0.22)
    mb_int.box(W - 0.4, WALL_H, 0.08, 0.0, mid_y, -HD + 0.18, "Mat_ClinicCMU", uv=0.28)
    mb_int.box(0.08, WALL_H, D - 0.4, -HW + 0.18, mid_y, 0.0, "Mat_ClinicCMU", uv=0.28)
    mb_int.box(0.08, WALL_H, D - 0.4, HW - 0.18, mid_y, 0.0, "Mat_ClinicCMU", uv=0.28)
    mb_int.box(W - 0.4, 0.14, 0.06, 0.0, FLOOR_Y + 0.07, -HD + 0.22, "Mat_ClinicBaseboard")

    # =========================================================================
    # 4. EXTERIOR HERO PROPS: MONKEY BARS & T.R.O.Y. AMBULANCE #45
    # =========================================================================
    # Rusted-Iron Playground Monkey Bars (-16.8, 0, +3.0) in mulched dirt pad
    mb_x, mb_z = -16.8, 3.0
    mb_ext.box(2.2, 0.06, 4.4, mb_x, 0.01, mb_z, "Mat_ClinicWoodChip", bevel=0.02, uv=0.5)
    for side in (-1, 1):
        sx = mb_x + side * 0.44
        for pz in (mb_z - 1.75, mb_z + 1.75):
            mb_ext.cyl(0.09, 0.10, 0.10, 8, sx, 0.03, pz, "Mat_ClinicConcrete")
            mb_ext.cyl(0.032, 0.032, 2.48, 10, sx, 1.24, pz, "Mat_ClinicRustIron")
        mb_ext.cyl(0.032, 0.032, 3.58, 10, sx, 2.46, mb_z, "Mat_ClinicRustIron", axis='z')
    for r in range(8):
        mb_ext.cyl(0.022, 0.022, 0.92, 8, mb_x, 2.46, mb_z - 1.45 + r * 0.42, "Mat_ClinicRustIron", axis='x')

    # Sculpted T.R.O.Y. Ambulance #45 parked at (14.5, 0, 11.8), rotY = -0.38
    with mb_ext.frame((14.5, 0.0, 11.8), -0.38):
        # Main patient box module
        mb_ext.box(2.26, 2.02, 3.75, 0.0, 1.56, -0.58, "Mat_ClinicAmbBody", bevel=0.04)
        mb_ext.box(2.06, 0.22, 3.55, 0.0, 2.66, -0.58, "Mat_ClinicAmbBody", bevel=0.03)
        # Non-mirrored crisp "T.R.O.Y. AMBULANCE 45" livery side panels (+X and -X)
        mb_ext.quad(
            (1.135, 0.62, 1.24), (1.135, 0.62, -2.40),
            (1.135, 2.50, -2.40), (1.135, 2.50, 1.24),
            "Mat_ClinicAmbLivery", normal=(1, 0, 0),
        )
        mb_ext.quad(
            (-1.135, 0.62, -2.40), (-1.135, 0.62, 1.24),
            (-1.135, 2.50, 1.24), (-1.135, 2.50, -2.40),
            "Mat_ClinicAmbLivery", normal=(-1, 0, 0),
        )
        # Cab lower doors, recessed cab greenhouse, pillars, roof, sloped hood, grille & bumpers
        mb_ext.box(2.08, 0.78, 1.35, 0.0, 0.92, 1.92, "Mat_ClinicAmbBody", bevel=0.03)
        mb_ext.box(1.88, 0.56, 1.16, 0.0, 1.58, 1.88, "Mat_ClinicDarkMetal")
        mb_ext.box(2.04, 0.14, 1.34, 0.0, 1.93, 1.90, "Mat_ClinicAmbBody", bevel=0.03)
        for px in (-0.96, 0.96):
            mb_ext.box(0.11, 0.62, 0.14, px, 1.59, 2.48, "Mat_ClinicAmbBody", rot=(-0.18, 0, 0), bevel=0.01)
            mb_ext.box(0.11, 0.62, 0.16, px, 1.59, 1.32, "Mat_ClinicAmbBody", bevel=0.01)
            mb_ext.box(0.06, 0.03, 0.16, px * 1.07, 1.12, 1.66, "Mat_ClinicSteel")
        mb_ext.box(2.02, 0.88, 0.96, 0.0, 0.96, 2.95, "Mat_ClinicAmbBody", bevel=0.04)
        mb_ext.box(1.94, 0.10, 0.82, 0.0, 1.38, 2.92, "Mat_ClinicAmbBody", rot=(0.12, 0, 0), bevel=0.02)
        mb_ext.box(1.56, 0.42, 0.08, 0.0, 0.98, 3.43, "Mat_ClinicSteel", bevel=0.01)
        for gbar in (-0.12, 0.0, 0.12):
            mb_ext.box(1.48, 0.025, 0.10, 0.0, 0.98 + gbar, 3.44, "Mat_ClinicDarkMetal")
        for hx in (-0.84, 0.84):
            mb_ext.cyl(0.11, 0.11, 0.06, 14, hx, 0.98, 3.43, "Mat_ClinicWarmGlow", axis='z')
            mb_ext.box(0.06, 0.24, 0.12, hx * 1.34, 1.56, 2.15, "Mat_ClinicDarkMetal", bevel=0.008)
        mb_ext.box(0.32, 0.16, 0.04, 0.0, 0.56, 3.57, "Mat_ClinicTrimWhite", bevel=0.004)
        mb_ext.box(2.14, 0.20, 0.22, 0.0, 0.52, 3.46, "Mat_ClinicSteel", bevel=0.015)
        mb_ext.box(2.28, 0.20, 0.24, 0.0, 0.52, -2.52, "Mat_ClinicSteel", bevel=0.015)
        # Rear patient doors seam, step & emergency lightbar
        mb_ext.box(0.03, 1.75, 0.04, 0.0, 1.55, -2.46, "Mat_ClinicDarkMetal")
        mb_ext.box(0.18, 0.04, 0.06, 0.14, 1.48, -2.47, "Mat_ClinicSteel")
        mb_ext.box(1.58, 0.18, 0.26, 0.0, 2.74, 1.32, "Mat_ClinicAmberLight", bevel=0.02)
        mb_ext.box(0.65, 0.20, 0.28, 0.0, 2.75, 1.32, "Mat_ClinicRedLight", bevel=0.02)
        for lx in (-0.88, 0.88):
            mb_ext.box(0.32, 0.18, 0.14, lx, 2.48, -2.44, "Mat_ClinicRedLight", bevel=0.01)
            mb_ext.box(0.28, 0.18, 0.14, lx, 2.48, 1.34, "Mat_ClinicAmberLight", bevel=0.01)
        # 4 Sculpted Wheels (tires + steel rims + hubcaps)
        for tx, tz in [(-1.08, 2.05), (1.08, 2.05), (-1.08, -1.52), (1.08, -1.52)]:
            mb_ext.cyl(0.44, 0.44, 0.30, 18, tx, 0.44, tz, "Mat_ClinicTire", axis='x')
            mb_ext.cyl(0.25, 0.25, 0.315, 16, tx, 0.44, tz, "Mat_ClinicSteel", axis='x')
            mb_ext.cyl(0.11, 0.11, 0.33, 12, tx, 0.44, tz, "Mat_ClinicDarkMetal", axis='x')

    with mb_trans.frame((14.5, 0.0, 11.8), -0.38):
        mb_trans.box(1.82, 0.56, 0.04, 0.0, 1.59, 2.49, "Mat_ClinicGlass", rot=(-0.18, 0, 0))
        for sx in (-1.01, 1.01):
            mb_trans.box(0.04, 0.52, 0.96, sx, 1.59, 1.90, "Mat_ClinicGlass")

    # =========================================================================
    # 5. INTERIOR PARTITIONS & ENCLOSED ROOMS (MATCHING clinic.js WALLS)
    # =========================================================================
    # North Double Exit Doors + Panic Bars + Glowing EXIT + Analog School Clock
    mb_int.box(2.60, 2.48, 0.18, -3.2, FLOOR_Y + 1.24, -HD + 0.24, "Mat_ClinicDarkMetal")
    for ox in (-0.62, 0.62):
        mb_int.box(1.16, 2.36, 0.12, -3.2 + ox, FLOOR_Y + 1.18, -HD + 0.28, "Mat_ClinicWood", bevel=0.008)
        mb_trans.box(0.36, 1.05, 0.06, -3.2 + ox, FLOOR_Y + 1.62, -HD + 0.28, "Mat_ClinicGlass")
        mb_int.cyl(0.022, 0.022, 0.86, 8, -3.2 + ox, FLOOR_Y + 1.05, -HD + 0.36, "Mat_ClinicSteel", axis='x')
    mb_props.box(0.54, 0.24, 0.10, -3.2, FLOOR_Y + 2.74, -HD + 0.27, "Mat_ClinicDarkMetal")
    mb_props.quad(
        (-3.44, FLOOR_Y + 2.64, -HD + 0.325), (-2.96, FLOOR_Y + 2.64, -HD + 0.325),
        (-2.96, FLOOR_Y + 2.84, -HD + 0.325), (-3.44, FLOOR_Y + 2.84, -HD + 0.325),
        "Mat_ClinicExitSign", normal=(0, 0, 1),
    )
    mb_props.cyl(0.30, 0.30, 0.08, 20, -0.8, FLOOR_Y + 3.05, -HD + 0.26, "Mat_ClinicDarkMetal", axis='z')
    mb_props.quad(
        (-1.06, FLOOR_Y + 2.79, -HD + 0.305), (-0.54, FLOOR_Y + 2.79, -HD + 0.305),
        (-0.54, FLOOR_Y + 3.31, -HD + 0.305), (-1.06, FLOOR_Y + 3.31, -HD + 0.305),
        "Mat_ClinicClock", normal=(0, 0, 1),
    )

    # Spine Partition Wall at x = +5.2 (Bedroom | Exam Room | Basement Stairwell)
    add_partition_wall('x', 5.2, -HD, -2.4, FLOOR_Y, WALL_H, -5.6, door_w=1.32, mat="Mat_ClinicPlaster")
    add_partition_wall('x', 5.2, -2.4, 4.0, FLOOR_Y, WALL_H, 0.8, door_w=1.32, mat="Mat_ClinicPlaster")
    add_partition_wall('x', 5.2, 4.0, HD, FLOOR_Y, WALL_H, 6.5, door_w=1.36, mat="Mat_ClinicCMU")

    mb_int.box(HW - 5.2, WALL_H, 0.18, 5.2 + (HW - 5.2) * 0.5, mid_y, -2.4, "Mat_ClinicPlaster", uv=0.28)
    mb_int.box(HW - 5.2, WALL_H, 0.18, 5.2 + (HW - 5.2) * 0.5, mid_y, 4.0, "Mat_ClinicCMU", uv=0.28)

    # Ceiling linear fluorescent troffers
    for fx, fz in [(-5.0, -4.5), (1.0, -4.5), (-5.0, 2.5), (1.0, 2.5), (9.5, -5.5), (9.5, 0.8)]:
        mb_props.box(2.44, 0.06, 0.34, fx, CEIL_Y - 0.04, fz, "Mat_ClinicTrimWhite")
        mb_props.box(2.36, 0.04, 0.24, fx, CEIL_Y - 0.08, fz, "Mat_ClinicFluorTube")

    # =========================================================================
    # 6. ROOM 1: SCHOOL AUDITORIUM & CLINIC WARD HALL
    # =========================================================================
    # Dual-bar stage lighting truss + 8 angled PAR spotlight cans
    for tx in (-7.8, -7.45):
        mb_props.cyl(0.025, 0.025, 11.4, 8, tx, CEIL_Y - 0.45, 0.0, "Mat_ClinicDarkMetal", axis='z')
    for i in range(8):
        mb_props.cyl(0.11, 0.15, 0.32, 12, -7.62, CEIL_Y - 0.68, -4.9 + i * 1.4, "Mat_ClinicDarkMetal", rot=(0, 0, 0.48))

    # West School Stage (+0.74m, x: -13.7..-9.8) + Hardwood Deck + 3 Steps + Halloween Backdrop
    mb_int.box(3.9, 0.74, 10.4, -11.75, FLOOR_Y + 0.37, 0.0, "Mat_ClinicStagePlanks", uv=0.35)
    for s in range(3):
        mb_int.box(0.32, 0.25 * (3 - s), 8.8, -9.65 + s * 0.30, FLOOR_Y + 0.125 * (3 - s), 0.0, "Mat_ClinicWood", bevel=0.008)
    mb_props.quad(
        (-13.52, FLOOR_Y + 0.76, 4.9), (-13.52, FLOOR_Y + 0.76, -4.9),
        (-13.52, CEIL_Y - 0.28, -4.9), (-13.52, CEIL_Y - 0.28, 4.9),
        "Mat_ClinicBackdrop", normal=(1, 0, 0),
    )

    # 2 Rows of Slatted Vintage Wooden Folding Chairs facing West stage
    for row_x in (-6.4, -5.0):
        for cz in (-3.6, -2.85, -2.1, 1.8, 2.55, 3.3):
            add_wooden_folding_chair(row_x, FLOOR_Y, cz, 0.0)

    # Main Hall Ward Bed (-1.2, FLOOR_Y, +1.4 — exact beds.js Clinic Ward Bed coord) + Armchair
    mb_props.box(2.14, 0.12, 1.50, -1.2, FLOOR_Y + 0.20, 1.4, "Mat_ClinicDarkWood", bevel=0.01)
    for lx, lz in [(-0.98, -0.68), (0.98, -0.68), (-0.98, 0.68), (0.98, 0.68)]:
        mb_props.cyl(0.032, 0.025, 0.20, 8, -1.2 + lx, FLOOR_Y + 0.10, 1.4 + lz, "Mat_ClinicDarkWood")
    mb_props.box(2.08, 0.20, 1.46, -1.2, FLOOR_Y + 0.35, 1.4, "Mat_ClinicWhiteSheet", bevel=0.03)
    mb_props.box(1.56, 0.18, 1.52, -1.46, FLOOR_Y + 0.40, 1.4, "Mat_ClinicOchreBed", bevel=0.045)
    for pz in (1.06, 1.74):
        mb_props.box(0.42, 0.14, 0.56, -0.44, FLOOR_Y + 0.51, pz, "Mat_ClinicWhiteSheet", bevel=0.04)
    mb_props.box(0.10, 0.96, 1.56, -0.08, FLOOR_Y + 0.48, 1.4, "Mat_ClinicDarkWood", bevel=0.015)

    mb_props.box(0.86, 0.24, 0.84, -3.15, FLOOR_Y + 0.16, 1.4, "Mat_ClinicDarkWood", bevel=0.015)
    mb_props.box(0.76, 0.16, 0.72, -3.12, FLOOR_Y + 0.34, 1.4, "Mat_ClinicBeigeChair", bevel=0.035)
    mb_props.box(0.22, 0.58, 0.78, -3.48, FLOOR_Y + 0.64, 1.4, "Mat_ClinicBeigeChair", bevel=0.035)
    for az in (-0.36, 0.36):
        mb_props.box(0.78, 0.24, 0.14, -3.15, FLOOR_Y + 0.44, 1.4 + az, "Mat_ClinicBeigeChair", bevel=0.03)

    # Detailed Spoked Vintage Wheelchair (-0.8, FLOOR_Y, -7.6)
    wc_x, wc_z = -0.8, -7.6
    mb_props.box(0.54, 0.06, 0.50, wc_x, FLOOR_Y + 0.46, wc_z, "Mat_ClinicDarkMetal", bevel=0.01)
    mb_props.box(0.54, 0.48, 0.05, wc_x, FLOOR_Y + 0.72, wc_z - 0.22, "Mat_ClinicDarkMetal", bevel=0.01)
    for sx in (-0.31, 0.31):
        mb_props.cyl(0.32, 0.32, 0.035, 20, wc_x + sx, FLOOR_Y + 0.32, wc_z - 0.04, "Mat_ClinicTire", axis='x')
        mb_props.cyl(0.28, 0.28, 0.042, 16, wc_x + sx, FLOOR_Y + 0.32, wc_z - 0.04, "Mat_ClinicSteel", axis='x')
        mb_props.cyl(0.018, 0.018, 0.28, 8, wc_x + sx * 0.88, FLOOR_Y + 0.96, wc_z - 0.30, "Mat_ClinicSteel", axis='z')
        mb_props.box(0.05, 0.04, 0.42, wc_x + sx * 0.90, FLOOR_Y + 0.66, wc_z - 0.02, "Mat_ClinicDarkMetal")
        mb_props.cyl(0.08, 0.08, 0.03, 12, wc_x + sx * 0.78, FLOOR_Y + 0.08, wc_z + 0.24, "Mat_ClinicTire", axis='x')

    # Sittable Round Wooden Clinic Table (1.8, FLOOR_Y, -3.4) + Chair (0.82, FLOOR_Y, -3.4)
    tab_x, tab_z = 1.8, -3.4
    mb_props.cyl(0.76, 0.76, 0.07, 22, tab_x, FLOOR_Y + 0.74, tab_z, "Mat_ClinicWood")
    mb_props.lathe([(0.34, 0.0), (0.14, 0.14), (0.09, 0.38), (0.11, 0.72)], 16, tab_x, FLOOR_Y, tab_z, "Mat_ClinicDarkWood", smooth=True)
    mb_props.box(0.24, 0.018, 0.30, tab_x - 0.15, FLOOR_Y + 0.78, tab_z + 0.12, "Mat_ClinicWhiteSheet")
    mb_props.lathe([(0.04, 0.0), (0.045, 0.10)], 12, tab_x + 0.22, FLOOR_Y + 0.775, tab_z - 0.16, "Mat_ClinicTrimWhite")

    ch_x = tab_x - 0.98
    mb_props.box(0.46, 0.06, 0.46, ch_x, FLOOR_Y + 0.44, tab_z, "Mat_ClinicWood", bevel=0.01)
    mb_props.box(0.06, 0.48, 0.44, ch_x - 0.20, FLOOR_Y + 0.71, tab_z, "Mat_ClinicWood", bevel=0.01)
    for lx, lz in [(-0.18, -0.18), (0.18, -0.18), (-0.18, 0.18), (0.18, 0.18)]:
        mb_props.cyl(0.024, 0.020, 0.44, 8, ch_x + lx, FLOOR_Y + 0.22, tab_z + lz, "Mat_ClinicDarkWood")

    # Entry Reception Desk (-6.4, FLOOR_Y, +6.8) w/ Lamp & Clipboards
    mb_props.box(2.40, 0.98, 0.76, -6.4, FLOOR_Y + 0.49, 6.8, "Mat_ClinicWood", bevel=0.015, uv=0.4)
    mb_props.box(2.48, 0.05, 0.84, -6.4, FLOOR_Y + 0.99, 6.8, "Mat_ClinicDarkWood", bevel=0.012)
    mb_props.lathe([(0.10, 0.0), (0.04, 0.22)], 12, -5.6, FLOOR_Y + 1.02, 6.8, "Mat_ClinicBrass", smooth=True)
    mb_props.lathe([(0.16, 0.0), (0.10, 0.22)], 14, -5.6, FLOOR_Y + 1.24, 6.8, "Mat_ClinicWarmGlow", smooth=True)
    mb_props.box(0.28, 0.02, 0.36, -6.6, FLOOR_Y + 1.025, 6.82, "Mat_ClinicDarkWood")
    mb_props.box(0.23, 0.022, 0.30, -6.6, FLOOR_Y + 1.036, 6.82, "Mat_ClinicWhiteSheet")

    # =========================================================================
    # 7. ROOM 2: KRISTI & MARIELLE'S SLEEPING ROOM (x: 5.2..14, z: -9..-2.4)
    # =========================================================================
    mb_props.box(3.80, 0.025, 3.20, 9.8, FLOOR_Y + 0.012, -5.8, "Mat_ClinicRug", uv=0.25)
    mb_props.box(2.25, 0.46, 1.65, 11.4, FLOOR_Y + 0.23, -5.8, "Mat_ClinicSageQuilt", bevel=0.04)
    mb_props.box(0.65, 0.48, 1.67, 12.15, FLOOR_Y + 0.24, -5.8, "Mat_ClinicWhiteSheet", bevel=0.03)
    mb_props.box(0.12, 1.05, 1.74, 12.56, FLOOR_Y + 0.52, -5.8, "Mat_ClinicDarkWood", bevel=0.015)
    for pz in (-6.18, -5.42):
        mb_props.box(0.42, 0.15, 0.62, 12.18, FLOOR_Y + 0.54, pz, "Mat_ClinicWhiteSheet", bevel=0.035)
    mb_props.box(0.58, 0.58, 0.58, 12.2, FLOOR_Y + 0.29, -4.4, "Mat_ClinicDarkWood", bevel=0.012)
    mb_props.lathe([(0.09, 0), (0.04, 0.18)], 12, 12.2, FLOOR_Y + 0.58, -4.4, "Mat_ClinicBrass", smooth=True)
    mb_props.lathe([(0.16, 0), (0.10, 0.20)], 14, 12.2, FLOOR_Y + 0.76, -4.4, "Mat_ClinicWarmGlow", smooth=True)
    mb_props.box(1.50, 2.10, 0.64, 8.2, FLOOR_Y + 1.05, -8.4, "Mat_ClinicWood", bevel=0.015, uv=0.4)
    for hx in (8.02, 8.38):
        mb_props.box(0.03, 0.14, 0.04, hx, FLOOR_Y + 1.12, -8.06, "Mat_ClinicBrass")

    # =========================================================================
    # 8. ROOM 3: MEDICAL EXAMINATION & TREATMENT ROOM (x: 5.2..14, z: -2.4..+4.0)
    # =========================================================================
    # Exam Table w/ Steel Base, Teal Vinyl Cushion, Paper Roll & Step Stool
    mb_props.box(2.15, 0.72, 0.86, 10.2, FLOOR_Y + 0.36, 0.8, "Mat_ClinicSteel", bevel=0.015)
    for d in range(3):
        mb_props.box(0.56, 0.16, 0.04, 9.5 + d * 0.68, FLOOR_Y + 0.54, 0.36, "Mat_ClinicDarkMetal")
        mb_props.box(0.14, 0.025, 0.04, 9.5 + d * 0.68, FLOOR_Y + 0.54, 0.33, "Mat_ClinicSteel")
    mb_props.box(2.18, 0.12, 0.88, 10.2, FLOOR_Y + 0.78, 0.8, "Mat_ClinicExamPad", bevel=0.035)
    mb_props.box(1.60, 0.03, 0.72, 10.0, FLOOR_Y + 0.85, 0.8, "Mat_ClinicWhiteSheet", bevel=0.008)
    mb_props.cyl(0.06, 0.06, 0.68, 12, 11.15, FLOOR_Y + 0.86, 0.8, "Mat_ClinicWhiteSheet", axis='z')

    # Rolling Chrome IV Drip Stand + Translucent Saline Bag
    iv_x, iv_z = 11.55, 1.55
    for a in range(5):
        ang = a * math.pi * 0.4
        mb_props.cyl(0.018, 0.018, 0.28, 8, iv_x + math.cos(ang) * 0.14, FLOOR_Y + 0.06, iv_z + math.sin(ang) * 0.14, "Mat_ClinicSteel", rot=(0, -ang, math.pi * 0.5))
    mb_props.cyl(0.016, 0.022, 1.88, 10, iv_x, FLOOR_Y + 0.98, iv_z, "Mat_ClinicSteel")
    mb_props.box(0.10, 0.20, 0.05, iv_x + 0.12, FLOOR_Y + 1.72, iv_z, "Mat_ClinicGlass")

    # Tall Glazed Red Cross Medical Supply Cabinet (13.35, FLOOR_Y, -1.1) + Eye Chart + Doctor's Desk
    mb_props.box(0.58, 2.05, 1.85, 13.35, FLOOR_Y + 1.02, -1.1, "Mat_ClinicWhiteSheet", bevel=0.012)
    for dz in (-1.54, -0.66):
        mb_props.box(0.03, 1.82, 0.82, 13.05, FLOOR_Y + 1.02, dz, "Mat_ClinicTrimWhite", bevel=0.008)
        mb_props.box(0.04, 0.14, 0.03, 13.02, FLOOR_Y + 1.04, dz + (0.28 if dz < -1.0 else -0.28), "Mat_ClinicSteel")
    mb_props.box(0.06, 0.40, 0.12, 13.02, FLOOR_Y + 1.56, -1.1, "Mat_ClinicRedCross")
    mb_props.box(0.06, 0.12, 0.40, 13.02, FLOOR_Y + 1.56, -1.1, "Mat_ClinicRedCross")

    # Snellen Eye Chart on z = -2.4 plaster partition wall
    mb_props.box(0.72, 0.92, 0.03, 9.6, FLOOR_Y + 1.92, -2.29, "Mat_ClinicDarkWood", bevel=0.006)
    mb_props.quad(
        (9.28, FLOOR_Y + 1.50, -2.27), (9.92, FLOOR_Y + 1.50, -2.27),
        (9.92, FLOOR_Y + 2.34, -2.27), (9.28, FLOOR_Y + 2.34, -2.27),
        "Mat_ClinicEyeChart", normal=(0, 0, 1),
    )
    # Doctor's rolling medical stool beside exam table
    mb_props.cyl(0.18, 0.18, 0.08, 14, 10.6, FLOOR_Y + 0.52, -0.25, "Mat_ClinicExamPad")
    mb_props.cyl(0.025, 0.025, 0.44, 8, 10.6, FLOOR_Y + 0.28, -0.25, "Mat_ClinicSteel")
    for a in range(4):
        ang = a * math.pi * 0.5
        mb_props.cyl(0.016, 0.016, 0.36, 8, 10.6, FLOOR_Y + 0.06, -0.25, "Mat_ClinicSteel", axis='x', rot=(0, ang, 0))

    mb_props.box(1.55, 0.06, 0.80, 9.0, FLOOR_Y + 0.75, 3.2, "Mat_ClinicWood", bevel=0.012, uv=0.4)
    for lx, lz in [(-0.68, -0.32), (0.68, -0.32), (-0.68, 0.32), (0.68, 0.32)]:
        mb_props.box(0.06, 0.72, 0.06, 9.0 + lx, FLOOR_Y + 0.36, 3.2 + lz, "Mat_ClinicDarkWood")
    mb_props.box(0.54, 0.68, 0.66, 9.45, FLOOR_Y + 0.36, 3.2, "Mat_ClinicWood", bevel=0.01)
    mb_props.lathe([(0.09, 0), (0.04, 0.18)], 12, 8.6, FLOOR_Y + 0.78, 3.2, "Mat_ClinicBrass", smooth=True)
    mb_props.lathe([(0.15, 0), (0.09, 0.18)], 14, 8.6, FLOOR_Y + 0.96, 3.2, "Mat_ClinicWarmGlow", smooth=True)
    mb_props.box(0.32, 0.03, 0.24, 9.15, FLOOR_Y + 0.795, 3.15, "Mat_ClinicSteel", bevel=0.004)
    # Full swivel chair with backrest & casters
    mb_props.box(0.46, 0.07, 0.46, 9.0, FLOOR_Y + 0.44, 2.38, "Mat_ClinicDarkMetal", bevel=0.015)
    mb_props.box(0.44, 0.38, 0.06, 9.0, FLOOR_Y + 0.74, 2.18, "Mat_ClinicDarkMetal", bevel=0.015)
    mb_props.box(0.05, 0.34, 0.03, 9.0, FLOOR_Y + 0.56, 2.15, "Mat_ClinicSteel")
    mb_props.cyl(0.025, 0.028, 0.38, 8, 9.0, FLOOR_Y + 0.23, 2.38, "Mat_ClinicSteel")
    for a in range(4):
        ang = a * math.pi * 0.5 + 0.4
        mb_props.cyl(0.015, 0.015, 0.48, 8, 9.0, FLOOR_Y + 0.05, 2.38, "Mat_ClinicSteel", axis='x', rot=(0, ang, 0))

    # =========================================================================
    # 9. ENCLOSED BASEMENT STAIRWELL & UNDERGROUND AUTOPSY/BOILER BASEMENT
    # =========================================================================
    b_steps = 14
    bs_run = BS_X_BOT - BS_X_TOP
    bs_step_w = bs_run / b_steps
    bs_mid_z = (BS_Z_MIN + BS_Z_MAX) * 0.5
    bs_depth = BS_Z_MAX - BS_Z_MIN
    for s in range(b_steps):
        t = (s + 0.5) / b_steps
        sx = BS_X_TOP + t * bs_run
        step_top_y = FLOOR_Y - t * (FLOOR_Y - BASEMENT_Y)
        solid_h = max(0.18, step_top_y - BASEMENT_Y)
        mb_int.box(bs_step_w + 0.04, solid_h, bs_depth - 0.04, sx, BASEMENT_Y + solid_h * 0.5, bs_mid_z, "Mat_ClinicConcrete", uv=0.3)
        mb_int.box(bs_step_w + 0.05, 0.05, bs_depth + 0.02, sx, step_top_y - 0.025, bs_mid_z, "Mat_ClinicDarkMetal")
    bs_rail_len = math.hypot(bs_run, FLOOR_Y - BASEMENT_Y)
    bs_rail_pitch = math.atan2(FLOOR_Y - BASEMENT_Y, bs_run)
    for side in (-1, 1):
        wz = BS_Z_MIN - 0.16 if side < 0 else BS_Z_MAX + 0.16
        rz = BS_Z_MIN + 0.06 if side < 0 else BS_Z_MAX - 0.06
        mb_int.box(bs_run + 0.15, FLOOR_Y - BASEMENT_Y, 0.24, (BS_X_TOP + BS_X_BOT) * 0.5, (FLOOR_Y + BASEMENT_Y) * 0.5, wz, "Mat_ClinicCMU", uv=0.28)
        mb_int.cyl(0.028, 0.028, bs_rail_len, 10, (BS_X_TOP + BS_X_BOT) * 0.5, (FLOOR_Y + BASEMENT_Y) * 0.5 + 0.88, rz, "Mat_ClinicAlum", axis='x', rot=(0, 0, -bs_rail_pitch))

    # Underground Autopsy Table under Industrial Drop-Lamp (2.2, BASEMENT_Y, -1.2)
    mb_props.box(2.30, 0.09, 0.98, 2.2, BASEMENT_Y + 0.86, -1.2, "Mat_ClinicSteel", bevel=0.015)
    for lx, lz in [(-0.98, -0.40), (0.98, -0.40), (-0.98, 0.40), (0.98, 0.40)]:
        mb_props.cyl(0.035, 0.035, 0.84, 10, 2.2 + lx, BASEMENT_Y + 0.42, -1.2 + lz, "Mat_ClinicSteel")
    mb_props.cyl(0.015, 0.015, 0.92, 8, 2.2, FLOOR_Y - 0.65, -1.2, "Mat_ClinicDarkMetal")
    mb_props.lathe([(0.32, 0.0), (0.08, 0.22)], 16, 2.2, FLOOR_Y - 1.26, -1.2, "Mat_ClinicDarkMetal", smooth=True)
    mb_props.sphere(0.08, 10, 8, 2.2, FLOOR_Y - 1.24, -1.2, "Mat_ClinicFluorTube")

    # 2-Tier Surgical Cart + Pillars + Copper Pipes + Boiler + Medical Supply Racks
    mb_props.box(0.84, 0.05, 0.56, 2.2, BASEMENT_Y + 0.82, 0.35, "Mat_ClinicSteel", bevel=0.01)
    mb_props.box(0.84, 0.05, 0.56, 2.2, BASEMENT_Y + 0.32, 0.35, "Mat_ClinicSteel", bevel=0.01)
    for lx, lz in [(-0.38, -0.24), (0.38, -0.24), (-0.38, 0.24), (0.38, 0.24)]:
        mb_props.cyl(0.018, 0.018, 0.82, 8, 2.2 + lx, BASEMENT_Y + 0.42, 0.35 + lz, "Mat_ClinicSteel")

    for px, pz in [(-2.0, -3.5), (-2.0, 3.5), (6.5, -3.5)]:
        mb_int.box(0.48, FLOOR_Y - BASEMENT_Y, 0.48, px, (FLOOR_Y + BASEMENT_Y) * 0.5, pz, "Mat_ClinicConcrete", bevel=0.02, uv=0.35)
    for bx in (-3.5, 1.5, 6.5):
        mb_props.cyl(0.058, 0.058, D - 0.8, 12, bx, FLOOR_Y - 0.32, 0.0, "Mat_ClinicCopper", axis='z')

    mb_props.box(1.90, 2.25, 1.70, 12.2, BASEMENT_Y + 1.12, -7.2, "Mat_ClinicDarkMetal", bevel=0.03)
    mb_props.cyl(0.22, 0.22, 1.85, 14, 12.2, BASEMENT_Y + 2.85, -7.2, "Mat_ClinicRustIron")
    mb_props.cyl(0.14, 0.14, 0.08, 14, 12.2, BASEMENT_Y + 1.65, -6.32, "Mat_ClinicBrass", axis='z')

    for rx in (-2.0, 1.4, 4.8):
        for px, pz in [(-1.05, -0.25), (1.05, -0.25), (-1.05, 0.25), (1.05, 0.25)]:
            mb_props.box(0.05, 2.10, 0.05, rx + px, BASEMENT_Y + 1.05, -8.2 + pz, "Mat_ClinicDarkMetal")
        for sy in (0.18, 0.85, 1.52, 2.06):
            mb_props.box(2.15, 0.04, 0.56, rx, BASEMENT_Y + sy, -8.2, "Mat_ClinicSteel")
        mb_props.box(0.54, 0.30, 0.38, rx - 0.45, BASEMENT_Y + 1.02, -8.18, "Mat_ClinicDrape", bevel=0.01)
        mb_props.box(0.46, 0.26, 0.34, rx + 0.40, BASEMENT_Y + 1.68, -8.18, "Mat_ClinicRedCross", bevel=0.01)

    # Underground Small Sleeping Room (x: -14.0 .. -5.5, z: -9.0 .. -1.2)
    b_room_h = FLOOR_Y - BASEMENT_Y
    add_partition_wall('x', -5.5, -HD, -1.2, BASEMENT_Y, b_room_h, -5.0, door_w=1.32, door_h=2.15, mat="Mat_ClinicCMU")
    mb_int.box(8.5, b_room_h, 0.20, -9.75, BASEMENT_Y + b_room_h * 0.5, -1.2, "Mat_ClinicCMU", uv=0.28)
    mb_props.box(3.40, 0.025, 2.80, -9.8, BASEMENT_Y + 0.012, -5.2, "Mat_ClinicRug", uv=0.25)
    mb_props.box(2.15, 0.46, 1.28, -11.6, BASEMENT_Y + 0.23, -6.4, "Mat_ClinicSageQuilt", bevel=0.03)
    mb_props.box(0.42, 0.15, 0.84, -12.35, BASEMENT_Y + 0.52, -6.4, "Mat_ClinicWhiteSheet", bevel=0.025)
    mb_props.box(0.10, 0.92, 1.32, -12.72, BASEMENT_Y + 0.46, -6.4, "Mat_ClinicDarkWood", bevel=0.01)
    mb_props.box(0.68, 0.62, 0.68, -12.1, BASEMENT_Y + 0.31, -4.6, "Mat_ClinicWood", bevel=0.012)
    mb_props.lathe([(0.09, 0), (0.07, 0.24)], 10, -12.1, BASEMENT_Y + 0.64, -4.6, "Mat_ClinicWarmGlow", smooth=True)
    mb_props.box(1.40, 1.85, 0.54, -8.5, BASEMENT_Y + 0.92, -8.35, "Mat_ClinicDarkWood", bevel=0.01)

    # =========================================================================
    # 10. FINISH STATIC GROUPS + 5 INTERACTIVE HINGED DOORS
    # =========================================================================
    mb_ext.finish()
    mb_int.finish()
    mb_props.finish()
    mb_trans.finish()

    add_door_leaf("clinic_front_door", -2.45, FLOOR_Y, vest_z, 1.70, 2.30, 'z', "Mat_ClinicAlum", with_glass=True, push_bar=True)
    add_door_leaf("clinic_bedroom_door", 5.20, FLOOR_Y, -6.26, 1.32, 2.25, 'x', "Mat_ClinicWood", with_glass=False)
    add_door_leaf("clinic_exam_door", 5.20, FLOOR_Y, 0.14, 1.32, 2.25, 'x', "Mat_ClinicWood", with_glass=True)
    add_door_leaf("clinic_basement_door", 5.20, FLOOR_Y, 5.82, 1.36, 2.25, 'x', "Mat_ClinicDarkWood", with_glass=False)
    add_door_leaf("clinic_basement_sleep_door", -5.50, BASEMENT_Y, -5.66, 1.32, 2.15, 'x', "Mat_ClinicWood", with_glass=False)

    # Save clean scene BEFORE adding Preview_Studio
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    # =========================================================================
    # 11. PREVIEW STUDIO & RENDERS (IF REQUESTED)
    # =========================================================================
    if render_mode in ("setup", "exterior", "interior", "all"):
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
        sc.view_settings.exposure = -0.35

        world = bpy.data.worlds.new("PreviewWorld")
        sc.world = world
        world.use_nodes = True
        nt = world.node_tree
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
            sky.sun_rotation = math.radians(140.0)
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

        for lname, pos_t, energy, col_rgb in [
            ("L_Hall1", (-4.5, CEIL_Y - 0.65, -2.5), 420.0, (0.94, 0.96, 0.91)),
            ("L_Hall2", (-1.5, CEIL_Y - 0.65, 2.5), 380.0, (0.94, 0.96, 0.91)),
            ("L_Stage", (-11.2, CEIL_Y - 0.85, 0.0), 360.0, (1.0, 0.82, 0.62)),
            ("L_Exam", (9.6, CEIL_Y - 0.75, 0.8), 320.0, (0.94, 0.98, 0.96)),
            ("L_Bed", (9.6, CEIL_Y - 0.75, -5.6), 260.0, (1.0, 0.84, 0.65)),
            ("L_Base1", (2.2, FLOOR_Y - 1.35, -1.2), 380.0, (0.90, 0.96, 0.94)),
            ("L_Base2", (7.5, BASEMENT_Y + 2.5, -5.5), 260.0, (0.90, 0.96, 0.94)),
        ]:
            ld = bpy.data.lights.new(lname, 'POINT')
            ld.energy = energy
            ld.color = col_rgb
            ld.shadow_soft_size = 0.55
            lo = bpy.data.objects.new(lname, ld)
            lo.location = fl.t2b(*pos_t)
            pcol.objects.link(lo)

        mb_prev = fl.MB(pcol, "Preview_Environment", mats)
        mats.add("Mat_PreviewGround", color=srgb(0.18, 0.22, 0.14), roughness=0.94)
        mats.add("Mat_PreviewRoad", color=srgb(0.14, 0.14, 0.15), roughness=0.88)
        # Cut out terrain strictly outside the building footprint (-14.2..+14.2, -9.2..+9.2) so basement stays open!
        mb_prev.box(100.0, 0.4, 40.0, 0.0, -0.22, HD + 20.25, "Mat_PreviewGround", uv=0.1)
        mb_prev.box(100.0, 0.4, 40.0, 0.0, -0.22, -HD - 20.25, "Mat_PreviewGround", uv=0.1)
        mb_prev.box(36.0, 0.4, 18.5, -HW - 18.25, -0.22, 0.0, "Mat_PreviewGround", uv=0.1)
        mb_prev.box(36.0, 0.4, 18.5, HW + 18.25, -0.22, 0.0, "Mat_PreviewGround", uv=0.1)
        mb_prev.box(46.0, 0.04, 14.0, 4.0, 0.0, HD + 7.5, "Mat_PreviewRoad", uv=0.15)
        mb_prev.finish()

        cam_data = bpy.data.cameras.new("PreviewCam")
        cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
        pcol.objects.link(cam_obj)
        sc.camera = cam_obj

        if render_mode != "setup":
            render_clinic_previews(preview_dir=preview_dir, which=render_mode)

    if export_glb_path:
        fl.export_glb(blend_path, export_glb_path, "Clinic_Exterior_Shell")

    fl.report(blend_path, export_glb_path or blend_path)


if __name__ == "__main__":
    build_from_clinic()
