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
 * Creates a merged multi-lobe organic bush BufferGeometry for rich jungle undergrowth.
 */
function createClusterBushGeometry() {
  const parts = [];
  const specs = [
    { r: 0.72, sx: 1.15, sy: 0.85, sz: 1.1, x: 0, y: 0.58, z: 0 },
    { r: 0.56, sx: 1.0, sy: 0.82, sz: 0.95, x: -0.52, y: 0.42, z: 0.25 },
    { r: 0.54, sx: 0.95, sy: 0.8, sz: 1.05, x: 0.48, y: 0.44, z: -0.22 },
    { r: 0.48, sx: 1.0, sy: 0.78, sz: 0.9, x: 0.12, y: 0.38, z: 0.52 },
    { r: 0.46, sx: 0.95, sy: 0.88, sz: 0.95, x: -0.18, y: 0.76, z: -0.18 },
  ];
  for (const s of specs) {
    let g = new THREE.DodecahedronGeometry(s.r, 1);
    if (g.index) g = g.toNonIndexed();
    g.scale(s.sx, s.sy, s.sz);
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
 * Creates a low spreading bramble / scrub bush geometry for forest edges & undergrowth.
 */
function createSpreadingShrubGeometry() {
  const parts = [];
  const specs = [
    { r: 0.65, sx: 1.35, sy: 0.65, sz: 1.2, x: 0, y: 0.35, z: 0 },
    { r: 0.5, sx: 1.15, sy: 0.6, sz: 1.1, x: 0.55, y: 0.28, z: 0.3 },
    { r: 0.48, sx: 1.1, sy: 0.58, sz: 1.15, x: -0.52, y: 0.26, z: -0.25 },
  ];
  for (const s of specs) {
    let g = new THREE.DodecahedronGeometry(s.r, 0);
    if (g.index) g = g.toNonIndexed();
    g.scale(s.sx, s.sy, s.sz);
    g.translate(s.x, s.y, s.z);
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
  const targetJungleBushes = quality === 'low' ? 950 : 1850;
  const targetFerns = quality === 'low' ? 650 : 1350;
  const targetScrub = quality === 'low' ? 420 : 820;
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

  // 1) Dense Multi-Lobe Jungle & Forest Bushes across the entire jungle perimeter & interior groves
  const jungleBushGeo = createClusterBushGeometry();
  const jungleBushMat = new THREE.MeshStandardMaterial({ color: 0x354a2b, roughness: 0.94 });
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
      prob = 0.42 * (1 - clearing); // Forest border bushes
    } else {
      prob = 0.025; // Occasional yard/meadow bush
    }
    if (rand() > prob) continue;

    const y = getTerrainHeight(x, z);
    const baseScale = 0.72 + rand() * 0.95;
    jungleBushList.push({
      x,
      y,
      z,
      sx: baseScale * (0.85 + rand() * 0.4),
      sy: baseScale * (0.75 + rand() * 0.45),
      sz: baseScale * (0.85 + rand() * 0.4),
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

  // 3) Low Spreading Meadow-Edge & Trailside Scrub Bushes
  const shrubGeo = createSpreadingShrubGeometry();
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x455534, roughness: 0.95 });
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
      hx: Math.max(0.32, r.sx * 0.65),
      hz: Math.max(0.32, r.sz * 0.65),
      rotY: r.ry,
      maxY: r.y + Math.max(0.65, r.sy * 0.95),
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