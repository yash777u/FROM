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
import { buildCarGraveyard } from './junkyard.js';
import { buildForestLake } from './forestLake.js';
import { buildExactClinic } from './clinic.js';
import { buildExactBarn } from './barn.js';
import { buildExactGasStationBar } from './gasStationBar.js';
import { buildMonsterCave } from './monsterCave.js';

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
  const readyPromises = [];
  let monsterCaveInfo = null;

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
    color: 0x2a3033,
    emissive: 0xffb85c,
    emissiveIntensity: 0.12,
    roughness: 0.18,
    metalness: 0.22,
  });
  const glassHouseMat = new THREE.MeshStandardMaterial({
    color: 0xb2c0ba,
    roughness: 0.18,
    metalness: 0.12,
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
      // Exact Enterable Second Empire Colony House (5 Walkable Levels, Blender GLB + Interactive Curtains)
      const ch = buildColonyHouse(lm, baseY, textures);
      group.add(ch.root);
      colliders.push(...ch.colliders);
      doors.push(...ch.doors);
      floorZones.push(...ch.floorZones);
      warmLightAnchors.push(ch.warmLightAnchor);
      if (ch.loadPromise) readyPromises.push(ch.loadPromise);
      updatables.push((dt, timeMode, camPos) => ch.update(dt, timeMode, camPos));
      continue;
    } else if (lm.kind === 'diner') {
      // Exact Enterable FROM / Mel's / Tian-Chen's Diner + Back Storage Room (Blender GLB)
      const diner = buildExactDiner(lm, baseY, textures);
      group.add(diner.root);
      colliders.push(...diner.colliders);
      doors.push(...diner.doors);
      floorZones.push(...diner.floorZones);
      warmLightAnchors.push(diner.warmLightAnchor);
      if (diner.loadPromise) readyPromises.push(diner.loadPromise);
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
      // AAA Blender Brick & Slate-Teal Post Office / Sheriff's Office + Animated Tattered US Flag
      const po = buildExactPostOffice(lm, baseY, textures);
      group.add(po.root);
      colliders.push(...po.colliders);
      doors.push(...po.doors);
      floorZones.push(...po.floorZones);
      warmLightAnchors.push(po.warmLightAnchor);
      if (po.loadPromise) readyPromises.push(po.loadPromise);
      updatables.push((dt, timeMode, camPos) => po.update(dt, timeMode, camPos));
      continue;
    } else if (lm.kind === 'house') {
      // AAA Blender 2-story 1990s/2000s town houses (Houses 1-5) sharing town_house.glb
      const house = buildTownHouse(lm, baseY, textures);
      group.add(house.root);
      colliders.push(...house.colliders);
      doors.push(...house.doors);
      floorZones.push(...house.floorZones);
      warmLightAnchors.push(house.warmLightAnchor);
      if (house.loadPromise) readyPromises.push(house.loadPromise);
      updatables.push((dt, timeMode, camPos) => house.update(dt, timeMode, camPos));
      continue;
    } else if (lm.kind === 'gas_station') {
      // Exact Enterable FROM Series GASOLINE Station / Tom's Dirty Old Bar
      const gasBar = buildExactGasStationBar(lm, baseY, textures);
      group.add(gasBar.root);
      colliders.push(...gasBar.colliders);
      doors.push(...gasBar.doors);
      floorZones.push(...gasBar.floorZones);
      if (gasBar.warmLightAnchor) warmLightAnchors.push(gasBar.warmLightAnchor);
      if (gasBar.update) updatables.push((dt, timeMode) => gasBar.update(dt, timeMode));
      continue;
    } else if (lm.kind === 'barn') {
      // Exact Enterable FROM Series Barn & Livestock Paddock
      const barn = buildExactBarn(lm, baseY, textures);
      group.add(barn.root);
      colliders.push(...barn.colliders);
      doors.push(...barn.doors);
      floorZones.push(...barn.floorZones);
      if (barn.warmLightAnchor) warmLightAnchors.push(barn.warmLightAnchor);
      if (barn.update) updatables.push((dt, timeMode) => barn.update(dt, timeMode));
      continue;
    } else if (lm.kind === 'clinic') {
      // AAA Blender Clinic (Elementary/High School + Auditorium Ward + Underground Basement + Ambulance #45)
      const clinic = buildExactClinic(lm, baseY, textures);
      group.add(clinic.root);
      colliders.push(...clinic.colliders);
      doors.push(...clinic.doors);
      floorZones.push(...clinic.floorZones);
      if (clinic.signGlowMats) signGlowMats.push(...clinic.signGlowMats);
      if (clinic.warmLightAnchor) warmLightAnchors.push(clinic.warmLightAnchor);
      if (clinic.loadPromise) readyPromises.push(clinic.loadPromise);
      if (clinic.update) updatables.push((dt, timeMode, camPos) => clinic.update(dt, timeMode, camPos));
      continue;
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
    } else if (lm.kind === 'car_graveyard') {
      const yard = buildCarGraveyard(lm, baseY, textures);
      group.add(yard.root);
      colliders.push(...yard.colliders);
      if (yard.doors) doors.push(...yard.doors);
      if (yard.update) updatables.push((dt) => yard.update(dt));
      continue;
    } else if (lm.kind === 'forest_lake') {
      const lake = buildForestLake(lm, baseY);
      group.add(lake.root);
      colliders.push(...lake.colliders);
      if (lake.floorZones) floorZones.push(...lake.floorZones);
      if (lake.update) updatables.push((dt) => lake.update(dt));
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
      // Playground Court Border, Turf Pad & Concrete Park Benches (matching FROM reference photos)
      const turfMat = new THREE.MeshStandardMaterial({ color: 0x3b4d2a, roughness: 0.96 });
      const mulchMat = new THREE.MeshStandardMaterial({ color: 0x614b34, roughness: 0.98 });
      const concretePadMat = new THREE.MeshStandardMaterial({ color: 0xc2c0b8, roughness: 0.92 });
      const swingRedMat = new THREE.MeshStandardMaterial({ color: 0xcc221d, roughness: 0.34, metalness: 0.25 });
      const swingYellowMat = new THREE.MeshStandardMaterial({ color: 0xebb91b, roughness: 0.34, metalness: 0.22 });
      const rbtBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d5b92, roughness: 0.38, metalness: 0.28 });
      const chainSilverMat = new THREE.MeshStandardMaterial({ color: 0xcad0d4, roughness: 0.28, metalness: 0.85 });

      addBox(root, 13.6, 0.14, 12.2, 0, 0.03, 0, turfMat, false, true);
      addBox(root, 6.2, 0.06, 4.6, -2.2, 0.10, -2.1, mulchMat, false, true);
      for (const bz of [-6.05, 6.05]) {
        addBox(root, 13.8, 0.20, 0.22, 0, 0.10, bz, darkWoodMat);
      }
      for (const bx of [-6.85, 6.85]) {
        addBox(root, 0.22, 0.20, 12.2, bx, 0.10, 0, darkWoodMat);
      }

      // 1) BRIGHT RED A-FRAME DOUBLE SWING SET w/ YELLOW TOP CROSSBAR & RED BUCKET SEATS (Ref Photo 2)
      const swCx = -2.2;
      const swCz = -2.1;
      const halfSpan = 2.05;
      const apexY = 2.92;
      const legSpreadZ = 1.08;
      const legLen = Math.hypot(apexY - 0.04, legSpreadZ);
      const legTiltX = Math.atan2(legSpreadZ, apexY - 0.04);

      for (const sx of [swCx - halfSpan, swCx + halfSpan]) {
        // Poured light-concrete circular footing pads
        for (const szOff of [-legSpreadZ, legSpreadZ]) {
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.08, 12), concretePadMat);
          pad.position.set(sx, 0.07, swCz + szOff);
          pad.receiveShadow = true;
          root.add(pad);

          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, legLen, 10), swingRedMat);
          leg.position.set(sx, apexY * 0.5 + 0.02, swCz + szOff * 0.5);
          leg.rotation.x = szOff > 0 ? legTiltX : -legTiltX;
          leg.castShadow = true;
          root.add(leg);
        }
        // Welded red apex saddle collar & bolted brace bar
        const apexCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 10), swingRedMat);
        apexCollar.rotation.z = Math.PI * 0.5;
        apexCollar.position.set(sx, apexY, swCz);
        root.add(apexCollar);
        addBox(root, 0.06, 0.07, 0.50, sx, apexY - 0.68, swCz, swingRedMat);
      }

      // Canary-Yellow thick horizontal top crossbar
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, halfSpan * 2 + 0.34, 14), swingYellowMat);
      topBar.rotation.z = Math.PI * 0.5;
      topBar.position.set(swCx, apexY, swCz);
      topBar.castShadow = true;
      root.add(topBar);

      // Two Swing Bays w/ Bearing Hangers, Silver Chains, Y-Yokes & Molded Red Seats
      const swingPivots = [];
      for (let b = 0; b < 2; b++) {
        const bayX = swCx + (b === 0 ? -0.92 : 0.92);
        const pivot = new THREE.Group();
        pivot.position.set(bayX, apexY, swCz);
        pivot.userData.dynamic = true;
        root.add(pivot);
        swingPivots.push(pivot);

        const chainTopDrop = -2.28;
        for (const cxOff of [-0.27, 0.27]) {
          // Silver steel hanger clamp on yellow bar
          const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.07, 10), chainSilverMat);
          clamp.rotation.z = Math.PI * 0.5;
          clamp.position.set(cxOff, 0, 0);
          pivot.add(clamp);

          // Upper main galvanized chain shaft + lower Y-shackle chains
          const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.98, 6), chainSilverMat);
          chain.position.set(cxOff, -0.99, 0);
          chain.castShadow = true;
          pivot.add(chain);

          for (const fzOff of [-0.09, 0.09]) {
            const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), chainSilverMat);
            yoke.position.set(cxOff, -2.14, fzOff * 0.5);
            yoke.rotation.x = fzOff > 0 ? 0.26 : -0.26;
            pivot.add(yoke);
          }
        }
        // Molded red bucket/belt seat with upturned rims
        addBox(pivot, 0.56, 0.065, 0.24, 0, chainTopDrop, 0, swingRedMat);
        addBox(pivot, 0.07, 0.14, 0.24, -0.26, chainTopDrop + 0.05, 0, swingRedMat);
        addBox(pivot, 0.07, 0.14, 0.24, 0.26, chainTopDrop + 0.05, 0, swingRedMat);
      }

      // 2) FROM SERIES MULTICOLOR PLAYGROUND ROUNDABOUT / MERRY-GO-ROUND (Ref Photo 1)
      const rbX = 3.1;
      const rbZ = 1.9;
      const rbtRadius = 1.56;
      const deckY = 0.52;
      const railY = 1.14;

      // Grounded heavy bearing pedestal & central steel shaft (static)
      const rbPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.56, 12), rustMetalMat);
      rbPedestal.position.set(rbX, 0.28, rbZ);
      rbPedestal.castShadow = true;
      root.add(rbPedestal);

      const rbSpinGroup = new THREE.Group();
      rbSpinGroup.position.set(rbX, 0, rbZ);
      rbSpinGroup.userData.dynamic = true;
      root.add(rbSpinGroup);

      // Center cylindrical drum hub & colored wedge skirt (Red / Yellow / Blue)
      const wedgeMats = [swingRedMat, swingYellowMat, rbtBlueMat];
      const segs = 6;
      const segAngle = (Math.PI * 2) / segs;

      const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.22, 12), rbtBlueMat);
      centerCap.position.y = deckY + 0.06;
      rbSpinGroup.add(centerCap);

      for (let i = 0; i < segs; i++) {
        const ang = i * segAngle;
        const mSeg = wedgeMats[i % 3];
        const nextMat = wedgeMats[(i + 1) % 3];

        // Tapered hub apron wedge under deck (matches Ref Photo 1 hub body!)
        const segHub = new THREE.Mesh(
          new THREE.CylinderGeometry(0.68, 0.38, 0.28, 6, 1, false, ang, segAngle + 0.04),
          mSeg
        );
        segHub.position.y = deckY - 0.14;
        rbSpinGroup.add(segHub);

        // Radial steel deck beam out to perimeter seat paddle
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, rbtRadius), mSeg);
        arm.position.set(Math.sin(ang) * (rbtRadius * 0.5), deckY, Math.cos(ang) * (rbtRadius * 0.5));
        arm.rotation.y = ang;
        arm.castShadow = true;
        rbSpinGroup.add(arm);

        // Flat rounded paddle seat at perimeter edge
        const seatPad = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 10), mSeg);
        seatPad.position.set(Math.sin(ang) * (rbtRadius - 0.12), deckY + 0.045, Math.cos(ang) * (rbtRadius - 0.12));
        rbSpinGroup.add(seatPad);

        // Vertical colored tubular stanchion post rising from rim
        const postR = rbtRadius - 0.18;
        const px = Math.sin(ang) * postR;
        const pz = Math.cos(ang) * postR;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, railY - deckY, 8), mSeg);
        post.position.set(px, (deckY + railY) * 0.5, pz);
        post.castShadow = true;
        rbSpinGroup.add(post);

        // Curved colored tubular safety rail arc between adjacent posts
        const midAng = ang + segAngle * 0.5;
        const segLen = 2 * postR * Math.sin(segAngle * 0.5) + 0.04;
        const midX = Math.sin(midAng) * (postR * Math.cos(segAngle * 0.5));
        const midZ = Math.cos(midAng) * (postR * Math.cos(segAngle * 0.5));
        const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, segLen, 8), nextMat);
        topRail.position.set(midX, railY, midZ);
        topRail.rotation.z = Math.PI * 0.5;
        topRail.rotation.y = midAng;
        topRail.castShadow = true;
        rbSpinGroup.add(topRail);

        // Lower outer deck ring chord
        const ringBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, segLen * 1.12, 8), mSeg);
        ringBeam.position.set(midX * 1.12, deckY, midZ * 1.12);
        ringBeam.rotation.z = Math.PI * 0.5;
        ringBeam.rotation.y = midAng;
        rbSpinGroup.add(ringBeam);
      }

      // 3) Painted Concrete Park Benches behind Swing Set (matching Ref Photo 2 background!)
      for (const [bx, bz] of [[-2.2, -4.65], [3.6, -4.4]]) {
        addBox(root, 2.35, 0.10, 0.56, bx, 0.48, bz, concretePadMat);
        addBox(root, 0.24, 0.42, 0.46, bx - 0.85, 0.24, bz, concretePadMat);
        addBox(root, 0.24, 0.42, 0.46, bx + 0.85, 0.24, bz, concretePadMat);
      }

      // Gentle eerie ambient playground spin & wind swing motion!
      let pgElapsed = 0;
      updatables.push((dt, _tm, camPos) => {
        if (camPos && Math.hypot(camPos.x - lm.x, camPos.z - lm.z) > 85) return;
        pgElapsed += dt;
        rbSpinGroup.rotation.y += dt * 0.26;
        for (let s = 0; s < swingPivots.length; s++) {
          swingPivots[s].rotation.x = Math.sin(pgElapsed * 1.45 + s * 1.75) * 0.075;
        }
      });

      // Accurate Playground Colliders (A-frame legs, roundabout hub/rim & park benches)
      const pCos = Math.cos(lm.rotY || 0);
      const pSin = Math.sin(lm.rotY || 0);
      const addPgCol = (lx, lz, hx, hz, maxY = baseY + 2.8) =>
        colliders.push({
          x: lm.x + lx * pCos + lz * pSin,
          z: lm.z - lx * pSin + lz * pCos,
          hx,
          hz,
          rotY: lm.rotY || 0,
          maxY,
        });
      addPgCol(swCx - halfSpan, swCz, 0.28, 1.15);
      addPgCol(swCx + halfSpan, swCz, 0.28, 1.15);
      addPgCol(rbX, rbZ, 1.55, 1.55, baseY + 1.35);
      addPgCol(-2.2, -4.65, 1.22, 0.34, baseY + 0.85);
      addPgCol(3.6, -4.4, 1.22, 0.34, baseY + 0.85);
      root.userData.dynamic = true;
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
    } else if (lm.kind === 'monster_cave') {
      const cave = buildMonsterCave(lm, baseY);
      group.add(cave.root);
      colliders.push(...cave.colliders);
      floorZones.push(...cave.floorZones);
      if (cave.warmLightAnchor) warmLightAnchors.push(cave.warmLightAnchor);
      monsterCaveInfo = cave;
      continue;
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
    monsterCave: monsterCaveInfo,
    readyPromises,
    update(dt, timeMode, cameraPos) {
      for (let i = 0; i < updatables.length; i++) {
        updatables[i](dt, timeMode, cameraPos);
      }
    },
  };
}