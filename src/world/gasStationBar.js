import * as THREE from 'three';

function createDirtyWoodTexture(baseHex = '#625c50', grimeAlpha = 0.34) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  // Horizontal aged clapboard / dirty planks
  for (let r = 0; r < 12; r++) {
    const y = (r / 12) * 256;
    const shade = ((r * 19) % 24) - 12;
    ctx.fillStyle = shade > 0 ? `rgba(210,200,180,${shade * 0.008})` : `rgba(18,15,12,${-shade * 0.015})`;
    ctx.fillRect(0, y, 256, 22);
    ctx.fillStyle = 'rgba(20,17,13,0.62)';
    ctx.fillRect(0, y + 20, 256, 2.2);
  }
  // Heavy dirt streaks, water stains & age splotches
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = `rgba(26,22,16,${grimeAlpha * (0.4 + (i % 5) * 0.14)})`;
    ctx.fillRect((i * 59) % 248, (i * 43) % 248, 8 + (i % 18), 14 + (i % 34));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 2.0);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGasolineSignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#bab29b';
  ctx.fillRect(0, 0, 512, 112);
  ctx.fillStyle = '#712c22';
  ctx.fillRect(6, 6, 118, 100);
  ctx.strokeStyle = '#d2c4a8';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 106, 88);
  ctx.fillStyle = '#dcd0b4';
  ctx.font = 'italic bold 30px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Cola', 65, 62);

  ctx.fillStyle = '#24201c';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('GASOLINE', 316, 62);

  ctx.fillStyle = 'rgba(42,35,26,0.32)';
  for (let i = 0; i < 65; i++) {
    ctx.fillRect((i * 71) % 512, (i * 37) % 112, 18, 7);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMarqueeSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#bfb8a4';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = '#6f2e22';
  ctx.fillRect(8, 8, 240, 42);
  ctx.fillStyle = '#dcd2b8';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ICE COLD REFRESHING', 128, 34);
  ctx.fillStyle = '#332d26';
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 10; col++) {
      if ((r * 7 + col * 3) % 3 !== 0) {
        ctx.fillRect(18 + col * 22, 62 + r * 28, 13, 18);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createInteriorBarSignTexture(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9e957c';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(30,24,18,0.28)';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1f1b16';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stretched Rectangular Very Old & Dirty GASOLINE Station / Tom's Bar:
 * - Stretched front-to-back rectangular footprint (9.0m x 14.4m)
 * - Right side (+X) on entrance: Long scarred bar counter, brass footrail, 5 bar stools,
 *   sittable bar seat, cash register, 3-tier back-bar shelves packed with whiskey/beer/moonshine,
 *   "STRICTLY CASH" & "WE TRADE" vintage signs
 * - Left side (-X) on entrance: Seating area with 3 scarred pub tables, chairs, sittable table,
 *   and 4 multi-pane windows with yellowed tied-back curtains!
 */
export function buildExactGasStationBar(lm, baseY) {
  const root = new THREE.Group();
  const rotY = lm.rotY ?? 0;
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = rotY;
  root.name = 'Landmark_gas_station_bar_exact';

  const W = 9.0;  // X: -4.5 .. +4.5
  const D = 14.4; // Z: -7.2 .. +7.2 (Stretched rectangular shape!)
  const HW = W * 0.5;
  const HD = D * 0.5;
  const FLOOR_Y = 0.65;
  const WALL_H = 3.55;
  const RIDGE_H = 2.75;

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const floorZones = [];
  const doors = [];

  const WALL_COL = { minY: -0.3, maxY: FLOOR_Y + WALL_H + 0.4 };

  const addLocalCollider = (lx, lz, hx, hz, opts = {}) => {
    const w = toWorld(lx, lz);
    const col = { x: w.x, z: w.z, hx, hz, rotY: opts.rotY ?? rotY };
    if (opts.minY !== undefined) col.minY = baseY + opts.minY;
    if (opts.maxY !== undefined) col.maxY = baseY + opts.maxY;
    if (opts.surfTopY !== undefined) col.surfTopY = baseY + opts.surfTopY;
    if (opts.active) col.active = opts.active;
    colliders.push(col);
    return col;
  };

  const box = (w, h, d, x, y, z, mat, cast = true, recv = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    root.add(m);
    return m;
  };

  // Extra-aged, very old & dirty materials
  const extSidingMat = new THREE.MeshStandardMaterial({
    map: createDirtyWoodTexture('#676154', 0.42),
    roughness: 0.98,
  });
  const intWallMat = new THREE.MeshStandardMaterial({
    map: createDirtyWoodTexture('#454c49', 0.36),
    roughness: 0.97,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x312318, roughness: 0.94 });
  const barTopMat = new THREE.MeshStandardMaterial({ color: 0x452d1a, roughness: 0.6 });
  const floorBoardMat = new THREE.MeshStandardMaterial({
    map: createDirtyWoodTexture('#3f3428', 0.48),
    roughness: 0.96,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2e2a25, roughness: 0.96 });
  const rustRedMat = new THREE.MeshStandardMaterial({ color: 0x61261d, roughness: 0.88, metalness: 0.3 });
  const rustSteelMat = new THREE.MeshStandardMaterial({ color: 0x423b34, roughness: 0.85, metalness: 0.45 });
  const phoneBlueMat = new THREE.MeshStandardMaterial({ color: 0x435e6c, roughness: 0.7, metalness: 0.32 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xa98842, roughness: 0.42, metalness: 0.75 });
  const curtainMat = new THREE.MeshStandardMaterial({
    color: 0xcab88c,
    roughness: 0.94,
    transparent: true,
    opacity: 0.88,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x383d3c,
    emissive: 0xffb352,
    emissiveIntensity: 0.05,
    roughness: 0.18,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const warmBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe09c,
    emissive: 0xffa838,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const bottleMats = [
    new THREE.MeshStandardMaterial({ color: 0x8f4c14, roughness: 0.22, metalness: 0.15 }),
    new THREE.MeshStandardMaterial({ color: 0x24522a, roughness: 0.22, metalness: 0.15 }),
    new THREE.MeshStandardMaterial({ color: 0x362012, roughness: 0.25, metalness: 0.12 }),
    new THREE.MeshStandardMaterial({ color: 0xc4ceca, roughness: 0.18, transparent: true, opacity: 0.72 }),
  ];

  // =========================================================================
  // 1. WALKABLE FLOOR ZONES (Front Steps, Covered Porch & Stretched Bar Interior)
  // =========================================================================
  floorZones.push({
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      if (lx >= 1.0 && lx <= 3.9 && lz > HD + 2.2 && lz <= HD + 3.75) {
        const t = Math.max(0, Math.min(1, 1 - (lz - (HD + 2.2)) / 1.5));
        return baseY + t * FLOOR_Y;
      }
      if (lx >= -HW + 0.05 && lx <= HW - 0.05 && lz >= -HD + 0.05 && lz <= HD + 2.25) {
        return baseY + FLOOR_Y;
      }
      return null;
    },
  });

  // Grounded deep timber foundation skirt + dirty scarred plank floor
  box(W + 0.2, 2.4, D + 2.35, 0, FLOOR_Y - 1.28, 1.1, darkWoodMat);
  box(W - 0.1, 0.14, D + 2.25, 0, FLOOR_Y - 0.07, 1.1, floorBoardMat, false, true);

  // =========================================================================
  // 2. EXTERIOR WALLS, GABLE ROOF, "Cola | GASOLINE" SIGN & COVERED PORCH
  // =========================================================================
  const midY = FLOOR_Y + WALL_H * 0.5;

  // Front Wall (+Z = +7.2) with entrance doorway (x: -0.7..+0.7, h: 2.25m)
  const frontSideW = HW - 0.7;
  box(frontSideW, WALL_H, 0.24, -HW + frontSideW * 0.5, midY, HD, extSidingMat);
  box(frontSideW, WALL_H, 0.24, HW - frontSideW * 0.5, midY, HD, extSidingMat);
  box(1.5, WALL_H - 2.25, 0.24, 0, FLOOR_Y + 2.25 + (WALL_H - 2.25) * 0.5, HD, extSidingMat);
  addLocalCollider(-HW + frontSideW * 0.5, HD, frontSideW * 0.5, 0.18, WALL_COL);
  addLocalCollider(HW - frontSideW * 0.5, HD, frontSideW * 0.5, 0.18, WALL_COL);

  for (const wx of [-2.6, 2.6]) {
    box(1.45, 1.52, 0.3, wx, FLOOR_Y + 1.65, HD, darkWoodMat, false, false);
    box(1.28, 1.36, 0.34, wx, FLOOR_Y + 1.65, HD, glassMat, false, false);
    box(0.45, 1.32, 0.05, wx - 0.4, FLOOR_Y + 1.65, HD - 0.18, curtainMat, false, false);
    box(0.45, 1.32, 0.05, wx + 0.4, FLOOR_Y + 1.65, HD - 0.18, curtainMat, false, false);
  }

  // Back Wall (-Z = -7.2) + Side Walls (-X = -4.5, +X = +4.5)
  box(W, WALL_H, 0.24, 0, midY, -HD, extSidingMat);
  box(W - 0.3, WALL_H, 0.06, 0, midY, -HD + 0.15, intWallMat, false, true);
  box(0.24, WALL_H, D, -HW, midY, 0, extSidingMat);
  box(0.06, WALL_H, D - 0.3, -HW + 0.15, midY, 0, intWallMat, false, true);
  box(0.24, WALL_H, D, HW, midY, 0, extSidingMat);
  box(0.06, WALL_H, D - 0.3, HW - 0.15, midY, 0, intWallMat, false, true);
  addLocalCollider(0, -HD, HW, 0.2, WALL_COL);
  addLocalCollider(-HW, 0, 0.2, HD, WALL_COL);
  addLocalCollider(HW, 0, 0.2, HD, WALL_COL);

  // LEFT SIDE (-X = -4.5): 4 Old Multi-Pane Windows with Yellowed Tied-Back Curtains beside the seating area!
  for (const wz of [-4.6, -1.6, 1.4, 4.4]) {
    box(0.3, 1.45, 1.4, -HW, FLOOR_Y + 1.72, wz, darkWoodMat, false, false);
    box(0.34, 1.28, 1.22, -HW, FLOOR_Y + 1.72, wz, glassMat, false, false);
    // Window cross-mullions
    box(0.36, 0.04, 1.24, -HW, FLOOR_Y + 1.72, wz, darkWoodMat, false, false);
    box(0.36, 1.28, 0.04, -HW, FLOOR_Y + 1.72, wz, darkWoodMat, false, false);
    // Tied-back yellowed drapes on both sides of each window
    box(0.06, 1.28, 0.38, -HW + 0.2, FLOOR_Y + 1.72, wz - 0.46, curtainMat, false, false);
    box(0.06, 1.28, 0.38, -HW + 0.2, FLOOR_Y + 1.72, wz + 0.46, curtainMat, false, false);
  }
  // RIGHT SIDE (+X = +4.5): 2 small high dusty windows above the bar shelves
  for (const wz of [-3.6, 3.6]) {
    box(0.3, 1.0, 1.2, HW, FLOOR_Y + 2.45, wz, darkWoodMat, false, false);
    box(0.34, 0.84, 1.04, HW, FLOOR_Y + 2.45, wz, glassMat, false, false);
    box(0.05, 0.82, 0.35, HW - 0.2, FLOOR_Y + 2.45, wz - 0.35, curtainMat, false, false);
  }

  // Ceiling slab + exposed dirty ceiling rafters + Gable Roof + Solid Roof Collider
  box(W - 0.2, 0.1, D - 0.2, 0, FLOOR_Y + WALL_H, 0, intWallMat, false, true);
  for (const rz of [-5.2, -2.6, 0, 2.6, 5.2]) {
    box(W - 0.3, 0.18, 0.16, 0, FLOOR_Y + WALL_H - 0.12, rz, darkWoodMat, false, false);
  }
  const gShape = new THREE.Shape();
  gShape.moveTo(-HW, 0);
  gShape.lineTo(0, RIDGE_H);
  gShape.lineTo(HW, 0);
  gShape.closePath();
  const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.24, bevelEnabled: false });
  for (const gz of [HD - 0.12, -HD - 0.12]) {
    const gm = new THREE.Mesh(gGeo, extSidingMat);
    gm.position.set(0, FLOOR_Y + WALL_H, gz);
    gm.castShadow = true;
    root.add(gm);
  }
  const slopeLen = Math.hypot(HW + 0.55, RIDGE_H + 0.2);
  const slopeAng = Math.atan2(RIDGE_H, HW);
  for (const side of [-1, 1]) {
    const rp = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.16, D + 0.9), roofMat);
    rp.position.set(side * (HW * 0.5 + 0.12), FLOOR_Y + WALL_H + RIDGE_H * 0.5 + 0.04, 0);
    rp.rotation.z = -side * slopeAng;
    rp.castShadow = true;
    root.add(rp);
  }
  addLocalCollider(0, 0, HW + 0.35, HD + 0.35, { minY: FLOOR_Y + WALL_H, maxY: FLOOR_Y + WALL_H + RIDGE_H + 0.4 });

  // Iconic "Cola | GASOLINE" Signboard + Round "G" Emblem on Front Gable
  const gasSign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 1.4),
    new THREE.MeshStandardMaterial({ map: createGasolineSignTexture(), roughness: 0.9 })
  );
  gasSign.position.set(0, FLOOR_Y + WALL_H + 0.48, HD + 0.16);
  root.add(gasSign);
  const gEmblem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0xb5ac94, roughness: 0.92 })
  );
  gEmblem.rotation.x = Math.PI * 0.5;
  gEmblem.position.set(0, FLOOR_Y + WALL_H + 1.68, HD + 0.15);
  root.add(gEmblem);

  // Covered Wooden Front Porch, 4 Rough Posts, Railing, Steps & Soda Vending Machine
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.14, 2.55), roofMat);
  porchRoof.position.set(0, FLOOR_Y + WALL_H - 0.52, HD + 1.18);
  porchRoof.rotation.x = 0.22;
  porchRoof.castShadow = true;
  root.add(porchRoof);
  for (const px of [-4.2, -1.25, 1.25, 4.2]) {
    box(0.16, WALL_H - 0.72, 0.16, px, FLOOR_Y + (WALL_H - 0.72) * 0.5, HD + 2.15, darkWoodMat);
  }
  box(5.3, 0.08, 0.08, -1.55, FLOOR_Y + 0.88, HD + 2.15, darkWoodMat);
  addLocalCollider(-1.55, HD + 2.15, 2.65, 0.14, { minY: -0.2, maxY: FLOOR_Y + 1.1 });
  for (let s = 0; s < 4; s++) {
    const sh = FLOOR_Y * ((4 - s) / 4);
    box(2.7, 0.08, 0.36, 2.55, sh, HD + 2.35 + s * 0.36, floorBoardMat);
  }
  box(0.92, 1.72, 0.68, 3.6, FLOOR_Y + 0.86, HD + 0.55, rustRedMat);
  box(0.76, 0.82, 0.06, 3.6, FLOOR_Y + 0.68, HD + 0.9, phoneBlueMat, false, false);
  addLocalCollider(3.6, HD + 0.55, 0.5, 0.38, WALL_COL);

  // Interactive Front Bar Door (Talisman-compatible!)
  const doorW = 1.36;
  const doorH = 2.22;
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.68, FLOOR_Y, HD);
  doorPivot.userData.dynamic = true;
  root.add(doorPivot);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.08), darkWoodMat);
  doorLeaf.position.set(doorW * 0.5, doorH * 0.5, 0);
  doorLeaf.castShadow = true;
  doorPivot.add(doorLeaf);
  const doorPane = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.65, doorH * 0.42, 0.095), glassMat);
  doorPane.position.set(doorW * 0.5, doorH * 0.68, 0);
  doorPivot.add(doorPane);

  const barDoor = {
    id: 'bar_front_door',
    label: "Tom's Bar Door",
    isOpen: false,
    openAmount: 0,
    targetOpen: 0,
    chime: true,
    pivot: doorPivot,
    doorW,
    doorH,
    axis: 'z',
    worldPos: new THREE.Vector3(),
    toggle() {
      this.isOpen = !this.isOpen;
      this.targetOpen = this.isOpen ? 1 : 0;
      return this.isOpen;
    },
    update(dt) {
      if (Math.abs(this.openAmount - this.targetOpen) > 0.004) {
        this.openAmount += (this.targetOpen - this.openAmount) * Math.min(1, dt * 7);
        doorPivot.rotation.y = this.openAmount * -1.52;
      }
    },
  };
  const barDoorW = toWorld(0, HD);
  barDoor.worldPos.set(barDoorW.x, baseY + FLOOR_Y + 1.2, barDoorW.z);
  addLocalCollider(0, HD, doorW * 0.5, 0.16, {
    ...WALL_COL,
    active: () => barDoor.openAmount < 0.45,
  });
  doors.push(barDoor);

  // =========================================================================
  // 3. FORECOURT PROPS: BLUE PHONE BOOTH, RUSTED GAS PUMPS, Y-LAMP & MARQUEE
  // =========================================================================
  const pbX = -5.25;
  const pbZ = HD + 0.4;
  box(1.05, 0.12, 1.05, pbX, 2.28, pbZ, phoneBlueMat);
  for (const [cx, cz] of [[-0.46, -0.46], [0.46, -0.46], [-0.46, 0.46], [0.46, 0.46]]) {
    box(0.09, 2.25, 0.09, pbX + cx, 1.12, pbZ + cz, phoneBlueMat);
  }
  box(0.88, 2.05, 0.05, pbX, 1.12, pbZ - 0.46, glassMat, false, false);
  box(0.05, 2.05, 0.88, pbX - 0.46, 1.12, pbZ, glassMat, false, false);
  box(0.28, 0.42, 0.22, pbX, 1.28, pbZ - 0.3, rustSteelMat, false, false);
  addLocalCollider(pbX, pbZ, 0.56, 0.56, { minY: -0.2, maxY: 2.4 });

  const pumpZ = HD + 3.6;
  box(4.4, 0.22, 1.35, 0.4, 0.11, pumpZ, rustSteelMat);
  for (const px of [-0.75, 1.55]) {
    box(0.72, 1.65, 0.54, px, 1.02, pumpZ, rustRedMat);
    box(0.54, 0.48, 0.58, px, 1.42, pumpZ, new THREE.MeshStandardMaterial({ color: 0xc2bcab, roughness: 0.55 }), false, false);
  }
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 12), rustSteelMat);
  drum.position.set(0.45, 0.66, pumpZ + 0.15);
  root.add(drum);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 8), new THREE.MeshStandardMaterial({ color: 0xb5b09f, roughness: 0.82 }));
  pole.position.set(0.35, 1.75, pumpZ - 0.25);
  root.add(pole);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.35, 6), new THREE.MeshStandardMaterial({ color: 0xb5b09f, roughness: 0.82 }));
    arm.position.set(0.35 + side * 0.42, 3.85, pumpZ - 0.25);
    arm.rotation.z = -side * 0.55;
    root.add(arm);
    box(0.36, 0.22, 0.28, 0.35 + side * 0.82, 4.42, pumpZ - 0.25, rustSteelMat, false, false);
  }
  addLocalCollider(0.4, pumpZ, 2.2, 0.72, { minY: -0.2, maxY: 2.2 });

  const mqX = 6.2;
  const mqZ = HD + 2.4;
  box(2.85, 1.75, 0.14, mqX, 1.55, mqZ, rustSteelMat);
  const mqFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 1.62),
    new THREE.MeshStandardMaterial({ map: createMarqueeSignTexture(), roughness: 0.9 })
  );
  mqFace.position.set(mqX, 1.55, mqZ + 0.08);
  root.add(mqFace);
  for (const lx of [-1.2, 1.2]) {
    box(0.08, 1.1, 0.08, mqX + lx, 0.55, mqZ, rustSteelMat);
  }
  addLocalCollider(mqX, mqZ, 1.48, 0.22, { minY: -0.2, maxY: 2.5 });

  // =========================================================================
  // 4. INTERIOR: BAR ON RIGHT (+X) ON ENTRANCE, SEATING & CURTAINED WINDOWS ON LEFT (-X)!
  // =========================================================================
  const addBottle = (bx, by, bz, idx, tall = true) => {
    const bm = bottleMats[idx % bottleMats.length];
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, tall ? 0.22 : 0.16, 8), bm);
    body.position.set(bx, by + (tall ? 0.11 : 0.08), bz);
    root.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.09, 6), bm);
    neck.position.set(bx, by + (tall ? 0.25 : 0.19), bz);
    root.add(neck);
  };

  // --- RIGHT SIDE (+X): LONG SCARRED OLD BAR COUNTER (z: -5.4 .. +4.4) ---
  const barX = 2.15;
  box(0.82, 1.08, 9.6, barX, FLOOR_Y + 0.54, -0.5, darkWoodMat);
  box(0.96, 0.09, 9.75, barX, FLOOR_Y + 1.1, -0.5, barTopMat);
  // Short return counter at rear end
  box(2.2, 1.08, 0.72, 3.25, FLOOR_Y + 0.54, -5.0, darkWoodMat);
  box(2.3, 0.09, 0.84, 3.25, FLOOR_Y + 1.1, -5.0, barTopMat);
  // Brass footrail along customer side of bar (x = 1.62)
  const footRail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 9.2, 8), brassMat);
  footRail.rotation.x = Math.PI * 0.5;
  footRail.position.set(barX - 0.52, FLOOR_Y + 0.22, -0.5);
  root.add(footRail);
  addLocalCollider(barX, -0.5, 0.48, 4.85, { ...WALL_COL, surfTopY: FLOOR_Y + 1.15 });

  // Vintage Brass Cash Register + Whiskey/Beer Bottles scattered on counter
  box(0.38, 0.36, 0.44, barX, FLOOR_Y + 1.32, 2.8, brassMat);
  for (let i = 0; i < 12; i++) {
    addBottle(barX + ((i % 2) * 0.16 - 0.08), FLOOR_Y + 1.14, -4.4 + i * 0.72, i, i % 3 !== 0);
  }

  // 3-Tier Back-Bar Liquor Shelves along East (+X) Wall packed with Drinks!
  for (let tier = 0; tier < 3; tier++) {
    const sy = FLOOR_Y + 1.15 + tier * 0.52;
    box(0.34, 0.07, 8.8, HW - 0.36, sy, -0.5, darkWoodMat, false, true);
    for (let b = 0; b < 20; b++) {
      const bz = -4.5 + b * 0.42 + (tier % 2) * 0.08;
      addBottle(HW - 0.36, sy + 0.04, bz, b + tier * 3, (b + tier) % 2 === 0);
    }
  }

  // Vintage Bar Signs ("STRICTLY CASH", "WE TRADE") above back-bar shelves on Right (+X) Wall!
  const cashSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.65, 0.4),
    new THREE.MeshStandardMaterial({ map: createInteriorBarSignTexture('STRICTLY CASH'), roughness: 0.92 })
  );
  cashSign.rotation.y = -Math.PI * 0.5;
  cashSign.position.set(HW - 0.22, FLOOR_Y + 2.88, -1.8);
  root.add(cashSign);
  const tradeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.38),
    new THREE.MeshStandardMaterial({ map: createInteriorBarSignTexture('WE TRADE'), roughness: 0.92 })
  );
  tradeSign.rotation.y = -Math.PI * 0.5;
  tradeSign.position.set(HW - 0.22, FLOOR_Y + 2.88, 1.4);
  root.add(tradeSign);

  // 5 Vintage Bar Stools along Customer Side of Bar (x = +1.12) — ALL 5 individually sittable!
  const stoolZs = [-3.6, -1.9, -0.2, 1.5, 3.2];
  for (let si = 0; si < stoolZs.length; si++) {
    const sz = stoolZs[si];
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 12), rustRedMat);
    seat.position.set(1.12, FLOOR_Y + 0.74, sz);
    root.add(seat);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.16, 0.72, 8), rustSteelMat);
    leg.position.set(1.12, FLOOR_Y + 0.36, sz);
    root.add(leg);

    const stoolSeatW = toWorld(1.12, sz);
    const stoolExitW = toWorld(0.25, sz);
    const stoolSeat = {
      id: `bar_stool_${si + 1}`,
      label: `Tom's Bar Stool ${si + 1}`,
      eyePos: new THREE.Vector3(stoolSeatW.x, baseY + FLOOR_Y + 1.48, stoolSeatW.z),
      exitPos: new THREE.Vector3(stoolExitW.x, baseY + FLOOR_Y, stoolExitW.z),
      forwardYaw: rotY - Math.PI * 0.5,
    };
    doors.push({
      id: `bar_stool_seat_${si + 1}`,
      isVehicleSeat: true,
      maxRange: 1.35,
      label: stoolSeat.label,
      isOpen: false,
      chime: false,
      worldPos: new THREE.Vector3(stoolSeatW.x, baseY + FLOOR_Y + 0.95, stoolSeatW.z),
      getPromptText(ctrl) {
        return ctrl?.seatedVehicle?.currentSeat === stoolSeat ? 'Stand Up from Bar Stool' : "Sit at Tom's Bar";
      },
      toggle(ctrlArg) {
        const ctrl = ctrlArg;
        if (!ctrl?.enterSeat) return false;
        if (ctrl.seatedVehicle?.currentSeat === stoolSeat) {
          ctrl.exitSeat();
          return false;
        }
        ctrl.enterSeat({ seats: [stoolSeat], seatIndex: 0, currentSeat: stoolSeat });
        return true;
      },
      update() {},
    });
  }

  // --- LEFT SIDE (-X): SEATING AREA WITH 3 SCARRED PUB TABLES & CHAIRS BY CURTAINED WINDOWS! ---
  for (const tz of [-4.4, -1.2, 2.2]) {
    const tx = -2.65;
    box(1.32, 0.08, 1.32, tx, FLOOR_Y + 0.74, tz, barTopMat);
    box(0.14, 0.72, 0.14, tx, FLOOR_Y + 0.36, tz, darkWoodMat);
    addBottle(tx - 0.22, FLOOR_Y + 0.78, tz + 0.14, 0, true);
    addBottle(tx + 0.24, FLOOR_Y + 0.78, tz - 0.12, 1, false);
    // Two mismatched old wooden chairs flanking each table
    for (const side of [-1, 1]) {
      const cz = tz + side * 0.92;
      box(0.46, 0.06, 0.46, tx, FLOOR_Y + 0.46, cz, darkWoodMat, false, false);
      box(0.44, 0.48, 0.06, tx, FLOOR_Y + 0.72, cz + side * 0.2, darkWoodMat, false, false);
      box(0.42, 0.46, 0.42, tx, FLOOR_Y + 0.23, cz, darkWoodMat, false, false);
    }
    addLocalCollider(tx, tz, 0.7, 0.7, { ...WALL_COL, surfTopY: FLOOR_Y + 0.78 });
  }
  // Sittable Left-Side Window Pub Tables (ALL 3 tables with both chairs!)
  const pubTableZs = [-4.4, -1.2, 2.2];
  for (let ti = 0; ti < pubTableZs.length; ti++) {
    const tz = pubTableZs[ti];
    const pubNorthW = toWorld(-2.65, tz - 0.92);
    const pubSouthW = toWorld(-2.65, tz + 0.92);
    const pubExitW = toWorld(-1.25, tz);
    const pubPromptW = toWorld(-2.0, tz);
    const pubSeats = [
      {
        id: `bar_pub_${ti + 1}_north`,
        label: `Window Table ${ti + 1} Chair`,
        eyePos: new THREE.Vector3(pubNorthW.x, baseY + FLOOR_Y + 1.24, pubNorthW.z),
        exitPos: new THREE.Vector3(pubExitW.x, baseY + FLOOR_Y, pubExitW.z),
        forwardYaw: rotY + Math.PI,
      },
      {
        id: `bar_pub_${ti + 1}_south`,
        label: `Window Table ${ti + 1} Chair`,
        eyePos: new THREE.Vector3(pubSouthW.x, baseY + FLOOR_Y + 1.24, pubSouthW.z),
        exitPos: new THREE.Vector3(pubExitW.x, baseY + FLOOR_Y, pubExitW.z),
        forwardYaw: rotY,
      },
    ];
    doors.push({
      id: `bar_window_table_seat_${ti + 1}`,
      isVehicleSeat: true,
      maxRange: 1.65,
      label: `Window Table ${ti + 1}`,
      isOpen: false,
      chime: false,
      worldPos: new THREE.Vector3(pubPromptW.x, baseY + FLOOR_Y + 0.85, pubPromptW.z),
      getPromptText(ctrl) {
        return ctrl?.seatedVehicle?.seats === pubSeats ? 'Stand Up from Chair' : 'Sit at Window Table';
      },
      toggle(ctrlArg) {
        const ctrl = ctrlArg;
        if (!ctrl?.enterSeat) return false;
        if (ctrl.seatedVehicle?.seats === pubSeats) {
          ctrl.exitSeat();
          return false;
        }
        ctrl.enterSeat({ seats: pubSeats, seatIndex: 0, currentSeat: pubSeats[0] });
        return true;
      },
      update() {},
    });
  }

  // Oak Whiskey Barrels & Crates in rear-left corner
  for (const [bx, bz] of [[-3.6, -6.3], [-2.7, -6.3]]) {
    const barl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.92, 12), darkWoodMat);
    barl.position.set(bx, FLOOR_Y + 0.46, bz);
    root.add(barl);
    addLocalCollider(bx, bz, 0.4, 0.4, WALL_COL);
  }

  // Warm Low-Hanging Bar Pendant Lamps running along the bar counter + dim atmospheric lighting
  for (const lz of [-3.4, 0.0, 3.2]) {
    box(0.03, 0.85, 0.03, barX - 0.15, FLOOR_Y + WALL_H - 0.42, lz, rustSteelMat, false, false);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.18, 10), rustRedMat);
    shade.position.set(barX - 0.15, FLOOR_Y + WALL_H - 0.88, lz);
    root.add(shade);
    box(0.12, 0.12, 0.12, barX - 0.15, FLOOR_Y + WALL_H - 0.98, lz, warmBulbMat, false, false);
  }
  const barLight1 = new THREE.PointLight(0xffbd68, 14, 15, 1.5);
  barLight1.position.set(0.4, FLOOR_Y + WALL_H - 1.1, -2.5);
  root.add(barLight1);
  const barLight2 = new THREE.PointLight(0xffc676, 13, 15, 1.5);
  barLight2.position.set(0.4, FLOOR_Y + WALL_H - 1.1, 2.5);
  root.add(barLight2);
  const porchLight = new THREE.PointLight(0xffcb80, 9, 12, 1.6);
  porchLight.position.set(0, FLOOR_Y + WALL_H - 0.9, HD + 1.1);
  root.add(porchLight);

  const frontAnchor = toWorld(0, HD + 3.5);

  return {
    root,
    colliders,
    floorZones,
    doors,
    warmLightAnchor: new THREE.Vector3(frontAnchor.x, baseY + 3.4, frontAnchor.z),
    update(dt, timeMode = 'day') {
      glassMat.emissiveIntensity = timeMode === 'night' ? 0.48 : timeMode === 'dusk' ? 0.22 : 0.05;
      for (let i = 0; i < doors.length; i++) {
        doors[i].update?.(dt);
      }
    },
  };
}
