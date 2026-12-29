import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';
import {
  buildDetailedCharacterRig,
  buildEntityColliderGrid,
  getEntityFloorHeight,
  isPointBlockedByColliders,
  moveEntityWithCollisions,
} from './characterModels.js';
import { triggerFromLoopEffect } from './fromLoop.js';

/**
 * Verified canonical shelter entry paths (porch stairs -> front door -> interior)
 * and clean interior standing spots away from walls, furniture, and weapon spawns.
 */
const SHELTERS = {
  colony_house: {
    id: 'colony_house',
    doorIds: ['colony_main_front_door', 'colony_inner_foyer_door'],
    entryWaypoints: [
      [-47.4, -129.0],
      [-47.4, -135.5],
      [-47.4, -138.4],
      [-47.4, -141.6],
    ],
    interiorSpots: [
      [-47.4, -142.4],
      [-44.2, -142.2],
      [-45.6, -144.6],
      [-43.0, -144.2],
      [-47.9, -143.8],
      [-44.8, -141.2],
    ],
  },
  post_office: {
    id: 'post_office',
    doorIds: ['post_office_front_door'],
    entryWaypoints: [
      [33.86, 77.2],
      [33.86, 80.1],
      [33.86, 82.8],
    ],
    interiorSpots: [
      [34.2, 83.3],
      [33.86, 83.8],
    ],
  },
  diner: {
    id: 'diner',
    doorIds: ['diner_front_door'],
    entryWaypoints: [
      [-56.8, 78.6],
      [-55.2, 78.6],
      [-53.5, 78.6],
      [-50.8, 78.6],
      [-50.8, 81.6],
    ],
    interiorSpots: [
      [-50.8, 82.0],
      [-52.6, 82.2],
    ],
  },
  clinic: {
    id: 'clinic',
    doorIds: ['clinic_front_door'],
    entryWaypoints: [
      [94.6, -100.9],
      [96.8, -101.1],
      [100.3, -101.9],
      [104.2, -102.8],
    ],
    interiorSpots: [
      [104.4, -102.8],
      [105.2, -101.4],
    ],
  },
  church: {
    id: 'church',
    doorIds: ['church_front_door'],
    entryWaypoints: [
      [-87.0, 61.5],
      [-87.0, 59.3],
      [-87.0, 55.2],
    ],
    interiorSpots: [
      [-87.0, 54.4],
      [-87.0, 52.4],
    ],
  },
};

/**
 * 10 Canonical FROM Series Town Survivors (Smart NPCs):
 * - Patrol their authentic town zones during Day / Mist
 * - Enter canonical shelters cleanly through front doors before Nightfall
 * - Turn to face the player and share lore/warnings via [E] Talk
 * - Kristi Miller heals injured players at the Clinic
 */
const NPC_ROSTER = [
  {
    name: 'Boyd Stevens',
    role: 'Town Sheriff',
    skin: 0x6f4b35,
    top: 0x9c8c6c,
    shirt: 0x3b352c,
    bottom: 0x2c323b,
    hair: 0x1a1816,
    badge: 0xd9b84a,
    waypoints: [[34, 72], [22, 68], [38, 70]],
    shelterId: 'post_office',
    shelterSlot: 0,
    shelter: [34.2, 83.3],
    lines: [
      "Listen to me — once the sun goes down, you get inside and make sure a Talisman is hanging on the door.",
      "Every road out of this town loops straight back in. Nobody leaves. For now, we keep each other alive.",
      "If you hear knocking on a window at night, do NOT answer. They sound just like people we know.",
    ],
    nightLine: "Stay inside with the Talisman sealed! I'm ringing the bell — nobody opens a door till sunrise.",
  },
  {
    name: 'Donna Raines',
    role: 'Colony House Leader',
    skin: 0xd8b59e,
    top: 0x7c2e28,
    shirt: 0x2e2a28,
    bottom: 0x2c3b4c,
    hair: 0x8d7968,
    vest: 0x4b3f35,
    waypoints: [[-47, -126], [-38, -124], [-52, -126]],
    shelterId: 'colony_house',
    shelterSlot: 0,
    shelter: [-47.4, -142.4],
    lines: [
      "Welcome to Colony House. Up here we live together, work together, and survive together.",
      "We keep a Talisman hanging right by the front porch door. Don't you dare leave it open after dusk.",
      "Those things in the woods don't run. They don't have to. They just smile and wait for someone to slip up.",
    ],
    nightLine: "Curtains drawn, doors bolted! Everyone stays inside Colony House until daylight.",
  },
  {
    name: 'Kenny Liu',
    role: 'Deputy Sheriff',
    skin: 0xd7b394,
    top: 0x2d3a4b,
    shirt: 0x8f99a6,
    bottom: 0x222730,
    hair: 0x161618,
    badge: 0xcfd6de,
    waypoints: [[26, 68], [14, 67], [32, 73]],
    shelterId: 'post_office',
    shelterSlot: 1,
    shelter: [33.86, 83.8],
    lines: [
      "I'm Deputy Kenny. If you're new here, check the Story & Rules board — it'll save your life.",
      "My mom runs the Diner across the road. Head there if you need a landmark to orient yourself.",
      "We've counted at least a dozen creatures coming out of the forest caves every single night.",
    ],
    nightLine: "Keep your torch ready and stay behind a sealed door. We'll patrol again at dawn.",
  },
  {
    name: 'Tian-Chen Liu',
    role: "Liu's Diner Keeper",
    skin: 0xd6b090,
    top: 0x6b5b4e,
    shirt: 0xdcd6c8,
    bottom: 0x2b2b30,
    hair: 0x1f1d1b,
    apron: 0xe6e2d8,
    waypoints: [[-56, 72], [-48, 72], [-54, 75]],
    shelterId: 'diner',
    shelterSlot: 0,
    shelter: [-50.8, 82.0],
    lines: [
      "Come inside the Diner anytime during the day. The jukebox turns on by itself sometimes… nobody knows why.",
      "There's a storage room in the back where we keep everything people left behind when they arrived.",
      "Don't stay out past dusk! Even the quietest street isn't safe once the mist turns dark.",
    ],
    nightLine: "Hurry inside the Diner! Close the door tight — the Talisman keeps them out.",
  },
  {
    name: 'Kristi Miller',
    role: 'Town Medic (Healer)',
    skin: 0xdcb8a2,
    top: 0x2c6e78,
    shirt: 0x235962,
    bottom: 0x265b63,
    hair: 0x2a1f1a,
    stethoscope: true,
    healer: true,
    waypoints: [[92, -98], [96, -104], [88, -100]],
    shelterId: 'clinic',
    shelterSlot: 0,
    shelter: [104.4, -102.8],
    lines: [
      "I'm Kristi — I run the Clinic here. Whenever you get hurt, come talk to me and I'll patch you right up.",
      "The Clinic basement has extra cots and supplies. Just watch your step going down the stairs.",
      "If one of those creatures grabs you in the dark, sprint for shelter immediately — don't look back.",
    ],
    nightLine: "You're safe inside the Clinic. Let me check your wounds — nobody goes back out in the dark.",
  },
  {
    name: 'Jade Herrera',
    role: 'Tech Founder & Investigator',
    skin: 0xd4ae92,
    top: 0x3b4450,
    shirt: 0xcfc9bc,
    bottom: 0x262a30,
    hair: 0x1c1816,
    waypoints: [[-44, 68], [-32, 68], [-50, 71]],
    shelterId: 'diner',
    shelterSlot: 1,
    shelter: [-52.6, 82.2],
    lines: [
      "This place isn't random — there's a symbol painted inside the Monster Caves. Three intersecting roots.",
      "The power lines have no wires inside them and the lamps still glow! Someone engineered this nightmare.",
      "Wait until you see the Car Graveyard south of town. People have been getting trapped here for decades.",
    ],
    nightLine: "Great, nightfall again. Lock the door and let me think — there HAS to be a pattern out of here!",
  },
  {
    name: 'Victor',
    role: 'Longest Survivor',
    skin: 0xd9b8a4,
    top: 0xa27e3a,
    shirt: 0x5c4b3c,
    bottom: 0x3a3734,
    hair: 0x4a433d,
    backpack: 0x5b3b24,
    waypoints: [[-58, -120], [-46, -118], [-62, -112]],
    shelterId: 'colony_house',
    shelterSlot: 1,
    shelter: [-44.2, -142.2],
    lines: [
      "I've been here longer than anyone. When the trees start moving closer, bad things are about to happen.",
      "They sleep in the tunnels southwest of town during the day. Don't go down there… unless you're very quiet.",
      "I drew pictures of everything so I wouldn't forget. The fallen tree is always the first thing you see.",
    ],
    nightLine: "Shh… they're awake now. Don't look out the window.",
  },
  {
    name: 'Ellis Stevens',
    role: 'Colony House Artist',
    skin: 0x7a543c,
    top: 0x4d5b44,
    shirt: 0xd4cfc4,
    bottom: 0x2a3644,
    hair: 0x1a1614,
    waypoints: [[-34, -122], [-26, -118], [-40, -124]],
    shelterId: 'colony_house',
    shelterSlot: 2,
    shelter: [-45.6, -144.6],
    lines: [
      "My dad runs Town, I live up here at Colony House with Fatima. Both places follow the same rule: survive the night.",
      "If you find a working car, watch the fuel gauge — gas doesn't last forever out here.",
      "Keep an eye on your stamina when sprinting. If you gas out in the dark, they'll catch up.",
    ],
    nightLine: "Stay inside with us tonight. The talisman on the front door holds as long as every window stays shut.",
  },
  {
    name: 'Fatima Hassan',
    role: 'Colony House Host',
    skin: 0xb68668,
    top: 0x994a3c,
    shirt: 0xe6ddd0,
    bottom: 0x353c48,
    hair: 0x1e1714,
    longHair: true,
    waypoints: [[-42, -128], [-32, -128], [-48, -124]],
    shelterId: 'colony_house',
    shelterSlot: 3,
    shelter: [-43.0, -144.2],
    lines: [
      "I know how terrifying your first day here feels. Take a breath — you're not alone in Fromville.",
      "If you climb up to our top-floor room in Colony House, you can see the whole valley from the windows.",
      "Before dusk hits, always know which house or car with a Talisman is closest to you.",
    ],
    nightLine: "Come inside where it's warm. We'll get through another night together.",
  },
  {
    name: 'Father Khatri',
    role: 'Town Priest',
    skin: 0xb8896c,
    top: 0x1e1f22,
    shirt: 0xf0f0ec,
    bottom: 0x191a1d,
    hair: 0x1a1816,
    priestCollar: true,
    waypoints: [[-87, 64], [-78, 62], [-84, 66]],
    shelterId: 'church',
    shelterSlot: 0,
    shelter: [-87.0, 54.4],
    lines: [
      "The Old Church has stood longer than anyone remembers. There's a cellar bunker beneath the floor if you need refuge.",
      "Fear is what those creatures feed on. Keep a clear mind, watch the clock, and respect the dark.",
      "Remember the town's fallen — if someone dies out here, we bury them with dignity.",
    ],
    nightLine: "Step inside the Church, friend. The stone walls and Talisman will shield us till morning.",
  },
];

