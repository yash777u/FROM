/**
 * Headless Node exporter converting all remaining Three.js procedural world assets,
 * terrain, roads, forest, landmarks, underground tunnels & gameplay pickups into
 * staging GLBs + world_placements.json for import into Blender.
 */
import fs from 'node:fs';
import path from 'node:path';
import { performance as nodePerf } from 'node:perf_hooks';

// --- Minimal Headless DOM Shim for Three.js procedural modules ---
function makeMockCtx() {
  const grad = { addColorStop() {} };
  return {
    fillStyle: '#808080',
    strokeStyle: '#808080',
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    fillRect() {},
    clearRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    arcTo() {},
    rect() {},
    roundRect() {},
    ellipse() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    clip() {},
    measureText: () => ({ width: 20 }),
    fill() {},
    stroke() {},
    fillText() {},
    strokeText() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    setLineDash() {},
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4) }),
    putImageData() {},
  };
}

function makeMockCanvas() {
  return {
    width: 256,
    height: 256,
    style: {},
    getContext: () => makeMockCtx(),
    addEventListener() {},
    removeEventListener() {},
    toDataURL: () => '',
  };
}

function makeMockEl() {
  return {
    style: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {},
    removeEventListener() {},
    appendChild() {},
    querySelectorAll: () => [],
    textContent: '',
    innerHTML: '',
  };
}

globalThis.performance = nodePerf;
if (!globalThis.window) globalThis.window = globalThis;
globalThis.window.innerWidth = 1280;
globalThis.window.innerHeight = 720;
globalThis.window.addEventListener = () => {};
globalThis.window.removeEventListener = () => {};
globalThis.document = {
  createElement: (tag) => (tag === 'canvas' ? makeMockCanvas() : makeMockEl()),
  getElementById: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  removeEventListener() {},
  body: makeMockEl(),
};
if (!globalThis.FileReader) {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (this.onloadend) this.onloadend({ target: this });
        if (this.onload) this.onload({ target: this });
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
        if (this.onloadend) this.onloadend({ target: this });
        if (this.onload) this.onload({ target: this });
      });
    }
  };
}
if (!globalThis.fetch) {
  globalThis.fetch = async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) });
}

const THREE = await import('three');
const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
const { mergeGeometries } = await import('three/examples/jsm/utils/BufferGeometryUtils.js');

const { LANDMARKS } = await import('../../src/data/townLayout.js');
const { getTerrainHeight, getLandmarkBaseHeight, buildTerrain } = await import('../../src/world/terrain.js');
const { createTownTextures } = await import('../../src/world/textures.js');
const { buildRoadNetwork } = await import('../../src/world/roads.js');
const { buildForestAndFoliage } = await import('../../src/world/foliage.js');
const { buildStoneChurch } = await import('../../src/world/church.js');
const { buildExactGasStationBar } = await import('../../src/world/gasStationBar.js');
const { buildExactBarn } = await import('../../src/world/barn.js');
const { buildExactBus } = await import('../../src/world/bus.js');
const { buildMotelPoolScene } = await import('../../src/world/motelPool.js');
const { buildCarGraveyard } = await import('../../src/world/junkyard.js');
const { buildMonsterCave } = await import('../../src/world/monsterCave.js');
const { buildUndergroundNetwork } = await import('../../src/world/undergroundTunnels.js');
const { buildForestLake } = await import('../../src/world/forestLake.js');
const { TheBoxManager } = await import('../../src/world/theBox.js');
const { TalismanManager } = await import('../../src/world/talismans.js');
const { WeaponManager } = await import('../../src/world/weapons.js');

const OUT_DIR = '/home/yogesh/Videos/FROM/assets/blender/staging_glbs';
fs.mkdirSync(OUT_DIR, { recursive: true });

function cleanMaterialForExport(mat) {
  if (!mat) return mat;
  const c = mat.clone();
  c.map = null;
  c.emissiveMap = null;
  c.roughnessMap = null;
  c.metalnessMap = null;
  c.bumpMap = null;
  c.normalMap = null;
  c.alphaMap = null;
  c.envMap = null;
  c.needsUpdate = true;
  return c;
}

