import * as THREE from 'three';
import { batchStaticGroup } from './geometryBatcher.js';
import { buildSedan, registerEnterableVehicle, alignVehicleToTerrain } from './vehicles.js';

/**
 * Builds the exact 4-tier weathered Motel Pylon Sign:
 * 1. Top hollow steel billboard frame with exposed fluorescent tubes & diagonal X-wires
 * 2. Rust-orange "MOTEL" cabinet
 * 3. Angled yellow-ochre "No VACANCY" trapezoid cabinet
 * 4. Cantilevered teal-blue "POOL" cabinet with wavy scalloped bottom edge
 */
function buildExactMotelSign(textures, signGlowMats) {
  const signGroup = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({
    color: 0x26292a,
    roughness: 0.78,
    metalness: 0.55,
  });
  const tubeBarMat = new THREE.MeshStandardMaterial({
    color: 0xd8dad4,
    roughness: 0.45,
    metalness: 0.3,
  });
  const wireMat = new THREE.LineBasicMaterial({
    color: 0x3b3f40,
    transparent: true,
    opacity: 0.8,
  });
  const poolBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1b6d7c,
    roughness: 0.58,
  });

  const makeCabinetMat = (tex) => {
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffd7a3),
      emissiveIntensity: 0.14,
      roughness: 0.65,
    });
    signGlowMats.push(m);
    return m;
  };

  const addBox = (w, h, d, x, y, z, mat, parent = signGroup) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Single heavy central dark-steel square column
  addBox(0.36, 7.65, 0.36, 0, 3.82, 0, postMat);

  // --- TIER 1 (TOP): Hollow Open Rectangular Steel Frame ---
  const topY = 8.38;
  const fw = 3.75;
  const fh = 1.38;
  const fd = 0.28;
  addBox(fw, 0.13, fd, 0, topY + fh * 0.5, 0, postMat);
  addBox(fw, 0.15, fd, 0, topY - fh * 0.5, 0, postMat);
  addBox(0.14, fh, fd, -fw * 0.5 + 0.07, topY, 0, postMat);
  addBox(0.14, fh, fd, fw * 0.5 - 0.07, topY, 0, postMat);
  for (const bx of [-1.18, 0, 1.18]) {
    addBox(0.11, fh - 0.2, 0.09, bx, topY, 0, tubeBarMat);
  }
  const xWirePts = [
    new THREE.Vector3(-fw * 0.46, topY - fh * 0.44, 0),
    new THREE.Vector3(fw * 0.46, topY + fh * 0.44, 0),
  ];
  const xWirePts2 = [
    new THREE.Vector3(-fw * 0.46, topY + fh * 0.44, 0),
    new THREE.Vector3(fw * 0.46, topY - fh * 0.44, 0),
  ];
  signGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(xWirePts), wireMat));
  signGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(xWirePts2), wireMat));

  // --- TIER 2: Rust-Orange "MOTEL" Sign Box ---
  const motelCabMat = makeCabinetMat(textures.motelMainSign);
  const cabMatsMotel = [motelCabMat, motelCabMat, postMat, postMat, postMat, postMat];
  const motelBox = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.32, 4.15), cabMatsMotel);
  motelBox.position.set(0, 6.72, 0);
  motelBox.castShadow = true;
  signGroup.add(motelBox);

  // --- TIER 3: Angled Trapezoid Yellow-Ochre "No VACANCY" Sign Box ---
  const vacMat = makeCabinetMat(textures.motelVacancySign);
  const cabMatsVac = [vacMat, vacMat, postMat, postMat, postMat, postMat];
  const vacBox = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.84, 3.85), cabMatsVac);
  vacBox.position.set(0, 5.42, 0);
  vacBox.castShadow = true;
  signGroup.add(vacBox);
  const finL = addBox(0.38, 0.88, 0.28, 0, 5.42, -1.96, postMat);
  finL.rotation.x = 0.24;
  const finR = addBox(0.38, 0.88, 0.28, 0, 5.42, 1.96, postMat);
  finR.rotation.x = -0.24;

  // --- TIER 4: Offset Teal-Blue "POOL" Sign Box with Scalloped Wavy Bottom Trim ---
  const poolMat = makeCabinetMat(textures.motelPoolSign);
  const cabMatsPool = [poolMat, poolMat, poolBlueMat, poolBlueMat, poolBlueMat, poolBlueMat];
  const pzOff = -0.95;
  const poolBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.76, 1.72), cabMatsPool);
  poolBox.position.set(0, 4.38, pzOff);
  poolBox.castShadow = true;
  signGroup.add(poolBox);

  const waveGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.34, 10);
  waveGeo.rotateZ(Math.PI / 2);
  for (let w = 0; w < 5; w++) {
    const wave = new THREE.Mesh(waveGeo, poolBlueMat);
    wave.position.set(0, 3.98, pzOff - 0.68 + w * 0.34);
    signGroup.add(wave);
  }

  return signGroup;
}

