import * as THREE from 'three';
import { LANDMARKS } from '../data/townLayout.js';
import { getTerrainHeight } from './terrain.js';
import { triggerFromLoopEffect } from './fromLoop.js';
import {
  buildDetailedCharacterRig,
  buildEntityColliderGrid,
  getEntityFloorHeight,
  moveEntityWithCollisions,
} from './characterModels.js';

/**
 * All 12 Iconic Canonical FROM Series Night Creatures with GTA-style articulated rigs,
 * iconic eerie whisper lines, solid Bus/Building collision, 15-second staring hypnotism,
 * monster hunting HP/stagger, and the Turning Army mechanic (eaten humans join the monsters!).
 */
const CREATURE_ROSTER = [
  {
    name: 'Smiley',
    role: 'The Smiling Man',
    top: 0x3b3028, shirt: 0xd8d4c8, bottom: 0x2c2b29, hair: 0x2a2018, hat: null, tie: 0x5c2424,
    patrol: [-42, 68],
    whispers: [
      "I like this game… why don't you open the door?",
      "You look tired. Come outside and take a walk with me.",
      "Just take that little stone down… I won't hurt you.",
    ],
  },
  {
    name: 'Milkman',
    role: '1950s Milkman',
    top: 0xe2e2dc, shirt: 0x1e2022, bottom: 0xdadbd4, hair: 0x2c241d, hat: 'cap', tie: 0x181a1c,
    patrol: [10, 68],
    whispers: [
      "Special delivery… won't you open up?",
      "It's freezing out here, neighbor. Let me step inside.",
    ],
  },
  {
    name: 'Jasmine',
    role: 'Colony House Creature',
    top: 0xd6cdb8, shirt: 0xe6e0d2, bottom: 0x456078, hair: 0x3a261a, hat: null, skirt: true,
    patrol: [-44, -124],
    whispers: [
      "I'm so lonely out here… just open the window for a second.",
      "I didn't choose to be like this… please let me in.",
    ],
  },
  {
    name: 'Cowboy',
    role: 'Western Gunslinger',
    top: 0x5c3e26, shirt: 0x8f4030, bottom: 0x2c3c52, hair: 0x2e2218, hat: 'cowboy', tie: 0x992822,
    patrol: [52, 68],
    whispers: [
      "Come on out, partner. You can't hide in there forever.",
      "You think that door's gonna hold? Step outside.",
    ],
  },
  {
    name: 'Grandma',
    role: 'Window Knocking Elder',
    top: 0x76747a, shirt: 0xc8c2b8, bottom: 0x3d3b42, hair: 0xcfd1d2, hat: 'bun', skirt: true,
    patrol: [-72, 66],
    whispers: [
      "Sweetie… don't you recognize your grandma? Open the window.",
      "It's so dark out here, dear. Take the talisman down.",
    ],
  },
  {
    name: 'The Nurse',
    role: '1950s Ward Nurse',
    top: 0xe6e6e0, shirt: 0xb22822, bottom: 0xe0e0da, hair: 0x4a3424, hat: 'nurse', skirt: true,
    patrol: [86, -98],
    whispers: [
      "You're hurt… let me take care of you.",
      "Open the door, honey. Just a quick checkup.",
    ],
  },
  {
    name: 'The Waitress',
    role: 'Diner Waitress',
    top: 0xc99ca4, shirt: 0xeceae2, bottom: 0xc2929a, hair: 0x5a4228, hat: null, skirt: true,
    patrol: [-56, 78],
    whispers: [
      "Coffee's getting cold… step outside and talk to me.",
      "Why are you staring? Come on out here.",
    ],
  },
  {
    name: 'The Bride',
    role: 'Bloodied Wedding Dress',
    top: 0xe8e4d8, shirt: 0xf2eee4, bottom: 0xe2ded0, hair: 0x281e18, hat: 'veil', skirt: true,
    patrol: [-84, 34],
    whispers: [
      "Wait for me… don't leave me out in the dark.",
      "Look into my eyes… unlock the door.",
    ],
  },
  {
    name: 'The Mechanic',
    role: 'Grease-Stained Mechanic',
    top: 0x283442, shirt: 0x3a4654, bottom: 0x222c38, hair: 0x241d18, hat: 'cap',
    patrol: [80, 64],
    whispers: [
      "Your engine's dead, friend. Step out of the vehicle.",
      "I can fix your car… just open the door.",
    ],
  },
  {
    name: 'The Jock',
    role: 'Letterman Jacket',
    top: 0x6b2228, shirt: 0xdcd5c2, bottom: 0x2b3b4e, hair: 0x3b2c1e, hat: null,
    patrol: [-18, 56],
    whispers: [
      "Hey! You remember me from town, right? Let me in!",
      "Don't just sit in that bus staring… come out!",
    ],
  },
  {
    name: 'The Cheerleader',
    role: '1950s Cheerleader',
    top: 0x9c2828, shirt: 0xeae6dc, bottom: 0x8a2222, hair: 0x6b4e2e, hat: null, skirt: true,
    patrol: [22, -24],
    whispers: [
      "Play with us… it's so much more fun outside.",
      "Just pull that rock off the door…",
    ],
  },
  {
    name: 'Swing Coat Lady',
    role: 'Burgundy Swing Coat',
    top: 0x59262e, shirt: 0xc8bca8, bottom: 0x362426, hair: 0x33241c, hat: 'pillbox', skirt: true,
    patrol: [-22, 118],
    whispers: [
      "You've been staring at me for so long… come closer.",
      "Open the door. You know you want to.",
    ],
  },
];

export class MonsterManager {
  constructor(scene, caveInfo, talismans, colliders = [], floorZones = [], forestPortals = [], doorsList = []) {
    this.scene = scene;
    this.caveInfo = caveInfo;
    this.talismans = talismans;
    this.colliders = colliders;
    this._colliderGrid = buildEntityColliderGrid(colliders, 16);
    this._lastColliderCount = Array.isArray(colliders) ? colliders.length : 0;
    this.floorZones = floorZones;
    this.forestPortals = forestPortals;
    this.doorsList = doorsList;
    this.group = new THREE.Group();
    this.group.name = 'FromNightCreatures';
    this.scene.add(this.group);

    this.creatures = [];
    this._wasDark = false;
    this._whisperCooldown = 0;
    this._whisperHideTimer = 0;
    this.stareTimer = 0;
    this.staringCreature = null;
    this.killedCount = 0;
    this._lastPlayerPos = new THREE.Vector3();
    this._camDir = new THREE.Vector3();
    this._carWorldPos = new THREE.Vector3();
    this._shelters = [];
    this._allExteriorDoors = [];
    this._buildShelterRegistry();

    const sleepSpots = caveInfo?.sleepSpots || [];
    for (let i = 0; i < CREATURE_ROSTER.length; i++) {
      const spec = CREATURE_ROSTER[i];
      const spot = sleepSpots[i] || { x: -112 + (i - 6) * 2.5, y: 0, z: 170, yaw: Math.PI };
      this._spawnCreature(spec, spot, false);
    }
  }