function sanitizeForGlb(root) {
  root.updateMatrixWorld(true);
  const toRemove = [];
  const instancedReplacements = [];

  root.traverse((obj) => {
    if (obj.isLight || obj.isCamera) {
      toRemove.push(obj);
      return;
    }
    if (obj.isInstancedMesh) {
      instancedReplacements.push(obj);
      return;
    }
    if (obj.isMesh && obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(cleanMaterialForExport);
      } else {
        obj.material = cleanMaterialForExport(obj.material);
      }
    }
  });

  for (const r of toRemove) {
    r.parent?.remove(r);
  }

  // Bake every InstancedMesh into a single clean Mesh so Blender imports cleanly with low object count
  for (const inst of instancedReplacements) {
    const count = inst.count || 0;
    const geos = [];
    const m4 = new THREE.Matrix4();
    const baseGeo = inst.geometry.index ? inst.geometry.toNonIndexed() : inst.geometry.clone();
    // Keep only position + normal (+ color if present) for ultra-clean merging
    for (const k of Object.keys(baseGeo.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'color' && k !== 'uv') {
        baseGeo.deleteAttribute(k);
      }
    }
    for (let i = 0; i < count; i++) {
      inst.getMatrixAt(i, m4);
      const g = baseGeo.clone();
      g.applyMatrix4(m4);
      geos.push(g);
    }
    if (geos.length > 0) {
      const merged = mergeGeometries(geos, false);
      if (merged) {
        const baked = new THREE.Mesh(
          merged,
          cleanMaterialForExport(Array.isArray(inst.material) ? inst.material[0] : inst.material)
        );
        baked.name = `${inst.name || 'Instanced'}_Baked`;
        baked.position.copy(inst.position);
        baked.rotation.copy(inst.rotation);
        baked.scale.copy(inst.scale);
        inst.parent?.add(baked);
      }
    }
    inst.parent?.remove(inst);
  }
  return root;
}

const exporter = new GLTFExporter();
async function writeGlb(filename, object3d) {
  sanitizeForGlb(object3d);
  const ab = await exporter.parseAsync(object3d, { binary: true });
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, Buffer.from(ab));
  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`Exported ${filename} (${kb} KB)`);
}

const textures = createTownTextures();
const byKind = (kind) => LANDMARKS.find((l) => l.kind === kind);
const placements = [];

const exportLocalLandmark = async (filename, groupName, collectionName, lm, buildFn) => {
  const baseY = getLandmarkBaseHeight(lm.id);
  const res = buildFn(lm, baseY, textures);
  const root = res.root || res;
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  await writeGlb(filename, root);
  placements.push({
    glb: filename,
    name: groupName,
    collection: collectionName,
    x: lm.x,
    y: baseY,
    z: lm.z,
    rotY: lm.rotY || 0,
    worldBaked: false,
  });
};

// 1-9. All Pending Hero Buildings, Setpieces, Underground & Water
await exportLocalLandmark('church.glb', 'Pending_Church', '03_Pending_Hero_Buildings', byKind('church'), (lm, y, tx) => buildStoneChurch(lm, y, tx));
await exportLocalLandmark('gas_station_bar.glb', 'Pending_GasStation_Bar', '03_Pending_Hero_Buildings', byKind('gas_station'), (lm, y) => buildExactGasStationBar(lm, y));
await exportLocalLandmark('barn.glb', 'Pending_Barn', '03_Pending_Hero_Buildings', byKind('barn'), (lm, y, tx) => buildExactBarn(lm, y, tx));
await exportLocalLandmark('bus.glb', 'Pending_Bus', '04_Pending_Setpieces_Outbuildings', byKind('bus'), (lm, y) => buildExactBus(lm, y));
await exportLocalLandmark('motel_pool.glb', 'Pending_MotelPool', '04_Pending_Setpieces_Outbuildings', byKind('motel_pool'), (lm, y, tx) => buildMotelPoolScene(lm, y, tx, []));
await exportLocalLandmark('car_graveyard.glb', 'Pending_CarGraveyard', '04_Pending_Setpieces_Outbuildings', byKind('car_graveyard'), (lm, y, tx) => buildCarGraveyard(lm, y, tx));
await exportLocalLandmark('monster_cave.glb', 'Pending_MonsterCave', '05_Underground_and_Water', byKind('monster_cave'), (lm, y) => buildMonsterCave(lm, y));
await exportLocalLandmark('brundles_lake.glb', 'Pending_BrundlesLake', '05_Underground_and_Water', byKind('forest_lake'), (lm, y) => buildForestLake(lm, y));

// 10. The Box (Sheriff Boyd's Cage)
{
  const dummyScene = new THREE.Group();
  const boxMgr = new TheBoxManager(dummyScene, []);
  const boxGroup = boxMgr.group;
  const bx = boxGroup.position.x;
  const by = boxGroup.position.y;
  const bz = boxGroup.position.z;
  boxGroup.position.set(0, 0, 0);
  await writeGlb('the_box.glb', boxGroup);
  placements.push({
    glb: 'the_box.glb',
    name: 'Pending_TheBox',
    collection: '04_Pending_Setpieces_Outbuildings',
    x: bx, y: by, z: bz, rotY: 0, worldBaked: false,
  });
}