/**
 * Complete Motel Pool Scene Builder:
 * - Overturned White Sedan (from vehicles.js, headlights OFF) pitched nose-down into the empty pool
 * - Blue Sedan (from vehicles.js, headlights OFF) replacing the old big white camper near the Motel Sign
 * - 4-Tier Motel Sign, Chain-Link Fence & Pool Ladder
 */
export function buildMotelPoolScene(lm, baseY, textures, signGlowMats) {
  const root = new THREE.Group();
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = lm.rotY || 0;
  root.name = 'Landmark_motel_pool_detailed';

  const colliders = [];
  const doors = [];
  const updaters = [];
  const floorZones = [];

  // Multi-level walkable floor zone for Motel Pool:
  // - Raised concrete deck (+0.32m) around the basin
  // - Walkable sunken dry pool floor (-1.85m) inside the basin
  // - Climbable stainless-steel NW ladder ramp (smoothly climbs from -1.85m up to +0.32m!)
  floorZones.push({
    suppressesTerrain(wx, wz) {
      const lx = wx - lm.x;
      const lz = wz - lm.z;
      return lx > -6.35 && lx < 6.35 && lz > -3.25 && lz < 3.25;
    },
    containsAndHeight(wx, wz) {
      const lx = wx - lm.x;
      const lz = wz - lm.z;
      const results = [];

      const onDeck = lx >= -9.35 && lx <= 9.35 && lz >= -5.9 && lz <= 5.9;
      const inBasin = lx > -6.35 && lx < 6.35 && lz > -3.25 && lz < 3.25;

      if (onDeck && !inBasin) {
        results.push(baseY + 0.32);
      }
      if (inBasin) {
        results.push(baseY - 1.85);
      }
      // Climbable NW stainless-steel pool ladder (lx around -4.8, lz: -2.1 -> -3.5)
      if (lx >= -5.45 && lx <= -4.15 && lz >= -3.55 && lz <= -2.1) {
        const t = Math.max(0, Math.min(1, (-2.1 - lz) / 1.45));
        results.push(baseY - 1.85 + t * (0.32 - -1.85));
      }

      return results.length > 0 ? results : null;
    },
  });

  const concreteDeckMat = new THREE.MeshStandardMaterial({
    color: 0xa9a89f,
    roughness: 0.94,
  });
  const copingLipMat = new THREE.MeshStandardMaterial({
    color: 0xc2c0b6,
    roughness: 0.88,
  });
  const dryPoolWallMat = new THREE.MeshStandardMaterial({
    color: 0x9b9d98,
    roughness: 0.92,
  });
  const waterlineTileMat = new THREE.MeshStandardMaterial({
    map: textures.poolTile,
    color: 0x5ba3ad,
    roughness: 0.48,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc8cfd2,
    roughness: 0.26,
    metalness: 0.84,
  });
  const pipeFenceMat = new THREE.MeshStandardMaterial({
    color: 0x7c8280,
    roughness: 0.55,
    metalness: 0.62,
  });
  const fenceMeshMat = new THREE.MeshStandardMaterial({
    map: textures.chainLink,
    transparent: true,
    alphaTest: 0.12,
    side: THREE.DoubleSide,
    roughness: 0.65,
    metalness: 0.5,
  });
  const skidMat = new THREE.MeshStandardMaterial({
    color: 0x2c2e2d,
    roughness: 0.96,
  });

  const box = (w, h, d, x, y, z, mat, cast = false, recv = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    root.add(m);
    return m;
  };

  // 1. Weathered Concrete Pool Deck framing the 12.8m x 6.6m sunken dry pool
  box(18.4, 0.44, 2.5, 0, 0.1, 4.55, concreteDeckMat);
  box(18.4, 0.44, 2.5, 0, 0.1, -4.55, concreteDeckMat);
  box(2.8, 0.44, 6.6, -7.8, 0.1, 0, concreteDeckMat);
  box(2.8, 0.44, 6.6, 7.8, 0.1, 0, concreteDeckMat);

  // Raised overhanging concrete pool coping lip
  box(13.3, 0.12, 0.36, 0, 0.36, 3.38, copingLipMat);
  box(13.3, 0.12, 0.36, 0, 0.36, -3.38, copingLipMat);
  box(0.36, 0.12, 7.1, -6.52, 0.36, 0, copingLipMat);
  box(0.36, 0.12, 7.1, 6.52, 0.36, 0, copingLipMat);

  // 2. Sunken Dry Concrete Pool Basin + Turquoise Waterline Tile Band
  box(12.8, 0.25, 6.6, 0, -1.98, 0, dryPoolWallMat);
  box(12.8, 1.75, 0.24, 0, -1.02, 3.3, dryPoolWallMat);
  box(12.8, 1.75, 0.24, 0, -1.02, -3.3, dryPoolWallMat);
  box(0.24, 1.75, 6.6, -6.4, -1.02, 0, dryPoolWallMat);
  box(0.24, 1.75, 6.6, 6.4, -1.02, 0, dryPoolWallMat);
  box(12.76, 0.42, 0.26, 0, 0.08, 3.28, waterlineTileMat);
  box(12.76, 0.42, 0.26, 0, 0.08, -3.28, waterlineTileMat);
  box(0.26, 0.42, 6.56, -6.38, 0.08, 0, waterlineTileMat);
  box(0.26, 0.42, 6.56, 6.38, 0.08, 0, waterlineTileMat);

  // Pool basin inner walls (maxY = baseY - 0.35 so jumping from the pool floor vaults cleanly onto the deck!)
  // North wall leaves a gap at NW ladder (-5.4..-4.2) so you can also climb straight up the ladder!
  const poolWallMaxY = baseY - 0.35;
  colliders.push({ x: lm.x, z: lm.z + 3.3, hx: 6.4, hz: 0.18, maxY: poolWallMaxY });
  colliders.push({ x: lm.x - 5.9, z: lm.z - 3.3, hx: 0.5, hz: 0.18, maxY: poolWallMaxY });
  colliders.push({ x: lm.x + 1.1, z: lm.z - 3.3, hx: 5.3, hz: 0.18, maxY: poolWallMaxY });
  colliders.push({ x: lm.x - 6.4, z: lm.z, hx: 0.18, hz: 3.3, maxY: poolWallMaxY });
  colliders.push({ x: lm.x + 6.4, z: lm.z, hx: 0.18, hz: 3.3, maxY: poolWallMaxY });

  // 3. Curved Stainless-Steel Pool Ladder on North-West Wall
  const ladderX = -4.8;
  const ladderZ = -3.18;
  for (const dx of [-0.28, 0.28]) {
    const railVert = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.85, 8), chromeMat);
    railVert.position.set(ladderX + dx, -0.55, ladderZ + 0.14);
    root.add(railVert);
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.028, 8, 14, Math.PI * 1.05),
      chromeMat
    );
    arch.rotation.y = Math.PI / 2;
    arch.position.set(ladderX + dx, 0.42, ladderZ - 0.1);
    root.add(arch);
  }
  for (const ry of [-1.15, -0.7, -0.25]) {
    box(0.54, 0.04, 0.1, ladderX, ry, ladderZ + 0.14, chromeMat);
  }

  // 4. Overturned Crashed WHITE SEDAN (from vehicles.js!) pitched nose-down into the Empty Pool
  const crashedCarPivot = new THREE.Group();
  const pitchGroup = new THREE.Group();
  const flipGroup = new THREE.Group();

  const whitePoolSedan = buildSedan({
    name: 'PoolOverturnedWhiteSedan',
    color: 0xe2e4de,
    roughness: 0.5,
  });
  whitePoolSedan.position.y = -0.68;
  flipGroup.add(whitePoolSedan);
  flipGroup.rotation.z = Math.PI * 0.94;
  pitchGroup.add(flipGroup);
  pitchGroup.rotation.x = 0.56;
  crashedCarPivot.add(pitchGroup);

  crashedCarPivot.position.set(-1.1, 0.22, 2.55);
  crashedCarPivot.rotation.y = Math.PI - 0.32;
  root.add(crashedCarPivot);

  const scrape = box(1.85, 0.02, 1.4, -0.8, 0.35, 3.95, skidMat);
  scrape.rotation.y = 0.3;
  colliders.push({ x: lm.x - 1.0, z: lm.z + 3.45, hx: 1.35, hz: 1.25, rotY: -0.32 });

  // 5. Galvanized Steel Pipe & Chain-Link Perimeter Fence
  const addFenceSection = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const ang = Math.atan2(x2 - x1, z2 - z1);
    const h = 1.18;

    const seg = new THREE.Group();
    seg.position.set(mx, 0, mz);
    seg.rotation.y = ang;

    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 6), pipeFenceMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = h;
    seg.add(rail);

    const meshPane = new THREE.Mesh(new THREE.PlaneGeometry(len, h - 0.08), fenceMeshMat);
    meshPane.rotation.y = Math.PI / 2;
    meshPane.position.y = h * 0.5;
    seg.add(meshPane);

    const posts = Math.max(2, Math.round(len / 2.8) + 1);
    for (let i = 0; i < posts; i++) {
      const pz = -len * 0.5 + (i / (posts - 1)) * len;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, h + 0.06, 6), pipeFenceMat);
      post.position.set(0, h * 0.5, pz);
      seg.add(post);
    }

    root.add(seg);
  };

  addFenceSection(-9.1, -5.65, 9.1, -5.65);
  addFenceSection(9.1, -5.65, 9.1, 5.65);
  addFenceSection(-3.5, 5.65, 9.1, 5.65);
  addFenceSection(-9.1, -5.65, -9.1, 1.2);

  const fenceMaxY = baseY + 1.05;
  colliders.push({ x: lm.x, z: lm.z - 5.65, hx: 9.1, hz: 0.15, maxY: fenceMaxY });
  colliders.push({ x: lm.x + 9.1, z: lm.z, hx: 0.15, hz: 5.65, maxY: fenceMaxY });
  colliders.push({ x: lm.x + 2.8, z: lm.z + 5.65, hx: 6.3, hz: 0.15, maxY: fenceMaxY });
  colliders.push({ x: lm.x - 9.1, z: lm.z - 2.225, hx: 0.16, hz: 3.45, maxY: fenceMaxY });

  // 6. Exact 4-Tier Weathered MOTEL / No VACANCY / POOL Pylon Sign at East-South Corner
  const motelSign = buildExactMotelSign(textures, signGlowMats);
  motelSign.position.set(9.8, 0, 4.2);
  root.add(motelSign);
  colliders.push({ x: lm.x + 9.8, z: lm.z + 4.2, hx: 0.45, hz: 0.45 });

  // 7. BLUE SEDAN (from vehicles.js!) parked cleanly on terrain beside Motel Sign
  const signBlueSedan = buildSedan({
    name: 'MotelSignBlueSedan',
    color: 0x2b4c78,
  });
  const blueX = 16.0;
  const blueZ = 10.8;
  const blueRotY = 0.24;
  const blueWorldY = alignVehicleToTerrain(
    signBlueSedan,
    lm.x + blueX,
    lm.z + blueZ,
    (lm.rotY || 0) + blueRotY,
    0.88,
    1.38,
    -1.36
  );
  // Convert aligned world position back into Motel Pool root-local space
  signBlueSedan.position.set(blueX, blueWorldY - baseY, blueZ);
  signBlueSedan.rotation.y = blueRotY;
  signBlueSedan.userData.dynamic = true;
  root.add(signBlueSedan);
  const blueCol = {
    x: lm.x + blueX,
    z: lm.z + blueZ,
    hx: 1.02,
    hz: 2.42,
    rotY: (lm.rotY || 0) + blueRotY,
    dynamic: true,
  };
  colliders.push(blueCol);

  // Register all 4 seats + DRIVABLE car physics with 65% fuel!
  const blueReg = registerEnterableVehicle(
    signBlueSedan,
    lm.x + blueX,
    blueWorldY,
    lm.z + blueZ,
    (lm.rotY || 0) + blueRotY,
    {
      drivable: true,
      initialFuel: 65,
      collider: blueCol,
      parentOffset: { x: lm.x, y: baseY, z: lm.z },
      halfTrack: 0.88,
      frontZ: 1.38,
      rearZ: -1.36,
    }
  );
  doors.push(...blueReg.doors);
  updaters.push(blueReg.update);

  return {
    root: (() => {
      batchStaticGroup(root);
      root.userData.dynamic = true;
      return root;
    })(),
    colliders,
    doors,
    floorZones,
    warmLightAnchor: new THREE.Vector3(lm.x + 9.8, baseY + 6.5, lm.z + 4.2),
    update(dt) {
      for (let i = 0; i < updaters.length; i++) {
        updaters[i](dt);
      }
    },
  };
}