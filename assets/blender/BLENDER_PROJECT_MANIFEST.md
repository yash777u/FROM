# FROMVILLE Blender Project Manifest & Resume Guide

This directory persists the entire **FROMVILLE** Three.js game project in standalone, texture-packed Blender `.blend` files so you can close Blender, shut down your laptop, and resume AAA asset migration from any session without losing geometry, materials, or world placement.

---

## 1. Master World Scene

| File | Path | Size | Format / Status |
|---|---|---|---|
| **Master World Scene** | `assets/blender/fromville_master_world.blend` | `49M` | Blender `.blend` (`BLENDER17-01`, Zstd-compressed, verified complete to `ENDB`) |
| **Placement Manifest** | `assets/blender/staging_glbs/world_placements.json` | `6.0K` | Exact Three.js world coordinates (`x`, `y`, `z`, `rotY`, `worldBaked`) |
| **Three.js -> GLB Exporter** | `assets/blender/export_threejs_to_glb.mjs` | `21K` | Headless Node.js exporter for all 14 procedural world modules |
| **Blender Master Importer** | `assets/blender/import_all_to_blender.py` | `7.7K` | Rebuilds all 14 `staging/*_staging.blend` files & `fromville_master_world.blend` |
| **Shared Procedural Helper** | `assets/blender/fromlib.py` | `75K` | Shared materials, geometry primitives, GLB export & turntable helpers |

### Collection Layout in `fromville_master_world.blend`
1. `01_AAA_Migrated_Buildings` — Colony House, Clinic/Schoolhouse, Diner, Post Office, and 5 Town Houses (`grey_house`, `blue_house`, `liu_house`, `sara_house`, `matthews_house`)
2. `02_AAA_Vehicles_and_Characters` — `AAA_Vehicles_Kit_Reference` (`1971 Ford F-100` & `1996 Crown Victoria`) and `AAA_Characters_Kit_Reference` (Survivors & Night Creatures)
3. `03_Pending_Hero_Buildings` — `Pending_Church`, `Pending_GasStation_Bar`, `Pending_Barn`
4. `04_Pending_Setpieces_Outbuildings` — `Pending_Bus`, `Pending_MotelPool`, `Pending_CarGraveyard`, `Pending_TheBox`, `Pending_Outbuildings_Landmarks`
5. `05_Underground_and_Water` — `Pending_MonsterCave`, `Pending_BrundlesLake`, `Pending_Underground_Tunnels`
6. `06_Terrain_Roads_Forest` — `World_Terrain_And_Roads`, `World_Forest_And_Foliage`
7. `07_Gameplay_Props` — `World_Talismans_Weapons`
8. `08_Lights_And_Cameras` — `Fromville_Sun` and `OverviewCam` (`(52.0, 56.0, 148.0)` aimed toward `(-24.0, 4.0, -32.0)`)

> Note: `fromville_master_overview.png` was not rendered after the `build_master_world` save due to a session/MCP disconnect; open `fromville_master_world.blend` in Blender (or reconnect Blender MCP and render `OverviewCam`) to inspect the full overview render.

---

## 2. Completed AAA Assets (7 Kits)

All completed hero assets have dedicated `.blend` source files, Python builders in `assets/blender/`, and exported `.glb` files wired into `public/models/`:

| # | Asset Kit | Blender Source | Generator Script | Exported GLB |
|---|---|---|---|---|
| 1 | **Colony House** | `assets/blender/colony_house.blend` (`18M`) | `assets/blender/build_colony_house.py` (`99K`) | `public/models/colony_house.glb` (`9.3M`) |
| 2 | **Town Houses (x5)** | `assets/blender/town_house.blend` (`5.3M`) | `assets/blender/build_town_house.py` (`71K`) | `public/models/town_house.glb` (`7.4M`) |
| 3 | **Tian-Chen's Diner** | `assets/blender/diner.blend` (`3.4M`) | `assets/blender/build_diner.py` (`69K`) | `public/models/diner.glb` (`5.0M`) |
| 4a | **Post Office / Sheriff's Station** | `assets/blender/post_office.blend` (`7.0M`) | `assets/blender/build_post_office.py` (`51K`) | `public/models/post_office.glb` (`1.6M`) |
| 4b | **Clinic / Schoolhouse** | `assets/blender/clinic.blend` (`9.7M`) | `assets/blender/build_clinic.py` (`55K`) | `public/models/clinic.glb` (`1.9M`) |
| 5 | **Characters & Night Creatures** | `assets/blender/characters_kit.blend` (`7.4M`) | `assets/blender/build_characters.py` (`78K`) | `public/models/characters_kit.glb` (`2.8M`) |
| 6 | **Vehicles Kit (F-100 & Crown Vic)** | `assets/blender/vehicles_kit.blend` (`3.2M`) | `assets/blender/build_vehicles.py` (`63K`) | `public/models/vehicles_kit.glb` (`1.2M`) |

