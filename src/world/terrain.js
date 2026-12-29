import * as THREE from 'three';
import { WORLD_SIZE, LANDMARKS, ROADS, CLEARING_ZONES } from '../data/townLayout.js';

// Fast deterministic hash & smooth 2D value noise
function hash2(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x, z, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * (valueNoise2D(x * freq, z * freq) * 2 - 1);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gaussian(x, z, cx, cz, rx, rz) {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  return Math.exp(-(dx * dx + dz * dz));
}

// Precompute road segments for gentle terrain roadbed smoothing and dirt coloration
const ROAD_SEGMENTS = [];
for (const road of ROADS) {
  const pts = road.points;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz || 1;
    ROAD_SEGMENTS.push({ ax, az, bx, bz, dx, dz, lenSq, halfW: road.width * 0.5, type: road.type });
  }
}

export function distanceToNearestRoad(x, z) {
  let minD = Infinity;
  let roadType = null;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    let t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const px = s.ax + s.dx * t;
    const pz = s.az + s.dz * t;
    const d = Math.hypot(x - px, z - pz) - s.halfW;
    if (d < minD) {
      minD = d;
      roadType = s.type;
    }
  }
  return { dist: minD, type: roadType };
}

/**
 * Un-leveled macro valley elevation of FROM Town (Beaver Bank, Nova Scotia).
 * - Colony House crowns the northern hill (~15m)
 * - Clinic sits on the NE ridge (~13m)
 * - Central Meadow slopes cleanly from Fennerty Crescent down to Burnett Dr
 * - Main Street / Lower Town sits on a flat valley floor (~0.5m)
 * - Outer perimeter rises into enclosing forested hills (18m - 34m)
 */
function rawTopographyHeight(x, z) {
  // Base rolling Nova Scotia micro-undulation
  let h = fbm2D(x * 0.0085, z * 0.0085, 3) * 1.45;

  // Main Street valley floor flattening (z around +35 to +118, x around -105 to +115)
  const valleyMask =
    (1 - smoothstep(22, 68, Math.abs(z - 78))) *
    (1 - smoothstep(95, 155, Math.abs(x - 6)));
  h *= 1 - valleyMask * 0.85;
  h += 0.55;

  // Colony House Hill (broad proud northern hill sloping south toward town!)
  const colonyHill = gaussian(x, z, -40, -142, 86, 78) * 14.8;
  // Upper Fennerty Crescent shoulder extending NE toward Clinic
  const crescentRidge = gaussian(x, z, 28, -96, 78, 56) * 9.8;
  // Clinic NE Hilltop Plateau
  const clinicHill = gaussian(x, z, 106, -104, 58, 52) * 12.6;
  // Eastern slope behind Root Cellar & Barn
  const eastSlope = gaussian(x, z, 118, -14, 62, 62) * 6.4;
  // Gentle western woodland bluff beyond West Highway (Abby's Grave hillside)
  const westBluff = gaussian(x, z, -172, 20, 62, 145) * 11.5;

  h += Math.max(colonyHill, crescentRidge * 0.92 + clinicHill * 0.78) * 0.92;
  h += clinicHill * 0.34 + eastSlope * 0.55 + westBluff * 0.65;

  // Enclosing forested valley rim beyond town clearings (trapped in the valley feeling!)
  const radial = Math.hypot(x * 0.92, (z + 10) * 0.88);
  const rimT = smoothstep(155, 315, radial);
  const rimNoise = (fbm2D(x * 0.011 + 7.1, z * 0.011 - 3.4, 3) + 0.55) * 0.7;
  // Keep north & south highway corridors cut naturally through the forested rim
  const northCut = gaussian(x, z, -108, -255, 24, 95);
  const southCut = gaussian(x, z, 14, 245, 26, 95);
  const corridorFactor = 1 - Math.min(0.88, northCut + southCut);
  h += rimT * (18.5 + rimNoise * 14) * corridorFactor;

  return h;
}

