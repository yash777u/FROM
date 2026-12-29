import * as THREE from 'three';
import { batchStaticGroup } from './geometryBatcher.js';

/**
 * Builds a glowing vintage glass-globe kerosene/camp lantern (matching the 2 glowing lanterns
 * in the Church Basement reference photo!).
 */
function buildVintageLantern(metalMat, glassGlowMat) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 10), metalMat);
  base.position.y = 0.04;
  const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.085, 0.22, 10), glassGlowMat);
  globe.position.y = 0.19;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.09, 10), metalMat);
  cap.position.y = 0.34;
  g.add(base, globe, cap);
  return g;
}

/**
 * Builds a vintage dark-wood chair (optional curved armrests & dangling rope detail from Image 2!).
 */
function buildBasementChair(woodMat, ropeMat = null, withArms = false) {
  const c = new THREE.Group();
  const add = (w, h, d, x, y, z, mat = woodMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    c.add(m);
    return m;
  };
  // Seat
  add(0.52, 0.05, 0.5, 0, 0.45, 0);
  // 4 legs
  for (const lx of [-0.22, 0.22]) {
    for (const lz of [-0.21, 0.21]) {
      add(0.05, 0.45, 0.05, lx, 0.225, lz);
    }
  }
  // High slatted backrest
  add(0.05, 0.56, 0.05, -0.22, 0.74, -0.21);
  add(0.05, 0.56, 0.05, 0.22, 0.74, -0.21);
  add(0.48, 0.14, 0.04, 0, 0.94, -0.21);
  add(0.42, 0.08, 0.03, 0, 0.72, -0.21);

  if (withArms) {
    for (const side of [-0.25, 0.25]) {
      add(0.05, 0.22, 0.05, side, 0.56, 0.18);
      add(0.06, 0.04, 0.46, side, 0.67, -0.02);
    }
    // Dangling braided cord hanging off armrest (exact Sara chair detail in Image 2!)
    if (ropeMat) {
      add(0.025, 0.44, 0.025, -0.27, 0.44, 0.08, ropeMat);
      add(0.025, 0.36, 0.025, -0.26, 0.48, -0.06, ropeMat);
    }
  }
  return c;
}

/**
 * Builds the ancient low-slung mossy Fieldstone Church from FROM:
 * 1. Authentic centuries-old exterior (low heavy stone eaves, dark wood-shake roof, deep-set
 *    windows, mossy foundation weeds, pitched stone/timber hood, openable wooden cross door).
 * 2. Walkable ground-floor Sanctuary with pews, altar, candles, and open rear-right staircase
 *    descending 3.2m underground.
 * 3. Exact Underground Church Basement (Image 2): low dark timber ceiling joists, damp peeling
 *    lime-plaster & stone walls, Sara's table with glowing lantern & 2 chairs, side table with
 *    cardboard box & second lantern, green-blanket cot, and the Secret Arched Wooden Door.
 * 4. Hidden Subterranean Secret Bunker beyond the Arched Door beneath the cemetery: fortified
 *    stone/iron vault, Talisman rune chalkboard, Father Khatri's buried relic desk, crank radio,
 *    supply shelves, and survival cot.
 */