export class TownNPCManager {
  constructor(scene, doorsList, colliders = [], floorZones = []) {
    this.scene = scene;
    this.doorsList = doorsList;
    this.colliders = colliders;
    this._colliderGrid = buildEntityColliderGrid(colliders, 16);
    this._lastColliderCount = Array.isArray(colliders) ? colliders.length : 0;
    this.floorZones = floorZones;
    this.group = new THREE.Group();
    this.group.name = 'FromTownSurvivors';
    this.scene.add(this.group);

    this.npcs = [];
    this._dialogueTimer = 0;
    this.townAlerted = false;
    this.witnessNpc = null;
    this.witnessTimer = 0;
    this._carWorldPos = new THREE.Vector3();
    this.story = null;

    for (let i = 0; i < NPC_ROSTER.length; i++) {
      const spec = NPC_ROSTER[i];
      const start = spec.waypoints[0];
      const y = getEntityFloorHeight(start[0], start[1], getTerrainHeight(start[0], start[1]), this.floorZones, getTerrainHeight);
      const rig = buildDetailedCharacterRig(spec, { isCreature: false });
      rig.root.position.set(start[0], y, start[1]);
      this.group.add(rig.root);

      const npc = {
        spec,
        rig,
        x: start[0],
        y,
        z: start[1],
        yaw: 0,
        wpIndex: 0,
        pauseTimer: 1.5 + Math.random() * 2.5,
        cycle: Math.random() * Math.PI * 2,
        lineIndex: 0,
        state: 'Patrolling',
        dead: false,
        punchTimer: 0,
        carryingTalisman: false,
        targetPickup: null,
        talkInteractable: null,
        insideShelterId: null,
        exitingShelterId: null,
        exitStuckTimer: 0,
        atWaypoint: false,
        activeShelterTarget: null,
        navQueue: [],
        doorWaitTimer: 0,
        stuckTimer: 0,
        slideSign: i % 2 === 0 ? 1 : -1,
        beingEatenBy: null,
      };

      // Register [E] Talk interactable into landmarks.doors
      if (Array.isArray(this.doorsList)) {
        const interactable = {
          isNpc: true,
          label: spec.name,
          worldPos: new THREE.Vector3(npc.x, npc.y + 1.15, npc.z),
          getPromptText: (ctrl) => {
            if (spec.healer && ctrl && ctrl.health < ctrl.maxHealth) {
              return `Talk to ${spec.name} (Heal HP)`;
            }
            return `Talk to ${spec.name} (${spec.role})`;
          },
          toggle: (ctrl) => this.talkTo(npc, ctrl),
        };
        npc.talkInteractable = interactable;
        this.doorsList.push(interactable);
      }

      this.npcs.push(npc);
    }
  }

  setStoryManager(story) {
    this.story = story;
  }

  talkTo(npc, controller) {
    const isDark = npc.state === 'Sheltered' || npc.state === 'Hurrying to Shelter' || npc.state === 'Sheltered (Talisman Safe)' || npc.state === 'Hiding (NO TALISMAN!)';
    this.story?.onNpcTalked?.(npc.spec.name, controller);
    const storyLine = this.story?.getNpcStoryLine?.(npc.spec.name, isDark);
    let text = storyLine || (isDark ? npc.spec.nightLine : npc.spec.lines[npc.lineIndex % npc.spec.lines.length]);
    if (!isDark && !storyLine) npc.lineIndex += 1;

    if (npc.spec.healer && controller && controller.health < controller.maxHealth) {
      controller.healPlayer?.(100);
      text = "Hold still — I've bandaged your wounds and restored your health to 100%. Be careful out there!";
    }

    if (controller?.pos) {
      npc.yaw = Math.atan2(controller.pos.x - npc.x, controller.pos.z - npc.z);
    }
    npc.pauseTimer = 5.0;

    this._showDialogue(npc.spec.name, npc.spec.role, text);
  }

