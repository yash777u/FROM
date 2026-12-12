import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';
import { batchStaticGroup } from './geometryBatcher.js';

/**
 * Builds the secluded Forest Lake ("The Brundles") tucked in the northern woods
 * beyond Colony House:
 * - Shimmering reflective teal-emerald water surface with gentle animated ripples
 * - Walkable weathered wooden lakeside pier / dock with pilings
 * - Shoreline mossy boulders, fallen logs & lakeside cattails / reeds
 */
export function buildForestLake(lm, baseY) {
  const root = new THREE.Group();
  root.position.set(lm.x, baseY, lm.z);
  root.name = 'Landmark_brundles_lake';

  const colliders = [];
  const floorZones = [];

  // Water sits 0.55m below the surrounding shoreline rim so it fills the carved basin naturally
  const WATER_Y = -0.55;
  const DOCK_Y = 0.08;

  // 1. Shimmering Forest Lake Water Surface (organic oval matching carved terrain basin)
  const waterGeo = new THREE.CircleGeometry(24.5, 36);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.scale(1.06, 1.0, 0.74);

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x26585c,
    emissive: 0x0b2226,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.65,
    transparent: true,
    opacity: 0.86,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_Y;
  waterMesh.receiveShadow = true;
  waterMesh.userData.dynamic = true;
  root.add(waterMesh);

  // 2. Weathered Wooden Lakeside Dock / Pier on the South Bank (z: +16.5 -> +9.0, x: -1.4..+1.4)
  const dockWoodMat = new THREE.MeshStandardMaterial({ color: 0x5a4939, roughness: 0.92 });
  const darkPilingMat = new THREE.MeshStandardMaterial({ color: 0x3b2f24, roughness: 0.96 });

  const dockLen = 8.2;
  const dockW = 2.6;
  const dockMidZ = 13.0; // z ∈ [8.9, 17.1]
  // Wooden deck planks
  for (let i = 0; i < 20; i++) {
    const pz = 9.0 + i * 0.41;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(dockW, 0.09, 0.36), dockWoodMat);
    plank.position.set(0, DOCK_Y - 0.045, pz);
    plank.castShadow = true;
    plank.receiveShadow = true;
    root.add(plank);
  }
  // Support pilings & mooring posts
  for (const px of [-1.15, 1.15]) {
    for (const pz of [9.3, 12.2, 15.1, 17.0]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.1, 8), darkPilingMat);
      piling.position.set(px, DOCK_Y - 1.15, pz);
      piling.castShadow = true;
      root.add(piling);
    }
    // Tall front mooring bollards at water end
    colliders.push({ x: lm.x + px, z: lm.z + 9.3, hx: 0.16, hz: 0.16, maxY: baseY + DOCK_Y + 0.65 });
  }
  // Walkable dock floorZone
  floorZones.push({
    containsAndHeight(wx, wz) {
      const lx = wx - lm.x;
      const lz = wz - lm.z;
      if (lx >= -dockW * 0.52 && lx <= dockW * 0.52 && lz >= 8.8 && lz <= 17.4) {
        return baseY + DOCK_Y;
      }
      return null;
    },
  });

  // 3. Shoreline Mossy Boulders, Fallen Lakeside Logs & Cattail Reeds
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c635c, roughness: 0.96 });
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x3b5230, roughness: 0.92 });
  const cattailMat = new THREE.MeshStandardMaterial({ color: 0x4f3522, roughness: 0.94 });

  const shoreRocks = [
    [-19, 10, 1.6, 0.9, 1.4],
    [-23, -3, 2.0, 1.1, 1.6],
    [-14, -15, 1.8, 1.0, 1.5],
    [4, -17.5, 2.2, 1.2, 1.7],
    [18, -12, 1.7, 0.95, 1.5],
    [24, 1, 2.1, 1.15, 1.8],
    [16, 13, 1.5, 0.85, 1.3],
    [-8, 16.5, 1.4, 0.8, 1.2],
  ];
  for (const [rx, rz, sx, sy, sz] of shoreRocks) {
    const ry = getTerrainHeight(lm.x + rx, lm.z + rz) - baseY;
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), rockMat);
    boulder.scale.set(sx, sy, sz);
    boulder.position.set(rx, ry + sy * 0.25, rz);
    boulder.rotation.set(0.2, rx * 0.3, 0.1);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    root.add(boulder);
    colliders.push({
      x: lm.x + rx,
      z: lm.z + rz,
      hx: sx * 0.9,
      hz: sz * 0.9,
      maxY: baseY + ry + Math.max(1.15, sy * 1.2),
    });
  }

  // Tall lakeside cattails & reeds ringing the water's edge
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2;
    if (Math.abs(Math.sin(ang) - 1) < 0.08 && Math.abs(Math.cos(ang)) < 0.25) continue; // Keep dock clear!
    const rx = Math.cos(ang) * (23.0 + (i % 3) * 1.4);
    const rz = Math.sin(ang) * (16.2 + (i % 3) * 1.1);
    const ry = getTerrainHeight(lm.x + rx, lm.z + rz) - baseY;
    for (let s = 0; s < 3; s++) {
      const h = 1.1 + ((i + s) % 4) * 0.32;
      const ox = (s - 1) * 0.28;
      const oz = ((s % 2) - 0.5) * 0.24;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, h, 5), reedMat);
      stalk.position.set(rx + ox, ry + h * 0.45, rz + oz);
      root.add(stalk);
      if (s === 1) {
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.24, 6), cattailMat);
        head.position.set(rx + ox, ry + h * 0.82, rz + oz);
        root.add(head);
      }
    }
  }

  batchStaticGroup(root);
  root.userData.dynamic = true;

  let tAccum = 0;
  return {
    root,
    colliders,
    floorZones,
    update(dt) {
      tAccum += dt;
      waterMesh.position.y = WATER_Y + Math.sin(tAccum * 1.4) * 0.025;
      waterMat.roughness = 0.11 + Math.sin(tAccum * 0.9) * 0.02;
    },
  };
}
