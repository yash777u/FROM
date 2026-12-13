"""
FROM Series — AAA-Quality 2-Story New England Town House Generator for Blender 5.3+
Builds ONE shared high-detail house model (`House_Exterior_Static`, `House_Interior_Props`,
`House_Transparent`, and 6 hinged `DoorLeaf_*` meshes) with neutral tintable PBR materials
so all 5 town houses share GPU geometry/textures while rendering in distinct color palettes.

Coordinate contract (glTF export_yup=True maps Blender (bx, by, bz) -> Three.js (bx, bz, -by)):
  - Front Porch faces -Y in Blender (+Z in Three.js)
  - Canonical footprint: W=12.2 (hw=6.1), D=12.6 (hd=6.3)
  - F1_Y=0.58, F2_Y=3.95, EAVE_Y=6.95, RIDGE_H=3.55, PORCH_D=2.75
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler


def build_from_town_house(
    blend_path="/home/yogesh/Videos/FROM/assets/blender/town_house.blend",
    glb_path="/home/yogesh/Videos/FROM/public/models/town_house.glb",
):
    bpy.ops.wm.read_homefile(use_empty=True)

    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0

    def make_col(name):
        col = bpy.data.collections.new(name)
        scene.collection.children.link(col)
        return col

    col_ext = make_col("House_Exterior_Col")
    col_int = make_col("House_Interior_Col")
    col_trans = make_col("House_Transparent_Col")
    col_doors = make_col("House_Doors_Col")

    # =========================================================================
    # 1. PACKED PROCEDURAL PBR TEXTURES (11 textures, neutral bases for tinting)
    # =========================================================================
    def make_packed_image(name, width, height, rgba_array):
        img = bpy.data.images.new(name=name, width=width, height=height, alpha=True)
        img.colorspace_settings.name = 'sRGB'
        img.pixels.foreach_set(rgba_array.ravel().astype(np.float32))
        img.pack()
        return img

    rng = np.random.default_rng(1997)

    # A. Neutral Lapped Clapboard Siding (1024x1024) — bright white-grey for vivid per-house tinting
    S1 = 1024
    xs1 = np.linspace(0, 1, S1, endpoint=False)[None, :]
    ys1 = np.linspace(0, 1, S1, endpoint=False)[:, None]
    plank_phase = (ys1 * 16.0) % 1.0
    # Lapped bevel shadow at bottom of each clapboard course
    lap = np.where(plank_phase < 0.14, 0.56 + 1.8 * plank_phase, 0.86 + 0.12 * plank_phase)
    wood_grain = 0.025 * np.sin(xs1 * 40.0 + np.sin(ys1 * 90.0) * 1.5)
    fine_noise = rng.uniform(-0.015, 0.015, (S1, S1)).astype(np.float32)
    clap_v = np.clip(lap + wood_grain + fine_noise, 0.45, 0.99)
    clap_arr = np.zeros((S1, S1, 4), dtype=np.float32)
    clap_arr[..., 0] = clap_v
    clap_arr[..., 1] = clap_v
    clap_arr[..., 2] = clap_v * 0.99
    clap_arr[..., 3] = 1.0
    img_clapboard = make_packed_image("tex_clapboard_neutral", S1, S1, clap_arr)

    # B. Neutral 3-Tab Architectural Shingles (1024x1024) — light neutral grey for roof tinting
    sh_arr = np.zeros((S1, S1, 4), dtype=np.float32)
    row_idx = (ys1 * 16.0).astype(np.int32)
    row_p = (ys1 * 16.0) % 1.0
    col_p = ((xs1 * 8.0) + (row_idx % 2) * 0.5) % 1.0
    tab_var = ((row_idx * 37 + (col_p * 8).astype(np.int32) * 19) % 7) * 0.022
    seam_y = row_p < 0.10
    seam_x = (col_p < 0.04) & (row_p < 0.55)
    granule = rng.uniform(-0.045, 0.045, (S1, S1)).astype(np.float32)
    sh_val = np.where(seam_y | seam_x, 0.48, 0.78 + tab_var + 0.10 * row_p) + granule
    sh_arr[..., 0] = np.clip(sh_val, 0.35, 0.98)
    sh_arr[..., 1] = np.clip(sh_val, 0.35, 0.98)
    sh_arr[..., 2] = np.clip(sh_val, 0.35, 0.98)
    sh_arr[..., 3] = 1.0
    img_shingles = make_packed_image("tex_shingles_neutral", S1, S1, sh_arr)

    # C. Neutral 1990s Pinstripe & Subtle Damask Wallpaper (512x512)
    S = 512
    xs = np.linspace(0, 1, S, endpoint=False)[None, :]
    ys = np.linspace(0, 1, S, endpoint=False)[:, None]
    stripe = np.where(((xs * 16.0) % 1.0) < 0.22, 0.87, 0.96)
    diamond = ((np.abs(((xs * 16.0) % 1.0) - 0.5) + np.abs(((ys * 12.0) % 1.0) - 0.5)) < 0.20)
    wp_v = np.where(diamond, stripe - 0.05, stripe) + rng.uniform(-0.01, 0.01, (S, S)).astype(np.float32)
    wp_arr = np.zeros((S, S, 4), dtype=np.float32)
    wp_arr[..., :3] = np.clip(wp_v[..., None], 0.70, 0.99)
    wp_arr[..., 3] = 1.0
    img_wallpaper = make_packed_image("tex_wallpaper_neutral", S, S, wp_arr)

    # D. Neutral Woven Persian/Americana Bordered Rug (512x512)
    rug_arr = np.zeros((S, S, 4), dtype=np.float32)
    dx_c = np.abs(xs - 0.5)
    dy_c = np.abs(ys - 0.5)
    m_max = np.maximum(dx_c, dy_c)
    outer_b = (m_max > 0.42) & (m_max < 0.47)
    inner_b = (m_max > 0.34) & (m_max < 0.36)
    medallion = (dx_c * 1.4 + dy_c) < 0.24
    weave = 0.03 * np.sin(xs * 220.0) * np.sin(ys * 220.0)
    r_base = np.where(outer_b | inner_b, 0.94, np.where(medallion, 0.86, 0.76)) + weave
    rug_arr[..., 0] = np.clip(r_base * 1.00, 0.4, 0.98)
    rug_arr[..., 1] = np.clip(r_base * 0.97, 0.4, 0.98)
    rug_arr[..., 2] = np.clip(r_base * 0.92, 0.4, 0.98)
    rug_arr[..., 3] = 1.0
    img_rug = make_packed_image("tex_rug_neutral", S, S, rug_arr)

    # E. Staggered Oak Hardwood Floorboards (512x512)
    wf_arr = np.zeros((S, S, 4), dtype=np.float32)
    plank_y = (ys * 12.0).astype(np.int32)
    plank_py = (ys * 12.0) % 1.0
    plank_px = ((xs * 3.0) + (plank_y % 3) * 0.33) % 1.0
    plank_tone = ((plank_y * 23 + (plank_px * 3).astype(np.int32) * 17) % 5) * 0.03
    grain_w = 0.035 * np.sin(ys * 160.0 + np.sin(xs * 18.0) * 2.5)
    seam_w = (plank_py < 0.045) | (plank_px < 0.015)
    wf_r = np.where(seam_w, 0.22, 0.48 + plank_tone + grain_w)
    wf_g = np.where(seam_w, 0.15, 0.34 + plank_tone * 0.8 + grain_w * 0.7)
    wf_b = np.where(seam_w, 0.10, 0.21 + plank_tone * 0.5 + grain_w * 0.4)
    wf_arr[..., 0] = np.clip(wf_r, 0.05, 0.9)
    wf_arr[..., 1] = np.clip(wf_g, 0.05, 0.9)
    wf_arr[..., 2] = np.clip(wf_b, 0.05, 0.9)
    wf_arr[..., 3] = 1.0
    img_wood_floor = make_packed_image("tex_wood_floor", S, S, wf_arr)

    # F. Weathered Porch Deck Planks (512x512)
    pw_arr = np.zeros((S, S, 4), dtype=np.float32)
    p_y = (ys * 14.0) % 1.0
    p_idx = (ys * 14.0).astype(np.int32)
    p_seam = p_y < 0.07
    p_var = ((p_idx * 13) % 4) * 0.02 + rng.uniform(-0.02, 0.02, (S, S)).astype(np.float32)
    pw_v = np.where(p_seam, 0.16, 0.36 + p_var)
    pw_arr[..., 0] = np.clip(pw_v * 1.02, 0.08, 0.75)
    pw_arr[..., 1] = np.clip(pw_v * 0.97, 0.08, 0.75)
    pw_arr[..., 2] = np.clip(pw_v * 0.88, 0.08, 0.75)
    pw_arr[..., 3] = 1.0
    img_porch_wood = make_packed_image("tex_porch_wood", S, S, pw_arr)

    # G. Kitchen Retro Linoleum Tiles (512x512)
    kl_arr = np.zeros((S, S, 4), dtype=np.float32)
    kx = (xs * 8.0).astype(np.int32)
    ky = (ys * 8.0).astype(np.int32)
    k_alt = ((kx + ky) % 2) == 0
    k_grout = ((xs * 8.0) % 1.0 < 0.03) | ((ys * 8.0) % 1.0 < 0.03)
    kl_r = np.where(k_grout, 0.48, np.where(k_alt, 0.82, 0.71)) + rng.uniform(-0.015, 0.015, (S, S))
    kl_g = np.where(k_grout, 0.45, np.where(k_alt, 0.79, 0.69)) + rng.uniform(-0.015, 0.015, (S, S))
    kl_b = np.where(k_grout, 0.39, np.where(k_alt, 0.70, 0.60)) + rng.uniform(-0.015, 0.015, (S, S))
    kl_arr[..., 0] = np.clip(kl_r, 0.1, 0.95)
    kl_arr[..., 1] = np.clip(kl_g, 0.1, 0.95)
    kl_arr[..., 2] = np.clip(kl_b, 0.1, 0.95)
    kl_arr[..., 3] = 1.0
    img_kitchen_lino = make_packed_image("tex_kitchen_lino", S, S, kl_arr)

    # H. Ceramic Bathroom Tile (512x512)
    bt_arr = np.zeros((S, S, 4), dtype=np.float32)
    bx_t = (xs * 10.0) % 1.0
    by_t = (ys * 10.0) % 1.0
    b_alt = (((xs * 10.0).astype(np.int32) + (ys * 10.0).astype(np.int32)) % 2) == 0
    b_grout = (bx_t < 0.045) | (by_t < 0.045)
    bt_r = np.where(b_grout, 0.56, np.where(b_alt, 0.82, 0.73))
    bt_g = np.where(b_grout, 0.60, np.where(b_alt, 0.87, 0.80))
    bt_b = np.where(b_grout, 0.61, np.where(b_alt, 0.88, 0.82))
    bt_arr[..., 0], bt_arr[..., 1], bt_arr[..., 2], bt_arr[..., 3] = bt_r, bt_g, bt_b, 1.0
    img_bath_tile = make_packed_image("tex_bath_tile", S, S, bt_arr)

    # I. Running-Bond Chimney Brick (512x512)
    br_arr = np.zeros((S, S, 4), dtype=np.float32)
    b_row = (ys * 14.0).astype(np.int32)
    b_ry = (ys * 14.0) % 1.0
    b_rx = ((xs * 6.0) + (b_row % 2) * 0.5) % 1.0
    mortar = (b_ry < 0.12) | (b_rx < 0.05)
    b_var = ((b_row * 17 + (b_rx * 6).astype(np.int32) * 29) % 5) * 0.035 + rng.uniform(-0.025, 0.025, (S, S))
    br_arr[..., 0] = np.clip(np.where(mortar, 0.56, 0.45 + b_var), 0.1, 0.85)
    br_arr[..., 1] = np.clip(np.where(mortar, 0.54, 0.22 + b_var * 0.5), 0.1, 0.85)
    br_arr[..., 2] = np.clip(np.where(mortar, 0.49, 0.17 + b_var * 0.4), 0.1, 0.85)
    br_arr[..., 3] = 1.0
    img_brick = make_packed_image("tex_brick", S, S, br_arr)

    # J. Foundation Fieldstone / Concrete Block (512x512)
    fn_arr = np.zeros((S, S, 4), dtype=np.float32)
    f_row = (ys * 8.0).astype(np.int32)
    f_ry = (ys * 8.0) % 1.0
    f_rx = ((xs * 4.0) + (f_row % 2) * 0.5) % 1.0
    f_seam = (f_ry < 0.06) | (f_rx < 0.03)
    f_var = ((f_row * 11 + (f_rx * 4).astype(np.int32) * 19) % 4) * 0.03 + rng.normal(0.0, 0.025, (S, S))
    fn_v = np.where(f_seam, 0.25, 0.38 + f_var)
    fn_arr[..., 0] = np.clip(fn_v * 1.02, 0.12, 0.72)
    fn_arr[..., 1] = np.clip(fn_v * 1.01, 0.12, 0.72)
    fn_arr[..., 2] = np.clip(fn_v * 0.96, 0.12, 0.72)
    fn_arr[..., 3] = 1.0
    img_foundation = make_packed_image("tex_foundation_stone", S, S, fn_arr)

    # K. Landscape Painting (256x256)
    PS = 256
    pxs = np.linspace(0, 1, PS)[None, :]
    pys = np.linspace(0, 1, PS)[:, None]
    pa_arr = np.zeros((PS, PS, 4), dtype=np.float32)
    # Twilight sky gradient
    pa_arr[..., 0] = 0.25 + 0.45 * (1.0 - pys)
    pa_arr[..., 1] = 0.28 + 0.30 * (1.0 - pys)
    pa_arr[..., 2] = 0.36 + 0.18 * pys
    # Distant pine mountain silhouette
    hill = 0.36 + 0.08 * np.sin(pxs * 8.0) + 0.03 * np.sin(pxs * 34.0)
    in_hill = pys < hill
    pa_arr[in_hill, 0] = 0.10
    pa_arr[in_hill, 1] = 0.16
    pa_arr[in_hill, 2] = 0.12
    # Reflection lake band
    in_lake = (pys < 0.20)[:, 0]
    pa_arr[in_lake, 0] = 0.16
    pa_arr[in_lake, 1] = 0.24
    pa_arr[in_lake, 2] = 0.28
    pa_arr[..., 3] = 1.0
    img_painting = make_packed_image("tex_painting_landscape", PS, PS, pa_arr)

    # =========================================================================
    # 2. SHARED & PER-HOUSE TINTABLE MATERIALS
    # =========================================================================
    def make_mat(name, base_color=(0.85, 0.85, 0.85, 1.0), metallic=0.0, roughness=0.5,
                 emission_color=(0.0, 0.0, 0.0, 1.0), emission_strength=0.0,
                 alpha=1.0, image=None, double_sided=False):
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        mat.use_backface_culling = not double_sided
        nodes = mat.node_tree.nodes
        links = mat.node_tree.links
        bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Base Color"].default_value = base_color
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Alpha"].default_value = alpha
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission_color
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        if image is not None:
            tex = nodes.new("ShaderNodeTexImage")
            tex.image = image
            tex.location = (-340, 200)
            links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        return mat

    MATS = {
        # Per-house tintable materials (neutral white/light-grey base)
        "Mat_HouseSiding": make_mat("Mat_HouseSiding", roughness=0.86, image=img_clapboard),
        "Mat_HouseRoof": make_mat("Mat_HouseRoof", roughness=0.90, image=img_shingles),
        "Mat_HouseShutter": make_mat("Mat_HouseShutter", (0.88, 0.88, 0.88, 1.0), roughness=0.82),
        "Mat_HouseWallpaper": make_mat("Mat_HouseWallpaper", roughness=0.88,
                                       emission_color=(0.37, 0.25, 0.12, 1.0), emission_strength=0.0, image=img_wallpaper),
        "Mat_HouseSofa": make_mat("Mat_HouseSofa", (0.88, 0.88, 0.86, 1.0), roughness=0.92),
        "Mat_HouseRug": make_mat("Mat_HouseRug", roughness=0.94, image=img_rug),
        "Mat_HouseBedMaster": make_mat("Mat_HouseBedMaster", (0.90, 0.90, 0.88, 1.0), roughness=0.88),
        "Mat_HouseBedKids": make_mat("Mat_HouseBedKids", (0.90, 0.90, 0.88, 1.0), roughness=0.88),
        "Mat_Ceiling": make_mat("Mat_Ceiling", (0.92, 0.90, 0.86, 1.0), roughness=0.92,
                                emission_color=(0.42, 0.29, 0.13, 1.0), emission_strength=0.0),
        "Mat_LampShade": make_mat("Mat_LampShade", (0.96, 0.89, 0.74, 1.0), roughness=0.65,
                                  emission_color=(1.0, 0.77, 0.44, 1.0), emission_strength=0.28),
        "Mat_Glass": make_mat("Mat_Glass", (0.58, 0.69, 0.75, 1.0), metallic=0.18, roughness=0.10,
                              emission_color=(1.0, 0.70, 0.32, 1.0), emission_strength=0.0,
                              alpha=0.30, double_sided=True),

        # Shared architectural & interior materials
        "Mat_TrimWhite": make_mat("Mat_TrimWhite", (0.91, 0.90, 0.86, 1.0), roughness=0.72),
        "Mat_DoorWhite": make_mat("Mat_DoorWhite", (0.86, 0.85, 0.80, 1.0), roughness=0.78),
        "Mat_Foundation": make_mat("Mat_Foundation", roughness=0.94, image=img_foundation),
        "Mat_PorchWood": make_mat("Mat_PorchWood", roughness=0.90, image=img_porch_wood),
        "Mat_Brick": make_mat("Mat_Brick", roughness=0.90, image=img_brick),
        "Mat_Terracotta": make_mat("Mat_Terracotta", (0.62, 0.32, 0.22, 1.0), roughness=0.85),
        "Mat_WoodFloor": make_mat("Mat_WoodFloor", roughness=0.74, image=img_wood_floor),
        "Mat_KitchenFloor": make_mat("Mat_KitchenFloor", roughness=0.58, image=img_kitchen_lino),
        "Mat_BathTile": make_mat("Mat_BathTile", roughness=0.45, image=img_bath_tile),
        "Mat_OakWood": make_mat("Mat_OakWood", (0.52, 0.35, 0.21, 1.0), roughness=0.68),
        "Mat_LightOak": make_mat("Mat_LightOak", (0.70, 0.52, 0.33, 1.0), roughness=0.66),
        "Mat_DarkWood": make_mat("Mat_DarkWood", (0.28, 0.20, 0.14, 1.0), roughness=0.74),
        "Mat_Chrome": make_mat("Mat_Chrome", (0.80, 0.83, 0.85, 1.0), metallic=0.72, roughness=0.22),
        "Mat_Brass": make_mat("Mat_Brass", (0.76, 0.60, 0.28, 1.0), metallic=0.70, roughness=0.28),
        "Mat_DarkMetal": make_mat("Mat_DarkMetal", (0.15, 0.17, 0.19, 1.0), metallic=0.55, roughness=0.46),
        "Mat_Copper": make_mat("Mat_Copper", (0.74, 0.42, 0.24, 1.0), metallic=0.68, roughness=0.28),
        "Mat_ApplianceWhite": make_mat("Mat_ApplianceWhite", (0.91, 0.89, 0.85, 1.0), roughness=0.34),
        "Mat_Porcelain": make_mat("Mat_Porcelain", (0.94, 0.94, 0.91, 1.0), roughness=0.20),
        "Mat_Mirror": make_mat("Mat_Mirror", (0.72, 0.80, 0.84, 1.0), metallic=0.72, roughness=0.14),
        "Mat_BeigePlastic": make_mat("Mat_BeigePlastic", (0.82, 0.78, 0.69, 1.0), roughness=0.54),
        "Mat_CRTScreen": make_mat("Mat_CRTScreen", (0.10, 0.13, 0.15, 1.0), metallic=0.15, roughness=0.14),
        "Mat_PillowWhite": make_mat("Mat_PillowWhite", (0.93, 0.91, 0.87, 1.0), roughness=0.90),
        "Mat_Foliage": make_mat("Mat_Foliage", (0.22, 0.36, 0.18, 1.0), roughness=0.88),
        "Mat_FlowerRed": make_mat("Mat_FlowerRed", (0.74, 0.24, 0.21, 1.0), roughness=0.82),
        "Mat_FlowerYellow": make_mat("Mat_FlowerYellow", (0.86, 0.68, 0.22, 1.0), roughness=0.82),
        "Mat_Soil": make_mat("Mat_Soil", (0.21, 0.16, 0.12, 1.0), roughness=0.98),
        "Mat_Painting": make_mat("Mat_Painting", roughness=0.52, image=img_painting),
        "Mat_BookRed": make_mat("Mat_BookRed", (0.58, 0.18, 0.16, 1.0), roughness=0.78),
        "Mat_BookBlue": make_mat("Mat_BookBlue", (0.18, 0.32, 0.52, 1.0), roughness=0.78),
        "Mat_BookGreen": make_mat("Mat_BookGreen", (0.20, 0.42, 0.28, 1.0), roughness=0.78),
        "Mat_TowelTeal": make_mat("Mat_TowelTeal", (0.26, 0.48, 0.48, 1.0), roughness=0.92),
    }

    # =========================================================================
    # 3. BMESH BUILDER (Bevel-safe + Lathe profiles + Box/Planar UVs)
    # =========================================================================
    class HouseMeshBuilder:
        def __init__(self, col, name, origin=(0, 0, 0)):
            self.col = col
            self.name = name
            self.origin = Vector(origin)
            self.bm = bmesh.new()
            self.uv_layer = self.bm.loops.layers.uv.new("UVMap")
            self.mat_map = {}
            self.mats = []
            self.open_quads = []

        def _mat_idx(self, mat_name):
            if mat_name not in self.mat_map:
                self.mat_map[mat_name] = len(self.mats)
                self.mats.append(MATS[mat_name])
            return self.mat_map[mat_name]

        def _apply_box_uv(self, faces, scale=1.0, offset=(0.0, 0.0)):
            uv = self.uv_layer
            for f in faces:
                n = f.normal
                ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
                for l in f.loops:
                    p = l.vert.co + self.origin
                    if az >= ax and az >= ay:
                        u, v = p.x, p.y
                    elif ax >= ay and ax >= az:
                        u, v = p.y, p.z
                    else:
                        u, v = p.x, p.z
                    l[uv].uv = (u * scale + offset[0], v * scale + offset[1])

        def add_box(self, sx, sy, sz, cx, cy, cz, mat_name, bevel=0.0, rot=(0, 0, 0), uv_scale=0.35):
            mid = self._mat_idx(mat_name)
            mat_rot = Euler(rot, 'XYZ').to_matrix().to_4x4() if rot != (0, 0, 0) else Matrix.Identity(4)
            loc = Matrix.Translation(Vector((cx, cy, cz)) - self.origin)
            scl = Matrix.Diagonal((sx, sy, sz, 1.0))
            res = bmesh.ops.create_cube(self.bm, size=1.0)
            verts = res['verts']
            faces = list({f for v in verts for f in v.link_faces})
            for f in faces:
                f.material_index = mid
            bmesh.ops.transform(self.bm, matrix=scl, verts=verts)
            if bevel > 0.0:
                edges = list({e for v in verts for e in v.link_edges})
                b_res = bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
                verts = [v for v in b_res['verts'] if v.is_valid]
                faces = list({f for v in verts for f in v.link_faces if f.is_valid})
            bmesh.ops.transform(self.bm, matrix=loc @ mat_rot, verts=verts)
            for f in faces:
                f.material_index = mid
                f.normal_update()
            self._apply_box_uv(faces, scale=uv_scale)
            return faces

        def add_cyl(self, r1, r2, depth, segs, cx, cy, cz, mat_name, rot=(0, 0, 0), uv_scale=0.5, smooth=True):
            mid = self._mat_idx(mat_name)
            mat_rot = Euler(rot, 'XYZ').to_matrix().to_4x4() if rot != (0, 0, 0) else Matrix.Identity(4)
            loc = Matrix.Translation(Vector((cx, cy, cz)) - self.origin)
            res = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
            verts = res['verts']
            bmesh.ops.transform(self.bm, matrix=loc @ mat_rot, verts=verts)
            faces = list({f for v in verts for f in v.link_faces})
            for f in faces:
                f.material_index = mid
                f.smooth = smooth
                f.normal_update()
            self._apply_box_uv(faces, scale=uv_scale)
            return faces

        def add_sphere(self, r, u_segs, v_segs, cx, cy, cz, mat_name, scale=(1, 1, 1), hemi=False):
            mid = self._mat_idx(mat_name)
            res = bmesh.ops.create_uvsphere(self.bm, u_segments=u_segs, v_segments=v_segs, radius=r)
            verts = res['verts']
            if hemi:
                del_verts = [v for v in verts if v.co.z < -1e-4]
                if del_verts:
                    bmesh.ops.delete(self.bm, geom=del_verts, context='VERTS')
                    verts = [v for v in verts if v.is_valid]
            scl = Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
            loc = Matrix.Translation(Vector((cx, cy, cz)) - self.origin)
            bmesh.ops.transform(self.bm, matrix=loc @ scl, verts=verts)
            faces = list({f for v in verts for f in v.link_faces})
            for f in faces:
                f.material_index = mid
                f.smooth = True
                f.normal_update()
            self._apply_box_uv(faces, scale=0.5)
            return faces

        def add_lathe(self, profile_rz, segs, cx, cy, cz, mat_name, smooth=True):
            """Revolve a list of (radius, z_local) points around Z at (cx, cy, cz)."""
            mid = self._mat_idx(mat_name)
            rings = []
            for r, zl in profile_rz:
                if r <= 1e-4:
                    v_center = self.bm.verts.new(Vector((cx, cy, cz + zl)) - self.origin)
                    rings.append([v_center])
                else:
                    ring = []
                    for i in range(segs):
                        a = (i / segs) * math.pi * 2.0
                        ring.append(self.bm.verts.new(Vector((cx + r * math.cos(a), cy + r * math.sin(a), cz + zl)) - self.origin))
                    rings.append(ring)
            new_faces = []
            for i in range(len(rings) - 1):
                r0, r1 = rings[i], rings[i + 1]
                if len(r0) == 1 and len(r1) > 1:
                    c = r0[0]
                    for j in range(segs):
                        new_faces.append(self.bm.faces.new((c, r1[j], r1[(j + 1) % segs])))
                elif len(r0) > 1 and len(r1) == 1:
                    c = r1[0]
                    for j in range(segs):
                        new_faces.append(self.bm.faces.new((r0[j], c, r0[(j + 1) % segs])))
                elif len(r0) > 1 and len(r1) > 1:
                    for j in range(segs):
                        jn = (j + 1) % segs
                        new_faces.append(self.bm.faces.new((r0[j], r0[jn], r1[jn], r1[j])))
            for f in new_faces:
                f.material_index = mid
                f.smooth = smooth
                f.normal_update()
            self._apply_box_uv(new_faces, scale=0.5)
            return new_faces

        def add_quad_uv(self, p0, p1, p2, p3, mat_name, u0=0.0, u1=1.0, v0=0.0, v1=1.0):
            mid = self._mat_idx(mat_name)
            verts = [self.bm.verts.new(Vector(p) - self.origin) for p in (p0, p1, p2, p3)]
            f = self.bm.faces.new(verts)
            f.material_index = mid
            f.normal_update()
            desired_n = f.normal.copy()
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for l, uv_co in zip(f.loops, uvs):
                l[self.uv_layer].uv = uv_co
            self.open_quads.append((f, desired_n))
            return f

        def add_box_uv_face(self, sx, sy, sz, cx, cy, cz, mat_name, face_axis='-y', uv_mat=None):
            """Helper to place a box and optionally apply a full 0..1 planar UV face (e.g. rug, painting)."""
            faces = self.add_box(sx, sy, sz, cx, cy, cz, mat_name, bevel=0.008)
            if uv_mat is not None:
                mid = self._mat_idx(uv_mat)
                uv = self.uv_layer
                for f in faces:
                    n = f.normal
                    if face_axis == '+z' and n.z > 0.8:
                        f.material_index = mid
                        for l in f.loops:
                            p = l.vert.co + self.origin
                            l[uv].uv = ((p.x - (cx - sx * 0.5)) / sx, (p.y - (cy - sy * 0.5)) / sy)
                    elif face_axis == '-y' and n.y < -0.8:
                        f.material_index = mid
                        for l in f.loops:
                            p = l.vert.co + self.origin
                            l[uv].uv = ((p.x - (cx - sx * 0.5)) / sx, (p.z - (cz - sz * 0.5)) / sz)
                    elif face_axis == '+y' and n.y > 0.8:
                        f.material_index = mid
                        for l in f.loops:
                            p = l.vert.co + self.origin
                            l[uv].uv = (1.0 - (p.x - (cx - sx * 0.5)) / sx, (p.z - (cz - sz * 0.5)) / sz)
                    elif face_axis == '-x' and n.x < -0.8:
                        f.material_index = mid
                        for l in f.loops:
                            p = l.vert.co + self.origin
                            l[uv].uv = (1.0 - (p.y - (cy - sy * 0.5)) / sy, (p.z - (cz - sz * 0.5)) / sz)
                    elif face_axis == '+x' and n.x > 0.8:
                        f.material_index = mid
                        for l in f.loops:
                            p = l.vert.co + self.origin
                            l[uv].uv = ((p.y - (cy - sy * 0.5)) / sy, (p.z - (cz - sz * 0.5)) / sz)
            return faces

        def add_pipe(self, pts, radius, segs, mat_name):
            mid = self._mat_idx(mat_name)
            for i in range(len(pts) - 1):
                a, b = Vector(pts[i]), Vector(pts[i + 1])
                d = b - a
                length = d.length
                if length < 1e-4:
                    continue
                midp = (a + b) * 0.5
                quat = Vector((0, 0, 1)).rotation_difference(d.normalized())
                res = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=length)
                verts = res['verts']
                loc = Matrix.Translation(midp - self.origin)
                bmesh.ops.transform(self.bm, matrix=loc @ quat.to_matrix().to_4x4(), verts=verts)
                for f in {f for v in verts for f in v.link_faces}:
                    f.material_index = mid
                    f.smooth = True
                    f.normal_update()

        def add_gable_prism(self, half_w, thickness, ridge_h, cy, bz, mat_name, uv_scale=0.35):
            mid = self._mat_idx(mat_name)
            ht = thickness * 0.5
            pts_f = [(-half_w, cy - ht, bz), (half_w, cy - ht, bz), (0.0, cy - ht, bz + ridge_h)]
            pts_b = [(-half_w, cy + ht, bz), (half_w, cy + ht, bz), (0.0, cy + ht, bz + ridge_h)]
            vf = [self.bm.verts.new(Vector(p) - self.origin) for p in pts_f]
            vb = [self.bm.verts.new(Vector(p) - self.origin) for p in pts_b]
            faces = [
                self.bm.faces.new((vf[0], vf[1], vf[2])),
                self.bm.faces.new((vb[2], vb[1], vb[0])),
                self.bm.faces.new((vf[0], vb[0], vb[1], vf[1])),
                self.bm.faces.new((vf[1], vb[1], vb[2], vf[2])),
                self.bm.faces.new((vf[2], vb[2], vb[0], vf[0])),
            ]
            for f in faces:
                f.material_index = mid
                f.normal_update()
            self._apply_box_uv(faces, scale=uv_scale)
            return faces

        def finish(self):
            open_set = {f for f, _ in self.open_quads}
            solid_faces = [f for f in self.bm.faces if f not in open_set]
            if solid_faces:
                bmesh.ops.recalc_face_normals(self.bm, faces=solid_faces)
            for f, desired_n in self.open_quads:
                if f.is_valid:
                    f.normal_update()
                    if f.normal.dot(desired_n) < 0:
                        f.normal_flip()
            mesh = bpy.data.meshes.new(self.name)
            for m in self.mats:
                mesh.materials.append(m)
            self.bm.to_mesh(mesh)
            self.bm.free()
            mesh.validate()
            obj = bpy.data.objects.new(self.name, mesh)
            obj.location = self.origin
            self.col.objects.link(obj)
            return obj

    # =========================================================================
    # 4. CANONICAL CONSTANTS (matching townHouses.js coordinate contract)
    # =========================================================================
    W, D = 12.2, 12.6
    hw, hd = W * 0.5, D * 0.5  # 6.1, 6.3
    F1_Y = 0.58
    F2_Y = 3.95
    EAVE_Y = 6.95
    RIDGE_H = 3.55
    PORCH_D = 2.75
    DOOR_X = -1.65
    STAIR_X_MAX = -hw + 1.96  # -4.14
    DIV_X = -0.2
    WALL_T = 0.26

    ext = HouseMeshBuilder(col_ext, "House_Exterior_Static")
    ipr = HouseMeshBuilder(col_int, "House_Interior_Props")
    trs = HouseMeshBuilder(col_trans, "House_Transparent")

    # =========================================================================
    # 5. FOUNDATION, FLOOR SLABS, CEILINGS & COVERED FRONT PORCH
    # =========================================================================
    # Stone foundation plinth + beveled water-table stone ledge + iron crawlspace vents
    ext.add_box(W + 0.44, D + 0.44, 1.35, 0, 0, -0.11, "Mat_Foundation", bevel=0.025, uv_scale=0.45)
    ext.add_box(W + 0.52, D + 0.52, 0.08, 0, 0, F1_Y - 0.04, "Mat_TrimWhite", bevel=0.01)
    for vx in (-3.8, 0.2, 3.8):
        ext.add_box(0.46, 0.05, 0.22, vx, hd + 0.23, 0.24, "Mat_DarkMetal", bevel=0.006)
        ext.add_box(0.05, 0.46, 0.22, hw + 0.23, vx * 0.8, 0.24, "Mat_DarkMetal", bevel=0.006)
        ext.add_box(0.05, 0.46, 0.22, -hw - 0.23, vx * 0.8, 0.24, "Mat_DarkMetal", bevel=0.006)

    # 1st Floor: Oak hardwood + Kitchen linoleum strip (top at F1_Y = 0.58)
    ext.add_box(W - 0.12, D - 0.12, 0.14, 0, 0, F1_Y - 0.07, "Mat_WoodFloor", uv_scale=0.45)
    ext.add_box(hw - DIV_X, hd - 0.2, 0.02, (DIV_X + hw) * 0.5, hd * 0.5 + 0.1, F1_Y + 0.01, "Mat_KitchenFloor", uv_scale=0.55)

    # 2nd Floor slab split cleanly around West stairwell cutout (bx: [-6.1, -4.14], by: [-2.55, +2.35])
    right_slab_w = hw - STAIR_X_MAX
    right_slab_cx = STAIR_X_MAX + right_slab_w * 0.5
    ext.add_box(right_slab_w, D - 0.12, 0.18, right_slab_cx, 0, F2_Y - 0.09, "Mat_WoodFloor", uv_scale=0.45)
    ext.add_box(right_slab_w, D - 0.14, 0.03, right_slab_cx, 0, F2_Y - 0.195, "Mat_Ceiling")

    rear_land_w = STAIR_X_MAX + hw - 0.1
    rear_land_cx = -hw + 0.05 + rear_land_w * 0.5
    rear_land_d = hd - 2.35
    ext.add_box(rear_land_w, rear_land_d, 0.18, rear_land_cx, hd - rear_land_d * 0.5, F2_Y - 0.09, "Mat_WoodFloor", uv_scale=0.45)
    ext.add_box(rear_land_w, rear_land_d, 0.03, rear_land_cx, hd - rear_land_d * 0.5, F2_Y - 0.195, "Mat_Ceiling")

    front_bath_d = hd - 2.55
    front_slab_cy = -(2.55 + front_bath_d * 0.5)
    bath_w = -2.35 - (-hw + 0.08)
    bath_cx = -hw + 0.08 + bath_w * 0.5
    ext.add_box(bath_w, front_bath_d, 0.18, bath_cx, front_slab_cy, F2_Y - 0.09, "Mat_BathTile", uv_scale=0.65)
    ext.add_box(bath_w, front_bath_d, 0.03, bath_cx, front_slab_cy, F2_Y - 0.195, "Mat_Ceiling")

    if STAIR_X_MAX > -2.35:
        hall_front_w = STAIR_X_MAX - -2.35
        hall_front_cx = -2.35 + hall_front_w * 0.5
        ext.add_box(hall_front_w, front_bath_d, 0.18, hall_front_cx, front_slab_cy, F2_Y - 0.09, "Mat_WoodFloor", uv_scale=0.45)
        ext.add_box(hall_front_w, front_bath_d, 0.03, hall_front_cx, front_slab_cy, F2_Y - 0.195, "Mat_Ceiling")

    # 2nd Floor Ceiling
    ext.add_box(W - 0.1, D - 0.1, 0.16, 0, 0, EAVE_Y + 0.02, "Mat_Ceiling")

    # --- Full-Width Covered Front Porch (-Y, Three.js +Z) ---
    porch_cy = -(hd + PORCH_D * 0.5)
    porch_edge_y = -(hd + PORCH_D - 0.12)
    ext.add_box(W + 0.34, PORCH_D + 0.22, 0.85, 0, porch_cy, 0.10, "Mat_Foundation", uv_scale=0.45)
    ext.add_box(W + 0.38, PORCH_D + 0.26, 0.14, 0, porch_cy, F1_Y - 0.06, "Mat_PorchWood", bevel=0.01, uv_scale=0.48)

    # Porch lattice skirting posts
    lx = -hw
    while lx <= hw + 0.01:
        if abs(lx - DOOR_X) >= 0.9:
            ext.add_box(0.055, 0.045, 0.50, lx, -(hd + PORCH_D + 0.12), 0.26, "Mat_TrimWhite")
        lx += 0.45

    # Sloped Shingled Porch Roof + Exposed Rafter Tails + White Fascia & Gutter
    porch_roof_cy = porch_cy - 0.12
    ext.add_box(W + 0.56, PORCH_D + 0.58, 0.14, 0, porch_roof_cy, F2_Y - 0.12, "Mat_HouseRoof", bevel=0.01, rot=(-0.17, 0, 0), uv_scale=0.35)
    ext.add_box(W + 0.60, 0.12, 0.20, 0, -(hd + PORCH_D + 0.32), F2_Y - 0.37, "Mat_TrimWhite", bevel=0.01)
    ext.add_box(W + 0.64, 0.11, 0.09, 0, -(hd + PORCH_D + 0.42), F2_Y - 0.39, "Mat_TrimWhite", bevel=0.015)
    rx = -hw + 0.25
    while rx <= hw - 0.24:
        ext.add_box(0.07, PORCH_D + 0.16, 0.10, rx, porch_cy, F2_Y - 0.28, "Mat_TrimWhite")
        rx += 0.85

    # 4 Turned Classical Porch Columns (sculpted lathe shafts + plinths + Doric capitals!)
    col_h = F2_Y - F1_Y - 0.34
    col_profile = [
        (0.11, 0.0), (0.11, 0.10), (0.09, 0.13), (0.078, 0.18),
        (0.088, 0.21), (0.076, 0.26), (0.068, col_h - 0.22),
        (0.082, col_h - 0.16), (0.072, col_h - 0.12), (0.095, col_h - 0.06), (0.11, col_h),
    ]
    for px in (-hw + 0.18, -2.5, -0.8, hw - 0.18):
        ext.add_box(0.26, 0.26, 0.12, px, porch_edge_y, F1_Y + 0.06, "Mat_TrimWhite", bevel=0.01)
        ext.add_lathe(col_profile, 12, px, porch_edge_y, F1_Y + 0.10, "Mat_TrimWhite")
        ext.add_box(0.26, 0.26, 0.12, px, porch_edge_y, F2_Y - 0.38, "Mat_TrimWhite", bevel=0.01)

    # Molded Porch Balustrade Railings with Turned Balusters
    def add_picket_rail(x1, y1, x2, y2):
        length = math.hypot(x2 - x1, y2 - y1)
        mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
        ang = math.atan2(y2 - y1, x2 - x1)
        ext.add_box(length, 0.10, 0.07, mx, my, F1_Y + 0.90, "Mat_TrimWhite", bevel=0.01, rot=(0, 0, ang))
        ext.add_box(length, 0.08, 0.06, mx, my, F1_Y + 0.12, "Mat_TrimWhite", bevel=0.008, rot=(0, 0, ang))
        count = max(2, int(length / 0.18))
        for i in range(1, count):
            t = i / count
            bx = x1 + (x2 - x1) * t
            by = y1 + (y2 - y1) * t
            ext.add_box(0.036, 0.036, 0.76, bx, by, F1_Y + 0.51, "Mat_TrimWhite", bevel=0.004)

    add_picket_rail(-hw + 0.18, porch_edge_y, -2.5, porch_edge_y)
    add_picket_rail(-0.8, porch_edge_y, hw - 0.18, porch_edge_y)
    add_picket_rail(-hw + 0.18, -hd - 0.05, -hw + 0.18, porch_edge_y)
    add_picket_rail(hw - 0.18, -hd - 0.05, hw - 0.18, porch_edge_y)

    # Front Porch Steps + Handrails + Welcome Mat + Carriage Lantern + Mailbox
    for s in range(3):
        sz = F1_Y - (s + 1) * (F1_Y / 3.0)
        sy = -(hd + PORCH_D + 0.22 + s * 0.36)
        ext.add_box(1.86, 0.40, 0.16, DOOR_X, sy, sz + 0.06, "Mat_PorchWood", bevel=0.01)
    for sx_r in (DOOR_X - 0.88, DOOR_X + 0.88):
        ext.add_box(0.06, 0.06, 0.85, sx_r, -(hd + PORCH_D + 1.02), 0.45, "Mat_TrimWhite")
        ext.add_pipe([(sx_r, -(hd + PORCH_D + 1.02), 0.86), (sx_r, porch_edge_y, F1_Y + 0.90)], 0.025, 8, "Mat_TrimWhite")

    ext.add_box(0.95, 0.58, 0.03, DOOR_X, -(hd + 0.52), F1_Y + 0.02, "Mat_DarkWood", bevel=0.006)
    # Carriage Wall Lantern beside front door
    lx_l, ly_l, lz_l = DOOR_X + 0.95, -(hd + 0.18), F1_Y + 2.25
    ext.add_box(0.12, 0.04, 0.24, lx_l, -(hd + 0.14), lz_l, "Mat_DarkMetal", bevel=0.006)
    ext.add_box(0.22, 0.22, 0.05, lx_l, ly_l, lz_l + 0.14, "Mat_DarkMetal", bevel=0.008)
    ext.add_box(0.14, 0.14, 0.18, lx_l, ly_l, lz_l, "Mat_LampShade")
    ext.add_box(0.16, 0.16, 0.04, lx_l, ly_l, lz_l - 0.11, "Mat_DarkMetal")
    # Wall Mailbox left of front door
    ext.add_box(0.32, 0.12, 0.22, DOOR_X - 0.92, -(hd + 0.18), F1_Y + 1.38, "Mat_DarkMetal", bevel=0.01)

    # Porch Rocking Chair + Side Table + Coffee Mug on East end of porch
    rc_x, rc_y = hw - 1.25, porch_cy + 0.25
    ext.add_box(0.62, 0.58, 0.07, rc_x, rc_y, F1_Y + 0.44, "Mat_TrimWhite", bevel=0.012)
    ext.add_box(0.60, 0.07, 0.66, rc_x, rc_y + 0.25, F1_Y + 0.78, "Mat_TrimWhite", bevel=0.012, rot=(0.12, 0, 0))
    for rx_o in (-0.28, 0.28):
        ext.add_box(0.05, 0.66, 0.05, rc_x + rx_o, rc_y - 0.02, F1_Y + 0.68, "Mat_TrimWhite", bevel=0.006)
        ext.add_box(0.05, 0.86, 0.05, rc_x + rx_o, rc_y, F1_Y + 0.04, "Mat_TrimWhite", bevel=0.008)
        for ry_o in (-0.24, 0.24):
            ext.add_cyl(0.024, 0.024, 0.42, 8, rc_x + rx_o, rc_y + ry_o, F1_Y + 0.24, "Mat_TrimWhite")
    ext.add_cyl(0.24, 0.24, 0.04, 14, rc_x - 0.72, rc_y + 0.08, F1_Y + 0.52, "Mat_TrimWhite")
    ext.add_cyl(0.04, 0.05, 0.50, 10, rc_x - 0.72, rc_y + 0.08, F1_Y + 0.26, "Mat_TrimWhite")
    ext.add_cyl(0.042, 0.038, 0.09, 10, rc_x - 0.72, rc_y + 0.08, F1_Y + 0.585, "Mat_Porcelain")

    # Foundation Shrubbery flanking porch steps
    for sx_b in (-3.1, -0.3, 1.8, 4.4):
        by_b = -(hd + PORCH_D + 0.48)
        for dx, dy, dz, r in [(0, 0, 0.22, 0.28), (-0.22, 0.08, 0.14, 0.22), (0.22, -0.06, 0.15, 0.21), (0.04, 0.05, 0.36, 0.18)]:
            ext.add_sphere(r, 7, 5, sx_b + dx, by_b + dy, dz, "Mat_Foliage", scale=(1.15, 0.95, 0.88))

    # Back Stoop & Steps (+Y, Three.js -Z) + Gooseneck Lamp
    ext.add_box(2.1, 1.3, 0.60, DOOR_X, hd + 0.64, 0.28, "Mat_PorchWood", bevel=0.015, uv_scale=0.45)
    ext.add_box(1.85, 0.42, 0.28, DOOR_X, hd + 1.46, 0.14, "Mat_PorchWood", bevel=0.012)
    ext.add_pipe([(DOOR_X + 0.85, hd + 0.12, F1_Y + 2.35), (DOOR_X + 0.85, hd + 0.36, F1_Y + 2.46), (DOOR_X + 0.85, hd + 0.36, F1_Y + 2.30)], 0.02, 6, "Mat_DarkMetal")
    ext.add_cyl(0.04, 0.15, 0.10, 10, DOOR_X + 0.85, hd + 0.36, F1_Y + 2.26, "Mat_DarkMetal")
    ext.add_sphere(0.055, 8, 6, DOOR_X + 0.85, hd + 0.36, F1_Y + 2.21, "Mat_LampShade")

    # =========================================================================
    # 6. ALL 4 PERFORATED EXTERIOR WALLS, DOUBLE-HUNG WINDOWS, SHUTTERS & FLOWER BOXES
    # =========================================================================
    f1_h = F2_Y - F1_Y
    f2_h = EAVE_Y - F2_Y

    def add_dual_wall_seg(length, h, cx, cy, cz, face_dir):
        if length < 0.04 or h < 0.04:
            return
        half = WALL_T * 0.5
        if face_dir in ('+Z', '-Z'):
            # Three.js +Z is Blender -Y; Three.js -Z is Blender +Y
            out_y = -1.0 if face_dir == '+Z' else 1.0
            ext.add_box(length, half, h, cx, cy + out_y * half * 0.5, cz, "Mat_HouseSiding", uv_scale=0.35)
            ext.add_box(length, half, h, cx, cy - out_y * half * 0.5, cz, "Mat_HouseWallpaper", uv_scale=0.42)
        else:
            out_x = 1.0 if face_dir == '+X' else -1.0
            ext.add_box(half, length, h, cx + out_x * half * 0.5, cy, cz, "Mat_HouseSiding", uv_scale=0.35)
            ext.add_box(half, length, h, cx - out_x * half * 0.5, cy, cz, "Mat_HouseWallpaper", uv_scale=0.42)

    def add_window_unit(wx, wy_blender, wz_height, w, h, face_dir, shutters=False, flower_box=False):
        rot_z = {'+Z': 0.0, '-Z': math.pi, '+X': math.pi * 0.5, '-X': -math.pi * 0.5}[face_dir]
        cz, sz = math.cos(rot_z), math.sin(rot_z)
        def to_w(lx, ly, lz):
            return wx + lx * cz - ly * sz, wy_blender + lx * sz + ly * cz, wz_height + lz
        def w_box(sx, sy, sz_b, lx, ly, lz, mat, bev=0.006):
            px, py, pz = to_w(lx, ly, lz)
            ext.add_box(sx, sy, sz_b, px, py, pz, mat, bevel=bev, rot=(0, 0, rot_z))

        # Sculpted casing header with drip cap, sill, side casings & double-hung muntins
        # In local frame: -Y is outward (front of window), +Y is inward (into room)
        w_box(w + 0.28, WALL_T + 0.12, 0.12, 0, -0.02, h * 0.5 + 0.06, "Mat_TrimWhite", 0.01)
        w_box(w + 0.34, WALL_T + 0.16, 0.05, 0, -0.04, h * 0.5 + 0.14, "Mat_TrimWhite", 0.008)
        w_box(w + 0.32, WALL_T + 0.16, 0.11, 0, -0.03, -h * 0.5 - 0.055, "Mat_TrimWhite", 0.01)
        w_box(0.11, WALL_T + 0.09, h, -w * 0.5 - 0.05, 0, 0, "Mat_TrimWhite", 0.008)
        w_box(0.11, WALL_T + 0.09, h, w * 0.5 + 0.05, 0, 0, "Mat_TrimWhite", 0.008)
        w_box(w, 0.08, 0.06, 0, -0.01, 0.02, "Mat_TrimWhite", 0.005)
        for mx in (-w * 0.25, 0.0, w * 0.25):
            w_box(0.032, 0.05, h * 0.5, mx, -0.01, h * 0.25, "Mat_TrimWhite", 0.003)

        # Glass pane in House_Transparent
        p0 = to_w(-(w - 0.04) * 0.5, 0.0, -(h - 0.04) * 0.5)
        p1 = to_w((w - 0.04) * 0.5, 0.0, -(h - 0.04) * 0.5)
        p2 = to_w((w - 0.04) * 0.5, 0.0, (h - 0.04) * 0.5)
        p3 = to_w(-(w - 0.04) * 0.5, 0.0, (h - 0.04) * 0.5)
        trs.add_quad_uv(p0, p1, p2, p3, "Mat_Glass")

        # Louvered Shutters
        if shutters:
            sh_w = 0.34
            for sx_s in (-1, 1):
                sx_c = sx_s * (w * 0.5 + 0.13 + sh_w * 0.5)
                sy_c = -(WALL_T * 0.5 + 0.045)
                w_box(sh_w, 0.045, h + 0.08, sx_c, sy_c, 0, "Mat_HouseShutter", 0.008)
                # Horizontal shutter slats
                sl_z = -h * 0.42
                while sl_z <= h * 0.42 + 0.01:
                    w_box(sh_w - 0.06, 0.022, 0.04, sx_c, sy_c - 0.018, sl_z, "Mat_HouseShutter", 0.003)
                    sl_z += 0.14

        # Flower Box with trailing blooms
        if flower_box:
            fy_c = -(WALL_T * 0.5 + 0.15)
            w_box(w + 0.20, 0.26, 0.22, 0, fy_c, -h * 0.5 - 0.19, "Mat_DarkWood", 0.01)
            w_box(w + 0.10, 0.20, 0.08, 0, fy_c, -h * 0.5 - 0.08, "Mat_Soil", 0.005)
            for fx_s in (-w * 0.34, -w * 0.12, w * 0.12, w * 0.34):
                px, py, pz = to_w(fx_s, fy_c, -h * 0.5 + 0.01)
                ext.add_sphere(0.11, 6, 5, px, py, pz, "Mat_Foliage", scale=(1.1, 0.9, 0.85))
                fmat = "Mat_FlowerRed" if fx_s < 0 else "Mat_FlowerYellow"
                ext.add_sphere(0.05, 5, 4, px + 0.03, py - 0.03, pz + 0.06, fmat)

        # Static Interior Curtain Rod + Brass Finials (matches townHouses.js dynamic curtains!)
        y_in = WALL_T * 0.5 + 0.08
        rp0 = to_w(-(w * 0.5 + 0.24), y_in, h * 0.5 + 0.12)
        rp1 = to_w((w * 0.5 + 0.24), y_in, h * 0.5 + 0.12)
        ext.add_pipe([rp0, rp1], 0.018, 8, "Mat_DarkWood")
        for fx_s in (-1, 1):
            fp = to_w(fx_s * (w * 0.5 + 0.26), y_in, h * 0.5 + 0.12)
            ext.add_sphere(0.036, 8, 6, fp[0], fp[1], fp[2], "Mat_Brass")
        w_box(w + 0.34, 0.06, 0.16, 0, y_in + 0.01, h * 0.5 + 0.06, "Mat_TrimWhite", 0.006)

    def build_perforated_wall(face_dir, z_base, wall_h, span_min, span_max, fixed_three_coord, openings):
        sorted_ops = sorted(openings, key=lambda o: o["center"])
        cursor = span_min

        def place_seg(s0, s1, z0, z1):
            length, h = s1 - s0, z1 - z0
            if length < 0.04 or h < 0.04:
                return
            mid_s, mid_z = (s0 + s1) * 0.5, (z0 + z1) * 0.5
            if face_dir in ('+Z', '-Z'):
                add_dual_wall_seg(length, h, mid_s, -fixed_three_coord, mid_z, face_dir)
            else:
                add_dual_wall_seg(length, h, fixed_three_coord, -mid_s, mid_z, face_dir)

        for op in sorted_ops:
            o_min = op["center"] - op["width"] * 0.5
            o_max = op["center"] + op["width"] * 0.5
            place_seg(cursor, o_min, z_base, z_base + wall_h)
            if op["bottomOff"] > 0.04:
                place_seg(o_min, o_max, z_base, z_base + op["bottomOff"])
            top_z = z_base + op["bottomOff"] + op["height"]
            if top_z < z_base + wall_h - 0.04:
                place_seg(o_min, o_max, top_z, z_base + wall_h)
            if not op.get("isDoor"):
                wx = op["center"] if face_dir in ('+Z', '-Z') else fixed_three_coord
                wy_bl = -fixed_three_coord if face_dir in ('+Z', '-Z') else -op["center"]
                add_window_unit(
                    wx, wy_bl, z_base + op["bottomOff"] + op["height"] * 0.5,
                    op["width"], op["height"], face_dir,
                    shutters=op.get("shutters", False), flower_box=op.get("flowerBox", False)
                )
            cursor = o_max
        place_seg(cursor, span_max, z_base, z_base + wall_h)

    # Front Wall (Three.js +Z -> Blender -hd)
    build_perforated_wall('+Z', F1_Y, f1_h, -hw, hw, hd, [
        {"center": -3.75, "width": 1.05, "bottomOff": 0.92, "height": 1.42},
        {"center": DOOR_X, "width": 1.26, "bottomOff": 0.0, "height": 2.28, "isDoor": True},
        {"center": 1.35, "width": 1.24, "bottomOff": 0.92, "height": 1.46, "flowerBox": True},
        {"center": 3.55, "width": 1.24, "bottomOff": 0.92, "height": 1.46, "flowerBox": True},
    ])
    build_perforated_wall('+Z', F2_Y, f2_h, -hw, hw, hd, [
        {"center": -3.65, "width": 1.05, "bottomOff": 0.88, "height": 1.34, "shutters": True},
        {"center": -1.45, "width": 1.15, "bottomOff": 0.85, "height": 1.40, "shutters": True},
        {"center": 2.35, "width": 1.26, "bottomOff": 0.85, "height": 1.40, "shutters": True},
    ])

    # Back Wall (Three.js -Z -> Blender +hd)
    build_perforated_wall('-Z', F1_Y, f1_h, -hw, hw, -hd, [
        {"center": -3.75, "width": 1.05, "bottomOff": 0.92, "height": 1.36, "shutters": True},
        {"center": DOOR_X, "width": 1.26, "bottomOff": 0.0, "height": 2.28, "isDoor": True},
        {"center": 2.40, "width": 1.42, "bottomOff": 1.02, "height": 1.24, "shutters": True},
    ])
    build_perforated_wall('-Z', F2_Y, f2_h, -hw, hw, -hd, [
        {"center": -2.60, "width": 1.12, "bottomOff": 0.85, "height": 1.34, "shutters": True},
        {"center": 2.35, "width": 1.24, "bottomOff": 0.85, "height": 1.36, "shutters": True},
    ])

    # East Wall (Three.js +X -> Blender +hw)
    build_perforated_wall('+X', F1_Y, f1_h, -hd, hd, hw, [
        {"center": -2.40, "width": 1.16, "bottomOff": 0.92, "height": 1.38, "shutters": True},
        {"center": 2.65, "width": 1.22, "bottomOff": 0.92, "height": 1.42, "shutters": True},
    ])
    build_perforated_wall('+X', F2_Y, f2_h, -hd, hd, hw, [
        {"center": -2.85, "width": 1.16, "bottomOff": 0.85, "height": 1.36, "shutters": True},
        {"center": 2.65, "width": 1.22, "bottomOff": 0.85, "height": 1.38, "shutters": True},
    ])

    # West Wall (Three.js -X -> Blender -hw)
    build_perforated_wall('-X', F1_Y, f1_h, -hd, hd, -hw, [
        {"center": -3.55, "width": 1.05, "bottomOff": 0.92, "height": 1.36, "shutters": True},
    ])
    build_perforated_wall('-X', F2_Y, f2_h, -hd, hd, -hw, [
        {"center": -3.55, "width": 1.05, "bottomOff": 0.85, "height": 1.34, "shutters": True},
    ])

    # Corner Pilaster Trim Boards + Half-Round Gutters + Downspouts + Splash Blocks
    total_wall_h = EAVE_Y - F1_Y
    for sx in (-1, 1):
        for sy in (-1, 1):
            ext.add_box(0.24, 0.24, total_wall_h + 0.12, sx * hw, sy * hd, F1_Y + total_wall_h * 0.5, "Mat_TrimWhite", bevel=0.01)
        # Gutter along eave
        ext.add_box(0.14, D + 1.18, 0.12, sx * (hw + 0.54), 0, EAVE_Y - 0.14, "Mat_TrimWhite", bevel=0.015)
        # Rear downspout + elbow + splash block
        ext.add_cyl(0.042, 0.042, EAVE_Y - 0.35, 8, sx * (hw + 0.15), hd - 0.16, (EAVE_Y + 0.15) * 0.5, "Mat_TrimWhite")
        ext.add_pipe([(sx * (hw + 0.52), hd - 0.16, EAVE_Y - 0.16), (sx * (hw + 0.15), hd - 0.16, EAVE_Y - 0.42)], 0.042, 8, "Mat_TrimWhite")
        ext.add_box(0.26, 0.52, 0.08, sx * (hw + 0.24), hd + 0.10, 0.04, "Mat_Foundation", bevel=0.01)

    # =========================================================================
    # 7. STEEP GABLE ROOF, BARGEBOARDS, CORNICE RETURNS, VENT & BRICK CHIMNEY
    # =========================================================================
    for sy_sign in (-1, 1):
        gy = sy_sign * hd
        ext.add_gable_prism(hw, 0.26, RIDGE_H, gy, EAVE_Y, "Mat_HouseSiding", uv_scale=0.35)
        # Horizontal frieze trim & boxed cornice returns
        ext.add_box(W + 0.38, 0.20, 0.18, 0, gy + sy_sign * 0.12, EAVE_Y + 0.02, "Mat_TrimWhite", bevel=0.01)
        for sx in (-1, 1):
            ext.add_box(0.72, 0.44, 0.18, sx * (hw + 0.24), gy + sy_sign * 0.22, EAVE_Y - 0.04, "Mat_TrimWhite", bevel=0.01)
        # Pedimented Louvered Attic Vent + Gable Peak Timber Brackets
        vz = EAVE_Y + RIDGE_H * 0.62
        vy = gy + sy_sign * 0.14
        ext.add_box(0.68, 0.16, 0.88, 0, vy, vz, "Mat_TrimWhite", bevel=0.01)
        ext.add_box(0.78, 0.22, 0.10, 0, vy + sy_sign * 0.03, vz - 0.45, "Mat_TrimWhite", bevel=0.008)
        ext.add_box(0.46, 0.18, 0.66, 0, vy + sy_sign * 0.01, vz, "Mat_DarkMetal")
        sl = -0.24
        while sl <= 0.25:
            ext.add_box(0.44, 0.20, 0.04, 0, vy + sy_sign * 0.02, vz + sl, "Mat_TrimWhite")
            sl += 0.12
        ext.add_box(1.55, 0.14, 0.11, 0, gy + sy_sign * 0.46, EAVE_Y + RIDGE_H * 0.84, "Mat_TrimWhite", bevel=0.008)

    # Pitched Shingled Roof Slopes + Rake Bargeboards + Ridge Cap + Finial
    slope_len = math.hypot(hw + 0.64, RIDGE_H + 0.18)
    slope_ang = math.atan2(RIDGE_H, hw)
    for sx in (-1, 1):
        ext.add_box(slope_len, D + 1.28, 0.18, sx * (hw * 0.5 + 0.15), 0, EAVE_Y + RIDGE_H * 0.5 - 0.05,
                    "Mat_HouseRoof", bevel=0.01, rot=(0, sx * slope_ang, 0), uv_scale=0.35)
        for sy_s in (-1, 1):
            ext.add_box(slope_len + 0.08, 0.14, 0.24, sx * (hw * 0.5 + 0.15), sy_s * (hd + 0.60),
                        EAVE_Y + RIDGE_H * 0.5 - 0.06, "Mat_TrimWhite", bevel=0.01, rot=(0, sx * slope_ang, 0))
    ext.add_box(0.32, D + 1.38, 0.22, 0, 0, EAVE_Y + RIDGE_H + 0.08, "Mat_HouseRoof", bevel=0.015, uv_scale=0.35)
    ext.add_lathe([(0.08, 0.0), (0.08, 0.12), (0.045, 0.20), (0.07, 0.34), (0.02, 0.48), (0.0, 0.52)],
                  10, 0, -(hd + 0.60), EAVE_Y + RIDGE_H + 0.14, "Mat_TrimWhite")

    # Corbelled Brick Chimney + Twin Terracotta Chimney Pots
    ch_x, ch_y = -hw * 0.3, 1.2
    ext.add_box(0.94, 0.94, 2.95, ch_x, ch_y, EAVE_Y + RIDGE_H * 0.72, "Mat_Brick", bevel=0.015, uv_scale=0.45)
    ext.add_box(1.08, 1.08, 0.16, ch_x, ch_y, EAVE_Y + RIDGE_H * 0.72 + 1.48, "Mat_Brick", bevel=0.012, uv_scale=0.45)
    ext.add_box(1.16, 1.16, 0.12, ch_x, ch_y, EAVE_Y + RIDGE_H * 0.72 + 1.60, "Mat_Foundation", bevel=0.015)
    for dy_p in (-0.22, 0.22):
        ext.add_cyl(0.16, 0.14, 0.42, 12, ch_x, ch_y + dy_p, EAVE_Y + RIDGE_H * 0.72 + 1.84, "Mat_Terracotta")
        ext.add_cyl(0.175, 0.175, 0.06, 12, ch_x, ch_y + dy_p, EAVE_Y + RIDGE_H * 0.72 + 2.04, "Mat_Terracotta")

    # =========================================================================
    # 8. DOOR CASINGS, INTERIOR PARTITIONS & GRAND OAK STAIRCASE
    # =========================================================================
    def add_door_frame(cx, by_b, bz, width, height, orient_x=False, is_ext=True):
        fd = WALL_T + 0.06 if is_ext else 0.20
        rot_z = math.pi * 0.5 if orient_x else 0.0
        cz, sz = math.cos(rot_z), math.sin(rot_z)
        def p(lx, ly, lz):
            return cx + lx * cz - ly * sz, by_b + lx * sz + ly * cz, bz + lz
        for lx_o in (-width * 0.5 - 0.04, width * 0.5 + 0.04):
            px, py, pz = p(lx_o, 0, height * 0.5)
            ext.add_box(0.08, fd, height, px, py, pz, "Mat_TrimWhite", bevel=0.006, rot=(0, 0, rot_z))
        px, py, pz = p(0, 0, height + 0.045)
        ext.add_box(width + 0.18, fd, 0.09, px, py, pz, "Mat_TrimWhite", bevel=0.006, rot=(0, 0, rot_z))

    add_door_frame(DOOR_X, -hd, F1_Y, 1.18, 2.24, False, True)
    add_door_frame(DOOR_X, hd, F1_Y, 1.18, 2.24, False, True)
    add_door_frame(-2.6, 3.85, F1_Y, 1.12, 2.16, True, False)
    add_door_frame(DIV_X, -1.45, F2_Y, 1.12, 2.14, True, False)
    add_door_frame(DIV_X, 2.25, F2_Y, 1.12, 2.14, True, False)
    add_door_frame(-2.35, -3.75, F2_Y, 1.10, 2.14, True, False)

    # Carved Entry Talisman above inside of Front Door
    ext.add_box(0.18, 0.07, 0.26, DOOR_X + 0.9, -(hd - 0.20), F1_Y + 1.68, "Mat_Foundation", bevel=0.015)

    def add_partition(x0, y0, x1, y1, z_base, h):
        along_x = abs(x1 - x0) >= abs(y1 - y0)
        cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
        length = abs(x1 - x0) if along_x else abs(y1 - y0)
        if length < 0.05:
            return
        if along_x:
            ext.add_box(length, 0.16, h, cx, cy, z_base + h * 0.5, "Mat_HouseWallpaper", uv_scale=0.42)
            ext.add_box(length, 0.19, 0.14, cx, cy, z_base + 0.07, "Mat_TrimWhite", bevel=0.006)
        else:
            ext.add_box(0.16, length, h, cx, cy, z_base + h * 0.5, "Mat_HouseWallpaper", uv_scale=0.42)
            ext.add_box(0.19, length, 0.14, cx, cy, z_base + 0.07, "Mat_TrimWhite", bevel=0.006)

    # 1F Interior Partitions (Three.js z -> Blender -y)
    add_partition(DIV_X, -3.15, DIV_X, -(hd - 0.14), F1_Y, f1_h)
    add_partition(DIV_X, 1.95, DIV_X, -1.05, F1_Y, f1_h)
    add_partition(DIV_X, hd - 0.14, DIV_X, 3.25, F1_Y, f1_h)
    ext.add_box(0.16, 2.1, f1_h - 2.38, DIV_X, -2.1, F1_Y + 2.38 + (f1_h - 2.38) * 0.5, "Mat_HouseWallpaper", uv_scale=0.42)
    ext.add_box(0.16, 1.3, f1_h - 2.18, DIV_X, 2.6, F1_Y + 2.18 + (f1_h - 2.18) * 0.5, "Mat_HouseWallpaper", uv_scale=0.42)

    add_partition(DIV_X, 0.35, 1.2, 0.35, F1_Y, f1_h)
    add_partition(2.6, 0.35, hw - 0.14, 0.35, F1_Y, f1_h)
    ext.add_box(1.4, 0.16, f1_h - 2.32, 1.9, 0.35, F1_Y + 2.32 + (f1_h - 2.32) * 0.5, "Mat_HouseWallpaper", uv_scale=0.42)

    add_partition(-hw + 0.14, 2.45, -2.6, 2.45, F1_Y, f1_h)
    add_partition(-2.6, hd - 0.14, -2.6, 4.45, F1_Y, f1_h)
    add_partition(-2.6, 3.25, -2.6, 2.45, F1_Y, f1_h)
    ext.add_box(0.16, 1.2, f1_h - 2.18, -2.6, 3.85, F1_Y + 2.18 + (f1_h - 2.18) * 0.5, "Mat_HouseWallpaper", uv_scale=0.42)

    # 2F Interior Partitions
    add_partition(DIV_X, hd - 0.14, DIV_X, 2.85, F2_Y, f2_h)
    add_partition(DIV_X, 1.65, DIV_X, -0.85, F2_Y, f2_h)
    add_partition(DIV_X, -2.05, DIV_X, -(hd - 0.14), F2_Y, f2_h)
    ext.add_box(0.16, 1.2, f2_h - 2.16, DIV_X, 2.25, F2_Y + 2.16 + (f2_h - 2.16) * 0.5, "Mat_HouseWallpaper", uv_scale=0.42)
    ext.add_box(0.16, 1.2, f2_h - 2.16, DIV_X, -1.45, F2_Y + 2.16 + (f2_h - 2.16) * 0.5, "Mat_HouseWallpaper", uv_scale=0.42)
    add_partition(DIV_X, 0.2, hw - 0.14, 0.2, F2_Y, f2_h)

    add_partition(-hw + 0.14, -2.65, -2.35, -2.65, F2_Y, f2_h)
    add_partition(-2.35, -2.65, -2.35, -3.15, F2_Y, f2_h)
    add_partition(-2.35, -4.35, -2.35, -(hd - 0.14), F2_Y, f2_h)
    ext.add_box(0.16, 1.2, f2_h - 2.16, -2.35, -3.75, F2_Y + 2.16 + (f2_h - 2.16) * 0.5, "Mat_HouseWallpaper", uv_scale=0.42)

    # Grand Oak Staircase (ascending from by=-2.55 at F1_Y to by=+2.35 at F2_Y)
    stair_x = -hw + 1.06
    stair_w = 1.66
    stair_y0, stair_y1 = -2.55, 2.35
    steps = 14
    rise = (F2_Y - F1_Y) / steps
    run = (stair_y1 - stair_y0) / steps
    for i in range(steps):
        sz = F1_Y + (i + 0.5) * rise
        sy = stair_y0 + (i + 0.5) * run
        ext.add_box(stair_w, run + 0.04, rise * 0.72, stair_x, sy, sz - rise * 0.14, "Mat_TrimWhite")
        ext.add_box(stair_w + 0.04, run + 0.08, 0.055, stair_x, sy - 0.02, sz + rise * 0.36, "Mat_OakWood", bevel=0.01)

    rail_run = stair_y1 - stair_y0
    rail_rise = F2_Y - F1_Y
    rail_len = math.hypot(rail_run, rail_rise)
    rail_ang = math.atan2(rail_rise, rail_run)
    ext.add_box(0.08, rail_len, 0.08, STAIR_X_MAX - 0.02, (stair_y0 + stair_y1) * 0.5, F1_Y + rail_rise * 0.5 + 0.92,
                "Mat_DarkWood", bevel=0.01, rot=(rail_ang, 0, 0))
    # Turned Newel Post with Ball Finial at stair bottom
    ext.add_box(0.13, 0.13, 1.02, STAIR_X_MAX - 0.02, stair_y0, F1_Y + 0.51, "Mat_DarkWood", bevel=0.01)
    ext.add_sphere(0.075, 10, 8, STAIR_X_MAX - 0.02, stair_y0, F1_Y + 1.12, "Mat_DarkWood")
    # 2F Balustrade Guardrail + Spindles
    ext.add_box(0.08, rail_run + 0.16, 0.07, STAIR_X_MAX + 0.08, (stair_y0 + stair_y1) * 0.5, F2_Y + 0.94, "Mat_DarkWood", bevel=0.01)
    bz_y = stair_y0
    while bz_y <= stair_y1 + 0.01:
        ext.add_cyl(0.022, 0.016, 0.90, 8, STAIR_X_MAX + 0.08, bz_y, F2_Y + 0.45, "Mat_TrimWhite")
        bz_y += 0.34

    # =========================================================================
    # 9. RICH AAA 1990s/2000s INTERIOR FURNISHINGS (House_Interior_Props)
    # =========================================================================
    def add_ceiling_dome(cx, cy, cz):
        ipr.add_cyl(0.19, 0.21, 0.05, 14, cx, cy, cz - 0.03, "Mat_Brass")
        ipr.add_sphere(0.17, 14, 8, cx, cy, cz - 0.05, "Mat_LampShade", scale=(1, 1, -0.65), hemi=True)

    for lx, ly, lz in [(DOOR_X, -1.8, F2_Y - 0.2), (2.5, -2.6, F2_Y - 0.2), (2.2, 2.5, F2_Y - 0.2), (-3.9, 3.9, F2_Y - 0.2),
                       (2.5, -2.6, EAVE_Y - 0.08), (2.5, 2.8, EAVE_Y - 0.08), (-3.8, -4.1, EAVE_Y - 0.08), (-1.4, -0.5, EAVE_Y - 0.08)]:
        add_ceiling_dome(lx, ly, lz)

    # --- Entry Hallway ---
    ipr.add_box_uv_face(1.15, 4.4, 0.02, DOOR_X, -1.2, F1_Y + 0.012, "Mat_HouseRug", '+z', "Mat_HouseRug")
    # Console Table + Landline Phone + Table Lamp + Framed Landscape Painting
    ipr.add_box(0.42, 1.25, 0.05, DIV_X - 0.34, -3.8, F1_Y + 0.76, "Mat_OakWood", bevel=0.008)
    for ty_o in (-0.54, 0.54):
        for tx_o in (-0.16, 0.16):
            ipr.add_box(0.045, 0.045, 0.74, DIV_X - 0.34 + tx_o, -3.8 + ty_o, F1_Y + 0.37, "Mat_OakWood")
    ipr.add_box(0.22, 0.24, 0.10, DIV_X - 0.34, -3.9, F1_Y + 0.83, "Mat_BeigePlastic", bevel=0.01)
    ipr.add_box(0.07, 0.28, 0.06, DIV_X - 0.34, -3.9, F1_Y + 0.90, "Mat_BeigePlastic", bevel=0.008)
    ipr.add_lathe([(0.08, 0), (0.04, 0.12), (0.07, 0.22), (0.02, 0.30)], 10, DIV_X - 0.34, -3.35, F1_Y + 0.785, "Mat_Brass")
    ipr.add_cyl(0.15, 0.09, 0.20, 12, DIV_X - 0.34, -3.35, F1_Y + 1.15, "Mat_LampShade")
    ipr.add_box_uv_face(0.04, 0.82, 0.62, DIV_X - 0.10, -3.8, F1_Y + 1.75, "Mat_DarkWood", '-x', "Mat_Painting")
    # Coat Rack near front door
    ipr.add_cyl(0.22, 0.06, 0.06, 10, -2.95, -(hd - 0.65), F1_Y + 0.03, "Mat_DarkWood")
    ipr.add_cyl(0.036, 0.028, 1.76, 10, -2.95, -(hd - 0.65), F1_Y + 0.88, "Mat_DarkWood")

    # --- Living Room (Front-Right: bx > 0, by < 0) ---
    lr_x, lr_y = 2.55, -2.65
    ipr.add_box_uv_face(3.4, 2.8, 0.02, lr_x, lr_y, F1_Y + 0.012, "Mat_HouseRug", '+z', "Mat_HouseRug")
    # Plush 3-Seater Sofa with Individual Cushions, Rolled Arms & Throw Pillows
    ipr.add_box(0.92, 2.34, 0.22, 1.0, lr_y, F1_Y + 0.13, "Mat_HouseSofa", bevel=0.02)
    ipr.add_box(0.26, 2.34, 0.84, 0.68, lr_y, F1_Y + 0.44, "Mat_HouseSofa", bevel=0.025)
    for si in (-0.70, 0.0, 0.70):
        ipr.add_box(0.68, 0.68, 0.14, 1.06, lr_y + si, F1_Y + 0.31, "Mat_HouseSofa", bevel=0.025)
        ipr.add_box(0.18, 0.66, 0.44, 0.84, lr_y + si, F1_Y + 0.58, "Mat_HouseSofa", bevel=0.025, rot=(0, 0.15, 0))
    for ay_s in (-1.06, 1.06):
        ipr.add_box(0.92, 0.22, 0.62, 1.0, lr_y + ay_s, F1_Y + 0.33, "Mat_HouseSofa", bevel=0.035)
    ipr.add_box(0.22, 0.32, 0.30, 0.96, lr_y - 0.82, F1_Y + 0.52, "Mat_PillowWhite", bevel=0.03, rot=(0.2, 0.25, 0.3))
    ipr.add_box(0.22, 0.32, 0.30, 0.96, lr_y + 0.82, F1_Y + 0.52, "Mat_TowelTeal", bevel=0.03, rot=(-0.2, 0.25, -0.3))

    # Matching Armchair
    ipr.add_box(0.92, 0.88, 0.34, 2.45, -(hd - 1.15), F1_Y + 0.21, "Mat_HouseSofa", bevel=0.025)
    ipr.add_box(0.92, 0.24, 0.84, 2.45, -(hd - 0.82), F1_Y + 0.44, "Mat_HouseSofa", bevel=0.025)
    for ax_o in (-0.38, 0.38):
        ipr.add_box(0.18, 0.84, 0.58, 2.45 + ax_o, -(hd - 1.15), F1_Y + 0.31, "Mat_HouseSofa", bevel=0.025)

    # Coffee Table + Magazine + Remote + Mug
    ipr.add_box(0.75, 1.35, 0.08, 2.38, lr_y, F1_Y + 0.44, "Mat_OakWood", bevel=0.012)
    for tx_o in (-0.30, 0.30):
        for ty_o in (-0.56, 0.56):
            ipr.add_box(0.06, 0.06, 0.42, 2.38 + tx_o, lr_y + ty_o, F1_Y + 0.21, "Mat_OakWood")
    ipr.add_box(0.22, 0.28, 0.02, 2.32, lr_y - 0.20, F1_Y + 0.49, "Mat_BookBlue")
    ipr.add_box(0.06, 0.18, 0.03, 2.45, lr_y + 0.25, F1_Y + 0.495, "Mat_DarkMetal")
    ipr.add_cyl(0.04, 0.036, 0.085, 10, 2.28, lr_y + 0.10, F1_Y + 0.522, "Mat_Porcelain")

    # 1990s Oak Entertainment Center + VCR + Sculpted 27" CRT TV
    ipr.add_box(1.85, 0.62, 0.72, 3.65, -0.16, F1_Y + 0.36, "Mat_DarkWood", bevel=0.015)
    ipr.add_box(0.54, 0.40, 0.10, 3.65, -0.22, F1_Y + 0.52, "Mat_DarkMetal", bevel=0.008)
    ipr.add_box(0.74, 0.54, 0.62, 3.65, -0.16, F1_Y + 1.03, "Mat_DarkMetal", bevel=0.025)
    ipr.add_box(0.60, 0.04, 0.48, 3.65, -0.44, F1_Y + 1.04, "Mat_CRTScreen", bevel=0.01)
    # Framed Painting above Sofa
    ipr.add_box_uv_face(0.04, 1.25, 0.85, DIV_X + 0.10, lr_y, F1_Y + 1.85, "Mat_DarkWood", '+x', "Mat_Painting")

    # Standing Brass Floor Lamp
    ipr.add_cyl(0.18, 0.15, 0.05, 12, hw - 0.75, -(hd - 0.75), F1_Y + 0.025, "Mat_Brass")
    ipr.add_cyl(0.026, 0.022, 1.55, 8, hw - 0.75, -(hd - 0.75), F1_Y + 0.78, "Mat_Brass")
    ipr.add_cyl(0.24, 0.14, 0.32, 14, hw - 0.75, -(hd - 0.75), F1_Y + 1.58, "Mat_LampShade")

    # --- Eat-In Kitchen & Dining (Rear-Right: bx > 0, by > 0) ---
    kit_x = (0.6 + hw - 0.25) * 0.5
    kit_w = hw - 0.85
    ipr.add_box(kit_w, 0.68, 0.88, kit_x, hd - 0.5, F1_Y + 0.44, "Mat_OakWood", bevel=0.012)
    ipr.add_box(kit_w + 0.04, 0.72, 0.06, kit_x, hd - 0.5, F1_Y + 0.91, "Mat_TrimWhite", bevel=0.01)
    # Stainless Sink + Gooseneck Faucet + Upper Shaker Cabinets + Microwave + Coffee Maker
    ipr.add_box(0.76, 0.48, 0.04, 2.4, hd - 0.5, F1_Y + 0.94, "Mat_Chrome", bevel=0.006)
    ipr.add_pipe([(2.4, hd - 0.28, F1_Y + 0.94), (2.4, hd - 0.28, F1_Y + 1.22), (2.4, hd - 0.48, F1_Y + 1.24), (2.4, hd - 0.50, F1_Y + 1.15)], 0.016, 8, "Mat_Chrome")
    ipr.add_box(1.25, 0.38, 0.78, 1.08, hd - 0.36, F1_Y + 1.98, "Mat_OakWood", bevel=0.01)
    ipr.add_box(1.15, 0.38, 0.78, hw - 0.88, hd - 0.36, F1_Y + 1.98, "Mat_OakWood", bevel=0.01)
    ipr.add_box(0.52, 0.38, 0.32, 1.05, hd - 0.5, F1_Y + 1.10, "Mat_ApplianceWhite", bevel=0.012)
    ipr.add_box(0.32, 0.03, 0.20, 0.98, hd - 0.70, F1_Y + 1.10, "Mat_CRTScreen")
    # Coffee Maker + Glass Carafe
    ipr.add_box(0.24, 0.28, 0.32, 3.35, hd - 0.52, F1_Y + 1.10, "Mat_DarkMetal", bevel=0.01)
    trs.add_cyl(0.075, 0.055, 0.14, 10, 3.35, hd - 0.62, F1_Y + 1.04, "Mat_Glass")

    # Vintage Rounded White Fridge + Chrome Handles + Stove + Copper Kettle
    ipr.add_box(0.84, 0.80, 1.88, hw - 0.62, hd - 1.55, F1_Y + 0.94, "Mat_ApplianceWhite", bevel=0.03)
    ipr.add_cyl(0.016, 0.016, 0.42, 8, hw - 1.06, hd - 1.28, F1_Y + 1.52, "Mat_Chrome")
    ipr.add_cyl(0.016, 0.016, 0.58, 8, hw - 1.06, hd - 1.28, F1_Y + 0.88, "Mat_Chrome")
    ipr.add_box(0.76, 0.82, 0.90, hw - 0.58, 1.25, F1_Y + 0.45, "Mat_ApplianceWhite", bevel=0.02)
    ipr.add_box(0.04, 0.62, 0.46, hw - 0.97, 1.25, F1_Y + 0.44, "Mat_CRTScreen")
    for bx_b, by_b in ((-0.16, -0.18), (0.16, -0.18), (-0.16, 0.18), (0.16, 0.18)):
        ipr.add_cyl(0.10, 0.10, 0.03, 12, hw - 0.58 + bx_b, 1.25 + by_b, F1_Y + 0.92, "Mat_DarkMetal")
    ipr.add_sphere(0.11, 10, 8, hw - 0.74, 1.07, F1_Y + 0.99, "Mat_Copper", scale=(1, 1, 0.85))

    # Oak Dining Table at (1.85, +2.65) (matches tal_liu_house!) + 4 Spindle-Back Chairs
    din_x, din_y = 1.85, 2.65
    ipr.add_box(1.50, 1.02, 0.08, din_x, din_y, F1_Y + 0.76, "Mat_LightOak", bevel=0.015)
    for tx_o in (-0.65, 0.65):
        for ty_o in (-0.42, 0.42):
            ipr.add_box(0.07, 0.07, 0.74, din_x + tx_o, din_y + ty_o, F1_Y + 0.37, "Mat_LightOak", bevel=0.006)
    # Table centerpiece: wooden bowl + brass candlesticks
    ipr.add_cyl(0.15, 0.08, 0.08, 12, din_x - 0.25, din_y, F1_Y + 0.84, "Mat_OakWood")
    ipr.add_cyl(0.03, 0.05, 0.16, 8, din_x + 0.25, din_y - 0.10, F1_Y + 0.88, "Mat_Brass")
    for cx_c, cy_c, ry_c in [
        (din_x - 0.4, din_y + 0.72, 0.0),
        (din_x + 0.4, din_y + 0.72, 0.0),
        (din_x - 0.4, din_y - 0.72, math.pi),
        (din_x + 0.4, din_y - 0.72, math.pi),
    ]:
        cz_c, sz_c = math.cos(ry_c), math.sin(ry_c)
        def ch_p(lx, ly):
            return cx_c + lx * cz_c - ly * sz_c, cy_c + lx * sz_c + ly * cz_c
        ipr.add_box(0.44, 0.44, 0.06, cx_c, cy_c, F1_Y + 0.44, "Mat_LightOak", bevel=0.012, rot=(0, 0, ry_c))
        bx_t, by_t = ch_p(0, 0.19)
        ipr.add_box(0.44, 0.05, 0.08, bx_t, by_t, F1_Y + 0.90, "Mat_LightOak", bevel=0.01, rot=(0, 0, ry_c))
        for sp_x in (-0.17, -0.06, 0.06, 0.17):
            sx_p, sy_p = ch_p(sp_x, 0.19)
            ipr.add_cyl(0.016, 0.016, 0.44, 6, sx_p, sy_p, F1_Y + 0.68, "Mat_LightOak")
        for lx_o in (-0.18, 0.18):
            for ly_o in (-0.18, 0.18):
                px_l, py_l = ch_p(lx_o, ly_o)
                ipr.add_cyl(0.022, 0.018, 0.44, 6, px_l, py_l, F1_Y + 0.22, "Mat_LightOak")

    # --- Private 1990s Home Office / Study (Rear-Left: bx < -2.6, by > 2.45) ---
    desk_x, desk_y = -hw + 0.72, hd - 1.35
    ipr.add_box(0.74, 1.45, 0.74, desk_x, desk_y, F1_Y + 0.37, "Mat_OakWood", bevel=0.012)
    ipr.add_box(0.38, 0.38, 0.36, desk_x - 0.04, desk_y, F1_Y + 0.94, "Mat_BeigePlastic", bevel=0.02)
    ipr.add_box(0.03, 0.30, 0.26, desk_x + 0.16, desk_y, F1_Y + 0.95, "Mat_CRTScreen")
    ipr.add_box(0.18, 0.44, 0.03, desk_x + 0.22, desk_y, F1_Y + 0.76, "Mat_BeigePlastic", bevel=0.005)
    ipr.add_box(0.38, 0.20, 0.42, desk_x, desk_y + 0.48, F1_Y + 0.96, "Mat_BeigePlastic", bevel=0.01)
    # Bookcase along study south wall
    ipr.add_box(1.30, 0.36, 1.75, -4.45, 2.75, F1_Y + 0.875, "Mat_OakWood", bevel=0.01)
    for bsz in (0.45, 0.95, 1.40):
        for bi, bmat in enumerate(("Mat_BookRed", "Mat_BookBlue", "Mat_BookGreen", "Mat_BookRed")):
            ipr.add_box(0.12, 0.22, 0.24, -4.85 + bi * 0.22, 2.75, F1_Y + bsz + 0.14, bmat)

    # --- Master Bedroom (2F Front-Right: bx > 0, by < 0) ---
    mb_x, mb_y = hw - 1.6, -2.65
    ipr.add_box_uv_face(2.2, 2.4, 0.02, mb_x - 0.3, mb_y, F2_Y + 0.012, "Mat_HouseRug", '+z', "Mat_HouseRug")
    ipr.add_box(2.15, 1.78, 0.52, mb_x, mb_y, F2_Y + 0.26, "Mat_HouseBedMaster", bevel=0.03)
    ipr.add_box(0.14, 1.84, 1.18, hw - 0.46, mb_y, F2_Y + 0.59, "Mat_DarkWood", bevel=0.015)
    for pz_y in (-0.44, 0.44):
        ipr.add_box(0.42, 0.68, 0.18, hw - 0.82, mb_y + pz_y, F2_Y + 0.60, "Mat_PillowWhite", bevel=0.03)
    for ny in (mb_y - 1.25, mb_y + 1.25):
        ipr.add_box(0.48, 0.48, 0.58, hw - 0.64, ny, F2_Y + 0.29, "Mat_DarkWood", bevel=0.012)
        ipr.add_cyl(0.14, 0.08, 0.22, 12, hw - 0.64, ny, F2_Y + 0.76, "Mat_LampShade")
    ipr.add_box(0.54, 1.45, 1.05, DIV_X + 0.42, -3.65, F2_Y + 0.525, "Mat_OakWood", bevel=0.012)
    ipr.add_box(0.05, 1.10, 0.85, DIV_X + 0.14, -3.65, F2_Y + 1.55, "Mat_Mirror", bevel=0.01)

    # --- 90s Kids / Teen Bedroom (2F Rear-Right: bx > 0, by > 0) ---
    kb_x, kb_y = hw - 1.4, 2.85
    ipr.add_box(1.98, 1.15, 0.48, kb_x, kb_y, F2_Y + 0.24, "Mat_HouseBedKids", bevel=0.025)
    ipr.add_box(0.12, 1.20, 0.95, hw - 0.42, kb_y, F2_Y + 0.48, "Mat_LightOak", bevel=0.012)
    ipr.add_box(0.38, 0.65, 0.16, hw - 0.76, kb_y, F2_Y + 0.55, "Mat_PillowWhite", bevel=0.03)
    ipr.add_box(1.25, 0.62, 0.72, 1.65, hd - 0.58, F2_Y + 0.36, "Mat_LightOak", bevel=0.01)
    ipr.add_box(0.44, 0.18, 0.22, 1.65, hd - 0.55, F2_Y + 0.83, "Mat_DarkMetal", bevel=0.01)
    ipr.add_box(0.42, 0.95, 1.55, DIV_X + 0.36, 4.10, F2_Y + 0.78, "Mat_LightOak", bevel=0.01)

    # --- Full Bathroom (2F Front-Left: bx < -2.35, by < -2.65) ---
    ipr.add_box(0.82, 1.75, 0.56, -hw + 0.62, -(hd - 1.2), F2_Y + 0.28, "Mat_Porcelain", bevel=0.03)
    ipr.add_box(0.64, 1.55, 0.04, -hw + 0.62, -(hd - 1.2), F2_Y + 0.56, "Mat_BathTile")
    ipr.add_cyl(0.018, 0.018, 1.75, 8, -hw + 1.02, -(hd - 1.2), F2_Y + 2.15, "Mat_Chrome", rot=(math.pi * 0.5, 0, 0))
    ipr.add_box(0.88, 0.54, 0.82, -3.15, -(hd - 0.46), F2_Y + 0.41, "Mat_TrimWhite", bevel=0.012)
    ipr.add_box(0.76, 0.06, 0.68, -3.15, -(hd - 0.22), F2_Y + 1.48, "Mat_Mirror", bevel=0.008)
    ipr.add_cyl(0.22, 0.16, 0.40, 12, -3.55, -3.15, F2_Y + 0.20, "Mat_Porcelain")
    ipr.add_box(0.42, 0.22, 0.46, -3.55, -2.90, F2_Y + 0.62, "Mat_Porcelain", bevel=0.02)
    ipr.add_cyl(0.014, 0.014, 0.52, 8, -2.52, -5.0, F2_Y + 1.15, "Mat_Chrome", rot=(math.pi * 0.5, 0, 0))
    ipr.add_box(0.04, 0.42, 0.55, -2.55, -5.0, F2_Y + 0.88, "Mat_TowelTeal", bevel=0.008)

    ext.finish()
    ipr.finish()
    trs.finish()

    # =========================================================================
    # 10. SIX DETAILED HINGED DOOR LEAVES (Origin = Exact Hinge Pivot!)
    # =========================================================================
    def make_door_leaf(name, origin, length, height, along_y=False, is_ext=True):
        db = HouseMeshBuilder(col_doors, name, origin=origin)
        ox, oy, oz = origin
        mat_leaf = "Mat_DoorWhite" if is_ext else "Mat_OakWood"

        def dbox(lx, ly, lz, sx, sy, sz, mat, bev=0.006):
            if along_y:
                # Door leaf extends +Y along local length, thickness along X
                db.add_box(sy, sx, sz, ox + ly, oy + lx, oz + lz, mat, bevel=bev)
            else:
                db.add_box(sx, sy, sz, ox + lx, oy + ly, oz + lz, mat, bevel=bev)

        if is_ext:
            dbox(length * 0.5, 0, height * 0.26, length, 0.08, height * 0.52, mat_leaf)
            dbox(0.08, 0, height * 0.76, 0.16, 0.08, height * 0.48, mat_leaf)
            dbox(length - 0.08, 0, height * 0.76, 0.16, 0.08, height * 0.48, mat_leaf)
            dbox(length * 0.5, 0, height - 0.08, length, 0.08, 0.16, mat_leaf)
            dbox(length * 0.5, 0, height * 0.74, length - 0.28, 0.05, 0.03, "Mat_TrimWhite", 0.003)
            dbox(length * 0.5, 0, height * 0.74, 0.03, 0.05, height * 0.36, "Mat_TrimWhite", 0.003)
            dbox(length * 0.5, 0, height * 0.74, length - 0.32, 0.02, height * 0.36, "Mat_Glass", 0.0)
            dbox(length * 0.5, 0, 0.10, length - 0.06, 0.09, 0.18, "Mat_Brass", 0.003)
        else:
            dbox(length * 0.5, 0, height * 0.5, length, 0.06, height, mat_leaf)
            # Raised 6-panel molding
            for pz in (height * 0.24, height * 0.68):
                for px_o in (length * 0.30, length * 0.70):
                    dbox(px_o, 0, pz, length * 0.30, 0.078, height * 0.28, mat_leaf, 0.004)

        # Brass Doorknobs on both sides
        for side_y in (-0.06, 0.06):
            kx = ox + (side_y if along_y else length - 0.14)
            ky = oy + (length - 0.14 if along_y else side_y)
            db.add_sphere(0.04, 8, 6, kx, ky, oz + height * 0.46, "Mat_Brass")
        return db.finish()

    make_door_leaf("DoorLeaf_front", (DOOR_X - 0.59, -hd, F1_Y), 1.18, 2.24, along_y=False, is_ext=True)
    make_door_leaf("DoorLeaf_back", (DOOR_X - 0.59, hd, F1_Y), 1.18, 2.24, along_y=False, is_ext=True)
    make_door_leaf("DoorLeaf_study", (-2.6, 3.29, F1_Y), 1.12, 2.16, along_y=True, is_ext=False)
    make_door_leaf("DoorLeaf_master", (DIV_X, -2.01, F2_Y), 1.12, 2.14, along_y=True, is_ext=False)
    make_door_leaf("DoorLeaf_kids", (DIV_X, 1.69, F2_Y), 1.12, 2.14, along_y=True, is_ext=False)
    make_door_leaf("DoorLeaf_bath", (-2.35, -4.30, F2_Y), 1.10, 2.14, along_y=True, is_ext=False)

    # =========================================================================
    # 11. SAVE .BLEND & EXPORT .GLB (safe temp_override for Blender 5.3)
    # =========================================================================
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)

    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    ext_obj = bpy.data.objects.get("House_Exterior_Static")
    win = bpy.context.window_manager.windows[0] if bpy.context.window_manager.windows else None
    if win:
        scr = win.screen
        area = next((a for a in scr.areas if a.type == 'VIEW_3D'), scr.areas[0])
        region = next((r for r in area.regions if r.type == 'WINDOW'), area.regions[0])
        with bpy.context.temp_override(window=win, screen=scr, area=area, region=region, active_object=ext_obj):
            bpy.ops.export_scene.gltf(
                filepath=glb_path,
                export_format='GLB',
                export_yup=True,
                export_materials='EXPORT',
                export_texcoords=True,
                export_normals=True,
                export_image_format='AUTO',
            )
    else:
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
            export_format='GLB',
            export_yup=True,
            export_materials='EXPORT',
            export_texcoords=True,
            export_normals=True,
            export_image_format='AUTO',
        )

    total_tris = 0
    for o in bpy.data.objects:
        if o.type == 'MESH':
            tris = sum(max(1, len(p.vertices) - 2) for p in o.data.polygons)
            total_tris += tris
            print(f"  {o.name}: loc=({o.location.x:.2f}, {o.location.y:.2f}, {o.location.z:.2f}), polys={len(o.data.polygons)}, tris={tris}, mats={len(o.data.materials)}")
    print(f"TOTAL TRIS: {total_tris}")
    print("Saved .blend:", blend_path, os.path.getsize(blend_path))
    print("Exported .glb:", glb_path, os.path.getsize(glb_path))


if __name__ == "__main__":
    build_from_town_house()