---

## 3. Staged Procedural World Modules (14 Pending Assets)

Each procedural Three.js module has been exported to `assets/blender/staging_glbs/*.glb` and imported into an isolated, texture-packed `.blend` under `assets/blender/staging/` (`14M` total) carrying custom placement properties (`from_world_x`, `from_world_y`, `from_world_z`, `from_world_rotY`, `from_world_baked`):

| Next Order | Module / Area | Standalone `.blend` (`assets/blender/staging/`) | Source GLB (`assets/blender/staging_glbs/`) | Master Placement (`x, y, z, rotY`) |
|---|---|---|---|---|
| **Next (#5)** | **Church & Secret Bunker** | `church_staging.blend` (`181K`) | `church.glb` (`387K`) | `(-87, 1.67, 51, 0)` |
| 6 | Gas Station & Liu's Bar | `gas_station_bar_staging.blend` (`519K`) | `gas_station_bar.glb` (`752K`) | `(84, 1.42, 49, -0.32)` |
| 7 | Barn & Farm Structures | `barn_staging.blend` (`339K`) | `barn.glb` (`371K`) | `(132, 0.47, 92, -1.571)` |
| 8 | Runner's Bus (Grand Rapids) | `bus_staging.blend` (`172K`) | `bus.glb` (`402K`) | `(1.8, 0.60, 92, 3.142)` |
| 9 | Star Magic Motel & Empty Pool | `motel_pool_staging.blend` (`440K`) | `motel_pool.glb` (`721K`) | `(-15, 0.58, 48, 0)` |
| 10 | Victor's Car Graveyard | `car_graveyard_staging.blend` (`1.8M`) | `car_graveyard.glb` (`3.6M`) | `(148, 8.34, 185, 0)` |
| 11 | Monster Cave | `monster_cave_staging.blend` (`153K`) | `monster_cave.glb` (`142K`) | `(-112, 4.37, 166, 0)` |
| 12 | Brundles Lake | `brundles_lake_staging.blend` (`160K`) | `brundles_lake.glb` (`279K`) | `(-14, 8.08, -222, 0)` |
| 13 | The Box | `the_box_staging.blend` (`128K`) | `the_box.glb` (`60K`) | `(24, 0.60, 72, 0)` |
| 14 | Outbuildings & Landmarks | `outbuildings_landmarks_staging.blend` (`210K`) | `outbuildings_landmarks.glb` (`253K`) | `(0, 0, 0, 0)` (worldBaked) |
| 15 | Underground Tunnels | `underground_tunnels_staging.blend` (`209K`) | `underground_tunnels.glb` (`190K`) | `(0, 0, 0, 0)` (worldBaked) |
| 16 | Terrain & Roads | `terrain_roads_staging.blend` (`3.6M`) | `terrain_roads.glb` (`3.4M`) | `(0, 0, 0, 0)` (worldBaked) |
| 17 | Forest & Foliage | `forest_foliage_staging.blend` (`6.0M`) | `forest_foliage.glb` (`15M`) | `(0, 0, 0, 0)` (worldBaked) |
| 18 | Gameplay Props (Talismans/Weapons) | `gameplay_props_staging.blend` (`174K`) | `gameplay_props.glb` (`130K`) | `(0, 0, 0, 0)` (worldBaked) |

---

## 4. How to Resume After Reboot / Next Session

1. **Continue AAA Migration at Asset #5 — Church & Secret Bunker**:
   - Open `assets/blender/staging/church_staging.blend` in Blender (or tell the agent: *"Continue AAA migration from Church (`assets/blender/staging/church_staging.blend`)"*).
   - Use `church_staging.blend` as the exact dimensional/scale reference (`(-87, 1.67, 51, rotY=0)`), build the hyper-realistic replacement in `assets/blender/build_church.py` -> `assets/blender/church.blend`, inspect multi-angle previews, and export `public/models/church.glb` for Three.js integration.
2. **Inspect or Rebuild the Master Scene Anytime**:
   - Open `assets/blender/fromville_master_world.blend` directly in Blender GUI with all 8 collections ready.
   - To refresh staging GLBs after Three.js layout edits:
     ```bash
     node assets/blender/export_threejs_to_glb.mjs
     ```
   - Inside Blender (with `assets/blender` on `sys.path`), rebuild staging `.blend` files or the unified master world:
     ```python
     import import_all_to_blender as imp
     imp.build_staging_blends()
     imp.build_master_world(render_overview=True)
     ```
