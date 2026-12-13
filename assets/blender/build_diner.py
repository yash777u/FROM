"""
FROM Series — Detailed 1950s Streamline Moderne Diner Generator for Blender 5.3+
Builds the complete exterior + walkable interior + back storage room + 4 hinged doors
+ 2 spinning ceiling fans, saves diner.blend, and exports browser-ready diner.glb.

Coordinate contract (glTF export_yup=True maps Blender (bx, by, bz) -> Three.js (bx, bz, -by)):
  - Front facade faces -Y in Blender (+Z in Three.js)
  - Ground = 0.0, Interior FLOOR_Y = 0.62, Interior CEIL_Y = 3.68
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler


def build_from_diner(
    blend_path="/home/yogesh/Videos/FROM/assets/blender/diner.blend",
    glb_path="/home/yogesh/Videos/FROM/public/models/diner.glb",
):
    bpy.ops.wm.read_homefile(use_empty=True)

    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0

    def make_col(name):
        col = bpy.data.collections.new(name)
        scene.collection.children.link(col)
        return col

    col_static = make_col("Diner_Build_Static")
    col_trans = make_col("Diner_Build_Transparent")
    col_doors = make_col("Diner_Doors")
    col_fans = make_col("Diner_Fans")

    # =========================================================================
    # 1. PACKED PROCEDURAL PBR TEXTURES
    # =========================================================================
    def make_packed_image(name, width, height, rgba_array):
        img = bpy.data.images.new(name=name, width=width, height=height, alpha=True)
        img.colorspace_settings.name = 'sRGB'
        img.pixels.foreach_set(rgba_array.ravel().astype(np.float32))
        img.pack()
        return img

    FONT_5X7 = {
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
        '$': ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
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
        '/': ["00001", "00010", "00100", "00100", "01000", "10000", "00000"],
    }

    def draw_text(buf, text, cx, cy, scale_x, scale_y, color, italic=False):
        h, w, _ = buf.shape
        text = text.upper()
        char_w = 6 * scale_x
        total_w = len(text) * char_w - scale_x
        start_x = int(cx - total_w / 2)
        start_y = int(cy - (7 * scale_y) / 2)
        for ci, ch in enumerate(text):
            glyph = FONT_5X7.get(ch, FONT_5X7[' '])
            gx0 = start_x + ci * char_w
            for r in range(7):
                row_str = glyph[6 - r]
                skew = int(r * scale_x * 0.25) if italic else 0
                for c in range(5):
                    if row_str[c] == '1':
                        px0 = gx0 + c * scale_x + skew
                        py0 = start_y + r * scale_y
                        px1 = min(w, max(0, px0 + scale_x))
                        py1 = min(h, max(0, py0 + scale_y))
                        px0c = min(w, max(0, px0))
                        py0c = min(h, max(0, py0))
                        if px1 > px0c and py1 > py0c:
                            buf[py0c:py1, px0c:px1] = color

    rng = np.random.default_rng(1957)
    S = 512
    xs = np.linspace(0, 1, S, endpoint=False)[None, :]
    ys = np.linspace(0, 1, S, endpoint=False)[:, None]

    # Corrugated teal exterior metal
    rib_phase = (xs * 32.0) % 1.0
    rib = 0.5 + 0.5 * np.sin(rib_phase * 2.0 * math.pi - 0.5)
    teal_arr = np.zeros((S, S, 4), dtype=np.float32)
    teal_arr[..., 0] = 0.08 + 0.14 * rib
    teal_arr[..., 1] = 0.34 + 0.34 * rib
    teal_arr[..., 2] = 0.32 + 0.32 * rib
    teal_arr[..., 3] = 1.0
    grime = np.clip((0.28 - ys) / 0.28, 0.0, 1.0) ** 1.4
    noise_g = rng.uniform(-0.025, 0.025, (S, S, 1)).astype(np.float32)
    teal_arr[..., :3] = teal_arr[..., :3] * (1.0 - 0.38 * grime) + np.array([0.07, 0.08, 0.07]) * (0.38 * grime) + noise_g
    img_teal = make_packed_image("tex_teal_ribbed", S, S, np.clip(teal_arr, 0.0, 1.0))

    # Black & white checkered tile floor
    chk_arr = np.zeros((S, S, 4), dtype=np.float32)
    tile_px = S // 8
    tx = np.arange(S)[None, :] // tile_px
    ty = np.arange(S)[:, None] // tile_px
    lx = np.arange(S)[None, :] % tile_px
    ly = np.arange(S)[:, None] % tile_px
    is_dark = ((tx + ty) % 2) == 0
    grout = (lx < 2) | (lx >= tile_px - 2) | (ly < 2) | (ly >= tile_px - 2)
    scuff = rng.uniform(-0.03, 0.03, (S, S)).astype(np.float32)
    base_c = np.where(is_dark, 0.13, 0.78) + scuff
    chk_arr[..., 0] = np.where(grout, 0.22, base_c * 0.99)
    chk_arr[..., 1] = np.where(grout, 0.22, base_c * 0.98)
    chk_arr[..., 2] = np.where(grout, 0.21, base_c * 0.93)
    chk_arr[..., 3] = 1.0
    img_checker = make_packed_image("tex_checker_floor", S, S, np.clip(chk_arr, 0.0, 1.0))

    # Mottled green terrazzo strip
    ter_arr = np.zeros((S, S, 4), dtype=np.float32)
    ter_arr[..., 0] = 0.27 + rng.uniform(-0.02, 0.02, (S, S))
    ter_arr[..., 1] = 0.38 + rng.uniform(-0.02, 0.02, (S, S))
    ter_arr[..., 2] = 0.29 + rng.uniform(-0.02, 0.02, (S, S))
    ter_arr[..., 3] = 1.0
    for _ in range(3500):
        px, py = int(rng.integers(0, S)), int(rng.integers(0, S))
        pw, ph = int(rng.integers(2, 6)), int(rng.integers(2, 6))
        c_choice = rng.random()
        col = [0.48, 0.56, 0.44] if c_choice < 0.35 else ([0.16, 0.25, 0.19] if c_choice < 0.7 else [0.72, 0.75, 0.64])
        ter_arr[py:min(S, py + ph), px:min(S, px + pw), :3] = col
    img_green_floor = make_packed_image("tex_green_terrazzo", S, S, np.clip(ter_arr, 0.0, 1.0))

    # Quilted diamond stainless steel
    q_arr = np.zeros((S, S, 4), dtype=np.float32)
    u_px = np.arange(S)[None, :]
    v_px = np.arange(S)[:, None]
    d1 = np.abs(((u_px + v_px) % 32) - 16) / 16.0
    d2 = np.abs(((u_px - v_px) % 32) - 16) / 16.0
    seam = (d1 < 0.12) | (d2 < 0.12)
    pillow = np.sqrt(np.clip(d1 * d2, 0.0, 1.0))
    val = np.where(seam, 0.44, 0.62 + 0.18 * pillow)
    q_arr[..., 0] = val * 0.96
    q_arr[..., 1] = val * 0.99
    q_arr[..., 2] = val * 1.01
    q_arr[..., 3] = 1.0
    img_quilt = make_packed_image("tex_quilted_steel", S, S, np.clip(q_arr, 0.0, 1.0))

    # Retro speckled Formica
    f_arr = np.zeros((S, S, 4), dtype=np.float32)
    f_arr[..., 0] = 0.76 + rng.uniform(-0.015, 0.015, (S, S))
    f_arr[..., 1] = 0.75 + rng.uniform(-0.015, 0.015, (S, S))
    f_arr[..., 2] = 0.70 + rng.uniform(-0.015, 0.015, (S, S))
    f_arr[..., 3] = 1.0
    for _ in range(1800):
        px, py = int(rng.integers(0, S)), int(rng.integers(0, S))
        sz = int(rng.integers(1, 4))
        col = [0.54, 0.56, 0.52] if rng.random() < 0.6 else [0.88, 0.87, 0.83]
        f_arr[py:min(S, py + sz), px:min(S, px + sz), :3] = col
    img_formica = make_packed_image("tex_formica", S, S, np.clip(f_arr, 0.0, 1.0))

    # Concrete
    c_arr = np.zeros((S, S, 4), dtype=np.float32)
    grain = rng.normal(0.0, 0.035, (S, S)).astype(np.float32)
    blotch = np.sin(xs * 6.28 * 2) * np.cos(ys * 6.28 * 2) * 0.025
    c_arr[..., 0] = 0.37 + grain + blotch
    c_arr[..., 1] = 0.37 + grain + blotch
    c_arr[..., 2] = 0.35 + grain + blotch
    c_arr[..., 3] = 1.0
    img_concrete = make_packed_image("tex_concrete", S, S, np.clip(c_arr, 0.0, 1.0))

    # Wood grain
    w_arr = np.zeros((S, S, 4), dtype=np.float32)
    ring = 0.5 + 0.5 * np.sin(ys * 60.0 + np.sin(xs * 12.0) * 2.2)
    w_arr[..., 0] = 0.34 + 0.09 * ring + rng.uniform(-0.015, 0.015, (S, S))
    w_arr[..., 1] = 0.23 + 0.06 * ring + rng.uniform(-0.012, 0.012, (S, S))
    w_arr[..., 2] = 0.15 + 0.04 * ring + rng.uniform(-0.01, 0.01, (S, S))
    w_arr[..., 3] = 1.0
    img_wood = make_packed_image("tex_wood", S, S, np.clip(w_arr, 0.0, 1.0))

    # Slatted Venetian Blinds (RGBA)
    BS = 256
    bl_arr = np.zeros((BS, BS, 4), dtype=np.float32)
    for y in range(int(BS * 0.38), BS):
        ym = y % 12
        if ym < 7:
            shade = 0.82 - 0.12 * (ym / 7.0)
            bl_arr[y, :, :3] = [shade, shade * 0.98, shade * 0.92]
            bl_arr[y, :, 3] = 0.92
        elif ym == 7:
            bl_arr[y, :, :3] = [0.28, 0.27, 0.24]
            bl_arr[y, :, 3] = 0.45
    for cx in (42, 128, 214):
        bl_arr[int(BS * 0.38):, cx:cx + 2, :3] = [0.65, 0.63, 0.58]
        bl_arr[int(BS * 0.38):, cx:cx + 2, 3] = 0.85
    img_blinds = make_packed_image("tex_venetian_blinds", BS, BS, bl_arr)

    # Illuminated "Mel's DINER" Fridge Marquee
    MW, MH = 512, 160
    m_arr = np.zeros((MH, MW, 4), dtype=np.float32)
    m_arr[..., :3] = [0.96, 0.92, 0.85]
    m_arr[..., 3] = 1.0
    m_arr[:12, :, :3] = [0.64, 0.13, 0.10]
    m_arr[-12:, :, :3] = [0.64, 0.13, 0.10]
    m_arr[:, :12, :3] = [0.64, 0.13, 0.10]
    m_arr[:, -12:, :3] = [0.64, 0.13, 0.10]
    m_arr[18:22, 18:-18, :3] = [0.16, 0.49, 0.46]
    m_arr[-22:-18, 18:-18, :3] = [0.16, 0.49, 0.46]
    draw_text(m_arr, "MEL'S", 132, 82, 7, 10, [0.72, 0.13, 0.10, 1.0], italic=True)
    draw_text(m_arr, "DINER", 350, 82, 8, 10, [0.13, 0.44, 0.41, 1.0], italic=False)
    img_mels = make_packed_image("tex_mels_sign", MW, MH, m_arr)

    # Retro Wall Menu Board
    MBW, MBH = 512, 256
    mb_arr = np.zeros((MBH, MBW, 4), dtype=np.float32)
    mb_arr[..., :3] = [0.09, 0.10, 0.11]
    mb_arr[..., 3] = 1.0
    for y in range(0, MBH, 8):
        mb_arr[y:y + 1, :, :3] = [0.05, 0.055, 0.06]
    mb_arr[-48:-10, 16:-16, :3] = [0.85, 0.80, 0.68]
    draw_text(mb_arr, "MEL'S DINER MENU", 256, 226, 4, 4, [0.65, 0.14, 0.11, 1.0])
    draw_text(mb_arr, "HOT COFFEE     1.25", 256, 172, 3, 3, [0.92, 0.88, 0.78, 1.0])
    draw_text(mb_arr, "CHERRY PIE     2.50", 256, 136, 3, 3, [0.92, 0.88, 0.78, 1.0])
    draw_text(mb_arr, "PANCAKE STACK  3.75", 256, 100, 3, 3, [0.92, 0.88, 0.78, 1.0])
    draw_text(mb_arr, "DINER BURGER   4.50", 256, 64, 3, 3, [0.92, 0.88, 0.78, 1.0])
    draw_text(mb_arr, "BLUE PLATE     5.25", 256, 28, 3, 3, [0.95, 0.78, 0.42, 1.0])
    img_menu = make_packed_image("tex_menu_board", MBW, MBH, mb_arr)

    # =========================================================================
    # 2. SHARED MATERIALS (calibrated for Three.js without scene.environment)
    # =========================================================================
    def make_mat(name, base_color=(0.8, 0.8, 0.8, 1.0), metallic=0.0, roughness=0.5,
                 emission_color=(0.0, 0.0, 0.0, 1.0), emission_strength=0.0,
                 alpha=1.0, image=None, emit_image=False, double_sided=False):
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
            if image.channels == 4 and alpha < 1.0:
                links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            if emit_image and "Emission Color" in bsdf.inputs:
                links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        return mat

    MATS = {
        "Mat_TealRibbed": make_mat("Mat_TealRibbed", metallic=0.25, roughness=0.52, image=img_teal),
        "Mat_TealPaint": make_mat("Mat_TealPaint", (0.14, 0.43, 0.40, 1.0), metallic=0.08, roughness=0.62),
        "Mat_Chrome": make_mat("Mat_Chrome", (0.82, 0.85, 0.87, 1.0), metallic=0.72, roughness=0.24),
        "Mat_Brass": make_mat("Mat_Brass", (0.76, 0.60, 0.28, 1.0), metallic=0.68, roughness=0.30),
        "Mat_Fascia": make_mat("Mat_Fascia", (0.76, 0.78, 0.75, 1.0), metallic=0.38, roughness=0.42),
        "Mat_Concrete": make_mat("Mat_Concrete", metallic=0.0, roughness=0.92, image=img_concrete),
        "Mat_StepConcrete": make_mat("Mat_StepConcrete", (0.45, 0.46, 0.43, 1.0), metallic=0.0, roughness=0.90),
        "Mat_RoofMembrane": make_mat("Mat_RoofMembrane", (0.18, 0.19, 0.20, 1.0), metallic=0.0, roughness=0.94),
        "Mat_DarkSteel": make_mat("Mat_DarkSteel", (0.14, 0.16, 0.18, 1.0), metallic=0.58, roughness=0.46),
        "Mat_RedNeon": make_mat("Mat_RedNeon", (1.0, 0.18, 0.14, 1.0), roughness=0.22,
                                emission_color=(1.0, 0.12, 0.08, 1.0), emission_strength=2.2),
        "Mat_OpenNeon": make_mat("Mat_OpenNeon", (0.25, 0.88, 1.0, 1.0), roughness=0.22,
                                 emission_color=(0.18, 0.80, 1.0, 1.0), emission_strength=2.0),
        "Mat_WarmGlobe": make_mat("Mat_WarmGlobe", (1.0, 0.88, 0.66, 1.0), roughness=0.24,
                                  emission_color=(1.0, 0.64, 0.26, 1.0), emission_strength=1.6),
        "Mat_MelsSign": make_mat("Mat_MelsSign", roughness=0.28, emission_strength=1.1, image=img_mels, emit_image=True),
        "Mat_MenuBoard": make_mat("Mat_MenuBoard", roughness=0.45, image=img_menu),
        "Mat_FridgeGlow": make_mat("Mat_FridgeGlow", (1.0, 0.97, 0.90, 1.0), roughness=0.28,
                                   emission_color=(1.0, 0.95, 0.86, 1.0), emission_strength=0.95),
        "Mat_RadioDial": make_mat("Mat_RadioDial", (1.0, 0.80, 0.44, 1.0), roughness=0.25,
                                  emission_color=(1.0, 0.58, 0.16, 1.0), emission_strength=0.0),
        "Mat_InteriorWall": make_mat("Mat_InteriorWall", (0.82, 0.78, 0.70, 1.0), roughness=0.86,
                                     emission_color=(0.38, 0.27, 0.12, 1.0), emission_strength=0.0),
        "Mat_StorageWall": make_mat("Mat_StorageWall", (0.56, 0.53, 0.46, 1.0), roughness=0.94,
                                    emission_color=(0.31, 0.22, 0.10, 1.0), emission_strength=0.0),
        "Mat_Ceiling": make_mat("Mat_Ceiling", (0.85, 0.81, 0.72, 1.0), roughness=0.90,
                                emission_color=(0.42, 0.29, 0.13, 1.0), emission_strength=0.0),
        "Mat_CheckerFloor": make_mat("Mat_CheckerFloor", roughness=0.42, image=img_checker),
        "Mat_GreenFloor": make_mat("Mat_GreenFloor", roughness=0.48, image=img_green_floor),
        "Mat_StorageFloor": make_mat("Mat_StorageFloor", (0.36, 0.35, 0.32, 1.0), roughness=0.94),
        "Mat_QuiltedSteel": make_mat("Mat_QuiltedSteel", metallic=0.62, roughness=0.34, image=img_quilt),
        "Mat_Formica": make_mat("Mat_Formica", roughness=0.30, image=img_formica),
        "Mat_Vinyl": make_mat("Mat_Vinyl", (0.44, 0.48, 0.51, 1.0), metallic=0.05, roughness=0.40),
        "Mat_VinylPiping": make_mat("Mat_VinylPiping", (0.88, 0.86, 0.81, 1.0), roughness=0.45),
        "Mat_Wood": make_mat("Mat_Wood", roughness=0.78, image=img_wood),
        "Mat_CrateWood": make_mat("Mat_CrateWood", (0.58, 0.44, 0.28, 1.0), roughness=0.90),
        "Mat_Cardboard": make_mat("Mat_Cardboard", (0.52, 0.41, 0.29, 1.0), roughness=0.93),
        "Mat_RedCondiment": make_mat("Mat_RedCondiment", (0.70, 0.12, 0.09, 1.0), roughness=0.36),
        "Mat_YellowCondiment": make_mat("Mat_YellowCondiment", (0.84, 0.62, 0.14, 1.0), roughness=0.36),
        "Mat_PieCrust": make_mat("Mat_PieCrust", (0.76, 0.50, 0.22, 1.0), roughness=0.72),
        "Mat_PieFilling": make_mat("Mat_PieFilling", (0.44, 0.06, 0.08, 1.0), roughness=0.25),
        "Mat_CeramicCream": make_mat("Mat_CeramicCream", (0.92, 0.89, 0.84, 1.0), roughness=0.30),
        "Mat_CeramicMustard": make_mat("Mat_CeramicMustard", (0.86, 0.68, 0.18, 1.0), roughness=0.32),
        "Mat_CeramicTeal": make_mat("Mat_CeramicTeal", (0.38, 0.58, 0.57, 1.0), roughness=0.32),
        "Mat_CeramicRust": make_mat("Mat_CeramicRust", (0.72, 0.34, 0.24, 1.0), roughness=0.34),
        "Mat_FreezerWhite": make_mat("Mat_FreezerWhite", (0.88, 0.89, 0.85, 1.0), roughness=0.38),
        "Mat_SuitcaseLeather": make_mat("Mat_SuitcaseLeather", (0.32, 0.19, 0.13, 1.0), roughness=0.72),
        "Mat_SuitcaseNavy": make_mat("Mat_SuitcaseNavy", (0.18, 0.25, 0.31, 1.0), roughness=0.76),
        "Mat_Soil": make_mat("Mat_Soil", (0.19, 0.16, 0.11, 1.0), roughness=0.98),
        "Mat_Foliage": make_mat("Mat_Foliage", (0.24, 0.34, 0.15, 1.0), roughness=0.90),
        "Mat_Glass": make_mat("Mat_Glass", (0.56, 0.68, 0.70, 1.0), metallic=0.15, roughness=0.08,
                              emission_color=(1.0, 0.68, 0.28, 1.0), emission_strength=0.0,
                              alpha=0.24, double_sided=True),
        "Mat_Blinds": make_mat("Mat_Blinds", roughness=0.78, alpha=0.90, image=img_blinds, double_sided=True),
        "Mat_WaterJug": make_mat("Mat_WaterJug", (0.40, 0.68, 0.82, 1.0), roughness=0.18,
                                 alpha=0.72, double_sided=True),
    }

    # =========================================================================
    # 3. BMESH BUILDER (Bevel-safe + preserves open quad normals)
    # =========================================================================
    class DinerMeshBuilder:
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

        def add_box(self, sx, sy, sz, cx, cy, cz, mat_name, bevel=0.0, rot=(0, 0, 0), uv_scale=0.5):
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

        def add_pipe(self, pts, radius, segs, mat_name):
            mid = self._mat_idx(mat_name)
            for i in range(len(pts) - 1):
                a = Vector(pts[i])
                b = Vector(pts[i + 1])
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

    FLOOR_Y = 0.62
    CEIL_Y = 3.68

    # Build ALL static geometry directly into one Diner_Static mesh & one Diner_Transparent mesh
    # (avoids bpy.ops.object.join operator crashes!)
    sb = DinerMeshBuilder(col_static, "Diner_Static")
    tb = DinerMeshBuilder(col_trans, "Diner_Transparent")

    # =========================================================================
    # 4. EXTERIOR SHELL, FLOORS, STEPS, ROOF & NEON
    # =========================================================================
    sb.add_box(18.24, 8.84, 1.06, -0.1, 0.2, 0.0, "Mat_Concrete", bevel=0.02, uv_scale=0.35)
    sb.add_box(4.44, 2.44, 1.06, -3.4, -5.4, 0.0, "Mat_Concrete", bevel=0.02, uv_scale=0.35)
    sb.add_box(13.04, 5.04, 1.06, -2.1, 7.1, 0.0, "Mat_Concrete", bevel=0.02, uv_scale=0.35)

    sb.add_box(18.0, 5.58, 0.08, -0.1, -1.39, FLOOR_Y - 0.04, "Mat_CheckerFloor", uv_scale=0.45)
    sb.add_box(4.2, 2.36, 0.08, -3.4, -5.36, FLOOR_Y - 0.04, "Mat_CheckerFloor", uv_scale=0.45)
    sb.add_box(18.0, 3.14, 0.08, -0.1, 2.97, FLOOR_Y - 0.04, "Mat_GreenFloor", uv_scale=0.4)
    sb.add_box(12.8, 4.88, 0.08, -2.1, 7.1, FLOOR_Y - 0.04, "Mat_StorageFloor", uv_scale=0.35)
    sb.add_box(1.32, 0.12, 0.08, -4.2, 4.6, FLOOR_Y - 0.04, "Mat_Chrome", bevel=0.006)

    def add_wedge_step(cx, cy, r_outer, h, ang_start, ang_end, segs=18):
        mid = sb._mat_idx("Mat_StepConcrete")
        verts_bot, verts_top = [], []
        c_bot = sb.bm.verts.new(Vector((cx, cy, 0.0)))
        c_top = sb.bm.verts.new(Vector((cx, cy, h)))
        for i in range(segs + 1):
            t = ang_start + (ang_end - ang_start) * (i / segs)
            px = cx + r_outer * math.sin(t)
            py = cy - r_outer * math.cos(t)
            verts_bot.append(sb.bm.verts.new(Vector((px, py, 0.0))))
            verts_top.append(sb.bm.verts.new(Vector((px, py, h))))
        new_faces = []
        for i in range(segs):
            new_faces.append(sb.bm.faces.new((c_top, verts_top[i], verts_top[i + 1])))
            new_faces.append(sb.bm.faces.new((c_bot, verts_bot[i + 1], verts_bot[i])))
            new_faces.append(sb.bm.faces.new((verts_bot[i], verts_bot[i + 1], verts_top[i + 1], verts_top[i])))
        new_faces.append(sb.bm.faces.new((c_bot, verts_bot[0], verts_top[0], c_top)))
        new_faces.append(sb.bm.faces.new((c_top, verts_top[-1], verts_bot[-1], c_bot)))
        for f in new_faces:
            f.material_index = mid
            f.normal_update()
        sb._apply_box_uv(new_faces, scale=0.45)

    for r, h in zip([3.15, 2.65, 2.15, 1.65], [0.16, 0.32, 0.48, FLOOR_Y]):
        add_wedge_step(-1.25, -4.15, r, h, 0.0, math.pi * 0.55, segs=18)

    for ang in (0.03 * math.pi, 0.52 * math.pi):
        p_bot = (-1.25 + 3.02 * math.sin(ang), -4.15 - 3.02 * math.cos(ang), 0.16)
        p_top = (-1.25 + 1.55 * math.sin(ang), -4.15 - 1.55 * math.cos(ang), FLOOR_Y)
        sb.add_cyl(0.024, 0.024, 0.86, 8, p_bot[0], p_bot[1], p_bot[2] + 0.43, "Mat_Chrome")
        sb.add_cyl(0.024, 0.024, 0.86, 8, p_top[0], p_top[1], p_top[2] + 0.43, "Mat_Chrome")
        sb.add_pipe([(p_bot[0], p_bot[1], p_bot[2] + 0.84), (p_top[0], p_top[1], p_top[2] + 0.84)], 0.026, 8, "Mat_Chrome")

    sb.add_box(4.5, 1.25, 0.84, -3.48, -7.22, 0.42, "Mat_TealRibbed", bevel=0.015, uv_scale=0.42)
    sb.add_box(4.66, 1.40, 0.12, -3.48, -7.22, 0.90, "Mat_Fascia", bevel=0.02, uv_scale=0.5)
    sb.add_box(4.1, 0.86, 0.08, -3.48, -7.22, 0.94, "Mat_Soil", uv_scale=0.6)
    for wx in [-4.9, -4.15, -3.4, -2.65, -1.9]:
        for dx, dy, dz, r in [(0.0, 0.0, 0.18, 0.24), (-0.18, 0.10, 0.10, 0.18), (0.18, -0.08, 0.12, 0.19), (0.02, 0.04, 0.30, 0.15)]:
            sb.add_sphere(r, 7, 5, wx + dx, -7.22 + dy, 0.96 + dz, "Mat_Foliage", scale=(1.15, 0.92, 0.85))

    for s in range(3):
        sb.add_box(0.42, 1.65, 0.20, 9.25 + (2 - s) * 0.42, 3.4, 0.10 + s * 0.20, "Mat_StepConcrete", bevel=0.012)
    for sy_off in (-0.78, 0.78):
        sb.add_cyl(0.022, 0.022, 0.85, 8, 10.22, 3.4 + sy_off, 0.52, "Mat_DarkSteel")
        sb.add_cyl(0.022, 0.022, 0.85, 8, 9.22, 3.4 + sy_off, 0.94, "Mat_DarkSteel")
        sb.add_pipe([(10.22, 3.4 + sy_off, 0.94), (9.22, 3.4 + sy_off, 1.36)], 0.024, 8, "Mat_DarkSteel")

    sb.add_cyl(0.26, 0.23, 0.76, 12, 9.45, 2.05, 0.38, "Mat_DarkSteel")
    sb.add_cyl(0.28, 0.27, 0.06, 12, 9.45, 2.05, 0.78, "Mat_Chrome")

    for s in range(3):
        sb.add_box(1.70, 0.40, 0.20, -1.8, 9.85 + (2 - s) * 0.40, 0.10 + s * 0.20, "Mat_StepConcrete", bevel=0.012)
    for sx_off in (-0.80, 0.80):
        sb.add_cyl(0.022, 0.022, 0.85, 8, -1.8 + sx_off, 10.78, 0.52, "Mat_DarkSteel")
        sb.add_cyl(0.022, 0.022, 0.85, 8, -1.8 + sx_off, 9.82, 0.94, "Mat_DarkSteel")
        sb.add_pipe([(-1.8 + sx_off, 10.78, 0.94), (-1.8 + sx_off, 9.82, 1.36)], 0.024, 8, "Mat_DarkSteel")

    def add_window_bay(cx, cy, width, orientation='y', with_blinds=True, outward_sign_three=1, draw_start_mullion=True):
        low_h, win_h, top_h = 1.05, 1.72, 0.29
        ext_t, int_t = 0.12, 0.10
        thick = ext_t + int_t
        if orientation == 'y':
            out_y = -outward_sign_three
            sb.add_box(width, ext_t, low_h, cx, cy + out_y * (int_t * 0.5), FLOOR_Y + low_h * 0.5, "Mat_TealRibbed", uv_scale=0.38)
            sb.add_box(width, int_t, low_h, cx, cy - out_y * (ext_t * 0.5), FLOOR_Y + low_h * 0.5, "Mat_InteriorWall", uv_scale=0.4)
            sb.add_box(width, 0.03, 0.12, cx, cy - out_y * (thick * 0.5 + 0.015), FLOOR_Y + 0.06, "Mat_TealPaint")
            for rz in (FLOOR_Y + 0.22, FLOOR_Y + 0.56, FLOOR_Y + 0.90):
                sb.add_box(width, 0.025, 0.032, cx, cy + out_y * (thick * 0.5 + 0.012), rz, "Mat_Chrome", bevel=0.004)
            sb.add_box(width, thick + 0.08, 0.09, cx, cy, FLOOR_Y + low_h + 0.045, "Mat_Chrome", bevel=0.01)
            sb.add_box(width, thick + 0.08, 0.09, cx, cy, FLOOR_Y + low_h + win_h + 0.045, "Mat_Chrome", bevel=0.01)
            sb.add_box(width, ext_t, top_h, cx, cy + out_y * (int_t * 0.5), FLOOR_Y + low_h + win_h + 0.09 + top_h * 0.5, "Mat_TealPaint")
            sb.add_box(width, int_t, top_h, cx, cy - out_y * (ext_t * 0.5), FLOOR_Y + low_h + win_h + 0.09 + top_h * 0.5, "Mat_InteriorWall")
            if draw_start_mullion:
                sb.add_box(0.13, thick + 0.09, low_h + win_h + top_h + 0.08, cx - width * 0.5, cy, FLOOR_Y + 1.54, "Mat_Chrome", bevel=0.012)
            sb.add_box(0.13, thick + 0.09, low_h + win_h + top_h + 0.08, cx + width * 0.5, cy, FLOOR_Y + 1.54, "Mat_Chrome", bevel=0.012)
            if width >= 3.0:
                sb.add_box(0.055, thick + 0.04, win_h + 0.02, cx, cy, FLOOR_Y + low_h + 0.045 + win_h * 0.5, "Mat_Chrome", bevel=0.005)
            z0 = FLOOR_Y + low_h + 0.09
            z1 = z0 + win_h - 0.09
            x0 = cx - (width - 0.14) * 0.5
            x1 = cx + (width - 0.14) * 0.5
            tb.add_quad_uv((x0, cy, z0), (x1, cy, z0), (x1, cy, z1), (x0, cy, z1), "Mat_Glass")
            if with_blinds:
                by_b = cy - out_y * 0.14
                bx0 = cx - (width - 0.22) * 0.5
                bx1 = cx + (width - 0.22) * 0.5
                bz0, bz1 = z0 + 0.04, z1 - 0.02
                sb.add_box(width - 0.20, 0.055, 0.055, cx, by_b, bz1 + 0.01, "Mat_Chrome", bevel=0.005)
                tb.add_quad_uv((bx0, by_b, bz0), (bx1, by_b, bz0), (bx1, by_b, bz1), (bx0, by_b, bz1), "Mat_Blinds")
        else:
            out_x = outward_sign_three
            sb.add_box(ext_t, width, low_h, cx + out_x * (int_t * 0.5), cy, FLOOR_Y + low_h * 0.5, "Mat_TealRibbed", uv_scale=0.38)
            sb.add_box(int_t, width, low_h, cx - out_x * (ext_t * 0.5), cy, FLOOR_Y + low_h * 0.5, "Mat_InteriorWall", uv_scale=0.4)
            sb.add_box(0.03, width, 0.12, cx - out_x * (thick * 0.5 + 0.015), cy, FLOOR_Y + 0.06, "Mat_TealPaint")
            for rz in (FLOOR_Y + 0.22, FLOOR_Y + 0.56, FLOOR_Y + 0.90):
                sb.add_box(0.025, width, 0.032, cx + out_x * (thick * 0.5 + 0.012), cy, rz, "Mat_Chrome", bevel=0.004)
            sb.add_box(thick + 0.08, width, 0.09, cx, cy, FLOOR_Y + low_h + 0.045, "Mat_Chrome", bevel=0.01)
            sb.add_box(thick + 0.08, width, 0.09, cx, cy, FLOOR_Y + low_h + win_h + 0.045, "Mat_Chrome", bevel=0.01)
            sb.add_box(ext_t, width, top_h, cx + out_x * (int_t * 0.5), cy, FLOOR_Y + low_h + win_h + 0.09 + top_h * 0.5, "Mat_TealPaint")
            sb.add_box(int_t, width, top_h, cx - out_x * (ext_t * 0.5), cy, FLOOR_Y + low_h + win_h + 0.09 + top_h * 0.5, "Mat_InteriorWall")
            if draw_start_mullion:
                sb.add_box(thick + 0.09, 0.13, low_h + win_h + top_h + 0.08, cx, cy - width * 0.5, FLOOR_Y + 1.54, "Mat_Chrome", bevel=0.012)
            sb.add_box(thick + 0.09, 0.13, low_h + win_h + top_h + 0.08, cx, cy + width * 0.5, FLOOR_Y + 1.54, "Mat_Chrome", bevel=0.012)
            if width >= 3.0:
                sb.add_box(thick + 0.04, 0.055, win_h + 0.02, cx, cy, FLOOR_Y + low_h + 0.045 + win_h * 0.5, "Mat_Chrome", bevel=0.005)
            z0 = FLOOR_Y + low_h + 0.09
            z1 = z0 + win_h - 0.09
            y0 = cy - (width - 0.14) * 0.5
            y1 = cy + (width - 0.14) * 0.5
            tb.add_quad_uv((cx, y0, z0), (cx, y1, z0), (cx, y1, z1), (cx, y0, z1), "Mat_Glass")
            if with_blinds:
                bx_b = cx - out_x * 0.14
                by0 = cy - (width - 0.22) * 0.5
                by1 = cy + (width - 0.22) * 0.5
                bz0, bz1 = z0 + 0.04, z1 - 0.02
                sb.add_box(0.055, width - 0.20, 0.055, bx_b, cy, bz1 + 0.01, "Mat_Chrome", bevel=0.005)
                tb.add_quad_uv((bx_b, by0, bz0), (bx_b, by1, bz0), (bx_b, by1, bz1), (bx_b, by0, bz1), "Mat_Blinds")

    def add_dual_wall(sx, sy, sz, cx, cy, cz, ext_mat, int_mat, face_axis, outward_sign_three):
        if face_axis == 'y':
            out_y = -outward_sign_three
            half = sy * 0.5
            sb.add_box(sx, half, sz, cx, cy + out_y * half * 0.5, cz, ext_mat, uv_scale=0.38)
            sb.add_box(sx, half, sz, cx, cy - out_y * half * 0.5, cz, int_mat, uv_scale=0.4)
            if ext_mat == "Mat_TealRibbed":
                for rz in (FLOOR_Y + 0.25, FLOOR_Y + 0.90, FLOOR_Y + 1.95):
                    sb.add_box(sx, 0.025, 0.032, cx, cy + out_y * (half + 0.012), rz, "Mat_Chrome", bevel=0.004)
        else:
            out_x = outward_sign_three
            half = sx * 0.5
            sb.add_box(half, sy, sz, cx + out_x * half * 0.5, cy, cz, ext_mat, uv_scale=0.38)
            sb.add_box(half, sy, sz, cx - out_x * half * 0.5, cy, cz, int_mat, uv_scale=0.4)
            if ext_mat == "Mat_TealRibbed":
                for rz in (FLOOR_Y + 0.25, FLOOR_Y + 0.90, FLOOR_Y + 1.95):
                    sb.add_box(0.025, sy, 0.032, cx + out_x * (half + 0.012), cy, rz, "Mat_Chrome", bevel=0.004)

    add_window_bay(-8.3, -4.2, 1.8, 'y', True, 1, True)
    add_window_bay(-6.5, -4.2, 1.8, 'y', True, 1, False)

    sb.add_box(0.68, 0.04, 0.32, -6.5, -3.94, 2.18, "Mat_DarkSteel", bevel=0.008)
    sb.add_box(0.60, 0.025, 0.03, -6.5, -3.97, 2.31, "Mat_OpenNeon")
    sb.add_box(0.60, 0.025, 0.03, -6.5, -3.97, 2.05, "Mat_OpenNeon")
    sb.add_box(0.03, 0.025, 0.26, -6.78, -3.97, 2.18, "Mat_OpenNeon")
    sb.add_box(0.03, 0.025, 0.26, -6.22, -3.97, 2.18, "Mat_OpenNeon")
    sb.add_box(0.42, 0.025, 0.14, -6.5, -3.97, 2.18, "Mat_RedNeon")

    add_window_bay(-3.4, -6.6, 4.4, 'y', True, 1, True)
    add_window_bay(-5.6, -5.4, 2.4, 'x', True, -1, True)

    sb.add_box(0.24, 0.58, 3.06, -1.2, -6.31, FLOOR_Y + 1.53, "Mat_Chrome", bevel=0.015)
    sb.add_box(0.24, 0.58, 3.06, -1.2, -4.49, FLOOR_Y + 1.53, "Mat_Chrome", bevel=0.015)
    sb.add_box(0.24, 1.24, 0.82, -1.2, -5.40, FLOOR_Y + 2.65, "Mat_TealPaint", bevel=0.01)
    sb.add_box(0.26, 1.32, 0.07, -1.2, -5.40, FLOOR_Y + 2.26, "Mat_Chrome", bevel=0.008)

    add_window_bay(0.5, -4.2, 3.4, 'y', True, 1, False)
    add_window_bay(3.9, -4.2, 3.4, 'y', True, 1, False)
    add_window_bay(7.3, -4.2, 3.4, 'y', True, 1, False)

    add_window_bay(9.0, -3.05, 2.3, 'x', False, 1, True)
    add_window_bay(9.0, -0.75, 2.3, 'x', False, 1, False)
    add_window_bay(9.0, 1.40, 2.0, 'x', False, 1, False)
    sb.add_box(0.24, 0.38, 3.06, 9.0, 2.59, FLOOR_Y + 1.53, "Mat_Chrome", bevel=0.012)
    add_dual_wall(0.24, 0.58, 3.06, 9.0, 4.31, FLOOR_Y + 1.53, "Mat_TealRibbed", "Mat_InteriorWall", 'x', 1)
    sb.add_box(0.24, 1.24, 0.84, 9.0, 3.40, FLOOR_Y + 2.64, "Mat_TealPaint", bevel=0.01)

    add_window_bay(-9.2, -2.4, 3.4, 'x', True, -1, True)
    add_dual_wall(0.24, 5.3, 3.06, -9.2, 1.95, FLOOR_Y + 1.53, "Mat_TealRibbed", "Mat_InteriorWall", 'x', -1)

    for px, py in [(-9.2, -4.2), (9.0, -4.2), (9.0, 4.6), (-9.2, 4.6), (-5.6, -6.6), (-1.2, -6.6)]:
        sb.add_cyl(0.16, 0.16, 3.10, 12, px, py, FLOOR_Y + 1.55, "Mat_Chrome")

    add_dual_wall(4.35, 0.24, 3.06, -7.02, 4.6, FLOOR_Y + 1.53, "Mat_StorageWall", "Mat_InteriorWall", 'y', -1)
    add_dual_wall(7.95, 0.24, 3.06, 0.425, 4.6, FLOOR_Y + 1.53, "Mat_StorageWall", "Mat_InteriorWall", 'y', -1)
    add_dual_wall(4.6, 0.24, 3.06, 6.7, 4.6, FLOOR_Y + 1.53, "Mat_TealRibbed", "Mat_InteriorWall", 'y', -1)
    sb.add_box(1.3, 0.24, 0.82, -4.2, 4.6, FLOOR_Y + 2.65, "Mat_TealPaint")
    sb.add_box(0.08, 0.28, 2.26, -4.89, 4.6, FLOOR_Y + 1.13, "Mat_Chrome")
    sb.add_box(0.08, 0.28, 2.26, -3.51, 4.6, FLOOR_Y + 1.13, "Mat_Chrome")

    add_dual_wall(0.24, 5.0, 3.06, -8.6, 7.1, FLOOR_Y + 1.53, "Mat_TealRibbed", "Mat_StorageWall", 'x', -1)
    add_dual_wall(0.24, 5.0, 3.06, 4.4, 7.1, FLOOR_Y + 1.53, "Mat_TealRibbed", "Mat_StorageWall", 'x', 1)
    add_dual_wall(6.2, 0.24, 3.06, -5.5, 9.6, FLOOR_Y + 1.53, "Mat_TealRibbed", "Mat_StorageWall", 'y', -1)
    add_dual_wall(5.6, 0.24, 3.06, 1.6, 9.6, FLOOR_Y + 1.53, "Mat_TealRibbed", "Mat_StorageWall", 'y', -1)
    sb.add_box(1.2, 0.24, 0.82, -1.8, 9.6, FLOOR_Y + 2.65, "Mat_TealPaint")
    sb.add_box(0.08, 0.28, 2.24, -2.44, 9.6, FLOOR_Y + 1.12, "Mat_DarkSteel")
    sb.add_box(0.08, 0.28, 2.24, -1.16, 9.6, FLOOR_Y + 1.12, "Mat_DarkSteel")

    for lx, ly, lz, ang in [(9.22, 3.4, FLOOR_Y + 2.68, 0.0), (-1.8, 9.82, FLOOR_Y + 2.68, math.pi * 0.5)]:
        dx, dy = math.cos(ang) * 0.28, math.sin(ang) * 0.28
        sb.add_pipe([(lx - dx * 0.5, ly - dy * 0.5, lz), (lx + dx, ly + dy, lz + 0.10), (lx + dx, ly + dy, lz - 0.06)], 0.02, 6, "Mat_DarkSteel")
        sb.add_cyl(0.04, 0.16, 0.12, 10, lx + dx, ly + dy, lz - 0.10, "Mat_DarkSteel")
        sb.add_sphere(0.06, 8, 6, lx + dx, ly + dy, lz - 0.15, "Mat_WarmGlobe")

    sb.add_box(19.4, 10.0, 0.14, -0.1, 0.2, CEIL_Y + 0.07, "Mat_Ceiling", uv_scale=0.35)
    sb.add_box(19.6, 10.2, 0.64, -0.1, 0.2, CEIL_Y + 0.48, "Mat_Fascia", bevel=0.025, uv_scale=0.3)
    sb.add_box(19.0, 9.6, 0.14, -0.1, 0.2, CEIL_Y + 0.87, "Mat_RoofMembrane", bevel=0.015, uv_scale=0.35)
    for fz in (CEIL_Y + 0.30, CEIL_Y + 0.48, CEIL_Y + 0.66):
        sb.add_box(19.74, 10.34, 0.055, -0.1, 0.2, fz, "Mat_Chrome", bevel=0.008)

    sb.add_box(5.6, 3.6, 0.72, -3.4, -5.5, CEIL_Y + 0.56, "Mat_Fascia", bevel=0.025)
    for fz in (CEIL_Y + 0.40, CEIL_Y + 0.58, CEIL_Y + 0.76):
        sb.add_box(5.74, 3.74, 0.06, -3.4, -5.5, fz, "Mat_Chrome", bevel=0.008)
    sb.add_cyl(0.22, 0.22, 0.04, 12, -1.8, -5.4, CEIL_Y + 0.19, "Mat_WarmGlobe")

    neon_y = CEIL_Y + 0.84
    sb.add_pipe([
        (-6.28, -4.84, neon_y + 0.12),
        (-6.28, -7.36, neon_y + 0.12),
        (-0.52, -7.36, neon_y + 0.12),
        (-0.52, -4.84, neon_y + 0.12),
    ], 0.042, 8, "Mat_RedNeon")
    sb.add_pipe([(-9.92, 4.90, neon_y), (-9.92, -4.94, neon_y), (-6.28, -4.94, neon_y)], 0.042, 8, "Mat_RedNeon")
    sb.add_pipe([(-0.52, -4.94, neon_y), (9.74, -4.94, neon_y), (9.74, 4.90, neon_y)], 0.042, 8, "Mat_RedNeon")
    for sx in (-8.5, -6.5, -5.0, -3.4, -1.8, 0.8, 3.9, 7.0, 9.4):
        sy = -7.32 if -6.0 <= sx <= -0.8 else -4.90
        sz = neon_y + 0.12 if -6.0 <= sx <= -0.8 else neon_y
        sb.add_box(0.05, 0.12, 0.05, sx, sy + 0.05, sz, "Mat_DarkSteel")

    sb.add_box(13.4, 5.4, 0.14, -2.1, 7.1, CEIL_Y + 0.07, "Mat_Ceiling", uv_scale=0.35)
    sb.add_box(13.6, 5.6, 0.40, -2.1, 7.1, CEIL_Y + 0.36, "Mat_Fascia", bevel=0.02)
    sb.add_box(13.0, 5.1, 0.12, -2.1, 7.1, CEIL_Y + 0.63, "Mat_RoofMembrane", uv_scale=0.35)

    hz = CEIL_Y + 0.94
    sb.add_box(2.15, 1.75, 0.95, 3.8, 2.2, hz + 0.475, "Mat_Fascia", bevel=0.02)
    sb.add_box(2.22, 1.82, 0.08, 3.8, 2.2, hz + 0.96, "Mat_Chrome", bevel=0.01)
    for lz in (hz + 0.25, hz + 0.45, hz + 0.65):
        sb.add_box(0.06, 1.25, 0.07, 4.88, 2.2, lz, "Mat_DarkSteel")
        sb.add_box(1.45, 0.06, 0.07, 3.8, 1.32, lz, "Mat_DarkSteel")
    sb.add_cyl(0.52, 0.56, 0.16, 16, 3.8, 2.2, hz + 1.05, "Mat_DarkSteel")
    for b in range(4):
        ang = b * math.pi * 0.5
        sb.add_box(0.42, 0.11, 0.02, 3.8 + math.cos(ang) * 0.22, 2.2 + math.sin(ang) * 0.22, hz + 1.06, "Mat_Chrome", rot=(0.25, 0, ang))
    sb.add_box(0.65, 0.55, 0.45, 2.55, 2.2, hz + 0.225, "Mat_Fascia", bevel=0.01)

    sb.add_cyl(0.30, 0.34, 0.65, 12, 0.2, 3.0, hz + 0.325, "Mat_Chrome")
    sb.add_cyl(0.52, 0.28, 0.26, 14, 0.2, 3.0, hz + 0.72, "Mat_Chrome")
    sb.add_cyl(0.08, 0.08, 0.75, 8, -3.8, 3.6, hz + 0.375, "Mat_DarkSteel")
    sb.add_cyl(0.07, 0.07, 0.55, 8, -5.2, 7.6, CEIL_Y + 0.95, "Mat_DarkSteel")

    sign_cx, sign_cy, sign_cz = -3.4, -5.35, CEIL_Y + 0.98
    for ry in (sign_cz + 0.38, sign_cz + 1.15):
        sb.add_box(5.8, 0.09, 0.09, sign_cx, sign_cy + 0.22, ry, "Mat_DarkSteel", bevel=0.008)
    for sx in (-5.6, -3.4, -1.2):
        sb.add_box(0.10, 0.10, 1.68, sx, sign_cy + 0.22, sign_cz + 0.78, "Mat_DarkSteel", bevel=0.008)
        sb.add_box(0.28, 0.28, 0.05, sx, sign_cy + 0.22, sign_cz - 0.04, "Mat_DarkSteel")
        sb.add_pipe([(sx, sign_cy + 0.22, sign_cz + 1.48), (sx, sign_cy + 1.38, sign_cz - 0.02)], 0.045, 6, "Mat_DarkSteel")
        sb.add_box(0.24, 0.24, 0.05, sx, sign_cy + 1.38, sign_cz - 0.04, "Mat_DarkSteel")

    # =========================================================================
    # 5. RETRO 1950s DINING INTERIOR (COUNTER, STOOLS, MUGS, FRIDGE, BOOTHS)
    # =========================================================================
    # Footrest platform: green terrazzo top at FLOOR_Y + 0.14, chrome edge trim slightly lower
    sb.add_box(8.4, 1.35, 0.14, 1.3, 0.55, FLOOR_Y + 0.07, "Mat_GreenFloor", bevel=0.01, uv_scale=0.4)
    sb.add_box(8.44, 1.39, 0.04, 1.3, 0.55, FLOOR_Y + 0.112, "Mat_Chrome", bevel=0.004)

    sb.add_box(7.80, 0.72, 0.96, 1.3, 1.35, FLOOR_Y + 0.54, "Mat_QuiltedSteel", bevel=0.012, uv_scale=0.55)
    sb.add_box(7.82, 0.74, 0.11, 1.3, 1.35, FLOOR_Y + 0.18, "Mat_Chrome")
    sb.add_box(0.09, 0.75, 0.96, -2.64, 1.35, FLOOR_Y + 0.54, "Mat_TealPaint", bevel=0.01)
    sb.add_box(0.09, 0.75, 0.96, 5.24, 1.35, FLOOR_Y + 0.54, "Mat_TealPaint", bevel=0.01)

    sb.add_box(8.05, 0.98, 0.08, 1.3, 1.28, FLOOR_Y + 1.07, "Mat_Formica", bevel=0.015, uv_scale=0.45)
    sb.add_box(8.12, 1.04, 0.048, 1.3, 1.28, FLOOR_Y + 1.045, "Mat_Chrome", bevel=0.008)

    for i in range(8):
        sx = -2.1 + i * 0.97
        sy = 0.45
        sb.add_cyl(0.21, 0.16, 0.05, 12, sx, sy, FLOOR_Y + 0.165, "Mat_Chrome")
        sb.add_cyl(0.085, 0.055, 0.54, 10, sx, sy, FLOOR_Y + 0.44, "Mat_Chrome")
        ring_pts = [(sx + math.cos((k / 8) * math.pi * 2) * 0.18, sy + math.sin((k / 8) * math.pi * 2) * 0.18, FLOOR_Y + 0.34) for k in range(9)]
        sb.add_pipe(ring_pts, 0.014, 6, "Mat_Chrome")
        for a in (0, math.pi * 0.5, math.pi, math.pi * 1.5):
            sb.add_pipe([(sx, sy, FLOOR_Y + 0.34), (sx + math.cos(a) * 0.18, sy + math.sin(a) * 0.18, FLOOR_Y + 0.34)], 0.012, 6, "Mat_Chrome")
        sb.add_box(0.46, 0.44, 0.11, sx, sy, FLOOR_Y + 0.74, "Mat_Vinyl", bevel=0.025)
        sb.add_box(0.47, 0.45, 0.018, sx, sy, FLOOR_Y + 0.78, "Mat_VinylPiping", bevel=0.005)
        sb.add_box(0.035, 0.035, 0.36, sx - 0.16, sy - 0.24, FLOOR_Y + 0.92, "Mat_Chrome", bevel=0.005)
        sb.add_box(0.035, 0.035, 0.36, sx + 0.16, sy - 0.24, FLOOR_Y + 0.92, "Mat_Chrome", bevel=0.005)
        sb.add_box(0.46, 0.09, 0.22, sx, sy - 0.18, FLOOR_Y + 1.06, "Mat_Vinyl", bevel=0.022)
        sb.add_box(0.47, 0.095, 0.016, sx, sy - 0.18, FLOOR_Y + 1.15, "Mat_VinylPiping", bevel=0.004)

    sb.add_cyl(0.14, 0.07, 0.09, 12, 3.8, 1.35, FLOOR_Y + 1.155, "Mat_Chrome")
    sb.add_cyl(0.24, 0.22, 0.035, 16, 3.8, 1.35, FLOOR_Y + 1.21, "Mat_Chrome")
    sb.add_cyl(0.19, 0.17, 0.05, 14, 3.8, 1.35, FLOOR_Y + 1.25, "Mat_PieCrust")
    sb.add_cyl(0.17, 0.17, 0.015, 14, 3.8, 1.35, FLOOR_Y + 1.275, "Mat_PieFilling")
    tb.add_sphere(0.22, 16, 8, 3.8, 1.35, FLOOR_Y + 1.225, "Mat_Glass", hemi=True)
    sb.add_sphere(0.025, 8, 6, 3.8, 1.35, FLOOR_Y + 1.45, "Mat_Chrome")

    rx, ry, rz = -2.15, 1.35, FLOOR_Y + 1.11
    sb.add_box(0.42, 0.36, 0.11, rx, ry, rz + 0.055, "Mat_Chrome", bevel=0.01)
    sb.add_box(0.38, 0.24, 0.20, rx, ry - 0.04, rz + 0.20, "Mat_Chrome", bevel=0.015)
    sb.add_box(0.32, 0.14, 0.08, rx, ry + 0.09, rz + 0.14, "Mat_DarkSteel", bevel=0.006, rot=(-0.35, 0, 0))
    sb.add_box(0.30, 0.06, 0.09, rx, ry - 0.06, rz + 0.34, "Mat_CeramicCream", bevel=0.005)
    sb.add_box(0.26, 0.07, 0.06, rx, ry - 0.06, rz + 0.34, "Mat_DarkSteel")

    for cx in (-1.4, 0.6, 2.5, 4.6):
        sb.add_box(0.12, 0.08, 0.16, cx, 1.48, FLOOR_Y + 1.19, "Mat_Chrome", bevel=0.01)
        sb.add_cyl(0.034, 0.028, 0.15, 8, cx + 0.14, 1.48, FLOOR_Y + 1.185, "Mat_RedCondiment")
        sb.add_cyl(0.020, 0.005, 0.045, 8, cx + 0.14, 1.48, FLOOR_Y + 1.28, "Mat_RedCondiment")
        sb.add_cyl(0.034, 0.028, 0.14, 8, cx + 0.22, 1.48, FLOOR_Y + 1.18, "Mat_YellowCondiment")
        sb.add_cyl(0.020, 0.005, 0.045, 8, cx + 0.22, 1.48, FLOOR_Y + 1.27, "Mat_YellowCondiment")
        sb.add_cyl(0.018, 0.016, 0.06, 8, cx - 0.14, 1.42, FLOOR_Y + 1.14, "Mat_CeramicCream")
        sb.add_cyl(0.018, 0.016, 0.06, 8, cx - 0.19, 1.42, FLOOR_Y + 1.14, "Mat_DarkSteel")
        sb.add_cyl(0.07, 0.05, 0.015, 10, cx + 0.02, 0.96, FLOOR_Y + 1.118, "Mat_CeramicCream")
        sb.add_cyl(0.042, 0.036, 0.07, 10, cx + 0.02, 0.96, FLOOR_Y + 1.16, "Mat_CeramicCream")

    sb.add_box(9.6, 0.34, 0.36, 1.3, 1.15, CEIL_Y - 0.24, "Mat_InteriorWall", bevel=0.01)
    sb.add_box(9.68, 0.40, 0.10, 1.3, 1.15, CEIL_Y - 0.47, "Mat_TealPaint", bevel=0.01)
    sb.add_pipe([(-3.4, 0.96, CEIL_Y - 0.54), (6.0, 0.96, CEIL_Y - 0.54)], 0.014, 6, "Mat_Chrome")

    mug_mats = ["Mat_CeramicCream", "Mat_CeramicMustard", "Mat_CeramicTeal", "Mat_CeramicRust"]
    for i in range(32):
        mx = -3.2 + i * 0.29
        my = 0.96
        mz = CEIL_Y - 0.65
        m_mat = mug_mats[i % len(mug_mats)]
        tilt = ((i % 3) - 1) * 0.07
        sb.add_cyl(0.058, 0.052, 0.13, 10, mx, my, mz, m_mat, rot=(0, tilt, 0))
        sb.add_box(0.02, 0.02, 0.08, mx + 0.065, my, mz, m_mat, bevel=0.004, rot=(0, tilt, 0))
        sb.add_cyl(0.008, 0.008, 0.10, 5, mx, my, mz + 0.09, "Mat_Chrome")

    sb.add_box(7.6, 0.78, 0.92, 1.3, 3.95, FLOOR_Y + 0.46, "Mat_Chrome", bevel=0.015, uv_scale=0.5)
    sb.add_box(7.5, 0.72, 0.04, 1.3, 3.95, FLOOR_Y + 0.22, "Mat_DarkSteel")

    sb.add_box(0.76, 0.52, 0.56, -1.4, 3.95, FLOOR_Y + 1.20, "Mat_DarkSteel", bevel=0.015)
    sb.add_box(0.72, 0.46, 0.08, -1.4, 3.95, FLOOR_Y + 1.52, "Mat_Chrome", bevel=0.01)
    for kx in (-1.58, -1.22):
        sb.add_cyl(0.095, 0.065, 0.16, 12, kx, 3.82, FLOOR_Y + 1.00, "Mat_DarkSteel")
        tb.add_cyl(0.10, 0.065, 0.18, 12, kx, 3.82, FLOOR_Y + 1.04, "Mat_Glass")

    sb.add_box(0.28, 0.34, 0.05, -0.45, 3.95, FLOOR_Y + 0.945, "Mat_Chrome", bevel=0.008)
    sb.add_cyl(0.055, 0.045, 0.44, 10, -0.45, 4.02, FLOOR_Y + 1.18, "Mat_Chrome")
    sb.add_cyl(0.08, 0.06, 0.18, 10, -0.45, 3.88, FLOOR_Y + 1.08, "Mat_Chrome")
    sb.add_box(0.36, 0.24, 0.22, 0.40, 3.95, FLOOR_Y + 1.03, "Mat_Chrome", bevel=0.02)

    sb.add_box(0.75, 0.55, 0.03, 1.6, 3.95, FLOOR_Y + 0.93, "Mat_DarkSteel")
    sb.add_pipe([(1.6, 4.18, FLOOR_Y + 0.94), (1.6, 4.18, FLOOR_Y + 1.24), (1.6, 3.98, FLOOR_Y + 1.28), (1.6, 3.95, FLOOR_Y + 1.18)], 0.018, 8, "Mat_Chrome")
    for pi in range(5):
        sb.add_cyl(0.14, 0.12, 0.022, 14, 2.6, 3.95, FLOOR_Y + 0.94 + pi * 0.024, "Mat_CeramicCream")

    sb.add_box(0.92, 0.58, 0.76, 3.9, 3.95, FLOOR_Y + 1.30, "Mat_DarkSteel", bevel=0.015)
    sb.add_box(0.84, 0.48, 0.06, 3.9, 3.92, FLOOR_Y + 1.71, "Mat_Chrome", bevel=0.008)

    sb.add_box(3.4, 0.16, 1.18, 1.5, 4.41, FLOOR_Y + 1.85, "Mat_DarkSteel", bevel=0.015)
    sb.add_box(3.2, 0.05, 0.96, 1.5, 4.32, FLOOR_Y + 1.85, "Mat_WarmGlobe")
    sb.add_box(3.32, 0.24, 0.06, 1.5, 4.26, FLOOR_Y + 1.34, "Mat_Chrome", bevel=0.008)
    sb.add_cyl(0.22, 0.22, 0.025, 14, 1.5, 4.22, FLOOR_Y + 1.72, "Mat_Chrome")
    sb.add_cyl(0.018, 0.018, 0.36, 8, 1.5, 4.22, FLOOR_Y + 1.54, "Mat_Chrome")

    sb.add_box(1.88, 0.06, 0.98, -1.35, 4.45, FLOOR_Y + 1.98, "Mat_Chrome", bevel=0.01)
    sb.add_quad_uv((-2.24, 4.415, FLOOR_Y + 1.53), (-0.46, 4.415, FLOOR_Y + 1.53),
                   (-0.46, 4.415, FLOOR_Y + 2.43), (-2.24, 4.415, FLOOR_Y + 2.43), "Mat_MenuBoard")

    sb.add_box(4.8, 0.45, 0.14, 1.5, 4.20, FLOOR_Y + 2.52, "Mat_TealPaint", bevel=0.01)
    for b in range(14):
        bx_b = -0.6 + b * 0.32
        bh = 0.24 + (b % 3) * 0.06
        bmat = "Mat_RedCondiment" if b % 2 == 0 else ("Mat_YellowCondiment" if b % 3 == 0 else "Mat_TealPaint")
        sb.add_cyl(0.045, 0.025, bh, 8, bx_b, 4.20, FLOOR_Y + 2.59 + bh * 0.5, bmat)

    fx, fy = 6.35, 3.40
    sb.add_box(1.32, 0.92, 2.06, fx, fy, FLOOR_Y + 1.03, "Mat_DarkSteel", bevel=0.015)
    sb.add_box(1.12, 0.06, 1.68, fx, fy - 0.18, FLOOR_Y + 1.02, "Mat_FridgeGlow")
    sb.add_box(1.22, 0.05, 0.08, fx, fy - 0.47, FLOOR_Y + 0.22, "Mat_Chrome")
    sb.add_box(1.22, 0.05, 0.08, fx, fy - 0.47, FLOOR_Y + 1.82, "Mat_Chrome")
    sb.add_box(0.07, 0.05, 1.68, fx - 0.57, fy - 0.47, FLOOR_Y + 1.02, "Mat_Chrome")
    sb.add_box(0.07, 0.05, 1.68, fx + 0.57, fy - 0.47, FLOOR_Y + 1.02, "Mat_Chrome")
    sb.add_cyl(0.018, 0.018, 0.52, 8, fx - 0.48, fy - 0.53, FLOOR_Y + 1.02, "Mat_Chrome")
    tb.add_quad_uv((fx - 0.54, fy - 0.47, FLOOR_Y + 0.24), (fx + 0.54, fy - 0.47, FLOOR_Y + 0.24),
                   (fx + 0.54, fy - 0.47, FLOOR_Y + 1.80), (fx - 0.54, fy - 0.47, FLOOR_Y + 1.80), "Mat_Glass")
    for sy_z in (0.55, 1.05, 1.52):
        sb.add_box(1.10, 0.56, 0.035, fx, fy - 0.16, FLOOR_Y + sy_z, "Mat_Chrome")
        sb.add_box(0.24, 0.20, 0.32, fx - 0.30, fy - 0.24, FLOOR_Y + sy_z + 0.18, "Mat_CeramicCream", bevel=0.01)
        sb.add_box(0.24, 0.20, 0.32, fx + 0.02, fy - 0.24, FLOOR_Y + sy_z + 0.18, "Mat_CeramicCream", bevel=0.01)
        sb.add_cyl(0.045, 0.035, 0.26, 8, fx + 0.30, fy - 0.22, FLOOR_Y + sy_z + 0.15, "Mat_RedCondiment")
        sb.add_cyl(0.045, 0.035, 0.26, 8, fx + 0.42, fy - 0.26, FLOOR_Y + sy_z + 0.15, "Mat_RedCondiment")

    sb.add_box(1.36, 0.94, 0.42, fx, fy, FLOOR_Y + 2.27, "Mat_DarkSteel", bevel=0.015)
    sb.add_quad_uv((fx - 0.64, fy - 0.48, FLOOR_Y + 2.09), (fx + 0.64, fy - 0.48, FLOOR_Y + 2.09),
                   (fx + 0.64, fy - 0.48, FLOOR_Y + 2.45), (fx - 0.64, fy - 0.48, FLOOR_Y + 2.45), "Mat_MelsSign")

    def add_booth(bx, by, with_pendant=True, is_auto_radio=False):
        sb.add_cyl(0.06, 0.08, 0.72, 10, bx, by, FLOOR_Y + 0.36, "Mat_Chrome")
        sb.add_box(0.68, 0.10, 0.04, bx, by, FLOOR_Y + 0.02, "Mat_Chrome", bevel=0.008)
        sb.add_box(0.10, 0.56, 0.04, bx, by, FLOOR_Y + 0.02, "Mat_Chrome", bevel=0.008)
        sb.add_box(1.22, 0.88, 0.07, bx, by, FLOOR_Y + 0.76, "Mat_Formica", bevel=0.015, uv_scale=0.45)
        sb.add_box(1.27, 0.93, 0.04, bx, by, FLOOR_Y + 0.735, "Mat_Chrome", bevel=0.006)
        sb.add_cyl(0.032, 0.028, 0.10, 8, bx - 0.25, by + 0.12, FLOOR_Y + 0.845, "Mat_Chrome")
        sb.add_box(0.10, 0.04, 0.14, bx + 0.24, by + 0.16, FLOOR_Y + 0.865, "Mat_CeramicCream", bevel=0.004)

        sb.add_box(0.24, 0.16, 0.28, bx, by - 0.30, FLOOR_Y + 0.935, "Mat_Chrome", bevel=0.015)
        dial_mat = "Mat_RadioDial" if is_auto_radio else "Mat_WarmGlobe"
        sb.add_box(0.19, 0.035, 0.19, bx, by - 0.21, FLOOR_Y + 0.94, dial_mat, bevel=0.004)
        for k in range(4):
            sb.add_box(0.025, 0.02, 0.025, bx - 0.06 + k * 0.04, by - 0.205, FLOOR_Y + 0.825, "Mat_RedCondiment")

        for side in (-1, 1):
            sx = bx + side * 0.88
            sb.add_box(0.50, 1.02, 0.10, sx, by, FLOOR_Y + 0.05, "Mat_DarkSteel")
            sb.add_box(0.56, 1.08, 0.32, sx, by, FLOOR_Y + 0.26, "Mat_Vinyl", bevel=0.025)
            sb.add_box(0.57, 1.09, 0.018, sx, by, FLOOR_Y + 0.415, "Mat_VinylPiping", bevel=0.004)
            back_x = sx + side * 0.22
            sb.add_box(0.16, 1.08, 0.60, back_x, by, FLOOR_Y + 0.72, "Mat_Vinyl", bevel=0.022)
            for ty in (-0.36, -0.12, 0.12, 0.36):
                sb.add_box(0.03, 0.20, 0.48, back_x - side * 0.075, by + ty, FLOOR_Y + 0.73, "Mat_Vinyl", bevel=0.01)
            sb.add_box(0.19, 1.11, 0.055, back_x, by, FLOOR_Y + 1.035, "Mat_Chrome", bevel=0.012)
            sb.add_box(0.03, 1.10, 0.58, back_x + side * 0.085, by, FLOOR_Y + 0.72, "Mat_Wood", uv_scale=0.5)

        if with_pendant:
            sb.add_cyl(0.075, 0.075, 0.04, 10, bx, by, CEIL_Y - 0.02, "Mat_Brass")
            sb.add_cyl(0.014, 0.014, 1.15, 6, bx, by, CEIL_Y - 0.59, "Mat_DarkSteel")
            sb.add_cyl(0.05, 0.065, 0.09, 10, bx, by, CEIL_Y - 1.14, "Mat_Brass")
            sb.add_sphere(0.22, 14, 10, bx, by, CEIL_Y - 1.34, "Mat_WarmGlobe")

    add_booth(0.7, -3.15, True, False)
    add_booth(3.95, -3.15, True, True)
    add_booth(7.15, -3.15, True, False)
    add_booth(-7.35, -3.10, True, False)

    sb.add_cyl(0.06, 0.08, 0.72, 10, 7.65, -0.45, FLOOR_Y + 0.36, "Mat_Chrome")
    sb.add_box(0.55, 0.55, 0.035, 7.65, -0.45, FLOOR_Y + 0.02, "Mat_Chrome", bevel=0.008)
    sb.add_box(1.10, 1.10, 0.07, 7.65, -0.45, FLOOR_Y + 0.75, "Mat_Formica", bevel=0.015)
    sb.add_box(1.14, 1.14, 0.04, 7.65, -0.45, FLOOR_Y + 0.725, "Mat_Chrome", bevel=0.006)
    for cy_off, dir_y in [(-0.78, -1), (0.78, 1)]:
        cy_c = -0.45 + cy_off
        for lx_off in (-0.18, 0.18):
            for ly_off in (-0.16, 0.16):
                sb.add_cyl(0.015, 0.015, 0.44, 6, 7.65 + lx_off, cy_c + ly_off, FLOOR_Y + 0.22, "Mat_Chrome")
        sb.add_box(0.42, 0.40, 0.07, 7.65, cy_c, FLOOR_Y + 0.46, "Mat_Vinyl", bevel=0.015)
        sb.add_box(0.025, 0.025, 0.40, 7.47, cy_c + dir_y * 0.18, FLOOR_Y + 0.66, "Mat_Chrome")
        sb.add_box(0.025, 0.025, 0.40, 7.83, cy_c + dir_y * 0.18, FLOOR_Y + 0.66, "Mat_Chrome")
        sb.add_box(0.42, 0.07, 0.22, 7.65, cy_c + dir_y * 0.17, FLOOR_Y + 0.80, "Mat_Vinyl", bevel=0.015)

    sb.add_box(0.24, 2.20, 3.04, -5.4, 3.45, FLOOR_Y + 1.52, "Mat_TealPaint", bevel=0.01)

    for lx in (-1.8, 0.5, 2.8, 5.0):
        sb.add_cyl(0.24, 0.24, 0.04, 14, lx, 2.5, CEIL_Y - 0.02, "Mat_Chrome")
        sb.add_cyl(0.20, 0.20, 0.05, 14, lx, 2.5, CEIL_Y - 0.03, "Mat_WarmGlobe")

    for fx_p, fy_p in [(-2.2, -0.8), (3.2, -0.8)]:
        sb.add_cyl(0.09, 0.06, 0.06, 10, fx_p, fy_p, CEIL_Y - 0.03, "Mat_Brass")
        sb.add_cyl(0.032, 0.032, 0.42, 8, fx_p, fy_p, CEIL_Y - 0.21, "Mat_DarkSteel")
        sb.add_sphere(0.20, 12, 8, fx_p, fy_p, CEIL_Y - 0.58, "Mat_WarmGlobe", scale=(1, 1, 0.58))

    # =========================================================================
    # 6. BACK STORAGE ROOM
    # =========================================================================
    def add_storage_rack(rx, ry, length, rot_z=0.0):
        depth, h = 0.72, 2.25
        cz, sz = math.cos(rot_z), math.sin(rot_z)
        def to_w(lx, ly):
            return rx + lx * cz - ly * sz, ry + lx * sz + ly * cz

        for px in (-length * 0.48, length * 0.48):
            for py in (-depth * 0.45, depth * 0.45):
                wx, wy = to_w(px, py)
                sb.add_box(0.06, 0.06, h, wx, wy, FLOOR_Y + h * 0.5, "Mat_DarkSteel", bevel=0.005, rot=(0, 0, rot_z))

        for si, sz_off in enumerate([0.22, 0.88, 1.52, 2.12]):
            sb.add_box(length, depth, 0.05, rx, ry, FLOOR_Y + sz_off, "Mat_Wood", bevel=0.006, rot=(0, 0, rot_z), uv_scale=0.5)
            if si == 0:
                x = -length * 0.36
                while x <= length * 0.36 + 0.01:
                    wx, wy = to_w(x, 0.0)
                    sb.add_box(0.56, 0.52, 0.42, wx, wy, FLOOR_Y + sz_off + 0.235, "Mat_CrateWood", bevel=0.01, rot=(0, 0, rot_z))
                    sb.add_box(0.58, 0.54, 0.04, wx, wy, FLOOR_Y + sz_off + 0.41, "Mat_Wood", rot=(0, 0, rot_z))
                    x += 0.78
            elif si == 1:
                x, idx = -length * 0.38, 0
                while x <= length * 0.38 + 0.01:
                    bh = 0.38 + (idx % 2) * 0.08
                    wx, wy = to_w(x, 0.0)
                    sb.add_box(0.46, 0.48, bh, wx, wy, FLOOR_Y + sz_off + 0.025 + bh * 0.5, "Mat_Cardboard", bevel=0.006, rot=(0, 0, rot_z))
                    x += 0.62
                    idx += 1
            elif si == 2:
                x = -length * 0.40
                while x <= length * 0.40 + 0.01:
                    for py in (0.14, -0.14):
                        wx, wy = to_w(x, py)
                        sb.add_cyl(0.068, 0.068, 0.18, 8, wx, wy, FLOOR_Y + sz_off + 0.115, "Mat_Chrome")
                    x += 0.24
            else:
                suit_mats = ["Mat_SuitcaseLeather", "Mat_SuitcaseNavy"]
                x, idx = -length * 0.34, 0
                while x <= length * 0.34 + 0.01:
                    wx, wy = to_w(x, 0.0)
                    sb.add_box(0.62, 0.44, 0.26, wx, wy, FLOOR_Y + sz_off + 0.155, suit_mats[idx % 2], bevel=0.02, rot=(0, 0, rot_z))
                    hx, hy = to_w(x, -0.23)
                    sb.add_box(0.16, 0.03, 0.05, hx, hy, FLOOR_Y + sz_off + 0.16, "Mat_Brass", rot=(0, 0, rot_z))
                    x += 0.82
                    idx += 1

    add_storage_rack(-7.9, 7.1, 4.1, math.pi * 0.5)
    add_storage_rack(-5.2, 8.9, 3.2, 0.0)
    add_storage_rack(1.4, 8.9, 3.6, 0.0)

    sb.add_box(0.95, 1.95, 0.84, 3.55, 6.2, FLOOR_Y + 0.42, "Mat_FreezerWhite", bevel=0.02)
    sb.add_box(0.99, 1.99, 0.08, 3.55, 6.2, FLOOR_Y + 0.88, "Mat_FreezerWhite", bevel=0.02)
    sb.add_box(0.05, 0.34, 0.04, 3.06, 6.2, FLOOR_Y + 0.88, "Mat_Chrome", bevel=0.006)
    sb.add_box(0.04, 0.42, 0.24, 3.07, 5.42, FLOOR_Y + 0.16, "Mat_DarkSteel")

    for jx, jy in [(3.5, 7.7), (3.5, 8.15), (2.95, 7.9)]:
        tb.add_cyl(0.16, 0.17, 0.38, 12, jx, jy, FLOOR_Y + 0.19, "Mat_WaterJug")
        tb.add_cyl(0.17, 0.05, 0.10, 12, jx, jy, FLOOR_Y + 0.43, "Mat_WaterJug")
        sb.add_cyl(0.05, 0.05, 0.05, 10, jx, jy, FLOOR_Y + 0.50, "Mat_CeramicCream")

    for pz in (FLOOR_Y + 0.02, FLOOR_Y + 0.12):
        for dy in (-0.42, 0.0, 0.42):
            sb.add_box(1.30, 0.18, 0.04, -6.4, 6.4 + dy, pz, "Mat_Wood")
    for dx in (-0.52, 0.0, 0.52):
        sb.add_box(0.12, 1.10, 0.06, -6.4 + dx, 6.4, FLOOR_Y + 0.07, "Mat_Wood")
    sb.add_box(0.62, 0.55, 0.50, -6.65, 6.6, FLOOR_Y + 0.39, "Mat_CrateWood", bevel=0.01)
    sb.add_box(0.55, 0.50, 0.42, -6.10, 6.2, FLOOR_Y + 0.35, "Mat_Cardboard", bevel=0.008)

    sb.add_box(0.58, 0.12, 0.82, 0.15, 9.42, FLOOR_Y + 1.55, "Mat_DarkSteel", bevel=0.01)
    sb.add_cyl(0.022, 0.022, 1.15, 8, 0.15, 9.44, FLOOR_Y + 2.52, "Mat_Chrome")
    sb.add_cyl(0.014, 0.014, 0.55, 6, -2.2, 7.0, CEIL_Y - 0.28, "Mat_DarkSteel")
    sb.add_cyl(0.06, 0.16, 0.10, 10, -2.2, 7.0, CEIL_Y - 0.56, "Mat_DarkSteel")
    sb.add_sphere(0.13, 10, 8, -2.2, 7.0, CEIL_Y - 0.64, "Mat_WarmGlobe")

    sb.add_cyl(0.016, 0.016, 1.35, 6, -8.25, 4.92, FLOOR_Y + 0.72, "Mat_Wood", rot=(0.12, -0.08, 0))
    sb.add_box(0.24, 0.07, 0.14, -8.30, 4.85, FLOOR_Y + 0.08, "Mat_CrateWood", bevel=0.01)

    diner_static = sb.finish()
    diner_trans = tb.finish()

    # =========================================================================
    # 7. 3D CHANNEL-LETTER "DINER" ROOFTOP SIGN (pure data API, zero ops crashes)
    # =========================================================================
    def make_3d_text_mesh(name, loc, size, space_char, extrude, bevel_depth, mat_name):
        curve = bpy.data.curves.new(name=f"{name}_curve", type='FONT')
        curve.body = "DINER"
        curve.align_x = 'CENTER'
        curve.size = size
        curve.space_character = space_char
        curve.extrude = extrude
        curve.bevel_depth = bevel_depth
        curve.bevel_resolution = 1
        curve.resolution_u = 4
        tmp_obj = bpy.data.objects.new(f"{name}_tmp", curve)
        tmp_obj.location = loc
        tmp_obj.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
        col_static.objects.link(tmp_obj)
        depsgraph = bpy.context.evaluated_depsgraph_get()
        eval_obj = tmp_obj.evaluated_get(depsgraph)
        mesh = bpy.data.meshes.new_from_object(eval_obj)
        mesh.name = name
        mesh.materials.append(MATS[mat_name])
        mesh.validate()
        col_static.objects.unlink(tmp_obj)
        bpy.data.objects.remove(tmp_obj)
        bpy.data.curves.remove(curve)
        mesh_obj = bpy.data.objects.new(name, mesh)
        mesh_obj.location = loc
        mesh_obj.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
        col_static.objects.link(mesh_obj)
        return mesh_obj

    make_3d_text_mesh("Diner_Sign_Back", (sign_cx, sign_cy + 0.08, sign_cz + 0.14),
                      1.65, 1.15, 0.11, 0.018, "Mat_DarkSteel")
    make_3d_text_mesh("Diner_Sign_Neon", (sign_cx, sign_cy - 0.05, sign_cz + 0.165),
                      1.56, 1.215, 0.045, 0.012, "Mat_RedNeon")

    # =========================================================================
    # 8. TWO DYNAMIC CEILING FANS & FOUR HINGED DOORS
    # =========================================================================
    for idx, (fx_p, fy_p) in enumerate([(-2.2, -0.8), (3.2, -0.8)], start=1):
        fz_p = CEIL_Y - 0.44
        fb = DinerMeshBuilder(col_fans, f"CeilingFan_{idx}", origin=(fx_p, fy_p, fz_p))
        fb.add_cyl(0.16, 0.14, 0.14, 14, fx_p, fy_p, fz_p, "Mat_DarkSteel")
        fb.add_cyl(0.165, 0.165, 0.03, 14, fx_p, fy_p, fz_p - 0.05, "Mat_Brass")
        for b in range(5):
            ang = (b / 5) * math.pi * 2
            ca, sa = math.cos(ang), math.sin(ang)
            fb.add_box(0.22, 0.05, 0.018, fx_p + ca * 0.20, fy_p + sa * 0.20, fz_p, "Mat_Brass", rot=(0, 0, ang))
            fb.add_box(0.88, 0.17, 0.022, fx_p + ca * 0.62, fy_p + sa * 0.62, fz_p, "Mat_Wood", bevel=0.006, rot=(0.16, 0, ang), uv_scale=0.6)
        fb.finish()

    fd = DinerMeshBuilder(col_doors, "DoorLeaf_diner_front_door", origin=(-1.2, -4.78, FLOOR_Y))
    cy_f = -4.78 - 0.62
    fd.add_box(0.08, 1.24, 0.52, -1.2, cy_f, FLOOR_Y + 0.26, "Mat_Chrome", bevel=0.008)
    fd.add_box(0.08, 1.24, 0.14, -1.2, cy_f, FLOOR_Y + 2.17, "Mat_Chrome", bevel=0.008)
    fd.add_box(0.08, 1.24, 0.10, -1.2, cy_f, FLOOR_Y + 1.02, "Mat_Chrome", bevel=0.008)
    fd.add_box(0.08, 0.11, 2.24, -1.2, -4.78 - 0.055, FLOOR_Y + 1.12, "Mat_Chrome", bevel=0.008)
    fd.add_box(0.08, 0.11, 2.24, -1.2, -4.78 - 1.185, FLOOR_Y + 1.12, "Mat_Chrome", bevel=0.008)
    fd.add_pipe([(-1.2 + 0.065, -4.78 - 0.16, FLOOR_Y + 0.96), (-1.2 + 0.065, -4.78 - 1.08, FLOOR_Y + 1.16)], 0.022, 8, "Mat_Chrome")
    fd.add_pipe([(-1.2 - 0.065, -4.78 - 1.04, FLOOR_Y + 0.98), (-1.2 - 0.065, -4.78 - 1.04, FLOOR_Y + 1.30)], 0.020, 8, "Mat_Chrome")
    fd.add_box(0.02, 1.00, 1.56, -1.2, cy_f, FLOOR_Y + 1.32, "Mat_Glass")
    fd.finish()

    sd = DinerMeshBuilder(col_doors, "DoorLeaf_diner_side_door", origin=(9.0, 4.02, FLOOR_Y))
    cy_s = 4.02 - 0.62
    sd.add_box(0.08, 1.24, 2.22, 9.0, cy_s, FLOOR_Y + 1.11, "Mat_Fascia", bevel=0.01)
    sd.add_box(0.10, 0.42, 0.56, 9.0, cy_s, FLOOR_Y + 1.62, "Mat_DarkSteel", bevel=0.006)
    sd.add_box(0.11, 0.34, 0.48, 9.0, cy_s, FLOOR_Y + 1.62, "Mat_Glass")
    sd.add_box(0.10, 0.68, 0.38, 9.0, cy_s, FLOOR_Y + 0.34, "Mat_DarkSteel")
    sd.add_box(0.16, 0.16, 0.18, 9.0, 4.02 - 0.62 - 0.44, FLOOR_Y + 1.02, "Mat_DarkSteel", bevel=0.008)
    sd.add_pipe([(9.0 - 0.065, 4.02 - 0.18, FLOOR_Y + 1.02), (9.0 - 0.065, 4.02 - 1.06, FLOOR_Y + 1.02)], 0.02, 8, "Mat_Chrome")
    sd.finish()

    id_door = DinerMeshBuilder(col_doors, "DoorLeaf_diner_storage_door", origin=(-4.85, 4.6, FLOOR_Y))
    cx_i = -4.85 + 0.65
    id_door.add_box(1.30, 0.08, 2.24, cx_i, 4.6, FLOOR_Y + 1.12, "Mat_TealPaint", bevel=0.01)
    id_door.add_box(0.98, 0.10, 0.72, cx_i, 4.6, FLOOR_Y + 0.48, "Mat_TealPaint", bevel=0.008)
    id_door.add_box(0.48, 0.10, 0.54, cx_i, 4.6, FLOOR_Y + 1.56, "Mat_Chrome", bevel=0.006)
    id_door.add_box(0.40, 0.11, 0.46, cx_i, 4.6, FLOOR_Y + 1.56, "Mat_Glass")
    for dy in (-0.09, 0.09):
        id_door.add_sphere(0.048, 10, 8, -4.85 + 1.12, 4.6 + dy, FLOOR_Y + 1.02, "Mat_Brass")
        id_door.add_cyl(0.03, 0.03, 0.05, 8, -4.85 + 1.12, 4.6 + dy * 0.65, FLOOR_Y + 1.02, "Mat_Chrome", rot=(math.pi * 0.5, 0, 0))
    id_door.finish()

    bd = DinerMeshBuilder(col_doors, "DoorLeaf_diner_back_exit", origin=(-2.4, 9.6, FLOOR_Y))
    cx_b = -2.4 + 0.60
    bd.add_box(1.20, 0.08, 2.22, cx_b, 9.6, FLOOR_Y + 1.11, "Mat_Fascia", bevel=0.01)
    for rz in (FLOOR_Y + 0.35, FLOOR_Y + 1.10, FLOOR_Y + 1.85):
        bd.add_box(1.06, 0.10, 0.08, cx_b, 9.6, rz, "Mat_DarkSteel", bevel=0.005)
    bd.add_box(0.16, 0.16, 0.18, -2.4 + 1.03, 9.6, FLOOR_Y + 1.02, "Mat_DarkSteel", bevel=0.008)
    bd.add_pipe([(-2.4 + 0.18, 9.535, FLOOR_Y + 1.02), (-2.4 + 1.02, 9.535, FLOOR_Y + 1.02)], 0.02, 8, "Mat_Chrome")
    bd.finish()

    # =========================================================================
    # 9. SAVE .BLEND & EXPORT .GLB
    # =========================================================================
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)

    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    win = bpy.context.window_manager.windows[0] if bpy.context.window_manager.windows else None
    if win:
        scr = win.screen
        area = next((a for a in scr.areas if a.type == 'VIEW_3D'), scr.areas[0])
        region = next((r for r in area.regions if r.type == 'WINDOW'), area.regions[0])
        with bpy.context.temp_override(window=win, screen=scr, area=area, region=region, active_object=diner_static):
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
            print(f"  {o.name}: loc=({o.location.x:.2f}, {o.location.y:.2f}, {o.location.z:.2f}), polys={len(o.data.polygons)}, tris={tris}")
    print(f"TOTAL TRIS: {total_tris}")
    print("Saved .blend:", blend_path, os.path.getsize(blend_path))
    print("Exported .glb:", glb_path, os.path.getsize(glb_path))


if __name__ == "__main__":
    build_from_diner()