  _showDialogue(name, role, text) {
    if (typeof document === 'undefined') return;
    const box = document.getElementById('npc-dialogue-box');
    const nameEl = document.getElementById('npc-dialogue-name');
    const roleEl = document.getElementById('npc-dialogue-role');
    const textEl = document.getElementById('npc-dialogue-text');
    if (nameEl) nameEl.textContent = name;
    if (roleEl) roleEl.textContent = role;
    if (textEl) textEl.textContent = `"${text}"`;
    if (box) box.classList.remove('hidden');
    this._dialogueTimer = 6.5;
  }

  /**
   * Handles a Night Creature catching & eating a human NPC based on the creature's twisted mood:
   * - 'turn': devours & turns them into a new Night Creature joining the monster army
   * - 'leave_body': leaves their mutilated decomposing body right where they fell
   * - 'display_body': drags & lays the dead body on Main Street / Diner / Colony yard to terrify you!
   */
  handleMonsterKill(npc, monsters, corpses, mood = 'leave_body', killerName = 'Night Creature') {
    if (!npc || npc.dead) return;
    if (mood === 'turn') {
      this.markDevoured(npc, monsters);
      return;
    }

    npc.dead = true;
    npc.state = mood === 'display_body' ? 'Displayed by Monsters' : 'Killed by Monsters';
    npc.rig.root.visible = false;
    if (npc.talkInteractable && Array.isArray(this.doorsList)) {
      const idx = this.doorsList.indexOf(npc.talkInteractable);
      if (idx >= 0) this.doorsList.splice(idx, 1);
    }

    if (mood === 'display_body') {
      // Lay the body in a shocking prominent spot in town to terrify the player!
      const displaySpots = [
        { name: 'Main Street', x: 4, z: 66 },
        { name: "Liu's Diner Porch", x: -45, z: 72 },
        { name: 'Colony House Yard', x: -28, z: -136 },
        { name: 'Post Office Steps', x: 14, z: 70 },
      ];
      const spot = displaySpots[Math.floor(Math.random() * displaySpots.length)];
      const sy = getTerrainHeight(spot.x, spot.z);
      corpses?.spawnCorpse?.(
        spot.x,
        sy,
        spot.z,
        Math.random() * Math.PI * 2,
        `${npc.spec.name} (Left by ${killerName} at ${spot.name})`
      );
      triggerFromLoopEffect(
        `HORROR: ${killerName} killed ${npc.spec.name} and left the body at ${spot.name} to terrify you!`
      );
    } else {
      corpses?.spawnCorpse?.(
        npc.x,
        npc.y,
        npc.z,
        npc.yaw,
        `${npc.spec.name} (Devoured by ${killerName})`
      );
      triggerFromLoopEffect(
        `${killerName} caught and killed ${npc.spec.name}! Their body lies decomposing in the dark…`
      );
    }
  }

  markDevoured(npc, monsters) {
    if (!npc || npc.dead) return;
    npc.dead = true;
    npc.state = 'Turned (Monster)';
    npc.rig.root.visible = false;
    if (npc.talkInteractable && Array.isArray(this.doorsList)) {
      const idx = this.doorsList.indexOf(npc.talkInteractable);
      if (idx >= 0) this.doorsList.splice(idx, 1);
    }
    monsters?.addTurnedVictim?.(npc.spec.name, npc.spec, npc.x, npc.y, npc.z, npc.yaw);
  }

  /**
   * Called when the player kills a Town Survivor (via Car impact or Weapon shot).
   * Spawns a persistent decomposing corpse and checks if any living witness saw the murder!
   */
  killNpc(npc, cause, corpses, playerPos) {
    if (!npc || npc.dead) return false;
    npc.dead = true;
    npc.state = 'Killed';
    npc.rig.root.visible = false;
    if (npc.talkInteractable && Array.isArray(this.doorsList)) {
      const idx = this.doorsList.indexOf(npc.talkInteractable);
      if (idx >= 0) this.doorsList.splice(idx, 1);
    }
    corpses?.spawnCorpse?.(npc.x, npc.y, npc.z, npc.yaw, `${npc.spec.name} (${cause})`);
    triggerFromLoopEffect(`You killed ${npc.spec.name}! Their body will decompose if left unburied.`);

    // Check if any other living Town Survivor witnessed the murder (within 52m)
    if (!this.townAlerted) {
      let bestWitness = null;
      let bestDist = 52;
      for (let i = 0; i < this.npcs.length; i++) {
        const other = this.npcs[i];
        if (other.dead || other === npc) continue;
        const d = Math.hypot(other.x - npc.x, other.z - npc.z);
        if (d < bestDist) {
          bestDist = d;
          bestWitness = other;
        }
      }
      if (bestWitness) {
        this.witnessNpc = bestWitness;
        this.witnessTimer = 0;
        bestWitness.state = 'Running to Tell Everyone!';
        this._showDialogue(
          bestWitness.spec.name,
          'WITNESS!',
          `OH MY GOD! YOU KILLED ${npc.spec.name.toUpperCase()}! I'M TELLING SHERIFF BOYD AND EVERYONE!`
        );
      }
    }
    return true;
  }

  getDevRoster() {
    return this.npcs
      .filter((n) => !n.dead)
      .map((n) => ({
        name: n.spec.name,
        role: n.spec.role,
        kind: 'Survivor',
        x: n.x,
        y: n.y,
        z: n.z,
        status: n.state,
      }));
  }

  _isPointIndoors(x, z) {
    if (!this.floorZones || !this.floorZones.length) return false;
    for (let i = 0; i < this.floorZones.length; i++) {
      const zone = this.floorZones[i];
      if (!zone || zone.isCave || zone.isWater || typeof zone.containsAndHeight !== 'function') continue;
      const res = zone.containsAndHeight(x, z);
      if (res !== null && (!Array.isArray(res) || res.length > 0)) {
        return true;
      }
    }
    return false;
  }

  _isNpcTrulyProtected(n, talismans) {
    if (!this._isPointIndoors(n.x, n.z)) return false;
    return talismans?.hasTalismanNear?.(n.x, n.z, 26) ?? false;
  }

