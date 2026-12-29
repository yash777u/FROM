import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';
import {
  buildSedan,
  buildVintagePickupTruck,
  alignVehicleToTerrain,
  registerEnterableVehicle,
} from './vehicles.js';
import { batchStaticGroup } from './geometryBatcher.js';

/**
 * Builds the FROM Series Car Graveyard / Junkyard far from town houses:
 * - 10 rusted / broken / tilted / stacked vehicle wrecks
 * - 4 intact enterable working cars (doors swing outwards, all seats usable!)
 * - Scattered rubber tires, rusted oil drums, corrugated fencing & weathered signpost
 */
export function buildCarGraveyard(lm, baseY, textures) {
  const root = new THREE.Group();
  root.position.set(lm.x, baseY, lm.z);
  root.name = 'Landmark_car_graveyard';

  const colliders = [];
  const doors = [];
  const updaters = [];

  const rustMat = new THREE.MeshStandardMaterial({ color: 0x6b3d28, roughness: 0.94, metalness: 0.35 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x35393c, roughness: 0.82, metalness: 0.55 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x191b1d, roughness: 0.95 });
  const woodPostMat = new THREE.MeshStandardMaterial({ color: 0x4b3d2e, roughness: 0.96 });
  const drumMat = new THREE.MeshStandardMaterial({ color: 0x4d5d56, roughness: 0.8, metalness: 0.4 });

  // 1. 10 Broken / Rusted / Tilted Junkyard Wrecks
  const WRECKS = [
    { type: 'sedan', x: -12.5, z: -8.5, rotY: 0.62, roll: 0.22, pitch: -0.14, color: 0x6b4735 },
    { type: 'truck', x: -5.2, z: -12.8, rotY: -0.85, roll: -0.18, pitch: 0.16, color: 0x5c4b3a },
    { type: 'sedan', x: 3.4, z: -11.2, rotY: 1.45, roll: Math.PI * 0.96, pitch: 0.08, yOff: 1.05, color: 0x735c44 }, // Upside-down wreck!
    { type: 'sedan', x: 11.8, z: -7.4, rotY: -1.12, roll: 0.26, pitch: 0.1, color: 0x4d5852 },
    { type: 'truck', x: 13.6, z: 2.8, rotY: 2.35, roll: -0.24, pitch: -0.12, color: 0x6e3a2c },
    { type: 'sedan', x: -14.2, z: 4.5, rotY: 1.85, roll: 0.15, pitch: 0.2, color: 0x5d5c55 },
    { type: 'sedan', x: -7.4, z: 9.8, rotY: -0.35, roll: -0.28, pitch: -0.08, color: 0x684b36 },
    { type: 'truck', x: 4.8, z: 10.6, rotY: 0.92, roll: 0.14, pitch: -0.18, color: 0x454f48 },
    { type: 'sedan', x: -1.8, z: -2.4, rotY: -2.1, roll: 0.12, pitch: 0.15, color: 0x7a4834 },
    // Stacked rusted sedan leaning atop another wreck!
    { type: 'sedan', x: -1.4, z: -3.2, rotY: -1.45, roll: 0.34, pitch: -0.26, yOff: 1.38, color: 0x51595e },
  ];

  for (let i = 0; i < WRECKS.length; i++) {
    const w = WRECKS[i];
    const car =
      w.type === 'truck'
        ? buildVintagePickupTruck({ name: `JunkWreck_${i}`, color: w.color, roughness: 0.88, metalness: 0.18, staticOnly: true })
        : buildSedan({ name: `JunkWreck_${i}`, color: w.color, roughness: 0.88, metalness: 0.18, staticOnly: true });

    const wy = getTerrainHeight(lm.x + w.x, lm.z + w.z) - baseY + (w.yOff || 0);
    car.position.set(w.x, wy, w.z);
    car.rotation.order = 'YXZ';
    car.rotation.set(w.pitch, w.rotY, w.roll);
    root.add(car);

    colliders.push({
      x: lm.x + w.x,
      z: lm.z + w.z,
      hx: w.type === 'truck' ? 1.15 : 1.05,
      hz: w.type === 'truck' ? 2.65 : 2.45,
      rotY: w.rotY,
      maxY: baseY + wy + 1.55,
    });
  }

  // 2. 4 Working Vehicles parked along the Yard Edge (2 are fully DRIVABLE with fuel!)
  const WORKING = [
    { id: 'junkyard_green_sedan', type: 'sedan', x: -16.8, z: -1.8, rotY: 0.32, color: 0x2c4f3e, drivable: false },
    { id: 'junkyard_red_truck', type: 'truck', x: 8.5, z: 2.2, rotY: -0.58, color: 0x7d2924, drivable: true, initialFuel: 75 },
    { id: 'junkyard_silver_sedan', type: 'sedan', x: 16.5, z: -1.2, rotY: -1.35, color: 0x768591, drivable: true, initialFuel: 55 },
    { id: 'junkyard_navy_sedan', type: 'sedan', x: -2.5, z: 14.2, rotY: 1.52, color: 0x243a5e, drivable: false },
  ];

  for (const cfg of WORKING) {
    const car =
      cfg.type === 'truck'
        ? buildVintagePickupTruck({ name: cfg.id, color: cfg.color, staticExceptDoors: !cfg.drivable })
        : buildSedan({ name: cfg.id, color: cfg.color, staticExceptDoors: !cfg.drivable });

    const halfTrack = cfg.type === 'truck' ? 0.94 : 0.88;
    const frontZ = cfg.type === 'truck' ? 1.58 : 1.38;
    const rearZ = cfg.type === 'truck' ? -1.52 : -1.36;

    const wx = lm.x + cfg.x;
    const wz = lm.z + cfg.z;
    const alignedY = alignVehicleToTerrain(car, wx, wz, cfg.rotY, halfTrack, frontZ, rearZ);
    car.position.set(cfg.x, alignedY - baseY, cfg.z);
    if (cfg.drivable) car.userData.dynamic = true;
    root.add(car);

    const carCol = {
      x: wx,
      z: wz,
      hx: cfg.type === 'truck' ? 1.08 : 1.02,
      hz: cfg.type === 'truck' ? 2.62 : 2.42,
      rotY: cfg.rotY,
      dynamic: !!cfg.drivable,
      isVehicle: true,
    };
    colliders.push(carCol);

    const reg = registerEnterableVehicle(
      car,
      wx,
      alignedY,
      wz,
      cfg.rotY,
      cfg.drivable
        ? {
            drivable: true,
            initialFuel: cfg.initialFuel,
            collider: carCol,
            parentOffset: { x: lm.x, y: baseY, z: lm.z },
            halfTrack,
            frontZ,
            rearZ,
          }
        : {
            drivable: false,
            collider: carCol,
          }
    );
    doors.push(...reg.doors);
    updaters.push(reg.update);
  }

  // 3. Tire Stacks, Rusted Oil Drums & Corrugated Junkyard Perimeter Panels
  const tireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12);
  const drumGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.88, 10);
  const tireStacks = [
    [-9.5, 1.5, 3],
    [5.2, -5.5, 4],
    [11.2, 7.8, 2],
    [-11.8, -14.2, 3],
  ];
  for (const [tx, tz, count] of tireStacks) {
    const ty = getTerrainHeight(lm.x + tx, lm.z + tz) - baseY;
    for (let k = 0; k < count; k++) {
      const m = new THREE.Mesh(tireGeo, tireMat);
      m.position.set(tx + (k % 2) * 0.05, ty + 0.12 + k * 0.24, tz);
      m.castShadow = true;
      root.add(m);
    }
    colliders.push({ x: lm.x + tx, z: lm.z + tz, hx: 0.42, hz: 0.42, maxY: baseY + ty + count * 0.25 + 0.2 });
  }

  const drums = [
    [-6.2, -4.4],
    [-5.5, -4.1],
    [7.4, -8.8],
    [2.6, 5.2],
  ];
  for (const [dx, dz] of drums) {
    const dy = getTerrainHeight(lm.x + dx, lm.z + dz) - baseY;
    const dMesh = new THREE.Mesh(drumGeo, drumMat);
    dMesh.position.set(dx, dy + 0.44, dz);
    dMesh.castShadow = true;
    root.add(dMesh);
    colliders.push({ x: lm.x + dx, z: lm.z + dz, hx: 0.36, hz: 0.36, maxY: baseY + dy + 0.95 });
  }

  // Partial rusted corrugated metal junkyard fence along North & East edge
  for (let i = 0; i < 6; i++) {
    const fx = -15 + i * 6.0;
    const fz = -18.5;
    const fy = getTerrainHeight(lm.x + fx, lm.z + fz) - baseY;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.7, 0.1), i % 2 === 0 ? rustMat : darkMetalMat);
    panel.position.set(fx, fy + 0.85, fz);
    panel.rotation.z = (i % 3 - 1) * 0.03;
    root.add(panel);
    colliders.push({ x: lm.x + fx, z: lm.z + fz, hx: 2.8, hz: 0.16, maxY: baseY + fy + 1.45 });
  }

  // Weathered "CAR GRAVEYARD" Wooden Entry Signpost at West Entrance
  const signX = -19.5;
  const signZ = 8.5;
  const signY = getTerrainHeight(lm.x + signX, lm.z + signZ) - baseY;
  for (const px of [-1.0, 1.0]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), woodPostMat);
    post.position.set(signX + px, signY + 1.2, signZ);
    root.add(post);
  }
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.72, 0.1), rustMat);
  board.position.set(signX, signY + 2.05, signZ);
  root.add(board);
  colliders.push({ x: lm.x + signX, z: lm.z + signZ, hx: 1.2, hz: 0.25, maxY: baseY + signY + 2.2 });

  batchStaticGroup(root);

  return {
    root,
    colliders,
    doors,
    update(dt) {
      for (let i = 0; i < updaters.length; i++) {
        updaters[i](dt);
      }
    },
  };
}
