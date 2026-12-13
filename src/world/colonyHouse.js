import * as THREE from 'three';
import { batchStaticGroup } from './geometryBatcher.js';

/**
 * Builds a detailed Victorian bed with carved headboard/footboard posts, mattress, quilt & pillows.
 */
function buildBedProp(woodMat, sheetMat, blanketMat, pillowMat, accentMat = null) {
  const g = new THREE.Group();
  const add = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };
  add(1.48, 0.22, 2.08, 0, 0.25, 0, woodMat); // Base frame
  // Corner posts with finials
  for (const [px, pz, ph] of [
    [-0.72, -1.02, 1.24],
    [0.72, -1.02, 1.24],
    [-0.72, 1.02, 0.72],
    [0.72, 1.02, 0.72],
  ]) {
    add(0.08, ph, 0.08, px, ph * 0.5, pz, woodMat);
  }
  add(1.44, 0.94, 0.08, 0, 0.62, -1.02, woodMat); // Headboard panel
  add(1.44, 0.44, 0.07, 0, 0.36, 1.02, woodMat); // Footboard panel
  add(1.38, 0.22, 1.94, 0, 0.47, 0, sheetMat); // Mattress
  add(1.41, 0.08, 1.32, 0, 0.6, 0.28, blanketMat); // Main quilt
  if (accentMat) {
    add(1.42, 0.05, 0.42, 0, 0.64, 0.72, accentMat); // Folded throw at foot
  }
  add(0.54, 0.14, 0.36, -0.34, 0.64, -0.7, pillowMat);
  add(0.54, 0.14, 0.36, 0.34, 0.64, -0.7, pillowMat);
  return g;
}

/**
 * Builds a vintage brass-and-wood moon-gazing telescope on a tripod.
 */
function buildTelescopeProp(brassMat, woodMat) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 1.28, 6), woodMat);
    leg.position.set(Math.sin(ang) * 0.24, 0.58, Math.cos(ang) * 0.24);
    leg.rotation.z = Math.sin(ang) * 0.32;
    leg.rotation.x = -Math.cos(ang) * 0.32;
    g.add(leg);
  }
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 8), brassMat);
  mount.position.y = 1.22;
  g.add(mount);

  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 1.05, 10), brassMat);
  tube.position.set(0, 1.38, 0.06);
  tube.rotation.x = -0.95; // Aimed upward toward the Northeast moon
  g.add(tube);
  return g;
}

/**
 * Builds a true curved Victorian porch arch spandrel spanning width `span` and drop height `dropH`.
 */
function createPorchArchMesh(span, dropH, thickness, mat) {
  const hw = span * 0.5;
  const r = Math.min(hw - 0.04, dropH * 1.15);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, -dropH);
  shape.absarc(0, -dropH, r, 0, Math.PI, false);
  shape.lineTo(-hw, -dropH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 14,
  });
  geo.translate(0, 0, -thickness * 0.5);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a concave bell-curved Second Empire Mansard profile extruded along Z (used for tower crown).
 */
function createConcaveMansard(width, depth, height, mat) {
  const hw = width * 0.5;
  const topHW = hw - 0.95;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.quadraticCurveTo(-hw + 0.28, height * 0.45, -topHW, height);
  shape.lineTo(topHW, height);
  shape.quadraticCurveTo(hw - 0.28, height * 0.45, hw, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 10,
  });
  geo.translate(0, 0, -depth * 0.5);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the complete, glitch-free, richly furnished 4-Level FROM Series Colony House:
 * - Zero Floor-3 cornice slab bug (perimeter-only eaves keep Staircase 2 & Floor 3 wood/rugs 100% clear)
 * - Zero curtain Z-fighting or side gaps (depth-staggered pleated panels, brass rods & valances)
 * - Zero Mansard roof clipping (exact trig-matched exterior slopes outside F3 walls + sealed corner hips)
 * - Zero beam/stair collisions (split Floor 3 ridge beams clear of Staircase 3)
 * - Every room & corner across all 4 levels richly detailed with Victorian & FROM-series props.
 */