  _isToggleableDoor(dr) {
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
      return false;
    }
    if (
      /seat|chair|stool|booth|table|bed|cot|bunk|light|switch|radio|drawer|cabinet|dresser|desk|chest|curtain|portal|talisman|ammo|rifle|shotgun|pistol|revolver|body|grave/i.test(
        dr.label || ''
      )
    ) {
      return false;
    }
    return true;
  }

  _openBlockingDoorNear(x, z, doorIds = null, targetX = null, targetZ = null) {
    if (!Array.isArray(this.doorsList)) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let waitingForSwing = false;
    const hasTarget = targetX !== null && targetZ !== null;
    const dirX = hasTarget ? targetX - x : 0;
    const dirZ = hasTarget ? targetZ - z : 0;
    const dirLen = hasTarget ? Math.hypot(dirX, dirZ) : 0;

    for (let i = 0; i < this.doorsList.length; i++) {
      const dr = this.doorsList[i];
      if (!this._isToggleableDoor(dr)) continue;
      if (doorIds && doorIds.length && (!dr.id || !doorIds.includes(dr.id))) continue;
      const toDoorX = dr.worldPos.x - x;
      const toDoorZ = dr.worldPos.z - z;
      const dist = Math.hypot(toDoorX, toDoorZ);
      if (dist >= 2.35) continue;

      // Only open doors that are actually ahead of our path (never re-open doors behind us)
      if (hasTarget && dirLen > 0.25 && dist > 0.35) {
        const dot = (toDoorX * dirX + toDoorZ * dirZ) / (dist * dirLen);
        if (dot < -0.1) continue;
      }

      if (!dr.isOpen) {
        if (now - (dr._aiLastToggleAt ?? -Infinity) >= 1800) {
          dr.toggle?.();
          dr._aiLastToggleAt = now;
        } else {
          // Wait briefly if door just closed to prevent slamming loop
          continue;
        }
      }
      if ((dr.openAmount ?? 1) < 0.48) {
        waitingForSwing = true;
      }
    }
    return waitingForSwing;
  }

  _isDoorInUse(dr, playerPos = null, monsters = null, talismans = null) {
    const dxP = playerPos ? playerPos.x - dr.worldPos.x : Infinity;
    const dzP = playerPos ? playerPos.z - dr.worldPos.z : Infinity;
    if (dxP * dxP + dzP * dzP < 2.1 * 2.1) return true;

    // Keep open while any NPC is actively moving through this doorway
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (n.dead || n.beingEatenBy || !n._doorActive) continue;
      const nd = Math.hypot(n.x - dr.worldPos.x, n.z - dr.worldPos.z);
      if (nd < 3.6) return true;
    }

    // Never fight a monster that is breaching an unprotected (no-talisman) door!
    if (monsters?.creatures?.length) {
      const shielded = talismans?.hasTalismanNear?.(dr.worldPos.x, dr.worldPos.z, 18) ?? false;
      if (!shielded) {
        for (let m = 0; m < monsters.creatures.length; m++) {
          const c = monsters.creatures[m];
          if (c.dead || c.state === 'sleeping') continue;
          if (Math.hypot(c.x - dr.worldPos.x, c.z - dr.worldPos.z) < 3.2) return true;
        }
      }
    }
    return false;
  }

  _closeDoorsBehind(x, z, doorIds = null, context = null) {
    if (!Array.isArray(this.doorsList)) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let di = 0; di < this.doorsList.length; di++) {
      const dr = this.doorsList[di];
      if (!dr?.isOpen || !this._isToggleableDoor(dr)) continue;
      if (doorIds && doorIds.length && (!dr.id || !doorIds.includes(dr.id))) continue;
      if (Math.hypot(dr.worldPos.x - x, dr.worldPos.z - z) >= 4.8) continue;
      if (now - (dr._aiLastToggleAt ?? -Infinity) < 1800) continue;
      if (this._isDoorInUse(dr, context?.playerPos, context?.monsters, context?.talismans)) continue;
      dr.toggle?.();
      dr._aiLastToggleAt = now;
    }
  }

  _getGrid() {
    const len = Array.isArray(this.colliders) ? this.colliders.length : 0;
    if (len !== this._lastColliderCount) {
      this._lastColliderCount = len;
      this._colliderGrid = buildEntityColliderGrid(this.colliders, 16);
    }
    return this._colliderGrid;
  }

  _lerpAngle(current, target, alpha) {
    let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * Math.min(1, alpha);
  }

  _findClosestProtectedShelter(x, z, talismans, preferredId = null) {
    const list = Object.values(SHELTERS);
    let bestId = null;
    let bestScore = Infinity;
    for (let i = 0; i < list.length; i++) {
      const sh = list[i];
      const ref = sh.interiorSpots[0];
      const safe = talismans ? (talismans.hasTalismanNear?.(ref[0], ref[1], 26) ?? false) : true;
      if (!safe) continue;
      const dist = Math.hypot(ref[0] - x, ref[1] - z);
      const score = sh.id === preferredId ? dist * 0.78 : dist;
      if (score < bestScore) {
        bestScore = score;
        bestId = sh.id;
      }
    }
    return bestId;
  }

  _chooseSteeredDirection(x, z, y, dirX, dirZ, probeDist, grid, slideSign) {
    if (!isPointBlockedByColliders(x + dirX * probeDist, z + dirZ * probeDist, y, 0.36, grid)) {
      return { x: dirX, z: dirZ, avoided: false };
    }
    const angles = [0.52, -0.52, 1.05, -1.05, 1.54, -1.54];
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i] * slideSign;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const vx = dirX * cos - dirZ * sin;
      const vz = dirX * sin + dirZ * cos;
      const clearMid = !isPointBlockedByColliders(x + vx * (probeDist * 0.55), z + vz * (probeDist * 0.55), y, 0.36, grid);
      const clearFar = clearMid && !isPointBlockedByColliders(x + vx * probeDist, z + vz * probeDist, y, 0.36, grid);
      if (clearFar) {
        return { x: vx, z: vz, avoided: true };
      }
    }
    return { x: -dirZ * slideSign, z: dirX * slideSign, avoided: true };
  }

  _isNearAnyDoor(x, z, radius = 2.8) {
    if (!Array.isArray(this.doorsList)) return false;
    const rSq = radius * radius;
    for (let i = 0; i < this.doorsList.length; i++) {
      const dr = this.doorsList[i];
      if (!this._isToggleableDoor(dr)) continue;
      const dx = dr.worldPos.x - x;
      const dz = dr.worldPos.z - z;
      if (dx * dx + dz * dz <= rSq) return true;
    }
    return false;
  }

  _stepMoveWithSlide(n, tx, tz, step, dt = 0.016) {
    const grid = this._getGrid();
    const dx = tx - n.x;
    const dz = tz - n.z;
    const d = Math.hypot(dx, dz) || 1;
    const dirX = dx / d;
    const dirZ = dz / d;

    const wasIndoors = this._isPointIndoors(n.x, n.z);
    const probeDist = Math.min(Math.max(1.05, step * 5.0), Math.max(0.85, d));
    const steer = this._chooseSteeredDirection(n.x, n.z, n.y, dirX, dirZ, probeDist, grid, n.slideSign);

    const prevX = n.x;
    const prevZ = n.z;
    const resolved = moveEntityWithCollisions(
      n.x,
      n.z,
      n.x + steer.x * step,
      n.z + steer.z * step,
      n.y,
      0.36,
      grid
    );
    const moved = Math.hypot(resolved.x - prevX, resolved.z - prevZ);

    if (resolved.hit && moved < step * 0.3) {
      n.stuckTimer += dt;
      if (n.stuckTimer > 0.65) {
        n.slideSign *= -1;
        n.stuckTimer = 0;
      }
      const perpX = -dirZ * n.slideSign;
      const perpZ = dirX * n.slideSign;
      const slideRes = moveEntityWithCollisions(
        prevX,
        prevZ,
        prevX + (perpX * 0.9 + dirX * 0.15) * step,
        prevZ + (perpZ * 0.9 + dirZ * 0.15) * step,
        n.y,
        0.36,
        grid
      );
      n.x = slideRes.x;
      n.z = slideRes.z;
    } else {
      n.stuckTimer = Math.max(0, n.stuckTimer - dt * 0.5);
      n.x = resolved.x;
      n.z = resolved.z;
    }

    // Roll back any accidental wall clip between indoor/outdoor away from doorways
    const nowIndoors = this._isPointIndoors(n.x, n.z);
    if (wasIndoors !== nowIndoors && !n._doorActive && !this._isNearAnyDoor(n.x, n.z, 2.8)) {
      n.x = prevX;
      n.z = prevZ;
      n.slideSign *= -1;
    }

    n.y = getEntityFloorHeight(n.x, n.z, n.y, this.floorZones, getTerrainHeight);
    const moveVx = n.x - prevX;
    const moveVz = n.z - prevZ;
    const targetYaw = Math.hypot(moveVx, moveVz) > 0.005 ? Math.atan2(moveVx, moveVz) : Math.atan2(dx, dz);
    n.yaw = this._lerpAngle(n.yaw, targetYaw, dt * 8.5);
  }

  _findNearestShelter(x, z, maxDist = 28) {
    let bestSh = null;
    let bestD = maxDist;
    const list = Object.values(SHELTERS);
    for (let i = 0; i < list.length; i++) {
      const sh = list[i];
      const ref = sh.interiorSpots[0];
      const ent = sh.entryWaypoints[0];
      const d = Math.min(
        Math.hypot(ref[0] - x, ref[1] - z),
        Math.hypot(ent[0] - x, ent[1] - z)
      );
      if (d < bestD) {
        bestD = d;
        bestSh = sh;
      }
    }
    return bestSh;
  }

  _buildExitQueue(sh, x, z) {
    const rev = [...sh.entryWaypoints].reverse();
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < rev.length; i++) {
      const d = Math.hypot(rev[i][0] - x, rev[i][1] - z);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return rev.slice(bestIdx).map((p) => [...p]);
  }

  _beginShelterRoute(n, shelterId, slotIdx = 0) {
    const sh = SHELTERS[shelterId];
    if (!sh) return;
    n.activeShelterTarget = shelterId;
    n.exitingShelterId = null;
    n.exitStuckTimer = 0;
    const spot = sh.interiorSpots[slotIdx % sh.interiorSpots.length];
    const entryQueue = [...sh.entryWaypoints.map((p) => [...p]), [...spot]];
    if (this._isPointIndoors(n.x, n.z)) {
      const curSh = SHELTERS[n.insideShelterId] || this._findNearestShelter(n.x, n.z, 26);
      if (curSh && curSh.id !== shelterId) {
        n.navQueue = [...this._buildExitQueue(curSh, n.x, n.z), ...entryQueue];
        return;
      }
    }
    n.navQueue = entryQueue;
  }

  update(
    dt,
    timeMode,
    controller,
    { corpses = null, theBox = null, atmosphere = null, talismans = null, monsters = null } = {}
  ) {
    const safeDt = Math.min(0.05, dt);

    if (this._dialogueTimer > 0) {
      this._dialogueTimer -= safeDt;
      if (this._dialogueTimer <= 0 && typeof document !== 'undefined') {
        document.getElementById('npc-dialogue-box')?.classList.add('hidden');
      }
    }

    const isDark = timeMode === 'night' || timeMode === 'dusk';
    const playerPos = controller?.pos;
    const playerHypnotized = !!(controller?.hypnotized && !controller.isDead);
    const drivingDriver = controller?.seatedVehicle?.vehicleDriver;
    const carSpeed = drivingDriver ? Math.abs(drivingDriver.state?.speed || 0) : 0;
    const carGroup = controller?.seatedVehicle?.vehicleGroup;
    let carWx = null;
    let carWz = null;
    if (carGroup && !controller.isDead) {
      if (drivingDriver?.state) {
        carWx = drivingDriver.state.x;
        carWz = drivingDriver.state.z;
      } else {
        carGroup.updateWorldMatrix(true, false);
        carGroup.getWorldPosition(this._carWorldPos);
        carWx = this._carWorldPos.x;
        carWz = this._carWorldPos.z;
      }
    }

    // Witness sprinting to tell Sheriff Boyd / the whole Town!
    if (this.witnessNpc && !this.witnessNpc.dead && !this.townAlerted) {
      this.witnessTimer += safeDt;
      const w = this.witnessNpc;
      // Run toward Post Office / Sheriff Boyd (34, 72)
      const dx = 34 - w.x;
      const dz = 72 - w.z;
      const d = Math.hypot(dx, dz) || 1;
      const step = Math.min(d, 5.4 * safeDt);
      this._openBlockingDoorNear(w.x, w.z);
      this._stepMoveWithSlide(w, 34, 72, step);
      w.state = 'Running to Tell Everyone!';

      // Once witness reaches town center or runs 4.5s shouting, EVERYONE knows and hunts you!
      if (d < 14 || this.witnessTimer >= 4.5) {
        this.townAlerted = true;
        this.witnessNpc = null;
        triggerFromLoopEffect(
          'EVERYONE KNOWS WHAT YOU DID! The Townspeople are coming to put you in THE BOX!'
        );
      }
    }

    // Pick closest living NPC within 22m to rescue a hypnotized player by kicking/punching them!
    let rescuer = null;
    if (playerHypnotized && playerPos) {
      let bestD = 22;
      for (let i = 0; i < this.npcs.length; i++) {
        const n = this.npcs[i];
        if (n.dead || n.beingEatenBy) continue;
        const d = Math.hypot(playerPos.x - n.x, playerPos.z - n.z);
        if (d < bestD) {
          bestD = d;
          rescuer = n;
        }
      }
    }

    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (n.dead) continue;

      // Terrified flailing pose while being grabbed & devoured by a Night Creature!
      if (n.beingEatenBy) {
        const m = n.beingEatenBy;
        if (!m || m.dead || m.state === 'sleeping' || !m.eatingNpc || m.eatingNpc.npc !== n) {
          n.beingEatenBy = null;
        } else {
          n.state = 'BEING DEVOURED!';
          n.yaw = Math.atan2(m.x - n.x, m.z - n.z);
          n.cycle += safeDt * 18;
          const flail = Math.sin(n.cycle);
          n.rig.leftArm.rotation.x = -2.2 + flail * 0.45;
          n.rig.rightArm.rotation.x = -2.2 - flail * 0.45;
          n.rig.leftLeg.rotation.x = flail * 0.25;
          n.rig.rightLeg.rotation.x = -flail * 0.25;
          n.rig.root.position.set(n.x, n.y, n.z);
          n.rig.root.rotation.y = n.yaw;
          if (n.talkInteractable) n.talkInteractable.worldPos.set(n.x, n.y + 1.15, n.z);
          continue;
        }
      }

      if (n.punchTimer > 0) {
        n.punchTimer = Math.max(0, n.punchTimer - safeDt);
        n.rig.rightArm.rotation.x = -1.6 * (n.punchTimer / 0.45);
        n.rig.rightLeg.rotation.x = -0.95 * (n.punchTimer / 0.45);
      }

      const distToPlayer = playerPos ? Math.hypot(playerPos.x - n.x, playerPos.z - n.z) : 999;

      // Solid Car Collision & Smart Car Dodging (cars NEVER pass through NPCs!)
      if (carWx !== null && carWz !== null) {
        const cdx = n.x - carWx;
        const cdz = n.z - carWz;
        const cd = Math.hypot(cdx, cdz) || 0.01;
        if (cd < 2.3) {
          if (carSpeed >= 3.8) {
            if (drivingDriver?.state) drivingDriver.state.speed *= 0.72;
            this.killNpc(n, 'Run Over by Car', corpses, playerPos);
            continue;
          } else {
            const pushed = moveEntityWithCollisions(
              n.x,
              n.z,
              carWx + (cdx / cd) * 2.45,
              carWz + (cdz / cd) * 2.45,
              n.y,
              0.36,
              this.colliders
            );
            n.x = pushed.x;
            n.z = pushed.z;
            n.y = getEntityFloorHeight(n.x, n.z, n.y, this.floorZones, getTerrainHeight);
          }
        } else if (carSpeed > 2.2 && cd < 9.5) {
          n.state = 'Dodging Car!';
          this._stepMoveWithSlide(n, n.x + (cdx / cd) * 3.0, n.z + (cdz / cd) * 3.0, 3.8 * safeDt);
          n.yaw = Math.atan2(-cdx, -cdz);
          n.rig.root.position.set(n.x, n.y, n.z);
          n.rig.root.rotation.y = n.yaw;
          if (n.talkInteractable) n.talkInteractable.worldPos.set(n.x, n.y + 1.15, n.z);
          continue;
        }
      }

      // Skip normal AI for active witness (already sprinting to alert town above)
      if (this.witnessNpc === n && !this.townAlerted) {
        n.cycle += safeDt * 11;
        const sw = Math.sin(n.cycle) * 0.7;
        n.rig.leftLeg.rotation.x = sw;
        n.rig.rightLeg.rotation.x = -sw;
        n.rig.leftArm.rotation.x = -sw * 0.7;
        n.rig.rightArm.rotation.x = sw * 0.7;
        n.rig.root.position.set(n.x, n.y, n.z);
        n.rig.root.rotation.y = n.yaw;
        if (n.talkInteractable) n.talkInteractable.worldPos.set(n.x, n.y + 1.15, n.z);
        continue;
      }

      n._doorActive = false;
      // TOWN MANHUNT: Everyone knows you murdered someone -> chase & put you in THE BOX!
      if (this.townAlerted && playerPos && !controller.isDead && !theBox?.imprisoned) {
        n.state = 'Hunting Murderer!';
        const dx = playerPos.x - n.x;
        const dz = playerPos.z - n.z;
        const d = Math.hypot(dx, dz) || 1;
        n.yaw = Math.atan2(dx, dz);
        if (d > 1.85) {
          n._doorActive = true;
          this._openBlockingDoorNear(n.x, n.z, null, playerPos.x, playerPos.z);
          this._stepMoveWithSlide(n, playerPos.x, playerPos.z, Math.min(d - 1.5, 5.2 * safeDt), safeDt);
          n.cycle += safeDt * 10.5;
          const sw = Math.sin(n.cycle) * 0.68;
          n.rig.leftLeg.rotation.x = sw;
          n.rig.rightLeg.rotation.x = -sw;
          n.rig.leftArm.rotation.x = -sw * 0.65;
          n.rig.rightArm.rotation.x = sw * 0.65;
        } else {
          theBox?.lockPlayerInBox?.(controller, atmosphere);
        }
        n.rig.root.position.set(n.x, n.y, n.z);
        n.rig.root.rotation.y = n.yaw;
        if (n.talkInteractable) n.talkInteractable.worldPos.set(n.x, n.y + 1.15, n.z);
        continue;
      }

      // Rescue hypnotized player with a kick/punch!
      if (rescuer === n && playerPos) {
        n.state = 'Rescuing You!';
        const dx = playerPos.x - n.x;
        const dz = playerPos.z - n.z;
        const d = Math.hypot(dx, dz);
        n.yaw = Math.atan2(dx, dz);
        if (d > 1.35) {
          n._doorActive = true;
          this._openBlockingDoorNear(n.x, n.z, null, playerPos.x, playerPos.z);
          this._stepMoveWithSlide(n, playerPos.x, playerPos.z, Math.min(d - 1.1, 5.8 * safeDt), safeDt);
          n.cycle += safeDt * 11;
          const sw = Math.sin(n.cycle) * 0.72;
          n.rig.leftLeg.rotation.x = sw;
          n.rig.rightLeg.rotation.x = -sw;
          n.rig.leftArm.rotation.x = -sw * 0.7;
          n.rig.rightArm.rotation.x = sw * 0.7;
        } else {
          n.punchTimer = 0.45;
          controller.breakHypnotism?.(n.spec.name);
          this._showDialogue(
            n.spec.name,
            n.spec.role,
            "SNAP OUT OF IT! *PUNCH* — Don't listen to those things! Keep the Talisman on the door!"
          );
        }
        n.rig.root.position.set(n.x, n.y, n.z);
        n.rig.root.rotation.y = n.yaw;
        if (n.talkInteractable) n.talkInteractable.worldPos.set(n.x, n.y + 1.15, n.z);
        continue;
      }

      let tx, tz, speed, activityState = null;
      const homeSh = SHELTERS[n.spec.shelterId] || SHELTERS.colony_house;
      const homeRef = homeSh.interiorSpots[0];

      // 1. DUSK / NIGHT DOOR-AWARE SHELTERING
      if (isDark) {
        const homeHasTalisman = talismans?.hasTalismanNear?.(homeRef[0], homeRef[1], 26) ?? false;

        if (n.carryingTalisman && !homeHasTalisman && talismans) {
          const slot = talismans.findNearestUnprotectedGateSlot?.(homeRef[0], homeRef[1], 24);
          if (slot) {
            tx = slot.worldPos.x;
            tz = slot.worldPos.z;
            speed = 3.9;
            activityState = 'Hanging Talisman Before Dark!';
            if (Math.hypot(tx - n.x, tz - n.z) < 2.6) {
              talismans.npcHangTalismanOnSlot(slot);
              n.carryingTalisman = false;
              triggerFromLoopEffect(`${n.spec.name} hung a Talisman on ${slot.label}!`);
              n.activeShelterTarget = null;
            }
          }
        }

        if (!activityState) {
          const currentlyIndoors = this._isPointIndoors(n.x, n.z);
          const reachedInside = !!(n.insideShelterId || n.navQueue.length <= 1);
          const closestSafeId = !homeHasTalisman
            ? this._findClosestProtectedShelter(n.x, n.z, talismans, 'colony_house')
            : n.spec.shelterId;
          const colonySafe = Boolean(closestSafeId && closestSafeId !== n.spec.shelterId);
          const safeRef = closestSafeId ? SHELTERS[closestSafeId].interiorSpots[0] : SHELTERS.colony_house.interiorSpots[0];
          const canFleeToSafe =
            !homeHasTalisman &&
            colonySafe &&
            (timeMode === 'night' || Math.hypot(safeRef[0] - n.x, safeRef[1] - n.z) < 95);

          if (this._isNpcTrulyProtected(n, talismans) && reachedInside) {
            const spotSh = SHELTERS[n.insideShelterId || n.spec.shelterId] || homeSh;
            const spot = spotSh.interiorSpots[(n.spec.shelterSlot || 0) % spotSh.interiorSpots.length];
            tx = spot[0];
            tz = spot[1];
            speed = 2.4;
            activityState = 'Sheltered (Talisman Safe)';
            if (currentlyIndoors) n.insideShelterId = spotSh.id;
          } else if (currentlyIndoors && !canFleeToSafe && reachedInside) {
            // Already indoors with no safer talisman shelter available: hold position quietly without flapping the door!
            const spotSh = SHELTERS[n.insideShelterId || n.spec.shelterId] || homeSh;
            const spot = spotSh.interiorSpots[(n.spec.shelterSlot || 0) % spotSh.interiorSpots.length];
            tx = spot[0];
            tz = spot[1];
            speed = 2.2;
            activityState = 'Hiding (NO TALISMAN!)';
            n.insideShelterId = spotSh.id;
          } else {
            // Decide target shelter: home if protected; otherwise closest Talisman-protected shelter in town!
            const desiredShelterId = canFleeToSafe ? closestSafeId : n.spec.shelterId;

            if (n.activeShelterTarget !== desiredShelterId) {
              this._beginShelterRoute(n, desiredShelterId, i);
            }

            while (n.navQueue.length > 1) {
              const wp = n.navQueue[0];
              if (Math.hypot(wp[0] - n.x, wp[1] - n.z) < 1.15) {
                n.navQueue.shift();
              } else {
                break;
              }
            }
            const targetWp = n.navQueue[0] || homeRef;
            tx = targetWp[0];
            tz = targetWp[1];
            speed = timeMode === 'night' ? 3.85 : 3.2;
            activityState =
              desiredShelterId === 'colony_house' && !homeHasTalisman
                ? 'Fleeing to Colony House!'
                : 'Hurrying to Shelter';
          }
        }

        // Check if a Night Creature is dangerously close outdoors -> panic sprint!
        if (monsters?.creatures?.length && !this._isPointIndoors(n.x, n.z)) {
          for (let m = 0; m < monsters.creatures.length; m++) {
            const c = monsters.creatures[m];
            if (c.dead || c.state === 'sleeping') continue;
            if (Math.hypot(c.x - n.x, c.z - n.z) < 14) {
              speed = 4.25;
              activityState = 'Fleeing Monster!';
              break;
            }
          }
        }
      } else {
        // 2. DAWN / DAYTIME: Exit shelter cleanly through front door, then patrol & gather Talismans!
        n.activeShelterTarget = null;
        if (this._isPointIndoors(n.x, n.z)) {
          if (!n.exitingShelterId) {
            const sh =
              SHELTERS[n.insideShelterId] ||
              this._findNearestShelter(n.x, n.z, 26) ||
              homeSh;
            n.exitingShelterId = sh.id;
            n.exitStuckTimer = 0;
            n.navQueue = this._buildExitQueue(sh, n.x, n.z);
          }
          while (
            n.navQueue.length > 0 &&
            Math.hypot(n.navQueue[0][0] - n.x, n.navQueue[0][1] - n.z) < 1.25
          ) {
            n.navQueue.shift();
          }
          if (n.navQueue.length > 0) {
            tx = n.navQueue[0][0];
            tz = n.navQueue[0][1];
            speed = 2.45;
            activityState = 'Exiting Shelter';
          } else {
            const outPt = SHELTERS[n.exitingShelterId]?.entryWaypoints?.[0];
            if (outPt && n.exitStuckTimer <= 3.5) {
              n.navQueue.push([...outPt]);
              tx = outPt[0];
              tz = outPt[1];
              speed = 2.45;
              activityState = 'Exiting Shelter';
            } else {
              n.exitingShelterId = null;
              n.insideShelterId = null;
              n.exitStuckTimer = 0;
            }
          }
        } else if (n.insideShelterId || n.exitingShelterId) {
          const closedSh = SHELTERS[n.exitingShelterId || n.insideShelterId];
          this._closeDoorsBehind(n.x, n.z, closedSh?.doorIds, { playerPos, monsters, talismans });
          n.insideShelterId = null;
          n.exitingShelterId = null;
          n.exitStuckTimer = 0;
          n.navQueue = [];
        }

        if (!activityState) {
          const homeNeedsTalisman = talismans ? !talismans.hasTalismanNear?.(homeRef[0], homeRef[1], 26) : false;

          if (n.carryingTalisman && talismans) {
            const slot = talismans.findNearestUnprotectedGateSlot?.(homeRef[0], homeRef[1], 26);
            if (slot) {
              tx = slot.worldPos.x;
              tz = slot.worldPos.z;
              speed = 2.5;
              activityState = 'Fortifying Door with Talisman';
              if (Math.hypot(tx - n.x, tz - n.z) < 2.6) {
                talismans.npcHangTalismanOnSlot(slot);
                n.carryingTalisman = false;
                triggerFromLoopEffect(`${n.spec.name} fortified ${slot.label} with a Talisman!`);
              }
            } else {
              n.carryingTalisman = false;
            }
          } else if (homeNeedsTalisman && talismans && (i % 2 === 0 || n.targetPickup)) {
            if (!n.targetPickup || n.targetPickup.collected) {
              n.targetPickup = talismans.findNearestLoosePickup?.(n.x, n.z, 95) || null;
            }
            if (n.targetPickup) {
              tx = n.targetPickup.worldPos.x;
              tz = n.targetPickup.worldPos.z;
              speed = 2.4;
              activityState = `Finding ${n.targetPickup.label}`;
              if (Math.hypot(tx - n.x, tz - n.z) < 2.4) {
                if (talismans.npcPickupTalisman(n.targetPickup)) {
                  n.carryingTalisman = true;
                }
                n.targetPickup = null;
              }
            }
          }

          if (!activityState) {
            const wp = n.spec.waypoints[n.wpIndex % n.spec.waypoints.length];
            tx = wp[0];
            tz = wp[1];
            speed = 1.65;
          }
        }
      }

      const dx = tx - n.x;
      const dz = tz - n.z;
      const d = Math.hypot(dx, dz);
      const greetingPlayer = !isDark && !activityState && distToPlayer < 4.0;

      if (greetingPlayer) {
        n.state = 'Talking / Alert';
        n.yaw = Math.atan2(playerPos.x - n.x, playerPos.z - n.z);
        n.rig.leftLeg.rotation.x *= 0.85;
        n.rig.rightLeg.rotation.x *= 0.85;
        n.rig.leftArm.rotation.x *= 0.85;
        n.rig.rightArm.rotation.x *= 0.85;
      } else if (d > 0.75 && (isDark || activityState || !n.atWaypoint)) {
        n.state = activityState || (isDark ? 'Hurrying to Shelter' : 'Patrolling');

        // Never open a shelter door when already settled indoors for the night!
        const settledIndoorsNight =
          isDark &&
          this._isPointIndoors(n.x, n.z) &&
          (activityState === 'Sheltered (Talisman Safe)' || activityState === 'Hiding (NO TALISMAN!)');

        let waitingDoor = false;
        if (!settledIndoorsNight) {
          n._doorActive = true;
          const activeSh = SHELTERS[n.exitingShelterId || n.activeShelterTarget || n.insideShelterId || n.spec.shelterId];
          const doorFilter =
            this._isPointIndoors(n.x, n.z) && n.activeShelterTarget && n.activeShelterTarget !== n.insideShelterId
              ? null
              : activeSh?.doorIds;
          waitingDoor = this._openBlockingDoorNear(n.x, n.z, doorFilter, tx, tz);
        }
        if (waitingDoor) {
          n.yaw = Math.atan2(dx, dz);
          n.rig.leftLeg.rotation.x *= 0.8;
          n.rig.rightLeg.rotation.x *= 0.8;
        } else {
          const prevX = n.x;
          const prevZ = n.z;
          const step = Math.min(d, speed * safeDt);
          this._stepMoveWithSlide(n, tx, tz, step, safeDt);

          if (activityState === 'Exiting Shelter') {
            const movedStep = Math.hypot(n.x - prevX, n.z - prevZ);
            if (movedStep < 0.015) {
              n.exitStuckTimer += safeDt;
              if (n.exitStuckTimer > 4.5) {
                const outPt = SHELTERS[n.exitingShelterId]?.entryWaypoints?.[0];
                if (outPt) {
                  n.x = outPt[0];
                  n.z = outPt[1];
                  n.y = getEntityFloorHeight(n.x, n.z, n.y, this.floorZones, getTerrainHeight);
                }
                n.exitingShelterId = null;
                n.insideShelterId = null;
                n.navQueue = [];
                n.exitStuckTimer = 0;
              }
            } else {
              n.exitStuckTimer = 0;
            }
          }

          n.cycle += safeDt * (speed > 3.2 ? 8.2 : 4.8);
          const sw = Math.sin(n.cycle) * (speed > 3.2 ? 0.62 : 0.42);
          n.rig.leftLeg.rotation.x = sw;
          n.rig.rightLeg.rotation.x = -sw;
          n.rig.leftArm.rotation.x = -sw * 0.55;
          n.rig.rightArm.rotation.x = sw * 0.55;
        }
      } else {
        if (isDark) {
          const protectedNow = this._isNpcTrulyProtected(n, talismans);
          if (this._isPointIndoors(n.x, n.z)) {
            n.insideShelterId = n.activeShelterTarget || n.insideShelterId || n.spec.shelterId;
          }
          n.state = protectedNow
            ? 'Sheltered (Talisman Safe)'
            : this._isPointIndoors(n.x, n.z)
            ? 'Hiding (NO TALISMAN!)'
            : 'Seeking Shelter';
        } else {
          n.state = `Active · ${n.spec.role}`;
          n.cycle += safeDt * 2.2;
          n.rig.rightArm.rotation.x = -0.45 + Math.sin(n.cycle) * 0.25;
          n.rig.leftArm.rotation.x = -0.25 + Math.cos(n.cycle * 0.8) * 0.15;
          if (!n.atWaypoint) {
            n.atWaypoint = true;
            n.pauseTimer = 3.0 + Math.random() * 4.0;
          }
          n.pauseTimer -= safeDt;
          if (n.pauseTimer <= 0) {
            n.wpIndex = (n.wpIndex + 1) % n.spec.waypoints.length;
            n.atWaypoint = false;
            n.pauseTimer = 0;
          }
        }
        n.rig.leftLeg.rotation.x *= 0.85;
        n.rig.rightLeg.rotation.x *= 0.85;
      }

      n.rig.root.position.set(n.x, n.y, n.z);
      n.rig.root.rotation.y = n.yaw;

      if (n.talkInteractable) {
        n.talkInteractable.worldPos.set(n.x, n.y + 1.15, n.z);
      }
    }

    // Once per frame at Dusk/Night: close shelter front doors ONLY after everyone inside has settled
    // (no active mover in doorway, no player in doorway, no monster breaching an unprotected door).
    if (isDark && Array.isArray(this.doorsList)) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const sheltersWithSettledNpc = new Set();
      for (let i = 0; i < this.npcs.length; i++) {
        const n = this.npcs[i];
        if (n.dead || n.beingEatenBy || !n.insideShelterId || n._doorActive) continue;
        if (this._isPointIndoors(n.x, n.z)) sheltersWithSettledNpc.add(n.insideShelterId);
      }
      if (sheltersWithSettledNpc.size > 0) {
        for (const shId of sheltersWithSettledNpc) {
          const doorIds = SHELTERS[shId]?.doorIds;
          if (!doorIds?.length) continue;
          for (let di = 0; di < this.doorsList.length; di++) {
            const dr = this.doorsList[di];
            if (!dr?.isOpen || !dr.id || !doorIds.includes(dr.id)) continue;
            if (!this._isToggleableDoor(dr)) continue;
            if (now - (dr._aiLastToggleAt ?? -Infinity) < 1800) continue;
            if (this._isDoorInUse(dr, playerPos, monsters, talismans)) continue;
            dr.toggle?.();
            dr._aiLastToggleAt = now;
          }
        }
      }
    }

    // Prevent living NPCs from stacking on top of each other (wall-safe using spatial hash grid!)
    const sepGrid = this._getGrid();
    for (let i = 0; i < this.npcs.length; i++) {
      const a = this.npcs[i];
      if (a.dead || a.beingEatenBy) continue;
      for (let j = i + 1; j < this.npcs.length; j++) {
        const b = this.npcs[j];
        if (b.dead || b.beingEatenBy || Math.abs(a.y - b.y) >= 1.2) continue;
        const sdx = b.x - a.x;
        const sdz = b.z - a.z;
        const sd = Math.hypot(sdx, sdz);
        if (sd < 0.62) {
          const nx = sd > 0.001 ? sdx / sd : 1;
          const nz = sd > 0.001 ? sdz / sd : 0;
          const half = (0.62 - sd) * 0.5;
          const aWasIn = this._isPointIndoors(a.x, a.z);
          const bWasIn = this._isPointIndoors(b.x, b.z);
          const resA = moveEntityWithCollisions(a.x, a.z, a.x - nx * half, a.z - nz * half, a.y, 0.36, sepGrid);
          const resB = moveEntityWithCollisions(b.x, b.z, b.x + nx * half, b.z + nz * half, b.y, 0.36, sepGrid);
          if (this._isPointIndoors(resA.x, resA.z) === aWasIn) {
            a.x = resA.x;
            a.z = resA.z;
          }
          if (this._isPointIndoors(resB.x, resB.z) === bWasIn) {
            b.x = resB.x;
            b.z = resB.z;
          }
          a.rig.root.position.set(a.x, a.y, a.z);
          b.rig.root.position.set(b.x, b.y, b.z);
          if (a.talkInteractable) a.talkInteractable.worldPos.set(a.x, a.y + 1.15, a.z);
          if (b.talkInteractable) b.talkInteractable.worldPos.set(b.x, b.y + 1.15, b.z);
        }
      }
    }

    // Solid player-vs-NPC body separation so player cannot walk through standing townspeople
    if (
      playerPos &&
      !controller.isDead &&
      controller.mode === 'walk' &&
      !controller.seatedVehicle &&
      !controller.horrorGrab
    ) {
      const playerFootY = controller.logicalFootY ?? playerPos.y - 1.65;
      for (let i = 0; i < this.npcs.length; i++) {
        const n = this.npcs[i];
        if (n.dead || Math.abs(playerFootY - n.y) >= 1.35) continue;
        const pdx = playerPos.x - n.x;
        const pdz = playerPos.z - n.z;
        const pd = Math.hypot(pdx, pdz);
        if (pd < 0.68) {
          const nx = pd > 0.001 ? pdx / pd : 1;
          const nz = pd > 0.001 ? pdz / pd : 0;
          const px = n.x + nx * 0.68;
          const pz = n.z + nz * 0.68;
          if (!controller._pointHitsCollider?.(px, pz, playerFootY, 0.24)) {
            playerPos.x = px;
            playerPos.z = pz;
          } else {
            const pushN = 0.68 - pd;
            const nWasIn = this._isPointIndoors(n.x, n.z);
            const resN = moveEntityWithCollisions(
              n.x,
              n.z,
              n.x - nx * pushN,
              n.z - nz * pushN,
              n.y,
              0.36,
              sepGrid
            );
            if (this._isPointIndoors(resN.x, resN.z) === nWasIn) {
              n.x = resN.x;
              n.z = resN.z;
            }
            n.rig.root.position.set(n.x, n.y, n.z);
            if (n.talkInteractable) n.talkInteractable.worldPos.set(n.x, n.y + 1.15, n.z);
          }
        }
      }
    }
  }
}
