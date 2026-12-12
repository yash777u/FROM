import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD_HALF, LANDMARKS, INTERIOR_GROVES } from '../data/townLayout.js';
import { getTerrainHeight, getClearingFactor, distanceToNearestRoad } from './terrain.js';

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function isInsideInteriorGrove(x, z) {
  for (let i = 0; i < INTERIOR_GROVES.length; i++) {
    const g = INTERIOR_GROVES[i];
    const d = Math.hypot((x - g.x) / g.rx, (z - g.z) / g.rz);
    if (d < 1.0) return g.density * (1 - d * 0.4);
  }
  return 0;
}

function isNearLandmark(x, z) {
  for (let i = 0; i < LANDMARKS.length; i++) {
    const lm = LANDMARKS[i];
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d < lm.padRadius + 3.5) return true;
  }
  return false;
}

/**
 * Procedural alpha-cutout leafy branch/foliage cluster texture so bushes look genuinely leafy
 * and soft (NEVER like faceted green rocks!).
 */
function createLeafyBushTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  // Subtle dark woody stems radiating upward
  ctx.strokeStyle = '#332b20';
  ctx.lineWidth = 3;
  for (const [x1, y1, x2, y2] of [
    [64, 126, 64, 24],
    [64, 112, 28, 42],
    [64, 110, 100, 44],
    [64, 86, 22, 68],
    [64, 84, 106, 70],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Dense overlapping organic oval leaves with natural light/shadow variation
  const leafColors = ['#2f4926', '#3d5e2f', '#4b7037', '#273d20', '#587c3e'];
  for (let i = 0; i < 68; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rad = Math.sqrt((i + 1) / 68) * 52;
    const lx = 64 + Math.cos(ang) * rad * 1.05;
    const ly = 64 + Math.sin(ang) * rad * 0.92;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang + (i % 3) * 0.35);
    ctx.fillStyle = leafColors[i % leafColors.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, 11 + (i % 4) * 2.5, 5.5 + (i % 3) * 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a merged multi-card leafy bush BufferGeometry (crisscrossed angled foliage fronds)
 * so bushes read clearly as natural leafy shrubs rather than faceted rock blobs.
 */
function createClusterBushGeometry() {
  const parts = [];
  const cardSpecs = [
    { w: 1.55, h: 1.35, ry: 0.0, rx: 0.08, y: 0.62, x: 0, z: 0 },
    { w: 1.55, h: 1.35, ry: Math.PI / 3, rx: -0.1, y: 0.62, x: 0.04, z: -0.04 },
    { w: 1.55, h: 1.35, ry: (Math.PI * 2) / 3, rx: 0.1, y: 0.62, x: -0.04, z: 0.04 },
    { w: 1.25, h: 1.05, ry: 0.52, rx: 0.38, y: 0.52, x: 0.28, z: 0.18 },
    { w: 1.25, h: 1.05, ry: 2.62, rx: 0.38, y: 0.52, x: -0.28, z: -0.16 },
    { w: 1.25, h: 1.05, ry: 4.71, rx: 0.35, y: 0.52, x: 0.0, z: -0.28 },
  ];
  for (const s of cardSpecs) {
    let g = new THREE.PlaneGeometry(s.w, s.h);
    if (g.index) g = g.toNonIndexed();
    g.rotateX(s.rx);
    g.rotateY(s.ry);
    g.translate(s.x, s.y, s.z);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeVertexNormals();
  return merged;
}

/**
 * Creates a merged radiating jungle fern / bracken clump geometry.
 */
function createFernClumpGeometry() {
  const parts = [];
  const frondCount = 7;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.2;
    let frond = new THREE.ConeGeometry(0.32, 1.35, 4);
    if (frond.index) frond = frond.toNonIndexed();
    frond.scale(0.95, 1.0, 0.22);
    frond.translate(0, 0.65, 0);
    frond.rotateX(0.78 + (i % 2) * 0.18);
    frond.rotateY(angle);
    parts.push(frond);
  }
  // Inner upright shoots
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    let shoot = new THREE.ConeGeometry(0.22, 0.95, 4);
    if (shoot.index) shoot = shoot.toNonIndexed();
    shoot.scale(0.85, 1.0, 0.22);
    shoot.translate(0, 0.48, 0);
    shoot.rotateX(0.38);
    shoot.rotateY(angle);
    parts.push(shoot);
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeVertexNormals();
  return merged;
}

/**
 * Creates a low spreading leafy bramble / scrub bush geometry (crossed foliage cards, not rock blobs).
 */
function createSpreadingShrubGeometry() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    let g = new THREE.PlaneGeometry(1.45, 0.82);
    if (g.index) g = g.toNonIndexed();
    g.rotateX(0.28);
    g.rotateY((i * Math.PI) / 4);
    g.translate(0, 0.38, 0);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeVertexNormals();
  return merged;
}

/**
 * GPU-Instanced Nova Scotia Spruce/Pine Forest, Dense Jungle Bushes & Ferns, and Field Boulders.
 * Scales cleanly between Mobile (Perf) and Desktop (High) quality presets.
 */
export function buildForestAndFoliage(quality = 'high') {
  const group = new THREE.Group();
  group.name = 'FromForestAndFoliage';

  const rand = seededRand(90210);
  const targetTrees = quality === 'low' ? 1150 : 2100;
  const targetJungleBushes = quality === 'low' ? 1250 : 2400;
  const targetFerns = quality === 'low' ? 650 : 1350;
  const targetScrub = quality === 'low' ? 620 : 1180;
  const targetRocks = quality === 'low' ? 140 : 260;

  const foliageColliders = [];
  const treeTransforms = [];
  let attempts = 0;
  const maxAttempts = targetTrees * 12;

  while (treeTransforms.length < targetTrees && attempts < maxAttempts) {
    attempts++;
    const x = (rand() * 2 - 1) * (WORLD_HALF - 14);
    const z = (rand() * 2 - 1) * (WORLD_HALF - 14);

    // Never place trees on roads or building pads
    if (distanceToNearestRoad(x, z).dist < 4.4) continue;
    if (isNearLandmark(x, z)) continue;

    const clearing = getClearingFactor(x, z);
    const grove = isInsideInteriorGrove(x, z);

    // Dense perimeter wall + interior woodland pockets + occasional lonely meadow pine
    let allowProb = 0;
    if (grove > 0) {
      allowProb = grove * 0.88;
    } else if (clearing < 0.2) {
      allowProb = 0.96;
    } else if (clearing < 0.65) {
      allowProb = 0.22 * (1 - clearing);
    } else {
      // Very sparse decorative single trees along meadow edges
      allowProb = 0.012;
    }

    if (rand() > allowProb) continue;

    const y = getTerrainHeight(x, z);
    const scale = 0.78 + rand() * 0.95;
    const rotY = rand() * Math.PI * 2;
    const tint = 0.78 + rand() * 0.42;

    treeTransforms.push({ x, y, z, scale, rotY, tint });
    const trunkR = Math.max(0.24, scale * 0.34);
    foliageColliders.push({ x, z, hx: trunkR, hz: trunkR });
  }

  // Build 4 InstancedMeshes for crisp multi-tier Nova Scotia spruce silhouettes
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 4.6, 6);
  trunkGeo.translate(0, 2.1, 0);

  const tier1Geo = new THREE.ConeGeometry(3.2, 6.2, 7);
  tier1Geo.translate(0, 5.4, 0);

  const tier2Geo = new THREE.ConeGeometry(2.55, 5.6, 7);
  tier2Geo.translate(0, 8.2, 0);

  const tier3Geo = new THREE.ConeGeometry(1.75, 4.8, 7);
  tier3Geo.translate(0, 10.8, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2f24, roughness: 0.96 });
  const tier1Mat = new THREE.MeshStandardMaterial({ color: 0x263826, roughness: 0.92 });
  const tier2Mat = new THREE.MeshStandardMaterial({ color: 0x2d422a, roughness: 0.92 });
  const tier3Mat = new THREE.MeshStandardMaterial({ color: 0x354d30, roughness: 0.9 });

  const count = treeTransforms.length;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const t1 = new THREE.InstancedMesh(tier1Geo, tier1Mat, count);
  const t2 = new THREE.InstancedMesh(tier2Geo, tier2Mat, count);
  const t3 = new THREE.InstancedMesh(tier3Geo, tier3Mat, count);

  // Only cast shadows on High quality to preserve 60fps on phones
  const castTreeShadow = quality !== 'low';
  trunks.castShadow = castTreeShadow;
  t1.castShadow = castTreeShadow;
  t2.castShadow = castTreeShadow;
  t1.receiveShadow = true;
  t2.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const tr = treeTransforms[i];
    dummy.position.set(tr.x, tr.y - 0.35, tr.z);
    dummy.rotation.set(0, tr.rotY, 0);
    dummy.scale.set(tr.scale, tr.scale * (0.9 + (tr.tint - 0.78) * 0.4), tr.scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(i, dummy.matrix);
    t1.setMatrixAt(i, dummy.matrix);
    t2.setMatrixAt(i, dummy.matrix);
    t3.setMatrixAt(i, dummy.matrix);

    cTmp.setRGB(0.84 * tr.tint, 0.95 * tr.tint, 0.8 * tr.tint);
    t1.setColorAt(i, cTmp);
    t2.setColorAt(i, cTmp);
    t3.setColorAt(i, cTmp);
  }

  trunks.instanceMatrix.needsUpdate = true;
  t1.instanceMatrix.needsUpdate = true;
  t2.instanceMatrix.needsUpdate = true;
  t3.instanceMatrix.needsUpdate = true;
  t1.instanceColor.needsUpdate = true;
  t2.instanceColor.needsUpdate = true;
  t3.instanceColor.needsUpdate = true;

  group.add(trunks, t1, t2, t3);

  // 1) Dense Multi-Tier Leafy Jungle Bushes (alpha-cutout leafy sprigs, NEVER rock-like!)
  const leafyBushTex = createLeafyBushTexture();
  const jungleBushGeo = createClusterBushGeometry();
  const jungleBushMat = new THREE.MeshStandardMaterial({
    map: leafyBushTex,
    color: 0xdbe8ce,
    alphaTest: 0.38,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const jungleBushList = [];

  for (let a = 0; a < targetJungleBushes * 8 && jungleBushList.length < targetJungleBushes; a++) {
    const x = (rand() * 2 - 1) * (WORLD_HALF - 12);
    const z = (rand() * 2 - 1) * (WORLD_HALF - 12);
    if (distanceToNearestRoad(x, z).dist < 3.0) continue;
    if (isNearLandmark(x, z)) continue;

    const clearing = getClearingFactor(x, z);
    const grove = isInsideInteriorGrove(x, z);

    let prob = 0;
    if (grove > 0) {
      prob = 0.92;
    } else if (clearing < 0.25) {
      prob = 0.95; // Thick jungle undergrowth
    } else if (clearing < 0.65) {
      prob = 0.52 * (1 - clearing * 0.65); // Lush forest border bushes
    } else {
      prob = 0.085; // Varied bushes dotting meadows, Colony Hill & town verges
    }
    if (rand() > prob) continue;

    const y = getTerrainHeight(x, z);
    // 3 distinct bush height/length tiers: low creeping (0.4-0.8), medium hedgerow (1.0-1.7), tall wild thicket (1.9-2.8)
    const tier = rand();
    const hScale =
      tier < 0.35
        ? 0.42 + rand() * 0.38
        : tier < 0.78
        ? 0.95 + rand() * 0.75
        : 1.75 + rand() * 1.05;
    const wScale = 0.65 + rand() * 1.45;
    const dScale = 0.65 + rand() * 1.45;
    jungleBushList.push({
      x,
      y,
      z,
      sx: wScale,
      sy: hScale,
      sz: dScale,
      ry: rand() * Math.PI * 2,
      shade: 0.72 + rand() * 0.48,
      warmth: rand() * 0.14,
    });
  }

  const jungleBushes = new THREE.InstancedMesh(jungleBushGeo, jungleBushMat, jungleBushList.length);
  jungleBushes.castShadow = quality !== 'low';
  jungleBushes.receiveShadow = true;
  for (let i = 0; i < jungleBushList.length; i++) {
    const b = jungleBushList[i];
    dummy.position.set(b.x, b.y - 0.08, b.z);
    dummy.rotation.set(0, b.ry, 0);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    jungleBushes.setMatrixAt(i, dummy.matrix);
    cTmp.setRGB(
      (0.76 + b.warmth) * b.shade,
      0.94 * b.shade,
      (0.68 - b.warmth * 0.4) * b.shade
    );
    jungleBushes.setColorAt(i, cTmp);
  }
  jungleBushes.instanceMatrix.needsUpdate = true;
  jungleBushes.instanceColor.needsUpdate = true;
  group.add(jungleBushes);

  // 2) Jungle Floor Ferns & Bracken Clumps (clustered around trees and deep forest floor)
  const fernGeo = createFernClumpGeometry();
  const fernMat = new THREE.MeshStandardMaterial({
    color: 0x446032,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const fernList = [];

  for (let a = 0; a < targetFerns * 8 && fernList.length < targetFerns; a++) {
    const x = (rand() * 2 - 1) * (WORLD_HALF - 14);
    const z = (rand() * 2 - 1) * (WORLD_HALF - 14);
    if (distanceToNearestRoad(x, z).dist < 2.8) continue;
    if (isNearLandmark(x, z)) continue;

    const clearing = getClearingFactor(x, z);
    const grove = isInsideInteriorGrove(x, z);
    if (grove <= 0 && clearing > 0.45) continue; // Keep ferns in the jungle & groves

    const y = getTerrainHeight(x, z);
    const sc = 0.65 + rand() * 0.85;
    fernList.push({
      x,
      y,
      z,
      sx: sc,
      sy: sc * (0.8 + rand() * 0.4),
      sz: sc,
      ry: rand() * Math.PI * 2,
      shade: 0.78 + rand() * 0.42,
    });
  }

  const ferns = new THREE.InstancedMesh(fernGeo, fernMat, fernList.length);
  ferns.receiveShadow = true;
  for (let i = 0; i < fernList.length; i++) {
    const f = fernList[i];
    dummy.position.set(f.x, f.y - 0.05, f.z);
    dummy.rotation.set(0, f.ry, 0);
    dummy.scale.set(f.sx, f.sy, f.sz);
    dummy.updateMatrix();
    ferns.setMatrixAt(i, dummy.matrix);
    cTmp.setRGB(0.82 * f.shade, 0.98 * f.shade, 0.72 * f.shade);
    ferns.setColorAt(i, cTmp);
  }
  ferns.instanceMatrix.needsUpdate = true;
  ferns.instanceColor.needsUpdate = true;
  group.add(ferns);

  // 3) Low Spreading Meadow-Edge & Trailside Leafy Scrub Bushes
  const shrubGeo = createSpreadingShrubGeometry();
  const shrubMat = new THREE.MeshStandardMaterial({
    map: leafyBushTex,
    color: 0xcfdcb8,
    alphaTest: 0.38,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const shrubList = [];

  for (let a = 0; a < targetScrub * 6 && shrubList.length < targetScrub; a++) {
    const x = (rand() * 2 - 1) * (WORLD_HALF - 16);
    const z = (rand() * 2 - 1) * (WORLD_HALF - 16);
    if (distanceToNearestRoad(x, z).dist < 2.6) continue;
    if (isNearLandmark(x, z)) continue;
    const y = getTerrainHeight(x, z);
    shrubList.push({
      x,
      y,
      z,
      sx: 0.65 + rand() * 1.15,
      sy: 0.55 + rand() * 0.65,
      sz: 0.65 + rand() * 1.15,
      ry: rand() * Math.PI * 2,
      shade: 0.75 + rand() * 0.4,
    });
  }

  const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubList.length);
  shrubs.receiveShadow = true;
  for (let i = 0; i < shrubList.length; i++) {
    const s = shrubList[i];
    dummy.position.set(s.x, s.y - 0.06, s.z);
    dummy.rotation.set(0, s.ry, 0);
    dummy.scale.set(s.sx, s.sy, s.sz);
    dummy.updateMatrix();
    shrubs.setMatrixAt(i, dummy.matrix);
    cTmp.setRGB(0.85 * s.shade, 0.92 * s.shade, 0.72 * s.shade);
    shrubs.setColorAt(i, cTmp);
  }
  shrubs.instanceMatrix.needsUpdate = true;
  shrubs.instanceColor.needsUpdate = true;
  group.add(shrubs);

  // 4) Scattered mossy Nova Scotia boulders across both clearings and jungle floor
  const rockGeo = new THREE.DodecahedronGeometry(0.85, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x676b64, roughness: 0.96 });
  const rockList = [];
  for (let a = 0; a < targetRocks * 5 && rockList.length < targetRocks; a++) {
    const x = (rand() * 2 - 1) * (WORLD_HALF - 20);
    const z = (rand() * 2 - 1) * (WORLD_HALF - 20);
    if (distanceToNearestRoad(x, z).dist < 3.4) continue;
    if (isNearLandmark(x, z)) continue;
    const y = getTerrainHeight(x, z);
    rockList.push({
      x,
      y,
      z,
      sx: 0.5 + rand() * 1.3,
      sy: 0.35 + rand() * 0.7,
      sz: 0.5 + rand() * 1.3,
      rx: rand() * 0.5,
      ry: rand() * Math.PI * 2,
    });
  }

  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockList.length);
  rocks.receiveShadow = true;
  for (let i = 0; i < rockList.length; i++) {
    const r = rockList[i];
    dummy.position.set(r.x, r.y + r.sy * 0.2, r.z);
    dummy.rotation.set(r.rx, r.ry, 0);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    foliageColliders.push({
      x: r.x,
      z: r.z,
      hx: Math.max(0.46, r.sx * 0.86),
      hz: Math.max(0.46, r.sz * 0.86),
      rotY: r.ry,
      maxY: r.y + Math.max(1.05, r.sy * 1.15),
    });
  }
  rocks.instanceMatrix.needsUpdate = true;
  group.add(rocks);

  return {
    group,
    colliders: foliageColliders,
    treeCount: count,
    bushCount: jungleBushList.length + fernList.length + shrubList.length,
  };
}