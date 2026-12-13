import * as THREE from 'three';

/**
 * Shared solid AABB & rotated-OBB collision resolver for Monsters & NPCs.
 * Prevents creatures and townspeople from ever clipping through the Bus,
 * Colony House, Diner, Clinic, Barn, closed doors, or vehicles!
 */
export function resolveEntityCollisions(x, z, y, radius, colliders) {
  if (!colliders || !colliders.length) return { x, z, hit: false };
  let rx = x;
  let rz = z;
  let hit = false;

  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c) continue;
      if (typeof c.active === 'function') {
        if (!c.active()) continue;
      } else if (c.active === false) {
        continue;
      }
      if (c.minY !== undefined && y + 0.85 < c.minY) continue;
      const effMaxY = c.surfTopY !== undefined ? c.surfTopY - 0.14 : c.maxY;
      if (effMaxY !== undefined && y > effMaxY) continue;

      const hx = Math.max(0.14, c.hx) + radius;
      const hz = Math.max(0.14, c.hz) + radius;
      const hasRot = (c.cos !== undefined && c.sin !== undefined) || (c.rotY !== undefined && Math.abs(c.rotY) > 0.01);
      if (hasRot) {
        // Rotated OBB (Bus, Clinic, rotated houses, AND parked/moving vehicles!)
        const cos = c.cos !== undefined ? c.cos : Math.cos(c.rotY);
        const sin = c.sin !== undefined ? c.sin : Math.sin(c.rotY);
        const dx = rx - c.x;
        const dz = rz - c.z;
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        const ox = hx - Math.abs(lx);
        const oz = hz - Math.abs(lz);
        if (ox > 0 && oz > 0) {
          hit = true;
          let nlx = lx;
          let nlz = lz;
          if (ox < oz) nlx += lx >= 0 ? ox : -ox;
          else nlz += lz >= 0 ? oz : -oz;
          rx = c.x + nlx * cos + nlz * sin;
          rz = c.z - nlx * sin + nlz * cos;
        }
      } else {
        const dx = rx - c.x;
        const dz = rz - c.z;
        const ox = hx - Math.abs(dx);
        const oz = hz - Math.abs(dz);
        if (ox > 0 && oz > 0) {
          hit = true;
          if (ox < oz) rx += dx >= 0 ? ox : -ox;
          else rz += dz >= 0 ? oz : -oz;
        }
      }
    }
  }
  return { x: rx, z: rz, hit };
}

/**
 * Sub-stepped entity movement with solid wall collision so fast NPCs or monsters
 * can never tunnel through thin 0.16m-0.24m exterior or interior walls.
 */
export function moveEntityWithCollisions(fromX, fromZ, toX, toZ, footY, radius, colliders) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-5) {
    return resolveEntityCollisions(toX, toZ, footY, radius, colliders);
  }
  const steps = Math.max(1, Math.ceil(dist / 0.15));
  const stepDx = dx / steps;
  const stepDz = dz / steps;
  let rx = fromX;
  let rz = fromZ;
  let anyHit = false;
  for (let s = 0; s < steps; s++) {
    const res = resolveEntityCollisions(rx + stepDx, rz + stepDz, footY, radius, colliders);
    rx = res.x;
    rz = res.z;
    if (res.hit) anyHit = true;
  }
  return { x: rx, z: rz, hit: anyHit };
}

/**
 * Computes walkable floor height (porch stairs, building interior floors, terrain)
 * for NPCs and Monsters so they stand cleanly ON floors rather than clipping below them.
 */