  _spawnCreature(spec, spot, isTurned = false) {
    const rig = buildDetailedCharacterRig(spec, { isCreature: true });
    rig.root.position.set(spot.x, spot.y, spot.z);
    rig.root.rotation.y = spot.yaw ?? Math.PI;
    this.group.add(rig.root);

    const c = {
      spec,
      rig,
      sleepSpot: spot,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      yaw: spot.yaw ?? Math.PI,
      state: isTurned ? 'hunting' : 'sleeping',
      cycle: Math.random() * Math.PI * 2,
      attackCooldown: 0,
      carHitCooldown: 0,
      staggerTimer: 0,
      stunTimer: 0,
      hp: 100,
      maxHp: 100,
      dead: false,
      isTurned,
      awakeInCave: false,
      wakeTimer: 0,
      eatingNpc: null,
      stuckTimer: 0,
      slideSign: Math.random() < 0.5 ? 1 : -1,
      patrolTarget: new THREE.Vector3(
        spec.patrol ? spec.patrol[0] : spot.x,
        getTerrainHeight(spec.patrol ? spec.patrol[0] : spot.x, spec.patrol ? spec.patrol[1] : spot.z),
        spec.patrol ? spec.patrol[1] : spot.z
      ),
    };
    if (isTurned) rig.setMonsterForm(true);
    this.creatures.push(c);
    return c;
  }

  /**
   * Turns an eaten human (NPC or Player) into a permanent member of the Night Creature Army!
   */
  addTurnedVictim(name, originalSpec, x, y, z, yaw = 0) {
    const turnedName = name.startsWith('Turned ') ? name : `Turned ${name}`;
    const spec = {
      ...originalSpec,
      name: turnedName,
      role: 'Turned Creature',
      patrol: [x, z],
      whispers: [
        `It's me… ${name}… why didn't you save me?`,
        `Join us outside… it doesn't hurt anymore…`,
      ],
    };
    const sleepSpots = this.caveInfo?.sleepSpots || [];
    const baseSpot =
      sleepSpots[this.creatures.length % Math.max(1, sleepSpots.length)] || {
        x: -112,
        y: -5.2,
        z: 172,
        yaw: Math.PI,
      };
    const angleOff = (this.creatures.length % 6) * (Math.PI / 3);
    const spot = {
      x: baseSpot.x + Math.cos(angleOff) * 0.6,
      y: baseSpot.y,
      z: baseSpot.z + Math.sin(angleOff) * 0.6,
      yaw: yaw ?? baseSpot.yaw ?? Math.PI,
    };
    const c = this._spawnCreature(spec, spot, true);
    c.x = x;
    c.y = y;
    c.z = z;
    c.rig.root.position.set(x, y, z);
    triggerFromLoopEffect(`${name} was devoured — and has joined the Night Creature army!`);
    return c;
  }

  /**
   * Returns true if (x, y, z) is strictly inside the dark underground Monster Cave or Tunnels.
   * During daytime, creatures can NEVER cross outside this dark boundary into sunlight!
   */
  _isInsideDarkCave(x, y, z) {
    // Deep Underground Tunnel Network
    if (y <= -6.2) return true;
    // Main Underground Monster Cave (-112 ± 28, z >= 153.5, below surface)
    if (x >= -140 && x <= -84 && z >= 153.5) return true;
    return false;
  }

  /**
   * Wakes up sleeping cave creatures if a loud noise (gunshot, sprint, jump, horn) occurs nearby!
   */
  notifyNoise(x, y, z, radius = 24, source = 'Noise') {
    let wokeAny = false;
    for (let i = 0; i < this.creatures.length; i++) {
      const c = this.creatures[i];
      if (c.dead || c.state !== 'sleeping') continue;
      const d = Math.hypot(x - c.x, z - c.z);
      const dy = Math.abs(y - c.y);
      if (d <= radius && dy <= 7.5) {
        c.awakeInCave = true;
        c.wakeTimer = 16.0;
        c.rig.setMonsterForm(true);
        wokeAny = true;
      }
    }
    if (wokeAny) {
      this._playShriek(false);
      this._showWhisper('Cave Creatures', `Your ${source.toLowerCase()} echoed through the cave… they are awake!`);
    }
    return wokeAny;
  }

  /**
   * Used by the Bed Ambush system when a player sleeps in an UNSAFE (untalismaned) room at night.
   * Places a creature right beside the bed wearing its normal smiling human face, then morphs!
   */
  spawnBedAmbush(controller) {
    if (!controller) return null;
    const c = this.creatures.find((cr) => !cr.dead) || this.creatures[0];
    if (!c) return null;
    const fx = -Math.sin(controller.yaw);
    const fz = -Math.cos(controller.yaw);
    c.x = controller.pos.x + fx * 1.45;
    c.z = controller.pos.z + fz * 1.45;
    c.y = controller.logicalFootY ?? getTerrainHeight(c.x, c.z);
    c.yaw = Math.atan2(controller.pos.x - c.x, controller.pos.z - c.z);
    c.state = 'hunting';
    c.rig.setMonsterForm(false); // Starts as innocent human face!
    c.rig.root.position.set(c.x, c.y, c.z);
    c.rig.root.rotation.y = c.yaw;
    this._showWhisper(c.spec.name, "Shh… you forgot the Talisman. Sweet dreams…");
    return c;
  }

  /**
   * Deals weapon damage to a Night Creature.
   * Shooting a creature freezes/staggers it then slows it for 10 full seconds!
   */
  damageCreature(c, dmg) {
    if (!c || c.dead) return { hit: false, killed: false };
    c.hp = Math.max(0, c.hp - dmg);
    c.staggerTimer = 0.55;
    c.stunTimer = 10.0; // 10 seconds total: frozen 3.5s + heavily slowed 6.5s!
    if (c.eatingNpc?.npc) {
      c.eatingNpc.npc.beingEatenBy = null;
      c.eatingNpc = null;
    }
    c.rig.setMonsterForm(true);
    this._playShriek(false);
    if (c.hp <= 0) {
      c.dead = true;
      c.state = 'slain';
      c.staggerTimer = 0;
      c.stunTimer = 0;
      c.rig.root.rotation.x = -Math.PI * 0.48;
      c.rig.root.position.y = c.y + 0.14;
      this.killedCount += 1;
      triggerFromLoopEffect(`Slain ${c.spec.name}! (${this.killedCount} Night Creatures hunted)`);
      return { hit: true, killed: true, name: c.spec.name, hp: 0 };
    }
    return { hit: true, killed: false, name: c.spec.name, hp: c.hp, stunned: true };
  }