export function buildColonyHouse(lm, baseY, textures) {
  const root = new THREE.Group();
  const rotY = lm.rotY ?? 0;
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = rotY;
  root.name = 'Landmark_colony_house_exact';

  const BASEMENT_Y = -2.65; // Underground Stone Basement (3.5m below Ground Floor)
  const FLOOR1_Y = 0.85;
  const STORY_H = 3.8;
  const FLOOR2_Y = FLOOR1_Y + STORY_H; // 4.65
  const FLOOR3_Y = FLOOR2_Y + STORY_H; // 8.45
  const MANSARD_H = 3.65;
  const ROOF_Y = FLOOR3_Y + MANSARD_H; // 12.10

  const W = 22.0; // X: -11.0 .. +11.0
  const D = 13.6; // Z: -6.8  .. +6.8
  const F3_HW = 9.8; // Floor 3 X: -9.8 .. +9.8
  const F3_HD = 5.8; // Floor 3 Z: -5.8 .. +5.8

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const absCosR = Math.abs(cosR);
  const absSinR = Math.abs(sinR);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const doors = []; // Interactive doors + interactive window curtains
  const floorZones = [];
  const animatedCurtains = [];

  // --- Shared Materials (batchStaticGroup merges all static meshes per material!) ---
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0x565550, roughness: 0.96 });
  const sidingMat = new THREE.MeshStandardMaterial({
    color: 0x9b8e78,
    map: textures.clapboard,
    roughness: 0.9,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c4, roughness: 0.8 });
  const slateRoofMat = new THREE.MeshStandardMaterial({
    color: 0x2e363f,
    map: textures.roofShingles,
    roughness: 0.86,
  });
  const copperRoofMat = new THREE.MeshStandardMaterial({ color: 0x457c6c, roughness: 0.62, metalness: 0.35 });
  const porchFloorMat = new THREE.MeshStandardMaterial({ color: 0x5d5244, roughness: 0.86 });
  const roofDeckMat = new THREE.MeshStandardMaterial({ color: 0x4a4d50, roughness: 0.9 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x7c473b, roughness: 0.92 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x202326, roughness: 0.48, metalness: 0.78 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xbc994b, roughness: 0.35, metalness: 0.78 });
  const ivyMat = new THREE.MeshStandardMaterial({ color: 0x294a28, roughness: 0.94 });
  const foliageLightMat = new THREE.MeshStandardMaterial({ color: 0x3b6335, roughness: 0.92 });
  const redAccentMat = new THREE.MeshStandardMaterial({ color: 0x9e2b2b, roughness: 0.6 });
  const blueAccentMat = new THREE.MeshStandardMaterial({ color: 0x264b7c, roughness: 0.6 });

  // Interior & Furniture Materials
  const hallWallMat = new THREE.MeshStandardMaterial({ color: 0xc2b9a5, roughness: 0.88 });
  const atticWallMat = new THREE.MeshStandardMaterial({ color: 0xb9ae97, roughness: 0.9 });
  const wainscotMat = new THREE.MeshStandardMaterial({ color: 0x563f2c, roughness: 0.82 });
  const floorWoodMat = new THREE.MeshStandardMaterial({ color: 0x624630, roughness: 0.78 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b281b, roughness: 0.76 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xdad5c7, roughness: 0.9 });
  const rugRedMat = new THREE.MeshStandardMaterial({ color: 0x6c2d2c, roughness: 0.95 });
  const rugBlueMat = new THREE.MeshStandardMaterial({ color: 0x2f4858, roughness: 0.95 });
  const rugGoldMat = new THREE.MeshStandardMaterial({ color: 0x8a6d3b, roughness: 0.95 });
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x4a5948, roughness: 0.9 });
  const velvetMat = new THREE.MeshStandardMaterial({ color: 0x354760, roughness: 0.85 });
  const burgundyVelvetMat = new THREE.MeshStandardMaterial({ color: 0x5d2428, roughness: 0.88 });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c5, roughness: 0.92 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.9 });
  const sketchPaperMat = new THREE.MeshStandardMaterial({ color: 0xe8dfc8, roughness: 0.92 });
  const peachCanMat = new THREE.MeshStandardMaterial({ color: 0xd48d46, roughness: 0.45, metalness: 0.3 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x9fb2ba, roughness: 0.14, metalness: 0.72 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xd5ccb8, roughness: 0.55 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x7a5c3e, roughness: 0.92 });

  const curtainF1Mat = new THREE.MeshStandardMaterial({ color: 0x69302e, roughness: 0.92, side: THREE.DoubleSide });
  const curtainF2Mat = new THREE.MeshStandardMaterial({ color: 0x3f5363, roughness: 0.92, side: THREE.DoubleSide });
  const curtainF3Mat = new THREE.MeshStandardMaterial({ color: 0x8f5d5c, roughness: 0.92, side: THREE.DoubleSide });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x99b6c2,
    emissive: 0xffb34d,
    emissiveIntensity: 0.0,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
  });
  const warmLampMat = new THREE.MeshStandardMaterial({
    color: 0xffe6b3,
    emissive: 0xffb24c,
    emissiveIntensity: 1.65,
    roughness: 0.25,
  });

  const bookMats = [rugRedMat, rugBlueMat, sofaMat, rugGoldMat, darkWoodMat, burgundyVelvetMat];

  const box = (w, h, d, x, y, z, mat, cast = true, recv = true, parent = root, isDynamic = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    if (isDynamic || parent?.userData?.dynamic) m.userData.dynamic = true;
    parent.add(m);
    return m;
  };

  const addLocalCollider = (lx, lz, hx, hz, opts = {}) => {
    const w = toWorld(lx, lz);
    const c = {
      x: w.x,
      z: w.z,
      hx: absCosR * hx + absSinR * hz,
      hz: absSinR * hx + absCosR * hz,
    };
    if (opts.active) c.active = opts.active;
    if (opts.minY !== undefined) c.minY = baseY + opts.minY;
    if (opts.maxY !== undefined) c.maxY = baseY + opts.maxY;
    if (opts.surfTopY !== undefined) c.surfTopY = baseY + opts.surfTopY;
    colliders.push(c);
  };

  // Strictly non-overlapping Y-bands for all 5 walkable levels (Basement -> Rooftop)
  const B_COL = { minY: BASEMENT_Y - 1.0, maxY: FLOOR1_Y - 0.55 };
  const F1_COL = { minY: FLOOR1_Y - 0.55, maxY: FLOOR1_Y + 2.7 };
  const F2_COL = { minY: FLOOR2_Y - 0.85, maxY: FLOOR2_Y + 2.7 };
  const F3_COL = { minY: FLOOR3_Y - 0.85, maxY: FLOOR3_Y + 2.7 };
  const ROOF_COL = { minY: ROOF_Y - 0.85, maxY: ROOF_Y + 4.5 };

  // =========================================================================
  // REUSABLE RICH VICTORIAN & FROM-SERIES PROP BUILDERS
  // =========================================================================
  const addFloorLamp = (lx, ly, lz) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.05, 8), brassMat);
    base.position.set(lx, ly + 0.025, lz);
    root.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.55, 8), brassMat);
    pole.position.set(lx, ly + 0.8, lz);
    root.add(pole);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.36, 10), warmLampMat);
    shade.position.set(lx, ly + 1.64, lz);
    root.add(shade);
  };

  const addTableLamp = (lx, ly, lz) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.2, 8), brassMat);
    base.position.set(lx, ly + 0.1, lz);
    root.add(base);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 0.22, 10), warmLampMat);
    shade.position.set(lx, ly + 0.28, lz);
    root.add(shade);
  };

  const addWallSconce = (lx, ly, lz) => {
    box(0.09, 0.2, 0.09, lx, ly, lz, brassMat, false, false);
    box(0.11, 0.16, 0.11, lx, ly + 0.12, lz, warmLampMat, false, false);
  };

  const addChandelier = (lx, ceilY, lz) => {
    const g = new THREE.Group();
    g.position.set(lx, ceilY, lz);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), ironMat);
    chain.position.y = -0.31;
    g.add(chain);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 6, 14), brassMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = -0.64;
    g.add(ring);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const sx = Math.cos(a) * 0.55;
      const sz = Math.sin(a) * 0.55;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.025, 0.025), ironMat);
      spoke.position.set(sx * 0.5, -0.64, sz * 0.5);
      spoke.rotation.y = -a;
      g.add(spoke);
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.14, 6), warmLampMat);
      bulb.position.set(sx, -0.54, sz);
      g.add(bulb);
    }
    root.add(g);
  };

  const addPottedPlant = (lx, ly, lz, scale = 1.0) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * scale, 0.14 * scale, 0.34 * scale, 8), brickMat);
    pot.position.set(lx, ly + 0.17 * scale, lz);
    pot.castShadow = true;
    root.add(pot);
    const bush1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36 * scale, 0), ivyMat);
    bush1.position.set(lx, ly + 0.54 * scale, lz);
    bush1.castShadow = true;
    root.add(bush1);
    const bush2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 * scale, 0), foliageLightMat);
    bush2.position.set(lx + 0.12 * scale, ly + 0.72 * scale, lz - 0.08 * scale);
    root.add(bush2);
  };

  const addArmchair = (lx, ly, lz, rotYVal, fabricMat, colOpts = null) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = rotYVal;
    box(0.86, 0.36, 0.84, 0, 0.24, 0, fabricMat, true, true, g); // Seat
    box(0.86, 0.62, 0.18, 0, 0.66, -0.34, fabricMat, true, true, g); // Backrest
    box(0.14, 0.34, 0.82, -0.38, 0.44, 0, fabricMat, true, true, g); // Left arm
    box(0.14, 0.34, 0.82, 0.38, 0.44, 0, fabricMat, true, true, g); // Right arm
    for (const [ax, az] of [[-0.36, -0.34], [0.36, -0.34], [-0.36, 0.34], [0.36, 0.34]]) {
      box(0.06, 0.12, 0.06, ax, 0.06, az, darkWoodMat, false, false, g);
    }
    root.add(g);
    if (colOpts) addLocalCollider(lx, lz, 0.48, 0.48, colOpts);
  };

  const addNightstand = (lx, ly, lz, withLamp = true, colOpts = null) => {
    box(0.54, 0.6, 0.46, lx, ly + 0.3, lz, darkWoodMat);
    box(0.58, 0.05, 0.5, lx, ly + 0.61, lz, wainscotMat);
    box(0.05, 0.05, 0.05, lx, ly + 0.44, lz + 0.24, brassMat, false, false);
    if (withLamp) addTableLamp(lx, ly + 0.63, lz);
    if (colOpts) addLocalCollider(lx, lz, 0.32, 0.28, colOpts);
  };

  const addDresserWithMirror = (lx, ly, lz, rotYVal, colOpts = null) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = rotYVal;
    box(1.32, 0.84, 0.54, 0, 0.42, 0, darkWoodMat, true, true, g);
    box(1.38, 0.06, 0.58, 0, 0.86, 0, wainscotMat, true, true, g);
    for (const dy of [0.22, 0.46, 0.7]) {
      box(0.06, 0.03, 0.04, -0.32, dy, 0.28, brassMat, false, false, g);
      box(0.06, 0.03, 0.04, 0.32, dy, 0.28, brassMat, false, false, g);
    }
    // Framed mirror on top
    box(0.84, 0.96, 0.07, 0, 1.38, -0.2, darkWoodMat, false, false, g);
    box(0.7, 0.82, 0.08, 0, 1.38, -0.19, mirrorMat, false, false, g);
    // Decorative ceramic pitcher
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.22, 8), ceramicMat);
    vase.position.set(0.45, 0.99, 0.04);
    g.add(vase);
    root.add(g);
    if (colOpts) {
      const swap = Math.abs(Math.sin(rotYVal)) > 0.5;
      addLocalCollider(lx, lz, swap ? 0.32 : 0.7, swap ? 0.7 : 0.32, colOpts);
    }
  };

  const addWardrobe = (lx, ly, lz, rotYVal, colOpts = null) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = rotYVal;
    box(1.24, 2.15, 0.62, 0, 1.075, 0, darkWoodMat, true, true, g);
    box(1.34, 0.12, 0.7, 0, 2.18, 0, wainscotMat, true, true, g);
    box(0.04, 1.85, 0.04, 0, 1.08, 0.31, wainscotMat, false, false, g);
    box(0.04, 0.14, 0.05, -0.09, 1.12, 0.32, brassMat, false, false, g);
    box(0.04, 0.14, 0.05, 0.09, 1.12, 0.32, brassMat, false, false, g);
    root.add(g);
    if (colOpts) {
      const swap = Math.abs(Math.sin(rotYVal)) > 0.5;
      addLocalCollider(lx, lz, swap ? 0.36 : 0.68, swap ? 0.68 : 0.36, colOpts);
    }
  };

  const addBookshelf = (lx, ly, lz, rotYVal, width = 1.45, colOpts = null) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = rotYVal;
    const h = 2.05;
    box(width, h, 0.38, 0, h * 0.5, -0.04, darkWoodMat, true, true, g);
    box(width + 0.08, 0.09, 0.44, 0, h + 0.04, 0, wainscotMat, true, true, g);
    for (let s = 0; s < 4; s++) {
      const sy = 0.28 + s * 0.44;
      box(width - 0.08, 0.04, 0.34, 0, sy, 0.02, wainscotMat, false, true, g);
      // Colorful rows of books
      const bookCount = Math.max(4, Math.floor((width - 0.2) / 0.14));
      for (let b = 0; b < bookCount; b++) {
        const bx = -(width - 0.24) * 0.5 + b * ((width - 0.24) / Math.max(1, bookCount - 1));
        const bh = 0.22 + ((b * 7 + s * 3) % 4) * 0.03;
        box(0.08, bh, 0.22, bx, sy + 0.02 + bh * 0.5, 0.06, bookMats[(b + s) % bookMats.length], false, false, g);
      }
    }
    root.add(g);
    if (colOpts) {
      const swap = Math.abs(Math.sin(rotYVal)) > 0.5;
      addLocalCollider(lx, lz, swap ? 0.26 : width * 0.5 + 0.04, swap ? width * 0.5 + 0.04 : 0.26, colOpts);
    }
  };

  const addSteamerTrunk = (lx, ly, lz, rotYVal, colOpts = null) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = rotYVal;
    box(1.05, 0.5, 0.54, 0, 0.25, 0, crateMat, true, true, g);
    box(1.08, 0.06, 0.56, 0, 0.48, 0, darkWoodMat, false, false, g);
    for (const sx of [-0.34, 0.34]) {
      box(0.06, 0.52, 0.56, sx, 0.25, 0, ironMat, false, false, g);
    }
    box(0.12, 0.1, 0.04, 0, 0.42, 0.28, brassMat, false, false, g);
    root.add(g);
    if (colOpts) {
      const swap = Math.abs(Math.sin(rotYVal)) > 0.5;
      addLocalCollider(lx, lz, swap ? 0.32 : 0.56, swap ? 0.56 : 0.32, colOpts);
    }
  };

  const addWallPainting = (lx, ly, lz, w, h, axis = 'z', canvasMat = velvetMat) => {
    if (axis === 'z') {
      box(w + 0.12, h + 0.12, 0.05, lx, ly, lz, brassMat, false, false);
      box(w, h, 0.06, lx, ly, lz, canvasMat, false, false);
    } else {
      box(0.05, h + 0.12, w + 0.12, lx, ly, lz, brassMat, false, false);
      box(0.06, h, w, lx, ly, lz, canvasMat, false, false);
    }
  };

  const addRoundSideTable = (lx, ly, lz, withLamp = false, colOpts = null) => {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 10), darkWoodMat);
    top.position.set(lx, ly + 0.62, lz);
    top.castShadow = true;
    root.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.6, 8), darkWoodMat);
    leg.position.set(lx, ly + 0.3, lz);
    root.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.05, 8), darkWoodMat);
    foot.position.set(lx, ly + 0.025, lz);
    root.add(foot);
    if (withLamp) {
      addTableLamp(lx, ly + 0.65, lz);
    } else {
      box(0.22, 0.04, 0.16, lx - 0.05, ly + 0.665, lz + 0.03, rugRedMat, false, false);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.08, 6), ceramicMat);
      cup.position.set(lx + 0.14, ly + 0.685, lz - 0.06);
      root.add(cup);
    }
    if (colOpts) addLocalCollider(lx, lz, 0.36, 0.36, colOpts);
  };

  const addDeskWithChair = (lx, ly, lz, rotYVal, colOpts = null) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = rotYVal;
    box(1.55, 0.07, 0.78, 0, 0.74, 0, darkWoodMat, true, true, g);
    box(0.42, 0.72, 0.68, -0.52, 0.36, 0, wainscotMat, true, true, g);
    box(0.42, 0.72, 0.68, 0.52, 0.36, 0, wainscotMat, true, true, g);
    // Papers & desk lamp
    box(0.34, 0.015, 0.24, -0.1, 0.785, 0.04, sketchPaperMat, false, false, g);
    box(0.26, 0.015, 0.2, 0.22, 0.785, -0.06, sketchPaperMat, false, false, g);
    // Chair tucked in front (+Z)
    box(0.48, 0.06, 0.48, 0, 0.45, 0.62, darkWoodMat, true, true, g);
    box(0.48, 0.52, 0.07, 0, 0.72, 0.84, darkWoodMat, true, true, g);
    for (const [cx, cz] of [[-0.2, 0.42], [0.2, 0.42], [-0.2, 0.82], [0.2, 0.82]]) {
      box(0.05, 0.44, 0.05, cx, 0.22, cz, darkWoodMat, false, false, g);
    }
    root.add(g);
    if (colOpts) {
      const swap = Math.abs(Math.sin(rotYVal)) > 0.5;
      addLocalCollider(lx, lz, swap ? 0.5 : 0.82, swap ? 0.82 : 0.5, colOpts);
    }
  };

  const addEaselProp = (lx, ly, lz, rotYVal) => {
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    g.rotation.y = rotYVal;
    for (const [ex, rz] of [[-0.24, 0.14], [0.24, -0.14]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.65, 0.05), wainscotMat);
      leg.position.set(ex, 0.8, 0.08);
      leg.rotation.z = rz;
      leg.rotation.x = -0.12;
      g.add(leg);
    }
    const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.55, 0.05), wainscotMat);
    backLeg.position.set(0, 0.74, -0.32);
    backLeg.rotation.x = 0.34;
    g.add(backLeg);
    box(0.76, 0.06, 0.1, 0, 0.76, 0.14, darkWoodMat, false, false, g);
    const canvas = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.86, 0.04), sketchPaperMat);
    canvas.position.set(0, 1.2, 0.07);
    canvas.rotation.x = -0.12;
    g.add(canvas);
    const art = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.045), rugGoldMat);
    art.position.set(0, 1.2, 0.074);
    art.rotation.x = -0.12;
    g.add(art);
    root.add(g);
  };

  // Helper: Interactive Hinged Door
  const makeInteractiveDoor = ({
    id,
    label,
    hingeX,
    hingeZ,
    floorY,
    doorW,
    doorH,
    axis = 'z',
    maxAngle = 1.52,
    doorMat = darkWoodMat,
    withGlass = true,
    colOpts = F1_COL,
  }) => {
    const pivot = new THREE.Group();
    pivot.userData.dynamic = true;
    pivot.position.set(hingeX, floorY, hingeZ);
    root.add(pivot);

    const leaf = new THREE.Group();
    leaf.userData.dynamic = true;
    if (axis === 'z') {
      leaf.position.set(doorW * 0.5, 0, 0);
      box(doorW, doorH, 0.08, 0, doorH * 0.5, 0, doorMat, true, true, leaf, true);
      if (withGlass) {
        box(doorW * 0.62, doorH * 0.42, 0.1, 0, doorH * 0.68, 0, glassMat, false, false, leaf, true);
      }
      box(0.06, 0.14, 0.16, doorW * 0.38, 1.02, 0, brassMat, false, false, leaf, true);
    } else {
      leaf.position.set(0, 0, doorW * 0.5);
      box(0.08, doorH, doorW, 0, doorH * 0.5, 0, doorMat, true, true, leaf, true);
      if (withGlass) {
        box(0.1, doorH * 0.42, doorW * 0.62, 0, doorH * 0.68, 0, glassMat, false, false, leaf, true);
      }
      box(0.16, 0.14, 0.06, 0, 1.02, doorW * 0.38, brassMat, false, false, leaf, true);
    }
    pivot.add(leaf);

    const cx = axis === 'z' ? hingeX + doorW * 0.5 : hingeX;
    const cz = axis === 'z' ? hingeZ : hingeZ + doorW * 0.5;
    const wp = toWorld(cx, cz);

    const doorObj = {
      id,
      label,
      isOpen: false,
      openAmount: 0,
      pivot,
      maxAngle,
      worldPos: new THREE.Vector3(wp.x, baseY + floorY + 1.15, wp.z),
      chime: false,
      toggle() {
        this.isOpen = !this.isOpen;
        return this.isOpen;
      },
      update(dt) {
        const target = this.isOpen ? 1 : 0;
        if (Math.abs(target - this.openAmount) > 0.0005) {
          this.openAmount += (target - this.openAmount) * Math.min(1, dt * 7.2);
          this.pivot.rotation.y = this.openAmount * this.maxAngle;
        }
      },
    };
    addLocalCollider(
      cx,
      cz,
      axis === 'z' ? doorW * 0.5 + 0.04 : 0.22,
      axis === 'z' ? 0.22 : doorW * 0.5 + 0.04,
      { ...colOpts, active: () => doorObj.openAmount < 0.45 }
    );
    doors.push(doorObj);
    return doorObj;
  };

  /**
   * Builds a glitch-free interactive pair of pleated Victorian curtains on the interior face of a window.
   * - Depth-staggered left/right pivots eliminate center Z-fighting completely!
   * - Mounted safely clear of window trim (offset 0.255 / 0.28) with wide side overlap (winW + 0.44)
   *   and a top valance pelmet so zero light or outside terrain leaks past closed curtains.
   */
  let curtainCounter = 0;
  const addInteractiveCurtain = ({ cx, floorY, cz, winW, winH, axis, sillH, wallCoord, curtainMat, label = 'Window Curtains' }) => {
    curtainCounter++;
    const inwardSign = wallCoord > 0 ? -1 : 1;
    const drapeW = winW + 0.44;
    const halfW = drapeW * 0.5;
    const drapeH = winH + 0.34;
    const rodY = floorY + sillH + winH + 0.16;
    const drapeMidY = rodY - drapeH * 0.5 - 0.02;
    const leftOffset = 0.255;  // Safely clear of trim (0.21)
    const rightOffset = 0.285; // Staggered 3cm deeper -> ZERO coplanar Z-fighting at center overlap!

    // Static Brass Curtain Rod, Finials & Top Valance Box
    if (axis === 'z') {
      const rz = cz + inwardSign * 0.27;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, drapeW + 0.24, 6), brassMat);
      rod.rotation.z = Math.PI * 0.5;
      rod.position.set(cx, rodY, rz);
      root.add(rod);
      // Side brackets back to wall
      box(0.04, 0.04, 0.12, cx - halfW, rodY, cz + inwardSign * 0.21, brassMat, false, false);
      box(0.04, 0.04, 0.12, cx + halfW, rodY, cz + inwardSign * 0.21, brassMat, false, false);
      // Decorative top valance pelmet hiding the rod gap
      box(drapeW + 0.08, 0.14, 0.12, cx, rodY - 0.04, cz + inwardSign * 0.26, curtainMat, false, true);
    } else {
      const rx = cx + inwardSign * 0.27;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, drapeW + 0.24, 6), brassMat);
      rod.rotation.x = Math.PI * 0.5;
      rod.position.set(rx, rodY, cz);
      root.add(rod);
      box(0.12, 0.04, 0.04, cx + inwardSign * 0.21, rodY, cz - halfW, brassMat, false, false);
      box(0.12, 0.04, 0.04, cx + inwardSign * 0.21, rodY, cz + halfW, brassMat, false, false);
      box(0.12, 0.14, drapeW + 0.08, cx + inwardSign * 0.26, rodY - 0.04, cz, curtainMat, false, true);
    }

    // Dynamic Left & Right Pleated Curtain Panels
    const leftPivot = new THREE.Group();
    const rightPivot = new THREE.Group();
    leftPivot.userData.dynamic = true;
    rightPivot.userData.dynamic = true;

    const panelW = halfW + 0.02;
    if (axis === 'z') {
      leftPivot.position.set(cx - halfW, drapeMidY, cz + inwardSign * leftOffset);
      rightPivot.position.set(cx + halfW, drapeMidY, cz + inwardSign * rightOffset);
      box(panelW, drapeH, 0.026, panelW * 0.5, 0, 0, curtainMat, false, true, leftPivot, true);
      box(panelW, drapeH, 0.026, -panelW * 0.5, 0, 0, curtainMat, false, true, rightPivot, true);
      // Subtle vertical pleat ribs on interior side
      for (const f of [0.25, 0.55, 0.82]) {
        box(0.04, drapeH - 0.04, 0.016, panelW * f, 0, inwardSign * 0.018, curtainMat, false, true, leftPivot, true);
        box(0.04, drapeH - 0.04, 0.016, -panelW * f, 0, inwardSign * 0.018, curtainMat, false, true, rightPivot, true);
      }
    } else {
      leftPivot.position.set(cx + inwardSign * leftOffset, drapeMidY, cz - halfW);
      rightPivot.position.set(cx + inwardSign * rightOffset, drapeMidY, cz + halfW);
      box(0.026, drapeH, panelW, 0, 0, panelW * 0.5, curtainMat, false, true, leftPivot, true);
      box(0.026, drapeH, panelW, 0, 0, -panelW * 0.5, curtainMat, false, true, rightPivot, true);
      for (const f of [0.25, 0.55, 0.82]) {
        box(0.016, drapeH - 0.04, 0.04, inwardSign * 0.018, 0, panelW * f, curtainMat, false, true, leftPivot, true);
        box(0.016, drapeH - 0.04, 0.04, inwardSign * 0.018, 0, -panelW * f, curtainMat, false, true, rightPivot, true);
      }
    }
    root.add(leftPivot);
    root.add(rightPivot);

    const ix = axis === 'x' ? cx + inwardSign * 0.5 : cx;
    const iz = axis === 'z' ? cz + inwardSign * 0.5 : cz;
    const wp = toWorld(ix, iz);

    const curtainObj = {
      id: `colony_curtain_${curtainCounter}`,
      label,
      isOpen: false,
      openAmount: 0,
      worldPos: new THREE.Vector3(wp.x, baseY + floorY + 1.5, wp.z),
      chime: false,
      toggle() {
        this.isOpen = !this.isOpen;
        return this.isOpen;
      },
      update(dt) {
        const target = this.isOpen ? 1 : 0;
        if (Math.abs(target - this.openAmount) > 0.001) {
          this.openAmount += (target - this.openAmount) * Math.min(1, dt * 6.5);
          const s = 1.0 - this.openAmount * 0.82;
          if (axis === 'z') {
            leftPivot.scale.x = s;
            rightPivot.scale.x = s;
          } else {
            leftPivot.scale.z = s;
            rightPivot.scale.z = s;
          }
        }
      },
    };
    doors.push(curtainObj);
    animatedCurtains.push(curtainObj);
    return curtainObj;
  };

  // =========================================================================
  // 1. 5-LEVEL WALKABLE FLOOR ZONES (Basement + F1 + F2 + F3 Attic + Rooftop)
  // =========================================================================
  // Grand Staircase S1 moved further back from Main Gate (z = +0.2 -> -5.6, leaving 4.2m grand foyer!)
  const S1_X_MIN = -4.55;
  const S1_X_MAX = -2.25;
  const S1_Z_BOT = 0.2;
  const S1_Z_TOP = -5.6;

  // Basement Staircase SB stacked directly UNDERNEATH Grand Staircase S1!
  // Enter via small wooden Basement Door on East side under S1 (x=-2.25, z=-4.35),
  // step onto under-stair landing (z=-5.4..-3.6) and descend South (z=-3.6 -> +1.6) to Basement!
  const SB_X_MIN = -4.45;
  const SB_X_MAX = -2.35;
  const SB_Z_TOP = -3.6;
  const SB_Z_BOT = 1.6;

  const S2_X_MIN = -6.65;
  const S2_X_MAX = -4.75;
  const S2_Z_BOT = -4.0;
  const S2_Z_TOP = 1.8;

  const S3_X_MIN = -1.95;
  const S3_X_MAX = 0.05;
  const S3_Z_BOT = 1.2;
  const S3_Z_TOP = -3.8;

  floorZones.push({
    suppressesTerrain(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      return lx >= -10.9 && lx <= 10.9 && lz >= -6.7 && lz <= 6.7;
    },
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const heights = [];

      if (lx >= -5.2 && lx <= -1.6 && lz > 10.4 && lz <= 12.4) {
        const t = Math.max(0, Math.min(1, 1 - (lz - 10.4) / 2.0));
        heights.push(baseY + t * FLOOR1_Y);
      }
      const onFrontPorch = lx >= -5.8 && lx <= 13.0 && lz >= 6.6 && lz <= 10.6;
      const onEastPorch = lx >= 10.6 && lx <= 13.0 && lz >= -2.2 && lz <= 10.6;
      if (onFrontPorch || onEastPorch) heights.push(baseY + FLOOR1_Y);

      const inMainFootprint = lx >= -10.9 && lx <= 10.9 && lz >= -6.7 && lz <= 6.7;
      const inBayAlcove = lx >= -10.2 && lx <= -7.0 && lz >= 6.7 && lz <= 8.1;
      const inSBHole =
        lx > SB_X_MIN + 0.06 && lx < SB_X_MAX - 0.06 && lz > SB_Z_TOP + 0.06 && lz < S1_Z_BOT - 0.06;

      // Ground Floor (cutout strictly underneath S1 for the descending basement stairs!)
      if ((inMainFootprint && !inSBHole) || inBayAlcove) heights.push(baseY + FLOOR1_Y);

      // Basement Staircase Ramp (descends South from z = -3.6 at F1 down to z = +1.6 at Basement!)
      if (lx >= SB_X_MIN && lx <= SB_X_MAX && lz >= SB_Z_TOP - 0.18 && lz <= SB_Z_BOT + 0.18) {
        const t = Math.max(0, Math.min(1, (SB_Z_BOT - lz) / (SB_Z_BOT - SB_Z_TOP)));
        heights.push(baseY + BASEMENT_Y + t * (FLOOR1_Y - BASEMENT_Y));
      }

      // Underground Stone Basement Floor
      if (inMainFootprint) heights.push(baseY + BASEMENT_Y);

      if (lx >= S1_X_MIN && lx <= S1_X_MAX && lz >= S1_Z_TOP - 0.15 && lz <= S1_Z_BOT + 0.15) {
        const t = Math.max(0, Math.min(1, (S1_Z_BOT - lz) / (S1_Z_BOT - S1_Z_TOP)));
        heights.push(baseY + FLOOR1_Y + t * (FLOOR2_Y - FLOOR1_Y));
      }

      const inS1Hole =
        lx > S1_X_MIN + 0.08 && lx < S1_X_MAX - 0.08 && lz > S1_Z_TOP + 0.12 && lz < S1_Z_BOT - 0.05;
      if (inMainFootprint && !inS1Hole) heights.push(baseY + FLOOR2_Y);

      const onSouthRoofTerrace = lx >= -5.6 && lx <= 12.9 && lz >= 6.6 && lz <= 10.55;
      const onEastRoofTerrace = lx >= 10.6 && lx <= 12.9 && lz >= -2.1 && lz <= 10.55;
      if (onSouthRoofTerrace || onEastRoofTerrace) heights.push(baseY + FLOOR2_Y);

      if (lx >= S2_X_MIN && lx <= S2_X_MAX && lz >= S2_Z_BOT - 0.15 && lz <= S2_Z_TOP + 0.15) {
        const t = Math.max(0, Math.min(1, (lz - S2_Z_BOT) / (S2_Z_TOP - S2_Z_BOT)));
        heights.push(baseY + FLOOR2_Y + t * (FLOOR3_Y - FLOOR2_Y));
      }

      const inF3Footprint = lx >= -F3_HW && lx <= F3_HW && lz >= -F3_HD && lz <= F3_HD;
      const inS2Hole =
        lx > S2_X_MIN + 0.08 && lx < S2_X_MAX - 0.08 && lz > S2_Z_BOT + 0.05 && lz < S2_Z_TOP - 0.12;
      if (inF3Footprint && !inS2Hole) heights.push(baseY + FLOOR3_Y);

      if (lx >= S3_X_MIN && lx <= S3_X_MAX && lz >= S3_Z_TOP - 0.15 && lz <= S3_Z_BOT + 0.15) {
        const t = Math.max(0, Math.min(1, (S3_Z_BOT - lz) / (S3_Z_BOT - S3_Z_TOP)));
        heights.push(baseY + FLOOR3_Y + t * (ROOF_Y - FLOOR3_Y));
      }

      const inRoofDeck = lx >= -9.6 && lx <= 9.6 && lz >= -5.6 && lz <= 5.6;
      const inS3Hole =
        lx > S3_X_MIN + 0.08 && lx < S3_X_MAX - 0.08 && lz > S3_Z_TOP + 0.12 && lz < S3_Z_BOT - 0.05;
      if (inRoofDeck && !inS3Hole) heights.push(baseY + ROOF_Y);

      return heights.length > 0 ? heights : null;
    },
  });

  // =========================================================================
  // 2. FOUNDATION, WRAP-AROUND ARCHED PORCH, BARBER POLE, IVY & PORCH ROOF TERRACE
  // =========================================================================
  // Deep Hillside Stone Foundation Perimeter Walls extending from y = -6.5m cleanly up to FLOOR1_Y - 0.02
  // (Zero floating underside on Colony Hill slopes, and zero Z-fighting with Floor 1 clapboard siding!)
  const bStoneMat = new THREE.MeshStandardMaterial({
    map: textures.churchFieldstone,
    color: 0x6f6e68,
    roughness: 0.96,
  });
  const bSlateMat = new THREE.MeshStandardMaterial({ color: 0x3b3d3e, roughness: 0.94 });
  const fndBottomY = -6.5;
  const fndTopY = FLOOR1_Y - 0.02; // Flush under Floor 1 clapboard -> zero Z-fighting!
  const bWallH = fndTopY - fndBottomY;
  const bWallMidY = (fndBottomY + fndTopY) * 0.5;
  box(W + 0.45, bWallH, 0.54, 0, bWallMidY, D * 0.5, bStoneMat);
  box(W + 0.45, bWallH, 0.54, 0, bWallMidY, -D * 0.5, bStoneMat);
  box(0.54, bWallH, D + 0.45, -W * 0.5, bWallMidY, 0, bStoneMat);
  box(0.54, bWallH, D + 0.45, W * 0.5, bWallMidY, 0, bStoneMat);
  // Crisp exterior water-table belt trim around all 4 foundation tops (frames back wall cleanly!)
  box(W + 0.58, 0.14, 0.14, 0, FLOOR1_Y - 0.04, -D * 0.5 - 0.22, trimMat, false, false);
  box(W + 0.58, 0.14, 0.14, 0, FLOOR2_Y - 0.04, -D * 0.5 - 0.12, trimMat, false, false);
  // Basement perimeter colliders
  addLocalCollider(0, D * 0.5 - 0.1, W * 0.5, 0.3, B_COL);
  addLocalCollider(0, -D * 0.5 + 0.1, W * 0.5, 0.3, B_COL);
  addLocalCollider(-W * 0.5 + 0.1, 0, 0.3, D * 0.5, B_COL);
  addLocalCollider(W * 0.5 - 0.1, 0, 0.3, D * 0.5, B_COL);

  // Ground Floor wood slab split cleanly around Basement Stairwell hole UNDERNEATH S1 (x: -4.45..-2.35, z: -3.6..+1.6)
  const f1WestW = SB_X_MIN - -10.88;
  box(f1WestW, 0.12, D - 0.25, -10.88 + f1WestW * 0.5, FLOOR1_Y - 0.06, 0, floorWoodMat, false, true);
  const f1EastW = 10.88 - SB_X_MAX;
  box(f1EastW, 0.12, D - 0.25, SB_X_MAX + f1EastW * 0.5, FLOOR1_Y - 0.06, 0, floorWoodMat, false, true);
  const f1SouthD = 6.68 - S1_Z_BOT;
  box(SB_X_MAX - SB_X_MIN, 0.12, f1SouthD, (SB_X_MIN + SB_X_MAX) * 0.5, FLOOR1_Y - 0.06, S1_Z_BOT + f1SouthD * 0.5, floorWoodMat, false, true);
  const f1NorthD = SB_Z_TOP - -6.68;
  box(SB_X_MAX - SB_X_MIN, 0.12, f1NorthD, (SB_X_MIN + SB_X_MAX) * 0.5, FLOOR1_Y - 0.06, -6.68 + f1NorthD * 0.5, floorWoodMat, false, true);

  // =========================================================================
  // 2B. COLONY HOUSE STONE BASEMENT (EXACT MATCH TO REFERENCE IMAGES 2 & 3!)
  // =========================================================================
  // Rough flagstone slate basement floor + massive raw timber ceiling beams
  box(W - 0.4, 0.18, D - 0.4, 0, BASEMENT_Y - 0.09, 0, bSlateMat, false, true);
  for (const bx of [-8.8, -5.2, 0.5, 4.4, 8.2]) {
    box(0.28, 0.26, D - 0.6, bx, FLOOR1_Y - 0.24, 0, darkWoodMat, false, true);
  }
  // Descending 14-step old stone & weathered-timber basement staircase stacked cleanly under S1!
  // Zero hurdles: full clear stairwell width, old fieldstone masonry side walls, heavy timber beams,
  // stone cellar arch at bottom, and a warm vintage wall sconce lantern!
  const bSteps = 14;
  const sbRun = SB_Z_BOT - SB_Z_TOP; // 5.2m
  const sbStepD = sbRun / bSteps;
  const sbMidX = (SB_X_MIN + SB_X_MAX) * 0.5;
  const sbW = SB_X_MAX - SB_X_MIN;
  for (let s = 0; s < bSteps; s++) {
    const t = (s + 0.5) / bSteps;
    const sz = SB_Z_TOP + t * sbRun;
    const stepTopY = FLOOR1_Y - t * (FLOOR1_Y - BASEMENT_Y);
    const solidH = Math.max(0.18, stepTopY - BASEMENT_Y);
    // Solid old fieldstone riser block reaching down to BASEMENT_Y (no floating steps!)
    box(sbW - 0.04, solidH, sbStepD + 0.04, sbMidX, BASEMENT_Y + solidH * 0.5, sz, bStoneMat);
    // Thick weathered dark-oak stair tread cap with slight overhang nosing
    box(sbW + 0.04, 0.07, sbStepD + 0.06, sbMidX, stepTopY - 0.035, sz + 0.01, darkWoodMat);
  }

  // Authentic Old Fieldstone Masonry Side Walls enclosing the basement staircase + heavy timber posts & rails
  const bRailLen = Math.hypot(sbRun, FLOOR1_Y - BASEMENT_Y);
  const bRailPitch = Math.atan2(FLOOR1_Y - BASEMENT_Y, sbRun);
  const stairWallH = FLOOR1_Y - BASEMENT_Y;
  for (const side of [-1, 1]) {
    const wallX = side < 0 ? SB_X_MIN - 0.22 : SB_X_MAX + 0.22;
    const railX = side < 0 ? SB_X_MIN + 0.04 : SB_X_MAX - 0.04;

    // Thick rough-cut old fieldstone cheek wall from basement floor up to ground floor ceiling
    box(0.36, stairWallH, sbRun + 0.5, wallX, BASEMENT_Y + stairWallH * 0.5, (SB_Z_TOP + SB_Z_BOT) * 0.5, bStoneMat);

    // Heavy aged timber vertical support posts along the stone stairwell wall
    for (const pz of [SB_Z_TOP + 0.15, (SB_Z_TOP + SB_Z_BOT) * 0.5, SB_Z_BOT + 0.05]) {
      box(0.16, stairWallH, 0.16, railX + side * 0.06, BASEMENT_Y + stairWallH * 0.5, pz, darkWoodMat);
    }

    // Sloped timber stringer beam & rustic wooden handrail mounted to the stone wall
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, bRailLen), darkWoodMat);
    stringer.position.set(railX, (FLOOR1_Y + BASEMENT_Y) * 0.5 - 0.05, (SB_Z_TOP + SB_Z_BOT) * 0.5);
    stringer.rotation.x = bRailPitch;
    root.add(stringer);

    const bRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, bRailLen), wainscotMat);
    bRail.position.set(railX, (FLOOR1_Y + BASEMENT_Y) * 0.5 + 0.88, (SB_Z_TOP + SB_Z_BOT) * 0.5);
    bRail.rotation.x = bRailPitch;
    root.add(bRail);

    // Clean stone-wall collider pushed outside the stair treads so player never snags!
    addLocalCollider(wallX, (SB_Z_TOP + SB_Z_BOT) * 0.5, 0.16, sbRun * 0.5 + 0.15, {
      minY: BASEMENT_Y - 0.6,
      maxY: FLOOR1_Y - 0.25,
    });
  }

  // Rustic old fieldstone archway header & timber lintel at the bottom of the stairs opening into the cellar!
  box(sbW + 0.8, 0.24, 0.36, sbMidX, BASEMENT_Y + 2.55, SB_Z_BOT + 0.12, darkWoodMat);
  for (let a = 0; a < 7; a++) {
    const ang = Math.PI * (0.12 + (a / 6) * 0.76);
    const ax = sbMidX - Math.cos(ang) * (sbW * 0.48);
    const ay = BASEMENT_Y + 2.38 + Math.sin(ang) * 0.32;
    const stoneKey = box(0.26, 0.28, 0.42, ax, ay, SB_Z_BOT + 0.14, bStoneMat);
    stoneKey.rotation.z = ang - Math.PI * 0.5;
  }

  // Warm vintage cellar wall lantern lighting the old stone staircase
  const stairLanternX = SB_X_MIN + 0.06;
  const stairLanternY = (FLOOR1_Y + BASEMENT_Y) * 0.5 + 1.35;
  const stairLanternZ = (SB_Z_TOP + SB_Z_BOT) * 0.5;
  box(0.08, 0.24, 0.14, stairLanternX - 0.02, stairLanternY, stairLanternZ, ironMat, false, false);
  box(0.14, 0.2, 0.14, stairLanternX + 0.08, stairLanternY - 0.02, stairLanternZ, warmLampMat, false, false);
  const stairLanternLight = new THREE.PointLight(0xffb866, 10, 11, 1.6);
  stairLanternLight.position.set(stairLanternX + 0.35, stairLanternY, stairLanternZ);
  root.add(stairLanternLight);

  // True Sloped Triangular Spandrel Side Walls under Grand Staircase S1 (exact diagonal match to stairs!)
  const bDoorH = 1.98;
  const bDoorW = 1.24;
  const s1Run = S1_Z_BOT - S1_Z_TOP; // 5.8m
  const buildSlopedSpandrelWall = (xPos, withDoorCutout = false) => {
    // 2D shape in local (u = z - S1_Z_TOP ∈ [0, s1Run], v = y - FLOOR1_Y ∈ [0, STORY_H])
    // Diagonal slope runs from (u = 0, v = STORY_H) down to (u = s1Run, v = 0)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    if (withDoorCutout) {
      const u1 = -4.96 - S1_Z_TOP; // 0.64
      const u2 = -3.72 - S1_Z_TOP; // 1.88
      shape.lineTo(u1, 0);
      shape.lineTo(u1, bDoorH);
      shape.lineTo(u2, bDoorH);
      shape.lineTo(u2, 0);
    }
    shape.lineTo(s1Run, 0);
    shape.lineTo(0, STORY_H);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
    // Map shape X (u) -> +Z, shape Y (v) -> +Y, depth -> X centered at xPos
    geo.rotateY(-Math.PI * 0.5);
    geo.translate(xPos + 0.07, FLOOR1_Y, S1_Z_TOP);
    const mesh = new THREE.Mesh(geo, wainscotMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  buildSlopedSpandrelWall(S1_X_MAX, true);  // East side under S1 with Basement Door cutout!
  buildSlopedSpandrelWall(S1_X_MIN, false); // West side under S1 solid sloped wall!

  // Small door frame trim around Basement Door
  box(0.18, 0.08, bDoorW + 0.16, S1_X_MAX, FLOOR1_Y + bDoorH + 0.04, -4.34, trimMat);
  box(0.18, bDoorH, 0.08, S1_X_MAX, FLOOR1_Y + bDoorH * 0.5, -4.96, trimMat);
  box(0.18, bDoorH, 0.08, S1_X_MAX, FLOOR1_Y + bDoorH * 0.5, -3.72, trimMat);

  // Clean colliders for sloped side walls & rear north enclosure under S1 (strictly above FLOOR1_Y so zero stair snag!)
  addLocalCollider(S1_X_MAX, -5.32, 0.12, 0.24, { minY: FLOOR1_Y - 0.12, maxY: FLOOR2_Y + 1.6 });
  addLocalCollider(S1_X_MAX, -1.65, 0.12, 1.82, { minY: FLOOR1_Y - 0.12, maxY: FLOOR2_Y + 1.6 });
  addLocalCollider(S1_X_MIN, (S1_Z_TOP + S1_Z_BOT) * 0.5, 0.14, s1Run * 0.5, { minY: FLOOR1_Y - 0.12, maxY: FLOOR2_Y + 1.6 });
  box(S1_X_MAX - S1_X_MIN, STORY_H, 0.14, (S1_X_MIN + S1_X_MAX) * 0.5, FLOOR1_Y + STORY_H * 0.5, S1_Z_TOP, wainscotMat);
  addLocalCollider((S1_X_MIN + S1_X_MAX) * 0.5, S1_Z_TOP, (S1_X_MAX - S1_X_MIN) * 0.5, 0.14, F1_COL);

  const basementDoor = makeInteractiveDoor({
    id: 'colony_basement_door',
    label: 'Basement Door',
    hingeX: S1_X_MAX,
    hingeZ: -4.96,
    floorY: FLOOR1_Y,
    doorW: bDoorW,
    doorH: bDoorH,
    axis: 'x',
    maxAngle: -1.52, // Swings outward into the hallway for easy access down the stairs!
    doorMat: darkWoodMat,
    withGlass: false,
    colOpts: F1_COL,
  });

  // Iconic Rounded Stone Archway in Center North Basement Wall (x = 0.0, z = -6.2)
  box(1.5, 2.35, 0.6, 0.0, BASEMENT_Y + 1.18, -6.48, darkWoodMat, false, true); // Dark wooden door alcove
  for (let a = 0; a < 11; a++) {
    const ang = Math.PI * (0.08 + (a / 10) * 0.84);
    const ax = -Math.cos(ang) * 0.95;
    const ay = BASEMENT_Y + 1.85 + Math.sin(ang) * 0.72;
    const voussoir = box(0.24, 0.34, 0.46, ax, ay, -6.28, bStoneMat);
    voussoir.rotation.z = ang - Math.PI * 0.5;
  }
  // High deep-set cellar daylight window on upper-left stone wall
  box(1.25, 0.72, 0.25, 4.6, BASEMENT_Y + 2.75, -6.32, warmLampMat, false, false);
  box(1.38, 0.1, 0.36, 4.6, BASEMENT_Y + 2.36, -6.26, darkWoodMat, false, false);

  // Jade's Scarred Drop-Leaf Wooden Artifact Table (x = 2.8, z = 0.9) + Red Toolbox, Board Games & Props
  const tabX = 2.8;
  const tabZ = 0.9;
  box(2.15, 0.09, 1.35, tabX, BASEMENT_Y + 0.76, tabZ, wainscotMat);
  for (const [lx, lz] of [[-0.88, -0.52], [0.88, -0.52], [-0.88, 0.52], [0.88, 0.52]]) {
    box(0.09, 0.74, 0.09, tabX + lx, BASEMENT_Y + 0.37, tabZ + lz, darkWoodMat);
  }
  addLocalCollider(tabX, tabZ, 1.12, 0.72, { ...B_COL, surfTopY: BASEMENT_Y + 0.81 });
  // Sittable Basement Yellow Vinyl Chair beside Jade's Table (never sit inside cluttered tabletop props!)
  const bTabSeatW = toWorld(tabX + 1.45, tabZ + 0.85);
  const bTabExitW = toWorld(tabX + 1.45, tabZ - 0.1);
  const bTabSeat = {
    id: 'colony_basement_chair_seat',
    label: 'Basement Chair',
    eyePos: new THREE.Vector3(bTabSeatW.x, baseY + BASEMENT_Y + 1.24, bTabSeatW.z),
    exitPos: new THREE.Vector3(bTabExitW.x, baseY + BASEMENT_Y, bTabExitW.z),
    forwardYaw: rotY + Math.PI * 0.25,
  };
  doors.push({
    id: 'colony_sit_basement_table',
    label: 'Basement Chair',
    isVehicleSeat: true,
    maxRange: 1.55,
    isOpen: false,
    chime: false,
    worldPos: new THREE.Vector3(bTabSeatW.x, baseY + BASEMENT_Y + 0.75, bTabSeatW.z),
    getPromptText(ctrl) {
      return ctrl?.seatedVehicle?.currentSeat === bTabSeat ? 'Stand Up from Chair' : 'Sit in Basement Chair';
    },
    toggle(ctrlArg) {
      const ctrl = ctrlArg || window.__FROM_WORLD__?.controller;
      if (!ctrl?.enterSeat) return false;
      if (ctrl.seatedVehicle?.currentSeat === bTabSeat) {
        ctrl.exitSeat();
        return false;
      }
      ctrl.enterSeat({ seats: [bTabSeat], seatIndex: 0, currentSeat: bTabSeat });
      return true;
    },
    update() {},
  });
  // Props on Jade's table: stacked board games (Veggie District), Red Metal Toolbox, View-Master box, Iron Kettle
  box(0.56, 0.07, 0.34, tabX + 0.52, BASEMENT_Y + 0.84, tabZ + 0.18, ceramicMat, false, false);
  box(0.46, 0.07, 0.3, tabX + 0.52, BASEMENT_Y + 0.91, tabZ + 0.18, sofaMat, false, false);
  box(0.44, 0.18, 0.24, tabX + 0.52, BASEMENT_Y + 1.03, tabZ + 0.18, redAccentMat, false, false); // Red toolbox!
  box(0.24, 0.16, 0.2, tabX - 0.45, BASEMENT_Y + 0.89, tabZ + 0.32, redAccentMat, false, false); // View-Master 3D box
  const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), ironMat);
  kettle.position.set(tabX - 0.72, BASEMENT_Y + 0.93, tabZ - 0.18);
  root.add(kettle);
  // Bright Yellow Vintage Vinyl Chair beside table (Image 2 & 3 foreground!)
  const yellowVinylMat = new THREE.MeshStandardMaterial({ color: 0xc9a51e, roughness: 0.45 });
  box(0.48, 0.07, 0.48, tabX + 1.45, BASEMENT_Y + 0.46, tabZ + 0.85, yellowVinylMat);
  box(0.46, 0.32, 0.07, tabX + 1.45, BASEMENT_Y + 0.76, tabZ + 1.06, yellowVinylMat);
  for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
    box(0.035, 0.45, 0.035, tabX + 1.45 + lx, BASEMENT_Y + 0.225, tabZ + 0.85 + lz, ironMat, false, false);
  }
  addLocalCollider(tabX + 1.45, tabZ + 0.85, 0.3, 0.3, B_COL);

  // Metal Saddle Rack + Hanging Leather Saddle (beside stone arch, clear of basement stairs!)
  box(0.75, 1.35, 0.55, -1.35, BASEMENT_Y + 0.68, -4.6, ironMat);
  box(0.58, 0.44, 0.46, -1.35, BASEMENT_Y + 1.28, -4.6, wainscotMat); // Leather saddle
  addLocalCollider(-1.35, -4.6, 0.42, 0.32, B_COL);

  // Vintage Balance Medical Scale + Cardboard Storage Boxes (moved clear of stair landing!)
  box(0.42, 1.65, 0.42, -6.2, BASEMENT_Y + 0.82, -4.4, ceramicMat);
  addLocalCollider(-6.2, -4.4, 0.28, 0.28, B_COL);
  for (const [bx, bz, bw, bh, bd] of [
    [-6.8, 2.2, 0.62, 0.46, 0.52],
    [-7.6, 2.9, 0.54, 0.42, 0.48],
    [-5.8, 3.4, 0.58, 0.44, 0.54],
    [6.8, -4.4, 0.72, 0.56, 0.62],
  ]) {
    box(bw, bh, bd, bx, BASEMENT_Y + bh * 0.5, bz, crateMat);
    addLocalCollider(bx, bz, bw * 0.52, bd * 0.52, B_COL);
  }
  // Vintage Apothecary Cubby Cabinet (East stone wall) + Electric Organ Console (West wall)
  box(0.65, 2.0, 2.8, 10.1, BASEMENT_Y + 1.0, -0.6, darkWoodMat);
  addLocalCollider(10.1, -0.6, 0.38, 1.42, B_COL);
  box(0.62, 0.92, 1.65, -10.1, BASEMENT_Y + 0.46, 1.8, darkWoodMat);
  box(0.28, 0.06, 1.45, -9.82, BASEMENT_Y + 0.86, 1.8, ceramicMat, false, false); // Organ keys
  addLocalCollider(-10.1, 1.8, 0.36, 0.86, B_COL);

  const basementLight1 = new THREE.PointLight(0xffcb80, 12, 18, 1.5);
  basementLight1.position.set(1.5, BASEMENT_Y + 2.85, 0.5);
  root.add(basementLight1);
  const basementLight2 = new THREE.PointLight(0xffbd72, 10, 16, 1.5);
  basementLight2.position.set(-4.5, BASEMENT_Y + 2.85, -2.5);
  root.add(basementLight2);

  // Front & East Wrap-Around Porches with deep stone foundation skirts seated firmly into Colony Hill (zero floating!)
  box(19.0, 0.26, 4.1, 3.6, FLOOR1_Y - 0.13, 8.75, porchFloorMat);
  box(19.0, 1.15, 3.9, 3.6, FLOOR1_Y - 0.82, 8.7, trimMat);
  box(19.1, 5.2, 3.95, 3.6, -3.55, 8.7, bStoneMat); // Deep hillside stone skirt under front porch!
  box(2.5, 0.26, 9.0, 11.95, FLOOR1_Y - 0.13, 2.3, porchFloorMat);
  box(2.4, 1.15, 8.8, 11.95, FLOOR1_Y - 0.82, 2.3, trimMat);
  box(2.45, 5.2, 8.85, 11.95, -3.55, 2.3, bStoneMat); // Deep hillside stone skirt under east porch!

  for (let s = 0; s < 4; s++) {
    const stepTop = 0.22 + s * 0.21;
    const stepH = stepTop + 2.4;
    box(3.5, stepH, 0.52, -3.4, stepTop - stepH * 0.5, 12.15 - s * 0.48, porchFloorMat);
  }
  box(0.36, 3.4, 2.15, -5.25, -0.82, 11.4, trimMat);
  box(0.36, 3.4, 2.15, -1.55, -0.82, 11.4, trimMat);

  // Porch Roof / Walkable Floor-2 Roof Terrace Deck
  box(19.2, 0.24, 4.25, 3.6, FLOOR2_Y - 0.12, 8.8, roofDeckMat);
  box(19.4, 0.18, 4.45, 3.6, FLOOR2_Y - 0.25, 8.8, trimMat);
  box(2.6, 0.24, 9.2, 11.95, FLOOR2_Y - 0.12, 2.25, roofDeckMat);
  box(2.8, 0.18, 9.4, 11.95, FLOOR2_Y - 0.25, 2.25, trimMat);

  const frontColXs = [-5.4, -1.4, 2.6, 6.6, 10.6, 12.9];
  for (let i = 0; i < frontColXs.length; i++) {
    const cx = frontColXs[i];
    box(0.48, 0.94, 0.48, cx, FLOOR1_Y + 0.47, 10.45, trimMat);
    box(0.54, 0.1, 0.54, cx, FLOOR1_Y + 0.95, 10.45, trimMat);
    for (const ox of [-0.11, 0.11]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 2.55, 8), trimMat);
      col.position.set(cx + ox, FLOOR1_Y + 2.22, 10.45);
      col.castShadow = true;
      root.add(col);
    }
    box(0.46, 0.14, 0.42, cx, FLOOR2_Y - 0.35, 10.45, trimMat);
    if (i < frontColXs.length - 1) {
      const nextX = frontColXs[i + 1];
      const span = nextX - cx - 0.36;
      const midX = (cx + nextX) * 0.5;
      const arch = createPorchArchMesh(span, 1.05, 0.18, trimMat);
      arch.position.set(midX, FLOOR2_Y - 0.34, 10.45);
      root.add(arch);
    }
  }
  const eastColZs = [10.45, 6.4, 2.2, -2.0];
  for (let i = 0; i < eastColZs.length; i++) {
    const ez = eastColZs[i];
    if (i > 0) {
      box(0.48, 0.94, 0.48, 12.9, FLOOR1_Y + 0.47, ez, trimMat);
      for (const oz of [-0.11, 0.11]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 2.55, 8), trimMat);
        col.position.set(12.9, FLOOR1_Y + 2.22, ez + oz);
        root.add(col);
      }
    }
    if (i < eastColZs.length - 1) {
      const nextZ = eastColZs[i + 1];
      const span = ez - nextZ - 0.36;
      const midZ = (ez + nextZ) * 0.5;
      const arch = createPorchArchMesh(span, 1.05, 0.18, trimMat);
      arch.rotation.y = Math.PI * 0.5;
      arch.position.set(12.9, FLOOR2_Y - 0.34, midZ);
      root.add(arch);
    }
  }

  // Iconic Barber Pole
  const bpGroup = new THREE.Group();
  bpGroup.position.set(-1.4, FLOOR1_Y + 1.85, 10.68);
  bpGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.58, 10), trimMat));
  for (let s = 0; s < 3; s++) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.094, 0.094, 0.08, 10),
      s % 2 === 0 ? redAccentMat : blueAccentMat
    );
    band.position.y = -0.16 + s * 0.16;
    bpGroup.add(band);
  }
  for (const by of [-0.32, 0.32]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), ironMat);
    cap.position.y = by;
    bpGroup.add(cap);
  }
  root.add(bpGroup);

  // Porch Railings & Cozy Porch Furnishings
  box(14.3, 0.09, 0.14, 5.75, FLOOR1_Y + 0.92, 10.45, trimMat);
  box(14.3, 0.24, 0.16, 5.75, FLOOR1_Y + 0.14, 10.45, trimMat);
  for (let rx = -1.1; rx <= 12.7; rx += 0.36) {
    box(0.045, 0.68, 0.045, rx, FLOOR1_Y + 0.56, 10.45, trimMat, false, false);
  }
  addLocalCollider(5.75, 10.45, 7.15, 0.18, F1_COL);

  box(0.14, 0.09, 12.5, 12.9, FLOOR1_Y + 0.92, 4.2, trimMat);
  for (let rz = -1.8; rz <= 10.2; rz += 0.38) {
    box(0.045, 0.68, 0.045, 12.9, FLOOR1_Y + 0.56, rz, trimMat, false, false);
  }
  addLocalCollider(12.9, 4.2, 0.18, 6.3, F1_COL);
  box(2.2, 0.92, 0.14, 11.9, FLOOR1_Y + 0.46, -2.0, trimMat);
  addLocalCollider(11.9, -2.0, 1.15, 0.18, F1_COL);

  // Porch chairs, side tables & potted ferns
  box(1.5, 0.02, 0.85, -3.4, FLOOR1_Y + 0.01, 7.6, crateMat, false, true); // Welcome mat
  addArmchair(2.6, FLOOR1_Y, 8.2, 0.15, darkWoodMat, F1_COL);
  addRoundSideTable(4.1, FLOOR1_Y, 8.3, false, F1_COL);
  addArmchair(5.6, FLOOR1_Y, 8.2, -0.2, darkWoodMat, F1_COL);
  addPottedPlant(11.9, FLOOR1_Y, 9.6, 1.0);
  addPottedPlant(11.9, FLOOR1_Y, -1.2, 0.9);
  addArmchair(11.8, FLOOR1_Y, 3.2, -Math.PI * 0.5, darkWoodMat, F1_COL);

  // Climbing Ivy, Hanging Ferns & Coach Lanterns
  for (const [vx, vy, vz, vw, vh] of [
    [-1.4, FLOOR1_Y + 2.0, 10.56, 0.52, 3.2],
    [-2.5, FLOOR2_Y - 0.52, 10.56, 1.8, 0.42],
    [-4.3, FLOOR2_Y - 0.62, 10.56, 1.2, 0.38],
    [0.1, FLOOR2_Y - 0.52, 10.56, 1.4, 0.36],
    [10.6, FLOOR1_Y + 1.45, 10.56, 0.58, 2.25],
    [6.6, FLOOR1_Y + 0.85, 10.56, 0.42, 1.2],
  ]) {
    box(vw, vh, 0.16, vx, vy, vz, ivyMat, false, false);
  }
  for (const fx of [0.6, 4.6, 8.6]) {
    box(0.02, 0.48, 0.02, fx, FLOOR2_Y - 0.64, 10.45, ironMat, false, false);
    const pot = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.3, 8), ivyMat);
    pot.position.set(fx, FLOOR2_Y - 0.96, 10.45);
    root.add(pot);
  }
  const addCoachLantern = (lx, ly, lz) => {
    box(0.18, 0.34, 0.18, lx, ly, lz, ironMat, false, false);
    box(0.12, 0.2, 0.12, lx, ly - 0.02, lz, warmLampMat, false, false);
  };
  addCoachLantern(-4.55, FLOOR1_Y + 2.05, 7.0);
  addCoachLantern(-2.25, FLOOR1_Y + 2.05, 7.0);
  addCoachLantern(11.2, FLOOR1_Y + 2.05, 4.2);
  addCoachLantern(11.2, FLOOR1_Y + 2.05, 1.0);

  // Floor-2 Porch Roof Terrace Safety Railings
  box(18.7, 0.07, 0.08, 3.65, FLOOR2_Y + 0.86, 10.5, ironMat);
  for (let rx = -5.4; rx <= 12.8; rx += 0.65) {
    box(0.035, 0.84, 0.035, rx, FLOOR2_Y + 0.42, 10.5, ironMat, false, false);
  }
  addLocalCollider(3.65, 10.5, 9.35, 0.18, F2_COL);
  box(0.08, 0.07, 12.6, 12.95, FLOOR2_Y + 0.86, 4.2, ironMat);
  for (let rz = -1.9; rz <= 10.3; rz += 0.65) {
    box(0.035, 0.84, 0.035, 12.95, FLOOR2_Y + 0.42, rz, ironMat, false, false);
  }
  addLocalCollider(12.95, 4.2, 0.18, 6.35, F2_COL);
  box(0.08, 0.86, 3.8, -5.65, FLOOR2_Y + 0.43, 8.6, ironMat);
  addLocalCollider(-5.65, 8.6, 0.18, 1.9, F2_COL);
  box(2.3, 0.86, 0.08, 11.85, FLOOR2_Y + 0.43, -2.05, ironMat);
  addLocalCollider(11.85, -2.05, 1.15, 0.18, F2_COL);

  // =========================================================================
  // 3. ZERO-GAP PARAMETRIC EXTERIOR WALLS + GLITCH-FREE INTERACTIVE CURTAINS
  // =========================================================================
  const wallT = 0.28;

  const addExteriorSegment = (x, y, z, w, h, d, axis = 'z', colOpts = F1_COL, extMat = sidingMat, intMat = hallWallMat) => {
    box(w, h, d, x, y, z, extMat);
    if (axis === 'z') {
      const innerZ = z > 0 ? z - d * 0.5 - 0.025 : z + d * 0.5 + 0.025;
      box(w, h, 0.05, x, y, innerZ, intMat, false, true);
    } else {
      const innerX = x > 0 ? x - w * 0.5 - 0.025 : x + w * 0.5 + 0.025;
      box(0.05, h, d, innerX, y, z, intMat, false, true);
    }
    if (colOpts) {
      addLocalCollider(x, z, w * 0.5, d * 0.5, colOpts);
    }
  };

  const addWindowFrame = (cx, floorY, cz, winW, winH, axis = 'z', sillH = 0.96) => {
    const wy = floorY + sillH + winH * 0.5;
    glassMat.side = THREE.DoubleSide;
    if (axis === 'z') {
      const outDir = cz >= 0 ? 1 : -1;
      box(winW + 0.22, 0.11, wallT + 0.16, cx, floorY + sillH, cz + outDir * 0.02, trimMat);
      box(winW + 0.26, 0.14, wallT + 0.18, cx, floorY + sillH + winH, cz + outDir * 0.02, trimMat);
      box(0.1, winH + 0.1, wallT + 0.1, cx - winW * 0.5, wy, cz, trimMat);
      box(0.1, winH + 0.1, wallT + 0.1, cx + winW * 0.5, wy, cz, trimMat);
      box(winW, 0.045, 0.07, cx, wy, cz, trimMat, false, false);
      box(0.045, winH, 0.07, cx, wy, cz, trimMat, false, false);
      // Dark Victorian exterior decorative shutters flanking each window (crisp front & back!)
      for (const sx of [-1, 1]) {
        box(0.34, winH + 0.04, 0.05, cx + sx * (winW * 0.5 + 0.22), wy, cz + outDir * (wallT * 0.5 + 0.04), darkWoodMat, false, false);
      }
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.06, winH - 0.06), glassMat);
      pane.position.set(cx, wy, cz);
      root.add(pane);
    } else {
      const outDir = cx >= 0 ? 1 : -1;
      box(wallT + 0.16, 0.11, winW + 0.22, cx + outDir * 0.02, floorY + sillH, cz, trimMat);
      box(wallT + 0.18, 0.14, winW + 0.26, cx + outDir * 0.02, floorY + sillH + winH, cz, trimMat);
      box(wallT + 0.1, winH + 0.1, 0.1, cx, wy, cz - winW * 0.5, trimMat);
      box(wallT + 0.1, winH + 0.1, 0.1, cx, wy, cz + winW * 0.5, trimMat);
      box(0.07, 0.045, winW, cx, wy, cz, trimMat, false, false);
      box(0.07, winH, 0.045, cx, wy, cz, trimMat, false, false);
      for (const sz of [-1, 1]) {
        box(0.05, winH + 0.04, 0.34, cx + outDir * (wallT * 0.5 + 0.04), wy, cz + sz * (winW * 0.5 + 0.22), darkWoodMat, false, false);
      }
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.06, winH - 0.06), glassMat);
      pane.rotation.y = Math.PI * 0.5;
      pane.position.set(cx, wy, cz);
      root.add(pane);
    }
  };

  const buildPiercedExteriorWall = ({
    axis,
    fixedCoord,
    start,
    end,
    floorY,
    storyH = STORY_H,
    openings,
    colOpts,
    extMat = sidingMat,
    intMat = hallWallMat,
    curtainMat = curtainF1Mat,
  }) => {
    let cursor = start;
    for (const op of openings) {
      const opStart = op.c - op.w * 0.5;
      const opEnd = op.c + op.w * 0.5;
      if (opStart - cursor > 0.02) {
        const len = opStart - cursor;
        const mid = (cursor + opStart) * 0.5;
        if (axis === 'z') {
          addExteriorSegment(mid, floorY + storyH * 0.5, fixedCoord, len, storyH, wallT, 'z', colOpts, extMat, intMat);
        } else {
          addExteriorSegment(fixedCoord, floorY + storyH * 0.5, mid, wallT, storyH, len, 'x', colOpts, extMat, intMat);
        }
      }
      if (op.type === 'window') {
        const sillH = op.sillH ?? 0.96;
        const winH = op.h ?? 2.0;
        const headH = storyH - (sillH + winH);
        const wx = axis === 'z' ? op.c : fixedCoord;
        const wz = axis === 'z' ? fixedCoord : op.c;
        if (axis === 'z') {
          addExteriorSegment(op.c, floorY + sillH * 0.5, fixedCoord, op.w, sillH, wallT, 'z', colOpts, extMat, intMat);
          if (headH > 0.02) {
            addExteriorSegment(op.c, floorY + sillH + winH + headH * 0.5, fixedCoord, op.w, headH, wallT, 'z', null, extMat, intMat);
          }
          addWindowFrame(op.c, floorY, fixedCoord, op.w, winH, 'z', sillH);
        } else {
          addExteriorSegment(fixedCoord, floorY + sillH * 0.5, op.c, wallT, sillH, op.w, 'x', colOpts, extMat, intMat);
          if (headH > 0.02) {
            addExteriorSegment(fixedCoord, floorY + sillH + winH + headH * 0.5, op.c, wallT, headH, op.w, 'x', null, extMat, intMat);
          }
          addWindowFrame(fixedCoord, floorY, op.c, op.w, winH, 'x', sillH);
        }
        addInteractiveCurtain({
          cx: wx,
          floorY,
          cz: wz,
          winW: op.w,
          winH,
          axis,
          sillH,
          wallCoord: fixedCoord,
          curtainMat,
          label: op.label || 'Window Curtains',
        });
      } else if (op.type === 'door') {
        const doorH = op.h ?? 2.48;
        const headH = storyH - doorH;
        if (axis === 'z') {
          addExteriorSegment(op.c, floorY + doorH + headH * 0.5, fixedCoord, op.w, headH, wallT, 'z', null, extMat, intMat);
          box(op.w + 0.16, 0.1, wallT + 0.1, op.c, floorY + doorH, fixedCoord, trimMat);
          box(0.1, doorH + 0.04, wallT + 0.1, opStart, floorY + doorH * 0.5, fixedCoord, trimMat);
          box(0.1, doorH + 0.04, wallT + 0.1, opEnd, floorY + doorH * 0.5, fixedCoord, trimMat);
        } else {
          addExteriorSegment(fixedCoord, floorY + doorH + headH * 0.5, op.c, wallT, headH, op.w, 'x', null, extMat, intMat);
          box(wallT + 0.1, 0.1, op.w + 0.16, fixedCoord, floorY + doorH, op.c, trimMat);
          box(wallT + 0.1, doorH + 0.04, 0.1, fixedCoord, floorY + doorH * 0.5, opStart, trimMat);
          box(wallT + 0.1, doorH + 0.04, 0.1, fixedCoord, floorY + doorH * 0.5, opEnd, trimMat);
        }
      } else if (op.type === 'bay') {
        const bayH = op.h ?? 3.12;
        const headH = storyH - bayH;
        if (axis === 'z' && headH > 0.02) {
          addExteriorSegment(op.c, floorY + bayH + headH * 0.5, fixedCoord, op.w, headH, wallT, 'z', null, extMat, intMat);
        }
      }
      cursor = opEnd;
    }
    if (end - cursor > 0.02) {
      const len = end - cursor;
      const mid = (cursor + end) * 0.5;
      if (axis === 'z') {
        addExteriorSegment(mid, floorY + storyH * 0.5, fixedCoord, len, storyH, wallT, 'z', colOpts, extMat, intMat);
      } else {
        addExteriorSegment(fixedCoord, floorY + storyH * 0.5, mid, wallT, storyH, len, 'x', colOpts, extMat, intMat);
      }
    }
  };

  // --- FLOOR 1 EXTERIOR WALLS ---
  buildPiercedExteriorWall({
    axis: 'z',
    fixedCoord: 6.8,
    start: -11.0,
    end: 11.0,
    floorY: FLOOR1_Y,
    colOpts: F1_COL,
    curtainMat: curtainF1Mat,
    openings: [
      { type: 'bay', c: -8.6, w: 3.2, h: 3.12 },
      { type: 'door', c: -3.4, w: 1.5, h: 2.5 },
      { type: 'window', c: 0.6, w: 1.5, h: 2.0, sillH: 0.96, label: 'Parlor Curtains' },
      { type: 'window', c: 4.6, w: 1.5, h: 2.0, sillH: 0.96, label: 'Parlor Curtains' },
      { type: 'window', c: 8.6, w: 1.5, h: 2.0, sillH: 0.96, label: 'Parlor Curtains' },
    ],
  });
  for (const sx of [-4.4, -2.4]) {
    box(0.42, 2.5, 0.14, sx, FLOOR1_Y + 1.25, 6.92, trimMat);
    box(0.28, 1.55, 0.16, sx, FLOOR1_Y + 1.52, 6.92, glassMat, false, false);
  }

  // Ground-Floor Projecting Bay Window w/ Copper Roof + Interactive Bay Curtains
  box(3.4, 0.2, 1.5, -8.6, FLOOR1_Y - 0.1, 7.5, floorWoodMat);
  box(3.65, 0.16, 1.75, -8.6, FLOOR1_Y + 3.12, 7.55, trimMat);
  const bayRoof = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.05, 0.45, 4), copperRoofMat);
  bayRoof.rotation.y = Math.PI * 0.25;
  bayRoof.scale.set(1.25, 1.0, 0.62);
  bayRoof.position.set(-8.6, FLOOR1_Y + 3.42, 7.55);
  bayRoof.castShadow = true;
  root.add(bayRoof);
  box(3.2, 0.08, 1.4, -8.6, FLOOR1_Y + 3.04, 7.5, ceilingMat, false, true);
  box(3.4, 0.96, 0.2, -8.6, FLOOR1_Y + 0.48, 8.2, trimMat);
  box(3.4, 0.22, 0.2, -8.6, FLOOR1_Y + 2.98, 8.2, trimMat);
  box(0.4, 2.0, 0.2, -10.0, FLOOR1_Y + 1.94, 8.2, trimMat);
  box(0.4, 2.0, 0.2, -7.2, FLOOR1_Y + 1.94, 8.2, trimMat);
  addWindowFrame(-8.6, FLOOR1_Y, 8.2, 2.4, 1.92, 'z', 0.96);
  addInteractiveCurtain({
    cx: -8.6,
    floorY: FLOOR1_Y,
    cz: 8.2,
    winW: 2.4,
    winH: 1.92,
    axis: 'z',
    sillH: 0.96,
    wallCoord: 8.2,
    curtainMat: curtainF1Mat,
    label: 'Bay Window Curtains',
  });
  box(0.2, 3.1, 1.45, -10.2, FLOOR1_Y + 1.55, 7.5, trimMat);
  box(0.2, 3.1, 1.45, -7.0, FLOOR1_Y + 1.55, 7.5, trimMat);
  addLocalCollider(-8.6, 8.2, 1.7, 0.18, F1_COL);
  addLocalCollider(-10.2, 7.5, 0.18, 0.72, F1_COL);
  addLocalCollider(-7.0, 7.5, 0.18, 0.72, F1_COL);

  buildPiercedExteriorWall({
    axis: 'z',
    fixedCoord: -6.8,
    start: -11.0,
    end: 11.0,
    floorY: FLOOR1_Y,
    colOpts: F1_COL,
    curtainMat: curtainF1Mat,
    openings: [
      { type: 'window', c: -7.8, w: 1.6, h: 1.95, sillH: 0.96, label: 'Dining Hall Curtains' },
      { type: 'window', c: 1.5, w: 1.8, h: 1.95, sillH: 0.96, label: 'Hall Curtains' },
      { type: 'window', c: 7.2, w: 1.8, h: 1.95, sillH: 0.96, label: 'Parlor Curtains' },
    ],
  });
  buildPiercedExteriorWall({
    axis: 'x',
    fixedCoord: -11.0,
    start: -6.8,
    end: 6.8,
    floorY: FLOOR1_Y,
    colOpts: F1_COL,
    curtainMat: curtainF1Mat,
    openings: [
      { type: 'window', c: -2.8, w: 1.6, h: 1.95, sillH: 0.96, label: 'Dining Curtains' },
      { type: 'window', c: 2.6, w: 1.6, h: 1.95, sillH: 0.96, label: 'West Hall Curtains' },
    ],
  });
  buildPiercedExteriorWall({
    axis: 'x',
    fixedCoord: 11.0,
    start: -6.8,
    end: 6.8,
    floorY: FLOOR1_Y,
    colOpts: F1_COL,
    curtainMat: curtainF1Mat,
    openings: [
      { type: 'window', c: -4.2, w: 1.5, h: 1.95, sillH: 0.96, label: 'Fireside Curtains' },
      { type: 'window', c: 4.2, w: 1.5, h: 1.95, sillH: 0.96, label: 'Fireside Curtains' },
    ],
  });

  // --- FLOOR 2 EXTERIOR WALLS ---
  buildPiercedExteriorWall({
    axis: 'z',
    fixedCoord: 6.8,
    start: -11.0,
    end: 11.0,
    floorY: FLOOR2_Y,
    colOpts: F2_COL,
    curtainMat: curtainF2Mat,
    openings: [
      { type: 'window', c: -8.9, w: 1.7, h: 2.0, sillH: 0.96, label: 'SW Bedroom Curtains' },
      { type: 'window', c: -3.4, w: 1.85, h: 2.0, sillH: 0.96, label: 'Tower Alcove Curtains' },
      { type: 'window', c: 1.9, w: 1.6, h: 2.0, sillH: 0.96, label: 'South Bedroom Curtains' },
      { type: 'door', c: 7.3, w: 1.42, h: 2.46 },
      { type: 'window', c: 9.4, w: 2.1, h: 2.2, sillH: 0.84, label: 'Moon Suite South Curtains' },
    ],
  });
  box(0.32, STORY_H, 0.36, -5.55, FLOOR2_Y + STORY_H * 0.5, 6.95, trimMat);
  box(0.32, STORY_H, 0.36, -1.25, FLOOR2_Y + STORY_H * 0.5, 6.95, trimMat);

  buildPiercedExteriorWall({
    axis: 'z',
    fixedCoord: -6.8,
    start: -11.0,
    end: 11.0,
    floorY: FLOOR2_Y,
    colOpts: F2_COL,
    curtainMat: curtainF2Mat,
    openings: [
      { type: 'window', c: -8.9, w: 1.7, h: 2.0, sillH: 0.96, label: 'NW Bedroom Curtains' },
      { type: 'window', c: -3.4, w: 1.7, h: 2.0, sillH: 0.96, label: 'Stair Landing Curtains' },
      { type: 'window', c: 2.3, w: 1.7, h: 2.0, sillH: 0.96, label: 'Study Curtains' },
      { type: 'window', c: 7.6, w: 2.2, h: 2.1, sillH: 0.9, label: 'NE Bedroom North Curtains' },
    ],
  });
  buildPiercedExteriorWall({
    axis: 'x',
    fixedCoord: -11.0,
    start: -6.8,
    end: 6.8,
    floorY: FLOOR2_Y,
    colOpts: F2_COL,
    curtainMat: curtainF2Mat,
    openings: [
      { type: 'window', c: -3.6, w: 1.7, h: 2.0, sillH: 0.96, label: 'NW Bedroom West Curtains' },
      { type: 'window', c: 3.2, w: 1.7, h: 2.0, sillH: 0.96, label: 'SW Bedroom West Curtains' },
    ],
  });
  buildPiercedExteriorWall({
    axis: 'x',
    fixedCoord: 11.0,
    start: -6.8,
    end: 6.8,
    floorY: FLOOR2_Y,
    colOpts: F2_COL,
    curtainMat: curtainF2Mat,
    openings: [
      { type: 'window', c: -4.1, w: 3.2, h: 2.2, sillH: 0.84, label: 'NE Bedroom Moon Curtains' },
      { type: 'window', c: -0.05, w: 1.7, h: 2.05, sillH: 0.92, label: 'Corridor Moon Curtains' },
      { type: 'window', c: 4.0, w: 4.2, h: 2.2, sillH: 0.84, label: 'Moon Suite Panoramic Curtains' },
    ],
  });

  // =========================================================================
  // 4. GLITCH-FREE FLOOR 3 MANSARD SHELL (PERIMETER-ONLY EAVES + EXACT SLOPES)
  // =========================================================================
  // FIXED: 4 perimeter-only eave cornice bands around the outside ring (NEVER covers Floor 3 interior or Staircase 2!)
  const eaveOutX = W * 0.5 + 0.6; // 11.6
  const eaveOutZ = D * 0.5 + 0.6; // 7.4
  const eaveRingZ = eaveOutZ - F3_HD; // 1.6m overhang ring on North & South
  const eaveRingX = eaveOutX - F3_HW; // 1.8m overhang ring on West & East
  box(eaveOutX * 2, 0.28, eaveRingZ, 0, FLOOR3_Y + 0.04, F3_HD + eaveRingZ * 0.5, trimMat);
  box(eaveOutX * 2, 0.28, eaveRingZ, 0, FLOOR3_Y + 0.04, -(F3_HD + eaveRingZ * 0.5), trimMat);
  box(eaveRingX, 0.28, F3_HD * 2, -(F3_HW + eaveRingX * 0.5), FLOOR3_Y + 0.04, 0, trimMat);
  box(eaveRingX, 0.28, F3_HD * 2, F3_HW + eaveRingX * 0.5, FLOOR3_Y + 0.04, 0, trimMat);

  // Decorative Victorian cornice brackets under the eaves
  for (let bx = -10.5; bx <= 10.5; bx += 1.9) {
    box(0.18, 0.44, 0.52, bx, FLOOR3_Y - 0.22, 6.98, trimMat, false, false);
    box(0.18, 0.44, 0.52, bx, FLOOR3_Y - 0.22, -6.98, trimMat, false, false);
  }
  for (let bz = -6.0; bz <= 6.0; bz += 2.0) {
    box(0.52, 0.44, 0.18, -11.18, FLOOR3_Y - 0.22, bz, trimMat, false, false);
    box(0.52, 0.44, 0.18, 11.18, FLOOR3_Y - 0.22, bz, trimMat, false, false);
  }

  // Floor 3 Perimeter Walls (all dormers with pullable rose-rust attic curtains)
  buildPiercedExteriorWall({
    axis: 'z',
    fixedCoord: F3_HD,
    start: -F3_HW,
    end: F3_HW,
    floorY: FLOOR3_Y,
    storyH: MANSARD_H,
    colOpts: F3_COL,
    extMat: slateRoofMat,
    intMat: atticWallMat,
    curtainMat: curtainF3Mat,
    openings: [
      { type: 'window', c: -8.2, w: 2.0, h: 2.05, sillH: 0.88, label: "Victor's Dormer Curtains" },
      { type: 'window', c: -3.4, w: 1.9, h: 2.25, sillH: 0.82, label: 'Tower Dormer Curtains' },
      { type: 'window', c: 1.1, w: 1.45, h: 2.05, sillH: 0.88, label: 'Attic Hall Dormer Curtains' },
      { type: 'window', c: 4.8, w: 1.55, h: 2.05, sillH: 0.88, label: 'SE Attic Dormer Curtains' },
      { type: 'window', c: 8.1, w: 1.55, h: 2.05, sillH: 0.88, label: 'SE Attic Corner Curtains' },
    ],
  });
  buildPiercedExteriorWall({
    axis: 'z',
    fixedCoord: -F3_HD,
    start: -F3_HW,
    end: F3_HW,
    floorY: FLOOR3_Y,
    storyH: MANSARD_H,
    colOpts: F3_COL,
    extMat: slateRoofMat,
    intMat: atticWallMat,
    curtainMat: curtainF3Mat,
    openings: [
      { type: 'window', c: -8.2, w: 1.7, h: 2.0, sillH: 0.88, label: "Victor's North Curtains" },
      { type: 'window', c: -3.4, w: 1.7, h: 2.0, sillH: 0.88, label: 'North Attic Curtains' },
      { type: 'window', c: 6.0, w: 2.2, h: 2.05, sillH: 0.88, label: 'Fatima & Ellis North Curtains' },
    ],
  });
  buildPiercedExteriorWall({
    axis: 'x',
    fixedCoord: -F3_HW,
    start: -F3_HD,
    end: F3_HD,
    floorY: FLOOR3_Y,
    storyH: MANSARD_H,
    colOpts: F3_COL,
    extMat: slateRoofMat,
    intMat: atticWallMat,
    curtainMat: curtainF3Mat,
    openings: [
      { type: 'window', c: -2.8, w: 1.7, h: 2.0, sillH: 0.88, label: "Victor's West Curtains" },
      { type: 'window', c: 2.8, w: 1.7, h: 2.0, sillH: 0.88, label: "Victor's SW Curtains" },
    ],
  });
  buildPiercedExteriorWall({
    axis: 'x',
    fixedCoord: F3_HW,
    start: -F3_HD,
    end: F3_HD,
    floorY: FLOOR3_Y,
    storyH: MANSARD_H,
    colOpts: F3_COL,
    extMat: slateRoofMat,
    intMat: atticWallMat,
    curtainMat: curtainF3Mat,
    openings: [
      { type: 'window', c: -3.0, w: 2.4, h: 2.1, sillH: 0.84, label: 'NE Attic Moon Curtains' },
      { type: 'window', c: 3.0, w: 2.4, h: 2.1, sillH: 0.84, label: 'SE Attic Moon Curtains' },
    ],
  });

  // FIXED Exterior Sloped Mansard Skirts: exact geometry stays strictly OUTSIDE F3 walls (zero interior clipping!)
  const slopeRunZ = 0.86; // Top sits at F3_HD + 0.18 = 5.98, bottom sits at 6.84
  const slopeAngleZ = Math.atan2(slopeRunZ, MANSARD_H);
  const slopeLenZ = Math.hypot(slopeRunZ, MANSARD_H);
  const addSlopedSkirtZ = (x1, x2, zBase, sign) => {
    const len = x2 - x1;
    const mx = (x1 + x2) * 0.5;
    const slope = new THREE.Mesh(new THREE.BoxGeometry(len, slopeLenZ, 0.16), slateRoofMat);
    slope.position.set(mx, FLOOR3_Y + MANSARD_H * 0.5, zBase + sign * (0.18 + slopeRunZ * 0.5));
    slope.rotation.x = -sign * slopeAngleZ;
    slope.castShadow = true;
    root.add(slope);
  };

  const slopeRunX = 1.04; // Top sits at F3_HW + 0.18 = 9.98, bottom sits at 11.02
  const slopeAngleX = Math.atan2(slopeRunX, MANSARD_H);
  const slopeLenX = Math.hypot(slopeRunX, MANSARD_H);
  const addSlopedSkirtX = (z1, z2, xBase, sign) => {
    const len = z2 - z1;
    const mz = (z1 + z2) * 0.5;
    const slope = new THREE.Mesh(new THREE.BoxGeometry(0.16, slopeLenX, len), slateRoofMat);
    slope.position.set(xBase + sign * (0.18 + slopeRunX * 0.5), FLOOR3_Y + MANSARD_H * 0.5, mz);
    slope.rotation.z = sign * slopeAngleX;
    slope.castShadow = true;
    root.add(slope);
  };

  for (const [x1, x2] of [[-11.0, -9.25], [-7.15, -4.4], [-2.4, 0.32], [1.88, 3.98], [5.62, 7.28], [8.92, 11.0]]) {
    addSlopedSkirtZ(x1, x2, F3_HD, 1);
  }
  for (const [x1, x2] of [[-11.0, -9.1], [-7.3, -4.3], [-2.5, 4.85], [7.15, 11.0]]) {
    addSlopedSkirtZ(x1, x2, -F3_HD, -1);
  }
  for (const [z1, z2] of [[-6.8, -3.7], [-1.9, 1.9], [3.7, 6.8]]) {
    addSlopedSkirtX(z1, z2, -F3_HW, -1);
  }
  for (const [z1, z2] of [[-6.8, -4.25], [-1.75, 1.75], [4.25, 6.8]]) {
    addSlopedSkirtX(z1, z2, F3_HW, 1);
  }
  // Sealed 4 Mansard Corner Hip Pillars (kept strictly outside F3 interior!)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const hip = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.85, MANSARD_H + 0.08, 4), slateRoofMat);
      hip.rotation.y = Math.PI * 0.25;
      hip.position.set(sx * (F3_HW + 0.65), FLOOR3_Y + MANSARD_H * 0.5, sz * (F3_HD + 0.58));
      root.add(hip);
    }
  }

  // Ornate Exterior Arched Dormer Hoods on BOTH South (Front) & North (Back) Mansard Roofs!
  const addDormerHood = (dx, dw, dh, dz = F3_HD, dir = 1) => {
    const topY = FLOOR3_Y + 0.88 + dh;
    const hoodZ = dz + dir * 0.62;
    box(0.18, dh + 0.22, 0.96, dx - dw * 0.5 - 0.08, FLOOR3_Y + 0.88 + dh * 0.5, hoodZ, trimMat);
    box(0.18, dh + 0.22, 0.96, dx + dw * 0.5 + 0.08, FLOOR3_Y + 0.88 + dh * 0.5, hoodZ, trimMat);
    const archCap = new THREE.Mesh(
      new THREE.CylinderGeometry(dw * 0.54, dw * 0.54, 1.0, 12, 1, false, 0, Math.PI),
      trimMat
    );
    archCap.rotation.z = Math.PI * 0.5;
    archCap.rotation.y = Math.PI * 0.5;
    archCap.position.set(dx, topY - 0.12, hoodZ);
    root.add(archCap);
    box(dw + 0.42, 0.18, 1.12, dx, topY + 0.16, hoodZ + dir * 0.04, slateRoofMat);
  };
  addDormerHood(-8.2, 2.0, 2.05, F3_HD, 1);
  addDormerHood(-3.4, 1.9, 2.25, F3_HD, 1);
  addDormerHood(1.1, 1.45, 2.05, F3_HD, 1);
  addDormerHood(4.8, 1.55, 2.05, F3_HD, 1);
  addDormerHood(8.1, 1.55, 2.05, F3_HD, 1);
  // Matching North (Back) Mansard Dormer Hoods so back attic windows are framed cleanly!
  addDormerHood(-8.2, 1.7, 2.0, -F3_HD, -1);
  addDormerHood(-3.4, 1.7, 2.0, -F3_HD, -1);
  addDormerHood(6.0, 2.2, 2.05, -F3_HD, -1);

  // Projecting Center-Left Tower Pavilion Decorative Crown
  const twX = -3.4;
  box(4.6, 0.24, 1.15, twX, FLOOR3_Y + 0.12, 6.65, trimMat);
  const towerCrown = createConcaveMansard(4.4, 1.85, 2.45, slateRoofMat);
  towerCrown.position.set(twX, ROOF_Y + 0.12, 6.15);
  root.add(towerCrown);
  box(2.9, 0.2, 1.85, twX, ROOF_Y + 2.62, 6.15, trimMat);
  for (let cx = -1.25; cx <= 1.25; cx += 0.25) {
    box(0.035, 0.36, 0.035, twX + cx, ROOF_Y + 2.9, 7.0, ironMat, false, false);
  }
  box(2.6, 0.05, 0.05, twX, ROOF_Y + 3.04, 7.0, ironMat, false, false);

  // Twin Tall Weathered Brick Chimneys
  for (const cz of [-3.2, 2.8]) {
    box(1.4, 3.6, 1.4, 8.6, ROOF_Y + 1.8, cz, brickMat);
    box(1.62, 0.24, 1.62, 8.6, ROOF_Y + 3.6, cz, brickMat);
    box(1.52, 0.18, 1.52, 8.6, ROOF_Y + 3.8, cz, trimMat);
    addLocalCollider(8.6, cz, 0.78, 0.78, ROOF_COL);
  }

  // =========================================================================
  // 5. FLOOR 1 INTERIOR: DOUBLE-GATE FOYER + DETAILED GRAND HALL + STAIRCASE 1
  // =========================================================================
  const mainFrontDoor = makeInteractiveDoor({
    id: 'colony_main_front_door',
    label: 'Colony House Main Door',
    hingeX: -4.15,
    hingeZ: 6.8,
    floorY: FLOOR1_Y,
    doorW: 1.5,
    doorH: 2.48,
    axis: 'z',
    maxAngle: 1.52,
    doorMat: darkWoodMat,
    withGlass: true,
    colOpts: F1_COL,
  });

  // Double-Gate Entry Foyer (Airlock Vestibule)
  box(0.18, STORY_H, 2.4, -5.4, FLOOR1_Y + STORY_H * 0.5, 5.6, hallWallMat);
  addLocalCollider(-5.4, 5.6, 0.14, 1.22, F1_COL);
  box(0.18, STORY_H, 2.4, -1.4, FLOOR1_Y + STORY_H * 0.5, 5.6, hallWallMat);
  addLocalCollider(-1.4, 5.6, 0.14, 1.22, F1_COL);

  // Hanging Stone Talisman + Foyer Coat Rack, Console Table & Mirror
  const talisman = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.14, 0),
    new THREE.MeshStandardMaterial({ color: 0x8d897c, roughness: 0.9 })
  );
  talisman.scale.set(0.9, 1.25, 0.45);
  talisman.position.set(-1.54, FLOOR1_Y + 1.62, 5.85);
  root.add(talisman);
  box(0.24, 0.28, 0.24, -3.4, FLOOR2_Y - 0.35, 5.6, warmLampMat, false, false);
  box(1.9, 0.025, 1.4, -3.4, FLOOR1_Y + 0.012, 5.6, rugRedMat, false, true);
  // Coat rack in NW foyer corner
  const coatPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.75, 6), darkWoodMat);
  coatPole.position.set(-5.05, FLOOR1_Y + 0.88, 4.75);
  root.add(coatPole);
  box(0.38, 0.06, 0.38, -5.05, FLOOR1_Y + 0.03, 4.75, darkWoodMat, false, false);
  // Small side console & mirror on East foyer wall
  box(0.32, 0.78, 0.95, -1.68, FLOOR1_Y + 0.39, 5.2, darkWoodMat);
  box(0.05, 0.88, 0.62, -1.52, FLOOR1_Y + 1.55, 5.2, brassMat, false, false);
  box(0.06, 0.76, 0.5, -1.53, FLOOR1_Y + 1.55, 5.2, mirrorMat, false, false);

  // Inner Hall Gate Wall
  box(1.36, STORY_H, 0.18, -4.72, FLOOR1_Y + STORY_H * 0.5, 4.4, hallWallMat);
  addLocalCollider(-4.72, 4.4, 0.68, 0.14, F1_COL);
  box(1.36, STORY_H, 0.18, -2.08, FLOOR1_Y + STORY_H * 0.5, 4.4, hallWallMat);
  addLocalCollider(-2.08, 4.4, 0.68, 0.14, F1_COL);
  box(1.32, STORY_H - 2.34, 0.18, -3.4, FLOOR1_Y + 2.34 + (STORY_H - 2.34) * 0.5, 4.4, hallWallMat);
  box(1.36, 0.09, 0.22, -3.4, FLOOR1_Y + 2.34, 4.4, trimMat);
  box(0.08, 2.34, 0.22, -4.04, FLOOR1_Y + 1.17, 4.4, trimMat);
  box(0.08, 2.34, 0.22, -2.76, FLOOR1_Y + 1.17, 4.4, trimMat);

  const innerFoyerDoor = makeInteractiveDoor({
    id: 'colony_inner_foyer_door',
    label: 'Inner Hall Gate',
    hingeX: -4.04,
    hingeZ: 4.4,
    floorY: FLOOR1_Y,
    doorW: 1.28,
    doorH: 2.32,
    axis: 'z',
    maxAngle: 1.54,
    doorMat: wainscotMat,
    withGlass: true,
    colOpts: F1_COL,
  });

  // Grand Hall Wainscoting, Peeling Blue Damask Wallpaper Accents, Victorian Parlor Archways & Columns (Images 4-6 & 9!)
  box(W - 0.4, 0.92, 0.05, 0, FLOOR1_Y + 0.46, -6.62, wainscotMat, false, true);
  box(0.05, 0.92, D - 0.4, -10.82, FLOOR1_Y + 0.46, 0, wainscotMat, false, true);
  box(0.05, 0.92, D - 0.4, 10.82, FLOOR1_Y + 0.46, 0, wainscotMat, false, true);
  // Peeling vintage blue-floral damask accent wall panels on north parlor walls
  box(3.4, 2.4, 0.04, 2.6, FLOOR1_Y + 2.15, -6.58, velvetMat, false, true);
  box(2.6, 2.4, 0.04, 7.6, FLOOR1_Y + 2.15, -6.58, velvetMat, false, true);

  // Grand Curved Victorian Parlor Archways + Fluted Cream Columns separating Foyer & Parlor (Images 4 & 6!)
  for (const ax of [1.8, -1.6]) {
    const archSpan = 4.6;
    const archMesh = createPorchArchMesh(archSpan, 1.15, 0.28, trimMat);
    archMesh.rotation.y = Math.PI * 0.5;
    archMesh.position.set(ax, FLOOR2_Y - 0.18, 0.0);
    root.add(archMesh);
    for (const cz of [-2.4, 2.4]) {
      box(0.42, 0.92, 0.42, ax, FLOOR1_Y + 0.46, cz, trimMat); // Square pedestal base
      const flCol = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.65, 10), trimMat);
      flCol.position.set(ax, FLOOR1_Y + 2.25, cz);
      root.add(flCol);
      addLocalCollider(ax, cz, 0.24, 0.24, F1_COL);
    }
    // Stained-glass amber scalloped pendant chandelier hanging inside each grand archway!
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.72, 6), ironMat);
    cord.position.set(ax, FLOOR2_Y - 0.56, 0.0);
    root.add(cord);
    const dome = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.24, 8), warmLampMat);
    dome.position.set(ax, FLOOR2_Y - 0.96, 0.0);
    root.add(dome);
  }
  // Iconic Hanging Brass Dinner Bell mounted on Grand Staircase Newel Post (Image 5!)
  const bellPost = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 10), brassMat);
  bellPost.position.set(-2.22, FLOOR1_Y + 1.52, S1_Z_BOT - 0.08);
  root.add(bellPost);
  box(0.28, 0.04, 0.04, -2.32, FLOOR1_Y + 1.66, S1_Z_BOT - 0.08, ironMat, false, false);

  for (const bx of [-8.0, 0.2, 4.6, 8.6]) {
    box(0.24, 0.22, D - 0.5, bx, FLOOR2_Y - 0.28, 0, darkWoodMat, false, true);
  }
  addChandelier(-7.6, FLOOR2_Y - 0.2, -1.2);
  addChandelier(6.2, FLOOR2_Y - 0.2, 0.2);

  // East Brick Fireplace + Firewood Stack, Mantel Clock & Candlesticks
  box(0.9, 3.65, 2.8, 10.45, FLOOR1_Y + 1.825, 0, brickMat);
  box(1.12, 0.16, 3.05, 10.35, FLOOR1_Y + 1.58, 0, darkWoodMat);
  box(0.55, 1.05, 1.35, 10.12, FLOOR1_Y + 0.54, 0, ironMat, false, false);
  box(0.32, 0.24, 0.72, 10.12, FLOOR1_Y + 0.22, 0, warmLampMat, false, false);
  box(0.08, 1.05, 1.45, 9.96, FLOOR1_Y + 2.45, 0, brassMat, false, false);
  box(0.09, 0.88, 1.28, 9.95, FLOOR1_Y + 2.45, 0, velvetMat, false, false);
  // Mantel clock & candlesticks
  box(0.22, 0.34, 0.36, 10.15, FLOOR1_Y + 1.82, 0, darkWoodMat, false, false);
  box(0.04, 0.16, 0.16, 10.03, FLOOR1_Y + 1.84, 0, ceramicMat, false, false);
  for (const mz of [-1.1, 1.1]) {
    const cs = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.24, 6), brassMat);
    cs.position.set(10.15, FLOOR1_Y + 1.78, mz);
    root.add(cs);
  }
  // Stacked firewood beside hearth
  for (let l = 0; l < 3; l++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.52, 6), wainscotMat);
    log.rotation.z = Math.PI * 0.5;
    log.position.set(10.2, FLOOR1_Y + 0.09 + l * 0.1, 1.72);
    root.add(log);
  }
  addLocalCollider(10.45, 0, 0.52, 1.48, F1_COL);

  // East Parlor Seating, Coffee Table, Corner Armchairs, Bookshelves & Plants
  box(4.8, 0.03, 5.4, 6.2, FLOOR1_Y + 0.015, 0.2, rugRedMat, false, true);
  box(0.95, 0.44, 2.6, 4.4, FLOOR1_Y + 0.22, 0.2, sofaMat);
  box(0.22, 0.62, 2.6, 4.02, FLOOR1_Y + 0.56, 0.2, sofaMat);
  addLocalCollider(4.4, 0.2, 0.52, 1.35, F1_COL);
  box(2.2, 0.44, 0.9, 6.8, FLOOR1_Y + 0.22, 2.6, sofaMat);
  box(2.2, 0.62, 0.22, 6.8, FLOOR1_Y + 0.56, 2.95, sofaMat);
  addLocalCollider(6.8, 2.6, 1.15, 0.48, F1_COL);
  // Coffee table with books & tea set
  box(1.1, 0.08, 1.65, 6.6, FLOOR1_Y + 0.48, 0.2, darkWoodMat);
  for (const [tx, tz] of [[-0.44, -0.68], [0.44, -0.68], [-0.44, 0.68], [0.44, 0.68]]) {
    box(0.08, 0.44, 0.08, 6.6 + tx, FLOOR1_Y + 0.22, 0.2 + tz, darkWoodMat);
  }
  box(0.32, 0.05, 0.22, 6.5, FLOOR1_Y + 0.545, -0.15, rugBlueMat, false, false);
  const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), ceramicMat);
  teapot.position.set(6.72, FLOOR1_Y + 0.61, 0.42);
  root.add(teapot);
  addLocalCollider(6.6, 0.2, 0.6, 0.88, { ...F1_COL, surfTopY: FLOOR1_Y + 0.52 });
  // NE & SE Parlor Corners
  addArmchair(9.4, FLOOR1_Y, -5.2, -0.7, burgundyVelvetMat, F1_COL);
  addBookshelf(9.5, FLOOR1_Y, -6.38, 0, 1.6, F1_COL);
  addPottedPlant(10.1, FLOOR1_Y, 5.7, 1.05);
  addArmchair(6.6, FLOOR1_Y, -2.5, 0.05, velvetMat, F1_COL);
  addBookshelf(2.5, FLOOR1_Y, 6.38, Math.PI, 1.6, F1_COL);
  addPottedPlant(0.1, FLOOR1_Y, 5.8, 0.9);
  addWallPainting(4.2, FLOOR1_Y + 2.0, -6.58, 1.4, 0.95, 'z', rugGoldMat);

  // North-Center Communal Music & Clock Corner (Upright Piano + Grandfather Clock!)
  // Antique Upright Piano (x = 1.6, z = -6.1)
  box(1.55, 1.28, 0.62, 1.6, FLOOR1_Y + 0.64, -6.15, darkWoodMat);
  box(1.48, 0.08, 0.28, 1.6, FLOOR1_Y + 0.74, -5.76, ceramicMat); // Ivory keys
  box(0.95, 0.48, 0.36, 1.6, FLOOR1_Y + 0.24, -5.15, wainscotMat); // Piano bench
  addLocalCollider(1.6, -5.95, 0.82, 0.55, F1_COL);
  // Grandfather Clock (x = -1.2, z = -6.2)
  box(0.56, 2.28, 0.42, -1.2, FLOOR1_Y + 1.14, -6.25, darkWoodMat);
  box(0.36, 0.36, 0.05, -1.2, FLOOR1_Y + 1.88, -6.02, ceramicMat, false, false);
  box(0.05, 0.58, 0.05, -1.2, FLOOR1_Y + 1.15, -6.02, brassMat, false, false);
  addLocalCollider(-1.2, -6.25, 0.34, 0.26, F1_COL);

  // West Communal Dining Banquet Table, Chairs, Sideboard & Pantry Corner
  box(3.8, 0.025, 6.2, -7.8, FLOOR1_Y + 0.012, -1.2, rugBlueMat, false, true);
  box(2.1, 0.1, 5.2, -7.8, FLOOR1_Y + 0.78, -1.2, darkWoodMat);
  for (const [lx, lz] of [[-0.85, -2.2], [0.85, -2.2], [-0.85, 2.2], [0.85, 2.2]]) {
    box(0.12, 0.76, 0.12, -7.8 + lx, FLOOR1_Y + 0.38, -1.2 + lz, darkWoodMat);
  }
  // Table runner, candlesticks & communal bowls
  box(0.58, 0.015, 4.8, -7.8, FLOOR1_Y + 0.84, -1.2, rugRedMat, false, false);
  for (const tz of [-2.4, -0.6, 0.9]) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.09, 8), ceramicMat);
    bowl.position.set(-7.8, FLOOR1_Y + 0.89, tz);
    root.add(bowl);
  }
  addLocalCollider(-7.8, -1.2, 1.12, 2.68, { ...F1_COL, surfTopY: FLOOR1_Y + 0.84 });
  // Individually Sittable East-Side Dining Chairs along Colony House Banquet Table
  const cChairZs = [-2.8, -1.7, -0.6, 0.5];
  for (let ci = 0; ci < cChairZs.length; ci++) {
    const cz = cChairZs[ci];
    const cDinW = toWorld(-6.55, cz);
    const cDinExitW = toWorld(-5.65, cz);
    const cDinSeat = {
      id: `colony_dining_chair_${ci + 1}`,
      label: 'Dining Chair',
      eyePos: new THREE.Vector3(cDinW.x, baseY + FLOOR1_Y + 1.24, cDinW.z),
      exitPos: new THREE.Vector3(cDinExitW.x, baseY + FLOOR1_Y, cDinExitW.z),
      forwardYaw: rotY + Math.PI * 0.5,
    };
    doors.push({
      id: `colony_sit_dining_chair_${ci + 1}`,
      label: 'Dining Chair',
      isVehicleSeat: true,
      maxRange: 1.45,
      isOpen: false,
      chime: false,
      worldPos: new THREE.Vector3(cDinW.x, baseY + FLOOR1_Y + 0.75, cDinW.z),
      getPromptText(ctrl) {
        return ctrl?.seatedVehicle?.currentSeat === cDinSeat ? 'Stand Up from Chair' : 'Sit on Dining Chair';
      },
      toggle(ctrlArg) {
        const ctrl = ctrlArg || window.__FROM_WORLD__?.controller;
        if (!ctrl?.enterSeat) return false;
        if (ctrl.seatedVehicle?.currentSeat === cDinSeat) {
          ctrl.exitSeat();
          return false;
        }
        ctrl.enterSeat({ seats: [cDinSeat], seatIndex: 0, currentSeat: cDinSeat });
        return true;
      },
      update() {},
    });
  }
  for (const cz of [-2.8, -1.7, -0.6, 0.5]) {
    for (const sx of [-1.25, 1.25]) {
      box(0.46, 0.46, 0.46, -7.8 + sx, FLOOR1_Y + 0.23, cz, wainscotMat);
      box(0.08, 0.54, 0.46, -7.8 + sx + (sx > 0 ? 0.2 : -0.2), FLOOR1_Y + 0.7, cz, wainscotMat);
    }
  }
  // West Wall Sideboard Buffet & NW Pantry Crates/Bookshelf
  addDresserWithMirror(-10.45, FLOOR1_Y, -0.1, Math.PI * 0.5, F1_COL);
  addBookshelf(-10.45, FLOOR1_Y, -5.6, Math.PI * 0.5, 1.5, F1_COL);
  addSteamerTrunk(-6.0, FLOOR1_Y, -6.15, 0, F1_COL);
  addPottedPlant(-10.1, FLOOR1_Y, 5.8, 1.0);
  addBookshelf(-6.1, FLOOR1_Y, 5.3, -Math.PI * 0.5, 1.45, F1_COL);

  // Bay Window Reading Nook (Plush Armchair, Side Table, Rug & Lamp)
  box(2.6, 0.025, 1.4, -8.6, FLOOR1_Y + 0.012, 7.2, rugGoldMat, false, true);
  addArmchair(-9.1, FLOOR1_Y, 7.15, 0.35, velvetMat, F1_COL);
  addRoundSideTable(-7.8, FLOOR1_Y, 7.3, true, F1_COL);
  addFloorLamp(-10.1, FLOOR1_Y, 4.4);
  addFloorLamp(9.6, FLOOR1_Y, 4.8);
  addFloorLamp(3.2, FLOOR1_Y, -5.8);

  // Reusable Solid-Backed (or Hollow-Under for Basement Door) Victorian Staircase Builder
  const buildStaircase = ({ xMin, xMax, zBot, zTop, yBot, yTop, steps = 19, runner = true, hollowUnder = false }) => {
    const sw = xMax - xMin;
    const midX = (xMin + xMax) * 0.5;
    const dirZ = zTop < zBot ? -1 : 1;
    const run = Math.abs(zTop - zBot);
    const stepDepth = run / steps;
    const stepRise = (yTop - yBot) / steps;

    for (let i = 0; i < steps; i++) {
      const stepTopY = yBot + (i + 1) * stepRise;
      const sz = zBot + dirZ * (i + 0.5) * stepDepth;
      const solidH = stepTopY - yBot;
      if (!hollowUnder) {
        box(sw, solidH, stepDepth + 0.03, midX, yBot + solidH * 0.5, sz, wainscotMat);
      } else {
        // Open underside for under-stair Basement Door & descending cellar stairs!
        box(sw, stepRise + 0.08, stepDepth + 0.04, midX, stepTopY - stepRise * 0.5 - 0.04, sz, wainscotMat);
      }
      box(sw + 0.06, 0.05, stepDepth + 0.06, midX, stepTopY - 0.025, sz, darkWoodMat);
      if (runner) {
        box(sw * 0.58, 0.022, stepDepth + 0.02, midX, stepTopY + 0.011, sz, rugRedMat, false, true);
      }
    }
    if (!hollowUnder) {
      const bodyStart = zBot + dirZ * 1.25;
      const bodyMidZ = (bodyStart + zTop) * 0.5;
      const bodyHalfZ = Math.abs(zTop - bodyStart) * 0.5;
      addLocalCollider(midX, bodyMidZ, sw * 0.5 + 0.04, bodyHalfZ, {
        minY: yBot - 1.0,
        maxY: yBot + 0.14,
      });
    }

    const railLen = Math.hypot(run, yTop - yBot);
    const railPitch = Math.atan2(yTop - yBot, run) * (dirZ === -1 ? 1 : -1);
    const midZ = (zBot + zTop) * 0.5;
    for (const rx of [xMin + 0.06, xMax - 0.06]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, railLen), darkWoodMat);
      rail.position.set(rx, (yBot + yTop) * 0.5 + 0.94, midZ);
      rail.rotation.x = railPitch;
      root.add(rail);
      box(0.15, 1.12, 0.15, rx, yBot + 0.56, zBot, darkWoodMat);
      box(0.15, 1.12, 0.15, rx, yTop + 0.56, zTop, darkWoodMat);
      for (let b = 1; b < steps; b += 2) {
        const t = b / steps;
        const by = yBot + t * (yTop - yBot);
        const bz = zBot + dirZ * t * run;
        box(0.04, 0.92, 0.04, rx, by + 0.46, bz, darkWoodMat, false, false);
      }
    }
    if (!hollowUnder) {
      addLocalCollider(xMin - 0.05, midZ, 0.11, run * 0.5 + 0.05, { minY: yBot + 0.15, maxY: yTop + 1.8 });
      addLocalCollider(xMax + 0.05, midZ, 0.11, run * 0.5 + 0.05, { minY: yBot + 0.15, maxY: yTop + 1.8 });
    } else {
      // For hollow-under S1, keep side rail colliders ABOVE the under-stair Basement Door height!
      addLocalCollider(xMin - 0.05, midZ, 0.11, run * 0.5 + 0.05, { minY: yBot + 1.65, maxY: yTop + 1.8 });
      addLocalCollider(xMax + 0.05, midZ, 0.11, run * 0.5 + 0.05, { minY: yBot + 1.65, maxY: yTop + 1.8 });
    }

    // Upper-floor 3-sided safety balustrade around stairwell cutout
    const endZ = zBot + (dirZ === -1 ? 0.05 : -0.05);
    box(sw + 0.2, 0.09, 0.12, midX, yTop + 0.96, endZ, darkWoodMat);
    for (let bx = xMin + 0.15; bx <= xMax - 0.15; bx += 0.28) {
      box(0.04, 0.92, 0.04, bx, yTop + 0.48, endZ, darkWoodMat, false, false);
    }
    addLocalCollider(midX, endZ, sw * 0.5, 0.14, { minY: yTop - 0.85, maxY: yTop + 2.5 });
    for (const gx of [xMin - 0.04, xMax + 0.04]) {
      box(0.1, 0.09, run + 0.12, gx, yTop + 0.96, midZ, darkWoodMat);
      for (let gz = Math.min(zBot, zTop) + 0.25; gz <= Math.max(zBot, zTop) - 0.15; gz += 0.38) {
        box(0.04, 0.92, 0.04, gx, yTop + 0.48, gz, darkWoodMat, false, false);
      }
      // Solid side guardrail collider on upper floor so player never walks through stairwell railings!
      addLocalCollider(gx, midZ, 0.14, run * 0.5 + 0.06, { minY: yTop - 0.85, maxY: yTop + 2.5 });
    }
  };

  buildStaircase({ xMin: S1_X_MIN, xMax: S1_X_MAX, zBot: S1_Z_BOT, zTop: S1_Z_TOP, yBot: FLOOR1_Y, yTop: FLOOR2_Y, hollowUnder: true });

  // =========================================================================
  // 6. FLOOR 2 INTERIOR: SLAB, 6 DETAILED ROOMS, MOON SUITE + STAIRCASE 2
  // =========================================================================
  const addSlabWithCutout = (slabY, ceilY, minX, maxX, minZ, maxZ, holeXMin, holeXMax, holeZMin, holeZMax, topMat = floorWoodMat) => {
    const addRect = (x1, x2, z1, z2) => {
      if (x2 - x1 < 0.04 || z2 - z1 < 0.04) return;
      const w = x2 - x1;
      const d = z2 - z1;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      box(w, 0.16, d, mx, slabY, mz, topMat, false, true);
      if (ceilY !== null) {
        box(w, 0.06, d, mx, ceilY, mz, ceilingMat, false, true);
      }
    };
    addRect(minX, holeXMin, minZ, maxZ);
    addRect(holeXMax, maxX, minZ, maxZ);
    addRect(holeXMin, holeXMax, minZ, holeZMin);
    addRect(holeXMin, holeXMax, holeZMax, maxZ);
    // Finished dark-wood trim around the stairwell opening
    const hw = holeXMax - holeXMin;
    const hd = holeZMax - holeZMin;
    const hmx = (holeXMin + holeXMax) * 0.5;
    const hmz = (holeZMin + holeZMax) * 0.5;
    box(hw + 0.14, 0.22, 0.07, hmx, slabY - 0.02, holeZMin, darkWoodMat, false, false);
    box(hw + 0.14, 0.22, 0.07, hmx, slabY - 0.02, holeZMax, darkWoodMat, false, false);
    box(0.07, 0.22, hd + 0.14, holeXMin, slabY - 0.02, hmz, darkWoodMat, false, false);
    box(0.07, 0.22, hd + 0.14, holeXMax, slabY - 0.02, hmz, darkWoodMat, false, false);
  };

  addSlabWithCutout(FLOOR2_Y - 0.08, FLOOR2_Y - 0.18, -10.9, 10.9, -6.7, 6.7, S1_X_MIN, S1_X_MAX, S1_Z_TOP, S1_Z_BOT);

  const makePartitionHelpers = (floorY, storyH, colOpts, wallMat) => {
    const addWallZ = (x1, x2, z, doorX = null, doorW = 1.45) => {
      if (doorX === null) {
        const len = x2 - x1;
        const mx = (x1 + x2) * 0.5;
        box(len, storyH, 0.16, mx, floorY + storyH * 0.5, z, wallMat);
        addLocalCollider(mx, z, len * 0.5, 0.12, colOpts);
        return;
      }
      const leftLen = doorX - doorW * 0.5 - x1;
      const rightLen = x2 - (doorX + doorW * 0.5);
      if (leftLen > 0.05) {
        box(leftLen, storyH, 0.16, x1 + leftLen * 0.5, floorY + storyH * 0.5, z, wallMat);
        addLocalCollider(x1 + leftLen * 0.5, z, leftLen * 0.5, 0.12, colOpts);
      }
      if (rightLen > 0.05) {
        box(rightLen, storyH, 0.16, x2 - rightLen * 0.5, floorY + storyH * 0.5, z, wallMat);
        addLocalCollider(x2 - rightLen * 0.5, z, rightLen * 0.5, 0.12, colOpts);
      }
      box(doorW + 0.04, storyH - 2.38, 0.16, doorX, floorY + 2.38 + (storyH - 2.38) * 0.5, z, wallMat);
      box(doorW + 0.14, 0.08, 0.2, doorX, floorY + 2.38, z, trimMat);
      box(0.07, 2.38, 0.2, doorX - doorW * 0.5, floorY + 1.19, z, trimMat);
      box(0.07, 2.38, 0.2, doorX + doorW * 0.5, floorY + 1.19, z, trimMat);
    };
    const addWallX = (z1, z2, x, doorZ = null, doorW = 1.45) => {
      if (doorZ === null) {
        const len = z2 - z1;
        const mz = (z1 + z2) * 0.5;
        box(0.16, storyH, len, x, floorY + storyH * 0.5, mz, wallMat);
        addLocalCollider(x, mz, 0.12, len * 0.5, colOpts);
        return;
      }
      const backLen = doorZ - doorW * 0.5 - z1;
      const frontLen = z2 - (doorZ + doorW * 0.5);
      if (backLen > 0.05) {
        box(0.16, storyH, backLen, x, floorY + storyH * 0.5, z1 + backLen * 0.5, wallMat);
        addLocalCollider(x, z1 + backLen * 0.5, 0.12, backLen * 0.5, colOpts);
      }
      if (frontLen > 0.05) {
        box(0.16, storyH, frontLen, x, floorY + storyH * 0.5, z2 - frontLen * 0.5, wallMat);
        addLocalCollider(x, z2 - frontLen * 0.5, 0.12, frontLen * 0.5, colOpts);
      }
      box(0.16, storyH - 2.38, doorW + 0.04, x, floorY + 2.38 + (storyH - 2.38) * 0.5, doorZ, wallMat);
      box(0.2, 0.08, doorW + 0.14, x, floorY + 2.38, doorZ, trimMat);
      box(0.2, 2.38, 0.07, x, floorY + 1.19, doorZ - doorW * 0.5, trimMat);
      box(0.2, 2.38, 0.07, x, floorY + 1.19, doorZ + doorW * 0.5, trimMat);
    };
    return { addWallZ, addWallX };
  };

  const f2 = makePartitionHelpers(FLOOR2_Y, STORY_H, F2_COL, hallWallMat);
  f2.addWallZ(-10.9, -6.8, -0.6, null);
  f2.addWallX(-6.7, -0.6, -6.8, -5.3, 1.45);
  f2.addWallX(-0.6, 6.7, -6.8, 4.4, 1.45);
  f2.addWallX(1.4, 6.7, -0.6, null);
  f2.addWallZ(-0.6, 4.4, 1.4, 1.9, 1.45);
  f2.addWallZ(4.4, 10.9, 1.4, 6.2, 1.5);
  f2.addWallX(1.4, 6.7, 4.4, null);
  f2.addWallX(-6.7, -1.5, 0.2, null);
  f2.addWallZ(0.2, 4.4, -1.5, 2.3, 1.45);
  f2.addWallZ(4.4, 10.9, -1.5, 7.4, 1.45);
  f2.addWallX(-6.7, -1.5, 4.4, null);

  // Floor 2 Central Gallery Hallway Details
  box(11.6, 0.025, 1.25, 4.6, FLOOR2_Y + 0.012, -0.05, rugRedMat, false, true);
  addWallSconce(0.2, FLOOR2_Y + 2.15, 1.28);
  addWallSconce(4.6, FLOOR2_Y + 2.15, -1.38);
  addWallSconce(8.8, FLOOR2_Y + 2.15, 1.28);
  addWallPainting(4.2, FLOOR2_Y + 1.9, 1.28, 1.0, 0.72, 'z', velvetMat);
  addWallPainting(9.2, FLOOR2_Y + 1.9, -1.38, 1.1, 0.76, 'z', rugGoldMat);
  addPottedPlant(10.1, FLOOR2_Y, -0.9, 0.85);
  addRoundSideTable(10.1, FLOOR2_Y, 0.8, true, F2_COL);

  buildStaircase({ xMin: S2_X_MIN, xMax: S2_X_MAX, zBot: S2_Z_BOT, zTop: S2_Z_TOP, yBot: FLOOR2_Y, yTop: FLOOR3_Y });

  // --- Room 1: NW Bedroom (x: -10.8..-6.9, z: -6.6..-0.7) ---
  box(2.6, 0.025, 3.4, -8.9, FLOOR2_Y + 0.012, -3.5, rugBlueMat, false, true);
  const bed1 = buildBedProp(darkWoodMat, sheetMat, rugBlueMat, pillowMat, rugGoldMat);
  bed1.position.set(-9.5, FLOOR2_Y, -3.2);
  bed1.rotation.y = Math.PI * 0.5;
  root.add(bed1);
  addLocalCollider(-9.5, -3.2, 1.05, 0.78, F2_COL);
  addNightstand(-10.2, FLOOR2_Y, -1.8, true, F2_COL);
  addDresserWithMirror(-7.35, FLOOR2_Y, -2.2, -Math.PI * 0.5, F2_COL);
  addSteamerTrunk(-7.7, FLOOR2_Y, -3.2, Math.PI * 0.5, F2_COL);
  addPottedPlant(-10.1, FLOOR2_Y, -5.9, 0.85);
  addWallPainting(-8.8, FLOOR2_Y + 1.85, -0.72, 1.1, 0.75, 'z', sofaMat);

  // --- Room 2: SW Bedroom (x: -10.8..-6.9, z: -0.5..+6.6) ---
  box(2.8, 0.025, 4.4, -8.8, FLOOR2_Y + 0.012, 2.8, rugRedMat, false, true);
  const bed2 = buildBedProp(wainscotMat, sheetMat, rugRedMat, pillowMat, velvetMat);
  bed2.position.set(-9.5, FLOOR2_Y, 1.6);
  bed2.rotation.y = Math.PI * 0.5;
  root.add(bed2);
  addLocalCollider(-9.5, 1.6, 1.05, 0.78, F2_COL);
  addNightstand(-10.2, FLOOR2_Y, 0.25, true, F2_COL);
  addWardrobe(-7.35, FLOOR2_Y, 1.2, -Math.PI * 0.5, F2_COL);
  addDeskWithChair(-10.1, FLOOR2_Y, 4.9, Math.PI * 0.5, F2_COL);
  addFloorLamp(-10.2, FLOOR2_Y, 6.0);
  addWallPainting(-8.8, FLOOR2_Y + 1.85, -0.48, 1.05, 0.72, 'z', burgundyVelvetMat);

  // --- Tower Reading Alcove (x: -4.6..-0.7, z: +2.0..+6.6) ---
  box(2.6, 0.025, 2.8, -3.1, FLOOR2_Y + 0.012, 4.5, rugGoldMat, false, true);
  addArmchair(-3.4, FLOOR2_Y, 5.75, Math.PI, velvetMat, F2_COL);
  addRoundSideTable(-2.1, FLOOR2_Y, 5.7, true, F2_COL);
  addBookshelf(-1.05, FLOOR2_Y, 4.1, -Math.PI * 0.5, 1.6, F2_COL);
  addPottedPlant(-1.2, FLOOR2_Y, 5.9, 0.9);
  addWallPainting(-0.72, FLOOR2_Y + 1.9, 2.5, 0.95, 0.7, 'x', rugRedMat);

  // --- Room 3: South-Center Bedroom (x: -0.5..+4.3, z: +1.5..+6.6) ---
  box(3.4, 0.025, 3.6, 1.9, FLOOR2_Y + 0.012, 4.1, rugGoldMat, false, true);
  const bed3 = buildBedProp(darkWoodMat, sheetMat, sofaMat, pillowMat, rugGoldMat);
  bed3.position.set(3.0, FLOOR2_Y, 4.6);
  bed3.rotation.y = Math.PI;
  root.add(bed3);
  addLocalCollider(3.0, 4.6, 0.78, 1.05, F2_COL);
  addNightstand(1.8, FLOOR2_Y, 5.8, true, F2_COL);
  addDresserWithMirror(0.02, FLOOR2_Y, 4.0, Math.PI * 0.5, F2_COL);
  addArmchair(0.35, FLOOR2_Y, 5.65, 2.5, burgundyVelvetMat, F2_COL);
  addBookshelf(3.95, FLOOR2_Y, 2.5, -Math.PI * 0.5, 1.25, F2_COL);
  addFloorLamp(0.1, FLOOR2_Y, 2.2);

  // --- Room 4: North-Center Study & Library (x: +0.3..+4.3, z: -6.6..-1.6) ---
  box(3.2, 0.025, 3.6, 2.3, FLOOR2_Y + 0.012, -4.1, rugRedMat, false, true);
  addDeskWithChair(2.2, FLOOR2_Y, -5.5, 0, F2_COL);
  addBookshelf(3.95, FLOOR2_Y, -3.9, -Math.PI * 0.5, 1.8, F2_COL);
  addBookshelf(0.65, FLOOR2_Y, -3.9, Math.PI * 0.5, 1.6, F2_COL);
  addArmchair(0.95, FLOOR2_Y, -5.7, 0.65, velvetMat, F2_COL);
  addFloorLamp(3.75, FLOOR2_Y, -5.85);
  addWallPainting(0.35, FLOOR2_Y + 1.95, -2.4, 0.9, 0.65, 'x', rugBlueMat);

  // --- Room 5: NE Bedroom (x: +4.5..+10.8, z: -6.6..-1.6) ---
  box(4.6, 0.025, 3.6, 7.6, FLOOR2_Y + 0.012, -4.1, rugBlueMat, false, true);
  const bed5 = buildBedProp(darkWoodMat, sheetMat, velvetMat, pillowMat, rugRedMat);
  bed5.position.set(5.9, FLOOR2_Y, -4.4);
  bed5.rotation.y = Math.PI * 0.5;
  root.add(bed5);
  addLocalCollider(5.9, -4.4, 1.05, 0.78, F2_COL);
  addNightstand(5.1, FLOOR2_Y, -5.8, true, F2_COL);
  addWardrobe(5.05, FLOOR2_Y, -2.4, Math.PI * 0.5, F2_COL);
  addDresserWithMirror(9.2, FLOOR2_Y, -2.05, Math.PI, F2_COL);
  addArmchair(9.4, FLOOR2_Y, -4.9, -1.2, sofaMat, F2_COL);
  addPottedPlant(10.1, FLOOR2_Y, -5.9, 0.95);
  addFloorLamp(9.9, FLOOR2_Y, -3.1);

  // --- Room 6: Special Moon-View Rooftop Suite (x: +4.5..+10.8, z: +1.5..+6.6) ---
  const roofTerraceDoor = makeInteractiveDoor({
    id: 'colony_roof_terrace_door',
    label: 'Moon Terrace Roof Door',
    hingeX: 6.59,
    hingeZ: 6.8,
    floorY: FLOOR2_Y,
    doorW: 1.42,
    doorH: 2.44,
    axis: 'z',
    maxAngle: -1.52,
    doorMat: trimMat,
    withGlass: true,
    colOpts: F2_COL,
  });

  box(4.8, 0.03, 3.8, 7.6, FLOOR2_Y + 0.015, 4.1, rugBlueMat, false, true);
  // Cushioned window-seat banquette under the panoramic East moon window
  box(0.68, 0.44, 3.6, 10.35, FLOOR2_Y + 0.22, 4.0, velvetMat);
  for (const pz of [2.6, 4.0, 5.4]) {
    box(0.28, 0.34, 0.48, 10.52, FLOOR2_Y + 0.56, pz, pillowMat, false, false);
  }
  addLocalCollider(10.35, 4.0, 0.38, 1.85, F2_COL);
  const telescope = buildTelescopeProp(brassMat, darkWoodMat);
  telescope.position.set(9.35, FLOOR2_Y, 5.15);
  telescope.rotation.y = 0.72;
  root.add(telescope);
  const specialBed = buildBedProp(darkWoodMat, sheetMat, velvetMat, pillowMat, rugGoldMat);
  specialBed.position.set(5.55, FLOOR2_Y, 4.55);
  specialBed.rotation.y = Math.PI * 0.5;
  root.add(specialBed);
  addLocalCollider(5.55, 4.55, 1.05, 0.78, F2_COL);
  addNightstand(4.95, FLOOR2_Y, 3.15, true, F2_COL);
  addDresserWithMirror(8.6, FLOOR2_Y, 2.0, 0, F2_COL);
  addRoundSideTable(9.2, FLOOR2_Y, 3.4, false, F2_COL);
  addPottedPlant(5.05, FLOOR2_Y, 5.95, 0.9);
  addFloorLamp(4.95, FLOOR2_Y, 2.15);
  addChandelier(7.6, FLOOR3_Y - 0.2, 4.1);

  // Porch Roof Terrace Lounge Chairs, Side Tables & Planters
  for (const [cx, cz, ry] of [
    [1.8, 8.6, 0.15],
    [9.4, 8.8, 2.35],
    [11.7, 7.2, 2.1],
  ]) {
    addArmchair(cx, FLOOR2_Y, cz, ry, darkWoodMat, F2_COL);
  }
  addRoundSideTable(10.6, FLOOR2_Y, 8.6, true, F2_COL);
  addPottedPlant(12.0, FLOOR2_Y, 9.6, 0.95);
  addPottedPlant(-4.8, FLOOR2_Y, 9.6, 0.95);
  addPottedPlant(11.9, FLOOR2_Y, -1.2, 0.9);

  // =========================================================================
  // 7. UPGRADED & GLITCH-FREE FLOOR 3 INTERIOR (MANSARD ATTIC)
  // =========================================================================
  addSlabWithCutout(FLOOR3_Y - 0.08, FLOOR3_Y - 0.18, -10.9, 10.9, -6.7, 6.7, S2_X_MIN, S2_X_MAX, S2_Z_BOT, S2_Z_TOP);

  const f3 = makePartitionHelpers(FLOOR3_Y, MANSARD_H, F3_COL, atticWallMat);
  // Victor's West Attic Room (x: -9.8..-6.8, z: -5.8..+5.8) -> door at x=-6.8, z=+3.4
  f3.addWallX(-5.8, 5.8, -6.8, 3.4, 1.45);
  // NE Attic Moon Bedroom (Fatima & Ellis's Room): x: +2.6..+9.8, z: -5.8..0.0 -> door at x=+2.6, z=-3.0
  f3.addWallX(-5.8, 0.0, 2.6, -3.0, 1.45);
  // SE Attic Dormer Bedroom: x: +2.6..+9.8, z: 0.0..+5.8 -> door at x=+2.6, z=+3.0
  f3.addWallX(0.0, 5.8, 2.6, 3.0, 1.45);
  // Divider between NE & SE Attic Bedrooms
  f3.addWallZ(2.6, 9.8, 0.0, null);

  // FIXED Architectural Attic Timber Rafters & Split Ridge Beams (100% clear of Staircase 3!)
  for (const bx of [-8.2, -5.0, -2.2, 0.6, 4.4, 7.8]) {
    box(0.18, 0.2, F3_HD * 2 - 0.3, bx, ROOF_Y - 0.24, 0, darkWoodMat, false, true);
  }
  // North ridge beam (z = -2.4) split cleanly around Staircase 3 (x = -1.95..+0.05)
  const beamWLen = (-2.05) - (-F3_HW + 0.15);
  box(beamWLen, 0.2, 0.2, -F3_HW + 0.15 + beamWLen * 0.5, ROOF_Y - 0.24, -2.4, darkWoodMat, false, true);
  const beamELen = (F3_HW - 0.15) - 0.15;
  box(beamELen, 0.2, 0.2, 0.15 + beamELen * 0.5, ROOF_Y - 0.24, -2.4, darkWoodMat, false, true);
  // South ridge beam (z = +2.4) completely clear of all stairs
  box(F3_HW * 2 - 0.3, 0.2, 0.2, 0, ROOF_Y - 0.24, 2.4, darkWoodMat, false, true);

  // Warm Hanging Attic Lanterns
  for (const [lx, lz] of [[-3.4, 3.6], [1.2, 0.0], [6.2, -3.0], [6.2, 3.0], [-8.3, 0.5]]) {
    box(0.04, 0.36, 0.04, lx, ROOF_Y - 0.42, lz, ironMat, false, false);
    box(0.24, 0.26, 0.24, lx, ROOF_Y - 0.68, lz, warmLampMat, false, false);
  }

  // Attic Hallway Runner Rugs, Storage Trunks & Corner Accents (now 100% visible on warm wood floor!)
  box(1.4, 0.025, 8.6, 1.35, FLOOR3_Y + 0.012, 0.0, rugRedMat, false, true);
  box(4.2, 0.025, 1.5, -3.4, FLOOR3_Y + 0.012, 3.5, rugBlueMat, false, true);
  addSteamerTrunk(1.4, FLOOR3_Y, -5.0, 0, F3_COL);
  addPottedPlant(2.05, FLOOR3_Y, 4.95, 0.85);
  addBookshelf(2.25, FLOOR3_Y, 0.0, -Math.PI * 0.5, 1.4, F3_COL);
  addWallPainting(2.48, FLOOR3_Y + 1.85, -1.2, 0.9, 0.65, 'x', rugGoldMat);
  addWallPainting(-6.68, FLOOR3_Y + 1.85, 0.0, 1.0, 0.72, 'x', velvetMat);
  // Vintage storage crates tucked in the quiet NW attic landing corner
  box(0.68, 0.52, 0.68, -4.1, FLOOR3_Y + 0.26, -5.0, crateMat);
  box(0.48, 0.42, 0.48, -4.05, FLOOR3_Y + 0.73, -5.0, crateMat);
  addLocalCollider(-4.1, -5.0, 0.38, 0.38, F3_COL);

  // --- Victor's West Attic Room (FROM Easter Eggs: Sketches, Drawing Desk, Peach Cans & Trunks!) ---
  box(2.2, 0.025, 6.2, -8.3, FLOOR3_Y + 0.012, 0.2, rugBlueMat, false, true);
  const bedF3W = buildBedProp(darkWoodMat, sheetMat, rugBlueMat, pillowMat);
  bedF3W.position.set(-8.5, FLOOR3_Y, -3.4);
  bedF3W.rotation.y = Math.PI * 0.5;
  root.add(bedF3W);
  addLocalCollider(-8.5, -3.4, 1.05, 0.78, F3_COL);
  addNightstand(-9.15, FLOOR3_Y, -4.8, true, F3_COL);
  // Victor's Drawing Desk + chair + scattered sketch sheets
  addDeskWithChair(-8.3, FLOOR3_Y, 0.8, 0, F3_COL);
  // Gallery of 8 pinned drawings on Victor's east partition wall (x = -6.91)
  const sketchColors = [sketchPaperMat, rugGoldMat, sketchPaperMat, rugBlueMat, sketchPaperMat, sofaMat, sketchPaperMat, rugRedMat];
  const sketchPos = [
    [1.75, -0.4], [1.62, 0.2], [1.9, 0.75], [1.45, -0.9],
    [1.82, -1.4], [1.32, 0.45], [2.1, -0.1], [1.55, 1.25],
  ];
  for (let i = 0; i < sketchPos.length; i++) {
    const [py, pz] = sketchPos[i];
    box(0.02, 0.36, 0.28, -6.91, FLOOR3_Y + py, pz, sketchPaperMat, false, false);
    box(0.025, 0.24, 0.2, -6.92, FLOOR3_Y + py, pz, sketchColors[i], false, false);
  }
  // Wooden pantry shelf stocked with canned peaches!
  box(0.4, 1.75, 1.25, -7.12, FLOOR3_Y + 0.875, -3.8, darkWoodMat);
  addLocalCollider(-7.12, -3.8, 0.25, 0.66, F3_COL);
  for (let row = 0; row < 2; row++) {
    for (let p = 0; p < 4; p++) {
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.13, 8), peachCanMat);
      can.position.set(-7.15, FLOOR3_Y + 1.82 - row * 0.44, -4.18 + p * 0.23);
      root.add(can);
    }
  }
  addSteamerTrunk(-8.9, FLOOR3_Y, 4.7, 0.25, F3_COL);
  addFloorLamp(-9.1, FLOOR3_Y, 3.4);

  // --- Center-Left Tower Dormer Lounge ---
  addArmchair(-3.4, FLOOR3_Y, 4.65, Math.PI, velvetMat, F3_COL);
  addRoundSideTable(-2.15, FLOOR3_Y, 4.6, true, F3_COL);
  addBookshelf(-6.35, FLOOR3_Y, 4.85, Math.PI * 0.5, 1.25, F3_COL);
  addPottedPlant(-4.65, FLOOR3_Y, 5.05, 0.85);

  // --- NE Attic Studio Bedroom (Ellis & Fatima's Room — Exact Match to Reference Photo!) ---
  // Procedural charcoal/sepia FROM portrait canvas texture for Ellis's paintings & pinned sketches
  const makeEllisArtMat = (seed = 0) => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 176;
    const ctx = c.getContext('2d');
    ctx.fillStyle = seed % 2 === 0 ? '#cbbca4' : '#d6cab4';
    ctx.fillRect(0, 0, 128, 176);
    // Moody charcoal vignette & sketchy portrait silhouette
    ctx.fillStyle = 'rgba(42, 34, 28, 0.22)';
    ctx.fillRect(6, 6, 116, 164);
    ctx.fillStyle = '#2a221c';
    ctx.beginPath();
    ctx.ellipse(64, 58, 22, 28, 0, 0, Math.PI * 2); // Head
    ctx.fill();
    ctx.fillStyle = '#3b2e24';
    ctx.beginPath();
    ctx.ellipse(64, 128, 36, 44, 0, 0, Math.PI * 2); // Shoulders/draped figure
    ctx.fill();
    ctx.fillStyle = '#b9a890';
    ctx.beginPath();
    ctx.ellipse(64, 56, 13, 17, 0, 0, Math.PI * 2); // Pale face highlight
    ctx.fill();
    // Charcoal eyes & cross-hatch lines
    ctx.fillStyle = '#1b1612';
    ctx.fillRect(56, 52, 4, 3);
    ctx.fillRect(68, 52, 4, 3);
    ctx.strokeStyle = 'rgba(30,24,20,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(14 + i * 11, 14 + (i % 3) * 18);
      ctx.lineTo(24 + i * 10, 158 - (i % 2) * 20);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 });
  };
  const ellisPortraitMat = makeEllisArtMat(0);
  const ellisSketchMat = makeEllisArtMat(1);
  const rawTimberMat = new THREE.MeshStandardMaterial({ color: 0x4b3827, roughness: 0.95 });

  // Raw weathered attic wood floorboards (wide planks matching photo) + subtle woven runner
  box(7.0, 0.02, 5.6, 6.2, FLOOR3_Y + 0.01, -2.9, crateMat, false, true);

  // Steep A-frame sloped timber rafters on BOTH Left (North) & Right (South) attic walls + lath slats!
  for (const rx of [3.3, 4.45, 5.6, 6.75, 7.9, 9.05]) {
    // Left (North, z = -5.5) sloped A-frame rafter leaning inward
    const rLeft = box(0.14, 3.68, 0.14, rx, FLOOR3_Y + 1.78, -5.32, rawTimberMat, false, true);
    rLeft.rotation.x = 0.27;
    // Right (South, z = -0.3) sloped A-frame rafter leaning inward
    const rRight = box(0.14, 3.68, 0.14, rx, FLOOR3_Y + 1.78, -0.48, rawTimberMat, false, true);
    rRight.rotation.x = -0.27;
  }
  for (let ly = 0.35; ly <= 2.95; ly += 0.24) {
    box(6.6, 0.055, 0.025, 6.2, FLOOR3_Y + ly, -5.66, wainscotMat, false, false);
    box(6.6, 0.055, 0.025, 6.2, FLOOR3_Y + ly, -0.14, wainscotMat, false, false);
  }
  // Exposed vertical timber studs & cross-noggings on East Gable Wall (x = 9.64) around the tall arched window!
  for (const sz of [-5.2, -4.55, -3.9, -1.9, -1.25, -0.6]) {
    box(0.12, 3.55, 0.11, 9.62, FLOOR3_Y + 1.78, sz, rawTimberMat, false, true);
  }
  for (const hy of [1.15, 2.25, 3.15]) {
    box(0.1, 0.1, 1.5, 9.62, FLOOR3_Y + hy, -4.65, rawTimberMat, false, false);
    box(0.1, 0.1, 1.5, 9.62, FLOOR3_Y + hy, -1.15, rawTimberMat, false, false);
  }
  // Upper gable header tie-beam & arched window hood frame
  box(0.14, 0.16, 5.4, 9.58, FLOOR3_Y + 3.22, -2.9, rawTimberMat, false, false);
  const winArch = createPorchArchMesh(1.85, 0.55, 0.16, rawTimberMat);
  winArch.rotation.y = Math.PI * 0.5;
  winArch.position.set(9.6, FLOOR3_Y + 2.92, -2.9);
  root.add(winArch);

  // Dramatic Draped Floral Sheer White Curtains framing the East Window (exact billowing sweep from photo!)
  const sheerCurtainMat = new THREE.MeshStandardMaterial({
    color: 0xe8e5db,
    roughness: 0.92,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });
  // Left curtain hanging straight down
  const drapeL = box(0.06, 2.55, 0.58, 9.48, FLOOR3_Y + 1.48, -3.55, sheerCurtainMat, false, false);
  drapeL.rotation.x = 0.08;
  // Right sheer floral cloth swept diagonally across & billowing outward to the right!
  const drapeR1 = box(0.06, 1.95, 0.92, 9.44, FLOOR3_Y + 1.88, -2.42, sheerCurtainMat, false, false);
  drapeR1.rotation.x = -0.36;
  const drapeR2 = box(0.06, 1.25, 0.68, 9.38, FLOOR3_Y + 1.42, -1.92, sheerCurtainMat, false, false);
  drapeR2.rotation.x = -0.58;

  // Foreground Left: Heavy Rustic Plank-Wood Bed (curved footboard/headboard + nightstands & green pitcher)
  const bedF3NE = buildBedProp(wainscotMat, sheetMat, rugGoldMat, pillowMat, burgundyVelvetMat);
  bedF3NE.position.set(4.85, FLOOR3_Y, -4.15);
  bedF3NE.rotation.y = Math.PI * 0.5;
  root.add(bedF3NE);
  addLocalCollider(4.85, -4.15, 1.05, 0.78, { ...F3_COL, surfTopY: FLOOR3_Y + 0.65 });
  addNightstand(3.55, FLOOR3_Y, -4.85, true, F3_COL);
  addNightstand(6.15, FLOOR3_Y, -4.85, true, F3_COL);
  const greenPitcher = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.3, 8), foliageLightMat);
  greenPitcher.position.set(6.28, FLOOR3_Y + 0.83, -4.78);
  root.add(greenPitcher);

  // Left of Window: Ellis's Tall Wooden Artist Easel + Charcoal Portrait Canvas + Floor Canvas + Art Chest!
  addEaselProp(8.35, FLOOR3_Y, -3.72, -1.55);
  // Tall vertical portrait painting resting on easel
  const easelCanvas = box(0.04, 1.15, 0.64, 8.32, FLOOR3_Y + 1.68, -3.72, ellisPortraitMat, true, false);
  easelCanvas.rotation.z = 0.16;
  // Second charcoal portrait canvas leaning on the floorboards at base of easel
  const floorCanvas = box(0.04, 0.92, 0.54, 8.58, FLOOR3_Y + 0.46, -3.28, ellisSketchMat, true, false);
  floorCanvas.rotation.z = 0.12;
  // Small wooden art chest of drawers & paint cans tucked behind easel
  box(0.54, 0.92, 0.72, 9.15, FLOOR3_Y + 0.46, -4.45, darkWoodMat);
  addLocalCollider(8.5, -3.85, 0.58, 0.65, F3_COL);
  for (const [cx, cz] of [[8.55, -4.1], [8.72, -4.02]]) {
    const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 8), ironMat);
    tin.position.set(cx, FLOOR3_Y + 0.09, cz);
    root.add(tin);
  }

  // Center in front of Window: Sculpted Vintage Round Wooden Artist Stool (exact 4-leg pedestal!)
  const stoolX = 8.68;
  const stoolZ = -2.65;
  const stoolSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.055, 12), rawTimberMat);
  stoolSeat.position.set(stoolX, FLOOR3_Y + 0.68, stoolZ);
  root.add(stoolSeat);
  const stoolSpindle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.58, 8), darkWoodMat);
  stoolSpindle.position.set(stoolX, FLOOR3_Y + 0.36, stoolZ);
  root.add(stoolSpindle);
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const leg = box(0.05, 0.42, 0.05, stoolX + Math.cos(ang) * 0.16, FLOOR3_Y + 0.18, stoolZ + Math.sin(ang) * 0.16, darkWoodMat, false, false);
    leg.rotation.z = -Math.cos(ang) * 0.38;
    leg.rotation.x = Math.sin(ang) * 0.38;
  }

  // Right of Window: Vintage Tapestry Armchair + Draped Jacket + Wicker Side Table + Gooseneck Studio Lamp!
  addArmchair(8.22, FLOOR3_Y, -1.48, -1.45, burgundyVelvetMat, F3_COL);
  // Folded denim/plaid jacket draped over armchair backrest
  box(0.16, 0.46, 0.42, 8.48, FLOOR3_Y + 0.86, -1.42, velvetMat, false, false);
  // Wicker side table + cream ceramic jug behind armchair
  box(0.46, 0.56, 0.46, 8.85, FLOOR3_Y + 0.28, -1.92, crateMat);
  const creamJug = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 0.28, 8), ceramicMat);
  creamJug.position.set(8.92, FLOOR3_Y + 0.7, -1.95);
  root.add(creamJug);
  // Curved Gooseneck Studio Floor Lamp shining directly onto the armchair (signature light in photo!)
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 10), ironMat);
  lampBase.position.set(8.62, FLOOR3_Y + 0.02, -0.92);
  root.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.58, 8), ironMat);
  lampStem.position.set(8.62, FLOOR3_Y + 0.8, -0.92);
  root.add(lampStem);
  const lampNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.48, 8), brassMat);
  lampNeck.position.set(8.56, FLOOR3_Y + 1.62, -1.12);
  lampNeck.rotation.x = -0.78;
  root.add(lampNeck);
  const lampCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.2, 10), ironMat);
  lampCone.position.set(8.48, FLOOR3_Y + 1.54, -1.28);
  lampCone.rotation.x = 0.42;
  root.add(lampCone);
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), warmLampMat);
  lampBulb.position.set(8.46, FLOOR3_Y + 1.46, -1.32);
  root.add(lampBulb);

  const ellisLampLight = new THREE.PointLight(0xffe0a8, 11, 10, 1.6);
  ellisLampLight.position.set(8.35, FLOOR3_Y + 1.38, -1.38);
  root.add(ellisLampLight);

  // Framed portrait + cloth-draped canvas leaning on floorboards on far right + pinned wall sketches!
  const rightFrame = box(0.56, 0.68, 0.05, 7.25, FLOOR3_Y + 0.36, -0.45, ellisPortraitMat, false, false);
  rightFrame.rotation.x = -0.16;
  for (const [sx, sy, sz, rotY] of [
    [9.56, 1.85, -4.55, Math.PI * 0.5],
    [9.56, 1.32, -4.45, Math.PI * 0.5],
    [9.56, 1.98, -1.52, Math.PI * 0.5],
    [9.56, 1.56, -1.52, Math.PI * 0.5],
    [9.56, 1.15, -1.92, Math.PI * 0.5],
    [4.4, 2.05, -5.58, 0],
    [5.35, 2.18, -5.58, 0],
    [7.45, 1.72, -0.22, 0],
  ]) {
    const sk = box(0.36, 0.46, 0.02, sx, FLOOR3_Y + sy, sz, ellisSketchMat, false, false);
    sk.rotation.y = rotY;
  }

  // --- SE Attic Dormer Bedroom ---
  box(4.6, 0.025, 3.8, 6.2, FLOOR3_Y + 0.012, 2.9, rugRedMat, false, true);
  const bedF3SE = buildBedProp(wainscotMat, sheetMat, rugRedMat, pillowMat, velvetMat);
  bedF3SE.position.set(6.2, FLOOR3_Y, 4.0);
  bedF3SE.rotation.y = Math.PI * 0.5;
  root.add(bedF3SE);
  addLocalCollider(6.2, 4.0, 1.05, 0.78, F3_COL);
  addNightstand(4.8, FLOOR3_Y, 4.7, true, F3_COL);
  addDresserWithMirror(6.2, FLOOR3_Y, 0.48, 0, F3_COL);
  addWardrobe(3.35, FLOOR3_Y, 0.85, 0, F3_COL);
  addArmchair(8.65, FLOOR3_Y, 2.2, -1.4, burgundyVelvetMat, F3_COL);
  addSteamerTrunk(7.8, FLOOR3_Y, 4.0, Math.PI * 0.5, F3_COL);
  addPottedPlant(3.4, FLOOR3_Y, 4.95, 0.85);
  addFloorLamp(8.9, FLOOR3_Y, 4.9);
  addWallPainting(8.2, FLOOR3_Y + 1.85, 0.12, 1.1, 0.76, 'z', rugBlueMat);

  // Staircase 3: Floor 3 -> Level 4 Crown Rooftop
  buildStaircase({
    xMin: S3_X_MIN,
    xMax: S3_X_MAX,
    zBot: S3_Z_BOT,
    zTop: S3_Z_TOP,
    yBot: FLOOR3_Y,
    yTop: ROOF_Y,
    steps: 17,
    runner: false,
  });

  // =========================================================================
  // 8. LEVEL 4: WALKABLE CROWN ROOFTOP OBSERVATORY + SEALED PENTHOUSE COLLIDERS
  // =========================================================================
  addSlabWithCutout(ROOF_Y - 0.08, ROOF_Y - 0.18, -F3_HW, F3_HW, -F3_HD, F3_HD, S3_X_MIN, S3_X_MAX, S3_Z_TOP, S3_Z_BOT, roofDeckMat);
  box(F3_HW * 2 + 0.5, 0.24, 0.24, 0, ROOF_Y + 0.04, F3_HD + 0.1, trimMat);
  box(F3_HW * 2 + 0.5, 0.24, 0.24, 0, ROOF_Y + 0.04, -F3_HD - 0.1, trimMat);
  box(0.24, 0.24, F3_HD * 2 + 0.5, -F3_HW - 0.1, ROOF_Y + 0.04, 0, trimMat);
  box(0.24, 0.24, F3_HD * 2 + 0.5, F3_HW + 0.1, ROOF_Y + 0.04, 0, trimMat);

  // Rooftop Stair Penthouse Enclosure with FULL ROOF_COL Colliders
  const phH = 2.6;
  const phMidX = (S3_X_MIN + S3_X_MAX) * 0.5;
  const phMidZ = (S3_Z_BOT + S3_Z_TOP) * 0.5;
  const phLen = S3_Z_BOT - S3_Z_TOP + 0.25;
  box(2.55, 0.18, phLen + 0.35, phMidX, ROOF_Y + phH + 0.09, phMidZ, slateRoofMat);
  box(0.18, phH, phLen, S3_X_MIN - 0.08, ROOF_Y + phH * 0.5, phMidZ, slateRoofMat);
  addLocalCollider(S3_X_MIN - 0.08, phMidZ, 0.14, phLen * 0.5, ROOF_COL);
  box(0.18, phH, phLen, S3_X_MAX + 0.08, ROOF_Y + phH * 0.5, phMidZ, slateRoofMat);
  addLocalCollider(S3_X_MAX + 0.08, phMidZ, 0.14, phLen * 0.5, ROOF_COL);
  box(2.35, phH, 0.18, phMidX, ROOF_Y + phH * 0.5, S3_Z_BOT + 0.08, slateRoofMat);
  addLocalCollider(phMidX, S3_Z_BOT + 0.08, 1.18, 0.14, ROOF_COL);
  box(2.35, 0.36, 0.18, phMidX, ROOF_Y + phH - 0.18, S3_Z_TOP - 0.04, slateRoofMat);
  box(0.45, phH, 0.18, S3_X_MIN + 0.16, ROOF_Y + phH * 0.5, S3_Z_TOP - 0.04, slateRoofMat);
  box(0.45, phH, 0.18, S3_X_MAX - 0.16, ROOF_Y + phH * 0.5, S3_Z_TOP - 0.04, slateRoofMat);

  const rooftopDoor = makeInteractiveDoor({
    id: 'colony_rooftop_door',
    label: 'Crown Rooftop Access Door',
    hingeX: S3_X_MIN + 0.36,
    hingeZ: S3_Z_TOP - 0.04,
    floorY: ROOF_Y,
    doorW: 1.28,
    doorH: 2.22,
    axis: 'z',
    maxAngle: 1.52,
    doorMat: darkWoodMat,
    withGlass: true,
    colOpts: ROOF_COL,
  });

  // Ornate Wrought-Iron Rooftop Perimeter Safety Railings
  const rw = F3_HW - 0.15;
  const rd = F3_HD - 0.15;
  box(rw * 2, 0.07, 0.08, 0, ROOF_Y + 0.96, rd, ironMat);
  box(rw * 2, 0.07, 0.08, 0, ROOF_Y + 0.96, -rd, ironMat);
  for (let rx = -rw; rx <= rw; rx += 0.58) {
    box(0.035, 0.94, 0.035, rx, ROOF_Y + 0.47, rd, ironMat, false, false);
    box(0.035, 0.94, 0.035, rx, ROOF_Y + 0.47, -rd, ironMat, false, false);
  }
  box(0.08, 0.07, rd * 2, -rw, ROOF_Y + 0.96, 0, ironMat);
  box(0.08, 0.07, rd * 2, rw, ROOF_Y + 0.96, 0, ironMat);
  for (let rz = -rd; rz <= rd; rz += 0.58) {
    box(0.035, 0.94, 0.035, -rw, ROOF_Y + 0.47, rz, ironMat, false, false);
    box(0.035, 0.94, 0.035, rw, ROOF_Y + 0.47, rz, ironMat, false, false);
  }
  addLocalCollider(0, rd, rw, 0.18, ROOF_COL);
  addLocalCollider(0, -rd, rw, 0.18, ROOF_COL);
  addLocalCollider(-rw, 0, 0.18, rd, ROOF_COL);
  addLocalCollider(rw, 0, 0.18, rd, ROOF_COL);

  // Rooftop Stargazing Observatory Deck, Seating, Lanterns & Planters
  const roofScope = buildTelescopeProp(brassMat, darkWoodMat);
  roofScope.position.set(6.2, ROOF_Y, -3.6);
  roofScope.rotation.y = 0.72;
  root.add(roofScope);
  addArmchair(4.4, ROOF_Y, 3.6, 0.4, darkWoodMat, ROOF_COL);
  addRoundSideTable(5.6, ROOF_Y, 3.5, true, ROOF_COL);
  addArmchair(6.4, ROOF_Y, 0.2, 1.55, darkWoodMat, ROOF_COL);
  addArmchair(-6.5, ROOF_Y, 3.2, -0.3, darkWoodMat, ROOF_COL);
  addSteamerTrunk(-7.8, ROOF_Y, -3.8, 0.4, ROOF_COL);
  addPottedPlant(-8.6, ROOF_Y, 4.6, 1.0);
  addPottedPlant(8.6, ROOF_Y, 4.6, 1.0);
  addPottedPlant(4.6, ROOF_Y, -4.6, 0.9);
  addCoachLantern(S3_X_MIN - 0.18, ROOF_Y + 1.85, S3_Z_TOP - 0.12);
  addCoachLantern(S3_X_MAX + 0.18, ROOF_Y + 1.85, S3_Z_TOP - 0.12);

  // =========================================================================
  // 9. INTERIOR LIGHTING (DISTANCE-CULLED FOR SMOOTH PERFORMANCE)
  // =========================================================================
  const foyerLight = new THREE.PointLight(0xffcb80, 7, 9, 1.6);
  foyerLight.position.set(-3.4, FLOOR1_Y + 3.1, 5.6);
  root.add(foyerLight);

  const hallLight = new THREE.PointLight(0xffcf88, 15, 25, 1.5);
  hallLight.position.set(0.5, FLOOR1_Y + 3.1, 0.0);
  root.add(hallLight);

  const upstairsLight = new THREE.PointLight(0xffd494, 13, 24, 1.5);
  upstairsLight.position.set(1.5, FLOOR2_Y + 3.0, -0.05);
  root.add(upstairsLight);

  const moonSuiteLight = new THREE.PointLight(0xffcf8a, 9, 14, 1.6);
  moonSuiteLight.position.set(7.6, FLOOR2_Y + 2.8, 4.0);
  root.add(moonSuiteLight);

  const atticLight = new THREE.PointLight(0xffd190, 14, 25, 1.5);
  atticLight.position.set(0.0, FLOOR3_Y + 2.7, 0.0);
  root.add(atticLight);

  const frontAnchor = toWorld(-3.4, 11.5);

  batchStaticGroup(root);
  root.userData.dynamic = true;

  return {
    root,
    colliders,
    doors,
    floorZones,
    warmLightAnchor: new THREE.Vector3(frontAnchor.x, baseY + 5.5, frontAnchor.z),
    update(dt, timeMode, cameraPos) {
      mainFrontDoor.update(dt);
      innerFoyerDoor.update(dt);
      basementDoor.update(dt);
      roofTerraceDoor.update(dt);
      rooftopDoor.update(dt);

      for (let i = 0; i < animatedCurtains.length; i++) {
        animatedCurtains[i].update(dt);
      }

      const dx = cameraPos ? cameraPos.x - lm.x : 0;
      const dz = cameraPos ? cameraPos.z - lm.z : 0;
      const distSq = dx * dx + dz * dz;
      const isNight = timeMode === 'night';
      const isDusk = timeMode === 'dusk';
      const lit = isNight || isDusk || distSq < 38 * 38;

      foyerLight.visible = lit;
      hallLight.visible = lit;
      upstairsLight.visible = lit;
      moonSuiteLight.visible = lit;
      atticLight.visible = lit;
      ellisLampLight.visible = lit;
      basementLight1.visible = lit;
      basementLight2.visible = lit;
      const mult = isNight ? 1.35 : isDusk ? 1.05 : 0.72;
      foyerLight.intensity = 7 * mult;
      hallLight.intensity = 15 * mult;
      upstairsLight.intensity = 13 * mult;
      moonSuiteLight.intensity = 9 * mult;
      atticLight.intensity = 14 * mult;
      ellisLampLight.intensity = 11 * mult;
      basementLight1.intensity = 12 * mult;
      basementLight2.intensity = 10 * mult;
      glassMat.emissiveIntensity = isNight ? 0.5 : isDusk ? 0.2 : 0.0;
      warmLampMat.emissiveIntensity = isNight ? 2.4 : isDusk ? 1.8 : 1.1;
    },
  };
}