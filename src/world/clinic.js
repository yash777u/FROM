import * as THREE from 'three';

function createPeelingSchoolSidingTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dad7ca';
  ctx.fillRect(0, 0, 512, 512);
  const rows = 16;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    ctx.fillStyle = r % 2 === 0 ? '#dbd8cb' : '#d2cfc2';
    ctx.fillRect(0, y, 512, rh - 2);
    ctx.fillStyle = 'rgba(58,54,46,0.34)';
    ctx.fillRect(0, y + rh - 2, 512, 2);
    for (let col = 0; col < 8; col++) {
      const x = col * 64 + (r % 2) * 32;
      ctx.fillStyle = 'rgba(72,68,58,0.18)';
      ctx.fillRect(x, y, 1.5, rh);
    }
  }
  for (let i = 0; i < 42; i++) {
    const x = (i * 83) % 496;
    const y = (i * 47) % 460;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(116,86,62,0.32)' : 'rgba(84,78,66,0.24)';
    ctx.fillRect(x, y, 6 + (i % 14), 18 + (i % 65));
  }
  const g = ctx.createLinearGradient(0, 0, 0, 90);
  g.addColorStop(0, 'rgba(62,56,48,0.42)');
  g.addColorStop(1, 'rgba(62,56,48,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 90);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4.5, 1.4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCinderblockTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#505c60';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = 78 + ((r * 17 + col * 31) % 14);
      ctx.fillStyle = `rgb(${shade - 8}, ${shade + 5}, ${shade + 9})`;
      ctx.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2.6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAcousticCeilingTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b908c';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#5a5f5d';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 64, 0);
    ctx.lineTo(i * 64, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * 64);
    ctx.lineTo(256, i * 64);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClinicSignTexture(line1, line2 = '', bg = '#585346', fg = '#dad4c0') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(24,20,16,0.28)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect((i * 73) % 512, (i * 41) % 128, 14, 5);
  }
  ctx.strokeStyle = 'rgba(220,214,195,0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (line2) {
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(line1, 256, 44);
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(line2, 256, 88);
  } else {
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText(line1, 256, 66);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClockFaceTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ddd6c2';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#252320';
  ctx.lineWidth = 6;
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    ctx.lineTo(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 26);
  ctx.moveTo(64, 64);
  ctx.lineTo(94, 64);
  ctx.lineWidth = 4;
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAmbulanceLiveryTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e5e2d5';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#1e4d7e';
  ctx.beginPath();
  ctx.moveTo(0, 230);
  ctx.lineTo(52, 146);
  ctx.lineTo(512, 146);
  ctx.lineTo(512, 166);
  ctx.lineTo(62, 166);
  ctx.lineTo(18, 238);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b42922';
  ctx.beginPath();
  ctx.moveTo(22, 240);
  ctx.lineTo(66, 172);
  ctx.lineTo(512, 172);
  ctx.lineTo(512, 184);
  ctx.lineTo(74, 184);
  ctx.lineTo(36, 246);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#254366';
  ctx.font = 'italic bold 44px sans-serif';
  ctx.fillText('T.R.O.Y.', 70, 74);
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('AMBULANCE', 112, 122);
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('45', 428, 228);
  ctx.fillStyle = '#1e4d7e';
  ctx.fillRect(284, 38, 14, 46);
  ctx.fillRect(268, 54, 46, 14);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Spacious Multi-Room FROM Series Clinic (28m x 18m) + Full Grass-Free Underground Basement:
 * Ground Floor:
 *   1. Main School Auditorium / Clinic Ward Hall (West stage, stage-light truss, folding chairs,
 *      recovery area, reception desk, double exit doors + glowing EXIT sign & wall clock)
 *   2. Kristi & Marielle's Private Sleeping Room (enclosed walls + framed door, cozy sage bed, dresser, lamp)
 *   3. Medical Examination & Treatment Room (enclosed walls + framed door, exam table, med cabinet, desk, IV)
 *   4. Enclosed Basement Stairwell Room (proper cinderblock stairwell + framed Clinic Basement Door)
 * Underground Basement (terrain cleanly cut out underneath in terrain.js -> ZERO grass!):
 *   1. Big Subterranean Medical / Autopsy & Utility Hall (stainless autopsy table, drop-lamp, boiler, racks)
 *   2. Small Underground Sleeping Room (enclosed cinderblock room + door, cot, lantern, chair & shelf)
 */
export function buildExactClinic(lm, baseY, textures) {
  const root = new THREE.Group();
  const rotY = lm.rotY ?? 0;
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = rotY;
  root.name = 'Landmark_clinic_exact';

  const W = 28.0; // X: -14.0 .. +14.0
  const D = 18.0; // Z: -9.0 .. +9.0 (+Z = Front facing Clinic road)
  const HW = W * 0.5;
  const HD = D * 0.5;
  const FLOOR_Y = 0.92;
  const CEIL_Y = 4.92;
  const WALL_H = CEIL_Y - FLOOR_Y; // 4.0m
  const BASEMENT_Y = -2.65;

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const floorZones = [];
  const doors = [];
  const signGlowMats = [];

  const F1_COL = { minY: FLOOR_Y - 0.3, maxY: CEIL_Y + 0.4 };
  const B_COL = { minY: BASEMENT_Y - 0.8, maxY: FLOOR_Y - 0.65 };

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

  // Materials
  const sidingMat = new THREE.MeshStandardMaterial({ map: createPeelingSchoolSidingTexture(), roughness: 0.92 });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt || textures.clapboard,
    color: 0x86857c,
    roughness: 0.96,
  });
  const basementFloorMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt || textures.clapboard,
    color: 0x5c5d58,
    roughness: 0.96,
  });
  const fasciaMat = new THREE.MeshStandardMaterial({ color: 0xb6b5aa, roughness: 0.88 });
  const dripEdgeMat = new THREE.MeshStandardMaterial({ color: 0x676966, roughness: 0.72, metalness: 0.35 });
  const roofTarMat = new THREE.MeshStandardMaterial({ color: 0x343738, roughness: 0.96 });
  const cinderMat = new THREE.MeshStandardMaterial({ map: createCinderblockTexture(), roughness: 0.93 });
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0x9aa3a0, roughness: 0.92 });
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0x2c3032, roughness: 0.85 });
  const floorTileMat = new THREE.MeshStandardMaterial({ color: 0x868274, roughness: 0.84 });
  const ceilTileMat = new THREE.MeshStandardMaterial({ map: createAcousticCeilingTexture(), roughness: 0.94 });
  const alumMat = new THREE.MeshStandardMaterial({ color: 0xbec2c4, roughness: 0.38, metalness: 0.68 });
  const rustIronMat = new THREE.MeshStandardMaterial({ color: 0x624333, roughness: 0.88, metalness: 0.45 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0x8a5236, roughness: 0.55, metalness: 0.72 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1b1e21, roughness: 0.52, metalness: 0.68 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xbbc2c6, roughness: 0.25, metalness: 0.86 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x634329, roughness: 0.82 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3a2718, roughness: 0.86 });
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0x121315, roughness: 0.96 });
  const drapeMat = new THREE.MeshStandardMaterial({
    color: 0xd9d3c2,
    roughness: 0.92,
    transparent: true,
    opacity: 0.88,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xa0b8c2,
    roughness: 0.1,
    metalness: 0.22,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fluorMat = new THREE.MeshStandardMaterial({
    color: 0xf4fff5,
    emissive: 0xdaf2e2,
    emissiveIntensity: 1.65,
    roughness: 0.2,
  });
  const exitGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff3a2a,
    emissive: 0xff2818,
    emissiveIntensity: 2.4,
    roughness: 0.3,
  });
  signGlowMats.push(exitGlowMat);
  const warmLampMat = new THREE.MeshStandardMaterial({
    color: 0xffe4ae,
    emissive: 0xffba5c,
    emissiveIntensity: 2.0,
    roughness: 0.25,
  });
  const sageQuiltMat = new THREE.MeshStandardMaterial({ color: 0x3d544a, roughness: 0.92 });
  const whiteSheetMat = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.88 });
  const ochreBedMat = new THREE.MeshStandardMaterial({ color: 0xb18d42, roughness: 0.94 });
  const examPadMat = new THREE.MeshStandardMaterial({ color: 0x35646e, roughness: 0.65 });
  const beigeChairMat = new THREE.MeshStandardMaterial({ color: 0x998e77, roughness: 0.9 });
  const rugMat = new THREE.MeshStandardMaterial({ color: 0x6b3a30, roughness: 0.96 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xd16c22, roughness: 0.85 });
  const redCrossMat = new THREE.MeshStandardMaterial({ color: 0xb22822, roughness: 0.62 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x733b2d, roughness: 0.92 });

  const makeInteractiveDoor = ({
    id,
    label,
    hingeX,
    hingeZ,
    floorY,
    doorW,
    doorH,
    axis,
    maxAngle,
    doorMat,
    withGlass = true,
    colOpts = F1_COL,
  }) => {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, floorY, hingeZ);
    pivot.userData.dynamic = true;
    root.add(pivot);

    const dir = axis === 'z' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(axis === 'z' ? doorW : 0.07, doorH, axis === 'z' ? 0.07 : doorW),
      doorMat
    );
    leaf.position.set(dir.x * doorW * 0.5, doorH * 0.5, dir.z * doorW * 0.5);
    leaf.castShadow = true;
    pivot.add(leaf);

    if (withGlass) {
      const pane = new THREE.Mesh(
        new THREE.BoxGeometry(
          axis === 'z' ? doorW * 0.72 : 0.085,
          doorH * 0.44,
          axis === 'z' ? 0.085 : doorW * 0.72
        ),
        glassMat
      );
      pane.position.set(dir.x * doorW * 0.5, doorH * 0.68, dir.z * doorW * 0.5);
      pivot.add(pane);
    }
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.14), steelMat);
    handle.position.set(dir.x * doorW * 0.84, doorH * 0.48, dir.z * doorW * 0.84);
    pivot.add(handle);

    const doorState = {
      id,
      label,
      isOpen: false,
      openAmount: 0,
      targetOpen: 0,
      chime: false,
      pivot,
      doorW,
      doorH,
      axis,
      worldPos: new THREE.Vector3(),
      toggle() {
        this.isOpen = !this.isOpen;
        this.targetOpen = this.isOpen ? 1 : 0;
        return this.isOpen;
      },
      update(dt) {
        if (Math.abs(this.openAmount - this.targetOpen) > 0.004) {
          this.openAmount += (this.targetOpen - this.openAmount) * Math.min(1, dt * 7);
          pivot.rotation.y = this.openAmount * maxAngle;
        }
      },
    };
    const midW = toWorld(hingeX + dir.x * doorW * 0.5, hingeZ + dir.z * doorW * 0.5);
    doorState.worldPos.set(midW.x, baseY + floorY + 1.2, midW.z);

    addLocalCollider(
      hingeX + dir.x * doorW * 0.5,
      hingeZ + dir.z * doorW * 0.5,
      axis === 'z' ? doorW * 0.5 : 0.16,
      axis === 'z' ? 0.16 : doorW * 0.5,
      { ...colOpts, active: () => doorState.openAmount < 0.45 }
    );
    doors.push(doorState);
    return doorState;
  };

  // Helper to build a framed interior partition wall with a clean doorway cutout!
  const addPartitionWall = ({ axis, fixedCoord, start, end, floorY, wallH = WALL_H, doorCenter, doorW = 1.36, doorH = 2.25, mat = plasterMat, colOpts = F1_COL }) => {
    const midY = floorY + wallH * 0.5;
    const d1 = doorCenter - doorW * 0.5;
    const d2 = doorCenter + doorW * 0.5;
    const seg1 = d1 - start;
    const seg2 = end - d2;
    if (axis === 'x') {
      if (seg1 > 0.05) {
        box(0.18, wallH, seg1, fixedCoord, midY, start + seg1 * 0.5, mat);
        addLocalCollider(fixedCoord, start + seg1 * 0.5, 0.14, seg1 * 0.5, colOpts);
      }
      if (seg2 > 0.05) {
        box(0.18, wallH, seg2, fixedCoord, midY, d2 + seg2 * 0.5, mat);
        addLocalCollider(fixedCoord, d2 + seg2 * 0.5, 0.14, seg2 * 0.5, colOpts);
      }
      const headH = wallH - doorH;
      if (headH > 0.05) {
        box(0.18, headH, doorW, fixedCoord, floorY + doorH + headH * 0.5, doorCenter, mat);
      }
      // Door jamb trim
      box(0.22, doorH, 0.08, fixedCoord, floorY + doorH * 0.5, d1, darkWoodMat, false, false);
      box(0.22, doorH, 0.08, fixedCoord, floorY + doorH * 0.5, d2, darkWoodMat, false, false);
      box(0.22, 0.08, doorW + 0.16, fixedCoord, floorY + doorH + 0.04, doorCenter, darkWoodMat, false, false);
    } else {
      if (seg1 > 0.05) {
        box(seg1, wallH, 0.18, start + seg1 * 0.5, midY, fixedCoord, mat);
        addLocalCollider(start + seg1 * 0.5, fixedCoord, seg1 * 0.5, 0.14, colOpts);
      }
      if (seg2 > 0.05) {
        box(seg2, wallH, 0.18, d2 + seg2 * 0.5, midY, fixedCoord, mat);
        addLocalCollider(d2 + seg2 * 0.5, fixedCoord, seg2 * 0.5, 0.14, colOpts);
      }
      const headH = wallH - doorH;
      if (headH > 0.05) {
        box(doorW, headH, 0.18, doorCenter, floorY + doorH + headH * 0.5, fixedCoord, mat);
      }
      box(0.08, doorH, 0.22, d1, floorY + doorH * 0.5, fixedCoord, darkWoodMat, false, false);
      box(0.08, doorH, 0.22, d2, floorY + doorH * 0.5, fixedCoord, darkWoodMat, false, false);
      box(doorW + 0.16, 0.08, 0.22, doorCenter, floorY + doorH + 0.04, fixedCoord, darkWoodMat, false, false);
    }
  };

  // =========================================================================
  // 1. WALKABLE FLOOR ZONES (Steps, Ramp, Main Hall + 3 Rooms, Enclosed Basement Stairs & Cellar)
  // =========================================================================
  // Enclosed Basement Staircase inside SE Stairwell Room: descends East from x=+6.2 (FLOOR_Y) -> x=+11.4 (BASEMENT_Y) along z=+5.4..+7.6
  // Leaves a generous 2.4m wide open landing at x=+11.4..+13.8 leading straight into the big basement hall!
  const BS_X_TOP = 6.2;
  const BS_X_BOT = 11.4;
  const BS_Z_MIN = 5.4;
  const BS_Z_MAX = 7.6;

  floorZones.push({
    suppressesTerrain(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      return lx >= -HW + 0.15 && lx <= HW - 0.15 && lz >= -HD + 0.15 && lz <= HD - 0.15;
    },
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const heights = [];

      // Front wide concrete steps (x: -4.2..+1.2, z: +8.85..+11.2)
      if (lx >= -4.2 && lx <= 1.2 && lz >= HD - 0.15 && lz <= HD + 2.2) {
        const t = Math.max(0, Math.min(1, 1 - (lz - HD) / 2.15));
        heights.push(baseY + t * FLOOR_Y);
      }
      // Wheelchair ramp along front-right (x: +1.2..+8.2, z: +8.85..+10.8)
      if (lx >= 1.2 && lx <= 8.2 && lz >= HD - 0.15 && lz <= HD + 1.8) {
        const t = Math.max(0, Math.min(1, 1 - (lx - 1.2) / 7.0));
        heights.push(baseY + t * FLOOR_Y);
      }

      const inBuilding = lx >= -HW + 0.1 && lx <= HW - 0.1 && lz >= -HD + 0.1 && lz <= HD - 0.1;
      const inBSHole = lx > BS_X_TOP + 0.04 && lx < BS_X_BOT - 0.04 && lz > BS_Z_MIN + 0.04 && lz < BS_Z_MAX - 0.04;

      if (inBuilding && !inBSHole) heights.push(baseY + FLOOR_Y);

      // West School Stage (+0.74m, x: -13.7..-9.8, z: -5.2..+5.2) + steps (-9.8..-8.9)
      if (lx >= -13.7 && lx <= -9.8 && lz >= -5.2 && lz <= 5.2) {
        heights.push(baseY + FLOOR_Y + 0.74);
      } else if (lx > -9.8 && lx <= -8.9 && lz >= -4.4 && lz <= 4.4) {
        const t = Math.max(0, Math.min(1, (-8.9 - lx) / 0.9));
        heights.push(baseY + FLOOR_Y + t * 0.74);
      }

      // Underground Basement Staircase Ramp (descends East from x=+7.4 at FLOOR_Y down to x=+13.0 at BASEMENT_Y)
      if (lx >= BS_X_TOP - 0.2 && lx <= BS_X_BOT + 0.2 && lz >= BS_Z_MIN && lz <= BS_Z_MAX) {
        const t = Math.max(0, Math.min(1, (BS_X_BOT - lx) / (BS_X_BOT - BS_X_TOP)));
        heights.push(baseY + BASEMENT_Y + t * (FLOOR_Y - BASEMENT_Y));
      }

      // Underground Clinic Basement Floor (entire 28m x 18m basement!)
      if (inBuilding) heights.push(baseY + BASEMENT_Y);

      return heights.length > 0 ? heights : null;
    },
  });

  // =========================================================================
  // 2. DEEP POURED CONCRETE FOUNDATION, BASEMENT SHELL, SPLIT FLOOR SLAB & FLAT ROOF
  // =========================================================================
  const fndBot = -4.2;
  const fndTop = FLOOR_Y - 0.02;
  const bWallH = fndTop - fndBot;
  const bWallMidY = (fndBot + fndTop) * 0.5;
  box(W + 0.35, bWallH, 0.46, 0, bWallMidY, HD, concreteMat);
  box(W + 0.35, bWallH, 0.46, 0, bWallMidY, -HD, concreteMat);
  box(0.46, bWallH, D + 0.35, -HW, bWallMidY, 0, concreteMat);
  box(0.46, bWallH, D + 0.35, HW, bWallMidY, 0, concreteMat);
  addLocalCollider(0, HD - 0.1, HW, 0.28, B_COL);
  addLocalCollider(0, -HD + 0.1, HW, 0.28, B_COL);
  addLocalCollider(-HW + 0.1, 0, 0.28, HD, B_COL);
  addLocalCollider(HW - 0.1, 0, 0.28, HD, B_COL);

  // Underground concrete cellar floor + cinderblock interior lining
  box(W - 0.4, 0.18, D - 0.4, 0, BASEMENT_Y - 0.09, 0, basementFloorMat, false, true);
  box(W - 0.5, FLOOR_Y - BASEMENT_Y, 0.08, 0, (FLOOR_Y + BASEMENT_Y) * 0.5, -HD + 0.24, cinderMat, false, true);
  box(W - 0.5, FLOOR_Y - BASEMENT_Y, 0.08, 0, (FLOOR_Y + BASEMENT_Y) * 0.5, HD - 0.24, cinderMat, false, true);
  box(0.08, FLOOR_Y - BASEMENT_Y, D - 0.5, -HW + 0.24, (FLOOR_Y + BASEMENT_Y) * 0.5, 0, cinderMat, false, true);
  box(0.08, FLOOR_Y - BASEMENT_Y, D - 0.5, HW - 0.24, (FLOOR_Y + BASEMENT_Y) * 0.5, 0, cinderMat, false, true);

  // Ground floor slab split cleanly around Basement Stairwell (x: 7.4..13.0, z: 5.4..7.6)
  const fWestW = BS_X_TOP - -HW;
  box(fWestW, 0.14, D - 0.2, -HW + fWestW * 0.5, FLOOR_Y - 0.07, 0, floorTileMat, false, true);
  const fEastW = HW - BS_X_BOT;
  box(fEastW, 0.14, D - 0.2, BS_X_BOT + fEastW * 0.5, FLOOR_Y - 0.07, 0, floorTileMat, false, true);
  const fNorthD = BS_Z_MIN - -HD;
  box(BS_X_BOT - BS_X_TOP, 0.14, fNorthD, (BS_X_TOP + BS_X_BOT) * 0.5, FLOOR_Y - 0.07, -HD + fNorthD * 0.5, floorTileMat, false, true);
  const fSouthD = HD - BS_Z_MAX;
  box(BS_X_BOT - BS_X_TOP, 0.14, fSouthD, (BS_X_TOP + BS_X_BOT) * 0.5, FLOOR_Y - 0.07, BS_Z_MAX + fSouthD * 0.5, floorTileMat, false, true);

  // Overhanging Flat Schoolhouse Roof + Acoustic Drop-Ceiling + Brick Chimney
  box(W + 1.8, 0.44, D + 1.8, 0, CEIL_Y + 0.28, 0, fasciaMat);
  box(W + 1.92, 0.1, D + 1.92, 0, CEIL_Y + 0.52, 0, dripEdgeMat);
  box(W + 1.2, 0.12, D + 1.2, 0, CEIL_Y + 0.6, 0, roofTarMat);
  box(W - 0.3, 0.08, D - 0.3, 0, CEIL_Y, 0, ceilTileMat, false, true);
  addLocalCollider(0, 0, HW + 0.5, HD + 0.5, { minY: CEIL_Y - 0.12, maxY: CEIL_Y + 0.9 });
  box(0.95, 1.55, 0.95, 12.2, CEIL_Y + 1.0, -7.0, brickMat);
  box(1.1, 0.12, 1.1, 12.2, CEIL_Y + 1.8, -7.0, concreteMat);

  // =========================================================================
  // 3. EXTERIOR WALLS + CLEAN INTERIOR LINING ON ALL 4 SIDES + RECESSED VESTIBULE
  // =========================================================================
  const midY = FLOOR_Y + WALL_H * 0.5;

  // Front-Left Wing (x: -14.0 .. -4.4): 3 Tall 3-Pane Vertical School Windows
  box(9.6, 1.05, 0.28, -9.2, FLOOR_Y + 0.52, HD, sidingMat);
  box(9.6, 1.05, 0.08, -9.2, FLOOR_Y + 0.52, HD - 0.18, cinderMat, false, true); // Clean interior wall!
  box(9.6, 0.72, 0.28, -9.2, CEIL_Y - 0.36, HD, sidingMat);
  box(9.6, 0.72, 0.08, -9.2, CEIL_Y - 0.36, HD - 0.18, cinderMat, false, true);
  for (const px of [-13.6, -11.4, -9.2, -7.0, -4.8]) {
    box(0.6, WALL_H, 0.3, px, midY, HD, sidingMat);
    box(0.6, WALL_H, 0.08, px, midY, HD - 0.18, cinderMat, false, true);
  }
  for (const wx of [-12.5, -10.3, -8.1, -5.9]) {
    box(1.6, 2.24, 0.06, wx, FLOOR_Y + 2.16, HD, glassMat, false, false);
    for (const my of [1.65, 2.55]) box(1.66, 0.07, 0.14, wx, FLOOR_Y + my, HD, alumMat, false, false);
    box(1.48, 2.12, 0.04, wx, FLOOR_Y + 2.14, HD - 0.16, drapeMat, false, false);
  }
  addLocalCollider(-9.2, HD, 4.8, 0.22, F1_COL);

  // Recessed Corner Entry Vestibule (x: -4.4..+1.2, z: +6.6..+9.0) w/ Square White Corner Column
  box(0.28, WALL_H, 2.4, -4.4, midY, HD - 1.2, sidingMat);
  box(0.08, WALL_H, 2.4, -4.22, midY, HD - 1.2, cinderMat, false, true);
  box(0.28, WALL_H, 2.4, 1.2, midY, HD - 1.2, sidingMat);
  box(0.08, WALL_H, 2.4, 1.02, midY, HD - 1.2, cinderMat, false, true);
  box(0.32, WALL_H, 0.32, -4.22, midY, HD - 0.16, sidingMat);
  addLocalCollider(-4.4, HD - 1.2, 0.2, 1.2, F1_COL);
  addLocalCollider(1.2, HD - 1.2, 0.2, 1.2, F1_COL);

  const vestZ = HD - 2.35; // +6.65
  for (const [sx, sw] of [[-3.45, 1.85], [0.25, 1.85]]) {
    box(sw, 1.05, 0.16, sx, FLOOR_Y + 0.52, vestZ, alumMat);
    box(sw, 1.25, 0.06, sx, FLOOR_Y + 1.68, vestZ, glassMat, false, false);
    box(sw - 0.2, 1.15, 0.04, sx, FLOOR_Y + 1.68, vestZ - 0.1, drapeMat, false, false);
    box(sw, 0.1, 0.18, sx, FLOOR_Y + 2.32, vestZ, alumMat);
    box(sw, 1.55, 0.06, sx, FLOOR_Y + 3.15, vestZ, glassMat, false, false);
    addLocalCollider(sx, vestZ, sw * 0.5, 0.18, F1_COL);
  }
  box(1.9, 1.58, 0.16, -1.6, CEIL_Y - 0.79, vestZ, alumMat);
  const transomSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.78),
    new THREE.MeshStandardMaterial({
      map: createClinicSignTexture('ELEMENTARY', 'HIGH SCHOOL', '#293335', '#d4dbd7'),
      roughness: 0.72,
    })
  );
  transomSign.position.set(-1.6, FLOOR_Y + 2.86, vestZ + 0.1);
  root.add(transomSign);

  makeInteractiveDoor({
    id: 'clinic_front_door',
    label: 'Clinic Front Door',
    hingeX: -2.45,
    hingeZ: vestZ,
    floorY: FLOOR_Y,
    doorW: 1.7,
    doorH: 2.3,
    axis: 'z',
    maxAngle: -1.52,
    doorMat: alumMat,
    withGlass: true,
    colOpts: F1_COL,
  });

  // Front-Right Wing (x: +1.2..+14.0): 3 Horizontal Clerestory Windows + Clean Interior Cinderblock Lining!
  box(12.8, 1.85, 0.28, 7.6, FLOOR_Y + 0.92, HD, sidingMat);
  box(12.8, 1.85, 0.08, 7.6, FLOOR_Y + 0.92, HD - 0.18, cinderMat, false, true);
  box(12.8, 0.85, 0.28, 7.6, CEIL_Y - 0.42, HD, sidingMat);
  box(12.8, 0.85, 0.08, 7.6, CEIL_Y - 0.42, HD - 0.18, cinderMat, false, true);
  for (const px of [1.5, 5.2, 9.6, 13.7]) {
    box(0.65, WALL_H, 0.3, px, midY, HD, sidingMat);
    box(0.65, WALL_H, 0.08, px, midY, HD - 0.18, cinderMat, false, true);
  }
  for (const wx of [3.35, 7.4, 11.65]) {
    box(2.9, 1.25, 0.06, wx, FLOOR_Y + 2.48, HD, glassMat, false, false);
    box(2.98, 0.08, 0.14, wx, FLOOR_Y + 2.48, HD, alumMat, false, false);
  }
  addLocalCollider(7.6, HD, 6.4, 0.22, F1_COL);

  // 4 Wide Concrete Front Steps + Wheelchair Ramp
  for (let s = 0; s < 4; s++) {
    const h = FLOOR_Y * ((4 - s) / 4);
    box(5.4, h + 1.2, 0.55, -1.5, h * 0.5 - 0.6, HD + 0.28 + s * 0.54, concreteMat);
  }
  box(0.28, 1.4, 2.2, -4.3, 0.15, HD + 1.1, concreteMat);

  const rampLen = 7.0;
  const rampPitch = Math.atan2(FLOOR_Y, rampLen);
  const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.16, 1.65), darkMetalMat);
  rampDeck.position.set(4.7, FLOOR_Y * 0.5 - 0.05, HD + 0.88);
  rampDeck.rotation.z = -rampPitch;
  rampDeck.receiveShadow = true;
  root.add(rampDeck);
  for (const ry of [0.5, 0.94]) {
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(rampLen + 0.2, 0.055, 0.055), rustIronMat);
    rBar.position.set(4.7, FLOOR_Y * 0.5 + ry, HD + 1.66);
    rBar.rotation.z = -rampPitch;
    root.add(rBar);
  }
  for (let p = 0; p <= 8; p++) {
    const px = 1.25 + p * 0.86;
    const py = FLOOR_Y * (1 - p / 8);
    box(0.05, 0.98, 0.05, px, py + 0.49, HD + 1.66, rustIronMat, false, false);
  }
  addLocalCollider(4.7, HD + 1.72, 3.55, 0.12, { minY: -0.2, maxY: FLOOR_Y + 1.2 });

  // West Wall (-X = -14.0): Band of Tall School Windows + Signboard + Clean Interior Lining
  box(0.28, 1.05, D, -HW, FLOOR_Y + 0.52, 0, sidingMat);
  box(0.28, 0.82, D, -HW, CEIL_Y - 0.41, 0, sidingMat);
  for (const wz of [-8.5, -5.1, -1.7, 1.7, 5.1, 8.5]) {
    box(0.32, WALL_H, 0.55, -HW, midY, wz, sidingMat);
  }
  for (const wz of [-6.8, -3.4, 0.0, 3.4, 6.8]) {
    box(0.06, 2.12, 2.75, -HW, FLOOR_Y + 2.12, wz, glassMat, false, false);
    box(0.14, 0.07, 2.8, -HW, FLOOR_Y + 2.12, wz, alumMat, false, false);
  }
  const westSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 0.74),
    new THREE.MeshStandardMaterial({
      map: createClinicSignTexture('ELEMENTARY HIGH SCHOOL', '', '#796f5a', '#dfd8c4'),
      roughness: 0.92,
    })
  );
  westSign.position.set(-HW - 0.18, CEIL_Y - 0.4, 0);
  westSign.rotation.y = -Math.PI * 0.5;
  root.add(westSign);
  addLocalCollider(-HW, 0, 0.24, HD, F1_COL);

  // East Wall (+X = +14.0): Windows for Kristi's Bedroom (-5.5) & Medical Exam Room (+1.0)
  box(0.28, 1.15, D, HW, FLOOR_Y + 0.58, 0, sidingMat);
  box(0.28, 0.75, D, HW, CEIL_Y - 0.38, 0, sidingMat);
  for (const wz of [-8.5, -2.4, 4.0, 8.5]) {
    box(0.3, WALL_H, 1.2, HW, midY, wz, sidingMat);
  }
  for (const wz of [-5.5, 0.8]) {
    box(0.06, 2.0, 2.4, HW, FLOOR_Y + 2.15, wz, glassMat, false, false);
    box(0.14, 0.07, 2.45, HW, FLOOR_Y + 2.15, wz, alumMat, false, false);
    box(0.08, 1.95, 0.55, HW - 0.18, FLOOR_Y + 2.15, wz - 0.88, drapeMat, false, false);
    box(0.08, 1.95, 0.55, HW - 0.18, FLOOR_Y + 2.15, wz + 0.88, drapeMat, false, false);
  }
  box(0.28, WALL_H, 5.2, HW, midY, 6.4, sidingMat); // Solid SE stairwell wall
  addLocalCollider(HW, 0, 0.24, HD, F1_COL);

  // North Rear Wall (-Z = -9.0) + Interior Cinderblock Lining + Baseboards
  box(W, WALL_H, 0.28, 0, midY, -HD, sidingMat);
  box(W - 0.4, WALL_H, 0.08, 0, midY, -HD + 0.18, cinderMat, false, true);
  box(0.08, WALL_H, D - 0.4, -HW + 0.18, midY, 0, cinderMat, false, true);
  box(0.08, WALL_H, D - 0.4, HW - 0.18, midY, 0, cinderMat, false, true);
  box(W - 0.4, 0.14, 0.06, 0, FLOOR_Y + 0.07, -HD + 0.22, baseboardMat, false, false);
  addLocalCollider(0, -HD, HW, 0.24, F1_COL);

  // North-Wall Double Wooden School Exit Doors + Glowing Red EXIT Sign + Clock (Main Hall)
  box(2.6, 2.48, 0.18, -3.2, FLOOR_Y + 1.24, -HD + 0.24, darkMetalMat, false, false);
  for (const ox of [-0.62, 0.62]) {
    box(1.16, 2.36, 0.12, -3.2 + ox, FLOOR_Y + 1.18, -HD + 0.28, woodMat, false, false);
    box(0.36, 1.05, 0.14, -3.2 + ox, FLOOR_Y + 1.62, -HD + 0.28, glassMat, false, false);
    box(0.86, 0.06, 0.16, -3.2 + ox, FLOOR_Y + 1.05, -HD + 0.34, steelMat, false, false);
  }
  box(0.52, 0.22, 0.12, -3.2, FLOOR_Y + 2.74, -HD + 0.28, exitGlowMat, false, false);
  const clockMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.08, 18),
    new THREE.MeshStandardMaterial({ map: createClockFaceTexture(), roughness: 0.4 })
  );
  clockMesh.rotation.x = Math.PI * 0.5;
  clockMesh.position.set(-0.8, FLOOR_Y + 3.05, -HD + 0.26);
  root.add(clockMesh);

  // =========================================================================
  // 4. INTERIOR PARTITION WALLS & 3 ENCLOSED ROOMS ON EAST WING (x = +5.2 .. +14.0)
  // =========================================================================
  // Main Hall / East Wing Spine Wall at x = +5.2 with 3 Framed Room Doors!
  // Segment A: Kristi's Bedroom (-9.0 .. -2.4, door at z = -5.6)
  addPartitionWall({ axis: 'x', fixedCoord: 5.2, start: -HD, end: -2.4, floorY: FLOOR_Y, doorCenter: -5.6, doorW: 1.32, mat: plasterMat });
  makeInteractiveDoor({
    id: 'clinic_bedroom_door',
    label: 'Clinic Sleeping Room Door',
    hingeX: 5.2,
    hingeZ: -6.26,
    floorY: FLOOR_Y,
    doorW: 1.32,
    doorH: 2.25,
    axis: 'x',
    maxAngle: 1.52,
    doorMat: woodMat,
    withGlass: false,
  });

  // Segment B: Medical Exam Room (-2.4 .. +4.0, door at z = +0.8)
  addPartitionWall({ axis: 'x', fixedCoord: 5.2, start: -2.4, end: 4.0, floorY: FLOOR_Y, doorCenter: 0.8, doorW: 1.32, mat: plasterMat });
  makeInteractiveDoor({
    id: 'clinic_exam_door',
    label: 'Medical Exam Room Door',
    hingeX: 5.2,
    hingeZ: 0.14,
    floorY: FLOOR_Y,
    doorW: 1.32,
    doorH: 2.25,
    axis: 'x',
    maxAngle: 1.52,
    doorMat: woodMat,
    withGlass: true,
  });

  // Segment C: Enclosed Basement Stairwell Room (+4.0 .. +9.0, door at z = +6.5)
  addPartitionWall({ axis: 'x', fixedCoord: 5.2, start: 4.0, end: HD, floorY: FLOOR_Y, doorCenter: 6.5, doorW: 1.36, mat: cinderMat });
  makeInteractiveDoor({
    id: 'clinic_basement_door',
    label: 'Clinic Basement Door',
    hingeX: 5.2,
    hingeZ: 5.82,
    floorY: FLOOR_Y,
    doorW: 1.36,
    doorH: 2.25,
    axis: 'x',
    maxAngle: -1.52, // Swings cleanly into main hall so stairs stay 100% clear!
    doorMat: darkWoodMat,
    withGlass: false,
  });

  // Cross-partition walls separating Bedroom | Exam Room (z = -2.4) and Exam Room | Basement Stairwell (z = +4.0)
  box(HW - 5.2, WALL_H, 0.18, 5.2 + (HW - 5.2) * 0.5, midY, -2.4, plasterMat);
  addLocalCollider(5.2 + (HW - 5.2) * 0.5, -2.4, (HW - 5.2) * 0.5, 0.14, F1_COL);
  box(HW - 5.2, WALL_H, 0.18, 5.2 + (HW - 5.2) * 0.5, midY, 4.0, cinderMat);
  addLocalCollider(5.2 + (HW - 5.2) * 0.5, 4.0, (HW - 5.2) * 0.5, 0.14, F1_COL);

  // =========================================================================
  // 5. ROOM 1: MAIN SCHOOL AUDITORIUM / CLINIC HALL FURNISHINGS (x: -14 .. +5.2)
  // =========================================================================
  for (const [fx, fz] of [[-5.0, -4.5], [1.0, -4.5], [-5.0, 2.5], [1.0, 2.5], [9.5, -5.5], [9.5, 0.8]]) {
    box(2.4, 0.09, 0.32, fx, CEIL_Y - 0.08, fz, fluorMat, false, false);
  }
  // Dual-bar black stage-light truss + 8 spotlights
  for (const tx of [-7.8, -7.45]) {
    box(0.06, 0.06, 11.4, tx, CEIL_Y - 0.45, 0, darkMetalMat, false, false);
  }
  for (let i = 0; i < 8; i++) {
    const spotCan = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.32, 10), darkMetalMat);
    spotCan.position.set(-7.62, CEIL_Y - 0.68, -4.9 + i * 1.4);
    spotCan.rotation.z = 0.48;
    root.add(spotCan);
  }

  // West School Stage (+0.74m, x: -13.7..-9.8) + Halloween Pumpkin & Black Cat Backdrop
  box(3.9, 0.74, 10.4, -11.75, FLOOR_Y + 0.37, 0, darkWoodMat, false, true);
  for (let s = 0; s < 3; s++) {
    box(0.32, 0.25 * (3 - s), 8.8, -9.65 + s * 0.3, FLOOR_Y + 0.125 * (3 - s), 0, woodMat, false, true);
  }
  box(0.14, 3.1, 10.2, -13.55, FLOOR_Y + 2.28, 0, curtainMat, false, false);
  const pumpkinDisc = new THREE.Mesh(new THREE.CircleGeometry(0.7, 18), orangeMat);
  pumpkinDisc.position.set(-13.44, FLOOR_Y + 2.05, 0.4);
  pumpkinDisc.rotation.y = Math.PI * 0.5;
  root.add(pumpkinDisc);
  box(0.04, 0.52, 0.58, -13.4, FLOOR_Y + 2.0, 0.4, curtainMat, false, false);

  // 2 Neat Rows of Slatted Vintage Wooden Folding Auditorium Chairs facing stage
  for (const rowX of [-6.4, -5.0]) {
    for (const cz of [-3.6, -2.85, -2.1, 1.8, 2.55, 3.3]) {
      box(0.46, 0.05, 0.46, rowX, FLOOR_Y + 0.46, cz, woodMat, false, false);
      box(0.06, 0.5, 0.44, rowX + 0.2, FLOOR_Y + 0.72, cz, woodMat, false, false);
      box(0.04, 0.46, 0.44, rowX - 0.2, FLOOR_Y + 0.23, cz, darkWoodMat, false, false);
    }
    addLocalCollider(rowX, -2.85, 0.28, 1.15, { ...F1_COL, surfTopY: FLOOR_Y + 0.5 });
    addLocalCollider(rowX, 2.55, 0.28, 1.15, { ...F1_COL, surfTopY: FLOOR_Y + 0.5 });
  }

  // Main Hall Recovery Area: Cozy Yellow-Ochre Comforter Bed + Armchair + Round Sittable Clinic Table + Grounded Wheelchair
  box(2.15, 0.52, 1.52, -1.2, FLOOR_Y + 0.26, 1.4, ochreBedMat);
  box(0.44, 0.16, 0.9, -0.42, FLOOR_Y + 0.58, 1.4, whiteSheetMat, false, false);
  addLocalCollider(-1.2, 1.4, 1.12, 0.78, { ...F1_COL, surfTopY: FLOOR_Y + 0.55 });
  box(0.88, 0.42, 0.86, -3.15, FLOOR_Y + 0.21, 1.4, beigeChairMat);
  box(0.2, 0.76, 0.86, -3.52, FLOOR_Y + 0.6, 1.4, beigeChairMat);
  addLocalCollider(-3.15, 1.4, 0.48, 0.46, F1_COL);

  // Grounded Vintage Wheelchair beside North exit door (wheels flush on FLOOR_Y!)
  const wcX = -0.8;
  const wcZ = -7.6;
  box(0.54, 0.06, 0.5, wcX, FLOOR_Y + 0.46, wcZ, darkMetalMat, false, false);
  box(0.54, 0.48, 0.06, wcX, FLOOR_Y + 0.72, wcZ - 0.22, darkMetalMat, false, false);
  for (const sx of [-0.31, 0.31]) {
    const wh = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 16), steelMat);
    wh.rotation.y = Math.PI * 0.5;
    wh.position.set(wcX + sx, FLOOR_Y + 0.32, wcZ - 0.04);
    root.add(wh);
  }

  // Sittable Round Wooden Clinic Table in Main Hall
  const tabX = 1.8;
  const tabZ = -3.4;
  const roundTop = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.07, 18), woodMat);
  roundTop.position.set(tabX, FLOOR_Y + 0.74, tabZ);
  root.add(roundTop);
  const roundPed = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.24, 0.72, 10), darkWoodMat);
  roundPed.position.set(tabX, FLOOR_Y + 0.36, tabZ);
  root.add(roundPed);
  addLocalCollider(tabX, tabZ, 0.78, 0.78, { ...F1_COL, surfTopY: FLOOR_Y + 0.78 });

  // Wooden Chair beside Round Clinic Table so seat sits cleanly on real geometry
  const chX = tabX - 0.98;
  box(0.46, 0.06, 0.46, chX, FLOOR_Y + 0.44, tabZ, woodMat);
  box(0.06, 0.48, 0.44, chX - 0.2, FLOOR_Y + 0.71, tabZ, woodMat);
  for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
    box(0.05, 0.44, 0.05, chX + lx, FLOOR_Y + 0.22, tabZ + lz, darkWoodMat);
  }

  const clSeatW = toWorld(chX, tabZ);
  const clExitW = toWorld(tabX - 1.65, tabZ);
  const clSeat = {
    label: 'Clinic Chair',
    eyePos: new THREE.Vector3(clSeatW.x, baseY + FLOOR_Y + 1.24, clSeatW.z),
    exitPos: new THREE.Vector3(clExitW.x, baseY + FLOOR_Y, clExitW.z),
    forwardYaw: rotY - Math.PI * 0.5,
  };
  doors.push({
    id: 'clinic_table_seat',
    isVehicleSeat: true,
    maxRange: 1.6,
    label: 'Clinic Chair',
    isOpen: false,
    chime: false,
    worldPos: new THREE.Vector3(clSeatW.x, baseY + FLOOR_Y + 0.75, clSeatW.z),
    getPromptText(ctrl) {
      return ctrl?.seatedVehicle?.currentSeat === clSeat ? 'Stand Up from Chair' : 'Sit in Clinic Chair';
    },
    toggle(ctrl) {
      if (!ctrl?.enterSeat) return false;
      if (ctrl.seatedVehicle?.currentSeat === clSeat) {
        ctrl.exitSeat();
        return false;
      }
      ctrl.enterSeat({ seats: [clSeat], seatIndex: 0, currentSeat: clSeat });
      return true;
    },
    update() {},
  });

  // Entry Reception Desk inside front vestibule (x: -6.4, z: +6.8)
  box(2.4, 0.98, 0.76, -6.4, FLOOR_Y + 0.49, 6.8, woodMat);
  box(0.2, 0.34, 0.2, -5.6, FLOOR_Y + 1.15, 6.8, warmLampMat, false, false);
  addLocalCollider(-6.4, 6.8, 1.24, 0.42, { ...F1_COL, surfTopY: FLOOR_Y + 1.0 });

  // =========================================================================
  // 6. ROOM 2: KRISTI & MARIELLE'S SLEEPING ROOM (x: +5.2 .. +14.0, z: -9.0 .. -2.4)
  // =========================================================================
  box(3.8, 0.03, 3.2, 9.8, FLOOR_Y + 0.015, -5.8, rugMat, false, true); // Warm woven rug
  // Cozy Wood-Framed Double Bed (clean sage quilt + folded white sheet + 2 pillows — NO noisy checkerboard!)
  box(2.25, 0.48, 1.65, 11.4, FLOOR_Y + 0.24, -5.8, sageQuiltMat);
  box(0.65, 0.5, 1.67, 12.15, FLOOR_Y + 0.25, -5.8, whiteSheetMat, false, false);
  box(0.12, 1.05, 1.72, 12.56, FLOOR_Y + 0.52, -5.8, darkWoodMat); // Headboard
  for (const pz of [-6.18, -5.42]) {
    box(0.42, 0.15, 0.62, 12.18, FLOOR_Y + 0.56, pz, whiteSheetMat, false, false);
  }
  addLocalCollider(11.4, -5.8, 1.2, 0.86, { ...F1_COL, surfTopY: FLOOR_Y + 0.52 });
  // Nightstand + Warm Bedside Lamp + Tall Wooden Wardrobe
  box(0.58, 0.58, 0.58, 12.2, FLOOR_Y + 0.29, -4.4, darkWoodMat);
  box(0.18, 0.32, 0.18, 12.2, FLOOR_Y + 0.82, -4.4, warmLampMat, false, false);
  box(1.5, 2.1, 0.64, 8.2, FLOOR_Y + 1.05, -8.4, woodMat);
  addLocalCollider(8.2, -8.4, 0.78, 0.36, F1_COL);

  // =========================================================================
  // 7. ROOM 3: MEDICAL EXAMINATION & TREATMENT ROOM (x: +5.2 .. +14.0, z: -2.4 .. +4.0)
  // =========================================================================
  // Medical Exam Table (standable, teal vinyl pad + white paper roll)
  box(2.15, 0.72, 0.86, 10.2, FLOOR_Y + 0.36, 0.8, steelMat);
  box(2.18, 0.12, 0.88, 10.2, FLOOR_Y + 0.78, 0.8, examPadMat);
  box(1.6, 0.03, 0.72, 10.0, FLOOR_Y + 0.85, 0.8, whiteSheetMat, false, false);
  addLocalCollider(10.2, 0.8, 1.12, 0.46, { ...F1_COL, surfTopY: FLOOR_Y + 0.86 });
  // Tall Glass-Front Medical Supply Cabinet w/ Red Cross + Doctor's Desk + IV Drip Pole
  box(0.58, 2.05, 1.85, 13.35, FLOOR_Y + 1.02, -1.1, whiteSheetMat);
  box(0.06, 0.4, 0.12, 13.04, FLOOR_Y + 1.56, -1.1, redCrossMat, false, false);
  box(0.06, 0.12, 0.4, 13.04, FLOOR_Y + 1.56, -1.1, redCrossMat, false, false);
  addLocalCollider(13.35, -1.1, 0.32, 0.96, F1_COL);
  box(1.55, 0.78, 0.8, 9.0, FLOOR_Y + 0.39, 3.2, woodMat);
  box(0.18, 0.3, 0.18, 8.6, FLOOR_Y + 0.96, 3.2, warmLampMat, false, false);
  addLocalCollider(9.0, 3.2, 0.82, 0.44, { ...F1_COL, surfTopY: FLOOR_Y + 0.8 });

  // =========================================================================
  // 8. ROOM 4: ENCLOSED BASEMENT STAIRWELL -> SPACIOUS UNDERGROUND BASEMENT + SLEEPING ROOM!
  // =========================================================================
  // Concrete staircase descending East from x=+7.4 (FLOOR_Y) down to x=+13.0 (BASEMENT_Y) along z=+5.4..+7.6
  const bSteps = 14;
  const bsRun = BS_X_BOT - BS_X_TOP; // 5.6m
  const bsStepW = bsRun / bSteps;
  const bsMidZ = (BS_Z_MIN + BS_Z_MAX) * 0.5; // +6.5
  const bsDepth = BS_Z_MAX - BS_Z_MIN; // 2.2m
  for (let s = 0; s < bSteps; s++) {
    const t = (s + 0.5) / bSteps;
    const sx = BS_X_TOP + t * bsRun;
    const stepTopY = FLOOR_Y - t * (FLOOR_Y - BASEMENT_Y);
    const solidH = Math.max(0.18, stepTopY - BASEMENT_Y);
    box(bsStepW + 0.04, solidH, bsDepth - 0.04, sx, BASEMENT_Y + solidH * 0.5, bsMidZ, concreteMat);
    box(bsStepW + 0.05, 0.05, bsDepth + 0.02, sx, stepTopY - 0.025, bsMidZ, darkMetalMat);
  }
  const bsRailLen = Math.hypot(bsRun, FLOOR_Y - BASEMENT_Y);
  const bsRailPitch = Math.atan2(FLOOR_Y - BASEMENT_Y, bsRun);
  for (const side of [-1, 1]) {
    const wz = side < 0 ? BS_Z_MIN - 0.16 : BS_Z_MAX + 0.16;
    const rz = side < 0 ? BS_Z_MIN + 0.06 : BS_Z_MAX - 0.06;
    box(bsRun + 0.15, FLOOR_Y - BASEMENT_Y, 0.24, (BS_X_TOP + BS_X_BOT) * 0.5, (FLOOR_Y + BASEMENT_Y) * 0.5, wz, cinderMat);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(bsRailLen, 0.06, 0.06), alumMat);
    rail.position.set((BS_X_TOP + BS_X_BOT) * 0.5, (FLOOR_Y + BASEMENT_Y) * 0.5 + 0.88, rz);
    rail.rotation.z = -bsRailPitch;
    root.add(rail);
    addLocalCollider((BS_X_TOP + BS_X_BOT) * 0.5, wz, bsRun * 0.5, 0.14, {
      minY: BASEMENT_Y - 0.5,
      maxY: FLOOR_Y - 0.2,
    });
  }
  // Stairwell wall sconce + bright landing light so the bottom of the stairs is well lit & spacious!
  box(0.16, 0.22, 0.12, 9.0, FLOOR_Y - 0.45, BS_Z_MIN + 0.05, warmLampMat, false, false);
  const stairBottomLight = new THREE.PointLight(0xffdfb0, 12, 12, 1.5);
  stairBottomLight.position.set(12.2, BASEMENT_Y + 2.5, 6.2);
  root.add(stairBottomLight);

  // --- UNDERGROUND BIG BASEMENT HALL (x: -5.5 .. +14.0, z: -9.0 .. +9.0) ---
  // Central Stainless-Steel Autopsy / Exam Table under Industrial Drop-Lamp
  box(2.3, 0.09, 0.98, 2.2, BASEMENT_Y + 0.86, -1.2, steelMat);
  for (const [lx, lz] of [[-0.98, -0.4], [0.98, -0.4], [-0.98, 0.4], [0.98, 0.4]]) {
    box(0.08, 0.84, 0.08, 2.2 + lx, BASEMENT_Y + 0.42, -1.2 + lz, steelMat, false, false);
  }
  box(0.03, 0.9, 0.03, 2.2, FLOOR_Y - 0.65, -1.2, darkMetalMat, false, false);
  const dropShade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 10), darkMetalMat);
  dropShade.position.set(2.2, FLOOR_Y - 1.15, -1.2);
  root.add(dropShade);
  box(0.14, 0.14, 0.14, 2.2, FLOOR_Y - 1.28, -1.2, fluorMat, false, false);
  addLocalCollider(2.2, -1.2, 1.18, 0.54, { ...B_COL, surfTopY: BASEMENT_Y + 0.91 });

  // Rolling Surgical Instrument Cart + Concrete Pillars + Overhead Copper Pipes + Boiler + Medical Racks
  box(0.84, 0.05, 0.56, 2.2, BASEMENT_Y + 0.82, 0.35, steelMat);
  box(0.84, 0.05, 0.56, 2.2, BASEMENT_Y + 0.32, 0.35, steelMat);
  addLocalCollider(2.2, 0.35, 0.46, 0.32, B_COL);

  for (const [px, pz] of [[-2.0, -3.5], [-2.0, 3.5], [6.5, -3.5]]) {
    box(0.48, FLOOR_Y - BASEMENT_Y, 0.48, px, (FLOOR_Y + BASEMENT_Y) * 0.5, pz, concreteMat);
    addLocalCollider(px, pz, 0.28, 0.28, B_COL);
  }
  for (const bx of [-3.5, 1.5, 6.5]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, D - 0.8, 8), copperMat);
    pipe.rotation.x = Math.PI * 0.5;
    pipe.position.set(bx, FLOOR_Y - 0.32, 0);
    root.add(pipe);
  }
  // Old Cast-Iron School Boiler & Exhaust Flue (NE basement corner)
  box(1.9, 2.25, 1.7, 12.2, BASEMENT_Y + 1.12, -7.2, darkMetalMat);
  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.8, 10), rustIronMat);
  flue.position.set(12.2, BASEMENT_Y + 2.85, -7.2);
  root.add(flue);
  addLocalCollider(12.2, -7.2, 1.0, 0.9, B_COL);

  for (const rx of [-2.0, 1.4, 4.8]) {
    box(2.2, 2.1, 0.58, rx, BASEMENT_Y + 1.05, -8.2, darkMetalMat);
    box(0.54, 0.3, 0.38, rx - 0.45, BASEMENT_Y + 1.24, -8.18, drapeMat, false, false);
    box(0.46, 0.26, 0.34, rx + 0.4, BASEMENT_Y + 1.72, -8.18, redCrossMat, false, false);
    addLocalCollider(rx, -8.2, 1.14, 0.34, B_COL);
  }

  // --- UNDERGROUND SMALL SLEEPING ROOM (x: -14.0 .. -5.5, z: -9.0 .. -1.2) ---
  const bRoomH = FLOOR_Y - BASEMENT_Y;
  addPartitionWall({
    axis: 'x',
    fixedCoord: -5.5,
    start: -HD,
    end: -1.2,
    floorY: BASEMENT_Y,
    wallH: bRoomH,
    doorCenter: -5.0,
    doorW: 1.32,
    doorH: 2.15,
    mat: cinderMat,
    colOpts: B_COL,
  });
  box(8.5, bRoomH, 0.2, -9.75, BASEMENT_Y + bRoomH * 0.5, -1.2, cinderMat);
  addLocalCollider(-9.75, -1.2, 4.25, 0.16, B_COL);
  makeInteractiveDoor({
    id: 'clinic_basement_sleep_door',
    label: 'Basement Sleeping Room Door',
    hingeX: -5.5,
    hingeZ: -5.66,
    floorY: BASEMENT_Y,
    doorW: 1.32,
    doorH: 2.15,
    axis: 'x',
    maxAngle: -1.52,
    doorMat: woodMat,
    withGlass: false,
    colOpts: B_COL,
  });

  // Furnishings inside Small Underground Sleeping Room (Cozy Cot/Bed, Crate Table + Warm Lantern, Chair & Rug)
  box(3.4, 0.03, 2.8, -9.8, BASEMENT_Y + 0.015, -5.2, rugMat, false, true);
  box(2.15, 0.46, 1.28, -11.6, BASEMENT_Y + 0.23, -6.4, sageQuiltMat);
  box(0.42, 0.15, 0.84, -12.35, BASEMENT_Y + 0.52, -6.4, whiteSheetMat, false, false);
  box(0.1, 0.92, 1.32, -12.72, BASEMENT_Y + 0.46, -6.4, darkWoodMat);
  addLocalCollider(-11.6, -6.4, 1.12, 0.68, { ...B_COL, surfTopY: BASEMENT_Y + 0.5 });
  box(0.68, 0.62, 0.68, -12.1, BASEMENT_Y + 0.31, -4.6, woodMat);
  box(0.18, 0.28, 0.18, -12.1, BASEMENT_Y + 0.78, -4.6, warmLampMat, false, false);
  box(1.4, 1.85, 0.54, -8.5, BASEMENT_Y + 0.92, -8.35, darkWoodMat);
  addLocalCollider(-8.5, -8.35, 0.74, 0.3, B_COL);

  // Balanced Interior Lighting across all rooms & basement
  const addLight = (hex, int, dist, lx, ly, lz) => {
    const l = new THREE.PointLight(hex, int, dist, 1.45);
    l.position.set(lx, ly, lz);
    root.add(l);
  };
  addLight(0xeef6e8, 16, 26, -3.5, CEIL_Y - 0.65, 0.0); // Main Hall
  addLight(0xffdfb0, 12, 16, 9.6, CEIL_Y - 0.75, -5.6); // Bedroom
  addLight(0xf0faf8, 14, 16, 9.6, CEIL_Y - 0.75, 0.8);  // Medical Exam Room
  addLight(0xe4f3f0, 16, 22, 2.2, FLOOR_Y - 1.45, -1.2); // Underground Big Hall
  addLight(0xffcf88, 11, 14, -10.2, BASEMENT_Y + 2.65, -5.4); // Underground Sleeping Room

  // =========================================================================
  // 9. ICONIC EXTERIOR PROPS: T.R.O.Y. AMBULANCE #45 & MONKEY BARS
  // =========================================================================
  const mbX = -16.8;
  const mbZ = 3.0;
  for (const side of [-1, 1]) {
    const sx = mbX + side * 0.44;
    box(0.065, 2.48, 0.065, sx, 1.24, mbZ - 1.75, rustIronMat);
    box(0.065, 2.48, 0.065, sx, 1.24, mbZ + 1.75, rustIronMat);
    box(0.065, 0.065, 3.55, sx, 2.46, mbZ, rustIronMat);
  }
  for (let r = 0; r < 8; r++) {
    box(0.92, 0.045, 0.045, mbX, 2.46, mbZ - 1.45 + r * 0.42, rustIronMat, false, false);
  }
  addLocalCollider(mbX, mbZ - 1.75, 0.5, 0.14, { minY: -0.2, maxY: 2.55 });
  addLocalCollider(mbX, mbZ + 1.75, 0.5, 0.14, { minY: -0.2, maxY: 2.55 });

  // Detailed T.R.O.Y. Ambulance #45 parked outside Clinic
  const ambGroup = new THREE.Group();
  ambGroup.position.set(14.5, 0, 11.8);
  ambGroup.rotation.y = -0.38;
  root.add(ambGroup);
  const ambLiveryMat = new THREE.MeshStandardMaterial({ map: createAmbulanceLiveryTexture(), roughness: 0.52 });
  const ambBodyMat = new THREE.MeshStandardMaterial({ color: 0xe5e2d5, roughness: 0.55 });
  const ambPart = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    ambGroup.add(m);
  };
  ambPart(2.26, 2.02, 3.75, 0, 1.56, -0.58, ambBodyMat);
  ambPart(2.06, 0.22, 3.55, 0, 2.66, -0.58, ambBodyMat);
  for (const sx of [-1, 1]) {
    const sidePlane = new THREE.Mesh(new THREE.PlaneGeometry(3.65, 1.88), ambLiveryMat);
    sidePlane.position.set(sx * 1.14, 1.56, -0.58);
    sidePlane.rotation.y = sx * Math.PI * 0.5;
    ambGroup.add(sidePlane);
  }
  ambPart(2.08, 1.42, 1.35, 0, 1.24, 1.92, ambBodyMat);
  ambPart(2.02, 0.88, 0.92, 0, 0.96, 2.95, ambBodyMat);
  ambPart(1.65, 0.42, 0.08, 0, 0.98, 3.42, steelMat);
  ambPart(2.14, 0.2, 0.22, 0, 0.52, 3.46, steelMat);
  ambPart(2.28, 0.2, 0.22, 0, 0.52, -2.52, steelMat);
  ambPart(1.9, 0.68, 0.08, 0, 1.62, 2.52, glassMat);
  ambPart(1.55, 0.18, 0.26, 0, 2.74, 1.32, orangeMat);
  for (const lx of [-0.88, 0.88]) {
    ambPart(0.32, 0.18, 0.14, lx, 2.48, -2.44, redCrossMat);
    ambPart(0.28, 0.18, 0.14, lx, 2.48, 1.34, orangeMat);
  }
  const tireGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.3, 14);
  tireGeo.rotateZ(Math.PI * 0.5);
  for (const [tx, tz] of [[-1.08, 2.05], [1.08, 2.05], [-1.08, -1.52], [1.08, -1.52]]) {
    const tire = new THREE.Mesh(tireGeo, darkMetalMat);
    tire.position.set(tx, 0.44, tz);
    ambGroup.add(tire);
  }
  const ambWorld = toWorld(14.5, 11.8);
  colliders.push({ x: ambWorld.x, z: ambWorld.z, hx: 1.3, hz: 3.1, rotY: rotY - 0.38 });

  const frontAnchor = toWorld(-1.5, HD + 3.0);

  return {
    root,
    colliders,
    floorZones,
    doors,
    signGlowMats,
    warmLightAnchor: new THREE.Vector3(frontAnchor.x, baseY + 3.8, frontAnchor.z),
    update(dt) {
      for (let i = 0; i < doors.length; i++) {
        doors[i].update?.(dt);
      }
    },
  };
}
