import * as THREE from 'three';

function createCaveRockTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#332f2b';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    const x = (i * 53) % 256;
    const y = (i * 79) % 256;
    const w = 14 + (i % 28);
    const h = 10 + (i % 22);
    const v = 34 + (i % 28);
    ctx.fillStyle = `rgb(${v + 4}, ${v}, ${v - 4})`;
    ctx.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural ancient FROM cave mural texture:
 * Boats arriving, 7 stone ritual slabs, F-like tree/talisman runes,
 * the Giant Red Entity, and historical dates (1506, 1609, 1864, 1978).
 */
function createFromCaveMuralTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d2824';
  ctx.fillRect(0, 0, 512, 256);
  // Rough rock noise
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = 'rgba(18,15,12,0.35)';
    ctx.fillRect((i * 67) % 512, (i * 43) % 256, 18, 12);
  }

  // Primitive white-ochre boats arriving (left side)
  ctx.strokeStyle = '#c8baa0';
  ctx.lineWidth = 4;
  for (const [bx, by] of [[55, 160], [115, 175]]) {
    ctx.beginPath();
    ctx.arc(bx, by, 24, 0, Math.PI, false);
    ctx.stroke();
    // Stick figures inside boat
    for (const ox of [-10, 0, 10]) {
      ctx.beginPath();
      ctx.moveTo(bx + ox, by);
      ctx.lineTo(bx + ox, by - 22);
      ctx.stroke();
    }
  }

  // 7 Stone Ritual Slabs (center-bottom)
  ctx.fillStyle = '#b4a890';
  for (let s = 0; s < 7; s++) {
    ctx.fillRect(170 + s * 22, 182, 14, 24);
  }

  // Iconic F-like Talisman / Tree Rune Symbols (center-top)
  ctx.strokeStyle = '#d4c39a';
  ctx.lineWidth = 4;
  for (const fx of [185, 245, 305]) {
    ctx.beginPath();
    ctx.moveTo(fx, 44);
    ctx.lineTo(fx, 128);
    ctx.moveTo(fx, 56);
    ctx.lineTo(fx + 22, 46);
    ctx.moveTo(fx, 80);
    ctx.lineTo(fx + 20, 72);
    ctx.moveTo(fx, 104);
    ctx.lineTo(fx + 18, 98);
    ctx.stroke();
  }

  // The Giant Red Entity / Overlord (right side)
  ctx.strokeStyle = '#b8241c';
  ctx.fillStyle = '#b8241c';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(420, 72, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(420, 92);
  ctx.lineTo(420, 178);
  ctx.moveTo(420, 114);
  ctx.lineTo(378, 146);
  ctx.moveTo(420, 114);
  ctx.lineTo(462, 146);
  ctx.moveTo(420, 178);
  ctx.lineTo(392, 232);
  ctx.moveTo(420, 178);
  ctx.lineTo(448, 232);
  ctx.stroke();

  // Historical dates etched in pale chalk
  ctx.fillStyle = 'rgba(220,210,190,0.72)';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('1506   1609   1864   1978', 110, 238);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the enterable FROM Series Monster Cave & Underground Tunnels (-112, 166):
 * - Craggy mossy forest cliff mouth opening North (-Z = -14) toward town
 * - Smooth sloped subterranean entry tunnel descending -3.8m underground
 * - Ancient FROM cave mural walls (boats, 7 slabs, F-runes, Red Entity, dates)
 * - Central Ritual Altar Cavern with 7 flat stone slabs & overhead root FROM spiral symbol
 * - West & East rocky Monster Sleeping Alcoves where all 12 Night Creatures stand
 *   motionless in daytime trance until Dusk/Night!
 */
export function buildMonsterCave(lm, baseY) {
  const root = new THREE.Group();
  root.position.set(lm.x, baseY, lm.z);
  root.name = 'Landmark_monster_cave';

  const CAVE_Y = -3.8; // Underground cavern floor depth
  const CAVE_H = 4.6;  // Cavern ceiling height above CAVE_Y
  const TUNNEL_Z_OUT = -14.2; // Cave mouth facing North toward town
  const TUNNEL_Z_IN = -4.2;   // Bottom of sloped entry tunnel

  const colliders = [];
  const floorZones = [];
  const sleepSpots = [];

  const rockMat = new THREE.MeshStandardMaterial({
    map: createCaveRockTexture(),
    roughness: 0.96,
  });
  const cliffMossMat = new THREE.MeshStandardMaterial({ color: 0x384231, roughness: 0.98 });
  const wetFloorMat = new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.78 });
  const rootWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.95 });
  const slabStoneMat = new THREE.MeshStandardMaterial({ color: 0x625f58, roughness: 0.92 });
  const muralMat = new THREE.MeshStandardMaterial({
    map: createFromCaveMuralTexture(),
    roughness: 0.94,
  });
  const relicWoodMat = new THREE.MeshStandardMaterial({ color: 0x5d432c, roughness: 0.9 });
  const relicRedMat = new THREE.MeshStandardMaterial({ color: 0x8a3428, roughness: 0.85 });

  const addLocalCollider = (lx, lz, hx, hz, opts = {}) => {
    const col = { x: lm.x + lx, z: lm.z + lz, hx, hz, rotY: 0 };
    if (opts.minY !== undefined) col.minY = baseY + opts.minY;
    if (opts.maxY !== undefined) col.maxY = baseY + opts.maxY;
    colliders.push(col);
    return col;
  };

  const box = (w, h, d, x, y, z, mat, cast = false, recv = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    root.add(m);
    return m;
  };

  // =========================================================================
  // 1. WALKABLE FLOOR ZONES (Sloped Cave Tunnel + Main Cavern + West & East Alcoves)
  // =========================================================================
  floorZones.push({
    isCave: true,
    suppressesTerrain(wx, wz) {
      const lx = wx - lm.x;
      const lz = wz - lm.z;
      return lx >= -16.5 && lx <= 16.5 && lz >= -13.5 && lz <= 15.5;
    },
    containsAndHeight(wx, wz) {
      const lx = wx - lm.x;
      const lz = wz - lm.z;
      // Sloped entry tunnel descending South from z = -14.5 (ground 0) -> z = -4.2 (CAVE_Y = -3.8)
      if (lx >= -2.6 && lx <= 2.6 && lz >= TUNNEL_Z_OUT - 0.8 && lz <= TUNNEL_Z_IN + 0.4) {
        const t = Math.max(0, Math.min(1, (lz - TUNNEL_Z_OUT) / (TUNNEL_Z_IN - TUNNEL_Z_OUT)));
        return baseY + t * CAVE_Y;
      }
      // Underground Main Cavern & West/East Monster Sleeping Alcoves
      if (lx >= -16.0 && lx <= 16.0 && lz >= TUNNEL_Z_IN && lz <= 14.8) {
        return baseY + CAVE_Y;
      }
      return null;
    },
  });

  // =========================================================================
  // 2. EXTERIOR CRAGGY MOSSY CLIFF FACE & CAVE MOUTH (Facing North toward town!)
  // =========================================================================
  // Flattened hilltop mound sitting strictly ABOVE the cavern ceiling (no rock triangles poking through roof!)
  const cliffCap = new THREE.Mesh(new THREE.DodecahedronGeometry(16.5, 1), cliffMossMat);
  cliffCap.scale.set(1.28, 0.24, 1.08);
  cliffCap.position.set(0, 5.1, 2.5);
  cliffCap.receiveShadow = true;
  cliffCap.castShadow = true;
  root.add(cliffCap);

  // Craggy boulders flanking the cave mouth (x = ±5.0, z = -14.2) + wide rocky arch lintel
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 1), rockMat);
    pillar.scale.set(0.95, 1.35, 1.1);
    pillar.position.set(side * 5.0, 1.8, TUNNEL_Z_OUT);
    pillar.castShadow = true;
    root.add(pillar);
    addLocalCollider(side * 5.0, TUNNEL_Z_OUT, 2.0, 2.1, { minY: -2.0, maxY: 6.0 });
  }
  const archTop = new THREE.Mesh(new THREE.DodecahedronGeometry(3.1, 1), rockMat);
  archTop.scale.set(1.85, 0.65, 1.05);
  archTop.position.set(0, 5.25, TUNNEL_Z_OUT);
  archTop.castShadow = true;
  root.add(archTop);

  // Hanging gnarled dead tree roots draping high above the cave mouth entrance
  for (const rx of [-1.8, -0.6, 0.9, 1.9]) {
    const rt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 1.8, 6), rootWoodMat);
    rt.position.set(rx, 3.6, TUNNEL_Z_OUT - 0.6);
    rt.rotation.z = (rx > 0 ? -1 : 1) * 0.22;
    root.add(rt);
  }

  // =========================================================================
  // 3. SLOPED ENTRY TUNNEL + ANCIENT FROM CAVE MURALS
  // =========================================================================
  const tunLen = TUNNEL_Z_IN - TUNNEL_Z_OUT; // 10.0m
  const tunPitch = Math.atan2(Math.abs(CAVE_Y), tunLen);
  const tunFloor = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, Math.hypot(tunLen, CAVE_Y) + 0.6), wetFloorMat);
  tunFloor.position.set(0, CAVE_Y * 0.5 - 0.16, (TUNNEL_Z_OUT + TUNNEL_Z_IN) * 0.5);
  tunFloor.rotation.x = tunPitch;
  tunFloor.receiveShadow = true;
  root.add(tunFloor);

  const tunCeil = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.6, Math.hypot(tunLen, CAVE_Y) + 1.0), rockMat);
  tunCeil.position.set(0, CAVE_Y * 0.5 + 3.85, (TUNNEL_Z_OUT + TUNNEL_Z_IN) * 0.5);
  tunCeil.rotation.x = tunPitch;
  root.add(tunCeil);

  for (const side of [-1, 1]) {
    box(1.1, 6.8, tunLen + 1.2, side * 3.1, CAVE_Y * 0.5 + 1.2, (TUNNEL_Z_OUT + TUNNEL_Z_IN) * 0.5, rockMat);
    addLocalCollider(side * 3.1, (TUNNEL_Z_OUT + TUNNEL_Z_IN) * 0.5, 0.58, tunLen * 0.5, { minY: CAVE_Y - 1.0, maxY: 4.0 });
  }

  // Iconic Ancient FROM Cave Murals lining BOTH sides of the entry tunnel!
  for (const side of [-1, 1]) {
    const mural = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.5), muralMat);
    mural.position.set(side * 2.52, CAVE_Y * 0.5 + 1.55, (TUNNEL_Z_OUT + TUNNEL_Z_IN) * 0.5 + 0.5);
    mural.rotation.y = -side * Math.PI * 0.5;
    root.add(mural);
  }

  // =========================================================================
  // 4. CENTRAL RITUAL ALTAR CAVERN + 7 STONE SLABS + OVERHEAD ROOT SPIRAL + SLEEP ALCOVES
  // =========================================================================
  const CAV_W = 32.0; // X: -16 .. +16
  const CAV_D = 19.0; // Z: -4.2 .. +14.8
  const CAV_MID_Z = 5.3;

  // Damp underground cavern floor & rocky ceiling
  box(CAV_W + 1.0, 0.35, CAV_D + 1.0, 0, CAVE_Y - 0.18, CAV_MID_Z, wetFloorMat, false, true);
  box(CAV_W + 2.0, 1.2, CAV_D + 2.0, 0, CAVE_Y + CAVE_H + 0.5, CAV_MID_Z, rockMat);

  // Enclosing jagged rock cavern perimeter walls (leaving 5.2m wide entry tunnel opening at x: -2.6..+2.6, z = -4.2!)
  const northSideW = 16.0 - 2.6;
  box(northSideW, CAVE_H + 1.0, 1.2, -16.0 + northSideW * 0.5, CAVE_Y + CAVE_H * 0.5, TUNNEL_Z_IN - 0.4, rockMat);
  box(northSideW, CAVE_H + 1.0, 1.2, 16.0 - northSideW * 0.5, CAVE_Y + CAVE_H * 0.5, TUNNEL_Z_IN - 0.4, rockMat);
  box(CAV_W + 1.5, CAVE_H + 1.0, 1.4, 0, CAVE_Y + CAVE_H * 0.5, 15.0, rockMat);
  box(1.4, CAVE_H + 1.0, CAV_D + 1.5, -16.2, CAVE_Y + CAVE_H * 0.5, CAV_MID_Z, rockMat);
  box(1.4, CAVE_H + 1.0, CAV_D + 1.5, 16.2, CAVE_Y + CAVE_H * 0.5, CAV_MID_Z, rockMat);

  addLocalCollider(-16.0 + northSideW * 0.5, TUNNEL_Z_IN - 0.4, northSideW * 0.5, 0.65, { minY: CAVE_Y - 1, maxY: 2 });
  addLocalCollider(16.0 - northSideW * 0.5, TUNNEL_Z_IN - 0.4, northSideW * 0.5, 0.65, { minY: CAVE_Y - 1, maxY: 2 });
  addLocalCollider(0, 15.0, 16.5, 0.75, { minY: CAVE_Y - 1, maxY: 2 });
  addLocalCollider(-16.2, CAV_MID_Z, 0.75, CAV_D * 0.5 + 0.5, { minY: CAVE_Y - 1, maxY: 2 });
  addLocalCollider(16.2, CAV_MID_Z, 0.75, CAV_D * 0.5 + 0.5, { minY: CAVE_Y - 1, maxY: 2 });

  // Large back cavern wall mural (Red Entity & Ritual!)
  const backMural = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 3.2), muralMat);
  backMural.position.set(0, CAVE_Y + 2.2, 14.25);
  backMural.rotation.y = Math.PI;
  root.add(backMural);

  // 7 Ancient Flat Stone Ritual Slabs arranged in a circle (offset so tunnel entrance walkway at x=0 is wide open!)
  for (let s = 0; s < 7; s++) {
    const ang = (s / 7) * Math.PI * 2 + 0.45;
    const sx = Math.cos(ang) * 4.4;
    const sz = 5.6 + Math.sin(ang) * 4.0;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.56, 0.85), slabStoneMat);
    slab.position.set(sx, CAVE_Y + 0.28, sz);
    slab.rotation.y = -ang + Math.PI * 0.5;
    slab.receiveShadow = true;
    root.add(slab);
    addLocalCollider(sx, sz, 0.85, 0.65, { minY: CAVE_Y - 0.5, maxY: CAVE_Y + 0.75 });
  }

  // Iconic Overhead Tangled Tree-Root FROM Spiral Symbol looking up from the 7 slabs!
  const spiralCenter = new THREE.Vector3(0, CAVE_Y + CAVE_H - 0.25, 5.2);
  for (let k = 0; k < 3; k++) {
    const ang = (k / 3) * Math.PI * 2;
    const rootArm = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.08, 6, 18, Math.PI * 1.15), rootWoodMat);
    rootArm.rotation.x = Math.PI * 0.5;
    rootArm.rotation.z = ang;
    rootArm.position.copy(spiralCenter);
    root.add(rootArm);
  }
  // Stalactites & natural rock columns framing the West & East monster alcoves
  for (const [px, pz] of [[-7.8, 1.5], [-7.8, 9.2], [7.8, 1.5], [7.8, 9.2]]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, CAVE_H + 0.2, 7), rockMat);
    col.position.set(px, CAVE_Y + CAVE_H * 0.5, pz);
    root.add(col);
    addLocalCollider(px, pz, 0.85, 0.85, { minY: CAVE_Y - 0.5, maxY: CAVE_Y + CAVE_H });
  }

  // Stolen vintage relics hoarded by the creatures (old suitcase, toy truck, crates!)
  box(0.85, 0.28, 0.58, -5.6, CAVE_Y + 0.14, 12.2, relicWoodMat);
  box(0.42, 0.24, 0.24, -4.4, CAVE_Y + 0.12, 12.5, relicRedMat);
  box(0.95, 0.65, 0.75, 5.8, CAVE_Y + 0.32, 12.0, relicWoodMat);

  // Define 12 Monster Daytime Sleeping Alcove Positions (6 in West alcove, 6 in East alcove)
  const alcoveCoords = [
    [-13.2, -0.8, Math.PI * 0.5],
    [-13.5, 2.4, Math.PI * 0.5],
    [-13.2, 5.6, Math.PI * 0.5],
    [-13.5, 8.8, Math.PI * 0.5],
    [-12.2, 11.8, Math.PI * 0.75],
    [-9.6, 12.6, Math.PI],
    [13.2, -0.8, -Math.PI * 0.5],
    [13.5, 2.4, -Math.PI * 0.5],
    [13.2, 5.6, -Math.PI * 0.5],
    [13.5, 8.8, -Math.PI * 0.5],
    [12.2, 11.8, -Math.PI * 0.75],
    [9.6, 12.6, Math.PI],
  ];
  for (const [ax, az, aYaw] of alcoveCoords) {
    sleepSpots.push({
      x: lm.x + ax,
      y: baseY + CAVE_Y,
      z: lm.z + az,
      yaw: aYaw,
    });
  }

  // Eerie dim subterranean lighting (blue-grey cold tunnel glow + warm ritual hearth over the 7 stone slabs!)
  const tunnelLight = new THREE.PointLight(0x88a4b0, 12, 18, 1.45);
  tunnelLight.position.set(0, CAVE_Y * 0.5 + 2.4, (TUNNEL_Z_OUT + TUNNEL_Z_IN) * 0.5);
  root.add(tunnelLight);

  const alcoveGlowL = new THREE.PointLight(0x6b8294, 6, 16, 1.5);
  alcoveGlowL.position.set(-11.5, CAVE_Y + 2.4, 5.5);
  root.add(alcoveGlowL);
  const alcoveGlowR = new THREE.PointLight(0x6b8294, 6, 16, 1.5);
  alcoveGlowR.position.set(11.5, CAVE_Y + 2.4, 5.5);
  root.add(alcoveGlowR);

  // Subtle dark passage arch to the East of the mural linking to the Underground Tunnel Network
  const passageMat = new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 1.0 });
  const passageArch = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.8, 0.3),
    passageMat
  );
  passageArch.position.set(10.2, CAVE_Y + 1.4, 14.2);
  root.add(passageArch);
  const altarLight = new THREE.PointLight(0xc89a6a, 14, 22, 1.45);
  altarLight.position.set(0, CAVE_Y + 3.6, 5.2);
  root.add(altarLight);
  const westLight = new THREE.PointLight(0x6c8896, 9, 15, 1.5);
  westLight.position.set(-11.5, CAVE_Y + 3.1, 5.5);
  root.add(westLight);
  const eastLight = new THREE.PointLight(0x6c8896, 9, 15, 1.5);
  eastLight.position.set(11.5, CAVE_Y + 3.1, 5.5);
  root.add(eastLight);

  return {
    root,
    colliders,
    floorZones,
    doors: [],
    sleepSpots,
    caveExitWorld: new THREE.Vector3(lm.x, baseY, lm.z + TUNNEL_Z_OUT - 3.5),
    caveTunnelMidWorld: new THREE.Vector3(lm.x, baseY + CAVE_Y * 0.5, lm.z + (TUNNEL_Z_OUT + TUNNEL_Z_IN) * 0.5),
    caveCenterWorld: new THREE.Vector3(lm.x, baseY + CAVE_Y, lm.z + 5.2),
    warmLightAnchor: new THREE.Vector3(lm.x, baseY + 2.5, lm.z + TUNNEL_Z_OUT - 2.0),
  };
}