  _playShriek(isGrab = false) {
    const ctx = typeof window !== 'undefined' ? window.__FROM_WORLD__?.soundscape?.ctx : null;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(isGrab ? 780 : 640, now);
    o.frequency.exponentialRampToValueAtTime(isGrab ? 130 : 190, now + (isGrab ? 1.15 : 0.55));
    g.gain.setValueAtTime(isGrab ? 0.15 : 0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGrab ? 1.2 : 0.58));
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + (isGrab ? 1.25 : 0.6));

    if (isGrab) {
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'square';
      sub.frequency.setValueAtTime(115, now);
      sub.frequency.exponentialRampToValueAtTime(48, now + 1.3);
      sg.gain.setValueAtTime(0.11, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      sub.connect(sg);
      sg.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 1.4);
    }
  }

  _showWhisper(name, line) {
    if (typeof document === 'undefined') return;
    const box = document.getElementById('monster-whisper-box');
    const nameEl = document.getElementById('monster-whisper-name');
    const textEl = document.getElementById('monster-whisper-text');
    if (nameEl) nameEl.textContent = `${name} whispers…`;
    if (textEl) textEl.textContent = `"${line}"`;
    if (box) box.classList.remove('hidden');
    this._whisperHideTimer = 4.6;
  }

  _buildShelterRegistry() {
    const SHELTER_SPECS = {
      colony_house: { hx: 11.4, hz: 7.2, doors: ['colony_main_front_door', 'colony_roof_terrace_door', 'colony_rooftop_door'] },
      clinic: { hx: 14.2, hz: 9.2, doors: ['clinic_front_door'] },
      diner: {
        hx: 9.2,
        hz: 5.0,
        extraCheck: (lx, lz) => lx >= -8.8 && lx <= 4.6 && lz >= -9.8 && lz <= -4.4,
        doors: ['diner_front_door', 'diner_side_door', 'diner_back_exit'],
      },
      post_office: { hx: 7.4, hz: 5.2, doors: ['post_office_front_door'] },
      church: { hx: 5.0, hz: 7.6, doors: ['church_front_door'] },
      gas_station: { hx: 4.8, hz: 7.5, doors: ['bar_front_door'] },
      barn: { hx: 6.5, hz: 8.5, doors: ['barn_front_door_left', 'barn_front_door_right'] },
      bus: { hx: 1.7, hz: 7.0, doors: ['grand_rapids_bus_door'] },
      grey_house: { hx: 5.8, hz: 6.0, doors: ['grey_house_front', 'grey_house_back'] },
      blue_house: { hx: 5.8, hz: 6.0, doors: ['blue_house_front', 'blue_house_back'] },
      liu_house: { hx: 5.8, hz: 6.0, doors: ['liu_house_front', 'liu_house_back'] },
      sara_house: { hx: 5.8, hz: 6.0, doors: ['sara_house_front', 'sara_house_back'] },
      matthews_house: { hx: 5.8, hz: 6.0, doors: ['matthews_house_front', 'matthews_house_back'] },
    };

    const doorById = new Map();
    if (Array.isArray(this.doorsList)) {
      for (let i = 0; i < this.doorsList.length; i++) {
        const dr = this.doorsList[i];
        if (dr?.id) doorById.set(dr.id, dr);
      }
    }

    for (let i = 0; i < LANDMARKS.length; i++) {
      const lm = LANDMARKS[i];
      const spec = SHELTER_SPECS[lm.id];
      if (!spec) continue;
      const rotY = lm.rotY || 0;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);

      const contains = (wx, wz) => {
        const dx = wx - lm.x;
        const dz = wz - lm.z;
        const lx = dx * cosR - dz * sinR;
        const lz = dx * sinR + dz * cosR;
        if (Math.abs(lx) <= spec.hx && Math.abs(lz) <= spec.hz) return true;
        return spec.extraCheck ? spec.extraCheck(lx, lz) : false;
      };

      const shelter = {
        id: lm.id,
        cx: lm.x,
        cz: lm.z,
        radius: Math.hypot(spec.hx, spec.hz) + 4.5,
        contains,
        doors: [],
      };

      for (const did of spec.doors) {
        const dr = doorById.get(did);
        if (!dr?.worldPos) continue;
        // Pick cardinal outward/inward threshold points relative to building local axes
        const dx = dr.worldPos.x - lm.x;
        const dz = dr.worldPos.z - lm.z;
        const lx = dx * cosR - dz * sinR;
        const lz = dx * sinR + dz * cosR;
        const nxL = Math.abs(lx / Math.max(1, spec.hx)) >= Math.abs(lz / Math.max(1, spec.hz)) ? Math.sign(lx || 1) : 0;
        const nzL = nxL === 0 ? Math.sign(lz || 1) : 0;
        const outWx = dr.worldPos.x + (nxL * cosR + nzL * sinR) * 1.75;
        const outWz = dr.worldPos.z + (-nxL * sinR + nzL * cosR) * 1.75;
        const inWx = dr.worldPos.x - (nxL * cosR + nzL * sinR) * 1.95;
        const inWz = dr.worldPos.z - (-nxL * sinR + nzL * cosR) * 1.95;

        let stairApproach = null;
        if (did === 'colony_main_front_door') {
          stairApproach = { x: lm.x - 3.4, z: lm.z + 13.0 };
        } else if (did === 'clinic_front_door') {
          const stX = lm.x + (-1.5 * cosR + 12.2 * sinR);
          const stZ = lm.z + (-(-1.5) * sinR + 12.2 * cosR);
          stairApproach = { x: stX, z: stZ };
        }

        const entry = {
          id: did,
          door: dr,
          outPos: { x: outWx, z: outWz },
          inPos: { x: inWx, z: inWz },
          stairApproach,
        };
        shelter.doors.push(entry);
        this._allExteriorDoors.push(dr);
      }

      this._shelters.push(shelter);
    }
  }

  _findShelterContaining(x, z) {
    for (let i = 0; i < this._shelters.length; i++) {
      if (this._shelters[i].contains(x, z)) return this._shelters[i];
    }
    return null;
  }

  _hasOpenExteriorDoor(shelter, x, z) {
    if (shelter?.doors?.length) {
      for (let i = 0; i < shelter.doors.length; i++) {
        const dr = shelter.doors[i].door;
        if (dr && (dr.isOpen || (dr.openAmount ?? 0) > 0.35)) {
          return true;
        }
      }
      return false;
    }
    for (let i = 0; i < this._allExteriorDoors.length; i++) {
      const dr = this._allExteriorDoors[i];
      if (!dr?.worldPos) continue;
      if (Math.hypot(dr.worldPos.x - x, dr.worldPos.z - z) <= 18 && (dr.isOpen || (dr.openAmount ?? 0) > 0.35)) {
        return true;
      }
    }
    return false;
  }

  _isShelterProtected(shelter, x, z) {
    const qx = shelter ? shelter.cx : x;
    const qz = shelter ? shelter.cz : z;
    const hasTalisman =
      (this.talismans?.hasTalismanNear?.(x, z, 26) ?? false) ||
      (shelter ? (this.talismans?.hasTalismanNear?.(qx, qz, 26) ?? false) : false);
    if (!hasTalisman) return false;
    // FROM Rule: An open exterior door breaks the Talisman's seal even if the Talisman is hanging on the frame!
    if (this._hasOpenExteriorDoor(shelter, x, z)) return false;
    return true;
  }

  _isPointIndoors(x, z) {
    if (!this.floorZones || !this.floorZones.length) return false;
    for (let i = 0; i < this.floorZones.length; i++) {
      const f = this.floorZones[i];
      if (!f || f.isCave || f.isWater || typeof f.containsAndHeight !== 'function') continue;
      const res = f.containsAndHeight(x, z);
      if (res !== null && (!Array.isArray(res) || res.length > 0)) {
        return true;
      }
    }
    return false;
  }

  _isInsideProtectedZone(x, z) {
    if (!this._isPointIndoors(x, z)) return false;
    const shelter = this._findShelterContaining(x, z);
    return this._isShelterProtected(shelter, x, z);
  }

  _isNpcProtected(npc) {
    if (!npc || npc.dead) return true;
    if (!this._isPointIndoors(npc.x, npc.z)) return false;
    const shelter = this._findShelterContaining(npc.x, npc.z);
    return this._isShelterProtected(shelter, npc.x, npc.z);
  }

  _tryBreachUnprotectedDoor(x, z) {
    if (!Array.isArray(this.doorsList)) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let waiting = false;
    for (let i = 0; i < this.doorsList.length; i++) {
      const dr = this.doorsList[i];
      if (
        !dr ||
        !dr.worldPos ||
        typeof dr.isOpen !== 'boolean' ||
        dr.isVehicleSeat ||
        dr.isSeat ||
        dr.isBed ||
        dr.isNpc ||
        dr.isPortal ||
        dr.isWeapon ||
        dr.isCorpse ||
        dr.isCurtain ||
        dr.isLightSwitch ||
        dr.isTalisman
      ) {
        continue;
      }
      if (
        /seat|chair|stool|booth|table|bed|cot|bunk|light|switch|radio|drawer|cabinet|dresser|desk|chest|curtain|portal|talisman|ammo|rifle|shotgun|pistol|revolver|body|grave/i.test(
          dr.label || ''
        )
      ) {
        continue;
      }
      if (Math.hypot(dr.worldPos.x - x, dr.worldPos.z - z) < 2.45) {
        if (dr.isOpen && (dr.openAmount ?? 1) >= 0.45) {
          // Door is already open — walk right in!
          continue;
        }
        // Monsters can NEVER open a door shielded by a Talisman!
        if (this.talismans?.hasTalismanNear?.(dr.worldPos.x, dr.worldPos.z, 18)) {
          continue;
        }
        if (!dr.isOpen && now - (dr._aiLastToggleAt ?? -Infinity) >= 1800) {
          dr.toggle?.();
          dr._aiLastToggleAt = now;
        }
        if ((dr.openAmount ?? 1) < 0.48) waiting = true;
      }
    }
    return waiting;
  }

  _isPlayerProtected(controller) {
    if (!controller || controller.mode !== 'walk') return true;
    // Seated inside ANY car that has a Talisman hanging from its rearview mirror!
    // Check car talisman BEFORE _isIndoors so parking on a porch/deck never falsely fails!
    if (controller.seatedVehicle?.vehicleGroup) {
      const vg = controller.seatedVehicle.vehicleGroup;
      let hasTalisman = Boolean(vg.userData?.hasCarTalisman);
      if (!hasTalisman) {
        vg.traverse((o) => {
          if (o.visible && o.userData?.isTalisman) hasTalisman = true;
        });
      }
      if (hasTalisman) {
        const pivots = vg.userData?.vehicleDoorPivots;
        let carDoorOpen = false;
        if (pivots) {
          for (const k in pivots) {
            if ((pivots[k]?.openAmount ?? 0) > 0.35) {
              carDoorOpen = true;
              break;
            }
          }
        }
        if (!carDoorOpen) return true;
      }
    }
    // Inside any building or Bus with a Talisman AND closed exterior doors
    if (controller._isIndoors?.(controller.pos.x, controller.pos.z)) {
      const shelter = this._findShelterContaining(controller.pos.x, controller.pos.z);
      return this._isShelterProtected(shelter, controller.pos.x, controller.pos.z);
    }
    return false;
  }

  getDevRoster() {
    return this.creatures.map((c) => ({
      name: c.spec.name,
      role: c.spec.role || 'Night Creature',
      kind: 'Monster',
      x: c.x,
      y: c.y,
      z: c.z,
      status: c.dead
        ? 'Slain'
        : c.state === 'sleeping'
        ? c.awakeInCave
          ? 'Awake in Cave!'
          : 'Cave Sleep'
        : `Hunting (${Math.round(c.hp)} HP)`,
    }));
  }

  update(dt, timeMode, controller, npcs = null, corpses = null) {
    const safeDt = Math.min(0.05, dt);
    // Strict FROM Rule: Monsters ONLY come out in total DARKNESS (Night)! Never in Daylight/Mist/Dusk!
    const isDark = timeMode === 'night';

    if (this._whisperCooldown > 0) this._whisperCooldown -= safeDt;
    if (this._whisperHideTimer > 0) {
      this._whisperHideTimer -= safeDt;
      if (this._whisperHideTimer <= 0 && typeof document !== 'undefined') {
        document.getElementById('monster-whisper-box')?.classList.add('hidden');
      }
    }

    // Announce Dusk/Night emergence & Dawn retreat!
    if (isDark && !this._wasDark) {
      this._wasDark = true;
      triggerFromLoopEffect('Darkness falls… The Creatures have left the caves.');
      for (let i = 0; i < this.creatures.length; i++) {
        const c = this.creatures[i];
        c.dead = false;
        c.hp = c.maxHp;
        c.staggerTimer = 0;
        c.stunTimer = 0;
        c.rig.root.rotation.x = 0;
        c.rig.torso.rotation.x = 0;
        c.state = 'hunting';
        if (this.forestPortals?.length && i < 8 && !c.isTurned) {
          // Emerge from the 4 Hidden Forest Cave Portals all around town!
          const p = this.forestPortals[i % this.forestPortals.length];
          c.x = p.x + ((i % 2) * 2 - 1) * 2.2;
          c.z = p.z + (i < 4 ? 2.4 : -2.4);
          c.y = getTerrainHeight(c.x, c.z);
        } else if (i < 6 && this.caveInfo?.caveExitWorld && !c.isTurned) {
          const ex = this.caveInfo.caveExitWorld;
          c.x = ex.x + (i - 2.5) * 3.2;
          c.z = ex.z - (i % 3) * 4.5;
          c.y = getTerrainHeight(c.x, c.z);
        } else {
          c.x = c.patrolTarget.x;
          c.z = c.patrolTarget.z;
          c.y = getTerrainHeight(c.x, c.z);
        }
        c.rig.root.position.set(c.x, c.y, c.z);
      }
    } else if (!isDark && this._wasDark) {
      this._wasDark = false;
      this.stareTimer = 0;
      this.staringCreature = null;
      triggerFromLoopEffect('Daybreak… All Creatures have retreated deep into the dark caves to sleep.');
      for (let i = 0; i < this.creatures.length; i++) {
        const c = this.creatures[i];
        if (c.eatingNpc?.npc) {
          c.eatingNpc.npc.beingEatenBy = null;
          c.eatingNpc = null;
        }
        c.dead = false;
        c.hp = c.maxHp;
        c.staggerTimer = 0;
        c.stunTimer = 0;
        c.attackCooldown = 0;
        c.carHitCooldown = 0;
        c.state = 'sleeping';
        c.awakeInCave = false;
        c.wakeTimer = 0;
        c.x = c.sleepSpot.x;
        c.y = c.sleepSpot.y;
        c.z = c.sleepSpot.z;
        c.yaw = c.sleepSpot.yaw ?? Math.PI;
        c.rig.root.position.set(c.x, c.y, c.z);
        c.rig.root.rotation.set(0, c.yaw, 0);
        c.rig.torso.rotation.x = 0;
        c.rig.head.rotation.set(0, 0, 0);
        c.rig.leftLeg.rotation.x = 0;
        c.rig.rightLeg.rotation.x = 0;
        c.rig.leftArm.rotation.set(0, 0, 0);
        c.rig.rightArm.rotation.set(0, 0, 0);
        if (c.rig.monsterMaw) c.rig.monsterMaw.scale.y = 1;
        c.rig.setMonsterForm(false);
      }
    }

    const playerPos = controller?.pos;
    const playerFootY = controller?.logicalFootY ?? 0;
    const playerProtected = this._isPlayerProtected(controller);
    const playerAlive = !!(controller && !controller.isDead && controller.mode === 'walk');
    const activeCarVg = controller?.seatedVehicle?.vehicleGroup;
    const activeDriver = controller?.seatedVehicle?.vehicleDriver;
    const playerInProtectedCar = !!(playerAlive && playerProtected && activeCarVg);
    let pCarX = 0;
    let pCarZ = 0;
    if (activeCarVg) {
      if (activeDriver?.state) {
        pCarX = activeDriver.state.x;
        pCarZ = activeDriver.state.z;
      } else {
        activeCarVg.updateWorldMatrix(true, false);
        activeCarVg.getWorldPosition(this._carWorldPos);
        pCarX = this._carWorldPos.x;
        pCarZ = this._carWorldPos.z;
      }
    }

    // Detect player movement noise inside the dark cave during daytime (sprinting or jumping wakes sleeping creatures!)
    if (!isDark && playerAlive && playerPos && this._isInsideDarkCave(playerPos.x, playerFootY, playerPos.z)) {
      if (controller.isSprinting) {
        this.notifyNoise(playerPos.x, playerFootY, playerPos.z, 18, 'Sprinting footsteps');
      } else if (!controller.grounded) {
        this.notifyNoise(playerPos.x, playerFootY, playerPos.z, 16, 'Jumping');
      }
    }

    // Detect if player is standing still & staring at a creature at night (15s -> Hypnotism!)
    let playerMovedDist = 0;
    if (playerPos) {
      playerMovedDist = Math.hypot(playerPos.x - this._lastPlayerPos.x, playerPos.z - this._lastPlayerPos.z);
      this._lastPlayerPos.copy(playerPos);
    }
    let currentlyStaredAt = null;
    if (controller?.camera) {
      controller.camera.getWorldDirection(this._camDir);
    }

    for (let i = 0; i < this.creatures.length; i++) {
      const c = this.creatures[i];
      if (c.dead) continue;

      // Solid player-vs-creature soft separation (works even when creature is stunned/sleeping!)
      if (
        playerAlive &&
        !controller.seatedVehicle &&
        !controller.horrorGrab &&
        playerPos &&
        Math.abs(playerFootY - c.y) < 1.35
      ) {
        const pdx = playerPos.x - c.x;
        const pdz = playerPos.z - c.z;
        const pd = Math.hypot(pdx, pdz);
        if (pd < 0.72) {
          const nx = pd > 0.001 ? pdx / pd : 1;
          const nz = pd > 0.001 ? pdz / pd : 0;
          const px = c.x + nx * 0.72;
          const pz = c.z + nz * 0.72;
          if (!controller._pointHitsCollider?.(px, pz, playerFootY, 0.24)) {
            playerPos.x = px;
            playerPos.z = pz;
          }
        }
      }
      if (c.attackCooldown > 0) c.attackCooldown = Math.max(0, c.attackCooldown - safeDt);
      if (c.carHitCooldown > 0) c.carHitCooldown = Math.max(0, c.carHitCooldown - safeDt);

      // Solid Moving-Car & Protected-Car Talisman Barrier Physics against Monsters
      if (activeCarVg && isDark) {
        const carWx = pCarX;
        const carWz = pCarZ;
        const cdx = c.x - carWx;
        const cdz = c.z - carWz;
        const cd = Math.hypot(cdx, cdz) || 0.01;
        const blockDist = playerInProtectedCar ? 3.65 : 2.55;
        if (cd < blockDist) {
          const nx = cdx / cd;
          const nz = cdz / cd;
          const carSpd = activeDriver ? Math.abs(activeDriver.state?.speed || 0) : 0;
          if (carSpd >= 3.8 && c.carHitCooldown <= 0) {
            c.carHitCooldown = 0.85;
            // Solid vehicle ramming impact: slow/jolt car, knock monster flying back & deal heavy damage!
            if (activeDriver?.state) activeDriver.state.speed *= 0.55;
            c.x = carWx + nx * 4.4;
            c.z = carWz + nz * 4.4;
            c.y = getTerrainHeight(c.x, c.z);
            this.damageCreature(c, 48);
          } else {
            // Solid Talisman barrier / hull bump: keep creature cleanly outside car hull!
            const pushDist = playerInProtectedCar ? 3.75 : 2.65;
            c.x = carWx + nx * pushDist;
            c.z = carWz + nz * pushDist;
            c.y = getTerrainHeight(c.x, c.z);
          }
          c.rig.root.position.set(c.x, c.y, c.z);
          if (c.dead) continue;

      // Solid player-vs-creature soft separation (works even when creature is stunned/sleeping!)
      if (
        playerAlive &&
        !controller.seatedVehicle &&
        !controller.horrorGrab &&
        playerPos &&
        Math.abs(playerFootY - c.y) < 1.35
      ) {
        const pdx = playerPos.x - c.x;
        const pdz = playerPos.z - c.z;
        const pd = Math.hypot(pdx, pdz);
        if (pd < 0.72) {
          const nx = pd > 0.001 ? pdx / pd : 1;
          const nz = pd > 0.001 ? pdz / pd : 0;
          const px = c.x + nx * 0.72;
          const pz = c.z + nz * 0.72;
          if (!controller._pointHitsCollider?.(px, pz, playerFootY, 0.24)) {
            playerPos.x = px;
            playerPos.z = pz;
          }
        }
      }
        }
      }
      if (c.staggerTimer > 0) {
        c.staggerTimer = Math.max(0, c.staggerTimer - safeDt);
        c.rig.torso.rotation.x = -0.38 * (c.staggerTimer / 0.55);
        continue;
      } else {
        c.rig.torso.rotation.x = 0;
      }

      // 10-Second Bullet Freeze / Heavy Slow Effect!
      let stunSpeedMult = 1.0;
      if (c.stunTimer > 0) {
        c.stunTimer = Math.max(0, c.stunTimer - safeDt);
        if (c.stunTimer > 6.5) {
          // First 3.5 seconds: COMPLETELY FROZEN / reeling in place!
          c.rig.torso.rotation.x = -0.18 + Math.sin(c.stunTimer * 18) * 0.06;
          c.rig.leftArm.rotation.x = -0.85;
          c.rig.rightArm.rotation.x = -0.85;
          c.rig.leftLeg.rotation.x = 0;
          c.rig.rightLeg.rotation.x = 0;
          continue;
        } else {
          // Remaining 6.5 seconds: crippled slow shambling (30% speed)!
          stunSpeedMult = 0.3;
        }
      }

      const distToPlayer = playerPos ? Math.hypot(playerPos.x - c.x, playerPos.z - c.z) : 999;

      // Active Horror Grab & Eating Sequence
      if (controller?.horrorGrab && controller.horrorGrab.creature === c) {
        const grabT = controller.horrorGrab.elapsed || 0;
        // If Bed Ambush, start with smiling human face for 0.65s then SNAP into horrifying FROM Monster face!
        const morphNow = !controller.horrorGrab.humanReveal || grabT >= 0.65;
        c.rig.setMonsterForm(morphNow);
        const biteWave = Math.sin(grabT * 18);
        const lungeZ = morphNow ? Math.max(0, Math.sin(grabT * 9)) * 0.22 : 0;
        const dirX = Math.sin(c.yaw);
        const dirZ = Math.cos(c.yaw);
        c.x = playerPos.x - dirX * (0.86 - lungeZ);
        c.z = playerPos.z - dirZ * (0.86 - lungeZ);
        c.y = controller.logicalFootY ?? getTerrainHeight(c.x, c.z);
        c.yaw = Math.atan2(playerPos.x - c.x, playerPos.z - c.z);

        c.rig.root.position.set(c.x, c.y, c.z);
        c.rig.root.rotation.y = c.yaw;
        c.rig.head.rotation.x = morphNow ? 0.22 + biteWave * 0.28 : -0.05;
        c.rig.head.rotation.z = Math.cos(grabT * 13) * (morphNow ? 0.14 : 0.06);
        if (c.rig.monsterMaw) c.rig.monsterMaw.scale.y = 0.85 + Math.abs(biteWave) * 0.65;
        c.rig.leftArm.rotation.x = morphNow ? -1.65 + Math.sin(grabT * 14) * 0.42 : -0.8;
        c.rig.rightArm.rotation.x = morphNow ? -1.65 - Math.sin(grabT * 14) * 0.42 : -0.8;
        c.rig.leftArm.rotation.z = 0.28;
        c.rig.rightArm.rotation.z = -0.28;
        c.rig.leftLeg.rotation.x = 0;
        c.rig.rightLeg.rotation.x = 0;
        continue;
      } else {
        c.rig.head.rotation.set(0, 0, 0);
        c.rig.leftArm.rotation.z = 0;
        c.rig.rightArm.rotation.z = 0;
        if (c.rig.monsterMaw) c.rig.monsterMaw.scale.y = 1;
      }

      if (!isDark) {
        // DAY / MIST / DUSK: All creatures hide deep in the dark caves & sleep until a NOISE wakes them up!
        // Even if woken by noise, they STAY STRICTLY INSIDE THE DARK CAVE and NEVER step out into daylight!
        const bumpedWhileSleeping =
          playerAlive &&
          distToPlayer < 2.4 &&
          Math.abs(playerFootY - c.y) < 2.2 &&
          this._isInsideDarkCave(playerPos.x, playerFootY, playerPos.z);

        if (bumpedWhileSleeping && !c.awakeInCave) {
          c.awakeInCave = true;
          c.wakeTimer = 16.0;
          this._playShriek(false);
          this._showWhisper(c.spec.name, "You woke me up in the dark…");
        }

        if (c.awakeInCave) {
          c.wakeTimer -= safeDt;
          const playerInCave = playerAlive && this._isInsideDarkCave(playerPos.x, playerFootY, playerPos.z);
          c.rig.setMonsterForm(true);

          if (playerInCave && distToPlayer < 32) {
            // Stalk the intruder ONLY inside the dark cave!
            const dx = playerPos.x - c.x;
            const dz = playerPos.z - c.z;
            const d = Math.hypot(dx, dz) || 1;
            c.yaw = Math.atan2(dx, dz);
            if (d > 1.35) {
              const step = 2.65 * safeDt;
              const nx = c.x + (dx / d) * step;
              const nz = c.z + (dz / d) * step;
              // HARD DAYLIGHT BARRIER: Refuse to step outside the dark cave!
              if (this._isInsideDarkCave(nx, c.y, nz)) {
                const resolved = moveEntityWithCollisions(c.x, c.z, nx, nz, c.y, 0.45, this.colliders);
                if (this._isInsideDarkCave(resolved.x, c.y, resolved.z)) {
                  c.x = resolved.x;
                  c.z = resolved.z;
                }
              }
              c.cycle += safeDt * 5.0;
              const sw = Math.sin(c.cycle) * 0.45;
              c.rig.leftLeg.rotation.x = sw;
              c.rig.rightLeg.rotation.x = -sw;
              c.rig.leftArm.rotation.x = -1.25;
              c.rig.rightArm.rotation.x = -1.25;
            }
            if (!playerProtected && d < 1.85 && c.attackCooldown <= 0 && !controller.horrorGrab) {
              c.attackCooldown = 3.2;
              this._playShriek(true);
              controller.startHorrorGrab?.(c, 58, 2.2);
            }
          } else {
            // Player escaped into the daylight -> creature STOPS in the dark shadows & retreats to sleep!
            c.rig.leftArm.rotation.x = -0.9;
            c.rig.rightArm.rotation.x = -0.9;
            if (c.wakeTimer <= 0) {
              const dx = c.sleepSpot.x - c.x;
              const dz = c.sleepSpot.z - c.z;
              const d = Math.hypot(dx, dz);
              if (d > 0.6) {
                const step = Math.min(d, 2.2 * safeDt);
                c.x += (dx / d) * step;
                c.z += (dz / d) * step;
                c.yaw = Math.atan2(dx, dz);
                c.cycle += safeDt * 4.0;
                const sw = Math.sin(c.cycle) * 0.4;
                c.rig.leftLeg.rotation.x = sw;
                c.rig.rightLeg.rotation.x = -sw;
              } else {
                c.awakeInCave = false;
                c.rig.setMonsterForm(false);
              }
            }
          }
          c.rig.root.position.set(c.x, c.y, c.z);
          c.rig.root.rotation.y = c.yaw;
          continue;
        }

        // Deep motionless sleep in cave alcove
        c.x = c.sleepSpot.x;
        c.y = c.sleepSpot.y;
        c.z = c.sleepSpot.z;
        c.yaw = c.sleepSpot.yaw;
        c.rig.root.position.set(c.x, c.y, c.z);
        c.rig.root.rotation.y = c.yaw;
        c.rig.setMonsterForm(false);
        c.rig.leftLeg.rotation.x = 0;
        c.rig.rightLeg.rotation.x = 0;
        c.rig.leftArm.rotation.x = 0;
        c.rig.rightArm.rotation.x = 0;
        continue;
      }

      // Active Monster-Eating-NPC Sequence (visible feeding before Turn / Body Drop / Display!)
      if (c.eatingNpc) {
        const eat = c.eatingNpc;
        const victim = eat.npc;
        if (!victim || victim.dead) {
          c.eatingNpc = null;
        } else {
          eat.elapsed += safeDt;
          eat.timer -= safeDt;
          c.rig.setMonsterForm(true);
          c.yaw = Math.atan2(victim.x - c.x, victim.z - c.z);
          const dirX = Math.sin(c.yaw);
          const dirZ = Math.cos(c.yaw);
          c.x = victim.x - dirX * 0.85;
          c.z = victim.z - dirZ * 0.85;
          c.y = victim.y;
          const biteWave = Math.sin(eat.elapsed * 18);
          c.rig.root.position.set(c.x, c.y, c.z);
          c.rig.root.rotation.y = c.yaw;
          c.rig.head.rotation.x = 0.24 + biteWave * 0.26;
          if (c.rig.monsterMaw) c.rig.monsterMaw.scale.y = 0.9 + Math.abs(biteWave) * 0.65;
          c.rig.leftArm.rotation.x = -1.6 + Math.sin(eat.elapsed * 14) * 0.4;
          c.rig.rightArm.rotation.x = -1.6 - Math.sin(eat.elapsed * 14) * 0.4;
          c.rig.leftLeg.rotation.x = 0;
          c.rig.rightLeg.rotation.x = 0;

          if (eat.timer <= 0) {
            victim.beingEatenBy = null;
            c.eatingNpc = null;
            c.attackCooldown = 3.2;
            const moodRoll = Math.random();
            const mood = moodRoll < 0.34 ? 'turn' : moodRoll < 0.67 ? 'leave_body' : 'display_body';
            npcs?.handleMonsterKill?.(victim, this, corpses, mood, c.spec.name);
          }
          continue;
        }
      }

      // NIGHT: Actively hunt closest unprotected human NPC OR player!
      let tx = c.patrolTarget.x;
      let tz = c.patrolTarget.z;
      let stalkingPlayer = false;
      let targetNpc = null;

      // Hunt any vulnerable human NPC outdoors OR inside an unprotected (no-talisman) house!
      let bestNpcDist = 135;
      if (npcs?.npcs?.length) {
        for (let k = 0; k < npcs.npcs.length; k++) {
          const n = npcs.npcs[k];
          if (n.dead || n.beingEatenBy || this._isNpcProtected(n)) continue;
          const nd = Math.hypot(n.x - c.x, n.z - c.z);
          if (nd < bestNpcDist) {
            bestNpcDist = nd;
            targetNpc = n;
          }
        }
      }

      if (targetNpc && (!playerAlive || playerProtected || bestNpcDist < distToPlayer + 14)) {
        tx = targetNpc.x;
        tz = targetNpc.z;
      } else if (playerAlive && distToPlayer < 68) {
        targetNpc = null;
        stalkingPlayer = true;
        tx = playerPos.x;
        tz = playerPos.z;
      }

      let moveTx = tx;
      let moveTz = tz;
      const inProtectedCar = !!(stalkingPlayer && playerInProtectedCar);

      // Door-Memory Pursuit: when hunting targets packed inside an unsealed (no Talisman OR open door) shelter,
      // monsters remember that shelter's doors and route through the exterior doorway instead of ramming outer walls!
      const targetShelter =
        !inProtectedCar && (!stalkingPlayer || !playerProtected) && (targetNpc || stalkingPlayer)
          ? this._findShelterContaining(tx, tz)
          : null;

      if (
        targetShelter &&
        targetShelter.doors.length > 0 &&
        !this._isShelterProtected(targetShelter, tx, tz) &&
        !targetShelter.contains(c.x, c.z)
      ) {
        let chosen =
          c.navShelterId === targetShelter.id && c.navDoor
            ? targetShelter.doors.find((d) => d.id === c.navDoor.id) || null
            : null;
        const anyOpenDoor = targetShelter.doors.find(
          (d) => d.door.isOpen || (d.door.openAmount ?? 0) > 0.35
        );
        if (anyOpenDoor && (!chosen || (!chosen.door.isOpen && (chosen.door.openAmount ?? 0) <= 0.35))) {
          chosen = anyOpenDoor;
        }
        if (!chosen) {
          let bestDoorDist = Infinity;
          for (let di = 0; di < targetShelter.doors.length; di++) {
            const cand = targetShelter.doors[di];
            const dd = Math.hypot(cand.door.worldPos.x - c.x, cand.door.worldPos.z - c.z);
            if (dd < bestDoorDist) {
              bestDoorDist = dd;
              chosen = cand;
            }
          }
        }
        if (chosen) {
          c.navShelterId = targetShelter.id;
          c.navDoor = chosen;
          const dwPos = chosen.door.worldPos;
          const distDoor = Math.hypot(dwPos.x - c.x, dwPos.z - c.z);
          if (chosen.stairApproach && distDoor > 3.6 && Math.hypot(chosen.stairApproach.x - c.x, chosen.stairApproach.z - c.z) > 1.8) {
            const distStairToDoor = Math.hypot(chosen.stairApproach.x - dwPos.x, chosen.stairApproach.z - dwPos.z);
            if (Math.hypot(chosen.outPos.x - c.x, chosen.outPos.z - c.z) > distStairToDoor * 0.75) {
              moveTx = chosen.stairApproach.x;
              moveTz = chosen.stairApproach.z;
            } else {
              moveTx = chosen.outPos.x;
              moveTz = chosen.outPos.z;
            }
          } else if (distDoor > 1.95) {
            moveTx = chosen.outPos.x;
            moveTz = chosen.outPos.z;
          } else {
            moveTx = chosen.inPos.x;
            moveTz = chosen.inPos.z;
          }
        }
      } else {
        c.navShelterId = null;
        c.navDoor = null;
      }

      const dx = moveTx - c.x;
      const dz = moveTz - c.z;
      const d = Math.hypot(dx, dz);
      const goalDist = Math.hypot(tx - c.x, tz - c.z);
      const stopDist = inProtectedCar ? 3.85 : stalkingPlayer && playerProtected ? 5.2 : 1.35;
      const moveSpeed = (stalkingPlayer || targetNpc ? 2.9 : 1.85) * stunSpeedMult;

      if (goalDist > stopDist && d > 0.12) {
        const dirX = dx / (d || 1);
        const dirZ = dz / (d || 1);
        const step = moveSpeed * safeDt;
        const nextX = c.x + dirX * step;
        const nextZ = c.z + dirZ * step;

        // If chasing a target inside an UNPROTECTED building, open unlocked doors!
        const waitingDoor = !inProtectedCar && this._tryBreachUnprotectedDoor(c.x, c.z);

        // Solid Bus, Building & Protected Car hull collision + never cross into Talisman-protected indoor zones!
        const hitsProtectedCar =
          playerInProtectedCar &&
          Math.hypot(nextX - pCarX, nextZ - pCarZ) < 3.55;

        const colLen = Array.isArray(this.colliders) ? this.colliders.length : 0;
        if (colLen !== this._lastColliderCount) {
          this._lastColliderCount = colLen;
          this._colliderGrid = buildEntityColliderGrid(this.colliders, 16);
        }
        const mGrid = this._colliderGrid;
        if (!waitingDoor && !hitsProtectedCar && !this._isInsideProtectedZone(nextX, nextZ)) {
          const resolved = moveEntityWithCollisions(c.x, c.z, nextX, nextZ, c.y, 0.45, mGrid);
          const moved = Math.hypot(resolved.x - c.x, resolved.z - c.z);
          if (!this._isInsideProtectedZone(resolved.x, resolved.z)) {
            if (resolved.hit && moved < step * 0.35) {
              c.stuckTimer += safeDt;
              if (c.stuckTimer > 0.8) {
                c.slideSign *= -1;
                c.stuckTimer = 0;
              }
              const perpX = -dirZ * c.slideSign;
              const perpZ = dirX * c.slideSign;
              const slide = moveEntityWithCollisions(
                resolved.x,
                resolved.z,
                resolved.x + (perpX * 0.85 + dirX * 0.25) * step,
                resolved.z + (perpZ * 0.85 + dirZ * 0.25) * step,
                c.y,
                0.45,
                mGrid
              );
              if (!this._isInsideProtectedZone(slide.x, slide.z)) {
                c.x = slide.x;
                c.z = slide.z;
              }
            } else {
              c.stuckTimer = Math.max(0, c.stuckTimer - safeDt * 0.5);
              c.x = resolved.x;
              c.z = resolved.z;
            }
          }
        }
        c.y = getEntityFloorHeight(c.x, c.z, c.y, this.floorZones, getTerrainHeight);
        c.yaw = Math.atan2(dx, dz);
        c.cycle += safeDt * (stalkingPlayer || targetNpc ? 5.2 : 3.6);
        const sw = Math.sin(c.cycle) * 0.48;
        c.rig.leftLeg.rotation.x = sw;
        c.rig.rightLeg.rotation.x = -sw;
        c.rig.leftArm.rotation.x = -sw * 0.45;
        c.rig.rightArm.rotation.x = sw * 0.45;
      } else {
        c.yaw = Math.atan2(dx, dz);
        c.rig.leftLeg.rotation.x = 0;
        c.rig.rightLeg.rotation.x = 0;

        if (stalkingPlayer && playerProtected) {
          // Staring eerie animation outside windows / bus: head tilt + slow beckoning wave + iconic whisper!
          c.cycle += safeDt * 2.4;
          c.rig.head.rotation.z = Math.sin(c.cycle * 0.7) * 0.22;
          c.rig.rightArm.rotation.x = -1.15 + Math.sin(c.cycle * 1.6) * 0.25;
          c.rig.leftArm.rotation.x = -0.15;
          if (this._whisperCooldown <= 0 && c.spec.whispers?.length) {
            this._whisperCooldown = 7.5;
            const line = c.spec.whispers[Math.floor(Math.random() * c.spec.whispers.length)];
            this._showWhisper(c.spec.name, line);
          }
        } else if (!stalkingPlayer && !targetNpc) {
          c.patrolTarget.set(
            c.spec.patrol[0] + (Math.random() - 0.5) * 28,
            0,
            c.spec.patrol[1] + (Math.random() - 0.5) * 28
          );
        }
      }

      // Check if player is staring directly at this creature (for 15s Hypnotism; disabled inside Talisman-protected car!)
      if (playerAlive && !playerInProtectedCar && distToPlayer < 22 && !controller.hypnotized && !controller.horrorGrab) {
        const toMx = (c.x - playerPos.x) / Math.max(0.01, distToPlayer);
        const toMz = (c.z - playerPos.z) / Math.max(0.01, distToPlayer);
        const dot = toMx * this._camDir.x + toMz * this._camDir.z;
        if (dot > 0.58) {
          currentlyStaredAt = c;
          // Creature locks eyes right back at you with eerie head tilt
          c.yaw = Math.atan2(playerPos.x - c.x, playerPos.z - c.z);
          c.rig.head.rotation.z = 0.2;
        }
      }

      // Monster Form when close & attacking unprotected target (stays smiling human when trying to lure through glass!)
      const closeThreat = playerAlive && !playerProtected && distToPlayer < 12.0;
      c.rig.setMonsterForm(closeThreat || (targetNpc && goalDist < 6.0));
      if (closeThreat) {
        c.rig.leftArm.rotation.x = -1.28;
        c.rig.rightArm.rotation.x = -1.28;
      }

      // Catch unprotected human NPC -> start visible 1.6s eating sequence before Turn / Body Drop / Display!
      if (targetNpc && goalDist < 1.9 && c.attackCooldown <= 0 && !this._isNpcProtected(targetNpc) && !targetNpc.beingEatenBy) {
        this._playShriek(true);
        c.eatingNpc = { npc: targetNpc, timer: 1.6, elapsed: 0 };
        targetNpc.beingEatenBy = c;
        targetNpc.state = 'BEING DEVOURED!';
        c.rig.setMonsterForm(true);
        if (distToPlayer < 60) {
          this._showWhisper(c.spec.name, `Look what I caught… ${targetNpc.spec.name} shouldn't be out in the dark…`);
        }
      }

      // Catch unprotected player in the dark -> Horror Grab & Eating!
      if (playerAlive && !playerProtected && distToPlayer < 1.85 && c.attackCooldown <= 0 && !controller.horrorGrab) {
        c.attackCooldown = 3.4;
        this._playShriek(true);
        controller.startHorrorGrab?.(c, 62, 2.2);
      }

      c.rig.root.position.set(c.x, c.y, c.z);
      c.rig.root.rotation.y = c.yaw;
    }

    // 15-Second Staring Hypnotism Logic
    if (playerInProtectedCar) {
      this.stareTimer = 0;
      this.staringCreature = null;
    } else if (currentlyStaredAt && playerMovedDist < 0.08 && !controller.hypnotized && !controller.horrorGrab) {
      this.stareTimer += safeDt;
      this.staringCreature = currentlyStaredAt;
      if (this.stareTimer >= 8.0 && this.stareTimer < 8.1) {
        this._showWhisper(
          currentlyStaredAt.spec.name,
          "Don't look away… keep watching me… open the door…"
        );
      }
      if (this.stareTimer >= 15.0) {
        this.stareTimer = 0;
        controller.startHypnotism?.(currentlyStaredAt);
      }
    } else {
      this.stareTimer = Math.max(0, this.stareTimer - safeDt * 2.5);
    }
  }
}
