import * as THREE from 'three';

function createVerticalBarnPlankTexture(baseHex = '#57544b', darkHex = '#1e1c18') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  const planks = 10;
  const pw = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const shade = ((i * 29) % 24) - 12;
    ctx.fillStyle = shade > 0 ? `rgba(205,200,188,${shade * 0.01})` : `rgba(18,16,12,${-shade * 0.02})`;
    ctx.fillRect(i * pw, 0, pw, 256);
    // Vertical plank seam
    ctx.fillStyle = darkHex;
    ctx.fillRect(i * pw, 0, 2.5, 256);
    // Heavy grime, water streaks & weathered wood stains
    ctx.fillStyle = 'rgba(22,19,14,0.28)';
    for (let g = 0; g < 8; g++) {
      ctx.fillRect(i * pw + 3 + ((g * 7 + i * 3) % (pw - 5)), (g * 31 + i * 19) % 220, 3, 28 + (g * 9) % 40);
    }
  }
  // Dark damp dirt & moss gradient along lower edge
  ctx.fillStyle = 'rgba(24,22,16,0.36)';
  ctx.fillRect(0, 200, 256, 56);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4.5, 1.8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSaveUsDoorTexture(side) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#737167';
  ctx.fillRect(0, 0, 256, 512);
  // Vertical planks
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = 'rgba(28,26,22,0.45)';
    ctx.fillRect(i * 42.6, 0, 2.5, 512);
  }
  // Dripping faded white painted "SAVE US" split across left ("SA / U") & right ("VE / S") door leaves!
  ctx.fillStyle = 'rgba(232, 232, 224, 0.72)';
  ctx.font = 'bold 124px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (side === 'left') {
    ctx.fillText('SA', 132, 130);
    ctx.fillText('U', 185, 315);
  } else {
    ctx.fillText('VE', 124, 130);
    ctx.fillText('S', 72, 315);
  }
  // Subtle paint drips
  ctx.fillStyle = 'rgba(225, 225, 218, 0.45)';
  for (let d = 0; d < 9; d++) {
    const dx = 40 + ((d * 47) % 175);
    const dy = d % 2 === 0 ? 175 : 358;
    ctx.fillRect(dx, dy, 3, 24 + (d * 9) % 35);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createKnowledgeWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#332d26';
  ctx.fillRect(0, 0, 512, 256);
  // Horizontal dark timber slats
  for (let r = 0; r < 8; r++) {
    ctx.fillStyle = r % 2 === 0 ? '#3a332b' : '#2f2922';
    ctx.fillRect(0, r * 32, 512, 30);
    ctx.fillStyle = '#181410';
    ctx.fillRect(0, r * 32 + 30, 512, 2);
  }
  // Dripping eerie white chalk/paint lettering matching Reference Images 4 & 5!
  ctx.fillStyle = 'rgba(226, 224, 214, 0.78)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('KNOWLEDGE COMES', 256, 98);
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('AT A COST', 256, 158);
  // Paint drips
  ctx.fillStyle = 'rgba(218, 216, 206, 0.42)';
  for (let i = 0; i < 18; i++) {
    const x = 60 + ((i * 53) % 390);
    const y = i % 2 === 0 ? 118 : 178;
    ctx.fillRect(x, y, 2.5, 14 + (i * 11) % 28);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the exact enterable FROM Series Barn & Paddock modeled after all 6 reference screenshots:
 * - Weathered silver-grey vertical board-and-batten timber barn with pitched gable roof
 * - Double X-braced front barn doors with faded dripping "SAVE US" paint, bucket & scrub brush
 * - Upper X-braced hayloft shutter, attached left lean-to shed, 3 right-wall windows
 * - Split-rail cedar log livestock paddock, white clawfoot bathtub trough, open shelter & goats
 * - Post-and-beam dark timber interior with scattered golden hay, spoked wagon wheel, oak barrel,
 *   IBC water tote & buckets, stacked wooden livestock crates w/ coiled rope, and
 *   "KNOWLEDGE COMES AT A COST" painted on the back timber wall.
 */
export function buildExactBarn(lm, baseY, textures) {
  const root = new THREE.Group();
  const rotY = lm.rotY ?? 0;
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = rotY;
  root.name = 'Landmark_barn_exact';

  const W = 13.4; // X: -6.7 .. +6.7 (Big, roomy old dirty barn!)
  const D = 18.2; // Z: -9.1 .. +9.1 (+Z = Front facing town road)
  const HW = W * 0.5;
  const HD = D * 0.5;
  const FLOOR_Y = 0.08;
  const WALL_H = 4.6;
  const LOFT_Y = WALL_H - 0.1; // 4.5m walkable rear hayloft deck!
  const RIDGE_H = 3.6;

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const floorZones = [];
  const doors = [];

  const WALL_COL = { minY: -0.4, maxY: WALL_H + RIDGE_H };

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
  const barnPlankTex = createVerticalBarnPlankTexture('#6e6c62', '#262420');
  const barnExtMat = new THREE.MeshStandardMaterial({ map: barnPlankTex, roughness: 0.94 });
  const barnIntMat = new THREE.MeshStandardMaterial({ map: barnPlankTex, color: 0x524c44, roughness: 0.96 });
  const timberPostMat = new THREE.MeshStandardMaterial({ color: 0x453b31, roughness: 0.94 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x353330, roughness: 0.94 });
  const dirtFloorMat = new THREE.MeshStandardMaterial({ color: 0x5e5240, roughness: 0.98 });
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xb79a52, roughness: 0.96 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x6b604e, roughness: 0.92 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x9b8662, roughness: 0.95 });
  const logFenceMat = new THREE.MeshStandardMaterial({ color: 0x7a6852, roughness: 0.95 });
  const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xe4e0d5, roughness: 0.25 });
  const bucketMat = new THREE.MeshStandardMaterial({ color: 0x9ea5a8, roughness: 0.45, metalness: 0.65 });
  const whitePlasticMat = new THREE.MeshStandardMaterial({ color: 0xdeddd5, roughness: 0.55 });
  const warmWinMat = new THREE.MeshStandardMaterial({
    color: 0xd6dad4,
    emissive: 0xffcf88,
    emissiveIntensity: 0.35,
    roughness: 0.22,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffe09c,
    emissive: 0xffb347,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const goatWhiteMat = new THREE.MeshStandardMaterial({ color: 0xded9ce, roughness: 0.92 });
  const goatDarkMat = new THREE.MeshStandardMaterial({ color: 0x26221e, roughness: 0.94 });

  // Walkable packed dirt barn interior floor + CLIMBABLE HAYLOFT LADDER + WALKABLE REAR HAYLOFT DECK!
  const LOFT_Z_EDGE = -HD + 5.4; // -3.7
  const LAD_X_MIN = -4.25;
  const LAD_X_MAX = -2.55;
  const LAD_Z_TOP = LOFT_Z_EDGE; // -3.7
  const LAD_Z_BOT = LOFT_Z_EDGE + 2.2; // -1.5

  floorZones.push({
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const heights = [];
      if (lx >= -HW + 0.1 && lx <= HW - 0.1 && lz >= -HD + 0.1 && lz <= HD + 1.0) {
        heights.push(baseY + FLOOR_Y);
      }
      // Climbable Hayloft Ladder ramp from barn floor (LAD_Z_BOT) up to hayloft deck (LAD_Z_TOP)
      if (lx >= LAD_X_MIN && lx <= LAD_X_MAX && lz >= LAD_Z_TOP - 0.25 && lz <= LAD_Z_BOT + 0.25) {
        const t = Math.max(0, Math.min(1, (LAD_Z_BOT - lz) / (LAD_Z_BOT - LAD_Z_TOP)));
        heights.push(baseY + FLOOR_Y + t * (LOFT_Y - FLOOR_Y));
      }
      // Walkable Rear Wooden Hayloft Deck!
      if (lx >= -HW + 0.2 && lx <= HW - 0.2 && lz >= -HD + 0.2 && lz <= LOFT_Z_EDGE + 0.08) {
        heights.push(baseY + LOFT_Y);
      }
      return heights.length > 0 ? heights : null;
    },
  });
  // Timber entry threshold sill flush with ground
  box(3.8, 0.1, 0.9, 0, FLOOR_Y - 0.04, HD + 0.35, timberPostMat, false, true);

  // Packed dirt barn floor slab + scattered straw patches
  box(W - 0.2, 0.16, D - 0.2, 0, FLOOR_Y - 0.08, 0, dirtFloorMat, false, true);
  for (const [hx, hz, hw, hd] of [
    [-2.4, 3.8, 2.8, 2.4],
    [2.6, 2.5, 2.6, 2.8],
    [0.0, -1.0, 4.2, 3.6],
    [-3.2, -3.8, 2.6, 2.6],
  ]) {
    box(hw, 0.04, hd, hx, FLOOR_Y + 0.02, hz, hayMat, false, true);
  }

  // =========================================================================
  // 1. EXTERIOR WALLS, GABLE ROOF, HAYLOFT SHUTTER & ATTACHED LEFT LEAN-TO SHED
  // =========================================================================
  // Front Wall (+Z = +7.4) with wide 3.6m central barn door opening (x: -1.8 .. +1.8, h: 3.15m)
  const sideW = HW - 1.8; // 3.9m
  box(sideW, WALL_H, 0.26, -HW + sideW * 0.5, WALL_H * 0.5, HD, barnExtMat);
  box(sideW, WALL_H, 0.26, HW - sideW * 0.5, WALL_H * 0.5, HD, barnExtMat);
  box(3.8, WALL_H - 3.15, 0.28, 0, 3.15 + (WALL_H - 3.15) * 0.5, HD, barnExtMat);
  addLocalCollider(-HW + sideW * 0.5, HD, sideW * 0.5, 0.2, WALL_COL);
  addLocalCollider(HW - sideW * 0.5, HD, sideW * 0.5, 0.2, WALL_COL);

  // Back Wall (-Z = -7.4)
  box(W, WALL_H, 0.26, 0, WALL_H * 0.5, -HD, barnExtMat);
  addLocalCollider(0, -HD, HW, 0.22, WALL_COL);

  // Left Wall (-X = -5.7) & Right Wall (+X = +5.7) with 3 high framed windows (Image 1 & 3!)
  box(0.26, WALL_H, D, -HW, WALL_H * 0.5, 0, barnExtMat);
  box(0.26, WALL_H, D, HW, WALL_H * 0.5, 0, barnExtMat);
  addLocalCollider(-HW, 0, 0.22, HD, WALL_COL);
  addLocalCollider(HW, 0, 0.22, HD, WALL_COL);

  for (const wz of [-3.6, -1.0, 1.6]) {
    box(0.32, 0.95, 0.85, HW, 2.95, wz, timberPostMat, false, false);
    box(0.36, 0.78, 0.68, HW, 2.95, wz, warmWinMat, false, false);
  }

  // Triangular Front & Rear Gable Peaks + Upper Hayloft X-Braced Shutter Door!
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-HW, 0);
  gableShape.lineTo(0, RIDGE_H);
  gableShape.lineTo(HW, 0);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.26, bevelEnabled: false });
  for (const gz of [HD - 0.13, -HD - 0.13]) {
    const gm = new THREE.Mesh(gableGeo, barnExtMat);
    gm.position.set(0, WALL_H, gz);
    gm.castShadow = true;
    root.add(gm);
  }
  // Upper hayloft X-braced shutter door centered in front gable (Images 1, 2, 4, 6!)
  box(1.95, 1.55, 0.14, 0, WALL_H + 1.1, HD + 0.16, barnIntMat);
  box(2.15, 0.1, 0.2, 0, WALL_H + 0.3, HD + 0.18, timberPostMat, false, false);
  for (const ang of [0.68, -0.68]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.08), timberPostMat);
    brace.position.set(0, WALL_H + 1.1, HD + 0.23);
    brace.rotation.z = ang;
    root.add(brace);
  }

  // Two Sloped Pitched Gable Roof Planes (solid roof collider prevents clipping through!)
  const slopeLen = Math.hypot(HW + 0.65, RIDGE_H + 0.25);
  const slopeAng = Math.atan2(RIDGE_H, HW);
  for (const side of [-1, 1]) {
    const rPlane = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.18, D + 1.1), roofMat);
    rPlane.position.set(side * (HW * 0.5 + 0.15), WALL_H + RIDGE_H * 0.5 + 0.05, 0);
    rPlane.rotation.z = -side * slopeAng;
    rPlane.castShadow = true;
    rPlane.receiveShadow = true;
    root.add(rPlane);
  }
  addLocalCollider(0, 0, HW + 0.4, HD + 0.4, { minY: LOFT_Y + 2.35, maxY: WALL_H + RIDGE_H + 0.6 });

  // Attached Small Lean-To Shed on Left Side (Image 6 — "Small Shed at the barn")
  const shedW = 2.6;
  const shedD = 7.4;
  const shedX = -HW - shedW * 0.5;
  box(shedW, 2.8, shedD, shedX, 1.4, 0.2, barnExtMat);
  const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(shedW + 0.5, 0.14, shedD + 0.5), roofMat);
  shedRoof.position.set(shedX, 2.95, 0.2);
  shedRoof.rotation.z = 0.24;
  shedRoof.castShadow = true;
  root.add(shedRoof);
  addLocalCollider(shedX, 0.2, shedW * 0.5 + 0.1, shedD * 0.5 + 0.1, { minY: -0.3, maxY: 3.1 });

  // =========================================================================
  // 2. INTERACTIVE DOUBLE X-BRACED "SAVE US" BARN DOORS + BUCKET & BROOM (Image 4!)
  // =========================================================================
  const doorW = 1.8;
  const doorH = 3.12;
  const makeBarnLeaf = (id, label, side) => {
    const hingeX = side === 'left' ? -1.8 : 1.8;
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, FLOOR_Y, HD + 0.05);
    pivot.userData.dynamic = true;
    root.add(pivot);

    const dirX = side === 'left' ? 1 : -1;
    const leafMat = new THREE.MeshStandardMaterial({
      map: createSaveUsDoorTexture(side),
      roughness: 0.92,
    });
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.1), leafMat);
    leaf.position.set(dirX * doorW * 0.5, doorH * 0.5, 0);
    leaf.castShadow = true;
    pivot.add(leaf);

    // Exterior X-bracing & middle crossbar
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.14, 0.14), timberPostMat);
    midBar.position.set(dirX * doorW * 0.5, doorH * 0.48, 0.03);
    pivot.add(midBar);
    for (const ang of [0.92, -0.92]) {
      const xBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.65, 0.13), timberPostMat);
      xBar.position.set(dirX * doorW * 0.5, doorH * 0.5, 0.03);
      xBar.rotation.z = ang;
      pivot.add(xBar);
    }

    const maxAng = side === 'left' ? -1.75 : 1.75; // Swings cleanly outward!
    const doorObj = {
      id,
      label,
      isOpen: false,
      openAmount: 0,
      targetOpen: 0,
      chime: false,
      pivot,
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
          this.openAmount += (this.targetOpen - this.openAmount) * Math.min(1, dt * 6);
          pivot.rotation.y = this.openAmount * maxAng;
        }
      },
    };
    const mw = toWorld(hingeX + dirX * doorW * 0.5, HD + 0.1);
    doorObj.worldPos.set(mw.x, baseY + 1.5, mw.z);

    addLocalCollider(hingeX + dirX * doorW * 0.5, HD + 0.05, doorW * 0.5, 0.18, {
      ...WALL_COL,
      active: () => doorObj.openAmount < 0.45,
    });
    doors.push(doorObj);
    return doorObj;
  };
  const leftBarnDoor = makeBarnLeaf('barn_front_door_left', 'Barn Double Doors', 'left');
  const rightBarnDoor = makeBarnLeaf('barn_front_door_right', 'Barn Double Doors', 'right');
  // Link both double doors so pressing [E] on either leaf swings BOTH "SAVE US" doors wide open together!
  const syncDoubleToggle = (primary, partner) => {
    const orig = primary.toggle.bind(primary);
    primary.toggle = () => {
      const next = orig();
      partner.isOpen = next;
      partner.targetOpen = next ? 1 : 0;
      return next;
    };
  };
  syncDoubleToggle(leftBarnDoor, rightBarnDoor);
  syncDoubleToggle(rightBarnDoor, leftBarnDoor);

  // Galvanized bucket & scrub broom leaning beside front door (Image 4!)
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 12), bucketMat);
  bucket.position.set(1.45, 0.17, HD + 0.55);
  root.add(bucket);
  const broomStick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.55, 6), timberPostMat);
  broomStick.position.set(2.35, 0.78, HD + 0.32);
  broomStick.rotation.z = -0.16;
  root.add(broomStick);
  box(0.28, 0.08, 0.09, 2.48, 1.52, HD + 0.32, timberPostMat, false, false);

  // =========================================================================
  // 3. INTERIOR POST-AND-BEAM FRAMING, "KNOWLEDGE COMES AT A COST" WALL & PROPS (Images 2–5)
  // =========================================================================
  // Heavy interior timber support posts + overhead crossbeams (wide aisle clear of climbable hayloft ladder!)
  for (const pz of [-6.4, -2.0, 2.2, 6.4]) {
    for (const px of [-4.65, 4.65]) {
      box(0.26, LOFT_Y, 0.26, px, LOFT_Y * 0.5, pz, timberPostMat);
      addLocalCollider(px, pz, 0.16, 0.16, { minY: -0.3, maxY: LOFT_Y - 0.1 });
    }
    box(W - 0.4, 0.24, 0.22, 0, WALL_H - 0.12, pz, timberPostMat, false, false);
  }
  // Partial overhead hayloft timber deck at the rear (-Z, z: -HD .. LOFT_Z_EDGE) + safety rail & loft hay bales!
  const loftD = LOFT_Z_EDGE - -HD; // 5.4m
  box(W - 0.4, 0.18, loftD, 0, LOFT_Y - 0.09, -HD + loftD * 0.5, barnIntMat, false, true);
  // Hayloft open-edge wooden safety railing (leaving clear gap at ladder top x: -4.25..-2.55!)
  const leftRailW = LAD_X_MIN - -HW;
  box(leftRailW, 0.92, 0.1, -HW + leftRailW * 0.5, LOFT_Y + 0.46, LOFT_Z_EDGE, timberPostMat, false, false);
  const rightRailW = HW - LAD_X_MAX;
  box(rightRailW, 0.92, 0.1, LAD_X_MAX + rightRailW * 0.5, LOFT_Y + 0.46, LOFT_Z_EDGE, timberPostMat, false, false);
  addLocalCollider(-HW + leftRailW * 0.5, LOFT_Z_EDGE, leftRailW * 0.5, 0.12, { minY: LOFT_Y - 0.1, maxY: LOFT_Y + 1.1 });
  addLocalCollider(LAD_X_MAX + rightRailW * 0.5, LOFT_Z_EDGE, rightRailW * 0.5, 0.12, { minY: LOFT_Y - 0.1, maxY: LOFT_Y + 1.1 });
  // Hay bales & dusty crates stored up in the hayloft
  box(1.3, 0.6, 0.72, 3.8, LOFT_Y + 0.3, -HD + 1.8, hayMat);
  box(1.3, 0.6, 0.72, 4.1, LOFT_Y + 0.9, -HD + 1.7, hayMat);
  box(1.1, 0.65, 0.9, 1.8, LOFT_Y + 0.32, -HD + 1.5, crateMat);
  addLocalCollider(3.9, -HD + 1.75, 0.8, 0.5, { minY: LOFT_Y - 0.1, maxY: LOFT_Y + 1.3 });

  // Iconic "KNOWLEDGE COMES AT A COST" Painted Interior Rear Timber Wall (Images 4 & 5!)
  const knowMat = new THREE.MeshStandardMaterial({
    map: createKnowledgeWallTexture(),
    roughness: 0.9,
  });
  const knowWall = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 3.4), knowMat);
  knowWall.position.set(0, 2.35, -HD + 0.18);
  root.add(knowWall);

  // Authentic wooden livestock stall dividers along the East side + wooden feed trough
  for (const sz of [-5.2, -1.8]) {
    for (const ry of [0.55, 1.05, 1.52]) {
      box(2.4, 0.12, 0.08, 4.35, FLOOR_Y + ry, sz, timberPostMat, false, true);
    }
    addLocalCollider(4.35, sz, 1.2, 0.14, { minY: -0.2, maxY: 1.7 });
  }
  box(0.55, 0.45, 2.2, 5.25, FLOOR_Y + 0.28, -3.5, crateMat); // Livestock feed trough
  box(0.42, 0.12, 2.05, 5.25, FLOOR_Y + 0.48, -3.5, hayMat, false, false);

  // Climbable Wooden Hayloft Ladder leaning smoothly from barn floor (LAD_Z_BOT) up to LOFT_Y (LAD_Z_TOP)!
  const ladMidX = (LAD_X_MIN + LAD_X_MAX) * 0.5; // -3.4
  const ladRun = LAD_Z_BOT - LAD_Z_TOP; // 2.2m
  const ladRise = LOFT_Y - FLOOR_Y; // 4.42m
  const ladLen = Math.hypot(ladRun, ladRise);
  const ladPitch = Math.atan2(ladRun, ladRise);
  for (const lx of [ladMidX - 0.46, ladMidX + 0.46]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, ladLen + 0.25, 0.1), timberPostMat);
    rail.position.set(lx, FLOOR_Y + ladRise * 0.5, (LAD_Z_TOP + LAD_Z_BOT) * 0.5);
    rail.rotation.x = -ladPitch;
    rail.castShadow = true;
    root.add(rail);
  }
  const ladRungs = 13;
  for (let r = 0; r < ladRungs; r++) {
    const t = (r + 0.5) / ladRungs;
    const ry = FLOOR_Y + t * ladRise;
    const rz = LAD_Z_BOT - t * ladRun;
    box(0.92, 0.06, 0.08, ladMidX, ry, rz, timberPostMat, false, false);
  }
  // Pitchfork resting on front-right post
  box(0.04, 1.75, 0.04, 3.25, FLOOR_Y + 0.88, 5.05, timberPostMat, false, false);
  box(0.32, 0.04, 0.04, 3.25, FLOOR_Y + 1.76, 5.05, bucketMat, false, false);
  for (const tx of [-0.12, 0, 0.12]) {
    box(0.025, 0.32, 0.025, 3.25 + tx, FLOOR_Y + 1.92, 5.05, bucketMat, false, false);
  }

  // Stacked Weathered Wooden Livestock Crates + Coiled Hemp Rope in front of "KNOWLEDGE COMES AT A COST" (Images 4 & 5!)
  box(1.55, 0.85, 0.95, 0.1, FLOOR_Y + 0.42, -HD + 2.05, crateMat);
  box(1.25, 0.72, 0.82, 0.15, FLOOR_Y + 1.2, -HD + 2.05, crateMat);
  box(1.28, 0.88, 0.88, -1.45, FLOOR_Y + 0.44, -HD + 2.25, crateMat);
  const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), ropeMat);
  ropeCoil.rotation.x = Math.PI * 0.5;
  ropeCoil.position.set(-1.45, FLOOR_Y + 0.92, -HD + 2.25);
  root.add(ropeCoil);
  addLocalCollider(-0.55, -HD + 2.1, 1.65, 0.6, { ...WALL_COL, surfTopY: FLOOR_Y + 1.56 });

  // Large Golden Hay Mounds & Stacked Hay Bales (Image 3!)
  const hayMound = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), hayMat);
  hayMound.scale.set(1.3, 0.65, 1.1);
  hayMound.position.set(-4.1, FLOOR_Y + 0.45, 3.6);
  root.add(hayMound);
  box(1.1, 0.55, 0.62, -4.4, FLOOR_Y + 0.28, 0.2, hayMat);
  box(1.1, 0.55, 0.62, -4.4, FLOOR_Y + 0.83, 0.1, hayMat);
  addLocalCollider(-4.3, 1.9, 1.1, 2.2, { ...WALL_COL, surfTopY: FLOOR_Y + 1.1 });

  // Spoked Wooden Wagon Wheel leaning against interior left wall + Oak Barrel by doors (Image 3!)
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(-5.35, FLOOR_Y + 0.78, 5.1);
  wheelGroup.rotation.y = Math.PI * 0.5;
  wheelGroup.rotation.x = 0.16;
  wheelGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.055, 8, 18), timberPostMat));
  for (let s = 0; s < 6; s++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6), timberPostMat);
    spoke.rotation.z = (s * Math.PI) / 6;
    wheelGroup.add(spoke);
  }
  root.add(wheelGroup);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.92, 12), timberPostMat);
  barrel.position.set(3.8, FLOOR_Y + 0.46, HD - 0.95);
  root.add(barrel);
  addLocalCollider(3.8, HD - 0.95, 0.4, 0.4, WALL_COL);

  // Wooden Workbench + White IBC Water Tote & Plastic Buckets (Image 2!)
  box(1.15, 1.1, 1.15, 4.4, FLOOR_Y + 1.15, 2.2, whitePlasticMat); // IBC water tote on frame
  box(1.22, 0.6, 1.22, 4.4, FLOOR_Y + 0.3, 2.2, timberPostMat);
  addLocalCollider(4.4, 2.2, 0.65, 0.65, WALL_COL);

  // Warm Hanging Barn Lanterns (clearly illuminates "KNOWLEDGE COMES AT A COST" & hay floor!)
  for (const lz of [-3.2, 2.4]) {
    box(0.04, 0.8, 0.04, 0, WALL_H - 0.45, lz, timberPostMat, false, false);
    box(0.22, 0.3, 0.22, 0, WALL_H - 0.95, lz, lanternMat, false, false);
  }
  const barnLight1 = new THREE.PointLight(0xffcb78, 15, 18, 1.45);
  barnLight1.position.set(0, WALL_H - 1.15, -3.2);
  root.add(barnLight1);
  const barnLight2 = new THREE.PointLight(0xffd288, 13, 18, 1.45);
  barnLight2.position.set(0, WALL_H - 1.15, 2.4);
  root.add(barnLight2);

  // =========================================================================
  // 4. SPLIT-RAIL CEDAR PADDOCK, CLAWFOOT BATHTUB TROUGH, SHELTER & GOATS (Images 1 & 4–5)
  // =========================================================================
  const drawLogFence = (x1, z1, x2, z2, segs) => {
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      box(0.16, 1.38, 0.16, x1 + (x2 - x1) * t, 0.66, z1 + (z2 - z1) * t, logFenceMat);
    }
    const len = Math.hypot(x2 - x1, z2 - z1);
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const ang = Math.atan2(x2 - x1, z2 - z1);
    for (const ry of [0.46, 0.86, 1.22]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, len, 6), logFenceMat);
      rail.rotation.x = Math.PI * 0.5;
      rail.rotation.z = -ang;
      rail.position.set(mx, ry, mz);
      rail.castShadow = true;
      root.add(rail);
    }
    addLocalCollider(mx, mz, 0.2, len * 0.5, { rotY: rotY + ang, minY: -0.2, maxY: 1.25 });
  };
  // Paddock extending along right (+X) and front-right of enlarged barn (clear of +HW = 6.7!)
  drawLogFence(7.0, 9.2, 22.0, 9.2, 5);
  drawLogFence(22.0, 9.2, 22.0, -11.5, 6);
  drawLogFence(22.0, -11.5, 6.8, -11.5, 5);
  drawLogFence(7.0, 9.2, 7.0, 16.0, 3);

  // White Porcelain Clawfoot Bathtub Water Trough in paddock (Image 1!)
  box(1.55, 0.56, 0.74, 9.8, 0.34, 4.8, porcelainMat);
  box(1.38, 0.12, 0.56, 9.8, 0.56, 4.8, new THREE.MeshStandardMaterial({ color: 0x3b4d4f, roughness: 0.15 }), false, false);
  addLocalCollider(9.8, 4.8, 0.82, 0.42, { minY: -0.2, maxY: 0.75 });

  // Open-Sided Rustic Wooden Livestock Shelter at back of paddock (Image 1!)
  const shX = 16.5;
  const shZ = -6.8;
  for (const [px, pz] of [[-2.2, -1.6], [2.2, -1.6], [-2.2, 1.6], [2.2, 1.6]]) {
    box(0.18, 2.35, 0.18, shX + px, 1.18, shZ + pz, timberPostMat);
  }
  const shRoof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.14, 3.8), roofMat);
  shRoof.position.set(shX, 2.42, shZ);
  shRoof.rotation.x = 0.12;
  shRoof.castShadow = true;
  root.add(shRoof);

  // Calm Black-and-White Barn Goats (2 inside barn stall + 2 in paddock, Images 1 & 4–5!)
  const addGoat = (gx, gy, gz, gRot, darkFront = false) => {
    const g = new THREE.Group();
    g.position.set(gx, gy, gz);
    g.rotation.y = gRot;
    const bodyM = darkFront ? goatDarkMat : goatWhiteMat;
    const headM = darkFront ? goatWhiteMat : goatDarkMat;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.84), bodyM);
    b.position.y = 0.62;
    b.castShadow = true;
    g.add(b);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.34), headM);
    hd.position.set(0, 0.86, 0.48);
    g.add(hd);
    for (const [lx, lz] of [[-0.14, 0.28], [0.14, 0.28], [-0.14, -0.28], [0.14, -0.28]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), goatDarkMat);
      leg.position.set(lx, 0.22, lz);
      g.add(leg);
    }
    root.add(g);
  };
  addGoat(2.9, FLOOR_Y, -4.6, 0.6, true);
  addGoat(3.8, FLOOR_Y, -3.5, -0.8, false);
  addGoat(11.4, 0, 2.6, 1.1, false);
  addGoat(13.2, 0, -1.4, -2.1, true);

  const frontAnchor = toWorld(0, HD + 3.2);

  return {
    root,
    colliders,
    floorZones,
    doors,
    warmLightAnchor: new THREE.Vector3(frontAnchor.x, baseY + 3.4, frontAnchor.z),
    update(dt, timeMode = 'day') {
      warmWinMat.emissiveIntensity = timeMode === 'night' ? 1.1 : timeMode === 'dusk' ? 0.68 : 0.24;
      for (let i = 0; i < doors.length; i++) {
        doors[i].update?.(dt);
      }
    },
  };
}