export function getEntityFloorHeight(x, z, currentY, floorZones, getTerrainHeightFn) {
  let terrainSuppressed = false;
  const candidates = [];
  if (floorZones && floorZones.length) {
    for (let i = 0; i < floorZones.length; i++) {
      const zone = floorZones[i];
      if (!zone || typeof zone.containsAndHeight !== 'function') continue;
      if (zone.isCave && currentY > -1.5) continue;
      if (!terrainSuppressed && zone.suppressesTerrain && zone.suppressesTerrain(x, z)) {
        terrainSuppressed = true;
      }
      const res = zone.containsAndHeight(x, z);
      if (Array.isArray(res)) {
        for (let k = 0; k < res.length; k++) {
          if (res[k] !== null) candidates.push(res[k]);
        }
      } else if (res !== null) {
        candidates.push(res);
      }
    }
  }
  if (!terrainSuppressed || candidates.length === 0) {
    candidates.push(getTerrainHeightFn(x, z));
  }
  const maxStepUp = currentY + 1.25;
  let best = -Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const h = candidates[i];
    if (h <= maxStepUp && h > best) {
      best = h;
    }
  }
  return best > -Infinity ? best : Math.min(...candidates);
}

/**
 * GTA-style articulated 3D character rig with sculpted head, ears, nose, brows,
 * sclera/pupils, tailored clothing, rounded cylindrical limbs & joints, plus
 * seamless Human <-> FROM Night Creature face/claw transformation!
 */
