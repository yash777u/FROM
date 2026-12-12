import * as THREE from 'three';
import { batchStaticGroup } from './geometryBatcher.js';

/**
 * Builds crisp 3D neon channel block letters ("DINER") with dark metal backing
 * and bright crimson-red neon tube outline mounted on roof steel struts.
 */
function buildNeonDinerSign(redNeonMat, steelMat) {
  const sign = new THREE.Group();

  // Stroke definitions in normalized letter grid [0..1] x [0..1.5]
  const bar = (x1, y1, x2, y2, parent) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const ang = Math.atan2(y2 - y1, x2 - x1);

    // Metal letter channel backing
    const back = new THREE.Mesh(new THREE.BoxGeometry(len + 0.14, 0.22, 0.18), steelMat);
    back.position.set(mx, my, -0.06);
    back.rotation.z = ang;
    back.castShadow = true;
    parent.add(back);

    // Glowing crimson neon front tube (cleanly offset in front of backing to prevent Z-fighting)
    const tube = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.11, 0.07), redNeonMat);
    tube.position.set(mx, my, 0.08);
    tube.rotation.z = ang;
    parent.add(tube);
  };

  const letters = {
    D: [
      [0, 0, 0, 1.45],
      [0, 1.45, 0.58, 1.45],
      [0.58, 1.45, 0.85, 1.12],
      [0.85, 1.12, 0.85, 0.33],
      [0.85, 0.33, 0.58, 0],
      [0.58, 0, 0, 0],
    ],
    I: [
      [0.35, 0, 0.35, 1.45],
      [0.05, 1.45, 0.65, 1.45],
      [0.05, 0, 0.65, 0],
    ],
    N: [
      [0, 0, 0, 1.45],
      [0, 1.45, 0.82, 0],
      [0.82, 0, 0.82, 1.45],
    ],
    E: [
      [0, 0, 0, 1.45],
      [0, 1.45, 0.82, 1.45],
      [0, 0.74, 0.68, 0.74],
      [0, 0, 0.82, 0],
    ],
    R: [
      [0, 0, 0, 1.45],
      [0, 1.45, 0.65, 1.45],
      [0.65, 1.45, 0.82, 1.18],
      [0.82, 1.18, 0.82, 0.92],
      [0.82, 0.92, 0.62, 0.72],
      [0.62, 0.72, 0, 0.72],
      [0.36, 0.72, 0.85, 0],
    ],
  };

  // Horizontal steel mounting rails behind the letters
  for (const ry of [0.35, 1.1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.08, 0.08), steelMat);
    rail.position.set(0, ry, -0.22);
    sign.add(rail);
  }

  // Angled A-frame roof truss struts
  for (const sx of [-2.2, 0, 2.2]) {
    const vert = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.6, 0.09), steelMat);
    vert.position.set(sx, 0.55, -0.22);
    sign.add(vert);
    const diag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.85, 0.08), steelMat);
    diag.position.set(sx, 0.5, -0.82);
    diag.rotation.x = 0.62;
    sign.add(diag);
  }

  const word = 'DINER';
  let cursorX = -2.65;
  for (const ch of word) {
    const g = new THREE.Group();
    g.position.set(cursorX, 0.15, 0);
    for (const seg of letters[ch]) {
      bar(seg[0], seg[1], seg[2], seg[3], g);
    }
    sign.add(g);
    cursorX += ch === 'I' ? 0.96 : 1.18;
  }

  return sign;
}

/**
 * Builds the exact enterable FROM / Mel's / Tian-Chen's Diner (flicker-free & cleaned up):
 * - Removed useless dead-end side steps next to the front planter wall
 * - Eliminated all Z-fighting / coplanar color-flicker on floors, walls, mullions,
 *   countertops, booth tables, stool struts, blinds, and roof fascia
 * - Clean split exterior (ribbed teal) vs interior (warm cream) walls
 * - Full walkable retro interior, Back Storage Room, and 4 interactive hinged doors
 */