// Precompute oriented rectangular foundation pads for every landmark so 100% of every
// building's walls, corners, porches, steps, and driveways sit completely flush with ground level!
const LANDMARK_PADS = LANDMARKS.map((lm) => {
  const rotY = lm.rotY || 0;
  const isLake = lm.kind === 'forest_lake';
  const extraW = lm.id === 'clinic' ? 8.0 : lm.id === 'barn' ? 9.5 : 4.8;
  const extraD = lm.id === 'clinic' ? 8.2 : lm.id === 'colony_house' ? 7.2 : 5.2;
  const flatHX = isLake ? lm.padRadius * 0.55 : (lm.width || 8) * 0.5 + extraW;
  const flatHZ = isLake ? lm.padRadius * 0.55 : (lm.depth || 8) * 0.5 + extraD;
  const apron = isLake ? 10.0 : 8.5;
  return {
    id: lm.id,
    x: lm.x,
    z: lm.z,
    cos: Math.cos(rotY),
    sin: Math.sin(rotY),
    flatHX,
    flatHZ,
    apron,
    boundR: Math.hypot(flatHX + apron, flatHZ + apron),
    height: rawTopographyHeight(lm.x, lm.z),
  };
});

/**
 * Authoritative continuous terrain height query used by terrain mesh, roads,
 * buildings, instanced trees, grass, and player collision.
 * Guarantees 0.00m height mismatch across every building footprint & entry step!
 */
export function getTerrainHeight(x, z) {
  let h = rawTopographyHeight(x, z);

  // Order-independent oriented-OBB pad leveling (partition-of-unity blend so neighboring pads never drift!)
  let sumWeightSq = 0;
  let sumWeightedH = 0;
  let maxBlend = 0;

  for (let i = 0; i < LANDMARK_PADS.length; i++) {
    const pad = LANDMARK_PADS[i];
    const dx = x - pad.x;
    const dz = z - pad.z;
    if (dx * dx + dz * dz >= pad.boundR * pad.boundR) continue;

    const lx = Math.abs(dx * pad.cos - dz * pad.sin);
    const lz = Math.abs(dx * pad.sin + dz * pad.cos);
    const ex = Math.max(0, lx - pad.flatHX);
    const ez = Math.max(0, lz - pad.flatHZ);
    const dBox = Math.hypot(ex, ez);

    if (dBox <= 1e-4) {
      // Directly inside the building's foundation/porch pad -> exact flat match!
      h = pad.height;
      maxBlend = 0;
      break;
    }
    if (dBox < pad.apron) {
      const w = 1 - smoothstep(0, pad.apron, dBox);
      const w2 = w * w * (3 - 2 * w);
      sumWeightSq += w2;
      sumWeightedH += w2 * pad.height;
      if (w > maxBlend) maxBlend = w;
    }
  }

  if (maxBlend > 0 && sumWeightSq > 0) {
    const targetPadH = sumWeightedH / sumWeightSq;
    h = h * (1 - maxBlend) + targetPadH * maxBlend;
  }

  // Carve organic natural lake basin for The Brundles Forest Lake (-14, -222)
  const lakeD = Math.hypot((x - -14) / 25.5, (z - -222) / 18.0);
  if (lakeD < 1.15) {
    const basin = 1 - smoothstep(0.42, 1.08, lakeD);
    h -= basin * 3.1;
  }

  return h;
}

export function getLandmarkBaseHeight(id) {
  const pad = LANDMARK_PADS.find((p) => p.id === id);
  return pad ? getTerrainHeight(pad.x, pad.z) : 0.6;
}

/**
 * Returns [0..1] indicating how deeply inside the open town clearings a point sits.
 * 1 = open meadow/town, 0 = dense surrounding forest.
 */
export function getClearingFactor(x, z) {
  let best = 0;
  for (let i = 0; i < CLEARING_ZONES.length; i++) {
    const c = CLEARING_ZONES[i];
    const d = Math.hypot((x - c.x) / c.rx, (z - c.z) / c.rz);
    const f = 1 - smoothstep(0.76, 1.08, d);
    if (f > best) best = f;
  }
  return best;
}

/**
 * Builds the vertex-colored Nova Scotia valley terrain mesh.
 */