export function buildDetailedCharacterRig(spec, { isCreature = false } = {}) {
  const root = new THREE.Group();
  root.name = `${isCreature ? 'Creature' : 'NPC'}_${spec.name.replace(/\s+/g, '_')}`;

  const skinHuman = new THREE.Color(spec.skin ?? 0xd9c2b2);
  const skinMonster = new THREE.Color(0x8e9a90);
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHuman.clone(), roughness: 0.72 });
  const topMat = new THREE.MeshStandardMaterial({ color: spec.top ?? 0x3b352c, roughness: 0.85 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: spec.shirt ?? 0xd8d4c8, roughness: 0.85 });
  const botMat = new THREE.MeshStandardMaterial({ color: spec.bottom ?? 0x262c34, roughness: 0.88 });
  const hairMat = new THREE.MeshStandardMaterial({ color: spec.hair ?? 0x241d18, roughness: 0.88 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1b1715, roughness: 0.78 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x211914, roughness: 0.75 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xc2a35b, roughness: 0.32, metalness: 0.72 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.25 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.2 });
  const browMat = new THREE.MeshStandardMaterial({ color: spec.hair ?? 0x241d18, roughness: 0.9 });
  const lipMat = new THREE.MeshStandardMaterial({ color: isCreature ? 0x5c1818 : 0x9c6258, roughness: 0.55 });
  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf6fab8,
    emissive: 0xdce878,
    emissiveIntensity: 2.5,
    roughness: 0.15,
  });
  const mawDarkMat = new THREE.MeshStandardMaterial({ color: 0x240505, roughness: 0.45 });
  const bloodMat = new THREE.MeshStandardMaterial({
    color: 0x730a0a,
    roughness: 0.3,
    emissive: 0x2b0202,
    emissiveIntensity: 0.5,
  });
  const fangMat = new THREE.MeshStandardMaterial({ color: 0xede8d5, roughness: 0.3 });

  const mk = (geo, mat, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  };

  // --- Pelvis / Hips ---
  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);

  const pelvis = mk(new THREE.CylinderGeometry(0.165, 0.17, 0.16, 12), botMat);
  pelvis.scale.set(1.12, 1, 0.72);
  hips.add(pelvis);

  const belt = mk(new THREE.CylinderGeometry(0.175, 0.175, 0.045, 12), beltMat);
  belt.scale.set(1.12, 1, 0.74);
  belt.position.y = 0.065;
  hips.add(belt);

  const buckle = mk(new THREE.BoxGeometry(0.055, 0.05, 0.022), buckleMat, false);
  buckle.position.set(0, 0.065, 0.13);
  hips.add(buckle);

  if (spec.skirt) {
    const skirt = mk(new THREE.CylinderGeometry(0.175, 0.3, 0.56, 14), botMat);
    skirt.position.y = -0.27;
    hips.add(skirt);
  }

  // --- Torso (sculpted GTA-style tapered chest + shoulders + lapels + props) ---
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  const chest = mk(new THREE.CylinderGeometry(0.21, 0.168, 0.49, 12), topMat);
  chest.scale.set(1.06, 1, 0.68);
  chest.position.y = 0.25;
  torso.add(chest);

  const shirt = mk(new THREE.BoxGeometry(0.125, 0.39, 0.25), shirtMat, false);
  shirt.position.set(0, 0.265, 0.02);
  torso.add(shirt);

  for (const sx of [-0.085, 0.085]) {
    const lapel = mk(new THREE.BoxGeometry(0.052, 0.27, 0.024), topMat, false);
    lapel.position.set(sx, 0.33, 0.136);
    lapel.rotation.z = sx > 0 ? -0.18 : 0.18;
    torso.add(lapel);
  }

  const collar = mk(new THREE.CylinderGeometry(0.088, 0.105, 0.065, 10), shirtMat, false);
  collar.position.set(0, 0.5, 0.005);
  torso.add(collar);

  if (spec.tie) {
    const tieMat = new THREE.MeshStandardMaterial({ color: spec.tie, roughness: 0.7 });
    const tie = mk(new THREE.BoxGeometry(0.036, 0.25, 0.018), tieMat, false);
    tie.position.set(0, 0.31, 0.148);
    torso.add(tie);
  }
  if (spec.badge) {
    const badgeMat = new THREE.MeshStandardMaterial({ color: spec.badge, metalness: 0.82, roughness: 0.24 });
    const badge = mk(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 6), badgeMat, false);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(-0.105, 0.36, 0.145);
    torso.add(badge);
  }
  if (spec.vest) {
    const vestMat = new THREE.MeshStandardMaterial({ color: spec.vest, roughness: 0.88 });
    const vest = mk(new THREE.CylinderGeometry(0.218, 0.178, 0.38, 12), vestMat);
    vest.scale.set(1.06, 1, 0.71);
    vest.position.y = 0.25;
    torso.add(vest);
  }
  if (spec.apron) {
    const apronMat = new THREE.MeshStandardMaterial({ color: spec.apron, roughness: 0.84 });
    const apron = mk(new THREE.BoxGeometry(0.27, 0.52, 0.025), apronMat, false);
    apron.position.set(0, 0.08, 0.142);
    torso.add(apron);
  }
  if (spec.stethoscope) {
    const stethMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.5 });
    const steth = mk(new THREE.TorusGeometry(0.095, 0.013, 6, 12, Math.PI * 1.25), stethMat, false);
    steth.rotation.x = Math.PI / 2;
    steth.rotation.z = -Math.PI * 0.12;
    steth.position.set(0, 0.47, 0.04);
    torso.add(steth);
  }
  if (spec.priestCollar) {
    const tab = mk(new THREE.BoxGeometry(0.048, 0.042, 0.022), shirtMat, false);
    tab.position.set(0, 0.495, 0.11);
    torso.add(tab);
  }
  if (spec.backpack) {
    const packMat = new THREE.MeshStandardMaterial({ color: spec.backpack, roughness: 0.88 });
    const pack = mk(new THREE.BoxGeometry(0.28, 0.36, 0.15), packMat);
    pack.position.set(0, 0.26, -0.175);
    torso.add(pack);
  }

  // --- Sculpted Head (+Z = Forward) ---
  const head = new THREE.Group();
  head.position.y = 0.53;
  torso.add(head);

  const neck = mk(new THREE.CylinderGeometry(0.052, 0.062, 0.1, 10), skinMat);
  neck.position.y = 0.04;
  head.add(neck);

  // Rounded cranium + sculpted jaw/chin
  const cranium = mk(new THREE.SphereGeometry(0.122, 14, 12), skinMat);
  cranium.scale.set(0.92, 1.08, 0.96);
  cranium.position.y = 0.2;
  head.add(cranium);

  const jaw = mk(new THREE.CylinderGeometry(0.088, 0.068, 0.1, 10), skinMat, false);
  jaw.scale.set(1.05, 1, 0.95);
  jaw.position.set(0, 0.125, 0.018);
  head.add(jaw);

  // Ears & Nose
  for (const ex of [-0.112, 0.112]) {
    const ear = mk(new THREE.SphereGeometry(0.025, 8, 8), skinMat, false);
    ear.scale.set(0.55, 1.15, 0.8);
    ear.position.set(ex, 0.19, -0.005);
    head.add(ear);
  }
  const nose = mk(new THREE.ConeGeometry(0.022, 0.055, 6), skinMat, false);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.185, 0.118);
  head.add(nose);

  // Hair cap & back hair
  const hairTop = mk(new THREE.SphereGeometry(0.128, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairTop.scale.set(0.95, 1.06, 1.0);
  hairTop.position.set(0, 0.215, -0.008);
  head.add(hairTop);

  const hairBack = mk(new THREE.BoxGeometry(0.215, spec.longHair ? 0.34 : 0.17, 0.075), hairMat, false);
  hairBack.position.set(0, spec.longHair ? 0.11 : 0.185, -0.092);
  head.add(hairBack);

  // Period hats / headpieces
  if (spec.hat === 'cowboy') {
    const brim = mk(new THREE.CylinderGeometry(0.26, 0.26, 0.028, 14), topMat);
    brim.position.y = 0.32;
    head.add(brim);
    const crown = mk(new THREE.CylinderGeometry(0.115, 0.135, 0.14, 12), topMat);
    crown.position.y = 0.39;
    head.add(crown);
  } else if (spec.hat === 'cap') {
    const cap = mk(new THREE.CylinderGeometry(0.122, 0.126, 0.075, 12), topMat);
    cap.position.set(0, 0.32, 0.005);
    head.add(cap);
    const visor = mk(new THREE.BoxGeometry(0.18, 0.02, 0.11), bootMat, false);
    visor.position.set(0, 0.295, 0.14);
    head.add(visor);
  } else if (spec.hat === 'nurse') {
    const nCap = mk(new THREE.BoxGeometry(0.21, 0.085, 0.095), topMat, false);
    nCap.position.set(0, 0.345, -0.02);
    head.add(nCap);
    const cross = mk(new THREE.BoxGeometry(0.048, 0.048, 0.105), shirtMat, false);
    cross.position.set(0, 0.345, -0.015);
    head.add(cross);
  } else if (spec.hat === 'veil') {
    const veil = mk(new THREE.BoxGeometry(0.27, 0.5, 0.035), topMat, false);
    veil.position.set(0, 0.11, -0.135);
    head.add(veil);
  } else if (spec.hat === 'bun') {
    const bun = mk(new THREE.SphereGeometry(0.08, 10, 8), hairMat, false);
    bun.position.set(0, 0.26, -0.135);
    head.add(bun);
  } else if (spec.hat === 'pillbox') {
    const pHat = mk(new THREE.CylinderGeometry(0.115, 0.125, 0.08, 12), topMat, false);
    pHat.position.set(0, 0.34, 0);
    head.add(pHat);
  }

  // Expressive Eyes + Brows + Unsettling Human Smile vs Monster Fanged Maw
  const normalEyes = [];
  const monsterEyes = [];
  for (const ex of [-0.046, 0.046]) {
    const brow = mk(new THREE.BoxGeometry(0.044, 0.012, 0.016), browMat, false);
    brow.position.set(ex, 0.236, 0.105);
    brow.rotation.z = isCreature ? (ex > 0 ? 0.14 : -0.14) : 0;
    head.add(brow);

    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(ex, 0.208, 0.106);
    const scl = mk(new THREE.BoxGeometry(0.034, 0.02, 0.012), scleraMat, false);
    const pup = mk(new THREE.BoxGeometry(0.016, 0.016, 0.016), pupilMat, false);
    pup.position.z = 0.002;
    eyeGrp.add(scl, pup);
    head.add(eyeGrp);
    normalEyes.push(eyeGrp);

    const me = mk(new THREE.SphereGeometry(0.02, 8, 8), eyeGlowMat, false);
    me.position.set(ex, 0.208, 0.109);
    me.visible = false;
    head.add(me);
    monsterEyes.push(me);
  }

  // Human mouth / Smiley's iconic unsettling wide grin
  const humanSmile = mk(
    new THREE.BoxGeometry(spec.name === 'Smiley' ? 0.12 : isCreature ? 0.095 : 0.062, isCreature ? 0.02 : 0.013, 0.014),
    lipMat,
    false
  );
  humanSmile.position.set(0, 0.128, 0.106);
  head.add(humanSmile);

  // Monster Form wide jagged fanged maw
  const monsterMaw = new THREE.Group();
  monsterMaw.visible = false;
  const mawHole = mk(new THREE.BoxGeometry(0.165, 0.095, 0.032), mawDarkMat, false);
  mawHole.position.set(0, 0.12, 0.108);
  monsterMaw.add(mawHole);
  const throat = mk(new THREE.BoxGeometry(0.135, 0.068, 0.024), bloodMat, false);
  throat.position.set(0, 0.12, 0.112);
  monsterMaw.add(throat);
  for (const fx of [-0.062, -0.031, 0, 0.031, 0.062]) {
    const uFang = mk(new THREE.ConeGeometry(0.009, 0.036, 4), fangMat, false);
    uFang.rotation.x = Math.PI;
    uFang.position.set(fx, 0.146, 0.118);
    monsterMaw.add(uFang);
    const lFang = mk(new THREE.ConeGeometry(0.008, 0.03, 4), fangMat, false);
    lFang.position.set(fx * 0.85, 0.092, 0.118);
    monsterMaw.add(lFang);
  }
  head.add(monsterMaw);

  // --- Articulated Rounded Limbs (Shoulders, Elbows, Hands + Retractable Claws) ---
  const clawGroups = [];
  const makeArm = (side) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.245, 0.44, 0);
    torso.add(sh);

    const shoulderJoint = mk(new THREE.SphereGeometry(0.06, 8, 8), topMat);
    sh.add(shoulderJoint);
    const upper = mk(new THREE.CylinderGeometry(0.052, 0.046, 0.27, 10), topMat);
    upper.position.y = -0.14;
    sh.add(upper);
    const forearm = mk(new THREE.CylinderGeometry(0.045, 0.038, 0.26, 10), topMat);
    forearm.position.y = -0.39;
    sh.add(forearm);
    const hand = mk(new THREE.SphereGeometry(0.044, 8, 8), skinMat);
    hand.scale.set(0.85, 1.15, 0.95);
    hand.position.y = -0.54;
    sh.add(hand);

    const claws = new THREE.Group();
    claws.position.set(0, -0.58, 0.02);
    claws.visible = false;
    for (const cx of [-0.025, 0, 0.025]) {
      const claw = mk(new THREE.ConeGeometry(0.008, 0.095, 4), bloodMat, false);
      claw.rotation.x = Math.PI + 0.24;
      claw.position.set(cx, -0.04, 0.01);
      claws.add(claw);
    }
    sh.add(claws);
    clawGroups.push(claws);
    return sh;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.102, -0.05, 0);
    hips.add(hip);
    const thigh = mk(new THREE.CylinderGeometry(0.072, 0.06, 0.4, 10), botMat);
    thigh.position.y = -0.2;
    hip.add(thigh);
    const calf = mk(new THREE.CylinderGeometry(0.058, 0.048, 0.4, 10), botMat);
    calf.position.y = -0.58;
    hip.add(calf);
    const boot = mk(new THREE.BoxGeometry(0.12, 0.1, 0.22), bootMat);
    boot.position.set(0, -0.82, 0.035);
    hip.add(boot);
    return hip;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  let isMonsterForm = false;
  const setMonsterForm = (on) => {
    if (on === isMonsterForm) return;
    isMonsterForm = on;
    skinMat.color.copy(on ? skinMonster : skinHuman);
    for (let i = 0; i < normalEyes.length; i++) normalEyes[i].visible = !on;
    for (let i = 0; i < monsterEyes.length; i++) monsterEyes[i].visible = on;
    for (let i = 0; i < clawGroups.length; i++) clawGroups[i].visible = on;
    humanSmile.visible = !on;
    monsterMaw.visible = on;
  };

  return {
    root,
    hips,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    monsterMaw,
    setMonsterForm,
  };
}