export function buildExactDiner(lm, baseY, textures) {
  const root = new THREE.Group();
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = lm.rotY; // Math.PI -> +Z local faces North onto Main Street!
  root.name = 'Landmark_diner_exact';

  const FLOOR_Y = 0.62;
  const CEIL_Y = 3.68;

  // Helpers converting local (lx, lz) -> world (wx, wz) for rotY = Math.PI
  const cosR = Math.cos(lm.rotY);
  const sinR = Math.sin(lm.rotY);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const doors = [];
  const floorZones = [];
  const animatedFans = [];
  const neonGlowMats = [];

  // Shared Diner Materials
  const tealRibbedMat = new THREE.MeshStandardMaterial({
    map: textures.dinerTealRibbed,
    roughness: 0.56,
    metalness: 0.25,
  });
  const tealPaintMat = new THREE.MeshStandardMaterial({
    color: 0x2f7f78,
    roughness: 0.68,
    metalness: 0.08,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d6d8,
    roughness: 0.24,
    metalness: 0.82,
  });
  const fasciaMat = new THREE.MeshStandardMaterial({
    color: 0xc9cec8,
    roughness: 0.42,
    metalness: 0.45,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x5c5e5a,
    roughness: 0.94,
  });
  const stepMat = new THREE.MeshStandardMaterial({
    color: 0x73746f,
    roughness: 0.92,
  });
  const roofMembraneMat = new THREE.MeshStandardMaterial({
    color: 0x3b3e40,
    roughness: 0.94,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x26292c,
    roughness: 0.5,
    metalness: 0.72,
  });
  const redNeonMat = new THREE.MeshStandardMaterial({
    color: 0xff3b2f,
    emissive: 0xff281b,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });
  neonGlowMats.push(redNeonMat);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x9ab4b8,
    emissive: 0xffb34d,
    emissiveIntensity: 0.0,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const blindsMat = new THREE.MeshStandardMaterial({
    map: textures.venetianBlinds,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    roughness: 0.8,
    depthWrite: false,
  });

  // Interior Materials
  const checkerFloorMat = new THREE.MeshStandardMaterial({
    map: textures.dinerCheckerFloor,
    roughness: 0.48,
    metalness: 0.05,
  });
  const greenFloorMat = new THREE.MeshStandardMaterial({
    map: textures.dinerGreenFloor,
    roughness: 0.52,
  });
  const storageFloorMat = new THREE.MeshStandardMaterial({
    color: 0x67655e,
    roughness: 0.95,
  });
  const interiorWallMat = new THREE.MeshStandardMaterial({
    color: 0xd4cfc0,
    emissive: 0x614420,
    emissiveIntensity: 0.0,
    roughness: 0.86,
  });
  const storageWallMat = new THREE.MeshStandardMaterial({
    color: 0x9b9586,
    emissive: 0x4f381b,
    emissiveIntensity: 0.0,
    roughness: 0.94,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xddd7c5,
    emissive: 0x6b4b22,
    emissiveIntensity: 0.0,
    roughness: 0.9,
  });
  const vinylMat = new THREE.MeshStandardMaterial({
    color: 0x7e8589,
    roughness: 0.42,
    metalness: 0.08,
  });
  const formicaMat = new THREE.MeshStandardMaterial({
    color: 0xbcbab0,
    roughness: 0.32,
    metalness: 0.08,
  });
  const quiltedMat = new THREE.MeshStandardMaterial({
    map: textures.quiltedSteel,
    roughness: 0.34,
    metalness: 0.72,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c4330,
    roughness: 0.84,
  });
  const warmGlobeMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b2,
    emissive: 0xffab4a,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  neonGlowMats.push(warmGlobeMat);

  const melsSignMat = new THREE.MeshStandardMaterial({
    map: textures.melsFridgeSign,
    emissiveMap: textures.melsFridgeSign,
    emissive: 0xfff0d4,
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });
  neonGlowMats.push(melsSignMat);

  const box = (w, h, d, x, y, z, mat, cast = true, recv = true, parent = root) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    parent.add(m);
    return m;
  };

  // Helper to register an axis-aligned local collider converted to world space
  const addLocalCollider = (lx, lz, hx, hz, activeFn = null) => {
    const w = toWorld(lx, lz);
    const c = { x: w.x, z: w.z, hx, hz };
    if (activeFn) c.active = activeFn;
    colliders.push(c);
  };

  // Helper to register walkable floor / stair ramp in local bounds
  const addLocalFloorZone = (minX, maxX, minZ, maxZ, heightFn) => {
    floorZones.push({
      containsAndHeight(wx, wz) {
        const dx = wx - lm.x;
        const dz = wz - lm.z;
        const lx = dx * cosR - dz * sinR;
        const lz = dx * sinR + dz * cosR;
        if (lx >= minX && lx <= maxX && lz >= minZ && lz <= maxZ) {
          return baseY + heightFn(lx, lz);
        }
        return null;
      },
    });
  };

  // =========================================================================
  // 1. FOUNDATION, NON-OVERLAPPING FLOORS & WALKABLE ZONES (ZERO Z-FIGHTING!)
  // =========================================================================
  // Keep foundation plinths cleanly BELOW the floor slabs (top at y = FLOOR_Y - 0.10 = 0.52)
  box(18.2, 1.24, 8.8, -0.1, -0.1, -0.2, concreteMat, true, true);
  box(4.4, 1.24, 2.4, -3.4, -0.1, 5.4, concreteMat, true, true);
  box(13.0, 1.24, 5.0, -2.1, -0.1, -7.1, concreteMat, true, true);

  // Exact non-overlapping floor tiles (all top faces at FLOOR_Y = 0.62, zero Z-overlap!):
  // 1) Dining Room Checkered Tile Floor: z from -1.40 to +4.18 (depth = 5.58, center = +1.39)
  box(18.0, 0.08, 5.58, -0.1, FLOOR_Y - 0.04, 1.39, checkerFloorMat, false, true);
  // 2) Projecting Bay Checkered Floor: z from +4.18 to +6.54 (depth = 2.36, center = +5.36)
  box(4.2, 0.08, 2.36, -3.4, FLOOR_Y - 0.04, 5.36, checkerFloorMat, false, true);
  // 3) Mottled Teal-Green Terrazzo Strip: z from -4.54 to -1.40 (depth = 3.14, center = -2.97)
  box(18.0, 0.08, 3.14, -0.1, FLOOR_Y - 0.04, -2.97, greenFloorMat, false, true);
  // 4) Back Storage Room Concrete Floor: z from -9.54 to -4.66 (depth = 4.88, center = -7.10)
  box(12.8, 0.08, 4.88, -2.1, FLOOR_Y - 0.04, -7.1, storageFloorMat, false, true);
  // Clean threshold strip inside storage doorway (z = -4.66..-4.54)
  box(1.32, 0.08, 0.12, -4.2, FLOOR_Y - 0.04, -4.6, chromeMat, false, true);

  // Register walkable interior floor zones
  addLocalFloorZone(-9.1, 8.9, -4.5, 4.15, () => FLOOR_Y);
  addLocalFloorZone(-5.5, -1.15, 4.0, 6.5, () => FLOOR_Y);
  addLocalFloorZone(-8.5, 4.3, -9.5, -4.4, () => FLOOR_Y);

  // =========================================================================
  // 2. CURVED FRONT STEPS, PLANTER BOX, SIDE DOOR STEPS & BACK DOOR STEPS
  //    (Useless dead-end steps next to the planter wall have been REMOVED!)
  // =========================================================================
  const stepRadii = [3.15, 2.65, 2.15, 1.65];
  const stepHeights = [0.16, 0.32, 0.48, FLOOR_Y];
  for (let i = 0; i < stepRadii.length; i++) {
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(stepRadii[i], stepRadii[i], stepHeights[i], 20, 1, false, 0, Math.PI * 0.55),
      stepMat
    );
    cyl.position.set(-1.25, stepHeights[i] * 0.5, 4.15);
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    root.add(cyl);
  }
  addLocalFloorZone(-1.25, 2.1, 4.15, 7.4, (lx, lz) => {
    const dist = Math.hypot(Math.max(0, lx - -1.25), Math.max(0, lz - 4.15));
    const t = Math.max(0, Math.min(1, 1 - (dist - 1.5) / 1.75));
    return t * FLOOR_Y;
  });

  // Turquoise Corrugated Concrete Planter Box in front of Projecting Bay
  box(4.5, 0.84, 1.25, -3.48, 0.42, 7.22, tealRibbedMat);
  box(4.64, 0.12, 1.38, -3.48, 0.9, 7.22, fasciaMat); // Concrete coping cap cleanly above planter walls
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b352a, roughness: 0.98 });
  box(4.1, 0.08, 0.85, -3.48, 0.94, 7.22, soilMat, false, true);
  const weedMat = new THREE.MeshStandardMaterial({ color: 0x4b5c34, roughness: 0.94 });
  for (const wx of [-4.9, -4.1, -3.3, -2.5, -1.8]) {
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), weedMat);
    bush.scale.set(1.2, 0.85, 0.9);
    bush.position.set(wx, 1.12, 7.22);
    root.add(bush);
  }
  addLocalCollider(-3.48, 7.22, 2.35, 0.72);

  // Side Service Door Steps (in front of Door 2 at x = +9.0, z = -3.4)
  for (let s = 0; s < 3; s++) {
    box(0.42, 0.2, 1.65, 9.25 + (2 - s) * 0.42, 0.1 + s * 0.2, -3.4, stepMat);
  }
  addLocalFloorZone(8.9, 10.7, -4.3, -2.5, (lx) => {
    const t = Math.max(0, Math.min(1, 1 - (lx - 9.0) / 1.55));
    return t * FLOOR_Y;
  });

  // Back Storage Exit Steps (in front of Door 4 at x = -1.8, z = -9.6)
  for (let s = 0; s < 3; s++) {
    box(1.7, 0.2, 0.4, -1.8, 0.1 + s * 0.2, -9.85 - (2 - s) * 0.4, stepMat);
  }
  addLocalFloorZone(-2.8, -0.8, -11.2, -9.5, (_lx, lz) => {
    const t = Math.max(0, Math.min(1, 1 - (-9.6 - lz) / 1.45));
    return t * FLOOR_Y;
  });

  // =========================================================================
  // 3. EXTERIOR/INTERIOR SPLIT WALLS & PANORAMIC WINDOWS (ZERO Z-FIGHTING!)
  // =========================================================================
  const addWindowBay = (cx, cz, width, orientation = 'z', withBlinds = true, outwardSign = 1, drawStartMullion = true) => {
    const lowH = 1.05;
    const winH = 1.72;
    const topH = 0.29;
    const extT = 0.12;
    const intT = 0.10;
    const thick = extT + intT; // 0.22 total, split cleanly with ZERO overlap!

    if (orientation === 'z') {
      // Split exterior teal ribbed skin + clean interior warm cream wainscoting
      box(width, lowH, extT, cx, FLOOR_Y + lowH * 0.5, cz + outwardSign * (intT * 0.5), tealRibbedMat);
      box(width, lowH, intT, cx, FLOOR_Y + lowH * 0.5, cz - outwardSign * (extT * 0.5), interiorWallMat);
      // Chrome horizontal window sill & header rails
      box(width, 0.09, thick + 0.06, cx, FLOOR_Y + lowH + 0.045, cz, chromeMat);
      box(width, 0.09, thick + 0.06, cx, FLOOR_Y + lowH + winH + 0.045, cz, chromeMat);
      // Upper transom bar (teal outside, cream inside)
      box(width, topH, extT, cx, FLOOR_Y + lowH + winH + 0.09 + topH * 0.5, cz + outwardSign * (intT * 0.5), tealPaintMat);
      box(width, topH, intT, cx, FLOOR_Y + lowH + winH + 0.09 + topH * 0.5, cz - outwardSign * (extT * 0.5), interiorWallMat);
      // Non-overlapping vertical mullions (skip shared start mullion on adjacent bays!)
      if (drawStartMullion) {
        box(0.12, lowH + winH + topH + 0.08, thick + 0.08, cx - width * 0.5, FLOOR_Y + 1.54, cz, chromeMat);
      }
      box(0.12, lowH + winH + topH + 0.08, thick + 0.08, cx + width * 0.5, FLOOR_Y + 1.54, cz, chromeMat);
      // Clear see-through glass pane
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.14, winH - 0.08), glassMat);
      glass.position.set(cx, FLOOR_Y + lowH + 0.045 + winH * 0.5, cz);
      root.add(glass);
      if (withBlinds) {
        const blind = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.22, winH - 0.12), blindsMat);
        blind.position.set(cx, FLOOR_Y + lowH + 0.045 + winH * 0.5, cz - outwardSign * 0.14);
        root.add(blind);
      }
    } else {
      // Along X wall (east or west wall)
      box(extT, lowH, width, cx + outwardSign * (intT * 0.5), FLOOR_Y + lowH * 0.5, cz, tealRibbedMat);
      box(intT, lowH, width, cx - outwardSign * (extT * 0.5), FLOOR_Y + lowH * 0.5, cz, interiorWallMat);
      box(thick + 0.06, 0.09, width, cx, FLOOR_Y + lowH + 0.045, cz, chromeMat);
      box(thick + 0.06, 0.09, width, cx, FLOOR_Y + lowH + winH + 0.045, cz, chromeMat);
      box(extT, topH, width, cx + outwardSign * (intT * 0.5), FLOOR_Y + lowH + winH + 0.09 + topH * 0.5, cz, tealPaintMat);
      box(intT, topH, width, cx - outwardSign * (extT * 0.5), FLOOR_Y + lowH + winH + 0.09 + topH * 0.5, cz, interiorWallMat);
      if (drawStartMullion) {
        box(thick + 0.08, lowH + winH + topH + 0.08, 0.12, cx, FLOOR_Y + 1.54, cz - width * 0.5, chromeMat);
      }
      box(thick + 0.08, lowH + winH + topH + 0.08, 0.12, cx, FLOOR_Y + 1.54, cz + width * 0.5, chromeMat);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.14, winH - 0.08), glassMat);
      glass.rotation.y = Math.PI / 2;
      glass.position.set(cx, FLOOR_Y + lowH + 0.045 + winH * 0.5, cz);
      root.add(glass);
      if (withBlinds) {
        const blind = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.22, winH - 0.12), blindsMat);
        blind.rotation.y = Math.PI / 2;
        blind.position.set(cx - outwardSign * 0.14, FLOOR_Y + lowH + 0.045 + winH * 0.5, cz);
        root.add(blind);
      }
    }
  };

  // Helper for clean non-overlapping solid dual-face walls (exterior + interior)
  const addDualWall = (w, h, d, cx, cy, cz, extMat, intMat, faceAxis, outwardSign) => {
    const half = (faceAxis === 'z' ? d : w) * 0.5;
    if (faceAxis === 'z') {
      box(w, h, half, cx, cy, cz + outwardSign * half * 0.5, extMat);
      box(w, h, half, cx, cy, cz - outwardSign * half * 0.5, intMat);
    } else {
      box(half, h, d, cx + outwardSign * half * 0.5, cy, cz, extMat);
      box(half, h, d, cx - outwardSign * half * 0.5, cy, cz, intMat);
    }
  };

  // --- Front Facade (Left Wing: 2 exact non-overlapping windows covering -9.2..-5.6) ---
  addWindowBay(-8.3, 4.2, 1.8, 'z', true, 1, true);
  addWindowBay(-6.5, 4.2, 1.8, 'z', true, 1, false);
  addLocalCollider(-7.4, 4.2, 1.85, 0.24);

  // --- Projecting Center-Left Bay (Front window at z=+6.6, Left wall at x=-5.6) ---
  addWindowBay(-3.4, 6.6, 4.4, 'z', true, 1, true);
  addLocalCollider(-3.4, 6.6, 2.25, 0.24);
  addWindowBay(-5.6, 5.4, 2.4, 'x', true, -1, true);
  addLocalCollider(-5.6, 5.4, 0.24, 1.25);

  // --- Projecting Bay RIGHT Return Wall (MAIN FRONT DOOR ALCOVE at x = -1.2, z = +4.2..+6.6) ---
  box(0.22, 3.06, 0.58, -1.2, FLOOR_Y + 1.53, 6.31, chromeMat);
  box(0.22, 3.06, 0.58, -1.2, FLOOR_Y + 1.53, 4.49, chromeMat);
  box(0.24, 0.82, 1.24, -1.2, FLOOR_Y + 2.65, 5.4, tealPaintMat);
  addLocalCollider(-1.2, 6.36, 0.2, 0.28);
  addLocalCollider(-1.2, 4.44, 0.2, 0.28);

  // --- Main Right Wing Front Wall (3 exact non-overlapping panoramic windows: x = -1.2..+9.0) ---
  addWindowBay(0.5, 4.2, 3.4, 'z', true, 1, false);
  addWindowBay(3.9, 4.2, 3.4, 'z', true, 1, false);
  addWindowBay(7.3, 4.2, 3.4, 'z', true, 1, false);
  addLocalCollider(3.9, 4.2, 5.1, 0.24);

  // --- Right End Wall (x = +9.0, 3 non-overlapping windows + Side Service Door at z = -3.4) ---
  addWindowBay(9.0, 3.05, 2.3, 'x', false, 1, true);
  addWindowBay(9.0, 0.75, 2.3, 'x', false, 1, false);
  addWindowBay(9.0, -1.4, 2.0, 'x', false, 1, false);
  box(0.24, 3.06, 0.38, 9.0, FLOOR_Y + 1.53, -2.59, chromeMat);
  addDualWall(0.24, 3.06, 0.58, 9.0, FLOOR_Y + 1.53, -4.31, tealRibbedMat, interiorWallMat, 'x', 1);
  box(0.24, 0.84, 1.24, 9.0, FLOOR_Y + 2.64, -3.4, tealPaintMat);
  addLocalCollider(9.0, 0.85, 0.24, 3.45);
  addLocalCollider(9.0, -4.35, 0.24, 0.28);

  // --- Left End Wall (x = -9.2, z = -4.6..+4.2) ---
  addWindowBay(-9.2, 2.4, 3.4, 'x', true, -1, true);
  addDualWall(0.24, 3.06, 5.3, -9.2, FLOOR_Y + 1.53, -1.95, tealRibbedMat, interiorWallMat, 'x', -1);
  addLocalCollider(-9.2, -0.2, 0.26, 4.5);

  // --- Rear Wall Dividing Diner Dining/Kitchen from Back Storage Room (z = -4.6) ---
  // Interior Storage Doorway opening at x ∈ [-4.85, -3.55] (1.3m wide!)
  addDualWall(4.35, 3.06, 0.24, -7.02, FLOOR_Y + 1.53, -4.6, storageWallMat, interiorWallMat, 'z', -1);
  addLocalCollider(-7.02, -4.6, 2.18, 0.24);
  // Right-interior section (storage side x = -3.55..+4.4, exterior side x = +4.4..+9.0)
  addDualWall(7.95, 3.06, 0.24, 0.425, FLOOR_Y + 1.53, -4.6, storageWallMat, interiorWallMat, 'z', -1);
  addDualWall(4.6, 3.06, 0.24, 6.7, FLOOR_Y + 1.53, -4.6, tealRibbedMat, interiorWallMat, 'z', -1);
  addLocalCollider(2.72, -4.6, 6.28, 0.24);
  box(1.3, 0.82, 0.24, -4.2, FLOOR_Y + 2.65, -4.6, tealPaintMat);

  // --- Back Storage Room Exterior Walls (x: -8.6..+4.4, z: -9.6..-4.6) ---
  addDualWall(0.24, 3.06, 5.0, -8.6, FLOOR_Y + 1.53, -7.1, tealRibbedMat, storageWallMat, 'x', -1);
  addLocalCollider(-8.6, -7.1, 0.24, 2.55);
  addDualWall(0.24, 3.06, 5.0, 4.4, FLOOR_Y + 1.53, -7.1, tealRibbedMat, storageWallMat, 'x', 1);
  addLocalCollider(4.4, -7.1, 0.24, 2.55);
  // Rear storage wall (z = -9.6) with Back Exterior Door opening at x ∈ [-2.4, -1.2]
  addDualWall(6.2, 3.06, 0.24, -5.5, FLOOR_Y + 1.53, -9.6, tealRibbedMat, storageWallMat, 'z', -1);
  addLocalCollider(-5.5, -9.6, 3.1, 0.24);
  addDualWall(5.6, 3.06, 0.24, 1.6, FLOOR_Y + 1.53, -9.6, tealRibbedMat, storageWallMat, 'z', -1);
  addLocalCollider(1.6, -9.6, 2.8, 0.24);
  box(1.2, 0.82, 0.24, -1.8, FLOOR_Y + 2.65, -9.6, tealPaintMat);

  // =========================================================================
  // 4. ART-DECO ROOF OVERHANG, RED NEON ROOFLINE & 3D "DINER" SIGN
  //    (Clean vertical separation between ceiling, fascia & membrane!)
  // =========================================================================
  box(19.4, 0.14, 10.0, -0.1, CEIL_Y + 0.07, -0.2, ceilingMat, false, true);
  box(19.6, 0.64, 10.2, -0.1, CEIL_Y + 0.48, -0.2, fasciaMat);
  box(19.0, 0.12, 9.6, -0.1, CEIL_Y + 0.87, -0.2, roofMembraneMat);
  // Fluted chrome trim bands cleanly outside fascia
  box(19.72, 0.07, 10.32, -0.1, CEIL_Y + 0.34, -0.2, chromeMat);
  box(19.72, 0.07, 10.32, -0.1, CEIL_Y + 0.62, -0.2, chromeMat);

  // Projecting Vestibule Roof Overhang
  box(5.6, 0.72, 3.6, -3.4, CEIL_Y + 0.56, 5.5, fasciaMat);
  box(5.72, 0.08, 3.72, -3.4, CEIL_Y + 0.44, 5.5, chromeMat);
  box(5.72, 0.08, 3.72, -3.4, CEIL_Y + 0.74, 5.5, chromeMat);

  // Glowing Crimson-Red Neon Tube wrapping the Diner Roofline
  const neonY = CEIL_Y + 0.82;
  box(5.78, 0.09, 0.09, -3.4, neonY + 0.12, 7.36, redNeonMat, false, false);
  box(0.09, 0.09, 2.55, -6.28, neonY + 0.12, 6.08, redNeonMat, false, false);
  box(0.09, 0.09, 2.55, -0.52, neonY + 0.12, 6.08, redNeonMat, false, false);
  box(3.55, 0.09, 0.09, -8.0, neonY, 4.94, redNeonMat, false, false);
  box(10.3, 0.09, 0.09, 4.55, neonY, 4.94, redNeonMat, false, false);
  box(0.09, 0.09, 10.2, 9.74, neonY, -0.2, redNeonMat, false, false);
  box(0.09, 0.09, 10.2, -9.92, neonY, -0.2, redNeonMat, false, false);

  // Back Storage Room Flat Roof + Ceiling + Rooftop HVAC
  box(13.4, 0.14, 5.4, -2.1, CEIL_Y + 0.07, -7.1, ceilingMat, false, true);
  box(13.6, 0.4, 5.6, -2.1, CEIL_Y + 0.36, -7.1, fasciaMat);
  box(13.0, 0.12, 5.1, -2.1, CEIL_Y + 0.63, -7.1, roofMembraneMat);
  box(2.1, 0.95, 1.7, 3.8, CEIL_Y + 1.38, -2.2, darkSteelMat);
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.9, 10), chromeMat);
  vent.position.set(0.2, CEIL_Y + 1.32, -3.0);
  root.add(vent);

  // Iconic Rooftop 3D Neon "DINER" Sign above the projecting front bay
  const neonSign = buildNeonDinerSign(redNeonMat, darkSteelMat);
  neonSign.position.set(-3.4, CEIL_Y + 0.98, 5.35);
  root.add(neonSign);

  // =========================================================================
  // 5. FOUR INTERACTIVE HINGED DOORS
  // =========================================================================
  const createHingedDoor = ({ id, label, hingeX, hingeZ, width, height, orientation, swingDir, style }) => {
    const pivot = new THREE.Group();
    pivot.userData.dynamic = true;
    pivot.position.set(hingeX, FLOOR_Y, hingeZ);
    root.add(pivot);

    const leaf = new THREE.Group();
    if (orientation === 'x-wall') {
      leaf.position.set(0, 0, width * 0.5);
    } else {
      leaf.position.set(width * 0.5, 0, 0);
    }
    pivot.add(leaf);

    const t = 0.08;
    const isX = orientation === 'x-wall';
    const lw = isX ? t : width;
    const ld = isX ? width : t;

    if (style === 'glass-diner') {
      const frame = (w, h, d, x, y, z, mat) => box(w, h, d, x, y, z, mat, true, true, leaf);
      frame(lw, 0.52, ld, 0, 0.26, 0, chromeMat);
      frame(lw, 0.14, ld, 0, height - 0.07, 0, chromeMat);
      frame(lw, 0.1, ld, 0, 1.02, 0, chromeMat);
      if (isX) {
        frame(t, height, 0.11, 0, height * 0.5, -width * 0.5 + 0.055, chromeMat);
        frame(t, height, 0.11, 0, height * 0.5, width * 0.5 - 0.055, chromeMat);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, width - 0.18), chromeMat);
        bar.position.set(0, 1.05, 0);
        bar.rotation.x = 0.24;
        leaf.add(bar);
        const g = new THREE.Mesh(new THREE.BoxGeometry(0.02, height - 0.68, width - 0.24), glassMat);
        g.position.set(0, 1.32, 0);
        leaf.add(g);
      } else {
        frame(0.11, height, t, -width * 0.5 + 0.055, height * 0.5, 0, chromeMat);
        frame(0.11, height, t, width * 0.5 - 0.055, height * 0.5, 0, chromeMat);
        const g = new THREE.Mesh(new THREE.BoxGeometry(width - 0.24, height - 0.68, 0.02), glassMat);
        g.position.set(0, 1.32, 0);
        leaf.add(g);
      }
    } else if (style === 'wood-interior') {
      box(lw, height, ld, 0, height * 0.5, 0, tealPaintMat, true, true, leaf);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), chromeMat);
      knob.position.set(isX ? 0.09 : width * 0.36, 1.02, isX ? width * 0.36 : 0.09);
      leaf.add(knob);
      const knob2 = knob.clone();
      knob2.position.set(isX ? -0.09 : width * 0.36, 1.02, isX ? width * 0.36 : -0.09);
      leaf.add(knob2);
      box(isX ? 0.1 : 0.42, 0.48, isX ? 0.42 : 0.1, 0, 1.56, 0, glassMat, false, false, leaf);
    } else {
      box(lw, height, ld, 0, height * 0.5, 0, fasciaMat, true, true, leaf);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.16), darkSteelMat);
      handle.position.set(isX ? 0 : width * 0.36, 1.02, isX ? width * 0.36 : 0);
      leaf.add(handle);
    }

    const doorCenterLocal = isX
      ? { x: hingeX, z: hingeZ + width * 0.5 }
      : { x: hingeX + width * 0.5, z: hingeZ };
    const worldCenter = toWorld(doorCenterLocal.x, doorCenterLocal.z);

    const doorObj = {
      id,
      label,
      isOpen: false,
      openAmount: 0,
      pivot,
      maxAngle: swingDir * 1.62,
      worldPos: new THREE.Vector3(worldCenter.x, baseY + FLOOR_Y + 1.15, worldCenter.z),
      chime: style === 'glass-diner',
      toggle() {
        this.isOpen = !this.isOpen;
        return this.isOpen;
      },
      update(dt) {
        const target = this.isOpen ? 1 : 0;
        this.openAmount += (target - this.openAmount) * Math.min(1, dt * 8.5);
        this.pivot.rotation.y = this.openAmount * this.maxAngle;
      },
    };

    addLocalCollider(
      doorCenterLocal.x,
      doorCenterLocal.z,
      isX ? 0.2 : width * 0.5,
      isX ? width * 0.5 : 0.2,
      () => doorObj.openAmount < 0.4
    );

    doors.push(doorObj);
    return doorObj;
  };

  createHingedDoor({
    id: 'diner_front_door',
    label: 'Diner Front Door',
    hingeX: -1.2,
    hingeZ: 4.78,
    width: 1.24,
    height: 2.24,
    orientation: 'x-wall',
    swingDir: 1,
    style: 'glass-diner',
  });

  createHingedDoor({
    id: 'diner_side_door',
    label: 'Diner Side Door',
    hingeX: 9.0,
    hingeZ: -4.02,
    width: 1.24,
    height: 2.22,
    orientation: 'x-wall',
    swingDir: -1,
    style: 'steel-service',
  });

  createHingedDoor({
    id: 'diner_storage_door',
    label: 'Back Storage Room Door',
    hingeX: -4.85,
    hingeZ: -4.6,
    width: 1.3,
    height: 2.24,
    orientation: 'z-wall',
    swingDir: 1,
    style: 'wood-interior',
  });

  createHingedDoor({
    id: 'diner_back_exit',
    label: 'Storage Back Exit Door',
    hingeX: -2.4,
    hingeZ: -9.6,
    width: 1.2,
    height: 2.22,
    orientation: 'z-wall',
    swingDir: -1,
    style: 'steel-service',
  });

  // =========================================================================
  // 6. RETRO DINER INTERIOR (FLICKER-FREE COUNTER, STOOLS, BOOTHS & FRIDGE!)
  // =========================================================================
  // Raised teal-green footrest step cleanly above floor (top at FLOOR_Y + 0.14)
  box(8.4, 0.13, 1.35, 1.3, FLOOR_Y + 0.07, -0.55, greenFloorMat, false, true);
  // Counter body with non-overlapping end panels
  box(7.8, 0.96, 0.72, 1.3, FLOOR_Y + 0.54, -1.35, quiltedMat);
  box(0.08, 0.96, 0.74, -2.64, FLOOR_Y + 0.54, -1.35, tealPaintMat);
  box(0.08, 0.96, 0.74, 5.24, FLOOR_Y + 0.54, -1.35, tealPaintMat);
  // Overhanging Formica countertop + lower-offset chrome edge band (ZERO top-surface Z-fighting!)
  box(8.05, 0.08, 0.98, 1.3, FLOOR_Y + 1.07, -1.28, formicaMat);
  box(8.12, 0.045, 1.03, 1.3, FLOOR_Y + 1.045, -1.28, chromeMat);
  addLocalCollider(1.3, -1.35, 4.05, 0.52);

  // 8 Swivel Stools (backrest struts offset cleanly behind vinyl cushion!)
  const stoolPedestalGeo = new THREE.CylinderGeometry(0.055, 0.09, 0.54, 8);
  const stoolBaseGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.05, 10);
  for (let i = 0; i < 8; i++) {
    const sx = -2.1 + i * 0.97;
    const sz = -0.45;
    const base = new THREE.Mesh(stoolBaseGeo, chromeMat);
    base.position.set(sx, FLOOR_Y + 0.165, sz);
    root.add(base);
    const ped = new THREE.Mesh(stoolPedestalGeo, chromeMat);
    ped.position.set(sx, FLOOR_Y + 0.44, sz);
    root.add(ped);
    box(0.46, 0.11, 0.44, sx, FLOOR_Y + 0.74, sz, vinylMat);
    box(0.035, 0.34, 0.035, sx - 0.16, FLOOR_Y + 0.92, sz + 0.24, chromeMat);
    box(0.035, 0.34, 0.035, sx + 0.16, FLOOR_Y + 0.92, sz + 0.24, chromeMat);
    box(0.46, 0.22, 0.09, sx, FLOOR_Y + 1.06, sz + 0.18, vinylMat);
  }

  // Countertop Props: Glass Pie Dome, Napkin Dispensers, Ketchup & Mustard
  const pieBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.05, 14), chromeMat);
  pieBase.position.set(3.8, FLOOR_Y + 1.14, -1.35);
  root.add(pieBase);
  const pieDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    glassMat
  );
  pieDome.position.set(3.8, FLOOR_Y + 1.165, -1.35);
  root.add(pieDome);
  const redCondMat = new THREE.MeshStandardMaterial({ color: 0xb52b23, roughness: 0.4 });
  const yellowCondMat = new THREE.MeshStandardMaterial({ color: 0xd9a734, roughness: 0.4 });
  for (const cx of [-1.4, 0.6, 2.5, 4.6]) {
    box(0.12, 0.16, 0.08, cx, FLOOR_Y + 1.19, -1.48, chromeMat);
    const k = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.17, 7), redCondMat);
    k.position.set(cx + 0.14, FLOOR_Y + 1.195, -1.48);
    root.add(k);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.16, 7), yellowCondMat);
    m.position.set(cx + 0.22, FLOOR_Y + 1.19, -1.48);
    root.add(m);
  }

  // Hanging Coffee Mug Soffit Beam
  box(9.6, 0.36, 0.34, 1.3, CEIL_Y - 0.24, -1.15, interiorWallMat);
  box(9.68, 0.1, 0.4, 1.3, CEIL_Y - 0.47, -1.15, tealPaintMat);
  const mugGeo = new THREE.CylinderGeometry(0.065, 0.06, 0.14, 8);
  const mugColors = [0xefeae0, 0xe8be3b, 0xd9d2c3, 0x8ea9a8, 0xc7684b, 0xf2efe8];
  const mugMats = mugColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35 }));
  for (let i = 0; i < 34; i++) {
    const mug = new THREE.Mesh(mugGeo, mugMats[i % mugMats.length]);
    mug.position.set(-3.2 + i * 0.275, CEIL_Y - 0.62, -0.96);
    mug.rotation.z = (i % 3 - 1) * 0.08;
    root.add(mug);
  }

  // Behind the Counter: Prep Bench, Coffee Urns, Kitchen Pass-Through
  box(7.6, 0.92, 0.78, 1.3, FLOOR_Y + 0.46, -3.95, chromeMat);
  addLocalCollider(1.3, -3.95, 3.85, 0.45);
  box(0.75, 0.72, 0.52, -1.4, FLOOR_Y + 1.28, -3.95, darkSteelMat);
  box(0.55, 0.62, 0.45, -0.45, FLOOR_Y + 1.23, -3.95, chromeMat);
  box(0.85, 0.76, 0.55, 3.9, FLOOR_Y + 1.3, -3.95, darkSteelMat);
  box(3.4, 1.15, 0.14, 1.5, FLOOR_Y + 1.85, -4.41, darkSteelMat);
  box(3.2, 0.95, 0.04, 1.5, FLOOR_Y + 1.85, -4.32, warmGlobeMat, false, false);
  box(4.8, 0.14, 0.45, 1.5, FLOOR_Y + 2.52, -4.2, tealPaintMat);
  for (let b = 0; b < 14; b++) {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.05, 0.24 + (b % 3) * 0.06, 7),
      b % 2 === 0 ? redCondMat : b % 3 === 0 ? yellowCondMat : tealPaintMat
    );
    bottle.position.set(-0.6 + b * 0.32, FLOOR_Y + 2.72, -4.2);
    root.add(bottle);
  }

  // "Mel's DINER" Illuminated Glass-Door Beverage Fridge
  const fx = 6.35;
  const fz = -3.4;
  box(1.32, 2.06, 0.92, fx, FLOOR_Y + 1.03, fz, darkSteelMat);
  const fridgeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff5e4,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });
  neonGlowMats.push(fridgeGlowMat);
  box(1.12, 1.68, 0.06, fx, FLOOR_Y + 1.02, fz + 0.18, fridgeGlowMat, false, false);
  box(1.16, 1.72, 0.03, fx, FLOOR_Y + 1.02, fz + 0.48, glassMat, false, false);
  const milkMat = new THREE.MeshStandardMaterial({ color: 0xf4ece4, roughness: 0.35 });
  for (const sy of [0.55, 1.05, 1.52]) {
    box(1.1, 0.04, 0.56, fx, FLOOR_Y + sy, fz + 0.16, chromeMat);
    box(0.24, 0.32, 0.2, fx - 0.3, FLOOR_Y + sy + 0.18, fz + 0.24, milkMat);
    box(0.24, 0.32, 0.2, fx + 0.02, FLOOR_Y + sy + 0.18, fz + 0.24, milkMat);
    box(0.22, 0.28, 0.2, fx + 0.34, FLOOR_Y + sy + 0.16, fz + 0.24, redCondMat);
  }
  box(1.36, 0.42, 0.94, fx, FLOOR_Y + 2.27, fz, darkSteelMat);
  const melsFace = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.36), melsSignMat);
  melsFace.position.set(fx, FLOOR_Y + 2.27, fz + 0.485);
  root.add(melsFace);
  addLocalCollider(fx, fz, 0.72, 0.52);

  // Retro Grey-Vinyl Window Booths (flicker-free chrome trim offsets!)
  const addBooth = (bx, bz, withPendant = true) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 8), chromeMat);
    leg.position.set(bx, FLOOR_Y + 0.36, bz);
    root.add(leg);
    box(1.22, 0.07, 0.88, bx, FLOOR_Y + 0.76, bz, formicaMat);
    box(1.27, 0.04, 0.93, bx, FLOOR_Y + 0.735, bz, chromeMat);

    // Tabletop Mini-Jukebox Selector Box
    box(0.22, 0.28, 0.16, bx, FLOOR_Y + 0.935, bz + 0.3, chromeMat);
    box(0.17, 0.18, 0.03, bx, FLOOR_Y + 0.94, bz + 0.205, warmGlobeMat, false, false);

    for (const side of [-1, 1]) {
      const sx = bx + side * 0.88;
      box(0.56, 0.42, 1.08, sx, FLOOR_Y + 0.21, bz, vinylMat);
      box(0.16, 0.58, 1.08, sx + side * 0.22, FLOOR_Y + 0.71, bz, vinylMat);
      box(0.18, 0.05, 1.1, sx + side * 0.22, FLOOR_Y + 1.025, bz, chromeMat);
    }

    if (withPendant) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.25, 5), darkSteelMat);
      cord.position.set(bx, CEIL_Y - 0.62, bz);
      root.add(cord);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), warmGlobeMat);
      globe.position.set(bx, CEIL_Y - 1.32, bz);
      root.add(globe);
    }

    addLocalCollider(bx, bz, 1.24, 0.6);
  };

  addBooth(0.7, 3.15, true);
  addBooth(3.95, 3.15, true);
  addBooth(7.15, 3.15, true);
  addBooth(-7.35, 3.1, true);
  box(1.1, 0.07, 1.1, 7.65, FLOOR_Y + 0.75, 0.45, formicaMat);
  const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 8), chromeMat);
  tLeg.position.set(7.65, FLOOR_Y + 0.36, 0.45);
  root.add(tLeg);
  addLocalCollider(7.65, 0.45, 0.6, 0.6);

  // Far-left Turquoise Partition Wall beside Storage Doorway
  box(0.24, 3.04, 2.2, -5.4, FLOOR_Y + 1.52, -3.45, tealPaintMat);
  addLocalCollider(-5.4, -3.45, 0.16, 1.15);

  // Ceiling Fans
  const addCeilingFan = (fxPos, fzPos) => {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 6), darkSteelMat);
    stem.position.set(fxPos, CEIL_Y - 0.21, fzPos);
    root.add(stem);

    const spinner = new THREE.Group();
    spinner.userData.dynamic = true;
    spinner.position.set(fxPos, CEIL_Y - 0.44, fzPos);
    for (let b = 0; b < 5; b++) {
      const ang = (b / 5) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.025, 0.16), woodMat);
      blade.position.set(Math.cos(ang) * 0.48, 0, Math.sin(ang) * 0.48);
      blade.rotation.y = -ang;
      spinner.add(blade);
    }
    root.add(spinner);
    animatedFans.push(spinner);

    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), warmGlobeMat);
    bowl.scale.set(1, 0.6, 1);
    bowl.position.set(fxPos, CEIL_Y - 0.58, fzPos);
    root.add(bowl);
  };
  addCeilingFan(-2.2, 0.8);
  addCeilingFan(3.2, 0.8);

  for (const lx of [-1.8, 0.5, 2.8, 5.0]) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), warmGlobeMat);
    disc.position.set(lx, CEIL_Y - 0.03, -2.5);
    root.add(disc);
  }

  // =========================================================================
  // 7. BACK STORAGE ROOM INTERIOR
  // =========================================================================
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x9c7b52, roughness: 0.92 });
  const boxCardMat = new THREE.MeshStandardMaterial({ color: 0x8e7454, roughness: 0.94 });
  const canMat = new THREE.MeshStandardMaterial({ color: 0xb8bec2, roughness: 0.38, metalness: 0.6 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x7eb4cf,
    roughness: 0.22,
    transparent: true,
    opacity: 0.78,
  });
  const freezerMat = new THREE.MeshStandardMaterial({ color: 0xe4e5df, roughness: 0.45 });

  const addStorageRack = (rx, rz, length, rotY = 0) => {
    const rack = new THREE.Group();
    rack.position.set(rx, FLOOR_Y, rz);
    rack.rotation.y = rotY;
    root.add(rack);

    const depth = 0.72;
    const h = 2.25;
    for (const px of [-length * 0.48, length * 0.48]) {
      for (const pz of [-depth * 0.45, depth * 0.45]) {
        box(0.06, h, 0.06, px, h * 0.5, pz, darkSteelMat, false, true, rack);
      }
    }
    const shelfYs = [0.22, 0.88, 1.52, 2.12];
    for (let s = 0; s < shelfYs.length; s++) {
      const sy = shelfYs[s];
      box(length, 0.05, depth, 0, sy, 0, woodMat, false, true, rack);

      if (s === 0) {
        for (let x = -length * 0.36; x <= length * 0.36; x += 0.78) {
          box(0.56, 0.44, 0.52, x, sy + 0.245, 0, crateMat, false, true, rack);
        }
      } else if (s === 1) {
        for (let x = -length * 0.38; x <= length * 0.38; x += 0.62) {
          box(0.46, 0.38 + ((Math.round(x * 10) % 2) * 0.08), 0.48, x, sy + 0.225, 0, boxCardMat, false, true, rack);
        }
      } else if (s === 2) {
        for (let x = -length * 0.4; x <= length * 0.4; x += 0.24) {
          const can = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 7), canMat);
          can.position.set(x, sy + 0.115, 0.12);
          rack.add(can);
          const can2 = can.clone();
          can2.position.set(x, sy + 0.115, -0.14);
          rack.add(can2);
        }
      } else {
        const suitColors = [0x5d3d2e, 0x3b4954, 0x6b583e, 0x4b3838];
        let idx = 0;
        for (let x = -length * 0.34; x <= length * 0.34; x += 0.82) {
          const sMat = new THREE.MeshStandardMaterial({
            color: suitColors[idx++ % suitColors.length],
            roughness: 0.78,
          });
          box(0.62, 0.26, 0.44, x, sy + 0.155, 0, sMat, false, true, rack);
        }
      }
    }
  };

  addStorageRack(-7.9, -7.1, 4.1, Math.PI / 2);
  addLocalCollider(-7.9, -7.1, 0.45, 2.1);

  addStorageRack(-5.2, -8.9, 3.2, 0);
  addLocalCollider(-5.2, -8.9, 1.65, 0.45);

  addStorageRack(1.4, -8.9, 3.6, 0);
  addLocalCollider(1.4, -8.9, 1.85, 0.45);

  box(0.95, 0.92, 1.95, 3.55, FLOOR_Y + 0.46, -6.2, freezerMat);
  addLocalCollider(3.55, -6.2, 0.55, 1.02);

  for (const [jx, jz] of [
    [3.5, -7.7],
    [3.5, -8.15],
    [2.95, -7.9],
  ]) {
    const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.48, 8), waterMat);
    jug.position.set(jx, FLOOR_Y + 0.24, jz);
    root.add(jug);
  }

  box(1.3, 0.14, 1.1, -6.4, FLOOR_Y + 0.07, -6.4, woodMat);
  box(0.62, 0.5, 0.55, -6.65, FLOOR_Y + 0.39, -6.6, crateMat);
  box(0.55, 0.42, 0.5, -6.1, FLOOR_Y + 0.35, -6.2, boxCardMat);
  addLocalCollider(-6.4, -6.4, 0.72, 0.6);

  const sCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 5), darkSteelMat);
  sCord.position.set(-2.2, CEIL_Y - 0.28, -7.0);
  root.add(sCord);
  const sBulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), warmGlobeMat);
  sBulb.position.set(-2.2, CEIL_Y - 0.62, -7.0);
  root.add(sBulb);

  // Walkable solid Diner roof (prevents falling through roof!)
  floorZones.push({
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const onMainRoof = lx >= -9.3 && lx <= 9.1 && lz >= -4.7 && lz <= 4.3;
      const onBayRoof = lx >= -5.7 && lx <= -1.1 && lz >= 4.2 && lz <= 6.7;
      const onStorageRoof = lx >= -9.3 && lx <= 4.5 && lz >= -8.6 && lz <= -4.6;
      if (onMainRoof || onBayRoof || onStorageRoof) {
        return baseY + CEIL_Y + 0.34;
      }
      return null;
    },
  });

  // =========================================================================
  // 7B. EERIE AUTO-PLAYING WINDOW-SIDE DINER RADIO & EXACT BOOTH SEATING
  // =========================================================================
  // Mount the eerie auto-playing radio right on the Window-Side Booth #2 tabletop (x=3.95, z=3.45)!
  const radioX = 3.95;
  const radioZ = 3.46;
  const radioY = FLOOR_Y + 0.79;
  const radioDialMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xff9b32,
    emissiveIntensity: 0.0,
    roughness: 0.25,
  });
  // Glowing amber dial face mounted right on the window-side tabletop jukebox/radio!
  box(0.24, 0.2, 0.035, radioX, radioY + 0.16, radioZ - 0.085, radioDialMat, false, false);

  const radioWorld = toWorld(radioX, radioZ);
  let radioPlaying = false;
  let radioAutoTimer = 12 + Math.random() * 12; // Automatically clicks ON & OFF by itself!
  let radioNoteTimer = 0;
  let radioNoteIdx = 0;
  const radioMelody = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 329.63, 246.94];

  const dinerRadioDoor = {
    id: 'diner_auto_radio',
    label: 'Window Booth Radio',
    isOpen: false,
    chime: false,
    worldPos: new THREE.Vector3(radioWorld.x, baseY + radioY + 0.22, radioWorld.z),
    getPromptText() {
      return radioPlaying ? 'Turn Off Window Radio' : 'Turn On Window Radio';
    },
    toggle() {
      radioPlaying = !radioPlaying;
      this.isOpen = radioPlaying;
      radioAutoTimer = radioPlaying ? 15 + Math.random() * 10 : 20 + Math.random() * 18;
      return radioPlaying;
    },
    update(dt, cameraPos) {
      radioAutoTimer -= dt;
      if (radioAutoTimer <= 0) {
        radioPlaying = !radioPlaying;
        this.isOpen = radioPlaying;
        radioAutoTimer = radioPlaying ? 13 + Math.random() * 9 : 18 + Math.random() * 18;
      }
      radioDialMat.emissiveIntensity = radioPlaying ? 2.4 + Math.sin(performance.now() * 0.012) * 0.4 : 0.0;

      if (radioPlaying && cameraPos) {
        const dist = Math.hypot(cameraPos.x - radioWorld.x, cameraPos.z - radioWorld.z);
        if (dist < 22) {
          radioNoteTimer -= dt;
          if (radioNoteTimer <= 0) {
            radioNoteTimer = 0.56;
            const ctx = window.__FROM_WORLD__?.soundscape?.ctx;
            if (ctx && ctx.state === 'running') {
              const atten = Math.max(0, 1 - dist / 22);
              const now = ctx.currentTime;
              const osc = ctx.createOscillator();
              const bp = ctx.createBiquadFilter();
              const g = ctx.createGain();
              osc.type = 'sawtooth';
              osc.frequency.setValueAtTime(radioMelody[radioNoteIdx % radioMelody.length], now);
              bp.type = 'bandpass';
              bp.frequency.value = 1150;
              bp.Q.value = 3.2; // Vintage tinny AM radio EQ!
              g.gain.setValueAtTime(0.0001, now);
              g.gain.linearRampToValueAtTime(0.065 * atten, now + 0.03);
              g.gain.exponentialRampToValueAtTime(0.0008, now + 0.5);
              osc.connect(bp);
              bp.connect(g);
              g.connect(ctx.destination);
              osc.start(now);
              osc.stop(now + 0.52);
            }
            radioNoteIdx++;
          }
        }
      }
    },
  };
  doors.push(dinerRadioDoor);

  // Exact Sittable Diner Booth Seats resting squarely ON the Booth #2 vinyl cushions (x=3.12 & x=4.78, z=3.15)!
  // Bench cushion top is at FLOOR_Y + 0.42 -> eyePos at FLOOR_Y + 1.18 puts hips flush on cushion!
  const boothLeftW = toWorld(3.12, 3.15);
  const boothRightW = toWorld(4.78, 3.15);
  const boothExitW = toWorld(3.95, 1.85);
  const boothSeats = [
    {
      id: 'diner_booth_west',
      label: 'Diner Booth (Left Bench)',
      eyePos: new THREE.Vector3(boothLeftW.x, baseY + FLOOR_Y + 1.18, boothLeftW.z),
      exitPos: new THREE.Vector3(boothExitW.x, baseY + FLOOR_Y, boothExitW.z),
      forwardYaw: (lm.rotY || 0) - Math.PI * 0.5, // Facing East toward booth table
    },
    {
      id: 'diner_booth_east',
      label: 'Diner Booth (Right Bench)',
      eyePos: new THREE.Vector3(boothRightW.x, baseY + FLOOR_Y + 1.18, boothRightW.z),
      exitPos: new THREE.Vector3(boothExitW.x, baseY + FLOOR_Y, boothExitW.z),
      forwardYaw: (lm.rotY || 0) + Math.PI * 0.5, // Facing West toward booth table
    },
  ];
  const boothPromptW = toWorld(3.95, 2.35);
  doors.push({
    id: 'diner_booth_sit',
    label: 'Diner Booth',
    isVehicleSeat: true,
    isOpen: false,
    chime: false,
    worldPos: new THREE.Vector3(boothPromptW.x, baseY + FLOOR_Y + 0.85, boothPromptW.z),
    getPromptText(ctrl) {
      return ctrl?.seatedVehicle?.seats === boothSeats ? 'Stand Up from Booth' : 'Sit in Diner Booth';
    },
    toggle(ctrlArg) {
      const ctrl = ctrlArg || window.__FROM_WORLD__?.controller;
      if (!ctrl?.enterSeat) return false;
      if (ctrl.seatedVehicle?.seats === boothSeats) {
        ctrl.exitSeat();
        return false;
      }
      ctrl.enterSeat({ seats: boothSeats, seatIndex: 0, currentSeat: boothSeats[0] });
      return true;
    },
    update() {},
  });

  // =========================================================================
  // 8. DEDICATED INTERIOR WARM LIGHTING
  // =========================================================================
  const diningLight = new THREE.PointLight(0xffcb80, 14, 22, 1.6);
  diningLight.position.set(0.5, CEIL_Y - 0.7, 0.8);
  root.add(diningLight);

  const counterLight = new THREE.PointLight(0xffe0aa, 12, 18, 1.6);
  counterLight.position.set(2.0, CEIL_Y - 0.8, -2.4);
  root.add(counterLight);

  const storageLight = new THREE.PointLight(0xffd291, 9, 14, 1.7);
  storageLight.position.set(-2.2, CEIL_Y - 0.75, -7.0);
  root.add(storageLight);

  const neonSpillLight = new THREE.PointLight(0xff4234, 0, 16, 1.8);
  neonSpillLight.position.set(-2.4, CEIL_Y + 0.3, 6.2);
  root.add(neonSpillLight);

  const frontLightWorld = toWorld(-2.4, 6.8);

  batchStaticGroup(root);
  root.userData.dynamic = true;

  return {
    root,
    colliders,
    doors,
    floorZones,
    neonGlowMats,
    neonSpillLight,
    warmLightAnchor: new THREE.Vector3(frontLightWorld.x, baseY + 4.4, frontLightWorld.z),
    update(dt, timeMode, cameraPos) {
      const dx = cameraPos ? cameraPos.x - lm.x : 0;
      const dz = cameraPos ? cameraPos.z - lm.z : 0;
      const distSq = dx * dx + dz * dz;

      if (distSq < 46 * 46) {
        for (let i = 0; i < animatedFans.length; i++) {
          animatedFans[i].rotation.y += dt * (i === 0 ? 1.8 : -1.5);
        }
      }
      for (let i = 0; i < doors.length; i++) {
        doors[i].update?.(dt, cameraPos);
      }

      const isNight = timeMode === 'night';
      const isDusk = timeMode === 'dusk';
      const nearInterior = isNight || isDusk || distSq < 28 * 28;
      diningLight.visible = nearInterior;
      counterLight.visible = nearInterior;
      storageLight.visible = isNight || isDusk || distSq < 22 * 22;

      const isDark = isNight ? 1.0 : isDusk ? 0.68 : 0.14;
      redNeonMat.emissiveIntensity = 0.55 + isDark * 2.6;
      neonSpillLight.visible = isNight || isDusk;
      neonSpillLight.intensity = isDark * 16;

      diningLight.intensity = isNight ? 20 : isDusk ? 16 : 11;
      counterLight.intensity = isNight ? 17 : isDusk ? 14 : 9;
      storageLight.intensity = isNight ? 14 : 10;

      interiorWallMat.emissiveIntensity = isNight ? 0.65 : isDusk ? 0.28 : 0.0;
      storageWallMat.emissiveIntensity = isNight ? 0.45 : isDusk ? 0.2 : 0.0;
      ceilingMat.emissiveIntensity = isNight ? 0.72 : isDusk ? 0.3 : 0.0;
      glassMat.emissiveIntensity = isNight ? 0.42 : isDusk ? 0.18 : 0.0;
    },
  };
}