// 11. Outbuildings & Small World Landmarks (Greenhouse, Shed, Root Cellar, Graveyard, Choosing Stone, Playground, Abby's Grave, Farway Tree, Fallen Tree)
{
  const outGroup = new THREE.Group();
  outGroup.name = 'Outbuildings_And_Landmarks';
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0x5c5b56, roughness: 0.96 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xdcd9cf, roughness: 0.85 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x45372b, roughness: 0.92 });
  const rustMetalMat = new THREE.MeshStandardMaterial({ color: 0x53585c, roughness: 0.55, metalness: 0.65 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x7a463b, roughness: 0.92 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6f736e, roughness: 0.96 });
  const glassHouseMat = new THREE.MeshStandardMaterial({ color: 0xaac4b8, roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.58 });

  const makeGable = (w, d, rh, mat, ov = 0.4) => {
    const hw = w * 0.5 + ov;
    const s = new THREE.Shape();
    s.moveTo(-hw, 0); s.lineTo(0, rh); s.lineTo(hw, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d + ov * 2, bevelEnabled: false });
    g.translate(0, 0, -(d + ov * 2) * 0.5);
    return new THREE.Mesh(g, mat);
  };
  const addB = (p, w, h, d, x, y, z, m) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    p.add(mesh);
    return mesh;
  };

  for (const lm of LANDMARKS) {
    if (!['greenhouse', 'shed', 'root_cellar', 'graveyard', 'choosing_stone', 'playground', 'abbys_grave', 'farway_tree', 'fallen_tree', 'the_box'].includes(lm.kind)) continue;
    const baseY = getLandmarkBaseHeight(lm.id);
    const root = new THREE.Group();
    root.name = `Landmark_${lm.id}`;
    root.position.set(lm.x, baseY, lm.z);
    root.rotation.y = lm.rotY || 0;
    if (lm.kind === 'the_box') {
      for (const cx of [-0.95, 0.95]) for (const cz of [-0.95, 0.95]) {
        addB(root, 0.16, 0.55, 0.16, cx, 0.25, cz, darkWoodMat);
        addB(root, 0.15, 2.35, 0.15, cx, 1.72, cz, rustMetalMat);
      }
      addB(root, 2.25, 0.18, 2.25, 0, 0.54, 0, darkWoodMat);
      addB(root, 2.45, 0.22, 2.45, 0, 2.94, 0, rustMetalMat).rotation.x = 0.08;
      addB(root, 2.05, 0.72, 0.1, 0, 0.98, 0.95, darkWoodMat);
      addB(root, 2.05, 0.72, 0.1, 0, 0.98, -0.95, darkWoodMat);
      addB(root, 0.1, 0.72, 2.05, 0.95, 0.98, 0, darkWoodMat);
      addB(root, 0.1, 0.72, 2.05, -0.95, 0.98, 0, darkWoodMat);
    } else if (lm.kind === 'playground') {
      addB(root, 10.6, 0.16, 10.6, 0, 0.05, 0, new THREE.MeshStandardMaterial({ color: 0x7a6c54, roughness: 0.98 }));
      addB(root, 5.2, 0.12, 0.12, -1.6, 3.1, -2.0, rustMetalMat);
      for (const sx of [-4.0, 0.8]) {
        const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6), rustMetalMat);
        l1.position.set(sx, 1.55, -2.8); l1.rotation.x = 0.26; root.add(l1);
        const l2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6), rustMetalMat);
        l2.position.set(sx, 1.55, -1.2); l2.rotation.x = -0.26; root.add(l2);
      }
      for (const bx of [-2.8, -1.6, -0.4]) addB(root, 0.55, 0.06, 0.22, bx, 0.85, -2.0, darkWoodMat);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.15, 14), brickMat);
      disc.position.set(2.5, 0.45, 2.2); root.add(disc);
      addB(root, 0.16, 0.9, 0.16, 2.5, 0.9, 2.2, rustMetalMat);
    } else if (lm.kind === 'greenhouse') {
      addB(root, 9.0, 1.0, 6.2, 0, 0.4, 0, foundationMat);
      addB(root, 8.8, 2.6, 6.0, 0, 2.2, 0, glassHouseMat);
      const gr = makeGable(8.8, 6.0, 2.0, glassHouseMat, 0.15); gr.position.set(0, 3.5, 0); root.add(gr);
      for (const rx of [-4.3, -1.45, 1.45, 4.3]) {
        addB(root, 0.14, 2.7, 0.14, rx, 2.2, 3.0, trimMat);
        addB(root, 0.14, 2.7, 0.14, rx, 2.2, -3.0, trimMat);
      }
    } else if (lm.kind === 'shed') {
      addB(root, 6.4, 3.2, 4.8, 0, 1.5, 0, darkWoodMat);
      const sr = makeGable(6.6, 5.0, 1.8, new THREE.MeshStandardMaterial({ color: lm.roofColor, roughness: 0.92 }), 0.4);
      sr.position.set(0, 3.1, 0); root.add(sr);
    } else if (lm.kind === 'root_cellar') {
      const mnd = new THREE.Mesh(new THREE.SphereGeometry(4.2, 12, 8), new THREE.MeshStandardMaterial({ color: 0x4b5839, roughness: 0.97 }));
      mnd.scale.set(1.15, 0.65, 1.25); mnd.position.set(0, 0.4, -0.5); root.add(mnd);
      addB(root, 3.2, 1.8, 2.4, 0, 0.75, 2.8, stoneMat);
      addB(root, 2.4, 0.18, 2.6, 0, 1.35, 3.4, darkWoodMat).rotation.x = 0.45;
    } else if (lm.kind === 'graveyard') {
      for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
        const hx = -4.2 + c * 2.1 + Math.sin(r * 3 + c) * 0.28;
        const hz = -3.4 + r * 3.1 + Math.cos(c * 2 + r) * 0.25;
        const h = 0.85 + ((r * 5 + c) % 3) * 0.25;
        addB(root, 0.65, h, 0.18, hx, h * 0.45, hz, stoneMat).rotation.z = ((c + r) % 2 === 0 ? 1 : -1) * 0.04;
      }
    } else if (lm.kind === 'choosing_stone') {
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 1), stoneMat);
      rk.scale.set(1.2, 0.72, 1.0); rk.position.set(0, 0.55, 0); root.add(rk);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const sm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), stoneMat);
        sm.position.set(Math.cos(a) * 2.5, 0.2, Math.sin(a) * 2.5); root.add(sm);
      }
    } else if (lm.kind === 'abbys_grave') {
      addB(root, 0.85, 1.35, 0.22, 0, 0.65, 0, stoneMat);
      addB(root, 1.1, 0.22, 0.55, 0, 0.1, 0, stoneMat);
    } else if (lm.kind === 'farway_tree') {
      const bark = new THREE.MeshStandardMaterial({ color: 0x3b3026, roughness: 0.98 });
      const canopy = new THREE.MeshStandardMaterial({ color: 0x2a3b27, roughness: 0.94 });
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 2.35, 7.5, 9), bark);
      tr.position.y = 3.6; root.add(tr);
      addB(root, 1.05, 2.3, 0.65, 0, 1.45, 1.85, new THREE.MeshStandardMaterial({ color: 0x050708 }));
      for (const [cx, cy, cz, r] of [[0, 9.2, 0, 4.2], [-2.8, 7.8, 1.2, 2.9], [2.7, 8.2, -1.0, 3.1], [0.4, 7.6, 2.6, 2.6]]) {
        const fol = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), canopy);
        fol.position.set(cx, cy, cz); root.add(fol);
      }
    } else if (lm.kind === 'fallen_tree') {
      const bark = new THREE.MeshStandardMaterial({ color: 0x473a2d, roughness: 0.97 });
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.92, 13.5, 9), bark);
      log.rotation.z = Math.PI / 2; log.position.set(0, 0.72, 0); root.add(log);
      const rb = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 1), bark);
      rb.position.set(-6.8, 1.2, 0); root.add(rb);
    }
    outGroup.add(root);
  }
  await writeGlb('outbuildings_landmarks.glb', outGroup);
  placements.push({
    glb: 'outbuildings_landmarks.glb', name: 'Pending_Outbuildings_Landmarks', collection: '04_Pending_Setpieces_Outbuildings',
    x: 0, y: 0, z: 0, rotY: 0, worldBaked: true,
  });
}

