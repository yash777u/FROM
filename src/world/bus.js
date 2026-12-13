import * as THREE from 'three';
import { batchStaticGroup } from './geometryBatcher.js';

/**
 * Generates crisp procedural CanvasTexture for the front nose fascia ("GRAND RAPIDS RUNNER").
 */
function createFrontSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Off-white coach fiberglass base
  ctx.fillStyle = '#e7eae5';
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle green wing swoosh on left side (matches reference still)
  ctx.fillStyle = '#8fb3a2';
  ctx.beginPath();
  ctx.moveTo(70, 145);
  ctx.quadraticCurveTo(185, 110, 265, 128);
  ctx.quadraticCurveTo(190, 150, 95, 165);
  ctx.closePath();
  ctx.fill();

  // "GRAND RAPIDS RUNNER" bold forest-teal lettering
  ctx.fillStyle = '#145a46';
  ctx.font = 'bold 66px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GRAND RAPIDS RUNNER', 575, 132);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates procedural CanvasTexture for the side body livery (white upper + forest-green swoosh + lettering).
 */
function createSideLiveryTexture(mirror = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Off-white lower coach hull
  ctx.fillStyle = '#e6e9e4';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.save();
  if (mirror) {
    ctx.translate(1024, 0);
    ctx.scale(-1, 1);
  }

  // Bold diagonal forest-teal swoosh along side
  ctx.fillStyle = '#18634c';
  ctx.beginPath();
  ctx.moveTo(0, 46);
  ctx.lineTo(740, 46);
  ctx.lineTo(930, 215);
  ctx.lineTo(0, 215);
  ctx.closePath();
  ctx.fill();

  // White accent slash cutting through green band
  ctx.fillStyle = '#e6e9e4';
  ctx.beginPath();
  ctx.moveTo(640, 46);
  ctx.lineTo(700, 46);
  ctx.lineTo(860, 215);
  ctx.lineTo(800, 215);
  ctx.closePath();
  ctx.fill();

  // Luggage bay panel seam lines & chrome latches
  ctx.strokeStyle = 'rgba(20, 30, 28, 0.35)';
  ctx.lineWidth = 3;
  for (let x = 180; x <= 780; x += 150) {
    ctx.beginPath();
    ctx.moveTo(x, 118);
    ctx.lineTo(x, 248);
    ctx.stroke();
    ctx.fillStyle = '#b6beb9';
    ctx.fillRect(x - 16, 204, 12, 8);
  }

  ctx.restore();

  // Crisp white "GRAND RAPIDS RUNNER" side branding
  ctx.fillStyle = '#eef2ee';
  ctx.font = 'bold 46px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GRAND RAPIDS RUNNER', mirror ? 640 : 380, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the iconic FROM Series Season 2 "GRAND RAPIDS RUNNER" Coach Bus (Randall's Bus):
 * - Authentic exterior: white fiberglass body, forest-green diagonal swoosh livery & lettering,
 *   glossy black nose mask, split panoramic windshield with wipers, destination sign + 5 amber
 *   clearance lights, teardrop headlights & amber blinkers, oversized side mirrors, 6 wheels
 *   (front steer + tandem rear axles), and twin roof AC pods.
 * - Walkable full interior:
 *   - Interactive outward-swinging front curb door ([E] Open/Close) with upper & lower glass panes
 *   - 3-step illuminated entry stairwell climbing to raised cabin floor
 *   - Driver cockpit (steering wheel, dashboard, seat, "Watch your step" header, hanging Talisman)
 *   - 2+2 rows of deep royal-blue plush coach seats flanking the central aisle
 *   - Curved white overhead luggage racks with signature yellow/gold handrail lips
 *   - Dark blue carpeted ceiling with glowing recessed cabin dome lights
 *   - Rear restroom cubicle + Randall's lived-in sleeping blanket, duffel bag & lantern
 */
export function buildExactBus(lm, baseY) {
  const root = new THREE.Group();
  const rotY = lm.rotY ?? 0;
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = rotY;
  root.name = 'Landmark_grand_rapids_bus_exact';

  const W = 3.1;     // X: -1.55 .. +1.55
  const HW = W * 0.5;
  const L = 13.6;    // Z: -6.8  .. +6.8 (+Z = Front nose, -Z = Rear)
  const HL = L * 0.5;

  const CABIN_Y = 1.1;
  const CEIL_Y = 3.42;
  const ROOF_Y = 3.58;
  const WALL_T = 0.14;

  // Front entry door opening on curb side (-X, Z: +4.95 .. +6.15)
  const DOOR_Z_MIN = 4.95;
  const DOOR_Z_MAX = 6.15;
  const DOOR_W = DOOR_Z_MAX - DOOR_Z_MIN; // 1.20m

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
  const floorZones = [];

  // --- Materials ---
  const whiteBodyMat = new THREE.MeshStandardMaterial({ color: 0xe5e8e3, roughness: 0.48, metalness: 0.15 });
  const greenLiveryMat = new THREE.MeshStandardMaterial({ color: 0x18634c, roughness: 0.52, metalness: 0.12 });
  const blackTrimMat = new THREE.MeshStandardMaterial({ color: 0x181b1d, roughness: 0.42, metalness: 0.25 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x262a2d, roughness: 0.55, metalness: 0.65 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc9d0d4, roughness: 0.25, metalness: 0.85 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1d, roughness: 0.94 });

  const frontSignMat = new THREE.MeshStandardMaterial({
    map: createFrontSignTexture(),
    roughness: 0.46,
    metalness: 0.1,
  });
  const sideLeftMat = new THREE.MeshStandardMaterial({
    map: createSideLiveryTexture(false),
    roughness: 0.48,
    metalness: 0.12,
  });
  const sideRightMat = new THREE.MeshStandardMaterial({
    map: createSideLiveryTexture(true),
    roughness: 0.48,
    metalness: 0.12,
  });

  // Interior Materials (exact palette from reference stills!)
  const aisleFloorMat = new THREE.MeshStandardMaterial({ color: 0x45494b, roughness: 0.88 });
  const seatBlueMat = new THREE.MeshStandardMaterial({ color: 0x0f3b6e, roughness: 0.92 });
  const ceilingBlueMat = new THREE.MeshStandardMaterial({ color: 0x19425c, roughness: 0.9 });
  const binWhiteMat = new THREE.MeshStandardMaterial({ color: 0xd9ddd9, roughness: 0.68 });
  const yellowRailMat = new THREE.MeshStandardMaterial({ color: 0xcfa42c, roughness: 0.42, metalness: 0.2 });
  const cabinWallMat = new THREE.MeshStandardMaterial({ color: 0xd0d4cf, roughness: 0.82 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0x5c362c, roughness: 0.94 });
  const duffelMat = new THREE.MeshStandardMaterial({ color: 0x3b4735, roughness: 0.92 });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x6c8899,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
  });
  const cabinLampMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4ff,
    emissive: 0xbce3ff,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const amberLightMat = new THREE.MeshStandardMaterial({
    color: 0xff9d2e,
    emissive: 0xff7b00,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fa,
    emissive: 0xffe8b8,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xb32020,
    emissive: 0x991111,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });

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
    colliders.push(c);
  };

  const BUS_COL = { minY: -0.5, maxY: 4.5 };
  const SEAT_COL = { minY: CABIN_Y - 0.5, maxY: CABIN_Y + 2.2 };

  // =========================================================================
  // 1. WALKABLE FLOOR ZONES (ENTRY STAIRWELL + RAISED CABIN FLOOR)
  // =========================================================================
  floorZones.push({
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const heights = [];

      // 3-step curb entry stairwell ramp (X: -1.85 .. -0.45, Z: DOOR_Z_MIN .. DOOR_Z_MAX)
      if (lx >= -1.85 && lx <= -0.45 && lz >= DOOR_Z_MIN - 0.1 && lz <= DOOR_Z_MAX + 0.1) {
        const t = Math.max(0, Math.min(1, (lx - -1.75) / (-0.52 - -1.75)));
        heights.push(baseY + t * CABIN_Y);
      }

      // Main raised interior coach floor (leaving stairwell cutout clear)
      const inCabin = lx >= -HW + 0.12 && lx <= HW - 0.12 && lz >= -HL + 0.25 && lz <= HL - 0.25;
      const inStairHole = lx < -0.5 && lz > DOOR_Z_MIN - 0.05 && lz < DOOR_Z_MAX + 0.05;
      if (inCabin && !inStairHole) {
        heights.push(baseY + CABIN_Y);
      }

      return heights.length > 0 ? heights : null;
    },
  });

  // =========================================================================
  // 2. CHASSIS, UNDERCARRIAGE, 6 WHEELS & LUGGAGE BAYS
  // =========================================================================
  // Lower chassis belly & wheel-well undercarriage
  box(W - 0.22, 0.72, L - 0.4, 0, 0.72, -0.05, darkMetalMat);
  // Cabin floor slab (split around the front curb stairwell)
  box(W - 0.16, 0.12, DOOR_Z_MIN - -HL, 0, CABIN_Y - 0.06, (-HL + DOOR_Z_MIN) * 0.5, aisleFloorMat, false, true);
  box(W - 0.16, 0.12, HL - DOOR_Z_MAX, 0, CABIN_Y - 0.06, (DOOR_Z_MAX + HL) * 0.5, aisleFloorMat, false, true);
  box(HW + 0.52, 0.12, DOOR_W, (HW - 0.52) * 0.5, CABIN_Y - 0.06, (DOOR_Z_MIN + DOOR_Z_MAX) * 0.5, aisleFloorMat, false, true);

  // Metallic center aisle runner strips
  box(0.05, 0.015, L - 3.6, -0.48, CABIN_Y + 0.008, -0.5, chromeMat, false, true);
  box(0.05, 0.015, L - 3.6, 0.48, CABIN_Y + 0.008, -0.5, chromeMat, false, true);

  // 3-Step Illuminated Entry Stairwell with Yellow Safety Nosings
  for (let s = 0; s < 3; s++) {
    const sx = -1.42 + s * 0.34;
    const sy = 0.28 + s * 0.32;
    box(0.36, 0.08, DOOR_W - 0.06, sx, sy, (DOOR_Z_MIN + DOOR_Z_MAX) * 0.5, aisleFloorMat, false, true);
    box(0.04, 0.09, DOOR_W - 0.06, sx - 0.17, sy + 0.005, (DOOR_Z_MIN + DOOR_Z_MAX) * 0.5, yellowRailMat, false, false);
  }
  // Yellow vertical entry grab handrail
  const grabPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.9, 6), yellowRailMat);
  grabPole.position.set(-0.56, CABIN_Y + 0.95, DOOR_Z_MIN - 0.04);
  root.add(grabPole);

  // 6 Coach Wheels (Front steer axle + Tandem rear drive/tag axles)
  const tireGeo = new THREE.CylinderGeometry(0.54, 0.54, 0.34, 14);
  tireGeo.rotateZ(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.36, 12);
  rimGeo.rotateZ(Math.PI * 0.5);
  for (const wz of [4.0, -3.2, -4.55]) {
    for (const wx of [-HW + 0.1, HW - 0.1]) {
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.position.set(wx, 0.54, wz);
      tire.castShadow = true;
      root.add(tire);
      const rim = new THREE.Mesh(rimGeo, chromeMat);
      rim.position.set(wx, 0.54, wz);
      root.add(rim);
    }
  }

  // =========================================================================
  // 3. EXTERIOR BODY SHELL, SIDE LIVERY, WINDOWS, ROOF & FRONT NOSE
  // =========================================================================
  // --- Roof & Ceiling ---
  box(W, 0.16, L, 0, ROOF_Y, 0, whiteBodyMat);
  box(W - 0.2, 0.06, L - 0.3, 0, CEIL_Y, 0, ceilingBlueMat, false, true);
  // Twin Roof AC / HVAC Pods + Emergency Hatch
  box(1.85, 0.34, 3.1, 0, ROOF_Y + 0.24, 1.4, whiteBodyMat);
  box(1.85, 0.32, 2.4, 0, ROOF_Y + 0.23, -3.4, whiteBodyMat);
  box(0.82, 0.1, 0.82, 0, ROOF_Y + 0.1, -0.7, whiteBodyMat);

  // --- Side Walls (Lower Solid Livery Skirt + Upper Panoramic Window Row + Header) ---
  const WIN_SILL = CABIN_Y + 0.72; // 1.82
  const WIN_TOP = CABIN_Y + 2.02;  // 3.12
  const WIN_H = WIN_TOP - WIN_SILL;

  // Left Side (+X, continuous full length)
  box(WALL_T, WIN_SILL - 0.38, L - 0.2, HW - WALL_T * 0.5, (WIN_SILL + 0.38) * 0.5, 0, sideLeftMat);
  box(0.04, WIN_SILL - CABIN_Y, L - 0.3, HW - WALL_T - 0.02, (WIN_SILL + CABIN_Y) * 0.5, 0, cabinWallMat, false, true);
  box(WALL_T, ROOF_Y - WIN_TOP, L - 0.2, HW - WALL_T * 0.5, (ROOF_Y + WIN_TOP) * 0.5, 0, blackTrimMat);
  addLocalCollider(HW - 0.05, 0, 0.14, HL, BUS_COL);

  // Right / Curb Side (-X, split cleanly around front entry door Z: 4.95..6.15!)
  const rRearLen = DOOR_Z_MIN - (-HL + 0.1);
  const rRearMid = (-HL + 0.1 + DOOR_Z_MIN) * 0.5;
  box(WALL_T, WIN_SILL - 0.38, rRearLen, -HW + WALL_T * 0.5, (WIN_SILL + 0.38) * 0.5, rRearMid, sideRightMat);
  box(0.04, WIN_SILL - CABIN_Y, rRearLen - 0.1, -HW + WALL_T + 0.02, (WIN_SILL + CABIN_Y) * 0.5, rRearMid, cabinWallMat, false, true);
  box(WALL_T, ROOF_Y - WIN_TOP, rRearLen, -HW + WALL_T * 0.5, (ROOF_Y + WIN_TOP) * 0.5, rRearMid, blackTrimMat);
  addLocalCollider(-HW + 0.05, rRearMid, 0.14, rRearLen * 0.5, BUS_COL);

  // Right-side front corner pillar (Z: 6.15..6.7) + door header
  const rFrontLen = (HL - 0.1) - DOOR_Z_MAX;
  const rFrontMid = (DOOR_Z_MAX + HL - 0.1) * 0.5;
  box(WALL_T, ROOF_Y - 0.38, rFrontLen, -HW + WALL_T * 0.5, (ROOF_Y + 0.38) * 0.5, rFrontMid, blackTrimMat);
  addLocalCollider(-HW + 0.05, rFrontMid, 0.14, rFrontLen * 0.5, BUS_COL);
  box(WALL_T, ROOF_Y - 2.95, DOOR_W, -HW + WALL_T * 0.5, (ROOF_Y + 2.95) * 0.5, (DOOR_Z_MIN + DOOR_Z_MAX) * 0.5, blackTrimMat);

  // Side Panoramic Windows, Dark Gaskets, White Interior Pillars & Yellow Grab Handles
  const winPillarsZ = [-6.6, -5.0, -3.4, -1.8, -0.2, 1.4, 3.0, 4.6];
  for (let i = 0; i < winPillarsZ.length; i++) {
    const pz = winPillarsZ[i];
    for (const sx of [-1, 1]) {
      box(WALL_T + 0.02, WIN_H + 0.04, 0.16, sx * (HW - WALL_T * 0.5), WIN_SILL + WIN_H * 0.5, pz, blackTrimMat);
      // White interior window pillar + vertical yellow grab handle
      box(0.05, WIN_H, 0.18, sx * (HW - WALL_T - 0.02), WIN_SILL + WIN_H * 0.5, pz, cabinWallMat, false, true);
      if (i > 0 && i < winPillarsZ.length - 1) {
        box(0.03, 0.55, 0.03, sx * (HW - WALL_T - 0.07), WIN_SILL + 0.48, pz, yellowRailMat, false, false);
      }
    }
    if (i < winPillarsZ.length - 1) {
      const segLen = winPillarsZ[i + 1] - pz - 0.16;
      const midZ = (pz + winPillarsZ[i + 1]) * 0.5;
      for (const sx of [-1, 1]) {
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(segLen, WIN_H - 0.04), glassMat);
        pane.rotation.y = Math.PI * 0.5;
        pane.position.set(sx * (HW - 0.06), WIN_SILL + WIN_H * 0.5, midZ);
        root.add(pane);
      }
    }
  }
  // Driver's Left Front Side Window (Z: 4.6..6.65)
  const drvWin = new THREE.Mesh(new THREE.PlaneGeometry(1.9, WIN_H - 0.04), glassMat);
  drvWin.rotation.y = Math.PI * 0.5;
  drvWin.position.set(HW - 0.06, WIN_SILL + WIN_H * 0.5, 5.65);
  root.add(drvWin);

  // --- Front Face (+Z = +6.8): Black Nose Mask, Split Windshield, GRAND RAPIDS RUNNER Fascia & Lights ---
  // Heavy black lower front bumper
  box(W + 0.08, 0.42, 0.28, 0, 0.52, HL + 0.04, blackTrimMat);
  // White fascia with "GRAND RAPIDS RUNNER" lettering + green swoosh
  box(W - 0.04, 0.62, 0.16, 0, 1.04, HL - 0.04, frontSignMat);
  // Glossy black upper nose band directly under windshield
  box(W - 0.02, 0.42, 0.18, 0, 1.56, HL - 0.04, blackTrimMat);
  // Teardrop Headlights & Amber Corner Turn Signals
  for (const sx of [-1, 1]) {
    box(0.42, 0.22, 0.08, sx * 1.08, 0.88, HL + 0.04, chromeMat, false, false);
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10), headlightMat);
    hl.rotation.x = Math.PI * 0.5;
    hl.position.set(sx * 1.02, 0.88, HL + 0.06);
    root.add(hl);
    box(0.22, 0.24, 0.1, sx * 1.4, 0.88, HL + 0.03, amberLightMat, false, false);
  }
  // Split 2-Pane Panoramic Windshield + Center Mullion + Twin Wipers
  const wsPane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.34, 1.38), glassMat);
  wsPane.position.set(0, 2.46, HL - 0.02);
  root.add(wsPane);
  box(0.07, 1.42, 0.12, 0, 2.46, HL - 0.02, blackTrimMat); // Center mullion
  box(0.14, 1.45, 0.16, -HW + 0.08, 2.46, HL - 0.04, blackTrimMat);
  box(0.14, 1.45, 0.16, HW - 0.08, 2.46, HL - 0.04, blackTrimMat);
  for (const wx of [-0.65, 0.65]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.035, 0.04), blackTrimMat);
    wiper.position.set(wx, 1.84, HL + 0.03);
    wiper.rotation.z = 0.08;
    root.add(wiper);
  }
  // Upper Black Destination Sign Box + 5 Amber Roof Marker Lights
  box(W - 0.1, 0.44, 0.18, 0, 3.36, HL - 0.04, blackTrimMat);
  for (const mx of [-1.25, -0.35, 0, 0.35, 1.25]) {
    box(0.12, 0.07, 0.08, mx, ROOF_Y + 0.07, HL - 0.08, amberLightMat, false, false);
  }
  // Twin Oversized Side Mirrors on Steel Arms
  for (const sx of [-1, 1]) {
    box(0.42, 0.04, 0.04, sx * (HW + 0.18), 2.55, HL - 0.05, darkMetalMat, false, false);
    box(0.14, 0.48, 0.24, sx * (HW + 0.36), 2.38, HL + 0.04, blackTrimMat);
  }
  addLocalCollider(0, HL - 0.05, HW, 0.18, BUS_COL);

  // --- Rear Bulkhead (-Z = -6.8) with Engine Louvers & Red Taillights ---
  box(W, ROOF_Y - 0.38, WALL_T, 0, (ROOF_Y + 0.38) * 0.5, -HL + WALL_T * 0.5, whiteBodyMat);
  box(W - 0.1, 0.36, 0.22, 0, 0.54, -HL - 0.04, blackTrimMat);
  box(W - 0.3, 0.9, 0.06, 0, 1.25, -HL - 0.02, greenLiveryMat, false, false);
  for (const sx of [-1, 1]) {
    box(0.32, 0.18, 0.08, sx * 1.18, 1.15, -HL - 0.04, tailLightMat, false, false);
    box(0.24, 0.12, 0.08, sx * 1.18, 0.94, -HL - 0.04, amberLightMat, false, false);
  }
  addLocalCollider(0, -HL + 0.05, HW, 0.18, BUS_COL);

  // =========================================================================
  // 4. INTERACTIVE OUTWARD-SWINGING FRONT COACH DOOR ([E] Open / Close)
  // =========================================================================
  const doorPivot = new THREE.Group();
  doorPivot.userData.dynamic = true;
  doorPivot.position.set(-HW + 0.04, 0.36, DOOR_Z_MAX);
  root.add(doorPivot);

  const doorLeaf = new THREE.Group();
  doorLeaf.userData.dynamic = true;
  doorLeaf.position.set(0, 0, -DOOR_W * 0.5);
  // Lower white/black coach door panel + lower rectangular peep window (matches image_91eec8!)
  box(0.08, 0.42, DOOR_W - 0.04, 0, 0.21, 0, blackTrimMat, true, true, doorLeaf, true);
  box(0.08, 0.88, DOOR_W - 0.04, 0, 0.86, 0, whiteBodyMat, true, true, doorLeaf, true);
  box(0.1, 0.48, 0.72, 0, 0.76, 0, glassMat, false, false, doorLeaf, true);
  box(0.1, 0.05, 0.78, 0, 1.02, 0, blackTrimMat, false, false, doorLeaf, true);
  box(0.1, 0.05, 0.78, 0, 0.5, 0, blackTrimMat, false, false, doorLeaf, true);
  // Upper full-height glass door frame (Randall looking out in image_91eee8!)
  box(0.08, 1.32, 0.1, 0, 1.94, -DOOR_W * 0.5 + 0.05, blackTrimMat, true, true, doorLeaf, true);
  box(0.08, 1.32, 0.1, 0, 1.94, DOOR_W * 0.5 - 0.05, blackTrimMat, true, true, doorLeaf, true);
  box(0.08, 0.12, DOOR_W - 0.04, 0, 2.54, 0, blackTrimMat, true, true, doorLeaf, true);
  box(0.04, 1.18, DOOR_W - 0.22, 0, 1.92, 0, glassMat, false, false, doorLeaf, true);
  doorPivot.add(doorLeaf);

  const doorWorldPos = toWorld(-HW - 0.25, (DOOR_Z_MIN + DOOR_Z_MAX) * 0.5);
  const busDoorObj = {
    id: 'grand_rapids_bus_door',
    label: 'Bus Entry Door',
    isOpen: false,
    openAmount: 0,
    worldPos: new THREE.Vector3(doorWorldPos.x, baseY + 1.45, doorWorldPos.z),
    chime: false,
    toggle() {
      this.isOpen = !this.isOpen;
      return this.isOpen;
    },
    update(dt) {
      const target = this.isOpen ? 1 : 0;
      if (Math.abs(target - this.openAmount) > 0.001) {
        this.openAmount += (target - this.openAmount) * Math.min(1, dt * 6.0);
        // Swings outward and forward just like the open door in image_91eec8.jpg!
        doorPivot.rotation.y = -this.openAmount * 1.65;
      }
    },
  };
  addLocalCollider(-HW + 0.04, (DOOR_Z_MIN + DOOR_Z_MAX) * 0.5, 0.16, DOOR_W * 0.5, {
    ...BUS_COL,
    active: () => busDoorObj.openAmount < 0.45,
  });
  doors.push(busDoorObj);

  // =========================================================================
  // 5. FULL COACH INTERIOR: DRIVER COCKPIT, BLUE 2+2 SEATS, OVERHEAD BINS & CAMP
  // =========================================================================
  // --- Driver's Cockpit (+X front corner) ---
  box(1.15, 0.72, 0.65, 0.85, CABIN_Y + 0.36, 6.25, blackTrimMat); // Angled dashboard console
  box(0.56, 0.52, 0.54, 0.92, CABIN_Y + 0.26, 5.25, seatBlueMat);  // Driver seat base
  box(0.56, 0.78, 0.14, 0.92, CABIN_Y + 0.78, 5.02, seatBlueMat);  // Driver seat back
  // Steering column & wheel
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.75, 6), darkMetalMat);
  col.position.set(0.92, CABIN_Y + 0.72, 5.95);
  col.rotation.x = 0.55;
  root.add(col);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.024, 6, 14), blackTrimMat);
  wheel.position.set(0.92, CABIN_Y + 0.98, 5.72);
  wheel.rotation.x = 0.9;
  root.add(wheel);
  // "Watch your step" yellow header strip & hanging Stone Talisman above windshield
  box(2.5, 0.08, 0.06, 0, CEIL_Y - 0.16, 6.55, yellowRailMat, false, false);
  const talisman = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.11, 0),
    new THREE.MeshStandardMaterial({ color: 0x8e8a7d, roughness: 0.92 })
  );
  talisman.scale.set(0.85, 1.25, 0.45);
  talisman.position.set(-0.32, CEIL_Y - 0.42, 6.45);
  root.add(talisman);

  // --- Overhead Luggage Bins with Signature Yellow Handrail Lips (both sides!) ---
  const binLen = L - 2.6;
  const binMidZ = -0.7;
  for (const sx of [-1, 1]) {
    // Angled white bin compartments
    box(0.62, 0.38, binLen, sx * (HW - 0.44), CEIL_Y - 0.26, binMidZ, binWhiteMat, false, true);
    // Signature yellow/gold lower grab rail running along entire overhead bin
    box(0.06, 0.065, binLen + 0.04, sx * (HW - 0.76), CEIL_Y - 0.46, binMidZ, yellowRailMat, false, false);
    // Overhead bin compartment dividers
    for (let dz = -5.6; dz <= 4.4; dz += 1.65) {
      box(0.64, 0.4, 0.03, sx * (HW - 0.44), CEIL_Y - 0.26, dz, darkMetalMat, false, false);
    }
  }

  // --- Glowing Recessed Center-Aisle Cabin Dome Lights (matches image_91ef3e!) ---
  for (let lz = -5.2; lz <= 4.6; lz += 1.65) {
    box(0.32, 0.04, 0.18, 0, CEIL_Y - 0.03, lz, cabinLampMat, false, false);
  }

  // --- 2+2 Rows of Royal-Blue Plush Coach Seats (8 rows per side) ---
  const seatRowsZ = [4.0, 2.85, 1.7, 0.55, -0.6, -1.75, -2.9, -4.05];
  for (let r = 0; r < seatRowsZ.length; r++) {
    const sz = seatRowsZ[r];
    for (const sx of [-1, 1]) {
      // Skip the very rear-right seat where the coach restroom cubicle sits
      if (sx === -1 && r >= seatRowsZ.length - 1) continue;
      // Pair of seats (window seat + aisle seat)
      for (const offset of [0.76, 1.2]) {
        const px = sx * offset;
        box(0.41, 0.14, 0.46, px, CABIN_Y + 0.44, sz, seatBlueMat);          // Seat cushion
        box(0.06, 0.4, 0.36, px, CABIN_Y + 0.2, sz - 0.02, darkMetalMat);    // Pedestal base
        box(0.41, 0.88, 0.14, px, CABIN_Y + 0.84, sz - 0.21, seatBlueMat);   // High plush backrest
      }
      // Black aisle armrest
      box(0.06, 0.08, 0.34, sx * 0.53, CABIN_Y + 0.62, sz + 0.02, blackTrimMat, false, false);
    }
  }
  // Clean side-row seat colliders so player walks effortlessly down the central aisle
  addLocalCollider(1.02, 0.0, 0.46, 4.6, SEAT_COL);
  addLocalCollider(-1.02, 0.55, 0.46, 3.9, SEAT_COL);

  // --- Rear Coach Restroom Cubicle (back-right corner) + Rear Bench ---
  box(1.12, CEIL_Y - CABIN_Y, 1.45, -HW + 0.68, (CABIN_Y + CEIL_Y) * 0.5, -5.85, cabinWallMat);
  box(0.06, 1.9, 0.66, -HW + 1.24, CABIN_Y + 0.95, -5.8, darkMetalMat, false, false);
  addLocalCollider(-HW + 0.68, -5.85, 0.58, 0.75, SEAT_COL);
  // Back-left rear bench
  box(1.35, 0.46, 0.52, 0.72, CABIN_Y + 0.23, -6.15, seatBlueMat);
  box(1.35, 0.85, 0.16, 0.72, CABIN_Y + 0.82, -6.42, seatBlueMat);
  addLocalCollider(0.72, -6.15, 0.68, 0.34, SEAT_COL);

  // --- Randall's Lived-In Season 2 Camp Props (Blanket, Duffel Bag & Lantern) ---
  box(0.86, 0.08, 0.56, 0.96, CABIN_Y + 0.54, 0.55, blanketMat, false, true);
  box(0.32, 0.24, 0.54, -0.92, CABIN_Y + 0.62, 1.72, duffelMat);
  const campLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.22, 8), amberLightMat);
  campLantern.position.set(0.88, CABIN_Y + 0.62, 2.88);
  root.add(campLantern);

  // =========================================================================
  // 6. DISTANCE-CULLED INTERIOR CABIN, HEADLIGHT & SWITCHABLE LIGHTING
  // =========================================================================
  let busLightsOn = true;
  let lastTimeMode = 'day';
  let lastCamPos = null;

  const frontCabinLight = new THREE.PointLight(0xd8eeff, 9, 18, 1.35);
  frontCabinLight.position.set(0, CEIL_Y - 0.55, 3.2);
  root.add(frontCabinLight);

  const rearCabinLight = new THREE.PointLight(0xd8eeff, 9, 18, 1.35);
  rearCabinLight.position.set(0, CEIL_Y - 0.55, -2.6);
  root.add(rearCabinLight);

  const headlightSpillLight = new THREE.PointLight(0xfff0cc, 0, 22, 1.4);
  headlightSpillLight.position.set(0, 1.45, HL + 3.0);
  root.add(headlightSpillLight);

  const syncBusLights = (timeMode = lastTimeMode, cameraPos = lastCamPos) => {
    lastTimeMode = timeMode || 'day';
    lastCamPos = cameraPos;
    const dx = cameraPos ? cameraPos.x - lm.x : 0;
    const dz = cameraPos ? cameraPos.z - lm.z : 0;
    const lit = dx * dx + dz * dz < 42 * 42;

    if (busLightsOn) {
      cabinLampMat.emissiveIntensity = 3.2;
      headlightMat.emissiveIntensity = 3.6;
      tailLightMat.emissiveIntensity = 2.8;
      amberLightMat.emissiveIntensity = 2.2;
      const cabInt = lastTimeMode === 'night' ? 18 : lastTimeMode === 'dusk' ? 14 : 9;
      frontCabinLight.visible = lit;
      rearCabinLight.visible = lit;
      frontCabinLight.intensity = lit ? cabInt : 0;
      rearCabinLight.intensity = lit ? cabInt : 0;
      const headInt = lastTimeMode === 'night' ? 18 : lastTimeMode === 'dusk' ? 11 : 4;
      headlightSpillLight.visible = lit;
      headlightSpillLight.intensity = lit ? headInt : 0;
    } else {
      cabinLampMat.emissiveIntensity = 0.05;
      headlightMat.emissiveIntensity = 0.05;
      tailLightMat.emissiveIntensity = 0.05;
      amberLightMat.emissiveIntensity = 0.05;
      frontCabinLight.visible = false;
      rearCabinLight.visible = false;
      headlightSpillLight.visible = false;
      frontCabinLight.intensity = 0;
      rearCabinLight.intensity = 0;
      headlightSpillLight.intensity = 0;
    }
  };

  // Interactive Bus Light Switch by the driver dash
  const switchW = toWorld(0.38, 5.75);
  doors.push({
    id: 'bus_light_switch',
    isLightSwitch: true,
    label: 'Bus Lights',
    isOpen: true,
    worldPos: new THREE.Vector3(switchW.x, baseY + CABIN_Y + 0.95, switchW.z),
    maxRange: 2.8,
    getPromptText: () => (busLightsOn ? 'Turn Off Bus Lights' : 'Turn On Bus Lights'),
    toggle() {
      busLightsOn = !busLightsOn;
      this.isOpen = busLightsOn;
      syncBusLights();
      return busLightsOn;
    },
  });

  // Sittable Bus Driver Seat (allows pressing F / Lights button for full headlight beam!)
  const beamOriginW = toWorld(0, HL + 0.6);
  const beamTargetW = toWorld(0, HL + 24);
  const busVehicleLights = {
    isOn: () => busLightsOn,
    setInteriorGlow() {},
    toggle(force) {
      busLightsOn = typeof force === 'boolean' ? force : !busLightsOn;
      syncBusLights();
      return busLightsOn;
    },
    getBeamPose: () => ({
      origin: new THREE.Vector3(beamOriginW.x, baseY + 1.0, beamOriginW.z),
      target: new THREE.Vector3(beamTargetW.x, baseY + 0.2, beamTargetW.z),
    }),
  };

  const seatPromptW = toWorld(0.45, 5.25);
  const seatEyeW = toWorld(0.92, 5.25);
  const seatExitW = toWorld(0.05, 5.15);
  const busDriverSeat = {
    id: 'bus_driver_seat',
    label: 'Bus Driver Seat',
    isDriver: false,
    eyePos: new THREE.Vector3(seatEyeW.x, baseY + CABIN_Y + 1.18, seatEyeW.z),
    exitPos: new THREE.Vector3(seatExitW.x, baseY + CABIN_Y, seatExitW.z),
    forwardYaw: rotY + Math.PI,
    pulseDoor: () => {},
  };
  doors.push({
    id: 'bus_driver_seat_interact',
    isVehicleSeat: true,
    label: 'Bus Driver Seat',
    isOpen: false,
    worldPos: new THREE.Vector3(seatPromptW.x, baseY + CABIN_Y + 0.95, seatPromptW.z),
    maxRange: 2.4,
    getPromptText: (ctrl) =>
      ctrl?.seatedVehicle?.currentSeat === busDriverSeat ? 'Stand Up from Bus Driver Seat' : 'Sit in Bus Driver Seat',
    toggle(ctrlArg) {
      const ctrl = ctrlArg || window.__FROM_WORLD__?.controller;
      if (!ctrl?.enterSeat) return false;
      if (ctrl.seatedVehicle?.currentSeat === busDriverSeat) {
        ctrl.exitSeat();
        return false;
      }
      ctrl.enterSeat({
        seats: [busDriverSeat],
        seatIndex: 0,
        currentSeat: busDriverSeat,
        vehicleLights: busVehicleLights,
      });
      return true;
    },
  });

  const warmAnchor = toWorld(0, 5.5);

  batchStaticGroup(root);
  root.userData.dynamic = true;

  return {
    root,
    colliders,
    doors,
    floorZones,
    warmLightAnchor: new THREE.Vector3(warmAnchor.x, baseY + 2.2, warmAnchor.z),
    update(dt, timeMode, cameraPos) {
      busDoorObj.update(dt);
      syncBusLights(timeMode, cameraPos);
    },
  };
}
