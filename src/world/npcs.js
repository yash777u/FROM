import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';
import { buildDetailedCharacterRig, resolveEntityCollisions } from './characterModels.js';
import { triggerFromLoopEffect } from './fromLoop.js';

/**
 * 10 Canonical FROM Series Town Survivors (Smart NPCs):
 * - Patrol their authentic town zones during Day / Mist
 * - Hurry indoors to their canonical shelters before Nightfall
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
    waypoints: [[8, 66], [-6, 66], [12, 54]],
    shelter: [14, 78], // Post Office / Sheriff's Office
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
    waypoints: [[-34, -138], [-22, -138], [-32, -126]],
    shelter: [-32, -149], // Colony House interior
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
    waypoints: [[18, 64], [32, 66], [14, 68]],
    shelter: [11, 78], // Post Office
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
    waypoints: [[-48, 72], [-42, 74], [-52, 76]],
    shelter: [-47, 81], // Inside Liu's Diner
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
    waypoints: [[98, -104], [108, -100], [102, -96]],
    shelter: [108, -106], // Inside Clinic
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
    waypoints: [[-36, 68], [-20, 68], [76, 56]],
    shelter: [-44, 82], // Diner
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
    waypoints: [[-48, -118], [-62, -104], [-40, -128]],
    shelter: [-26, -148], // Colony House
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
    waypoints: [[-18, -134], [-8, -124], [-24, -128]],
    shelter: [-30, -145], // Colony House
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
    waypoints: [[-28, -134], [-38, -132], [-20, -136]],
    shelter: [-28, -145], // Colony House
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
    waypoints: [[-80, 32], [-74, 42], [-84, 38]],
    shelter: [-86, 36], // Old Stone Church
    lines: [
      "The Old Church has stood longer than anyone remembers. There's a cellar bunker beneath the floor if you need refuge.",
      "Fear is what those creatures feed on. Keep a clear mind, watch the clock, and respect the dark.",
      "Remember the town's fallen — if someone dies out here, we bury them with dignity.",
    ],
    nightLine: "Step inside the Church, friend. The stone walls and Talisman will shield us till morning.",
  },
];

export class TownNPCManager {
  constructor(scene, doorsList, colliders = []) {
    this.scene = scene;
    this.doorsList = doorsList;
    this.colliders = colliders;
    this.group = new THREE.Group();
    this.group.name = 'FromTownSurvivors';
    this.scene.add(this.group);

    this.npcs = [];
    this._dialogueTimer = 0;
    this.townAlerted = false;
    this.witnessNpc = null;
    this.witnessTimer = 0;

    for (let i = 0; i < NPC_ROSTER.length; i++) {
      const spec = NPC_ROSTER[i];
      const start = spec.waypoints[0];
      const y = getTerrainHeight(start[0], start[1]);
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

  talkTo(npc, controller) {
    const isDark = npc.state === 'Sheltered' || npc.state === 'Hurrying to Shelter';
    let text = isDark ? npc.spec.nightLine : npc.spec.lines[npc.lineIndex % npc.spec.lines.length];
    if (!isDark) npc.lineIndex += 1;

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

    // Witness sprinting to tell Sheriff Boyd / the whole Town!
    if (this.witnessNpc && !this.witnessNpc.dead && !this.townAlerted) {
      this.witnessTimer += safeDt;
      const w = this.witnessNpc;
      // Run toward Post Office / Sheriff Boyd (8, 66)
      const dx = 8 - w.x;
      const dz = 66 - w.z;
      const d = Math.hypot(dx, dz) || 1;
      const step = Math.min(d, 5.8 * safeDt);
      const resolved = resolveEntityCollisions(
        w.x + (dx / d) * step,
        w.z + (dz / d) * step,
        w.y,
        0.38,
        this.colliders
      );
      w.x = resolved.x;
      w.z = resolved.z;
      w.y = getTerrainHeight(w.x, w.z);
      w.yaw = Math.atan2(dx, dz);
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
        if (n.dead) continue;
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
      if (n.punchTimer > 0) {
        n.punchTimer = Math.max(0, n.punchTimer - safeDt);
        n.rig.rightArm.rotation.x = -1.6 * (n.punchTimer / 0.45);
        n.rig.rightLeg.rotation.x = -0.95 * (n.punchTimer / 0.45);
      }

      const distToPlayer = playerPos ? Math.hypot(playerPos.x - n.x, playerPos.z - n.z) : 999;

      // Solid Car Collision & Smart Car Dodging (cars NEVER pass through NPCs!)
      if (carGroup && !controller.isDead) {
        const cdx = n.x - carGroup.position.x;
        const cdz = n.z - carGroup.position.z;
        const cd = Math.hypot(cdx, cdz) || 0.01;
        if (cd < 2.3) {
          if (carSpeed >= 3.8) {
            // High-speed solid impact: slow car slightly & kill NPC -> triggers Witness & Manhunt!
            if (drivingDriver?.state) drivingDriver.state.speed *= 0.72;
            this.killNpc(n, 'Run Over by Car', corpses, playerPos);
            continue;
          } else {
            // Low-speed solid bump: push NPC cleanly outside car hull so car NEVER passes through!
            n.x = carGroup.position.x + (cdx / cd) * 2.45;
            n.z = carGroup.position.z + (cdz / cd) * 2.45;
            n.y = getTerrainHeight(n.x, n.z);
          }
        } else if (carSpeed > 2.2 && cd < 9.5) {
          // Smart NPC actively steps sideways off the road to dodge an approaching car!
          n.state = 'Dodging Car!';
          const dodgeStep = 3.8 * safeDt;
          const resolved = resolveEntityCollisions(
            n.x + (cdx / cd) * dodgeStep,
            n.z + (cdz / cd) * dodgeStep,
            n.y,
            0.4,
            this.colliders
          );
          n.x = resolved.x;
          n.z = resolved.z;
          n.y = getTerrainHeight(n.x, n.z);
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

      // TOWN MANHUNT: Everyone knows you murdered someone -> chase & put you in THE BOX!
      if (this.townAlerted && playerPos && !controller.isDead && !theBox?.imprisoned) {
        n.state = 'Hunting Murderer!';
        const dx = playerPos.x - n.x;
        const dz = playerPos.z - n.z;
        const d = Math.hypot(dx, dz) || 1;
        n.yaw = Math.atan2(dx, dz);
        if (d > 1.85) {
          const step = Math.min(d - 1.5, 5.4 * safeDt);
          const resolved = resolveEntityCollisions(
            n.x + (dx / d) * step,
            n.z + (dz / d) * step,
            n.y,
            0.4,
            this.colliders
          );
          n.x = resolved.x;
          n.z = resolved.z;
          n.y = getTerrainHeight(n.x, n.z);
          n.cycle += safeDt * 10.5;
          const sw = Math.sin(n.cycle) * 0.68;
          n.rig.leftLeg.rotation.x = sw;
          n.rig.rightLeg.rotation.x = -sw;
          n.rig.leftArm.rotation.x = -sw * 0.65;
          n.rig.rightArm.rotation.x = sw * 0.65;
        } else {
          // Caught the murderer -> lock player inside THE BOX for the night!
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
          const step = Math.min(d - 1.1, 6.2 * safeDt);
          const resolved = resolveEntityCollisions(
            n.x + (dx / d) * step,
            n.z + (dz / d) * step,
            n.y,
            0.42,
            this.colliders
          );
          n.x = resolved.x;
          n.z = resolved.z;
          n.y = getTerrainHeight(n.x, n.z);
          n.cycle += safeDt * 11;
          const sw = Math.sin(n.cycle) * 0.72;
          n.rig.leftLeg.rotation.x = sw;
          n.rig.rightLeg.rotation.x = -sw;
          n.rig.leftArm.rotation.x = -sw * 0.7;
          n.rig.rightArm.rotation.x = sw * 0.7;
        } else {
          // Kick/Punch player to snap them out of the monster's trance!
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

      // 1. DUSK / NIGHT SMART SHELTERING: ONLY shelter inside a Talisman-protected house!
      if (isDark) {
        const homeX = n.spec.shelter[0];
        const homeZ = n.spec.shelter[1];
        const homeHasTalisman = talismans?.hasTalismanNear?.(homeX, homeZ, 26) ?? true;

        if (n.carryingTalisman && !homeHasTalisman && talismans) {
          // Hang carried Talisman on home shelter door immediately!
          const slot = talismans.findNearestUnprotectedGateSlot?.(homeX, homeZ, 24);
          if (slot) {
            tx = slot.worldPos.x;
            tz = slot.worldPos.z;
            speed = 4.9;
            activityState = 'Hanging Talisman Before Dark!';
            if (Math.hypot(tx - n.x, tz - n.z) < 2.6) {
              talismans.npcHangTalismanOnSlot(slot);
              n.carryingTalisman = false;
              triggerFromLoopEffect(`${n.spec.name} hung a Talisman on ${slot.label}!`);
            }
          } else {
            tx = homeX;
            tz = homeZ;
            speed = 4.8;
          }
        } else if (homeHasTalisman) {
          tx = homeX;
          tz = homeZ;
          speed = 4.6;
          activityState = 'Hurrying to Talisman Shelter';
        } else {
          // Home has NO Talisman! Smart NPC re-routes to the nearest Talisman-protected house (e.g. Colony House)!
          const safeGates = talismans?.getSafeTalismanGatePositions?.() || [];
          if (safeGates.length > 0) {
            let bestG = safeGates[0];
            let bestD = Infinity;
            for (let g = 0; g < safeGates.length; g++) {
              const gd = Math.hypot(safeGates[g].x - n.x, safeGates[g].z - n.z);
              if (gd < bestD) {
                bestD = gd;
                bestG = safeGates[g];
              }
            }
            // Step safely inside behind that protected gate (default Colony House interior if it's Colony Gate)
            if (Math.hypot(bestG.x - (-32), bestG.z - (-149)) < 20) {
              tx = -32 + ((i % 4) - 1.5) * 1.4;
              tz = -149 + (i % 3) * 1.2;
            } else {
              tx = bestG.x;
              tz = bestG.z;
            }
            speed = 5.0;
            activityState = 'Running to Talisman House!';
          } else {
            tx = -32;
            tz = -149;
            speed = 4.8;
            activityState = 'Seeking Shelter';
          }
        }

        // If a Night Creature is dangerously close outdoors (< 15m), sprint faster!
        if (monsters?.creatures?.length) {
          for (let m = 0; m < monsters.creatures.length; m++) {
            const c = monsters.creatures[m];
            if (c.dead || c.state === 'sleeping') continue;
            if (Math.hypot(c.x - n.x, c.z - n.z) < 15) {
              speed = 5.4;
              activityState = 'Fleeing Monster to Shelter!';
              break;
            }
          }
        }
      } else {
        // 2. DAYTIME SMART AI: Find loose Talismans to fortify unprotected houses + perform daily town activities!
        const homeX = n.spec.shelter[0];
        const homeZ = n.spec.shelter[1];
        const homeNeedsTalisman = talismans ? !talismans.hasTalismanNear?.(homeX, homeZ, 26) : false;

        if (n.carryingTalisman && talismans) {
          const slot = talismans.findNearestUnprotectedGateSlot?.(homeX, homeZ, 26);
          if (slot) {
            tx = slot.worldPos.x;
            tz = slot.worldPos.z;
            speed = 2.6;
            activityState = 'Fortifying Door with Talisman';
            if (Math.hypot(tx - n.x, tz - n.z) < 2.6) {
              talismans.npcHangTalismanOnSlot(slot);
              n.carryingTalisman = false;
              triggerFromLoopEffect(`${n.spec.name} fortified ${slot.label} with a Talisman!`);
            }
          } else {
            n.carryingTalisman = false;
            const wp = n.spec.waypoints[n.wpIndex % n.spec.waypoints.length];
            tx = wp[0];
            tz = wp[1];
            speed = 1.7;
          }
        } else if (homeNeedsTalisman && talismans && (i % 2 === 0 || n.targetPickup)) {
          // Smart NPC actively hunts for a nearby loose Talisman during the day!
          if (!n.targetPickup || n.targetPickup.collected) {
            n.targetPickup = talismans.findNearestLoosePickup?.(n.x, n.z, 95) || null;
          }
          if (n.targetPickup) {
            tx = n.targetPickup.worldPos.x;
            tz = n.targetPickup.worldPos.z;
            speed = 2.45;
            activityState = `Finding ${n.targetPickup.label}`;
            if (Math.hypot(tx - n.x, tz - n.z) < 2.4) {
              if (talismans.npcPickupTalisman(n.targetPickup)) {
                n.carryingTalisman = true;
              }
              n.targetPickup = null;
            }
          } else {
            const wp = n.spec.waypoints[n.wpIndex % n.spec.waypoints.length];
            tx = wp[0];
            tz = wp[1];
            speed = 1.7;
          }
        } else {
          const wp = n.spec.waypoints[n.wpIndex % n.spec.waypoints.length];
          tx = wp[0];
          tz = wp[1];
          speed = 1.7;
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
      } else if (d > 1.1 && (isDark || activityState || n.pauseTimer <= 0)) {
        n.state = activityState || (isDark ? 'Hurrying to Shelter' : 'Patrolling');
        const step = Math.min(d, speed * safeDt);
        const resolved = resolveEntityCollisions(
          n.x + (dx / d) * step,
          n.z + (dz / d) * step,
          n.y,
          0.38,
          this.colliders
        );
        n.x = resolved.x;
        n.z = resolved.z;
        n.y = getTerrainHeight(n.x, n.z);
        n.yaw = Math.atan2(dx, dz);

        n.cycle += safeDt * (speed > 3.5 ? 8.8 : 4.8);
        const sw = Math.sin(n.cycle) * (speed > 3.5 ? 0.65 : 0.42);
        n.rig.leftLeg.rotation.x = sw;
        n.rig.rightLeg.rotation.x = -sw;
        n.rig.leftArm.rotation.x = -sw * 0.55;
        n.rig.rightArm.rotation.x = sw * 0.55;
      } else {
        if (isDark) {
          n.state = 'Sheltered (Talisman Safe)';
          // Close any open exterior door within 5m behind them so monsters can't slip in!
          if (Array.isArray(this.doorsList)) {
            for (let di = 0; di < this.doorsList.length; di++) {
              const dr = this.doorsList[di];
              if (dr && dr.isOpen && !dr.isBed && !dr.isNpc && !dr.isSeat && !dr.isPortal && dr.worldPos) {
                if (Math.hypot(dr.worldPos.x - n.x, dr.worldPos.z - n.z) < 5.2) {
                  dr.toggle?.();
                }
              }
            }
          }
        } else {
          // Animated daytime work activity at their station!
          n.state = `Active · ${n.spec.role}`;
          n.cycle += safeDt * 2.2;
          n.rig.rightArm.rotation.x = -0.45 + Math.sin(n.cycle) * 0.25;
          n.rig.leftArm.rotation.x = -0.25 + Math.cos(n.cycle * 0.8) * 0.15;
          if (n.pauseTimer <= 0) {
            n.wpIndex = (n.wpIndex + 1) % n.spec.waypoints.length;
            n.pauseTimer = 3.5 + Math.random() * 4.5;
          } else {
            n.pauseTimer -= safeDt;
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
  }
}
