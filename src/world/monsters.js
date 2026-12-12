import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';
import { triggerFromLoopEffect } from './fromLoop.js';

/**
 * All 12 Iconic Canonical FROM Series Night Creatures with retro 1950s/60s outfits,
 * daytime cave sleeping alcoves, nighttime slow stalking patrols across town,
 * dual-form monster transformation, and Talisman / indoor sanctuary rules.
 */
const CREATURE_ROSTER = [
  { name: 'Smiley', top: 0x3b3028, shirt: 0xd8d4c8, bottom: 0x2c2b29, hair: 0x2a2018, hat: null, patrol: [-42, 68] },
  { name: 'Milkman', top: 0xe2e2dc, shirt: 0x1e2022, bottom: 0xdadbd4, hair: 0x2c241d, hat: 'cap', patrol: [10, 68] },
  { name: 'Jasmine', top: 0xd6cdb8, shirt: 0xe6e0d2, bottom: 0x456078, hair: 0x3a261a, hat: null, patrol: [-44, -124] },
  { name: 'Cowboy', top: 0x5c3e26, shirt: 0x8f4030, bottom: 0x2c3c52, hair: 0x2e2218, hat: 'cowboy', patrol: [52, 68] },
  { name: 'Grandma', top: 0x76747a, shirt: 0xc8c2b8, bottom: 0x3d3b42, hair: 0xcfd1d2, hat: 'bun', patrol: [-72, 66] },
  { name: 'The Nurse', top: 0xe6e6e0, shirt: 0xb22822, bottom: 0xe0e0da, hair: 0x4a3424, hat: 'nurse', patrol: [86, -98] },
  { name: 'The Waitress', top: 0xc99ca4, shirt: 0xeceae2, bottom: 0xc2929a, hair: 0x5a4228, hat: null, patrol: [-56, 78] },
  { name: 'The Bride', top: 0xe8e4d8, shirt: 0xf2eee4, bottom: 0xe2ded0, hair: 0x281e18, hat: 'veil', patrol: [-84, 34] },
  { name: 'The Mechanic', top: 0x283442, shirt: 0x3a4654, bottom: 0x222c38, hair: 0x241d18, hat: 'cap', patrol: [80, 64] },
  { name: 'The Jock', top: 0x6b2228, shirt: 0xdcd5c2, bottom: 0x2b3b4e, hair: 0x3b2c1e, hat: null, patrol: [-18, 56] },
  { name: 'The Cheerleader', top: 0x9c2828, shirt: 0xeae6dc, bottom: 0x8a2222, hair: 0x6b4e2e, hat: null, patrol: [22, -24] },
  { name: 'Swing Coat Lady', top: 0x59262e, shirt: 0xc8bca8, bottom: 0x362426, hair: 0x33241c, hat: 'pillbox', patrol: [-22, 118] },
];