export function buildStoneChurch(lm, baseY, textures) {
  const root = new THREE.Group();
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = lm.rotY || 0; // 0 -> +Z local faces South onto Main Street!
  root.name = 'Landmark_church_ancient_with_bunker';

  // Proportions lowered & broadened to match the squat, ancient Nova Scotia stone church in Image 1!
  const FLOOR_Y = 0.24;
  const BASEMENT_Y = -2.96; // 3.20m vertical descent below sanctuary floor
  const WALL_H = 3.18;
  const RIDGE_H = 2.55;
  const W = 9.6; // X: -4.8..+4.8
  const D = 15.0; // Z: -7.5..+7.5

  // Vertical layer bounds for height-aware 3D collision
  const UP_MIN = baseY - 0.65;
  const UP_MAX = baseY + 5.0;
  const DOWN_MIN = baseY - 4.2;
  const DOWN_MAX = baseY - 0.8;

  const cosR = Math.cos(lm.rotY || 0);
  const sinR = Math.sin(lm.rotY || 0);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const doors = [];
  const floorZones = [];

  // Materials
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.churchFieldstone,
    roughness: 0.96,
    metalness: 0.02,
  });
  const cellarWallMat = new THREE.MeshStandardMaterial({
    map: textures.cellarWall,
    roughness: 0.95,
  });
  const dirtFloorMat = new THREE.MeshStandardMaterial({
    color: 0x524534,
    roughness: 0.98,
  });
  const bunkerFloorMat = new THREE.MeshStandardMaterial({
    color: 0x454642,
    roughness: 0.94,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofShingles,
    color: 0x33302b,
    roughness: 0.96,
  });
  const darkTimberMat = new THREE.MeshStandardMaterial({
    color: 0x2e241c,
    roughness: 0.94,
  });
  const agedDoorWoodMat = new THREE.MeshStandardMaterial({
    color: 0x564739,
    roughness: 0.92,
  });
  const paleCrossWoodMat = new THREE.MeshStandardMaterial({
    color: 0xa89980,
    roughness: 0.88,
  });
  const plankFloorMat = new THREE.MeshStandardMaterial({
    color: 0x463628,
    roughness: 0.9,
  });
  const pewWoodMat = new THREE.MeshStandardMaterial({
    color: 0x36261a,
    roughness: 0.86,
  });
  const tableWoodMat = new THREE.MeshStandardMaterial({
    color: 0x6b533b,
    roughness: 0.85,
  });
  const cardboardMat = new THREE.MeshStandardMaterial({
    color: 0x8f7450,
    roughness: 0.93,
  });
  const greenBlanketMat = new THREE.MeshStandardMaterial({
    color: 0x1d4a38,
    roughness: 0.92,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x222526,
    roughness: 0.6,
    metalness: 0.72,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xc8bfa8,
    roughness: 0.92,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x363b3c,
    emissive: 0xffaa44,
    emissiveIntensity: 0.05,
    roughness: 0.2,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff2cc,
    emissive: 0xffba52,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const runeBoardMat = new THREE.MeshStandardMaterial({
    map: textures.bunkerRuneBoard,
    roughness: 0.88,
  });
  const burlapMat = new THREE.MeshStandardMaterial({
    color: 0xa67c4e,
    roughness: 0.95,
  });
  const weedMat = new THREE.MeshStandardMaterial({
    color: 0x3d4d2c,
    roughness: 0.96,
  });

  const box = (w, h, d, x, y, z, mat, cast = true, recv = true, parent = root) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    parent.add(m);
    return m;
  };

  const addCollider = (lx, lz, hx, hz, minY, maxY, activeFn = null) => {
    const w = toWorld(lx, lz);
    const c = { x: w.x, z: w.z, hx, hz, minY, maxY };
    if (activeFn) c.active = activeFn;
    colliders.push(c);
  };

  // =========================================================================
  // 1. MULTI-LEVEL WALKABLE FLOOR ZONES (Sanctuary + Stairwell + Basement + Secret Bunker!)
  // =========================================================================
  // Stairwell shaft occupies x ∈ [2.5, 4.32], z ∈ [-4.5, +1.9]
  floorZones.push({
    suppressesTerrain(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      return lx >= -4.45 && lx <= 4.45 && lz >= -7.15 && lz <= 7.55;
    },
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;

      const results = [];

      // A) Front exterior stone threshold ramp
      if (lx >= -1.6 && lx <= 1.6 && lz > 7.5 && lz <= 8.9) {
        const t = Math.max(0, Math.min(1, 1 - (lz - 7.5) / 1.4));
        results.push(baseY + t * FLOOR_Y);
      }

      // B) Ground-floor Sanctuary Plank Floor (everywhere inside Church EXCEPT stairwell cutout!)
      const inChurch = lx >= -4.45 && lx <= 4.45 && lz >= -7.15 && lz <= 7.55;
      const inStairCutout = lx >= 2.48 && lx <= 4.45 && lz >= -4.55 && lz <= 1.85;
      if (inChurch && !inStairCutout) {
        results.push(baseY + FLOOR_Y);
      }

      // C) Descending 14-Step Cellar Staircase Ramp (z = +1.85 at top -> z = -4.55 at bottom!)
      if (lx >= 2.45 && lx <= 4.45 && lz >= -4.65 && lz <= 1.95) {
        const t = Math.max(0, Math.min(1, (lz - -4.55) / (1.85 - -4.55)));
        results.push(baseY + BASEMENT_Y + t * (FLOOR_Y - BASEMENT_Y));
      }

      // D) Underground Church Basement Floor (x: -4.4..+4.4, z: -7.15..+3.8)
      if (lx >= -4.4 && lx <= 4.4 && lz >= -7.2 && lz <= 3.8 && !inStairCutout) {
        results.push(baseY + BASEMENT_Y);
      }
      // Bottom stair landing
      if (lx >= 2.4 && lx <= 4.4 && lz >= -7.15 && lz <= -4.5) {
        results.push(baseY + BASEMENT_Y);
      }

      // E) Secret Arched Door Threshold & Hidden Subterranean Bunker (z: -14.2..-7.0, x: -4.2..+3.4)
      if (lx >= -1.25 && lx <= 0.45 && lz >= -8.4 && lz <= -6.8) {
        results.push(baseY + BASEMENT_Y);
      }
      if (lx >= -4.15 && lx <= 3.35 && lz >= -14.15 && lz <= -8.2) {
        results.push(baseY + BASEMENT_Y);
      }

      // F) Walkable Pitched Fieldstone Church Roof (prevents falling through roof!)
      if (Math.abs(lx) <= W * 0.52 && Math.abs(lz) <= D * 0.52) {
        const slopeH = Math.max(0, 1 - Math.abs(lx) / (W * 0.52)) * RIDGE_H;
        results.push(baseY + FLOOR_Y + WALL_H + slopeH);
      }

      return results.length > 0 ? results : null;
    },
  });

  // =========================================================================
  // 2. ANCIENT LOW-SLUNG FIELDSTONE EXTERIOR & SANCTUARY SHELL
  // =========================================================================
  const fz = D * 0.5; // +7.5
  const wallT = 0.52; // Thick ancient 0.52m stone walls!

  // Deep perimeter foundation walls extending down to y = -3.85m (sealing the carved basement!)
  box(W + 0.2, 4.15, wallT, 0, -1.8, fz, stoneMat);
  box(wallT, 4.15, D, -W * 0.5 + wallT * 0.5, -1.8, 0, stoneMat);
  box(wallT, 4.15, D, W * 0.5 - wallT * 0.5, -1.8, 0, stoneMat);
  // Rear foundation split around Secret Bunker Doorway (x = -0.4, width 1.26m)
  box(3.75, 4.15, wallT, -2.92, -1.8, -fz, stoneMat);
  box(4.55, 4.15, wallT, 2.52, -1.8, -fz, stoneMat);

  // Sanctuary Plank Floor Slab (split around stairwell hole x ∈ [2.5, 4.35], z ∈ [-4.55, +1.85]!)
  box(6.9, 0.14, D - 0.7, -0.95, FLOOR_Y - 0.07, 0, plankFloorMat, false, true); // Main left/center floor
  box(1.9, 0.14, 5.4, 3.45, FLOOR_Y - 0.07, 4.55, plankFloorMat, false, true); // Front-right floor
  box(1.9, 0.14, 2.65, 3.45, FLOOR_Y - 0.07, -5.88, plankFloorMat, false, true); // Rear-right corner behind stairs
  // Front weathered stone step
  box(2.3, 0.24, 1.05, 0, 0.12, fz + 0.5, stoneMat);

  // --- Front Gable Wall (z = +7.5): Squat ancient stone wall + 2 small deep-set windows + cross door ---
  box(1.5, WALL_H, wallT, -4.05, FLOOR_Y + WALL_H * 0.5, fz, stoneMat);
  box(1.46, WALL_H, wallT, -1.35, FLOOR_Y + WALL_H * 0.5, fz, stoneMat);
  // Deep-set small square left window (x = -2.7, y = 1.45..2.45)
  box(1.24, 1.45, wallT, -2.7, FLOOR_Y + 0.725, fz, stoneMat);
  box(1.24, 0.73, wallT, -2.7, FLOOR_Y + 2.815, fz, stoneMat);
  box(1.3, 0.16, wallT + 0.06, -2.7, FLOOR_Y + 2.5, fz, darkTimberMat);
  box(1.14, 0.98, 0.06, -2.7, FLOOR_Y + 1.95, fz - 0.08, glassMat, false, false);

  box(1.5, WALL_H, wallT, 4.05, FLOOR_Y + WALL_H * 0.5, fz, stoneMat);
  box(1.46, WALL_H, wallT, 1.35, FLOOR_Y + WALL_H * 0.5, fz, stoneMat);
  // Deep-set small square right window (x = +2.7)
  box(1.24, 1.45, wallT, 2.7, FLOOR_Y + 0.725, fz, stoneMat);
  box(1.24, 0.73, wallT, 2.7, FLOOR_Y + 2.815, fz, stoneMat);
  box(1.3, 0.16, wallT + 0.06, 2.7, FLOOR_Y + 2.5, fz, darkTimberMat);
  box(1.14, 0.98, 0.06, 2.7, FLOOR_Y + 1.95, fz - 0.08, glassMat, false, false);

  // Stone header above front doorway (doorway: x ∈ [-0.62, +0.62], height 2.22m)
  box(1.3, WALL_H - 2.22, wallT, 0, FLOOR_Y + 2.22 + (WALL_H - 2.22) * 0.5, fz, stoneMat);

  addCollider(-2.7, fz, 2.08, 0.28, UP_MIN, UP_MAX);
  addCollider(2.7, fz, 2.08, 0.28, UP_MIN, UP_MAX);

  // Front & Rear Fieldstone Triangular Gables
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-W * 0.5, 0);
  gableShape.lineTo(0, RIDGE_H);
  gableShape.lineTo(W * 0.5, 0);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: wallT, bevelEnabled: false });
  gableGeo.translate(0, 0, -wallT * 0.5);
  const gPos = gableGeo.attributes.position;
  const gUv = gableGeo.attributes.uv;
  for (let i = 0; i < gUv.count; i++) {
    gUv.setXY(i, gPos.getX(i) * 0.22, gPos.getY(i) * 0.22);
  }
  const frontGable = new THREE.Mesh(gableGeo, stoneMat);
  frontGable.position.set(0, FLOOR_Y + WALL_H, fz);
  frontGable.castShadow = true;
  root.add(frontGable);

  const rearGable = new THREE.Mesh(gableGeo, stoneMat);
  rearGable.position.set(0, FLOOR_Y + WALL_H, -fz);
  rearGable.castShadow = true;
  root.add(rearGable);

  // Rustic Pitched Timber & Shake Gable Hood over Front Door (Image 1!)
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-1.08, 0);
  hoodShape.lineTo(0, 0.62);
  hoodShape.lineTo(1.08, 0);
  hoodShape.lineTo(0.88, -0.12);
  hoodShape.lineTo(0, 0.4);
  hoodShape.lineTo(-0.88, -0.12);
  hoodShape.closePath();
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, { depth: 0.88, bevelEnabled: false });
  const doorHood = new THREE.Mesh(hoodGeo, roofMat);
  doorHood.position.set(0, FLOOR_Y + 2.34, fz + 0.2);
  doorHood.castShadow = true;
  root.add(doorHood);
  box(0.14, 0.44, 0.66, -0.78, FLOOR_Y + 2.18, fz + 0.5, darkTimberMat);
  box(0.14, 0.44, 0.66, 0.78, FLOOR_Y + 2.18, fz + 0.5, darkTimberMat);

  // --- Side & Rear Sanctuary Stone Walls (low heavy walls + 3 small recessed windows) ---
  box(W, WALL_H, wallT, 0, FLOOR_Y + WALL_H * 0.5, -fz, stoneMat);
  addCollider(0, -fz, W * 0.5, 0.28, UP_MIN, UP_MAX);

  for (const side of [-1, 1]) {
    const sx = side * (W * 0.5 - wallT * 0.5);
    box(wallT, 1.4, D - wallT, sx, FLOOR_Y + 0.7, 0, stoneMat);
    box(wallT, 0.78, D - wallT, sx, FLOOR_Y + 2.79, 0, stoneMat);
    for (const pz of [-6.0, -2.0, 2.0, 6.0]) {
      box(wallT, 1.05, 2.5, sx, FLOOR_Y + 1.9, pz, stoneMat);
    }
    for (const wz of [-4.0, 0, 4.0]) {
      box(wallT + 0.05, 0.14, 1.48, sx, FLOOR_Y + 2.44, wz, darkTimberMat);
      box(0.06, 0.98, 1.36, sx - side * 0.06, FLOOR_Y + 1.9, wz, glassMat, false, false);
    }
    addCollider(sx, 0, 0.28, D * 0.5, UP_MIN, UP_MAX);
  }

  // --- Broad Aged Dark Wood-Shake Pitched Gable Roof ---
  const slopeLen = Math.hypot(W * 0.5 + 0.72, RIDGE_H + 0.34);
  const slopeAng = Math.atan2(RIDGE_H, W * 0.5);
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.2, D + 1.25), roofMat);
    panel.position.set(side * (W * 0.25 + 0.18), FLOOR_Y + WALL_H + RIDGE_H * 0.5 - 0.06, 0);
    panel.rotation.z = -side * slopeAng;
    panel.castShadow = true;
    panel.receiveShadow = true;
    root.add(panel);
  }
  for (const bz of [-4.6, -1.5, 1.5, 4.6]) {
    box(W - 0.6, 0.18, 0.22, 0, FLOOR_Y + WALL_H - 0.08, bz, darkTimberMat);
  }

  // --- Exterior Overgrown Foundation Weeds, Mossy Stones & Side Handcart (Image 1!) ---
  for (const [wx, wz, s] of [
    [-3.6, fz + 0.65, 1.0],
    [-2.1, fz + 0.72, 0.85],
    [2.3, fz + 0.68, 0.9],
    [4.1, fz + 0.6, 0.8],
    [-5.05, 4.2, 1.1],
    [-5.1, 0.5, 0.95],
    [-5.05, -3.8, 1.15],
  ]) {
    const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 * s, 0), weedMat);
    tuft.scale.set(1.35, 0.75, 1.0);
    tuft.position.set(wx, 0.3 * s, wz);
    root.add(tuft);
  }

  // Rustic Two-Wheeled Wooden Handcart Draped in Burlap (parked off front-right corner)
  const cart = new THREE.Group();
  cart.position.set(3.4, 0, fz + 3.6);
  cart.rotation.y = -0.28;
  root.add(cart);
  box(1.7, 0.46, 1.02, 0, 0.64, 0, agedDoorWoodMat, true, true, cart);
  const tarp = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6, 1), burlapMat);
  tarp.scale.set(1.45, 0.42, 0.92);
  tarp.position.set(0, 0.92, 0);
  cart.add(tarp);
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.08, 12);
  wheelGeo.rotateX(Math.PI / 2);
  for (const wz of [-0.56, 0.56]) {
    const w = new THREE.Mesh(wheelGeo, darkTimberMat);
    w.position.set(0.08, 0.4, wz);
    cart.add(w);
  }
  addCollider(3.4, fz + 3.6, 1.0, 0.7, UP_MIN, UP_MAX);

  // --- Door 1: Upstairs Hinged Timber Front Door with Rustic Pale Wooden Cross ---
  const doorW = 1.24;
  const doorH = 2.2;
  const frontPivot = new THREE.Group();
  frontPivot.userData.dynamic = true;
  frontPivot.position.set(-doorW * 0.5, FLOOR_Y, fz);
  root.add(frontPivot);

  const frontLeaf = new THREE.Group();
  frontLeaf.position.set(doorW * 0.5, 0, 0);
  frontPivot.add(frontLeaf);

  box(doorW, doorH, 0.1, 0, doorH * 0.5, 0, agedDoorWoodMat, true, true, frontLeaf);
  for (const px of [-0.4, -0.13, 0.13, 0.4]) {
    box(0.025, doorH - 0.05, 0.115, px, doorH * 0.5, 0, darkTimberMat, false, false, frontLeaf);
  }
  box(0.09, 0.84, 0.06, 0, 1.48, 0.07, paleCrossWoodMat, true, false, frontLeaf);
  box(0.5, 0.09, 0.06, 0, 1.64, 0.07, paleCrossWoodMat, true, false, frontLeaf);

  const frontDoorWorld = toWorld(0, fz);
  const churchFrontDoor = {
    id: 'church_front_door',
    label: 'Church Door',
    isOpen: false,
    openAmount: 0,
    pivot: frontPivot,
    maxAngle: 1.58,
    worldPos: new THREE.Vector3(frontDoorWorld.x, baseY + FLOOR_Y + 1.1, frontDoorWorld.z),
    chime: false,
    toggle() {
      this.isOpen = !this.isOpen;
      return this.isOpen;
    },
    update(dt) {
      const target = this.isOpen ? 1 : 0;
      this.openAmount += (target - this.openAmount) * Math.min(1, dt * 7.0);
      this.pivot.rotation.y = this.openAmount * this.maxAngle;
    },
  };
  addCollider(0, fz, doorW * 0.5, 0.24, UP_MIN, UP_MAX, () => churchFrontDoor.openAmount < 0.4);
  doors.push(churchFrontDoor);

  // =========================================================================
  // 3. SANCTUARY INTERIOR + DESCENDING CELLAR STAIRCASE TO BASEMENT
  // =========================================================================
  // Left row: 5 pews; Right row: 2 front pews (leaving rear-right clear for Basement Stairwell!)
  for (let row = 0; row < 5; row++) {
    const pz = 4.4 - row * 1.65;
    // Left pew
    box(2.3, 0.08, 0.44, -2.35, FLOOR_Y + 0.44, pz, pewWoodMat);
    box(2.3, 0.52, 0.09, -2.35, FLOOR_Y + 0.72, pz + 0.19, pewWoodMat);
    box(0.1, 0.84, 0.5, -3.45, FLOOR_Y + 0.42, pz, pewWoodMat);
    box(0.1, 0.84, 0.5, -1.25, FLOOR_Y + 0.42, pz, pewWoodMat);
    addCollider(-2.35, pz, 1.18, 0.28, UP_MIN, UP_MAX);

    // Right front pews only (rows 0 & 1)
    if (row < 2) {
      box(2.1, 0.08, 0.44, 2.25, FLOOR_Y + 0.44, pz, pewWoodMat);
      box(2.1, 0.52, 0.09, 2.25, FLOOR_Y + 0.72, pz + 0.19, pewWoodMat);
      box(0.1, 0.84, 0.5, 1.25, FLOOR_Y + 0.42, pz, pewWoodMat);
      box(0.1, 0.84, 0.5, 3.25, FLOOR_Y + 0.42, pz, pewWoodMat);
      addCollider(2.25, pz, 1.08, 0.28, UP_MIN, UP_MAX);
    }
  }

  // Raised Sanctuary Altar, Pulpit & Rear Cross (shifted slightly left so stairwell is unobstructed)
  box(3.8, 0.2, 2.1, -0.5, FLOOR_Y + 0.1, -5.6, plankFloorMat);
  box(1.9, 0.94, 0.82, -0.5, FLOOR_Y + 0.67, -5.7, pewWoodMat);
  box(1.96, 0.07, 0.88, -0.5, FLOOR_Y + 1.16, -5.7, paleCrossWoodMat);
  addCollider(-0.5, -5.7, 1.0, 0.48, UP_MIN, UP_MAX);

  box(0.18, 2.2, 0.12, -0.5, FLOOR_Y + 2.45, -7.12, darkTimberMat);
  box(1.3, 0.18, 0.12, -0.5, FLOOR_Y + 2.85, -7.12, darkTimberMat);

  // --- Stairwell Guardrail, Guide Lantern & 14 Descending Wooden Steps (x: 2.5..4.35, z: +1.85..-4.55) ---
  // Stone dividing wall along inner edge of stairwell shaft (x = 2.44) from floor all the way down to basement!
  box(0.18, 3.3, 6.45, 2.44, -1.35, -1.35, cellarWallMat);
  // Upstairs wooden guardrail post & rail preventing sideways fall into stair opening
  box(0.12, 1.05, 6.45, 2.44, FLOOR_Y + 0.52, -1.35, darkTimberMat);
  addCollider(2.44, -1.35, 0.14, 3.25, DOWN_MIN, UP_MAX); // Full-height stair shaft divider!
  // Rear guardrail cap upstairs behind stairwell (leaving downstairs landing z = -4.6..-6.8 open!)
  box(1.9, 1.0, 0.12, 3.4, FLOOR_Y + 0.5, -4.58, darkTimberMat);
  addCollider(3.4, -4.58, 0.95, 0.12, UP_MIN, UP_MAX);

  // Guide lantern sitting on the newel post at the top of the cellar stairs!
  const stairPostLantern = buildVintageLantern(ironMat, lanternGlowMat);
  stairPostLantern.position.set(2.44, FLOOR_Y + 1.05, 1.85);
  root.add(stairPostLantern);

  // 14 physical wooden stair treads descending from (z = +1.85, y = +0.24) to (z = -4.55, y = -2.96)
  const numSteps = 14;
  for (let s = 0; s < numSteps; s++) {
    const t = (s + 0.5) / numSteps;
    const sz = 1.85 - t * (1.85 - -4.55);
    const sy = FLOOR_Y - t * (FLOOR_Y - BASEMENT_Y);
    box(1.82, 0.12, 0.48, 3.42, sy - 0.04, sz, agedDoorWoodMat);
  }

  const sanctuaryLight = new THREE.PointLight(0xffb866, 10, 16, 1.6);
  sanctuaryLight.position.set(-0.4, FLOOR_Y + 2.7, -1.0);
  root.add(sanctuaryLight);

  // =========================================================================
  // 4. EXACT CHURCH BASEMENT SCENE (IMAGE 2: SARA'S LANTERN ROOM & SECRET ARCHED DOOR!)
  // =========================================================================
  // Packed dirt/stone basement floor (x: -4.6..+4.6, z: -7.4..+4.2)
  box(9.1, 0.16, 11.6, 0, BASEMENT_Y - 0.08, -1.6, dirtFloorMat, false, true);

  // Damp Crumbling Lime-Plaster & Fieldstone Cellar Perimeter Walls
  // South basement wall (z = +3.85)
  box(8.9, 3.25, 0.28, 0, BASEMENT_Y + 1.62, 3.85, cellarWallMat);
  addCollider(0, 3.85, 4.45, 0.22, DOWN_MIN, DOWN_MAX);
  // West & East basement walls
  box(0.24, 3.25, 11.4, -4.42, BASEMENT_Y + 1.62, -1.7, cellarWallMat);
  addCollider(-4.42, -1.7, 0.22, 5.7, DOWN_MIN, DOWN_MAX);
  box(0.24, 3.25, 11.4, 4.42, BASEMENT_Y + 1.62, -1.7, cellarWallMat);
  addCollider(4.42, -1.7, 0.22, 5.7, DOWN_MIN, DOWN_MAX);

  // Heavy Rough-Hewn Horizontal Timber Ceiling Joists across Basement (Image 2 top!)
  for (let jz = -6.6; jz <= 3.6; jz += 1.28) {
    // Stop joists cleanly outside stairwell shaft so player head never hits a beam on the stairs!
    box(6.8, 0.24, 0.22, -1.0, FLOOR_Y - 0.22, jz, darkTimberMat);
  }

  // --- North Basement Rear Wall (z = -7.05) with ROUGH STONE ARCH & SECRET WOODEN DOOR! ---
  // Secret Arched Doorway centered at x = -0.45, width = 1.26m (x ∈ [-1.08, +0.18])
  box(3.4, 3.25, 0.44, -2.78, BASEMENT_Y + 1.62, -7.05, cellarWallMat);
  box(4.3, 3.25, 0.44, 2.33, BASEMENT_Y + 1.62, -7.05, cellarWallMat);
  box(1.4, 0.98, 0.44, -0.45, BASEMENT_Y + 2.74, -7.05, cellarWallMat);
  addCollider(-2.78, -7.05, 1.7, 0.26, DOWN_MIN, DOWN_MAX);
  addCollider(2.33, -7.05, 2.15, 0.26, DOWN_MIN, DOWN_MAX);

  // Rough Protruding Stone Segmental Arch Voussoirs framing the Secret Door (Red Box in Image 2!)
  const numArchStones = 9;
  for (let a = 0; a < numArchStones; a++) {
    const frac = a / (numArchStones - 1);
    const ang = Math.PI * (0.14 + frac * 0.72);
    const ax = -0.45 - Math.cos(ang) * 0.78;
    const ay = BASEMENT_Y + 1.98 + Math.sin(ang) * 0.42;
    const voussoir = box(0.24, 0.32, 0.54, ax, ay, -7.05, stoneMat);
    voussoir.rotation.z = ang - Math.PI * 0.5;
  }

  // --- Door 2: THE SECRET ARCHED WOODEN BUNKER DOOR (Openable & Closable!) ---
  const bDoorW = 1.24;
  const bDoorH = 2.22;
  const bunkerPivot = new THREE.Group();
  bunkerPivot.userData.dynamic = true;
  bunkerPivot.position.set(-0.45 - bDoorW * 0.5, BASEMENT_Y, -7.05);
  root.add(bunkerPivot);

  const bunkerLeaf = new THREE.Group();
  bunkerLeaf.position.set(bDoorW * 0.5, 0, 0);
  bunkerPivot.add(bunkerLeaf);

  // Ancient vertical-plank dark oak door + forged iron strap hinges & ring handle
  box(bDoorW, bDoorH, 0.11, 0, bDoorH * 0.5, 0, agedDoorWoodMat, true, true, bunkerLeaf);
  for (const px of [-0.42, -0.14, 0.14, 0.42]) {
    box(0.025, bDoorH - 0.06, 0.125, px, bDoorH * 0.5, 0, darkTimberMat, false, false, bunkerLeaf);
  }
  // Forged black iron strap hinges & ring latch
  for (const hy of [0.48, 1.72]) {
    box(0.76, 0.08, 0.14, -0.22, hy, 0, ironMat, false, false, bunkerLeaf);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 12), ironMat);
  ring.position.set(0.42, 1.04, 0.08);
  bunkerLeaf.add(ring);

  const secretDoorWorld = toWorld(-0.45, -7.05);
  const secretBunkerDoor = {
    id: 'church_secret_bunker_door',
    label: 'Secret Bunker Door',
    isOpen: false,
    openAmount: 0,
    pivot: bunkerPivot,
    maxAngle: -1.58, // Swings inward into the hidden bunker tunnel!
    worldPos: new THREE.Vector3(secretDoorWorld.x, baseY + BASEMENT_Y + 1.15, secretDoorWorld.z),
    chime: false,
    toggle() {
      this.isOpen = !this.isOpen;
      return this.isOpen;
    },
    update(dt) {
      const target = this.isOpen ? 1 : 0;
      this.openAmount += (target - this.openAmount) * Math.min(1, dt * 6.0);
      this.pivot.rotation.y = this.openAmount * this.maxAngle;
    },
  };
  addCollider(-0.45, -7.05, bDoorW * 0.5, 0.24, DOWN_MIN, DOWN_MAX, () => secretBunkerDoor.openAmount < 0.4);
  doors.push(secretBunkerDoor);

  // --- Basement Props Exact Match to Image 2 ---
  // 1) Center-Left Worn Wooden Table + Glowing Lantern + Plates/Papers + 2 Chairs!
  const tx = -1.25;
  const tz = -2.35;
  box(1.52, 0.07, 0.94, tx, BASEMENT_Y + 0.76, tz, tableWoodMat);
  box(1.36, 0.1, 0.78, tx, BASEMENT_Y + 0.69, tz, darkTimberMat);
  for (const lx of [-0.66, 0.66]) {
    for (const lz of [-0.38, 0.38]) {
      box(0.07, 0.74, 0.07, tx + lx, BASEMENT_Y + 0.37, tz + lz, darkTimberMat);
    }
  }
  addCollider(tx, tz, 0.82, 0.54, DOWN_MIN, DOWN_MAX);

  // Glowing vintage camp lantern on table + tray, bowl & scattered notes!
  const tableLantern = buildVintageLantern(ironMat, lanternGlowMat);
  tableLantern.position.set(tx - 0.28, BASEMENT_Y + 0.79, tz - 0.08);
  root.add(tableLantern);
  box(0.32, 0.03, 0.22, tx + 0.18, BASEMENT_Y + 0.81, tz - 0.1, paleCrossWoodMat); // Tray/notes
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.07, 0.07, 10), ropeMat);
  bowl.position.set(tx + 0.15, BASEMENT_Y + 0.84, tz - 0.12);
  root.add(bowl);

  // Left empty straight-back chair (facing table)
  const leftChair = buildBasementChair(darkTimberMat, null, false);
  leftChair.position.set(tx - 0.88, BASEMENT_Y, tz + 0.22);
  leftChair.rotation.y = 1.35;
  root.add(leftChair);
  addCollider(tx - 0.88, tz + 0.22, 0.32, 0.32, DOWN_MIN, DOWN_MAX);

  // Right curved-arm Sara chair with hanging braided cord!
  const saraChair = buildBasementChair(darkTimberMat, ropeMat, true);
  saraChair.position.set(tx + 0.88, BASEMENT_Y, tz - 0.05);
  saraChair.rotation.y = -0.55;
  root.add(saraChair);
  addCollider(tx + 0.88, tz - 0.05, 0.34, 0.34, DOWN_MIN, DOWN_MAX);

  // 2) Far-Left Side Desk + Cardboard Box + Stacked Books + 2nd Glowing Lantern (Image 2 left!)
  const sdx = -3.72;
  const sdz = -2.1;
  box(0.88, 0.06, 1.32, sdx, BASEMENT_Y + 0.74, sdz, tableWoodMat);
  for (const lx of [-0.36, 0.36]) {
    for (const lz of [-0.56, 0.56]) {
      box(0.06, 0.72, 0.06, sdx + lx, BASEMENT_Y + 0.36, sdz + lz, darkTimberMat);
    }
  }
  box(0.48, 0.32, 0.55, sdx - 0.05, BASEMENT_Y + 0.93, sdz + 0.12, cardboardMat); // Cardboard box
  const leftLantern = buildVintageLantern(ironMat, lanternGlowMat);
  leftLantern.position.set(sdx - 0.05, BASEMENT_Y + 1.09, sdz + 0.14);
  root.add(leftLantern);
  addCollider(sdx, sdz, 0.5, 0.72, DOWN_MIN, DOWN_MAX);

  // Leaning wooden ladder & stacked crates in back-left cellar corner
  box(1.1, 0.85, 0.75, -3.65, BASEMENT_Y + 0.42, -5.85, cardboardMat);
  addCollider(-3.65, -5.85, 0.6, 0.45, DOWN_MIN, DOWN_MAX);

  // 3) Right-Side Cot / Furniture Draped with Deep Green Blanket (Image 2 right!)
  box(0.95, 0.45, 1.85, 1.68, BASEMENT_Y + 0.24, -1.55, tableWoodMat);
  box(1.02, 0.52, 1.45, 1.65, BASEMENT_Y + 0.58, -1.55, greenBlanketMat); // Draped green wool blanket!
  addCollider(1.68, -1.55, 0.56, 0.98, DOWN_MIN, DOWN_MAX);

  // Warm Eerie Cellar Lantern Light matching the warm amber-olive glow of Image 2!
  const cellarLight = new THREE.PointLight(0xffbd59, 14, 15, 1.5);
  cellarLight.position.set(tx - 0.3, BASEMENT_Y + 1.45, tz);
  root.add(cellarLight);

  // =========================================================================
  // 5. HIDDEN SUBTERRANEAN SECRET BUNKER (BEYOND THE ARCHED DOOR: z = -7.1..-14.2!)
  // =========================================================================
  // Completely buried underground (bunker roof top at y = -0.32m below surface terrain!)
  // Short stone threshold tunnel (x: -1.35..+0.45, z: -8.35..-7.05)
  box(1.9, 0.16, 1.4, -0.45, BASEMENT_Y - 0.08, -7.7, bunkerFloorMat, false, true);
  box(0.28, 2.55, 1.35, -1.28, BASEMENT_Y + 1.28, -7.7, stoneMat);
  box(0.28, 2.55, 1.35, 0.38, BASEMENT_Y + 1.28, -7.7, stoneMat);
  box(1.95, 0.28, 1.35, -0.45, BASEMENT_Y + 2.48, -7.7, stoneMat);
  addCollider(-1.28, -7.7, 0.2, 0.68, DOWN_MIN, DOWN_MAX);
  addCollider(0.38, -7.7, 0.2, 0.68, DOWN_MIN, DOWN_MAX);

  // Main Fortified Secret Bunker Vault (x: -4.25..+3.45 [7.7m wide], z: -14.25..-8.3 [5.95m deep])
  const bxCenter = -0.4;
  const bzCenter = -11.28;
  const bW = 7.7;
  const bD = 5.95;
  const bH = 2.56; // Ceiling at -0.40m (well below cemetery turf!)

  box(bW, 0.18, bD, bxCenter, BASEMENT_Y - 0.09, bzCenter, bunkerFloorMat, false, true); // Bunker concrete floor
  box(bW + 0.4, 0.32, bD + 0.4, bxCenter, BASEMENT_Y + bH + 0.1, bzCenter, stoneMat); // Heavy sealed bunker ceiling slab

  // Bunker perimeter walls (South wall split around tunnel doorway x ∈ [-1.14, +0.24])
  box(3.1, bH, 0.32, -2.7, BASEMENT_Y + bH * 0.5, -8.3, stoneMat);
  box(3.2, bH, 0.32, 1.85, BASEMENT_Y + bH * 0.5, -8.3, stoneMat);
  addCollider(-2.7, -8.3, 1.55, 0.22, DOWN_MIN, DOWN_MAX);
  addCollider(1.85, -8.3, 1.6, 0.22, DOWN_MIN, DOWN_MAX);

  // North, West, East bunker stone walls
  box(bW, bH, 0.36, bxCenter, BASEMENT_Y + bH * 0.5, -14.25, stoneMat);
  box(0.36, bH, bD, -4.25, BASEMENT_Y + bH * 0.5, bzCenter, stoneMat);
  box(0.36, bH, bD, 3.45, BASEMENT_Y + bH * 0.5, bzCenter, stoneMat);
  addCollider(bxCenter, -14.25, bW * 0.5, 0.24, DOWN_MIN, DOWN_MAX);
  addCollider(-4.25, bzCenter, 0.24, bD * 0.5, DOWN_MIN, DOWN_MAX);
  addCollider(3.45, bzCenter, 0.24, bD * 0.5, DOWN_MIN, DOWN_MAX);

  // Heavy Riveted Iron Blast-Rib Arches reinforcing the Secret Bunker Vault!
  for (const rz of [-9.6, -11.3, -13.0]) {
    box(bW - 0.3, 0.16, 0.18, bxCenter, BASEMENT_Y + bH - 0.08, rz, ironMat);
    box(0.16, bH, 0.18, -4.02, BASEMENT_Y + bH * 0.5, rz, ironMat);
    box(0.16, bH, 0.18, 3.22, BASEMENT_Y + bH * 0.5, rz, ironMat);
  }

  // --- Secret Bunker Props ---
  // 1) Father Khatri's & Victor's Lore Desk + Talisman Rune Chalkboard on North Wall!
  box(2.1, 0.78, 0.92, -2.1, BASEMENT_Y + 0.39, -13.45, tableWoodMat);
  addCollider(-2.1, -13.45, 1.1, 0.52, DOWN_MIN, DOWN_MAX);
  // Buried artifact satchel box, old journals & glowing bunker lantern on desk
  box(0.42, 0.24, 0.34, -2.65, BASEMENT_Y + 0.9, -13.45, agedDoorWoodMat);
  box(0.34, 0.08, 0.26, -1.95, BASEMENT_Y + 0.82, -13.38, paleCrossWoodMat);
  const bunkerDeskLantern = buildVintageLantern(ironMat, lanternGlowMat);
  bunkerDeskLantern.position.set(-1.35, BASEMENT_Y + 0.78, -13.45);
  root.add(bunkerDeskLantern);

  // Ancient Talisman Rune Diagram Board mounted above Lore Desk!
  const runeBoard = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 0.08), runeBoardMat);
  runeBoard.position.set(-2.1, BASEMENT_Y + 1.65, -14.02);
  root.add(runeBoard);

  // 2) Reinforced Underground Survival Cot & Iron-Bound Footlocker (East side of bunker)
  box(2.05, 0.42, 0.95, 1.95, BASEMENT_Y + 0.22, -13.35, ironMat);
  box(1.96, 0.14, 0.88, 1.95, BASEMENT_Y + 0.48, -13.35, greenBlanketMat);
  box(0.45, 0.12, 0.72, 2.65, BASEMENT_Y + 0.58, -13.35, ropeMat); // Pillow
  addCollider(1.95, -13.35, 1.08, 0.54, DOWN_MIN, DOWN_MAX);

  // Iron-bound footlocker trunk
  box(0.95, 0.46, 0.54, 0.25, BASEMENT_Y + 0.23, -13.55, agedDoorWoodMat);
  box(0.97, 0.06, 0.56, 0.25, BASEMENT_Y + 0.42, -13.55, ironMat);
  addCollider(0.25, -13.55, 0.52, 0.32, DOWN_MIN, DOWN_MAX);

  // 3) Emergency Ration Shelving & Vintage Crank Radio Station (East wall)
  box(0.68, 1.95, 2.4, 2.92, BASEMENT_Y + 0.98, -10.35, darkTimberMat);
  // Hand-crank civil defense radio transceiver + antenna
  box(0.44, 0.32, 0.52, 2.86, BASEMENT_Y + 1.15, -10.1, ironMat);
  box(0.02, 0.85, 0.02, 2.75, BASEMENT_Y + 1.65, -9.9, ironMat);
  // Water jerrycans & ration tins
  for (let rz = -11.2; rz <= -9.5; rz += 0.42) {
    box(0.32, 0.38, 0.28, 2.88, BASEMENT_Y + 0.24, rz, greenBlanketMat);
    box(0.24, 0.24, 0.24, 2.88, BASEMENT_Y + 1.68, rz, cardboardMat);
  }
  addCollider(2.92, -10.35, 0.42, 1.25, DOWN_MIN, DOWN_MAX);

  // 4) West Bunker Wall Supply Barrels & Crate Stack
  for (const bz of [-10.0, -11.1]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.88, 10), ironMat);
    barrel.position.set(-3.65, BASEMENT_Y + 0.44, bz);
    root.add(barrel);
  }
  addCollider(-3.65, -10.55, 0.42, 0.98, DOWN_MIN, DOWN_MAX);

  // Warm Underground Bunker Point Light
  const bunkerLight = new THREE.PointLight(0xffaa44, 13, 14, 1.5);
  bunkerLight.position.set(-0.6, BASEMENT_Y + 2.05, -11.4);
  root.add(bunkerLight);

  const frontLight = toWorld(0, fz + 1.4);

  // Batch ~195 static stone walls, pews, stairs, cellar & bunker props into ~12 draw calls!
  batchStaticGroup(root);
  root.userData.dynamic = true;

  return {
    root,
    colliders,
    doors,
    floorZones,
    warmLightAnchor: new THREE.Vector3(frontLight.x, baseY + 2.6, frontLight.z),
    update(dt, timeMode, cameraPos) {
      churchFrontDoor.update(dt);
      secretBunkerDoor.update(dt);

      const dx = cameraPos ? cameraPos.x - lm.x : 0;
      const dz = cameraPos ? cameraPos.z - lm.z : 0;
      const distSq = dx * dx + dz * dz;

      // Keep Church & Underground lights ALWAYS ON at Night/Dusk (pooled in atmosphere.js!)
      const isNight = timeMode === 'night';
      const isDusk = timeMode === 'dusk';
      sanctuaryLight.visible = isNight || isDusk || distSq < 26 * 26;
      const inUndergroundRange =
        isNight || isDusk || (distSq < 22 * 22 && (!cameraPos || cameraPos.y < baseY + 2.4));
      cellarLight.visible = inUndergroundRange;
      bunkerLight.visible = inUndergroundRange;

      sanctuaryLight.intensity = isNight ? 15 : isDusk ? 11 : 8;
      glassMat.emissiveIntensity = isNight ? 0.5 : isDusk ? 0.22 : 0.05;
      if (inUndergroundRange) {
        const t = performance.now() * 0.004;
        cellarLight.intensity = 13.5 + Math.sin(t * 2.3) * 1.1 + Math.cos(t * 5.1) * 0.5;
        bunkerLight.intensity = 12.5 + Math.cos(t * 1.9) * 1.0;
      }
    },
  };
}