// 12. Underground Tunnels Network
{
  const tunScene = new THREE.Group();
  tunScene.name = 'Underground_Tunnels_Network';
  buildUndergroundNetwork(tunScene, [], [], []);
  await writeGlb('underground_tunnels.glb', tunScene);
  placements.push({
    glb: 'underground_tunnels.glb', name: 'Pending_Underground_Tunnels', collection: '05_Underground_and_Water',
    x: 0, y: 0, z: 0, rotY: 0, worldBaked: true,
  });
}

// 13. Valley Terrain + Paved & Gravel Road Network
{
  const worldBase = new THREE.Group();
  worldBase.name = 'Terrain_And_Roads';
  worldBase.add(buildTerrain(textures, 'medium'));
  worldBase.add(buildRoadNetwork(textures).group);
  await writeGlb('terrain_roads.glb', worldBase);
  placements.push({
    glb: 'terrain_roads.glb', name: 'World_Terrain_And_Roads', collection: '06_Terrain_Roads_Forest',
    x: 0, y: 0, z: 0, rotY: 0, worldBaked: true,
  });
}

// 14. Forest Evergreens, Bushes & Road Poles (`low` quality keeps geometry super crisp & fast in Blender)
{
  const fol = buildForestAndFoliage('low');
  await writeGlb('forest_foliage.glb', fol.group);
  placements.push({
    glb: 'forest_foliage.glb', name: 'World_Forest_And_Foliage', collection: '06_Terrain_Roads_Forest',
    x: 0, y: 0, z: 0, rotY: 0, worldBaked: true,
  });
}

