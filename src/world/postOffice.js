import * as THREE from 'three';
import { batchStaticGroup } from './geometryBatcher.js';

/**
 * Builds crisp 3D stacked dimensional letters "POST" / "OFFICE" mounted on the brick facade.
 */
function buildPostOfficeBrickLetters(letterMat) {
  const group = new THREE.Group();

  const stroke = (x1, y1, x2, y2, parent) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len + 0.05, 0.055, 0.05), letterMat);
    m.position.set(mx, my, 0);
    m.rotation.z = ang;
    parent.add(m);
  };

  const glyphs = {
    P: [[0, 0, 0, 0.42], [0, 0.42, 0.24, 0.42], [0.24, 0.42, 0.24, 0.22], [0.24, 0.22, 0, 0.22]],
    O: [[0, 0, 0, 0.42], [0, 0.42, 0.26, 0.42], [0.26, 0.42, 0.26, 0], [0.26, 0, 0, 0]],
    S: [[0.25, 0.42, 0, 0.42], [0, 0.42, 0, 0.22], [0, 0.22, 0.25, 0.22], [0.25, 0.22, 0.25, 0], [0.25, 0, 0, 0]],
    T: [[0, 0.42, 0.28, 0.42], [0.14, 0, 0.14, 0.42]],
    F: [[0, 0, 0, 0.42], [0, 0.42, 0.24, 0.42], [0, 0.22, 0.2, 0.22]],
    I: [[0.08, 0, 0.08, 0.42]],
    C: [[0.25, 0.42, 0, 0.42], [0, 0.42, 0, 0], [0, 0, 0.25, 0]],
    E: [[0, 0, 0, 0.42], [0, 0.42, 0.24, 0.42], [0, 0.22, 0.2, 0.22], [0, 0, 0.24, 0]],
  };

  const drawWord = (word, startX, y) => {
    let cx = startX;
    for (const ch of word) {
      const g = new THREE.Group();
      g.position.set(cx, y, 0);
      for (const s of glyphs[ch]) {
        stroke(s[0], s[1], s[2], s[3], g);
      }
      group.add(g);
      cx += ch === 'I' ? 0.24 : 0.38;
    }
  };

  drawWord('POST', -0.72, 0.28);
  drawWord('OFFICE', -1.04, -0.28);
  return group;
}

/**
 * Builds a low-poly 3D revolver to sit inside Sheriff Boyd's desk drawer.
 */
function buildRevolverProp(steelMat, gripMat) {
  const gun = new THREE.Group();
  gun.userData.dynamic = true;

  const addPart = (mesh) => {
    mesh.userData.dynamic = true;
    gun.add(mesh);
    return mesh;
  };

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 8), steelMat);
  barrel.rotation.z = Math.PI * 0.5;
  barrel.position.set(0.09, 0.03, 0);
  addPart(barrel);

  const lug = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.014), steelMat);
  lug.position.set(0.08, 0.016, 0);
  addPart(lug);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.024), steelMat);
  frame.position.set(-0.01, 0.022, 0);
  addPart(frame);

  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 10), steelMat);
  cyl.rotation.z = Math.PI * 0.5;
  cyl.position.set(-0.005, 0.024, 0);
  addPart(cyl);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.085, 0.026), gripMat);
  grip.position.set(-0.055, -0.022, 0);
  grip.rotation.z = -0.32;
  addPart(grip);

  return gun;
}

/**
 * Builds a mid-century institutional swivel chair (teal-green or tan vinyl on chrome base).
 */
function buildOfficeChair(seatMat, chromeMat) {
  const g = new THREE.Group();

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.34, 8), chromeMat);
  stem.position.y = 0.21;
  g.add(stem);

  for (let i = 0; i < 4; i++) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.028, 0.03), chromeMat);
    leg.position.y = 0.055;
    leg.rotation.y = (i * Math.PI) / 4;
    g.add(leg);
  }

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.5), seatMat);
  seat.position.set(0, 0.42, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.03), chromeMat);
  spine.position.set(0, 0.62, -0.24);
  g.add(spine);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.38, 0.07), seatMat);
  back.position.set(0, 0.78, -0.22);
  back.castShadow = true;
  g.add(back);

  for (const sx of [-0.25, 0.25]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), chromeMat);
    post.position.set(sx, 0.53, 0.06);
    g.add(post);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.34), seatMat);
    pad.position.set(sx, 0.64, -0.02);
    g.add(pad);
  }

  return g;
}

/**
 * Builds the iconic mid-century horizontal-bar gooseneck fluorescent desk lamp seen on Boyd's desks.
 */
function buildBarDeskLamp(metalMat, chromeMat, glowMat) {
  const g = new THREE.Group();

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.18), metalMat);
  base.position.y = 0.018;
  g.add(base);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.38, 6), chromeMat);
  neck.position.set(0, 0.21, -0.03);
  neck.rotation.x = 0.18;
  g.add(neck);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.11), metalMat);
  hood.position.set(0, 0.39, 0.04);
  hood.castShadow = true;
  g.add(hood);

  const tube = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.06), glowMat);
  tube.position.set(0, 0.36, 0.04);
  g.add(tube);

  return g;
}

/**
 * Builds Sheriff Boyd's Post Office / Sheriff's Office with:
 * - Accurate exterior (brick POST OFFICE facade, tattered US flag, 3 teal/glass bays)
 * - 3-zone walkable FROM interior:
 *   1) Enclosed front postal vestibule (must pass through the open cabin door to enter Boyd's office)
 *   2) Boyd's main Sheriff's office (twin back-to-back desks, interactive revolver drawer,
 *      US traveler pin map wall, filing cabinets, venetian blinds, fluorescent fixtures)
 *   3) Large enclosed back room / holding cell accessed via the interactive backdoor
 */