function buildCreatureMesh(spec) {
  const root = new THREE.Group();
  root.name = `Creature_${spec.name.replace(/\s+/g, '_')}`;

  const skinHuman = new THREE.Color(0xd9c2b2);
  const skinMonster = new THREE.Color(0x9ca49c);
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHuman.clone(), roughness: 0.78 });
  const topMat = new THREE.MeshStandardMaterial({ color: spec.top, roughness: 0.9 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: spec.shirt, roughness: 0.88 });
  const botMat = new THREE.MeshStandardMaterial({ color: spec.bottom, roughness: 0.92 });
  const hairMat = new THREE.MeshStandardMaterial({ color: spec.hair, roughness: 0.92 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e1a18, roughness: 0.88 });
  const eyeNormalMat = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.4 });
  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8d2,
    emissive: 0xdce68a,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const smileMat = new THREE.MeshStandardMaterial({ color: 0x2b0a0a, roughness: 0.5 });
  const fangMat = new THREE.MeshStandardMaterial({ color: 0xe6e2d2, roughness: 0.35 });

  const mkBox = (w, h, d, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // Hips & Torso
  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);
  hips.add(mkBox(0.32, 0.14, 0.2, botMat));

  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);
  const chest = mkBox(0.38, 0.48, 0.22, topMat);
  chest.position.y = 0.25;
  torso.add(chest);
  const shirt = mkBox(0.12, 0.36, 0.23, shirtMat);
  shirt.position.set(0, 0.26, 0.005);
  torso.add(shirt);

  // Head & Creepy Smile / Monster Transformation Overlay (+Z = forward!)
  const head = new THREE.Group();
  head.position.y = 0.52;
  torso.add(head);
  const skull = mkBox(0.22, 0.25, 0.22, skinMat);
  skull.position.y = 0.18;
  head.add(skull);

  const hairTop = mkBox(0.24, 0.09, 0.24, hairMat);
  hairTop.position.set(0, 0.29, -0.01);
  head.add(hairTop);
  const hairBack = mkBox(0.24, 0.2, 0.08, hairMat);
  hairBack.position.set(0, 0.18, -0.1);
  head.add(hairBack);

  // Distinct period hat / headpiece
  if (spec.hat === 'cowboy') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 12), topMat);
    brim.position.y = 0.33;
    head.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.14, 10), topMat);
    crown.position.y = 0.4;
    head.add(crown);
  } else if (spec.hat === 'cap') {
    const cap = mkBox(0.23, 0.08, 0.24, topMat);
    cap.position.set(0, 0.33, 0.01);
    head.add(cap);
    const visor = mkBox(0.2, 0.025, 0.12, bootMat);
    visor.position.set(0, 0.3, 0.15);
    head.add(visor);
  } else if (spec.hat === 'nurse') {
    const nCap = mkBox(0.22, 0.09, 0.1, topMat);
    nCap.position.set(0, 0.34, -0.02);
    head.add(nCap);
    const cross = mkBox(0.05, 0.05, 0.11, shirtMat);
    cross.position.set(0, 0.34, -0.015);
    head.add(cross);
  } else if (spec.hat === 'veil') {
    const veil = mkBox(0.28, 0.48, 0.04, topMat);
    veil.position.set(0, 0.12, -0.14);
    head.add(veil);
  } else if (spec.hat === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), hairMat);
    bun.position.set(0, 0.26, -0.14);
    head.add(bun);
  } else if (spec.hat === 'pillbox') {
    const pHat = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.08, 10), topMat);
    pHat.position.set(0, 0.34, 0);
    head.add(pHat);
  }

  // Normal eyes + unsettling wide grin
  const normalEyes = [];
  const monsterEyes = [];
  for (const ex of [-0.05, 0.05]) {
    const ne = mkBox(0.028, 0.022, 0.015, eyeNormalMat);
    ne.position.set(ex, 0.2, 0.112);
    head.add(ne);
    normalEyes.push(ne);

    const me = mkBox(0.036, 0.03, 0.02, eyeGlowMat);
    me.position.set(ex, 0.2, 0.114);
    me.visible = false;
    head.add(me);
    monsterEyes.push(me);
  }

  // Human unsettling wide smile (always visible on Smiley & creatures!)
  const humanSmile = mkBox(spec.name === 'Smiley' ? 0.13 : 0.09, 0.022, 0.014, smileMat);
  humanSmile.position.set(0, 0.12, 0.112);
  head.add(humanSmile);

  // Monster Form wide jagged fanged maw (hidden until transformed!)
  const monsterMaw = new THREE.Group();
  monsterMaw.visible = false;
  const mawHole = mkBox(0.16, 0.075, 0.025, smileMat);
  mawHole.position.set(0, 0.115, 0.114);
  monsterMaw.add(mawHole);
  for (const fx of [-0.055, -0.02, 0.02, 0.055]) {
    const fang = mkBox(0.016, 0.032, 0.02, fangMat);
    fang.position.set(fx, 0.135, 0.12);
    monsterMaw.add(fang);
  }
  head.add(monsterMaw);

  // Articulated Arms & Legs
  const makeArm = (side) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.24, 0.44, 0);
    torso.add(sh);
    const armMesh = mkBox(0.1, 0.52, 0.1, topMat);
    armMesh.position.y = -0.24;
    sh.add(armMesh);
    const hand = mkBox(0.08, 0.1, 0.08, skinMat);
    hand.position.y = -0.52;
    sh.add(hand);
    return sh;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.1, -0.05, 0);
    hips.add(hip);
    const legMesh = mkBox(0.13, 0.78, 0.13, botMat);
    legMesh.position.y = -0.39;
    hip.add(legMesh);
    const boot = mkBox(0.14, 0.1, 0.22, bootMat);
    boot.position.set(0, -0.82, 0.03);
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
    humanSmile.visible = !on;
    monsterMaw.visible = on;
  };

  return {
    root,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    head,
    setMonsterForm,
  };
}

