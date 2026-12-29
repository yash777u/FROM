"""
FROM Series — Full Project Blender Importer & Persistent Workspace Builder

Imports ALL Three.js staging GLBs + ALL completed AAA GLBs into:
  1. Standalone editable `.blend` files per asset inside `assets/blender/staging/*_staging.blend`
  2. One unified master town scene at `assets/blender/fromville_master_world.blend`
     organized into 7 Collections with every texture packed cleanly onto disk.
"""

import os
import sys
import json
import math
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fromlib as fl

BASE_DIR = "/home/yogesh/Videos/FROM/assets/blender"
STAGING_GLB_DIR = os.path.join(BASE_DIR, "staging_glbs")
STAGING_BLEND_DIR = os.path.join(BASE_DIR, "staging")
PLACEMENTS_JSON = os.path.join(STAGING_GLB_DIR, "world_placements.json")
MASTER_BLEND_PATH = os.path.join(BASE_DIR, "fromville_master_world.blend")
PREVIEW_IMG = "/home/yogesh/.gemini/antigravity/brain/4901c397-8102-4031-a440-96ce560a3535/fromville_master_overview.png"


def _setup_sun_sky_world(name="FromvilleDayWorld"):
    sc = bpy.context.scene
    world = bpy.data.worlds.new(name)
    sc.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.48, 0.56, 0.65, 1.0)
    bg.inputs["Strength"].default_value = 0.85
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [
        e.identifier for e in sc.render.bl_rna.properties['engine'].enum_items
    ] else 'BLENDER_EEVEE'
    if hasattr(sc.eevee, "taa_render_samples"):
        sc.eevee.taa_render_samples = 24
    sc.render.resolution_x = 1280
    sc.render.resolution_y = 720
    sc.view_settings.view_transform = 'AgX'