export function buildExactPostOffice(lm, baseY, textures) {
  const root = new THREE.Group();
  const rotY = lm.rotY ?? Math.PI;
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = rotY;
  root.name = 'Landmark_post_office_exact';

  const FLOOR_Y = 0.24;
  const WALL_H = 3.35;
  const W = 14.4;
  const D = 10.2;

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const absCosR = Math.abs(cosR);
  const absSinR = Math.abs(sinR);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const doors = [];
  const interactables = [];
  const floorZones = [];

  // Exterior materials
  const brickMat = new THREE.MeshStandardMaterial({ map: textures.postOfficeBrick, roughness: 0.92 });
  const tealPanelMat = new THREE.MeshStandardMaterial({ color: 0x295664, roughness: 0.78 });
  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: 0xdedbd0, roughness: 0.72 });
  const darkFasciaMat = new THREE.MeshStandardMaterial({ color: 0x2e2a27, roughness: 0.88 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x6e6d66, roughness: 0.94 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x2e4229, roughness: 0.94 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x8ea6aa,
    emissive: 0xffb34d,
    emissiveIntensity: 0.0,
    roughness: 0.14,
    metalness: 0.15,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
  });
  const warmLampMat = new THREE.MeshStandardMaterial({
    color: 0xffe4ad,
    emissive: 0xffad48,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });

  // Screen-accurate interior materials
  const interiorWallMat = new THREE.MeshStandardMaterial({ color: 0x7b8077, roughness: 0.9 });
  const cinderblockMat = new THREE.MeshStandardMaterial({ color: 0x565d58, roughness: 0.94 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xafb3aa, roughness: 0.92 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x767063, roughness: 0.78 });
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0x3b3f3c, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c422d, roughness: 0.82 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x35251a, roughness: 0.8 });
  const tanSteelMat = new THREE.MeshStandardMaterial({ color: 0xb79f80, roughness: 0.62, metalness: 0.25 });
  const darkDeskSteelMat = new THREE.MeshStandardMaterial({ color: 0x453d34, roughness: 0.64, metalness: 0.28 });
  const laminateTopMat = new THREE.MeshStandardMaterial({ color: 0xc2beb0, roughness: 0.55 });
  const slateFileMat = new THREE.MeshStandardMaterial({ color: 0x4c646d, roughness: 0.58, metalness: 0.35 });
  const charcoalFileMat = new THREE.MeshStandardMaterial({ color: 0x363b3e, roughness: 0.6, metalness: 0.35 });
  const tealVinylMat = new THREE.MeshStandardMaterial({ color: 0x2b6b5d, roughness: 0.48 });
  const tanVinylMat = new THREE.MeshStandardMaterial({ color: 0xb89d76, roughness: 0.52 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8ced2, roughness: 0.25, metalness: 0.85 });
  const ironBarMat = new THREE.MeshStandardMaterial({ color: 0x26292b, roughness: 0.55, metalness: 0.75 });
  const gunSteelMat = new THREE.MeshStandardMaterial({ color: 0x454b52, roughness: 0.32, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb59449, roughness: 0.42, metalness: 0.7 });
  const blindMat = new THREE.MeshStandardMaterial({ color: 0xc8c7bd, roughness: 0.55, metalness: 0.15 });
  const corkMat = new THREE.MeshStandardMaterial({ color: 0x8f6c47, roughness: 0.94 });
  const paperWhiteMat = new THREE.MeshStandardMaterial({ color: 0xd9d5c5, roughness: 0.9 });
  const paperYellowMat = new THREE.MeshStandardMaterial({ color: 0xc9b465, roughness: 0.88 });
  const blotterMat = new THREE.MeshStandardMaterial({ color: 0x9b864f, roughness: 0.85 });
  const redToolboxMat = new THREE.MeshStandardMaterial({ color: 0x8f2c24, roughness: 0.48, metalness: 0.3 });
  const beigePlasticMat = new THREE.MeshStandardMaterial({ color: 0xd2cab4, roughness: 0.5 });
  const yellowRadioMat = new THREE.MeshStandardMaterial({ color: 0xc8a33a, roughness: 0.52 });
  const blueFanMat = new THREE.MeshStandardMaterial({ color: 0x2d6882, roughness: 0.42, metalness: 0.4 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0xcbb97e, roughness: 0.95 });
  const noticeBlueMat = new THREE.MeshStandardMaterial({ color: 0x275778, roughness: 0.65 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xaab8bc, roughness: 0.12, metalness: 0.88 });
  const fluorTubeMat = new THREE.MeshStandardMaterial({
    color: 0xeef6f0,
    emissive: 0xd9efe2,
    emissiveIntensity: 1.65,
    roughness: 0.2,
  });
  const mapBoardMat = new THREE.MeshStandardMaterial({ map: textures.sheriffMap, roughness: 0.85 });

  const box = (w, h, d, x, y, z, mat, cast = true, recv = true, parent = root, isDynamic = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    if (isDynamic || parent?.userData?.dynamic) m.userData.dynamic = true;
    parent.add(m);
    return m;
  };

  const addLocalCollider = (lx, lz, hx, hz, activeFn = null) => {
    const w = toWorld(lx, lz);
    const c = {
      x: w.x,
      z: w.z,
      hx: absCosR * hx + absSinR * hz,
      hz: absSinR * hx + absCosR * hz,
    };
    if (activeFn) c.active = activeFn;
    colliders.push(c);
  };

  const addVenetianBlinds = (cx, cy, cz, width, height, axis = 'z', slatCount = 13) => {
    if (axis === 'z') {
      box(width, 0.055, 0.055, cx, cy + height * 0.5 - 0.025, cz, whiteTrimMat, false, false);
      const step = (height - 0.1) / slatCount;
      for (let i = 0; i < slatCount; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, 0.012, 0.032), blindMat);
        slat.position.set(cx, cy + height * 0.5 - 0.08 - i * step, cz);
        slat.rotation.x = 0.28;
        root.add(slat);
      }
    } else {
      box(0.055, 0.055, width, cx, cy + height * 0.5 - 0.025, cz, whiteTrimMat, false, false);
      const step = (height - 0.1) / slatCount;
      for (let i = 0; i < slatCount; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.012, width - 0.04), blindMat);
        slat.position.set(cx, cy + height * 0.5 - 0.08 - i * step, cz);
        slat.rotation.z = 0.28;
        root.add(slat);
      }
    }
  };

  // Walkable Floor Zones
  floorZones.push({
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      if (lx >= -7.0 && lx <= 7.0 && lz >= -4.95 && lz <= 5.05) {
        return [baseY + FLOOR_Y, baseY + FLOOR_Y + 3.45];
      }
      if (lx >= -3.0 && lx <= -0.6 && lz > 5.05 && lz <= 6.4) {
        const t = Math.max(0, Math.min(1, 1 - (lz - 5.05) / 1.35));
        return baseY + t * FLOOR_Y;
      }
      return null;
    },
  });

  // =========================================================================
  // 1–6. EXTERIOR SHELL
  // =========================================================================
  box(W + 0.3, 0.85, D + 0.3, 0, -0.2, 0, concreteMat);
  box(W - 0.35, 0.06, D - 0.35, 0, FLOOR_Y - 0.03, 0, floorMat, false, true);
  box(2.1, 0.24, 1.15, -1.85, 0.12, D * 0.5 + 0.55, concreteMat);

  const fz = D * 0.5;
  const wallT = 0.26;

  // Left Brick Facade
  box(4.7, WALL_H, wallT, -4.85, FLOOR_Y + WALL_H * 0.5, fz, brickMat);
  box(4.6, WALL_H, 0.08, -4.85, FLOOR_Y + WALL_H * 0.5, fz - 0.15, interiorWallMat);
  addLocalCollider(-4.85, fz, 2.35, 0.22);

  // 3D "POST / OFFICE" letters + exterior wall lantern
  const poLetters = buildPostOfficeBrickLetters(whiteTrimMat);
  poLetters.position.set(-4.75, FLOOR_Y + 2.02, fz + 0.15);
  root.add(poLetters);
  box(0.26, 0.42, 0.12, -3.05, FLOOR_Y + 1.98, fz + 0.16, darkFasciaMat);
  box(0.16, 0.24, 0.14, -3.05, FLOOR_Y + 2.02, fz + 0.2, warmLampMat, false, false);

  // Doorway Header, Stop Rail & Transom Window
  box(1.36, 0.48, wallT, -1.86, FLOOR_Y + WALL_H - 0.24, fz, tealPanelMat);
  box(1.32, 0.09, 0.14, -1.86, FLOOR_Y + 2.415, fz, whiteTrimMat);
  box(1.24, 0.45, 0.08, -1.86, FLOOR_Y + 2.66, fz, whiteTrimMat);
  box(1.14, 0.36, 0.04, -1.86, FLOOR_Y + 2.66, fz, glassMat, false, false);
  box(0.12, WALL_H, wallT + 0.04, -2.5, FLOOR_Y + WALL_H * 0.5, fz, whiteTrimMat);
  box(0.18, WALL_H, wallT + 0.06, -1.16, FLOOR_Y + WALL_H * 0.5, fz, whiteTrimMat);

  // Right 3 Slate-Teal & Plate-Glass Bays
  const bayCenters = [0.24, 3.02, 5.8];
  const bayW = 2.68;
  for (let b = 0; b < bayCenters.length; b++) {
    const bx = bayCenters[b];
    box(bayW, 1.18, wallT, bx, FLOOR_Y + 0.59, fz, tealPanelMat);
    box(bayW + 0.04, 0.08, wallT + 0.05, bx, FLOOR_Y + 1.21, fz, whiteTrimMat);
    box(bayW, 0.5, wallT, bx, FLOOR_Y + 3.1, fz, tealPanelMat);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(bayW - 0.08, 1.62), glassMat);
    pane.position.set(bx, FLOOR_Y + 2.05, fz);
    root.add(pane);
    box(0.18, WALL_H, wallT + 0.06, bx + bayW * 0.5 + 0.05, FLOOR_Y + WALL_H * 0.5, fz, whiteTrimMat);
  }
  addLocalCollider(3.02, fz, 4.18, 0.22);

  // Evergreen Shrubs by far-right bay
  for (const [px, py, pz, r] of [
    [5.85, 0.85, fz + 0.85, 0.92],
    [5.25, 0.65, fz + 0.78, 0.68],
    [6.35, 0.7, fz + 0.72, 0.72],
    [5.85, 1.55, fz + 0.78, 0.65],
  ]) {
    const fol = new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.65, 7), pineMat);
    fol.position.set(px, py, pz);
    fol.castShadow = true;
    root.add(fol);
  }

  // Left Brick Side Wall (-X) with exact pier spans around windows at z = -2.1 and z = +1.6
  box(wallT, 1.25, D, -W * 0.5, FLOOR_Y + 0.625, 0, brickMat);
  box(wallT, 0.6, D, -W * 0.5, FLOOR_Y + 3.05, 0, brickMat);
  const leftPiers = [
    [-3.895, 2.41],
    [-0.25, 2.52],
    [3.645, 2.91],
  ];
  for (const [pz, pLen] of leftPiers) {
    box(wallT, 1.54, pLen, -W * 0.5, FLOOR_Y + 2.0, pz, brickMat);
    box(0.06, 1.54, pLen, -W * 0.5 + 0.16, FLOOR_Y + 2.0, pz, interiorWallMat, false, true);
  }
  box(0.06, 1.25, D - 0.3, -W * 0.5 + 0.16, FLOOR_Y + 0.625, 0, interiorWallMat, false, true);
  box(0.06, 0.6, D - 0.3, -W * 0.5 + 0.16, FLOOR_Y + 3.05, 0, interiorWallMat, false, true);

  for (const wz of [-2.1, 1.6]) {
    box(wallT + 0.1, 0.08, 1.26, -W * 0.5 + 0.02, FLOOR_Y + 1.25, wz, whiteTrimMat);
    box(wallT + 0.1, 0.08, 1.26, -W * 0.5 + 0.02, FLOOR_Y + 2.75, wz, whiteTrimMat);
    box(wallT + 0.08, 1.54, 0.07, -W * 0.5 + 0.02, FLOOR_Y + 2.0, wz - 0.59, whiteTrimMat);
    box(wallT + 0.08, 1.54, 0.07, -W * 0.5 + 0.02, FLOOR_Y + 2.0, wz + 0.59, whiteTrimMat);
    box(0.04, 1.46, 1.14, -W * 0.5, FLOOR_Y + 2.0, wz, glassMat, false, false);
  }
  addLocalCollider(-W * 0.5, 0, 0.22, D * 0.5);

  // Right Wall & Rear Wall
  box(wallT, WALL_H, D, W * 0.5, FLOOR_Y + WALL_H * 0.5, 0, tealPanelMat);
  box(0.08, WALL_H, D - 0.3, W * 0.5 - 0.15, FLOOR_Y + WALL_H * 0.5, 0, cinderblockMat);
  addLocalCollider(W * 0.5, 0, 0.22, D * 0.5);

  box(W, WALL_H, wallT, 0, FLOOR_Y + WALL_H * 0.5, -fz, brickMat);
  box(W - 0.3, WALL_H, 0.08, 0, FLOOR_Y + WALL_H * 0.5, -fz + 0.15, cinderblockMat);
  addLocalCollider(0, -fz, W * 0.5, 0.22);

  // Flat Overhanging Mid-Century Roof & Soffit Lights
  box(W + 1.65, 0.2, D + 1.65, 0, FLOOR_Y + WALL_H + 0.08, 0.1, whiteTrimMat);
  box(W + 1.8, 0.44, D + 1.8, 0, FLOOR_Y + WALL_H + 0.32, 0.1, darkFasciaMat);
  for (const lx of [-4.75, -1.86, 3.0]) {
    box(0.32, 0.12, 0.22, lx, FLOOR_Y + WALL_H - 0.02, fz + 0.45, warmLampMat, false, false);
  }

  // Flagpole + Wind-Rippling Tattered American Flag
  const poleX = -5.55;
  const poleZ = fz + 2.35;
  const poleH = 11.4;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.13, poleH, 10), whiteTrimMat);
  pole.position.set(poleX, poleH * 0.5 - 0.25, poleZ);
  pole.castShadow = true;
  root.add(pole);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 10), darkFasciaMat);
  collar.position.set(poleX, poleH - 1.3, poleZ);
  root.add(collar);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), ironBarMat);
  finial.position.set(poleX, poleH - 0.18, poleZ);
  root.add(finial);
  addLocalCollider(poleX, poleZ, 0.25, 0.25);

  const flagW = 2.35;
  const flagH = 1.32;
  const flagGeo = new THREE.PlaneGeometry(flagW, flagH, 14, 6);
  flagGeo.translate(flagW * 0.5, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({
    map: textures.tatteredFlag,
    transparent: true,
    alphaTest: 0.15,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.userData.dynamic = true;
  flagMesh.position.set(poleX + 0.07, poleH - 1.1, poleZ);
  flagMesh.rotation.y = -0.35;
  flagMesh.castShadow = true;
  root.add(flagMesh);
  const flagBasePos = flagGeo.attributes.position.array.slice();

  // Interactive Front Door
  const doorW = 1.24;
  const doorH = 2.38;
  const pivot = new THREE.Group();
  pivot.userData.dynamic = true;
  pivot.position.set(-2.48, FLOOR_Y, fz);
  root.add(pivot);

  const leaf = new THREE.Group();
  leaf.userData.dynamic = true;
  leaf.position.set(doorW * 0.5, 0, 0);
  pivot.add(leaf);

  box(0.11, doorH, 0.08, -doorW * 0.5 + 0.055, doorH * 0.5, 0, whiteTrimMat, true, true, leaf, true);
  box(0.11, doorH, 0.08, doorW * 0.5 - 0.055, doorH * 0.5, 0, whiteTrimMat, true, true, leaf, true);
  box(doorW, 0.14, 0.08, 0, doorH - 0.07, 0, whiteTrimMat, true, true, leaf, true);
  box(doorW, 0.18, 0.08, 0, 1.02, 0, whiteTrimMat, true, true, leaf, true);
  box(doorW, 0.2, 0.08, 0, 0.1, 0, whiteTrimMat, true, true, leaf, true);
  box(doorW - 0.22, 1.18, 0.03, 0, 1.72, 0, glassMat, false, false, leaf, true);
  box(doorW - 0.22, 0.72, 0.03, 0, 0.56, 0, glassMat, false, false, leaf, true);
  box(0.06, 0.18, 0.15, doorW * 0.38, 1.02, 0, ironBarMat, false, false, leaf, true);

  const doorWorld = toWorld(-1.86, fz);
  const poDoor = {
    id: 'post_office_front_door',
    label: "Sheriff's Office Door",
    isOpen: false,
    openAmount: 0,
    pivot,
    maxAngle: 1.58,
    worldPos: new THREE.Vector3(doorWorld.x, baseY + FLOOR_Y + 1.15, doorWorld.z),
    chime: false,
    toggle() {
      this.isOpen = !this.isOpen;
      return this.isOpen;
    },
    update(dt) {
      const target = this.isOpen ? 1 : 0;
      this.openAmount += (target - this.openAmount) * Math.min(1, dt * 7.5);
      this.pivot.rotation.y = this.openAmount * this.maxAngle;
    },
  };
  addLocalCollider(-1.86, fz, doorW * 0.5, 0.22, () => poDoor.openAmount < 0.4);
  doors.push(poDoor);

  // =========================================================================
  // 7. REDESIGNED 3-ZONE INTERIOR (VESTIBULE + BOYD'S CABIN + BIG BACK CELL ROOM)
  // =========================================================================

  // --- 7A. Ceiling, Baseboards, Window Trim, Venetian Blinds & Fluorescent Fixtures ---
  box(W - 0.3, 0.06, D - 0.3, 0, FLOOR_Y + WALL_H - 0.03, 0, ceilingMat, false, true);

  box(W - 0.36, 0.12, 0.04, 0, FLOOR_Y + 0.06, -fz + 0.21, baseboardMat, false, false);
  box(0.04, 0.12, D - 0.36, W * 0.5 - 0.21, FLOOR_Y + 0.06, 0, baseboardMat, false, false);
  box(0.04, 0.12, D - 0.36, -W * 0.5 + 0.21, FLOOR_Y + 0.06, 0, baseboardMat, false, false);

  for (const bx of bayCenters) {
    box(bayW, 1.18, 0.06, bx, FLOOR_Y + 0.59, fz - 0.15, interiorWallMat, false, true);
    box(bayW, 0.5, 0.06, bx, FLOOR_Y + 3.1, fz - 0.15, interiorWallMat, false, true);
    box(bayW + 0.04, 0.08, 0.1, bx, FLOOR_Y + 1.21, fz - 0.18, whiteTrimMat, false, true);
    box(bayW + 0.04, 0.07, 0.08, bx, FLOOR_Y + 2.86, fz - 0.17, whiteTrimMat, false, false);
    addVenetianBlinds(bx, FLOOR_Y + 2.04, fz - 0.18, bayW - 0.14, 1.56, 'z', 14);
  }
  for (const wz of [-2.1, 1.6]) {
    addVenetianBlinds(-W * 0.5 + 0.2, FLOOR_Y + 2.0, wz, 1.1, 1.4, 'x', 11);
  }

  const addFluorescentFixture = (fx, fzPos, rotYFixture = 0) => {
    const fg = new THREE.Group();
    fg.position.set(fx, FLOOR_Y + WALL_H - 0.09, fzPos);
    fg.rotation.y = rotYFixture;
    box(0.24, 0.07, 1.45, 0, 0, 0, whiteTrimMat, false, false, fg);
    box(0.045, 0.035, 1.32, -0.05, -0.045, 0, fluorTubeMat, false, false, fg);
    box(0.045, 0.035, 1.32, 0.05, -0.045, 0, fluorTubeMat, false, false, fg);
    root.add(fg);
  };
  // Main office fixtures
  addFluorescentFixture(0.4, 2.0, 0);
  addFluorescentFixture(2.9, 2.0, 0);
  addFluorescentFixture(5.4, 2.0, 0);
  // Vestibule fixture
  addFluorescentFixture(-4.2, 2.6, 0);
  // Big back room / cell fixtures
  addFluorescentFixture(-3.2, -3.1, Math.PI * 0.5);
  addFluorescentFixture(2.8, -3.1, Math.PI * 0.5);

  // --- 7B. Enclosed Front Entry Vestibule / Public Postal Lobby (x: -7.0..-1.15, z: +0.55..+4.95) ---
  const partX = -1.15;
  const backWallZ = -1.35; // Interior wall separating Boyd's office from the big back room / cell

  // Protective Talisman Stone beside the front door inside the vestibule
  const talisman = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.13, 0),
    new THREE.MeshStandardMaterial({ color: 0x8a877a, roughness: 0.9 })
  );
  talisman.scale.set(0.9, 1.25, 0.45);
  talisman.position.set(-2.68, FLOOR_Y + 1.56, fz - 0.22);
  root.add(talisman);

  // Solid Front-Vestibule Back Wall at z = +0.55 (x: -7.05..-1.07)
  // Encloses the lobby so players MUST pass through Boyd's open cabin doorway instead of walking around it
  box(5.98, WALL_H, 0.16, -4.06, FLOOR_Y + WALL_H * 0.5, 0.55, interiorWallMat);
  box(5.9, 0.12, 0.04, -4.06, FLOOR_Y + 0.06, 0.65, baseboardMat, false, false);
  box(5.9, 0.12, 0.04, -4.06, FLOOR_Y + 0.06, 0.45, baseboardMat, false, false);
  addLocalCollider(-4.06, 0.55, 2.99, 0.16);

  // Cabin Partition Wall at x = -1.15 (runs continuously from z = +4.95 to backWallZ = -1.35)
  // Section 1: Pass-through interior window bay (z: +2.05..+4.95)
  box(0.16, 1.12, 2.9, partX, FLOOR_Y + 0.56, 3.5, interiorWallMat);
  box(0.22, 0.08, 2.92, partX, FLOOR_Y + 1.14, 3.5, whiteTrimMat);
  box(0.2, 0.07, 2.92, partX, FLOOR_Y + 2.81, 3.5, whiteTrimMat);
  box(0.16, 0.55, 2.9, partX, FLOOR_Y + WALL_H - 0.275, 3.5, interiorWallMat);
  box(0.18, 1.72, 0.1, partX, FLOOR_Y + 1.98, 4.92, whiteTrimMat);
  box(0.18, 1.72, 0.1, partX, FLOOR_Y + 1.98, 2.08, whiteTrimMat);
  box(0.03, 1.66, 2.74, partX, FLOOR_Y + 1.98, 3.5, glassMat, false, false);
  addVenetianBlinds(partX + 0.11, FLOOR_Y + 2.44, 3.5, 2.66, 0.66, 'x', 7);
  addLocalCollider(partX, 3.5, 0.16, 1.45);

  // Section 2: Open Cabin Doorway (z: +0.68..+2.02) — sole entrance into Boyd's office
  box(0.16, 0.44, 1.38, partX, FLOOR_Y + WALL_H - 0.22, 1.35, interiorWallMat);
  box(0.18, 0.1, 1.34, partX, FLOOR_Y + 2.43, 1.35, whiteTrimMat);
  box(0.18, 0.46, 1.3, partX, FLOOR_Y + 2.7, 1.35, whiteTrimMat);
  box(0.03, 0.36, 1.18, partX, FLOOR_Y + 2.7, 1.35, glassMat, false, false);
  box(0.18, WALL_H, 0.1, partX, FLOOR_Y + WALL_H * 0.5, 0.64, whiteTrimMat);

  // Open glass door swung 85 deg into the vestibule (-X)
  const intDoor = new THREE.Group();
  intDoor.position.set(partX - 0.06, FLOOR_Y, 2.0);
  intDoor.rotation.y = 1.48;
  box(0.07, 2.38, 0.1, 0, 1.19, -0.05, whiteTrimMat, true, true, intDoor);
  box(0.07, 2.38, 0.1, 0, 1.19, -1.16, whiteTrimMat, true, true, intDoor);
  box(0.07, 0.14, 1.2, 0, 2.31, -0.6, whiteTrimMat, true, true, intDoor);
  box(0.07, 0.2, 1.2, 0, 0.96, -0.6, whiteTrimMat, true, true, intDoor);
  box(0.07, 0.22, 1.2, 0, 0.11, -0.6, whiteTrimMat, true, true, intDoor);
  box(0.025, 1.16, 0.98, 0, 1.66, -0.6, glassMat, false, false, intDoor);
  box(0.025, 0.64, 0.98, 0, 0.54, -0.6, glassMat, false, false, intDoor);
  root.add(intDoor);

  // Section 3: Cabin Partition Stub (z: -1.43..+0.64) connecting seamlessly to rear office wall
  box(0.16, WALL_H, 2.07, partX, FLOOR_Y + WALL_H * 0.5, -0.395, interiorWallMat);
  addLocalCollider(partX, -0.395, 0.16, 1.04);

  // Dual-head emergency light, clipboards, light switch & water cooler on office side of stub
  box(0.16, 0.22, 0.26, partX + 0.14, FLOOR_Y + 2.86, 0.2, beigePlasticMat, false, false);
  for (const ez of [0.1, 0.3]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.1, 8), whiteTrimMat);
    head.rotation.z = Math.PI * 0.5;
    head.position.set(partX + 0.16, FLOOR_Y + 3.02, ez);
    root.add(head);
  }
  for (const cz of [-0.08, 0.28]) {
    box(0.02, 0.34, 0.25, partX + 0.095, FLOOR_Y + 2.02, cz, darkWoodMat, false, false);
    box(0.024, 0.28, 0.21, partX + 0.1, FLOOR_Y + 2.0, cz, paperWhiteMat, false, false);
    box(0.03, 0.035, 0.09, partX + 0.105, FLOOR_Y + 2.16, cz, chromeMat, false, false);
  }
  box(0.02, 0.12, 0.08, partX + 0.09, FLOOR_Y + 1.45, 0.45, whiteTrimMat, false, false);

  box(0.42, 0.98, 0.44, partX + 0.32, FLOOR_Y + 0.49, -0.1, beigePlasticMat);
  box(0.44, 0.06, 0.46, partX + 0.32, FLOOR_Y + 1.0, -0.1, chromeMat);
  addLocalCollider(partX + 0.32, -0.1, 0.26, 0.26);

  // Public Postal Counter inside enclosed Vestibule (flush against z = +0.55 back wall)
  box(0.72, 1.04, 2.9, -4.65, FLOOR_Y + 0.52, 2.08, woodMat);
  box(0.82, 0.07, 3.0, -4.65, FLOOR_Y + 1.06, 2.08, laminateTopMat);
  addLocalCollider(-4.65, 2.08, 0.44, 1.52);

  // Brass PO box bank on solid front-left pier (z: 2.5..4.7, clear of window at z = 1.6)
  box(0.3, 1.55, 2.2, -6.82, FLOOR_Y + 1.55, 3.6, darkWoodMat);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      box(
        0.04,
        0.25,
        0.32,
        -6.65,
        FLOOR_Y + 1.02 + row * 0.33,
        2.8 + col * 0.4,
        brassMat,
        false,
        false
      );
    }
  }
  // Lobby trash/mail-drop bin tucked cleanly by the vestibule back wall
  box(0.46, 0.88, 0.46, -3.55, FLOOR_Y + 0.44, 0.95, beigePlasticMat);
  box(0.48, 0.18, 0.48, -3.55, FLOOR_Y + 0.96, 0.95, beigePlasticMat);
  addLocalCollider(-3.55, 0.95, 0.26, 0.26);

  // --- 7C. Radio & Red Toolbox Side Table (Under Interior Pass-Through Window) ---
  const sideTableX = -0.68;
  const sideTableZ = 3.45;
  box(0.72, 0.05, 2.25, sideTableX, FLOOR_Y + 0.74, sideTableZ, laminateTopMat);
  for (const lz of [-1.02, 1.02]) {
    box(0.64, 0.72, 0.05, sideTableX, FLOOR_Y + 0.36, sideTableZ + lz, darkDeskSteelMat);
  }
  addLocalCollider(sideTableX, sideTableZ, 0.4, 1.16);

  box(0.24, 0.22, 0.48, sideTableX + 0.04, FLOOR_Y + 0.88, 2.85, redToolboxMat);
  box(0.04, 0.05, 0.16, sideTableX + 0.04, FLOOR_Y + 1.01, 2.85, chromeMat, false, false);
  box(0.32, 0.18, 0.44, sideTableX + 0.02, FLOOR_Y + 0.86, 3.85, charcoalFileMat);
  box(0.03, 0.09, 0.32, sideTableX + 0.18, FLOOR_Y + 0.88, 3.85, beigePlasticMat, false, false);
  const sideLamp = buildBarDeskLamp(charcoalFileMat, chromeMat, warmLampMat);
  sideLamp.position.set(sideTableX + 0.08, FLOOR_Y + 0.77, 4.25);
  sideLamp.rotation.y = Math.PI * 0.5;
  root.add(sideLamp);
  box(0.44, 0.36, 0.42, sideTableX, FLOOR_Y + 0.18, 3.15, corkMat);
  box(0.4, 0.32, 0.38, sideTableX, FLOOR_Y + 0.16, 3.75, corkMat);

  // --- 7D. Twin Back-to-Back Center Desks (Boyd's Desk + Deputy Desk) ---
  const deskX = 2.55;
  const deskZ = 1.15;

  box(2.02, 0.06, 1.0, deskX, FLOOR_Y + 0.75, deskZ, laminateTopMat);
  box(0.56, 0.72, 0.92, deskX - 0.68, FLOOR_Y + 0.36, deskZ, darkDeskSteelMat);
  for (let d = 0; d < 3; d++) {
    box(0.14, 0.025, 0.03, deskX - 0.68, FLOOR_Y + 0.18 + d * 0.22, deskZ - 0.47, chromeMat, false, false);
  }
  box(0.56, 0.52, 0.92, deskX + 0.68, FLOOR_Y + 0.26, deskZ, darkDeskSteelMat);
  box(0.14, 0.025, 0.03, deskX + 0.68, FLOOR_Y + 0.36, deskZ - 0.47, chromeMat, false, false);
  box(0.8, 0.58, 0.05, deskX, FLOOR_Y + 0.42, deskZ + 0.42, darkDeskSteelMat);

  const desk2Z = deskZ + 1.01;
  box(2.02, 0.06, 1.0, deskX, FLOOR_Y + 0.75, desk2Z, laminateTopMat);
  box(0.56, 0.72, 0.92, deskX - 0.68, FLOOR_Y + 0.36, desk2Z, tanSteelMat);
  box(0.56, 0.72, 0.92, deskX + 0.68, FLOOR_Y + 0.36, desk2Z, tanSteelMat);
  box(0.8, 0.58, 0.05, deskX, FLOOR_Y + 0.42, desk2Z - 0.42, tanSteelMat);
  for (let d = 0; d < 3; d++) {
    box(0.14, 0.025, 0.03, deskX - 0.68, FLOOR_Y + 0.18 + d * 0.22, desk2Z + 0.47, chromeMat, false, false);
    box(0.14, 0.025, 0.03, deskX + 0.68, FLOOR_Y + 0.18 + d * 0.22, desk2Z + 0.47, chromeMat, false, false);
  }
  addLocalCollider(deskX, (deskZ + desk2Z) * 0.5, 1.06, 1.06);

  // Interactive Sliding Revolver Drawer
  const drawerGroup = new THREE.Group();
  drawerGroup.userData.dynamic = true;
  drawerGroup.position.set(deskX + 0.68, FLOOR_Y + 0.61, deskZ);
  root.add(drawerGroup);

  box(0.52, 0.03, 0.86, 0, -0.07, 0, darkWoodMat, false, true, drawerGroup, true);
  box(0.52, 0.16, 0.04, 0, 0, -0.43, darkDeskSteelMat, true, true, drawerGroup, true);
  box(0.04, 0.14, 0.86, -0.24, -0.01, 0, darkWoodMat, false, true, drawerGroup, true);
  box(0.04, 0.14, 0.86, 0.24, -0.01, 0, darkWoodMat, false, true, drawerGroup, true);
  box(0.52, 0.14, 0.04, 0, -0.01, 0.43, darkWoodMat, false, true, drawerGroup, true);
  box(0.14, 0.028, 0.04, 0, 0, -0.46, chromeMat, false, false, drawerGroup, true);

  const revolverMesh = buildRevolverProp(gunSteelMat, darkWoodMat);
  revolverMesh.position.set(0.02, -0.035, -0.14);
  revolverMesh.rotation.set(Math.PI * 0.5, 0.35, 0);
  drawerGroup.add(revolverMesh);

  for (let c = 0; c < 5; c++) {
    const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.032, 6), brassMat);
    bullet.userData.dynamic = true;
    bullet.rotation.z = Math.PI * 0.5;
    bullet.position.set(-0.14, -0.048, -0.22 + c * 0.022);
    drawerGroup.add(bullet);
  }

  const drawerWorld = toWorld(deskX + 0.68, deskZ - 0.55);
  const boydDrawer = {
    id: 'boyd_revolver_drawer',
    label: "Boyd's Desk Drawer",
    isOpen: false,
    openAmount: 0,
    hasRevolver: true,
    group: drawerGroup,
    revolverMesh,
    worldPos: new THREE.Vector3(drawerWorld.x, baseY + FLOOR_Y + 0.65, drawerWorld.z),
    toggle() {
      this.isOpen = !this.isOpen;
      return this.isOpen;
    },
    takeRevolver() {
      if (!this.isOpen || !this.hasRevolver) return false;
      this.hasRevolver = false;
      this.revolverMesh.visible = false;
      return true;
    },
    update(dt) {
      const target = this.isOpen ? 1 : 0;
      this.openAmount += (target - this.openAmount) * Math.min(1, dt * 8.0);
      this.group.position.z = deskZ - this.openAmount * 0.44;
    },
  };
  doors.push(boydDrawer);
  interactables.push(boydDrawer);

  // Desktop Props
  const deskTopY = FLOOR_Y + 0.78;
  box(0.86, 0.012, 0.54, deskX - 0.05, deskTopY + 0.006, deskZ - 0.14, blotterMat, false, true);
  box(0.22, 0.09, 0.24, deskX - 0.52, deskTopY + 0.045, deskZ + 0.22, beigePlasticMat);
  box(0.26, 0.045, 0.06, deskX - 0.52, deskTopY + 0.11, deskZ + 0.18, beigePlasticMat);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.07, 0.06, 10), darkWoodMat);
  bowl.position.set(deskX + 0.15, deskTopY + 0.03, deskZ + 0.16);
  root.add(bowl);

  const carouselStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 6), chromeMat);
  carouselStem.position.set(deskX + 0.62, deskTopY + 0.11, deskZ + 0.06);
  root.add(carouselStem);
  const carouselRing = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.016, 10), chromeMat);
  carouselRing.position.set(deskX + 0.62, deskTopY + 0.18, deskZ + 0.06);
  root.add(carouselRing);

  const lamp1 = buildBarDeskLamp(charcoalFileMat, chromeMat, warmLampMat);
  lamp1.position.set(deskX + 0.76, deskTopY, deskZ - 0.22);
  lamp1.rotation.y = -0.65;
  root.add(lamp1);
  const lamp2 = buildBarDeskLamp(charcoalFileMat, chromeMat, warmLampMat);
  lamp2.position.set(deskX - 0.74, deskTopY, desk2Z + 0.2);
  lamp2.rotation.y = 2.4;
  root.add(lamp2);

  box(0.28, 0.05, 0.21, deskX - 0.78, deskTopY + 0.025, deskZ - 0.16, darkWoodMat);
  box(0.26, 0.04, 0.19, deskX - 0.77, deskTopY + 0.07, deskZ - 0.15, tealVinylMat);
  box(0.14, 0.09, 0.1, deskX + 0.35, deskTopY + 0.045, deskZ - 0.26, charcoalFileMat);

  const globeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.04, 8), chromeMat);
  globeBase.position.set(deskX + 0.55, deskTopY + 0.02, desk2Z + 0.22);
  root.add(globeBase);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), slateFileMat);
  globe.position.set(deskX + 0.55, deskTopY + 0.16, desk2Z + 0.22);
  root.add(globe);

  box(0.48, 0.09, 0.38, deskX - 0.05, deskTopY + 0.045, desk2Z + 0.08, blanketMat);

  const boydChair = buildOfficeChair(tealVinylMat, chromeMat);
  boydChair.position.set(deskX - 0.08, FLOOR_Y, deskZ - 0.88);
  boydChair.rotation.y = 0.15;
  root.add(boydChair);
  addLocalCollider(deskX - 0.08, deskZ - 0.88, 0.32, 0.32);

  const deputyChair = buildOfficeChair(tealVinylMat, chromeMat);
  deputyChair.position.set(deskX + 0.12, FLOOR_Y, desk2Z + 0.88);
  deputyChair.rotation.y = Math.PI - 0.22;
  root.add(deputyChair);
  addLocalCollider(deskX + 0.12, desk2Z + 0.88, 0.32, 0.32);

  // --- 7E. Front-Window Clerk Desk & Corner Pleated Floor Lamp ---
  box(1.52, 0.05, 0.74, 4.65, FLOOR_Y + 0.74, 4.35, laminateTopMat);
  box(0.46, 0.72, 0.68, 5.12, FLOOR_Y + 0.36, 4.35, tanSteelMat);
  box(0.05, 0.72, 0.68, 3.94, FLOOR_Y + 0.36, 4.35, tanSteelMat);
  addLocalCollider(4.65, 4.35, 0.8, 0.42);
  for (let t = 0; t < 5; t++) {
    box(0.32, 0.05, 0.26, 5.05, FLOOR_Y + 0.8 + t * 0.095, 4.32, charcoalFileMat);
  }
  const tanChair = buildOfficeChair(tanVinylMat, chromeMat);
  tanChair.position.set(4.55, FLOOR_Y, 3.55);
  tanChair.rotation.y = -0.35;
  root.add(tanChair);
  addLocalCollider(4.55, 3.55, 0.32, 0.32);

  const flX = 6.52;
  const flZ = 4.48;
  const flBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.04, 10), brassMat);
  flBase.position.set(flX, FLOOR_Y + 0.02, flZ);
  root.add(flBase);
  const flPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.48, 8), brassMat);
  flPole.position.set(flX, FLOOR_Y + 0.76, flZ);
  root.add(flPole);
  const flShade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.34, 12), warmLampMat);
  flShade.position.set(flX, FLOOR_Y + 1.56, flZ);
  root.add(flShade);

  // --- 7F. Right Cinderblock Wall (+X): US Traveler Pin Map, Credenza & Filing Cabinets ---
  const mapWallX = W * 0.5 - 0.21;
  const mapZ = 1.65;
  const mapY = FLOOR_Y + 2.02;

  box(0.03, 0.14, 0.96, mapWallX, mapY + 0.96, mapZ, noticeBlueMat, false, false);
  box(0.04, 1.64, 2.58, mapWallX, mapY, mapZ, whiteTrimMat);
  box(0.05, 1.54, 2.48, mapWallX - 0.01, mapY, mapZ, corkMat, false, true);

  const mapBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 1.08), mapBoardMat);
  mapBoard.rotation.y = -Math.PI * 0.5;
  mapBoard.position.set(mapWallX - 0.042, mapY + 0.14, mapZ + 0.06);
  root.add(mapBoard);

  const boardNotes = [
    [0.015, 0.28, 0.22, -0.46, 0.76, paperYellowMat, 0.06],
    [0.015, 0.34, 0.24, -0.44, 0.42, paperWhiteMat, -0.08],
    [0.015, 0.24, 0.2, -0.52, 0.12, paperYellowMat, 0.12],
    [0.015, 0.3, 0.26, -0.46, -0.35, paperWhiteMat, -0.04],
    [0.015, 0.22, 0.22, 0.38, -0.96, paperWhiteMat, 0.25],
    [0.015, 0.26, 0.2, 0.02, -0.98, paperWhiteMat, -0.18],
    [0.015, 0.42, 0.22, -0.46, -0.96, paperYellowMat, 0.04],
  ];
  for (const [bw, bh, bd, dy, dz, mat, rotX] of boardNotes) {
    const note = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    note.position.set(mapWallX - 0.044, mapY + dy, mapZ + dz);
    note.rotation.x = rotX;
    root.add(note);
  }

  const pinColors = [0xd93829, 0xf2c94c, 0x2f80ed, 0x27ae60];
  const pinCoords = [
    [-0.58, 0.28], [-0.42, -0.12], [-0.22, 0.18], [0.04, -0.22],
    [0.18, 0.14], [0.36, 0.04], [0.54, 0.26], [0.62, -0.16],
    [-0.08, 0.34], [0.42, -0.28], [-0.34, -0.24], [0.26, 0.3],
  ];
  pinCoords.forEach(([pz, py], idx) => {
    const pinMat = new THREE.MeshStandardMaterial({ color: pinColors[idx % pinColors.length], roughness: 0.4 });
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), pinMat);
    pin.position.set(mapWallX - 0.056, mapY + 0.14 + py, mapZ + 0.06 + pz);
    root.add(pin);
  });

  const credX = 6.62;
  box(0.68, 0.84, 2.35, credX, FLOOR_Y + 0.42, mapZ, darkDeskSteelMat);
  box(0.72, 0.05, 2.4, credX, FLOOR_Y + 0.86, mapZ, laminateTopMat);
  addLocalCollider(credX, mapZ, 0.4, 1.24);

  box(0.28, 0.14, 0.34, credX - 0.04, FLOOR_Y + 0.95, mapZ - 0.18, yellowRadioMat);
  for (const ty of [0.96, 1.18]) {
    box(0.32, 0.12, 0.42, credX - 0.02, FLOOR_Y + ty, mapZ + 0.58, darkWoodMat);
    box(0.26, 0.02, 0.36, credX - 0.02, FLOOR_Y + ty - 0.03, mapZ + 0.58, paperWhiteMat, false, false);
  }
  for (const [px, pz] of [[-0.14, -0.19], [0.14, -0.19], [-0.14, 0.19], [0.14, 0.19]]) {
    box(0.02, 0.38, 0.02, credX - 0.02 + px, FLOOR_Y + 1.06, mapZ + 0.58 + pz, chromeMat, false, false);
  }
  const thermos = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.055, 0.34, 10), chromeMat);
  thermos.position.set(credX - 0.04, FLOOR_Y + 1.05, mapZ - 0.82);
  root.add(thermos);

  const filePositions = [
    [-0.15, slateFileMat],
    [-0.82, charcoalFileMat],
  ];
  for (const [fzCab, cabMat] of filePositions) {
    box(0.64, 1.38, 0.56, 6.62, FLOOR_Y + 0.69, fzCab, cabMat);
    for (let d = 0; d < 4; d++) {
      const dy = FLOOR_Y + 0.2 + d * 0.32;
      box(0.02, 0.06, 0.14, 6.29, dy + 0.06, fzCab, paperWhiteMat, false, false);
      box(0.04, 0.025, 0.14, 6.28, dy - 0.03, fzCab, chromeMat, false, false);
    }
  }
  addLocalCollider(6.62, -0.48, 0.38, 0.68);

  const fanBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.08, 8), blueFanMat);
  fanBase.position.set(6.58, FLOOR_Y + 1.42, -0.15);
  root.add(fanBase);
  const fanCage = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 12), blueFanMat);
  fanCage.rotation.z = Math.PI * 0.5;
  fanCage.position.set(6.55, FLOOR_Y + 1.66, -0.15);
  root.add(fanCage);

  const cabLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.24, 8), slateFileMat);
  cabLampBase.position.set(6.58, FLOOR_Y + 1.5, -0.82);
  root.add(cabLampBase);
  const cabLampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.24, 10), warmLampMat);
  cabLampShade.position.set(6.58, FLOOR_Y + 1.72, -0.82);
  root.add(cabLampShade);

  // --- 7G. Interior Rear Office Wall (z = -1.35) & Interactive Back Room / Cell Door ---
  // Separates Boyd's office from the big enclosed Back Room / Cell
  // Left wall segment: x = -1.15..+1.54
  box(2.69, WALL_H, 0.18, 0.195, FLOOR_Y + WALL_H * 0.5, backWallZ, cinderblockMat);
  addLocalCollider(0.195, backWallZ, 1.35, 0.16);

  // Doorway header & jambs: x = +1.54..+2.66 (width 1.12m)
  box(1.16, 0.97, 0.18, 2.1, FLOOR_Y + 2.865, backWallZ, cinderblockMat);
  box(1.16, 0.09, 0.22, 2.1, FLOOR_Y + 2.41, backWallZ, whiteTrimMat);
  box(0.09, 2.44, 0.22, 1.54, FLOOR_Y + 1.22, backWallZ, whiteTrimMat);
  box(0.09, 2.44, 0.22, 2.66, FLOOR_Y + 1.22, backWallZ, whiteTrimMat);

  // Right wall segment: x = +2.66..+7.05
  box(4.39, WALL_H, 0.18, 4.855, FLOOR_Y + WALL_H * 0.5, backWallZ, cinderblockMat);
  addLocalCollider(4.855, backWallZ, 2.2, 0.16);

  // Office-side fixtures on z = -1.35 wall: slatted mail/key rack, wall clock & floor-to-ceiling cubby grid
  box(1.45, 0.85, 0.14, 0.18, FLOOR_Y + 1.98, backWallZ + 0.15, darkWoodMat);
  for (let r = 0; r < 5; r++) {
    box(1.38, 0.025, 0.16, 0.18, FLOOR_Y + 1.66 + r * 0.16, backWallZ + 0.17, woodMat, false, false);
  }
  box(0.38, 0.38, 0.09, -0.15, FLOOR_Y + 2.84, backWallZ + 0.13, charcoalFileMat, false, false);
  box(0.32, 0.32, 0.02, -0.15, FLOOR_Y + 2.84, backWallZ + 0.18, paperWhiteMat, false, false);
  box(0.02, 0.11, 0.02, -0.15, FLOOR_Y + 2.89, backWallZ + 0.195, ironBarMat, false, false);
  box(0.09, 0.02, 0.02, -0.11, FLOOR_Y + 2.84, backWallZ + 0.195, ironBarMat, false, false);

  // Tall dark-wood/black floor-to-ceiling mail sorting cubby grid (6 cols x 8 rows) on office side
  const gridCenterX = 4.65;
  const gridZ = backWallZ + 0.27;
  box(2.36, 2.55, 0.34, gridCenterX, FLOOR_Y + 1.275, gridZ, darkWoodMat);
  for (let col = 0; col <= 6; col++) {
    box(0.035, 2.52, 0.36, gridCenterX - 1.16 + col * 0.386, FLOOR_Y + 1.275, gridZ + 0.02, ironBarMat, false, false);
  }
  for (let row = 0; row <= 8; row++) {
    box(2.36, 0.032, 0.36, gridCenterX, FLOOR_Y + 0.08 + row * 0.31, gridZ + 0.02, ironBarMat, false, false);
  }
  addLocalCollider(gridCenterX, gridZ, 1.22, 0.22);

  // Openable Back Room / Cell Door (swings inward into the big back room along -Z)
  const backDoorW = 1.06;
  const backDoorH = 2.36;
  const backDoorPivot = new THREE.Group();
  backDoorPivot.userData.dynamic = true;
  backDoorPivot.position.set(1.57, FLOOR_Y, backWallZ);
  root.add(backDoorPivot);

  box(backDoorW, backDoorH, 0.07, backDoorW * 0.5, backDoorH * 0.5, 0, interiorWallMat, true, true, backDoorPivot, true);
  box(backDoorW, 0.08, 0.08, backDoorW * 0.5, backDoorH - 0.04, 0, whiteTrimMat, true, true, backDoorPivot, true);
  box(backDoorW, 0.08, 0.08, backDoorW * 0.5, 0.04, 0, whiteTrimMat, true, true, backDoorPivot, true);
  // Reinforced upper observation glass pane
  box(0.62, 0.68, 0.09, backDoorW * 0.5, 1.76, 0, whiteTrimMat, false, false, backDoorPivot, true);
  box(0.52, 0.58, 0.1, backDoorW * 0.5, 1.76, 0, glassMat, false, false, backDoorPivot, true);
  // Door handle on both sides
  box(0.06, 0.06, 0.15, backDoorW - 0.12, 1.04, 0, chromeMat, false, false, backDoorPivot, true);

  const backDoorWorld = toWorld(2.1, backWallZ);
  const backCellDoor = {
    id: 'back_cell_door',
    label: 'Back Cell Room Door',
    isOpen: false,
    openAmount: 0,
    pivot: backDoorPivot,
    maxAngle: 1.55, // Swings inward into the big back room (-Z)
    worldPos: new THREE.Vector3(backDoorWorld.x, baseY + FLOOR_Y + 1.15, backDoorWorld.z),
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
  addLocalCollider(2.1, backWallZ, backDoorW * 0.5, 0.16, () => backCellDoor.openAmount < 0.4);
  doors.push(backCellDoor);

  // --- 7H. Big Enclosed Back Room / Holding Cell (x: -7.0..+7.0, z: -4.95..-1.35 + West Wing to z: +0.55) ---
  const rearWallZ = -fz + 0.22;

  // Iron cot, mattress & folded blanket along the rear-right corner
  box(1.98, 0.36, 0.88, 5.45, FLOOR_Y + 0.18, -4.28, ironBarMat);
  box(1.9, 0.12, 0.8, 5.45, FLOOR_Y + 0.42, -4.28, whiteTrimMat);
  box(0.56, 0.08, 0.74, 6.04, FLOOR_Y + 0.51, -4.28, blanketMat);
  addLocalCollider(5.45, -4.28, 1.02, 0.48);

  // Institutional stainless utility sink & mirror on rear wall
  box(0.68, 0.18, 0.46, 3.15, FLOOR_Y + 0.86, rearWallZ + 0.25, chromeMat);
  box(0.14, 0.84, 0.16, 3.15, FLOOR_Y + 0.42, rearWallZ + 0.22, charcoalFileMat);
  box(0.54, 0.68, 0.04, 3.15, FLOOR_Y + 1.62, rearWallZ + 0.04, mirrorMat, false, false);
  addLocalCollider(3.15, rearWallZ + 0.25, 0.38, 0.28);

  // Heavy institutional steel table & chair in the big back room
  box(1.45, 0.05, 0.82, -0.45, FLOOR_Y + 0.74, -4.15, laminateTopMat);
  for (const [lx, lz] of [[-0.66, -0.35], [0.66, -0.35], [-0.66, 0.35], [0.66, 0.35]]) {
    box(0.05, 0.72, 0.05, -0.45 + lx, FLOOR_Y + 0.36, -4.15 + lz, charcoalFileMat);
  }
  addLocalCollider(-0.45, -4.15, 0.76, 0.46);

  const cellChair = buildOfficeChair(charcoalFileMat, chromeMat);
  cellChair.position.set(-0.45, FLOOR_Y, -3.28);
  cellChair.rotation.y = Math.PI;
  root.add(cellChair);
  addLocalCollider(-0.45, -3.28, 0.32, 0.32);

  // Steel storage shelving & supply boxes in the back-west wing
  const addStorageShelf = (sx, sz, rotYVal = 0) => {
    const sg = new THREE.Group();
    sg.position.set(sx, FLOOR_Y, sz);
    sg.rotation.y = rotYVal;
    for (const [px, pz] of [[-0.68, -0.22], [0.68, -0.22], [-0.68, 0.22], [0.68, 0.22]]) {
      box(0.04, 1.95, 0.04, px, 0.975, pz, charcoalFileMat, true, true, sg);
    }
    for (const sy of [0.18, 0.74, 1.3, 1.88]) {
      box(1.4, 0.04, 0.48, 0, sy, 0, slateFileMat, true, true, sg);
    }
    box(0.42, 0.32, 0.38, -0.36, 0.92, 0, corkMat, true, true, sg);
    box(0.38, 0.28, 0.36, 0.32, 0.9, 0, corkMat, true, true, sg);
    box(0.46, 0.3, 0.38, -0.1, 1.47, 0, beigePlasticMat, true, true, sg);
    root.add(sg);
  };
  addStorageShelf(-5.0, rearWallZ + 0.32, 0);
  addLocalCollider(-5.0, rearWallZ + 0.32, 0.74, 0.28);

  addStorageShelf(-6.55, -0.35, Math.PI * 0.5);
  addLocalCollider(-6.55, -0.35, 0.28, 0.74);

  // --- 7I. Interior Lighting (Main Office + Warm Desk Accent + Big Back Room) ---
  const officeLight = new THREE.PointLight(0xdff0e6, 10, 18, 1.6);
  officeLight.position.set(2.4, FLOOR_Y + 2.95, 1.6);
  root.add(officeLight);

  const deskAccentLight = new THREE.PointLight(0xffcb82, 6.5, 10, 1.8);
  deskAccentLight.position.set(2.6, FLOOR_Y + 1.65, 1.4);
  root.add(deskAccentLight);

  const backRoomLight = new THREE.PointLight(0xd8eae0, 8.5, 16, 1.6);
  backRoomLight.position.set(0.5, FLOOR_Y + 2.9, -3.1);
  root.add(backRoomLight);

  let windTime = 0;
  const frontLight = toWorld(-1.86, fz + 1.8);

  // Batch all static geometry while skipping userData.dynamic meshes
  batchStaticGroup(root);
  root.userData.dynamic = true;

  return {
    root,
    colliders,
    doors,
    interactables,
    floorZones,
    warmLightAnchor: new THREE.Vector3(frontLight.x, baseY + 3.3, frontLight.z),
    update(dt, timeMode, cameraPos) {
      poDoor.update(dt);
      boydDrawer.update(dt);
      backCellDoor.update(dt);

      const dx = cameraPos ? cameraPos.x - lm.x : 0;
      const dz = cameraPos ? cameraPos.z - lm.z : 0;
      const distSq = dx * dx + dz * dz;

      const isNight = timeMode === 'night';
      const isDusk = timeMode === 'dusk';
      const lit = isNight || isDusk || distSq < 26 * 26;
      officeLight.visible = lit;
      deskAccentLight.visible = lit;
      backRoomLight.visible = lit;
      officeLight.intensity = isNight ? 13 : isDusk ? 10 : 8;
      deskAccentLight.intensity = isNight ? 10.5 : isDusk ? 7 : 4;
      backRoomLight.intensity = isNight ? 10.5 : isDusk ? 8 : 6.5;
      glassMat.emissiveIntensity = isNight ? 0.45 : isDusk ? 0.18 : 0.0;

      if (distSq < 85 * 85) {
        windTime += dt * 4.2;
        const posAttr = flagGeo.attributes.position;
        const arr = posAttr.array;
        for (let i = 0; i < posAttr.count; i++) {
          const bx = flagBasePos[i * 3];
          const by = flagBasePos[i * 3 + 1];
          const reach = bx / flagW;
          arr[i * 3 + 2] =
            Math.sin(windTime - bx * 2.8 + by * 1.1) * 0.16 * reach +
            Math.cos(windTime * 1.7 - bx * 4.5) * 0.06 * reach;
        }
        posAttr.needsUpdate = true;
      }
    },
  };
}