/**
 * Manages all 12 canonical FROM Night Creatures:
 * - Day / Mist: sleep motionless inside the Underground Monster Cave alcoves
 *   (attack only if player walks right up to a sleeping creature inside the cave!)
 * - Dusk / Night: emerge from the cave mouth and slowly, calmly stalk the town;
 *   respect Talisman-protected buildings/cars and slash unprotected players in the dark!
 */
export class MonsterManager {
  constructor(scene, caveInfo, talismans) {
    this.scene = scene;
    this.caveInfo = caveInfo;
    this.talismans = talismans;
    this.group = new THREE.Group();
    this.group.name = 'FromNightCreatures';
    this.scene.add(this.group);

    this.creatures = [];
    this._wasDark = false;

    const sleepSpots = caveInfo?.sleepSpots || [];
    for (let i = 0; i < CREATURE_ROSTER.length; i++) {
      const spec = CREATURE_ROSTER[i];
      const spot = sleepSpots[i] || { x: -112 + (i - 6) * 2.5, y: 0, z: 170, yaw: Math.PI };
      const rig = buildCreatureMesh(spec);
      rig.root.position.set(spot.x, spot.y, spot.z);
      rig.root.rotation.y = spot.yaw;
      this.group.add(rig.root);

      this.creatures.push({
        spec,
        rig,
        sleepSpot: spot,
        x: spot.x,
        y: spot.y,
        z: spot.z,
        yaw: spot.yaw,
        state: 'sleeping', // 'sleeping' | 'emerging' | 'hunting' | 'returning'
        cycle: Math.random() * Math.PI * 2,
        attackCooldown: 0,
        patrolTarget: new THREE.Vector3(spec.patrol[0], getTerrainHeight(spec.patrol[0], spec.patrol[1]), spec.patrol[1]),
      });
    }
  }