def _import_glb_into(glb_path, target_col, group_name, loc_t=(0.0, 0.0, 0.0), rot_y=0.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    new_objs = [o for o in bpy.data.objects if o not in before]

    # Link all imported objects exclusively into target_col
    for o in new_objs:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        target_col.objects.link(o)

    roots = [o for o in new_objs if o.parent is None]
    anchor = bpy.data.objects.new(group_name, None)
    anchor.location = fl.t2b(*loc_t)
    anchor.rotation_euler = (0.0, 0.0, rot_y)
    target_col.objects.link(anchor)
    for r in roots:
        r.parent = anchor
    return anchor, new_objs


def build_staging_blends():
    """Phase A: Import every staging GLB into its own clean packed `.blend` file."""
    os.makedirs(STAGING_BLEND_DIR, exist_ok=True)
    with open(PLACEMENTS_JSON, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    saved = []
    for entry in manifest["staging"]:
        stem = os.path.splitext(entry["glb"])[0]
        glb_path = os.path.join(STAGING_GLB_DIR, entry["glb"])
        blend_out = os.path.join(STAGING_BLEND_DIR, f"{stem}_staging.blend")

        cols = fl.new_scene("Staging_Asset", "Staging_Lighting")
        _setup_sun_sky_world(f"World_{stem}")

        # Sun + fill light so opening any staging .blend immediately renders nicely
        sun_d = bpy.data.lights.new("Sun", 'SUN')
        sun_d.energy = 2.6
        sun_o = bpy.data.objects.new("Sun", sun_d)
        sun_o.rotation_euler = (math.radians(48), math.radians(15), math.radians(35))
        cols["Staging_Lighting"].objects.link(sun_o)

        anchor, objs = _import_glb_into(glb_path, cols["Staging_Asset"], entry["name"], loc_t=(0, 0, 0), rot_y=0.0)
        # Keep placement metadata cleanly stored on root Empty custom properties!
        anchor["from_world_x"] = float(entry["x"])
        anchor["from_world_y"] = float(entry["y"])
        anchor["from_world_z"] = float(entry["z"])
        anchor["from_world_rotY"] = float(entry["rotY"])
        anchor["from_world_baked"] = bool(entry["worldBaked"])

        try:
            bpy.ops.file.pack_all()
        except Exception:
            pass
        bpy.ops.wm.save_as_mainfile(filepath=blend_out)
        saved.append((blend_out, len(objs)))
        print(f"SAVED_STAGING {stem}_staging.blend ({len(objs)} objs)")

    print(f"PHASE_A_COMPLETE count={len(saved)}")
    return saved


def build_master_world(render_overview=True):
    """Phase B: Assemble ALL completed AAA + pending assets into one master Fromville Blender scene."""
    with open(PLACEMENTS_JSON, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    col_names = [
        "01_AAA_Migrated_Buildings",
        "02_AAA_Vehicles_and_Characters",
        "03_Pending_Hero_Buildings",
        "04_Pending_Setpieces_Outbuildings",
        "05_Underground_and_Water",
        "06_Terrain_Roads_Forest",
        "07_Gameplay_Props",
        "08_Lights_And_Cameras",
    ]
    cols = fl.new_scene(*col_names)
    _setup_sun_sky_world("Fromville_Master_World")

    # Import all 7 AAA Migrated Models cleanly from /public/models/*.glb
    for item in manifest["aaa"]:
        if not os.path.exists(item["glbAbs"]):
            continue
        col = cols[item["collection"]]
        anchor, new_objs = _import_glb_into(
            item["glbAbs"],
            col,
            item["name"],
            loc_t=(item["x"], item["y"], item["z"]),
            rot_y=item["rotY"],
        )
        # Spread vehicles_kit & characters_kit showcase sub-parts neatly so nothing overlaps in world view!
        if "Vehicles_Kit" in item["name"]:
            for o in new_objs:
                if o.parent == anchor and "Sedan" in o.name:
                    o.location.x -= 4.5  # Truck stays right side, Sedan beside it
        elif "Characters_Kit" in item["name"]:
            char_heads = [o for o in new_objs if o.parent == anchor and "CharKit_Head" in o.name]
            for idx, ho in enumerate(sorted(char_heads, key=lambda x: x.name)):
                ho.location.x = (idx - 3.0) * 0.9

    # Import all 14 Staged Assets placed at exact Town Coordinates
    for item in manifest["staging"]:
        glb_path = os.path.join(STAGING_GLB_DIR, item["glb"])
        if not os.path.exists(glb_path):
            continue
        col = cols[item["collection"]]
        loc_t = (0.0, 0.0, 0.0) if item["worldBaked"] else (item["x"], item["y"], item["z"])
        rot_y = 0.0 if item["worldBaked"] else item["rotY"]
        _import_glb_into(glb_path, col, item["name"], loc_t=loc_t, rot_y=rot_y)

    # Daylight Sun + Atmospheric Fill + Overview Camera across the valley!
    lcol = cols["08_Lights_And_Cameras"]
    sun_d = bpy.data.lights.new("Fromville_Sun", 'SUN')
    sun_d.energy = 3.2
    sun_d.color = (1.0, 0.95, 0.88)
    sun_o = bpy.data.objects.new("Fromville_Sun", sun_d)
    sun_o.rotation_euler = (math.radians(42), math.radians(18), math.radians(-38))
    lcol.objects.link(sun_o)

    cam_d = bpy.data.cameras.new("OverviewCam")
    cam_d.clip_end = 1200.0
    cam_d.lens = 26.0
    cam_o = bpy.data.objects.new("OverviewCam", cam_d)
    eye_b = fl.t2b(52.0, 56.0, 148.0)
    tgt_b = fl.t2b(-24.0, 4.0, -32.0)
    cam_o.location = eye_b
    cam_o.rotation_euler = (tgt_b - eye_b).to_track_quat('-Z', 'Y').to_euler()
    lcol.objects.link(cam_o)
    bpy.context.scene.camera = cam_o

    try:
        bpy.ops.file.pack_all()
    except Exception:
        pass
    bpy.ops.wm.save_as_mainfile(filepath=MASTER_BLEND_PATH)
    print(f"SAVED_MASTER_WORLD {MASTER_BLEND_PATH} bytes={os.path.getsize(MASTER_BLEND_PATH)} objs={len(bpy.data.objects)}")

    if render_overview:
        os.makedirs(os.path.dirname(PREVIEW_IMG), exist_ok=True)
        bpy.context.scene.render.filepath = PREVIEW_IMG
        bpy.ops.render.render(write_still=True)
        print("RENDERED_OVERVIEW", PREVIEW_IMG)
