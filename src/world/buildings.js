import * as THREE from 'three';
import { LANDMARKS } from '../data/townLayout.js';
import { getLandmarkBaseHeight } from './terrain.js';
import { buildExactDiner } from './diner.js';
import { buildMotelPoolScene } from './motelPool.js';
import { buildStoneChurch } from './church.js';
import { buildExactPostOffice } from './postOffice.js';
import { batchStaticGroup } from './geometryBatcher.js';
import { buildColonyHouse } from './colonyHouse.js';
import { buildExactBus } from './bus.js';
import { buildTownHouse } from './townHouses.js';

/**
 * Helper to create a clean pitched gable roof matching box width (X) and depth (Z).
 */
function createGableRoof(width, depth, ridgeHeight, material, overhang = 0.65) {
  const hw = width * 0.5 + overhang;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(0, ridgeHeight);
  shape.lineTo(hw, 0);
  shape.closePath();

  const extrudeLen = depth + overhang * 2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeLen,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -extrudeLen * 0.5);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Helper to create an authentic gambrel (barn) roof extruded along Z.
 */
function createGambrelRoof(width, depth, height, material, overhang = 0.7) {
  const hw = width * 0.5 + overhang;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-hw * 0.72, height * 0.68);
  shape.lineTo(0, height);
  shape.lineTo(hw * 0.72, height * 0.68);
  shape.lineTo(hw, 0);
  shape.closePath();

  const extrudeLen = depth + overhang * 2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeLen,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -extrudeLen * 0.5);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addBox(parent, w, h, d, x, y, z, mat, cast = true, receive = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

/**
 * Adds a row of glowing windows along a wall face.
 */
function addWindowRow(parent, count, spanW, y, z, w, h, mat, faceBack = false) {
  const step = count > 1 ? spanW / (count - 1) : 0;
  const startX = count > 1 ? -spanW * 0.5 : 0;
  const zOffset = faceBack ? -0.06 : 0.06;
  for (let i = 0; i < count; i++) {
    const x = startX + i * step;
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), mat);
    pane.position.set(x, y, z + zOffset);
    parent.add(pane);
  }
}

/**
 * Builds all 24 canonical FROM town Layer-1 architectural shells and landmarks.
 * Returns { group, colliders, doors, floorZones, windowMat, signGlowMats, warmLightAnchors, update }.
 */