export function buildTerrain(textures, quality = 'high') {
  const segments = quality === 'low' ? 196 : 276;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  // Cutout bounds for:
  // 1) Stone Church interior (-87, 51, walls 9.6m x 15.0m) -> prevents grass in underground basement
  // 2) Motel Pool basin (-15, 48, basin 12.8m x 6.6m) -> prevents grass in sunken pool & prevents deck dip!
  // 3) Colony House interior (-44, -144, walls 22.0m x 13.6m) -> prevents grass in Colony House stone basement!
  // 4) Clinic (Schoolhouse) rotated interior (108, -102, rotY=-1.35, 28m x 18m) -> prevents green grass in Clinic basement!
  // 5) Monster Cave & Underground Tunnels (-112, 166, 34m x 28m) -> prevents green grass inside cavern!
  const cutouts = [
    { xMin: -91.6, xMax: -82.4, zMin: 43.7, zMax: 58.3 },
    { xMin: -21.3, xMax: -8.7, zMin: 44.8, zMax: 51.2 },
    { xMin: -54.5, xMax: -33.5, zMin: -150.3, zMax: -137.7 },
    { xMin: -129.0, xMax: -95.0, zMin: 151.6, zMax: 181.8 },
  ];
  const obbCutouts = [
    { cx: 108, cz: -102, hx: 13.75, hz: 8.75, cos: Math.cos(-1.35), sin: Math.sin(-1.35) },
    { cx: 32, cz: 86, hx: 6.9, hz: 4.8, cos: Math.cos(Math.PI), sin: Math.sin(Math.PI) },
    { cx: -54, cz: 84, hx: 8.6, hz: 4.5, cos: Math.cos(Math.PI), sin: Math.sin(Math.PI) },
    { cx: -51.9, cz: 91.1, hx: 6.2, hz: 2.3, cos: Math.cos(Math.PI), sin: Math.sin(Math.PI) },
    { cx: 84, cz: 49, hx: 4.2, hz: 6.8, cos: Math.cos(-0.32), sin: Math.sin(-0.32) },
    { cx: -64, cz: 48, hx: 5.7, hz: 5.9, cos: 1, sin: 0 },
    { cx: -41, cz: 48, hx: 5.7, hz: 5.9, cos: 1, sin: 0 },
    { cx: 24, cz: 47, hx: 5.7, hz: 5.9, cos: 1, sin: 0 },
    { cx: -80, cz: 86, hx: 5.7, hz: 5.9, cos: -1, sin: 0 },
    { cx: -26, cz: 86, hx: 5.7, hz: 5.9, cos: -1, sin: 0 },
  ];
  const insideCutoutVert = new Uint8Array(pos.count);

  // Palette inspired by the real Beaver Bank Nova Scotia aerial imagery
  const meadowGreen = new THREE.Color('#5c6844');
  const dryHillGrass = new THREE.Color('#777452');
  const mossyForest = new THREE.Color('#35442b');
  const roadVergeDirt = new THREE.Color('#665d4b');
  const concreteApron = new THREE.Color('#7c7a72');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let z = pos.getZ(i);
    for (let k = 0; k < cutouts.length; k++) {
      const b = cutouts[k];
      if (x > b.xMin && x < b.xMax && z > b.zMin && z < b.zMax) {
        insideCutoutVert[i] = k + 1;
        const dLeft = x - b.xMin;
        const dRight = b.xMax - x;
        const dBack = z - b.zMin;
        const dFront = b.zMax - z;
        const m = Math.min(dLeft, dRight, dBack, dFront);
        if (m === dLeft) x = b.xMin;
        else if (m === dRight) x = b.xMax;
        else if (m === dBack) z = b.zMin;
        else z = b.zMax;
        pos.setX(i, x);
        pos.setZ(i, z);
        break;
      }
    }
    for (let k = 0; k < obbCutouts.length; k++) {
      const ob = obbCutouts[k];
      const dx = x - ob.cx;
      const dz = z - ob.cz;
      const lx = dx * ob.cos - dz * ob.sin;
      const lz = dx * ob.sin + dz * ob.cos;
      if (Math.abs(lx) < ob.hx && Math.abs(lz) < ob.hz) {
        insideCutoutVert[i] = cutouts.length + k + 1;
        const dL = lx + ob.hx;
        const dR = ob.hx - lx;
        const dB = lz + ob.hz;
        const dF = ob.hz - lz;
        const m = Math.min(dL, dR, dB, dF);
        let nlx = lx;
        let nlz = lz;
        if (m === dL) nlx = -ob.hx;
        else if (m === dR) nlx = ob.hx;
        else if (m === dB) nlz = -ob.hz;
        else nlz = ob.hz;
        x = ob.cx + nlx * ob.cos + nlz * ob.sin;
        z = ob.cz - nlx * ob.sin + nlz * ob.cos;
        pos.setX(i, x);
        pos.setZ(i, z);
        break;
      }
    }
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const clearing = getClearingFactor(x, z);
    const n1 = fbm2D(x * 0.025 + 11.2, z * 0.025 - 4.8, 3) * 0.5 + 0.5;
    const n2 = fbm2D(x * 0.075, z * 0.075, 2) * 0.5 + 0.5;

    // Blend forest floor -> lush meadow -> dry golden Nova Scotia hilltop patches
    tmpColor.copy(mossyForest).lerp(meadowGreen, clearing * 0.92);
    const dryPatch = smoothstep(0.45, 0.85, n1) * clearing * (0.45 + smoothstep(3, 14, y) * 0.45);
    tmpColor.lerp(dryHillGrass, dryPatch);

    // Subtle micro-variation
    tmpColor.offsetHSL(0, 0, (n2 - 0.5) * 0.06);

    // Gravelly/muddy verge staining near roads
    const { dist } = distanceToNearestRoad(x, z);
    if (dist < 4.5) {
      const roadBlend = 1 - smoothstep(0.2, 4.5, dist);
      tmpColor.lerp(roadVergeDirt, roadBlend * 0.65);
    }

    // Subtle worn forecourt gravel around Diner, Gas Station, Clinic, Post Office
    const dinerDist = Math.hypot(x - -54, z - 76);
    const gasDist = Math.hypot(x - 84, z - 58);
    const clinicDist = Math.hypot(x - 96, z - -101);
    const forecourt = Math.max(
      1 - smoothstep(5, 13, dinerDist),
      1 - smoothstep(6, 15, gasDist),
      1 - smoothstep(6, 15, clinicDist)
    );
    if (forecourt > 0) {
      tmpColor.lerp(concreteApron, forecourt * 0.58);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  // Filter out terrain triangles spanning across the Church interior or Motel Pool basin
  const oldIdx = geo.index.array;
  const filteredIdx = [];
  for (let i = 0; i < oldIdx.length; i += 3) {
    const a = oldIdx[i];
    const b = oldIdx[i + 1];
    const c = oldIdx[i + 2];
    if (
      insideCutoutVert[a] &&
      insideCutoutVert[a] === insideCutoutVert[b] &&
      insideCutoutVert[a] === insideCutoutVert[c]
    ) {
      continue;
    }
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    let skip = false;
    for (let k = 0; k < cutouts.length; k++) {
      const box = cutouts[k];
      if (cx > box.xMin + 0.04 && cx < box.xMax - 0.04 && cz > box.zMin + 0.04 && cz < box.zMax - 0.04) {
        skip = true;
        break;
      }
    }
    if (!skip) {
      for (let k = 0; k < obbCutouts.length; k++) {
        const ob = obbCutouts[k];
        const dx = cx - ob.cx;
        const dz = cz - ob.cz;
        const lx = dx * ob.cos - dz * ob.sin;
        const lz = dx * ob.sin + dz * ob.cos;
        if (Math.abs(lx) < ob.hx - 0.04 && Math.abs(lz) < ob.hz - 0.04) {
          skip = true;
          break;
        }
      }
    }
    if (skip) continue;
    filteredIdx.push(a, b, c);
  }
  geo.setIndex(filteredIdx);

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.terrainDetail,
    roughness: 0.94,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'FromValleyTerrain';

  return mesh;
}