  _playShriek() {
    const ctx = typeof window !== 'undefined' ? window.__FROM_WORLD__?.soundscape?.ctx : null;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(640, now);
    o.frequency.exponentialRampToValueAtTime(190, now + 0.55);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.6);
  }

  _isPlayerProtected(controller) {
    if (!controller || controller.mode !== 'walk') return true;
    // Check if player is inside any building (indoors floor zone)
    if (controller._isIndoors?.(controller.pos.x, controller.pos.z)) {
      return true;
    }
    // Check if player is seated inside a car that has a Talisman hanging inside!
    if (controller.seatedVehicle?.vehicleGroup) {
      const vg = controller.seatedVehicle.vehicleGroup;
      let hasTalisman = false;
      vg.traverse((o) => {
        if (o.userData?.isTalisman) hasTalisman = true;
      });
      if (hasTalisman) return true;
    }
    return false;
  }

  update(dt, timeMode, controller) {
    const safeDt = Math.min(0.05, dt);
    const isDark = timeMode === 'night' || timeMode === 'dusk';

    // Announce Dusk/Night emergence & Dawn retreat!
    if (isDark && !this._wasDark) {
      this._wasDark = true;
      triggerFromLoopEffect('Darkness falls… The Creatures have left the caves.');
      // Deploy creatures to emerge from the cave & stalk town!
      for (let i = 0; i < this.creatures.length; i++) {
        const c = this.creatures[i];
        c.state = 'hunting';
        // Place half emerging right outside the cave mouth and half already stalking their town patrol zones
        if (i < 6 && this.caveInfo?.caveExitWorld) {
          const ex = this.caveInfo.caveExitWorld;
          c.x = ex.x + (i - 2.5) * 3.2;
          c.z = ex.z - (i % 3) * 4.5;
          c.y = getTerrainHeight(c.x, c.z);
        } else {
          c.x = c.patrolTarget.x;
          c.z = c.patrolTarget.z;
          c.y = getTerrainHeight(c.x, c.z);
        }
      }
    } else if (!isDark && this._wasDark) {
      this._wasDark = false;
      triggerFromLoopEffect('Daybreak… The Creatures have retreated into the caves.');
      // Return all creatures immediately into their underground cave sleeping alcoves!
      for (let i = 0; i < this.creatures.length; i++) {
        const c = this.creatures[i];
        c.state = 'sleeping';
        c.x = c.sleepSpot.x;
        c.y = c.sleepSpot.y;
        c.z = c.sleepSpot.z;
        c.yaw = c.sleepSpot.yaw;
        c.rig.setMonsterForm(false);
      }
    }

    const playerPos = controller?.pos;
    const playerProtected = this._isPlayerProtected(controller);
    const playerAlive = !!(controller && !controller.isDead && controller.mode === 'walk');

    for (let i = 0; i < this.creatures.length; i++) {
      const c = this.creatures[i];
      if (c.attackCooldown > 0) c.attackCooldown = Math.max(0, c.attackCooldown - safeDt);

      const distToPlayer = playerPos ? Math.hypot(playerPos.x - c.x, playerPos.z - c.z) : 999;

      if (!isDark) {
        // DAY / MIST: Standing completely motionless in cave trance unless player walks right into them!
        c.rig.root.position.set(c.sleepSpot.x, c.sleepSpot.y, c.sleepSpot.z);
        c.rig.root.rotation.y = c.sleepSpot.yaw;
        c.rig.leftLeg.rotation.x = 0;
        c.rig.rightLeg.rotation.x = 0;

        const provoked = playerAlive && distToPlayer < 2.6 && Math.abs((controller.logicalFootY ?? 0) - c.sleepSpot.y) < 2.2;
        c.rig.setMonsterForm(provoked);
        if (provoked) {
          c.rig.leftArm.rotation.x = -1.35;
          c.rig.rightArm.rotation.x = -1.35;
          c.rig.root.rotation.y = Math.atan2(playerPos.x - c.sleepSpot.x, playerPos.z - c.sleepSpot.z);
          if (distToPlayer < 1.75 && c.attackCooldown <= 0) {
            c.attackCooldown = 1.6;
            this._playShriek();
            controller.damagePlayer?.(32, `Disturbed ${c.spec.name} in the Cave`);
          }
        } else {
          c.rig.leftArm.rotation.x = 0;
          c.rig.rightArm.rotation.x = 0;
        }
        continue;
      }

      // DUSK / NIGHT: Slow, eerie, relentless FROM stalking! (Creatures NEVER run!)
      let tx = c.patrolTarget.x;
      let tz = c.patrolTarget.z;
      let stalkingPlayer = false;

      if (playerAlive && distToPlayer < 58) {
        stalkingPlayer = true;
        tx = playerPos.x;
        tz = playerPos.z;
      }

      const dx = tx - c.x;
      const dz = tz - c.z;
      const d = Math.hypot(dx, dz);
      const stopDist = stalkingPlayer && playerProtected ? 4.8 : 1.35;
      const moveSpeed = stalkingPlayer ? 2.85 : 1.85; // Calm, steady walking pace!

      if (d > stopDist) {
        const vx = (dx / d) * moveSpeed * safeDt;
        const vz = (dz / d) * moveSpeed * safeDt;
        c.x += vx;
        c.z += vz;
        c.y = getTerrainHeight(c.x, c.z);
        c.yaw = Math.atan2(dx, dz);
        c.cycle += safeDt * (stalkingPlayer ? 5.2 : 3.6);
        const sw = Math.sin(c.cycle) * 0.48;
        c.rig.leftLeg.rotation.x = sw;
        c.rig.rightLeg.rotation.x = -sw;
        c.rig.leftArm.rotation.x = -sw * 0.45;
        c.rig.rightArm.rotation.x = sw * 0.45;
      } else {
        c.yaw = Math.atan2(dx, dz);
        c.rig.leftLeg.rotation.x = 0;
        c.rig.rightLeg.rotation.x = 0;
        if (!stalkingPlayer) {
          // Pick a gentle nearby patrol wander offset around its town zone
          c.patrolTarget.set(
            c.spec.patrol[0] + (Math.random() - 0.5) * 28,
            0,
            c.spec.patrol[1] + (Math.random() - 0.5) * 28
          );
        }
      }

      // Transform into Monster Form when close to player at night!
      const closeThreat = playerAlive && distToPlayer < 14.0;
      c.rig.setMonsterForm(closeThreat);
      if (closeThreat && !playerProtected) {
        c.rig.leftArm.rotation.x = -1.28;
        c.rig.rightArm.rotation.x = -1.28;
      }

      // Attack unprotected player caught in the dark!
      if (playerAlive && !playerProtected && distToPlayer < 1.7 && c.attackCooldown <= 0) {
        c.attackCooldown = 1.5;
        this._playShriek();
        controller.damagePlayer?.(34, `Killed by ${c.spec.name}`);
      }

      c.rig.root.position.set(c.x, c.y, c.z);
      c.rig.root.rotation.y = c.yaw;
    }
  }
}