export function buildTownLandmarks(textures) {
  const group = new THREE.Group();
  group.name = 'FromTownLandmarks';

  const colliders = [];
  const warmLightAnchors = [];
  const doors = [];
  const floorZones = [];
  const updatables = [];

  // Shared materials
  const foundationMat = new THREE.MeshStandardMaterial({
    color: 0x5c5b56,
    roughness: 0.96,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xdcd9cf,
    roughness: 0.85,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x45372b,
    roughness: 0.92,
  });
  const rustMetalMat = new THREE.MeshStandardMaterial({
    color: 0x53585c,
    roughness: 0.55,
    metalness: 0.65,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc2c8cc,
    roughness: 0.25,
    metalness: 0.85,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    color: 0x7a463b,
    roughness: 0.92,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x6f736e,
    roughness: 0.96,
  });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x263138,
    emissive: 0xffb85c,
    emissiveIntensity: 0.08,
    roughness: 0.18,
    metalness: 0.25,
  });
  const glassHouseMat = new THREE.MeshStandardMaterial({
    color: 0xaac4b8,
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.58,
  });

  const signGlowMats = [];
  const makeSignMat = (tex) => {
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffe1a8),
      emissiveIntensity: 0.15,
      roughness: 0.45,
    });
    signGlowMats.push(m);
    return m;
  };

  const makeWallMat = (hex) =>
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      map: textures.clapboard,
      roughness: 0.88,
      metalness: 0.02,
    });

  const makeRoofMat = (hex) =>
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      map: textures.roofShingles,
      roughness: 0.92,
      metalness: 0.04,
    });

  for (const lm of LANDMARKS) {
    const baseY = getLandmarkBaseHeight(lm.id);
    const root = new THREE.Group();
    root.position.set(lm.x, baseY, lm.z);
    root.rotation.y = lm.rotY || 0;
    root.name = `Landmark_${lm.id}`;

    const wallMat = makeWallMat(lm.color);
    const roofMat = makeRoofMat(lm.roofColor);

    if (lm.kind === 'colony_house') {
      // Exact Enterable Second Empire Colony House (4 Walkable Levels + Interactive Curtains)
      const ch = buildColonyHouse(lm, baseY, textures);
      group.add(ch.root);
      colliders.push(...ch.colliders);
      doors.push(...ch.doors);
      floorZones.push(...ch.floorZones);
      warmLightAnchors.push(ch.warmLightAnchor);
      updatables.push((dt, timeMode, camPos) => ch.update(dt, timeMode, camPos));
      continue;
    } else if (lm.kind === 'diner') {
      // Exact Enterable FROM / Mel's / Tian-Chen's Diner + Back Storage Room
      const diner = buildExactDiner(lm, baseY, textures);
      group.add(diner.root);
      colliders.push(...diner.colliders);
      doors.push(...diner.doors);
      floorZones.push(...diner.floorZones);
      warmLightAnchors.push(diner.warmLightAnchor);
      updatables.push((dt, timeMode, camPos) => diner.update(dt, timeMode, camPos));
      continue;
    } else if (lm.kind === 'motel_pool') {
      // Detailed Motel Pool Scene: Overturned White Car, 4-Tier Motel Sign & Enterable Blue Sedan
      const poolScene = buildMotelPoolScene(lm, baseY, textures, signGlowMats);
      group.add(poolScene.root);
      colliders.push(...poolScene.colliders);
      if (poolScene.doors) doors.push(...poolScene.doors);
      if (poolScene.floorZones) floorZones.push(...poolScene.floorZones);
      warmLightAnchors.push(poolScene.warmLightAnchor);
      if (poolScene.update) updatables.push((dt) => poolScene.update(dt));
      continue;
    } else if (lm.kind === 'church') {
      // Father Khatri's Enterable Rustic Fieldstone Church + Draped Handcart + Openable Cross Door
      const church = buildStoneChurch(lm, baseY, textures);
      group.add(church.root);
      colliders.push(...church.colliders);
      doors.push(...church.doors);
      floorZones.push(...church.floorZones);
      warmLightAnchors.push(church.warmLightAnchor);
      updatables.push((dt, timeMode, camPos) => church.update(dt, timeMode, camPos));
      continue;
    } else if (lm.kind === 'post_office') {
      // Boyd's Enterable Brick & Slate-Teal Post Office / Sheriff's Office + Animated Tattered US Flag
      const po = buildExactPostOffice(lm, baseY, textures);
      group.add(po.root);
      colliders.push(...po.colliders);
      doors.push(...po.doors);
      floorZones.push(...po.floorZones);
      warmLightAnchors.push(po.warmLightAnchor);
      updatables.push((dt, timeMode, camPos) => po.update(dt, timeMode, camPos));
      continue;
    } else if (lm.kind === 'house') {
      // Enterable 2-story 1990s/2000s American town houses (Houses 1-5) with detailed interiors & exteriors
      const house = buildTownHouse(lm, baseY, textures);
      group.add(house.root);
      colliders.push(...house.colliders);
      doors.push(...house.doors);
      floorZones.push(...house.floorZones);
      warmLightAnchors.push(house.warmLightAnchor);
      updatables.push((dt, timeMode, camPos) => house.update(dt, timeMode, camPos));
      continue;
    } else if (lm.kind === 'gas_station') {
      // Vintage Gas Station / Tom's Bar + Fuel Canopy
      addBox(root, 15.0, 1.4, 9.8, 0, -0.35, 0, foundationMat);
      addBox(root, 14.4, 4.3, 9.2, 0, 2.45, -1.0, wallMat);
      const roof = createGableRoof(14.6, 9.4, 2.7, roofMat, 0.6);
      roof.position.set(0, 4.55, -1.0);
      root.add(roof);

      // Fuel Canopy projecting out toward Burnett Dr (+Z)
      addBox(root, 10.6, 0.55, 6.2, 0, 4.45, 6.4, trimMat);
      addBox(root, 10.8, 0.22, 6.4, 0, 4.8, 6.4, brickMat);
      addBox(root, 0.34, 4.4, 0.34, -4.4, 2.2, 8.6, rustMetalMat);
      addBox(root, 0.34, 4.4, 0.34, 4.4, 2.2, 8.6, rustMetalMat);

      // Concrete pump island + 2 vintage gas pumps
      addBox(root, 6.4, 0.28, 1.4, 0, 0.14, 7.6, foundationMat);
      addBox(root, 0.85, 1.75, 0.6, -1.8, 1.1, 7.6, brickMat);
      addBox(root, 0.85, 1.75, 0.6, 1.8, 1.1, 7.6, brickMat);

      const barMat = makeSignMat(textures.barSign);
      addBox(root, 5.2, 1.35, 0.24, 0, 5.55, 9.4, barMat);
      addWindowRow(root, 3, 9.4, 2.3, 3.62, 1.8, 1.6, windowMat);

      warmLightAnchors.push(new THREE.Vector3(lm.x, baseY + 4.0, lm.z + 7.2));
      colliders.push({ x: lm.x, z: lm.z, hx: 7.5, hz: 5.0, rotY: lm.rotY });
      // Gas pump island + canopy pillar collider (transformed by gas station rotY)
      const gCos = Math.cos(lm.rotY || 0);
      const gSin = Math.sin(lm.rotY || 0);
      colliders.push({
        x: lm.x + 7.6 * gSin,
        z: lm.z + 7.6 * gCos,
        hx: 3.3,
        hz: 0.8,
        rotY: lm.rotY,
      });
    } else if (lm.kind === 'barn') {
      // Tall Gambrel-Roofed Timber Barn + Fenced Livestock Paddock
      addBox(root, 13.6, 1.6, 18.4, 0, -0.45, 0, foundationMat);
      addBox(root, 13.0, 5.6, 17.8, 0, 3.1, 0, wallMat);
      const barnRoof = createGambrelRoof(13.2, 18.0, 4.8, roofMat, 0.75);
      barnRoof.position.set(0, 5.85, 0);
      root.add(barnRoof);

      // Roof cupola ventilator
      addBox(root, 2.0, 1.6, 2.0, 0, 11.2, 0, wallMat);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.2, 4), roofMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(0, 12.6, 0);
      root.add(cap);

      // Large sliding front barn doors + hayloft window
      addBox(root, 4.6, 4.4, 0.25, 0, 2.5, 8.95, darkWoodMat);
      addBox(root, 2.2, 2.2, 0.22, 0, 7.2, 8.95, darkWoodMat);

      // Split-rail wooden paddock enclosure extending behind/beside barn
      const postMat = darkWoodMat;
      const bCos = Math.cos(lm.rotY || 0);
      const bSin = Math.sin(lm.rotY || 0);
      const drawFenceRun = (x1, z1, x2, z2, segs) => {
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const fx = x1 + (x2 - x1) * t;
          const fz = z1 + (z2 - z1) * t;
          addBox(root, 0.16, 1.5, 0.16, fx, 0.7, fz, postMat);
        }
        const len = Math.hypot(x2 - x1, z2 - z1);
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const ang = Math.atan2(x2 - x1, z2 - z1);
        for (const ry of [0.55, 1.15]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, len), postMat);
          rail.position.set(mx, ry, mz);
          rail.rotation.y = ang;
          root.add(rail);
        }
        colliders.push({
          x: lm.x + mx * bCos + mz * bSin,
          z: lm.z - mx * bSin + mz * bCos,
          hx: 0.18,
          hz: len * 0.5,
          rotY: (lm.rotY || 0) + ang,
          maxY: baseY + 1.15,
        });
      };
      drawFenceRun(-18, -10, -18, 12, 7);
      drawFenceRun(-18, -10, 8, -10, 8);
      drawFenceRun(8, -10, 8, -28, 6);
      drawFenceRun(-18, -28, 8, -28, 8);
      drawFenceRun(-18, -10, -18, -28, 6);

      colliders.push({ x: lm.x, z: lm.z, hx: 9.2, hz: 7.0, rotY: 0 });
    } else if (lm.kind === 'clinic') {
      // Former Schoolhouse / Kristi's Clinic on the NE hill
      addBox(root, 18.6, 2.2, 11.4, 0, -0.5, 0, foundationMat);
      addBox(root, 18.0, 5.6, 10.6, 0, 3.3, 0, wallMat);
      const roof = createGableRoof(18.2, 10.8, 3.8, roofMat, 0.7);
      roof.position.set(0, 6.05, 0);
      root.add(roof);

      // Projecting entry portico
      addBox(root, 4.4, 3.8, 2.6, 0, 2.3, 6.4, wallMat);
      const pRoof = createGableRoof(4.6, 2.8, 1.6, roofMat, 0.35);
      pRoof.position.set(0, 4.15, 6.4);
      root.add(pRoof);

      addWindowRow(root, 6, 14.5, 3.1, 5.32, 1.5, 2.0, windowMat);
      addWindowRow(root, 5, 14.0, 3.1, -5.32, 1.5, 2.0, windowMat, true);

      warmLightAnchors.push(new THREE.Vector3(lm.x - 7, baseY + 3.8, lm.z + 2));
      colliders.push({ x: lm.x, z: lm.z, hx: 6.4, hz: 9.5, rotY: 0 });
    } else if (lm.kind === 'bus') {
      // Exact Enterable Grand Rapids Runner Coach Bus (Randall's Bus)
      const bus = buildExactBus(lm, baseY, textures);
      group.add(bus.root);
      colliders.push(...bus.colliders);
      doors.push(...bus.doors);
      floorZones.push(...bus.floorZones);
      if (bus.warmLightAnchor) warmLightAnchors.push(bus.warmLightAnchor);
      if (bus.update) updatables.push((dt, timeMode, camPos) => bus.update(dt, timeMode, camPos));
      continue;
    } else if (lm.kind === 'the_box') {
      // Ominous Elevated Iron-and-Timber Punishment Cage ("The Box")
      for (const cx of [-0.95, 0.95]) {
        for (const cz of [-0.95, 0.95]) {
          addBox(root, 0.16, 0.55, 0.16, cx, 0.25, cz, darkWoodMat);
          addBox(root, 0.15, 2.35, 0.15, cx, 1.72, cz, rustMetalMat);
        }
      }
      addBox(root, 2.25, 0.18, 2.25, 0, 0.54, 0, darkWoodMat);
      // Angled / sloped weathered metal roof cap
      const cap = addBox(root, 2.45, 0.22, 2.45, 0, 2.94, 0, rustMetalMat);
      cap.rotation.x = 0.08;
      // Lower weathered wood panels + upper vertical iron/wood bars
      addBox(root, 2.05, 0.72, 0.1, 0, 0.98, 0.95, darkWoodMat);
      addBox(root, 2.05, 0.72, 0.1, 0, 0.98, -0.95, darkWoodMat);
      addBox(root, 0.1, 0.72, 2.05, 0.95, 0.98, 0, darkWoodMat);
      addBox(root, 0.1, 0.72, 2.05, -0.95, 0.98, 0, darkWoodMat);
      for (let i = -0.72; i <= 0.73; i += 0.24) {
        addBox(root, 0.06, 1.55, 0.06, i, 2.1, 0.95, rustMetalMat);
        addBox(root, 0.06, 1.55, 0.06, i, 2.1, -0.95, rustMetalMat);
        addBox(root, 0.06, 1.55, 0.06, 0.95, 2.1, i, rustMetalMat);
        addBox(root, 0.06, 1.55, 0.06, -0.95, 2.1, i, rustMetalMat);
      }
      colliders.push({ x: lm.x, z: lm.z, hx: 1.35, hz: 1.35, rotY: 0 });
    } else if (lm.kind === 'playground') {
      // Mulch timber border + Swing Set A-frame + Merry-Go-Round
      const sandMat = new THREE.MeshStandardMaterial({ color: 0x7a6c54, roughness: 0.98 });
      addBox(root, 10.6, 0.16, 10.6, 0, 0.05, 0, sandMat, false, true);

      // Swing set top bar & angled legs
      addBox(root, 5.2, 0.12, 0.12, -1.6, 3.1, -2.0, rustMetalMat);
      for (const sx of [-4.0, 0.8]) {
        const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6), rustMetalMat);
        l1.position.set(sx, 1.55, -2.8);
        l1.rotation.x = 0.26;
        root.add(l1);
        const l2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6), rustMetalMat);
        l2.position.set(sx, 1.55, -1.2);
        l2.rotation.x = -0.26;
        root.add(l2);
      }
      // Hanging seats
      for (const bx of [-2.8, -1.6, -0.4]) {
        addBox(root, 0.55, 0.06, 0.22, bx, 0.85, -2.0, darkWoodMat);
      }

      // Merry-go-round disc
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.15, 14), brickMat);
      disc.position.set(2.5, 0.45, 2.2);
      root.add(disc);
      addBox(root, 0.16, 0.9, 0.16, 2.5, 0.9, 2.2, rustMetalMat);

      // Playground colliders (swing set A-frame legs & merry-go-round)
      const pCos = Math.cos(lm.rotY || 0);
      const pSin = Math.sin(lm.rotY || 0);
      const addPgCol = (lx, lz, hx, hz) =>
        colliders.push({
          x: lm.x + lx * pCos + lz * pSin,
          z: lm.z - lx * pSin + lz * pCos,
          hx,
          hz,
          rotY: lm.rotY || 0,
        });
      addPgCol(-4.0, -2.0, 0.28, 1.15);
      addPgCol(0.8, -2.0, 0.28, 1.15);
      addPgCol(2.5, 2.2, 1.55, 1.55);
    } else if (lm.kind === 'greenhouse') {
      addBox(root, 9.0, 1.0, 6.2, 0, 0.4, 0, foundationMat);
      addBox(root, 8.8, 2.6, 6.0, 0, 2.2, 0, glassHouseMat, false, false);
      const gRoof = createGableRoof(8.8, 6.0, 2.0, glassHouseMat, 0.15);
      gRoof.position.set(0, 3.5, 0);
      root.add(gRoof);
      // Timber ribs
      for (const rx of [-4.3, -1.45, 1.45, 4.3]) {
        addBox(root, 0.14, 2.7, 0.14, rx, 2.2, 3.0, trimMat);
        addBox(root, 0.14, 2.7, 0.14, rx, 2.2, -3.0, trimMat);
      }
      colliders.push({ x: lm.x, z: lm.z, hx: 4.8, hz: 3.4, rotY: 0 });
    } else if (lm.kind === 'shed') {
      addBox(root, 6.4, 3.2, 4.8, 0, 1.5, 0, darkWoodMat);
      const sRoof = createGableRoof(6.6, 5.0, 1.8, roofMat, 0.4);
      sRoof.position.set(0, 3.1, 0);
      root.add(sRoof);
      colliders.push({ x: lm.x, z: lm.z, hx: 3.5, hz: 2.8, rotY: 0 });
    } else if (lm.kind === 'root_cellar') {
      // Turf-covered hillside earth mound + slanted timber cellar doors
      const turfMat = new THREE.MeshStandardMaterial({ color: 0x4b5839, roughness: 0.97 });
      const mound = new THREE.Mesh(new THREE.SphereGeometry(4.2, 12, 8), turfMat);
      mound.scale.set(1.15, 0.65, 1.25);
      mound.position.set(0, 0.4, -0.5);
      mound.receiveShadow = true;
      root.add(mound);

      // Stone entryway bulkhead & heavy angled cellar doors
      addBox(root, 3.2, 1.8, 2.4, 0, 0.75, 2.8, stoneMat);
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 2.6), darkWoodMat);
      door.position.set(0, 1.35, 3.4);
      door.rotation.x = 0.45;
      root.add(door);
      colliders.push({ x: lm.x, z: lm.z, hx: 4.2, hz: 4.2, rotY: 0 });
    } else if (lm.kind === 'graveyard') {
      // Small New England cemetery headstones
      const gCos = Math.cos(lm.rotY || 0);
      const gSin = Math.sin(lm.rotY || 0);
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 5; col++) {
          const hx = -4.2 + col * 2.1 + Math.sin(row * 3 + col) * 0.28;
          const hz = -3.4 + row * 3.1 + Math.cos(col * 2 + row) * 0.25;
          const h = 0.85 + ((row * 5 + col) % 3) * 0.25;
          const head = addBox(root, 0.65, h, 0.18, hx, h * 0.45, hz, stoneMat);
          head.rotation.z = ((col + row) % 2 === 0 ? 1 : -1) * 0.04;
          colliders.push({
            x: lm.x + hx * gCos + hz * gSin,
            z: lm.z - hx * gSin + hz * gCos,
            hx: 0.36,
            hz: 0.16,
            rotY: lm.rotY || 0,
            maxY: baseY + 1.0,
          });
        }
      }
    } else if (lm.kind === 'choosing_stone') {
      // Ceremonial boulder & cairn ring
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 1), stoneMat);
      rock.scale.set(1.2, 0.72, 1.0);
      rock.position.set(0, 0.55, 0);
      rock.castShadow = true;
      root.add(rock);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const small = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), stoneMat);
        small.position.set(Math.cos(a) * 2.5, 0.2, Math.sin(a) * 2.5);
        root.add(small);
      }
      colliders.push({ x: lm.x, z: lm.z, hx: 1.5, hz: 1.3, maxY: baseY + 1.1 });
    } else if (lm.kind === 'abbys_grave') {
      addBox(root, 0.85, 1.35, 0.22, 0, 0.65, 0, stoneMat);
      addBox(root, 1.1, 0.22, 0.55, 0, 0.1, 0, stoneMat);
      colliders.push({ x: lm.x, z: lm.z, hx: 0.65, hz: 0.4, rotY: lm.rotY, maxY: baseY + 1.25 });
    } else if (lm.kind === 'farway_tree') {
      // Ancient gnarled Farway Tree with dark portal hollow inside the trunk!
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x3b3026, roughness: 0.98 });
      const portalMat = new THREE.MeshStandardMaterial({
        color: 0x050708,
        emissive: 0x162428,
        emissiveIntensity: 0.8,
        roughness: 1.0,
      });
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2a3b27, roughness: 0.94 });

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 2.35, 7.5, 9), barkMat);
      trunk.position.y = 3.6;
      trunk.castShadow = true;
      root.add(trunk);

      // Dark hollow opening facing south toward Colony House
      const hollow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.3, 0.65), portalMat);
      hollow.position.set(0, 1.45, 1.85);
      root.add(hollow);

      // Sprawling twisted crown
      for (const [cx, cy, cz, r] of [
        [0, 9.2, 0, 4.2],
        [-2.8, 7.8, 1.2, 2.9],
        [2.7, 8.2, -1.0, 3.1],
        [0.4, 7.6, 2.6, 2.6],
      ]) {
        const fol = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), canopyMat);
        fol.position.set(cx, cy, cz);
        fol.castShadow = true;
        root.add(fol);
      }
      colliders.push({ x: lm.x, z: lm.z, hx: 2.3, hz: 2.3, rotY: 0 });
    } else if (lm.kind === 'fallen_tree') {
      // Iconic Fallen Tree blocking the northern highway entry!
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x473a2d, roughness: 0.97 });
      const mossMat = new THREE.MeshStandardMaterial({ color: 0x384b2c, roughness: 0.95 });
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.92, 13.5, 9), barkMat);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, 0.72, 0);
      log.castShadow = true;
      root.add(log);

      // Broken branches & mossy root ball
      const rootBall = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 1), barkMat);
      rootBall.position.set(-6.8, 1.2, 0);
      root.add(rootBall);
      for (const [bx, bz, ry] of [
        [-2.5, 1.2, 0.6],
        [1.8, -1.1, -0.5],
        [4.5, 1.4, 0.9],
      ]) {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 3.2, 6), barkMat);
        br.position.set(bx, 1.25, bz);
        br.rotation.z = 0.9;
        br.rotation.y = ry;
        root.add(br);
      }
      // Moss clump on top of log
      const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), mossMat);
      moss.scale.set(2.4, 0.45, 0.9);
      moss.position.set(-1.0, 1.38, 0.1);
      root.add(moss);

      // Keep collision low/navigable around the edge, block center log (jumpable!)
      colliders.push({ x: lm.x, z: lm.z, hx: 6.5, hz: 1.2, rotY: 0, maxY: baseY + 1.25 });
    }

    group.add(root);
  }

  // Batch shared materials across all non-dynamic town buildings while preserving
  // dynamic subtrees (Colony House, Diner, Church, Post Office, Motel Pool, Bus)!
  batchStaticGroup(group);

  return {
    group,
    colliders,
    doors,
    floorZones,
    windowMat,
    signGlowMats,
    warmLightAnchors,
    update(dt, timeMode, cameraPos) {
      for (let i = 0; i < updatables.length; i++) {
        updatables[i](dt, timeMode, cameraPos);
      }
    },
  };
}