// 15. Gameplay Props (Talismans & Weapon/Ammo Pickups)
{
  const propScene = new THREE.Group();
  propScene.name = 'FromGameplayProps';
  new TalismanManager(propScene, [], null);
  new WeaponManager(propScene, [], null, null, null, null);
  await writeGlb('gameplay_props.glb', propScene);
  placements.push({
    glb: 'gameplay_props.glb', name: 'World_Talismans_Weapons', collection: '07_Gameplay_Props',
    x: 0, y: 0, z: 0, rotY: 0, worldBaked: true,
  });
}

// Canonical AAA Completed Buildings & Assets placements (imported directly from /public/models/*.glb!)
const aaaSpecs = [];
for (const lm of LANDMARKS) {
  const baseY = getLandmarkBaseHeight(lm.id);
  const map = {
    colony_house: ['/home/yogesh/Videos/FROM/public/models/colony_house.glb', 'AAA_Colony_House', '01_AAA_Migrated_Buildings'],
    post_office: ['/home/yogesh/Videos/FROM/public/models/post_office.glb', 'AAA_Post_Office', '01_AAA_Migrated_Buildings'],
    clinic: ['/home/yogesh/Videos/FROM/public/models/clinic.glb', 'AAA_Clinic_Schoolhouse', '01_AAA_Migrated_Buildings'],
    diner: ['/home/yogesh/Videos/FROM/public/models/diner.glb', 'AAA_TianChen_Diner', '01_AAA_Migrated_Buildings'],
  };
  if (map[lm.kind]) {
    const [glbAbs, name, colName] = map[lm.kind];
    aaaSpecs.push({ glbAbs, name, collection: colName, x: lm.x, y: baseY, z: lm.z, rotY: lm.rotY || 0 });
  } else if (lm.kind === 'house') {
    aaaSpecs.push({
      glbAbs: '/home/yogesh/Videos/FROM/public/models/town_house.glb',
      name: `AAA_${lm.id}`,
      collection: '01_AAA_Migrated_Buildings',
      x: lm.x, y: baseY, z: lm.z, rotY: lm.rotY || 0,
    });
  }
}

// Drivable Vehicles (Colony House Driveways) & Character Kit Showcase (Main Street)
aaaSpecs.push({
  glbAbs: '/home/yogesh/Videos/FROM/public/models/vehicles_kit.glb',
  name: 'AAA_Vehicles_Kit_Reference',
  collection: '02_AAA_Vehicles_and_Characters',
  x: -32.0,
  y: getTerrainHeight(-32.0, -120.5),
  z: -120.5,
  rotY: 0.42,
});
aaaSpecs.push({
  glbAbs: '/home/yogesh/Videos/FROM/public/models/characters_kit.glb',
  name: 'AAA_Characters_Kit_Reference',
  collection: '02_AAA_Vehicles_and_Characters',
  x: 4.0,
  y: getTerrainHeight(4.0, 66.0) + 0.18,
  z: 66.0,
  rotY: 0.0,
});

fs.writeFileSync(
  path.join(OUT_DIR, 'world_placements.json'),
  JSON.stringify({ staging: placements, aaa: aaaSpecs }, null, 2)
);
console.log('ALL_THREEJS_GLBS_EXPORTED');
