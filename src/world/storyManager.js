import * as THREE from 'three';
import { getTerrainHeight, getLandmarkBaseHeight } from './terrain.js';
import { getEntityFloorHeight } from './characterModels.js';
import { triggerFromLoopEffect } from './fromLoop.js';

const STORAGE_KEY = 'from_story_save_v1';

export const STORY_CHAPTERS = [
  {
    id: 1,
    code: 'CH 1',
    title: 'The Fallen Tree',
    kicker: 'CHAPTER 1 · ARRIVAL IN FROMVILLE',
    summary:
      'Every road out loops straight back into this valley. Speak with Sheriff Boyd Stevens or Tian-Chen Liu to learn how the town stays alive.',
  },
  {
    id: 2,
    code: 'CH 2',
    title: 'Before the Bell Rings',
    kicker: 'CHAPTER 2 · SANCTUARY & THE CHOOSING',
    summary:
      'Find a carved stone Talisman before sunset, then visit the Choosing Stone north of Main Street to choose Town or Colony House.',
  },
  {
    id: 3,
    code: 'CH 3',
    title: 'Survive the First Night',
    kicker: 'CHAPTER 3 · LOCK THE DOORS',
    summary:
      'At Dusk the Night Creatures leave the caves. Seal a doorway or car with a Talisman—or sleep in a protected bed—and survive until Day 2 dawn.',
  },
  {
    id: 4,
    code: 'CH 4',
    title: 'Wires to Nowhere',
    kicker: 'CHAPTER 4 · TOWN ANOMALIES',
    summary:
      'Investigate 3 impossible anomalies with Jade & Victor: the Diner hollow power cord, Victor’s Colony House drawings, and the empty Motel sign.',
  },
  {
    id: 5,
    code: 'CH 5',
    title: 'Beneath the Valley',
    kicker: 'CHAPTER 5 · THE THREE ROOTS',
    summary:
      'Pick up a firearm (Post Office, Colony House, Barn, or Clinic) and descend into the Underground Tunnels or Monster Cave to study the Three-Root Symbol.',
  },
  {
    id: 6,
    code: 'CH 6',
    title: 'The Voice on the Radio',
    kicker: 'CHAPTER 6 · THE BROADCAST',
    summary:
      'Power the Emergency Radio Relay on Colony House porch and prove you can fight back by slaying at least 1 Night Creature at night.',
  },
  {
    id: 7,
    code: 'CH 7',
    title: 'Through the Farway Tree',
    kicker: 'CHAPTER 7 · BEYOND THE TREES',
    summary:
      'Reach the ancient Farway Tree north of Colony House and step into its hollow trunk to uncover what watches over the valley.',
  },
];

const CLUE_SPECS = [
  {
    id: 'clue_hollow_wire',
    title: 'Hollow Copperless Cable',
    location: "Tian-Chen's Diner Storage",
    x: -54.0,
    z: 90.2,
    color: 0xe6b85c,
    journalText:
      "Inside the Diner storage floor, sliced power cords end in empty rubber jackets—no copper wires inside, yet the town's lamps and neon signs still burn every night.",
  },
  {
    id: 'clue_victor_map',
    title: "Victor's Crayon Drawings",
    location: 'Colony House 1F Hall',
    x: -46.8,
    z: -144.2,
    color: 0xd97455,
    journalText:
      "Victor's sketchbook shows trees shifting closer by four inches, two cars colliding in another time, and a dark tower with a beacon burning above the forest.",
  },
  {
    id: 'clue_motel_sign',
    title: 'Empty Motel Register',
    location: 'Motel Pool & Sign',
    x: -25.5,
    z: 48.2,
    color: 0x6cb8c4,
    journalText:
      'A concrete swimming pool, a four-tier Starlight Motel sign, and an overturned car—yet zero trace of the motel building that should have stood beside them.',
  },
];

const FARWAY_DESTINATIONS = [
  { label: 'Root Cellar Clearing', x: 61, z: -18, yaw: -Math.PI / 2 },
  { label: 'The Brundles Lake Pier', x: -14, z: -200, yaw: 0 },
  { label: 'Church Stone Steps', x: -87, z: 61.5, yaw: Math.PI },
  { label: 'Post Office Porch', x: 34, z: 72.5, yaw: Math.PI },
];

export class StoryManager {
  constructor({
    scene,
    doorsList,
    floorZones = [],
    controller = null,
    atmosphere = null,
    talismans = null,
    weapons = null,
    monsters = null,
    npcs = null,
    corpses = null,
    soundscape = null,
  }) {
    this.scene = scene;
    this.doorsList = doorsList;
    this.floorZones = floorZones;
    this.controller = controller;
    this.atmosphere = atmosphere;
    this.talismans = talismans;
    this.weapons = weapons;
    this.monsters = monsters;
    this.npcs = npcs;
    this.corpses = corpses;
    this.soundscape = soundscape;

    this.group = new THREE.Group();
    this.group.name = 'FromStoryProps';
    this.scene.add(this.group);

    this.state = this._defaultState();
    this._loadState();

    this.beacons = [];
    this.clueVisuals = new Map();
    this._bannerTimer = 0;
    this._choiceOpen = false;
    this._epilogueOpen = false;
    this._started = false;
    this._storyTalkedNpcThisChapter = new Set();
    this._farwayIndex = 0;

    this._spawnStoryProps();
    this._bindModalButtons();
    this.evaluateProgress(true);
  }

  _defaultState() {
    return {
      chapter: 1,
      actIICarryOn: false,
      epilogueSeen: false,
      spokeToElder: false,
      faction: null, // 'town' | 'colony'
      talismanSecured: false,
      survivedNight1: false,
      clues: [],
      armed: false,
      inspectedSymbol: false,
      radioActivated: false,
      monsterSlain: false,
      enteredFarway: false,
      journal: [],
      act2Stats: {
        maxDay: 1,
        maxKills: 0,
        maxTalismansCollected: 0,
        maxFortified: 0,
      },
    };
  }

  _loadState() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      const def = this._defaultState();
      this.state = {
        ...def,
        ...parsed,
        clues: Array.isArray(parsed.clues) ? parsed.clues : [],
        journal: Array.isArray(parsed.journal) ? parsed.journal : [],
        act2Stats: { ...def.act2Stats, ...(parsed.act2Stats || {}) },
      };
    } catch (_) {
      // Ignore storage errors in sandboxed/headless environments
    }
  }

  _saveState() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (_) {
      // Ignore storage errors
    }
  }

  _unlockJournal(id, title, tag, text) {
    if (this.state.journal.some((j) => j.id === id)) return;
    this.state.journal.push({ id, title, tag, text });
    this._saveState();
  }

  _getSurfaceY(x, z, fallbackY = null) {
    const ty = getTerrainHeight(x, z);
    const fy = getEntityFloorHeight(x, z, fallbackY ?? ty, this.floorZones, getTerrainHeight);
    return fy;
  }

  _addBeaconOrb(parent, yOffset, colorHex, scale = 1.0) {
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14 * scale, 0),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.88,
      })
    );
    orb.position.y = yOffset;
    parent.add(orb);
    this.beacons.push({ mesh: orb, baseY: yOffset, phase: Math.random() * Math.PI * 2 });
    return orb;
  }

  _spawnStoryProps() {
    // 1. Choosing Stone Ceremonial Bowl (-56, 25.8)
    const chY = this._getSurfaceY(-56, 25.8);
    const bowlGroup = new THREE.Group();
    bowlGroup.position.set(-56, chY, 25.8);
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.28, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: 0x5d574c, roughness: 0.92 })
    );
    bowl.position.y = 0.14;
    bowlGroup.add(bowl);
    const whiteStone = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({ color: 0xddd7c8, roughness: 0.7 })
    );
    whiteStone.position.set(-0.12, 0.28, 0.05);
    bowlGroup.add(whiteStone);
    const flowerPot = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.22, 6),
      new THREE.MeshStandardMaterial({ color: 0xc2654c, roughness: 0.85 })
    );
    flowerPot.position.set(0.12, 0.3, -0.04);
    bowlGroup.add(flowerPot);
    this._addBeaconOrb(bowlGroup, 0.78, 0xf2cf72, 1.0);
    this.group.add(bowlGroup);

    this.doorsList?.push({
      id: 'story_choosing_ceremony',
      isStory: true,
      maxRange: 3.4,
      label: 'Choosing Stone Ceremony',
      worldPos: new THREE.Vector3(-56, chY + 1.0, 25.8),
      canInteract: () => !this.state.faction,
      getPromptText: () => 'Perform Choosing Ceremony (Town vs Colony House)',
      toggle: () => {
        this.openChoiceModal();
        return true;
      },
    });

    // 2. Three Physical Town Anomaly Clues (Chapter 4)
    for (const spec of CLUE_SPECS) {
      const cy = this._getSurfaceY(spec.x, spec.z);
      const prop = new THREE.Group();
      prop.position.set(spec.x, cy, spec.z);

      if (spec.id === 'clue_hollow_wire') {
        const coil = new THREE.Mesh(
          new THREE.TorusGeometry(0.22, 0.05, 6, 12),
          new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.75 })
        );
        coil.rotation.x = Math.PI / 2;
        coil.position.y = 0.08;
        prop.add(coil);
      } else if (spec.id === 'clue_victor_map') {
        const page = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.04, 0.36),
          new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.9 })
        );
        page.position.y = 0.04;
        page.rotation.y = 0.25;
        prop.add(page);
      } else {
        const ledger = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 0.08, 0.3),
          new THREE.MeshStandardMaterial({ color: 0x3b5862, roughness: 0.82 })
        );
        ledger.position.y = 0.06;
        prop.add(ledger);
      }

      const orb = this._addBeaconOrb(prop, 0.75, spec.color, 0.95);
      orb.visible = !this.state.clues.includes(spec.id);
      this.clueVisuals.set(spec.id, orb);
      this.group.add(prop);

      this.doorsList?.push({
        id: `story_${spec.id}`,
        isStory: true,
        maxRange: 3.2,
        label: spec.title,
        worldPos: new THREE.Vector3(spec.x, cy + 1.0, spec.z),
        canInteract: () => !this.state.clues.includes(spec.id),
        getPromptText: () => `Inspect Clue: ${spec.title}`,
        toggle: () => {
          this.inspectClue(spec);
          return true;
        },
      });
    }

    // 3. Two Three-Root Symbol Slabs (Underground Central Hub + Monster Cave)
    const symbolSpots = [
      { id: 'story_symbol_hub', label: 'Underground Three-Root Symbol', x: 0, y: -9.5, z: -5.2 },
      {
        id: 'story_symbol_cave',
        label: 'Cave Three-Root Symbol',
        x: -112,
        y: getEntityFloorHeight(-112, 169, 0.57, this.floorZones, getTerrainHeight),
        z: 169,
      },
    ];
    for (const s of symbolSpots) {
      const symGroup = new THREE.Group();
      symGroup.position.set(s.x, s.y, s.z);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.045, 6, 18),
        new THREE.MeshStandardMaterial({
          color: 0x3e2a20,
          emissive: 0xaa3622,
          emissiveIntensity: 0.75,
          roughness: 0.85,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.06;
      symGroup.add(ring);
      this._addBeaconOrb(symGroup, 0.9, 0xff7052, 1.05);
      this.group.add(symGroup);

      this.doorsList?.push({
        id: s.id,
        isStory: true,
        maxRange: 3.4,
        label: s.label,
        worldPos: new THREE.Vector3(s.x, s.y + 1.05, s.z),
        canInteract: () => !this.state.inspectedSymbol,
        getPromptText: () => 'Study Carved Three-Root Symbol',
        toggle: () => {
          this.inspectSymbol();
          return true;
        },
      });
    }

    // 4. Colony House Porch Emergency Radio Relay (-42.5, -135.8)
    const colonyBase = getLandmarkBaseHeight('colony_house');
    const radioY = this._getSurfaceY(-42.5, -135.8, colonyBase + 0.85);
    const radioGroup = new THREE.Group();
    radioGroup.position.set(-42.5, radioY, -135.8);
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.65, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x4f3d2c, roughness: 0.92 })
    );
    crate.position.y = 0.325;
    radioGroup.add(crate);
    const radioBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.28, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x2a3338, metalness: 0.4, roughness: 0.6 })
    );
    radioBox.position.y = 0.79;
    radioGroup.add(radioBox);
    const dialLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xff5533 })
    );
    dialLed.position.set(0.14, 0.81, 0.18);
    radioGroup.add(dialLed);
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.018, 1.35, 6),
      new THREE.MeshStandardMaterial({ color: 0x9aa4aa, metalness: 0.75, roughness: 0.3 })
    );
    antenna.position.set(-0.16, 1.5, -0.05);
    radioGroup.add(antenna);
    this._addBeaconOrb(radioGroup, 1.45, 0xff8c52, 0.95);
    this.group.add(radioGroup);

    this.doorsList?.push({
      id: 'story_colony_radio',
      isStory: true,
      maxRange: 3.3,
      label: 'Emergency Radio Relay',
      worldPos: new THREE.Vector3(-42.5, radioY + 1.05, -135.8),
      getPromptText: () =>
        this.state.radioActivated
          ? 'Replay Radio Tower Broadcast'
          : 'Transmit on Colony House Radio Relay',
      toggle: () => {
        this.activateRadioRelay();
        return true;
      },
    });

    // 5. Farway Tree Mystical Portal (-78, -193.2)
    const fwY = this._getSurfaceY(-78, -193.2, getLandmarkBaseHeight('farway_tree'));
    const fwGroup = new THREE.Group();
    fwGroup.position.set(-78, fwY, -193.2);
    const portalHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.04, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0x7bd4dc, transparent: true, opacity: 0.65 })
    );
    portalHalo.position.set(0, 1.35, -0.6);
    fwGroup.add(portalHalo);
    this._addBeaconOrb(fwGroup, 2.25, 0x8be9f5, 1.15);
    this.group.add(fwGroup);

    this.doorsList?.push({
      id: 'story_farway_tree',
      isStory: true,
      maxRange: 3.2,
      label: 'Farway Tree Hollow',
      worldPos: new THREE.Vector3(-78, fwY + 1.1, -193.2),
      getPromptText: () =>
        this.state.enteredFarway
          ? 'Step Inside Farway Tree (Random Warp)'
          : 'Step Inside the Farway Tree Hollow',
      toggle: (ctrl) => {
        this.enterFarwayTree(ctrl);
        return true;
      },
    });
  }

  _bindModalButtons() {
    if (typeof document === 'undefined') return;
    document.getElementById('btn-choose-town')?.addEventListener('click', () => {
      this.chooseFaction('town');
    });
    document.getElementById('btn-choose-colony')?.addEventListener('click', () => {
      this.chooseFaction('colony');
    });
    document.getElementById('btn-continue-act2')?.addEventListener('click', () => {
      this.closeEpilogueModal();
    });
  }

  hasOpenModal() {
    return this._choiceOpen || this._epilogueOpen;
  }

  _syncControllerModal() {
    const otherOpen = Boolean(window?.__FROM_WORLD__?.hud?.mapOpen ||
      window?.__FROM_WORLD__?.hud?.settingsOpen ||
      window?.__FROM_WORLD__?.hud?.rulesOpen ||
      window?.__FROM_WORLD__?.hud?.mobileMenuOpen);
    this.controller?.setModalOpen?.(this._choiceOpen || this._epilogueOpen || otherOpen);
  }

  openChoiceModal() {
    this._choiceOpen = true;
    if (typeof document !== 'undefined') {
      document.getElementById('story-choice-modal')?.classList.remove('modal-hidden');
    }
    this._syncControllerModal();
  }

  closeChoiceModal() {
    this._choiceOpen = false;
    if (typeof document !== 'undefined') {
      document.getElementById('story-choice-modal')?.classList.add('modal-hidden');
    }
    this._syncControllerModal();
  }

  chooseFaction(faction) {
    if (faction !== 'town' && faction !== 'colony') return;
    this.state.faction = faction;
    const label = faction === 'colony' ? 'Colony House (Donna Raines)' : 'Town Sanctuary (Sheriff Boyd)';
    this._unlockJournal(
      'journal_choosing',
      'The Choosing Ceremony',
      'CH 2 · CEREMONY',
      faction === 'colony'
        ? 'You dropped the soil into the pot and chose Colony House on the hill—living together as one family under Donna Raines.'
        : 'You dropped the white stone into the bowl and chose Town—standing watch beside Sheriff Boyd and Deputy Kenny down on Main Street.'
    );
    this._saveState();
    this.closeChoiceModal();
    this.controller?.triggerCharacterAction?.('door');
    triggerFromLoopEffect(`Choosing Ceremony Complete: You chose ${label}!`);
    this.evaluateProgress();
  }

  inspectClue(spec) {
    if (!this.state.clues.includes(spec.id)) {
      this.state.clues.push(spec.id);
      const orb = this.clueVisuals.get(spec.id);
      if (orb) orb.visible = false;
      this._unlockJournal(spec.id, spec.title, `CH 4 · ${spec.location}`, spec.journalText);
      this._saveState();
    }
    this.controller?.triggerCharacterAction?.('drawer');
    triggerFromLoopEffect(`Clue Found: ${spec.title} (${this.state.clues.length}/3)`);
    this.evaluateProgress();
  }

  inspectSymbol() {
    if (!this.state.inspectedSymbol) {
      this.state.inspectedSymbol = true;
      this._unlockJournal(
        'journal_three_roots',
        'The Three-Root Symbol',
        'CH 5 · UNDERGROUND',
        'Carved and painted across the damp stone ceiling beneath the town: three twisted roots converging in a dark circle—the same glyph etched onto every Talisman.'
      );
      this._saveState();
    }
    this.controller?.triggerCharacterAction?.('door');
    triggerFromLoopEffect('Studied the Three-Root Symbol beneath the valley!');
    this.evaluateProgress();
  }

  _playRadioChime() {
    const ctx = this.soundscape?.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (const [offset, freq] of [[0, 620], [0.16, 480], [0.34, 880]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, now + offset);
      g.gain.setValueAtTime(0.05, now + offset);
      g.gain.exponentialRampToValueAtTime(0.0008, now + offset + 0.14);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now + offset);
      o.stop(now + offset + 0.16);
    }
  }

  activateRadioRelay() {
    const firstTime = !this.state.radioActivated;
    this.state.radioActivated = true;
    this._unlockJournal(
      'journal_radio_voice',
      'Voice on the Radio',
      'CH 6 · BROADCAST',
      'Static snapped across the Colony House relay: "Your wife shouldn’t be digging that hole, Jim…" Something outside the valley knows every tunnel beneath our feet.'
    );
    this._saveState();
    this._playRadioChime();
    this.controller?.triggerCharacterAction?.('door');
    this.showBanner(
      'EMERGENCY RADIO BROADCAST',
      '“HELLO? WHO IS THIS…?”',
      'Static crackles: "Your wife shouldn’t be digging that hole…"'
    );
    if (firstTime) {
      triggerFromLoopEffect('Radio Relay Active! A chilling voice answered from beyond the valley…');
    }
    this.evaluateProgress();
  }

  openEpilogueModal() {
    this._epilogueOpen = true;
    if (typeof document !== 'undefined') {
      document.getElementById('story-epilogue-modal')?.classList.remove('modal-hidden');
    }
    this._syncControllerModal();
  }

  closeEpilogueModal() {
    this._epilogueOpen = false;
    if (typeof document !== 'undefined') {
      document.getElementById('story-epilogue-modal')?.classList.add('modal-hidden');
    }
    this._syncControllerModal();
    if (this.state.actIICarryOn) {
      this.showBanner(
        'ACT II · ENDLESS CARRY-ON',
        'THE LONG WINTER BEGINS',
        'Fortify sanctuaries, hunt the Night Creatures, and explore freely.'
      );
    }
  }

  enterFarwayTree(ctrl = this.controller) {
    const dest = FARWAY_DESTINATIONS[this._farwayIndex % FARWAY_DESTINATIONS.length];
    this._farwayIndex += 1;

    if (ctrl) {
      if (ctrl.seatedVehicle) ctrl.exitSeat?.();
      const ty = this._getSurfaceY(dest.x, dest.z);
      ctrl.pos?.set(dest.x, ty + 1.65, dest.z);
      ctrl.logicalFootY = ty;
      ctrl.velY = 0;
      ctrl.grounded = true;
      ctrl.yaw = dest.yaw;
      ctrl._syncCamera?.(0.016);
    }

    const firstTime = !this.state.enteredFarway;
    this.state.enteredFarway = true;
    this.state.actIICarryOn = true;
    this._unlockJournal(
      'journal_farway_lighthouse',
      'Vision of the Lighthouse',
      'CH 7 · ACT I FINALE',
      'For one blinding heartbeat inside the Farway Tree you saw a coastal Lighthouse beacon piercing black fog—before the hollow spat you out at ' +
        dest.label +
        '.'
    );
    if (!this.state.epilogueSeen) {
      this.state.epilogueSeen = true;
      this.openEpilogueModal();
    } else if (firstTime) {
      triggerFromLoopEffect(`Farway Tree carried you to ${dest.label}! Act II Unlocked.`);
    } else {
      triggerFromLoopEffect(`Farway Tree warped you to ${dest.label}!`);
    }
    this._saveState();
    this.evaluateProgress();
  }

  onNpcTalked(npcName) {
    if (npcName === 'Boyd Stevens' || npcName === 'Tian-Chen Liu' || npcName === 'Donna Raines') {
      if (!this.state.spokeToElder) {
        this.state.spokeToElder = true;
        this._unlockJournal(
          'journal_boyd_rules',
          'Boyd’s Town Briefing',
          'CH 1 · ARRIVAL',
          'Sheriff Boyd confirmed the worst: every road loops back into Fromville. Hang a Talisman before sunset, never open windows to familiar voices, and survive together.'
        );
        this._saveState();
        this.evaluateProgress();
      }
    }
  }

  getNpcStoryLine(npcName, isDark) {
    if (isDark) return null;
    const ch = this.state.chapter;
    const key = `${ch}:${npcName}`;
    if (this._storyTalkedNpcThisChapter.has(key)) return null;

    let line = null;
    if (ch === 1 && npcName === 'Boyd Stevens') {
      line =
        "Listen carefully—you saw the Fallen Tree, which means you're stuck in this valley like the rest of us. Grab a Talisman before Dusk and meet at the Choosing Stone.";
    } else if (ch === 1 && npcName === 'Tian-Chen Liu') {
      line =
        "Slow down, breathe. Go speak with Sheriff Boyd down by the Post Office—or look inside my back storage room when you're ready to see what's wrong with this town's wiring.";
    } else if (ch === 2 && (npcName === 'Donna Raines' || npcName === 'Boyd Stevens')) {
      line = !this.state.talismanSecured
        ? "Dusk comes fast. Search the Post Office desk, Diner storage, or Colony House gate for a carved stone Talisman—and step up to the Choosing Stone!"
        : "You have a Talisman. Head to the Choosing Stone north of Main Street and decide whether you belong to Town or Colony House.";
    } else if (ch === 3 && (npcName === 'Boyd Stevens' || npcName === 'Donna Raines')) {
      line =
        "Keep a Talisman on your door or car mirror before 19:30! Hold out through the darkness until 06:00 dawn and don't let them catch you staring.";
    } else if (ch === 4 && (npcName === 'Jade Herrera' || npcName === 'Victor')) {
      line =
        npcName === 'Jade Herrera'
          ? `Look at the Diner's hollow power cords, the empty Motel Pool register, and Victor's drawings at Colony House (${this.state.clues.length}/3 checked). Nothing here makes logical sense!`
          : `I drew the things I couldn't remember… check my drawings in Colony House, the empty Motel sign, and the Diner's storage room (${this.state.clues.length}/3 checked).`;
    } else if (ch === 5 && (npcName === 'Victor' || npcName === 'Boyd Stevens')) {
      line =
        npcName === 'Victor'
          ? "They sleep beneath us during the day… go through Colony House's basement door or the forest cave portals. You'll find their Three-Root symbol down there. Bring a gun."
          : "Arm yourself from my office rack or Colony House, then head below ground through the forest caves or Colony House cellar. Find that Three-Root symbol.";
    } else if (ch === 6 && (npcName === 'Donna Raines' || npcName === 'Jade Herrera' || npcName === 'Boyd Stevens')) {
      line =
        "We rigged an emergency Radio Relay on Colony House's front porch! Flip it on—and if one of those smiling monsters stalks you tonight, shoot it down.";
    } else if (ch === 7 && (npcName === 'Father Khatri' || npcName === 'Victor' || npcName === 'Boyd Stevens')) {
      line =
        "North past Colony House stands an ancient Farway Tree with a hollow trunk. Step inside it. Whatever answer lies beyond this valley, that tree remembers the way.";
    } else if (this.state.actIICarryOn && (npcName === 'Boyd Stevens' || npcName === 'Donna Raines')) {
      line =
        npcName === 'Boyd Stevens'
          ? "So you saw the Lighthouse through the Farway Tree… Now we hold the line together. Keep the doors fortified with Talismans and thin out the Night Creatures."
          : "This valley keeps throwing longer nights at us, but we're still standing. Fortify the houses, check on Kristi, and watch each other's backs.";
    }

    if (line) {
      this._storyTalkedNpcThisChapter.add(key);
      return line;
    }
    return null;
  }

  onGameStart() {
    if (this._started) return;
    this._started = true;
    const active = STORY_CHAPTERS[Math.min(6, this.state.chapter - 1)];
    if (this.state.actIICarryOn) {
      this.showBanner('ACT II · CARRY-ON', 'THE LONG WINTER', 'Continue surviving, fortifying shelters, and hunting Night Creatures.');
    } else if (active) {
      this.showBanner(active.kicker, active.title.toUpperCase(), active.summary);
    }
  }

  showBanner(kicker, title, subtitle) {
    if (typeof document === 'undefined') return;
    const banner = document.getElementById('story-banner');
    const kickerEl = document.getElementById('story-banner-kicker');
    const titleEl = document.getElementById('story-banner-title');
    const subEl = document.getElementById('story-banner-sub');
    if (kickerEl) kickerEl.textContent = kicker;
    if (titleEl) titleEl.textContent = title;
    if (subEl) subEl.textContent = subtitle;
    banner?.classList.remove('hidden');
    this._bannerTimer = 5.6;
  }

  evaluateProgress(silent = false) {
    const clk = this.atmosphere?.getClockState?.();
    const carriedTalismans = this.talismans?.carriedCount ?? 0;
    const hungTalismans = this.talismans?.gateSlots?.filter((s) => s.hasTalisman).length ?? 0;
    const pickupsCollected = this.talismans?.pickups?.filter((p) => p.collected).length ?? 0;
    const anyWeapon = this.weapons?.slots?.some(Boolean) ?? false;
    const killed = this.monsters?.killedCount ?? 0;
    const day = clk?.day ?? 1;

    if (carriedTalismans > 0 || pickupsCollected > 0 || hungTalismans > 1) {
      this.state.talismanSecured = true;
    }
    if (day >= 2) {
      this.state.survivedNight1 = true;
    }
    if (anyWeapon) {
      this.state.armed = true;
    }
    if (killed >= 1) {
      this.state.monsterSlain = true;
    }

    // Track cumulative Act II Carry-On milestones
    this.state.act2Stats.maxDay = Math.max(this.state.act2Stats.maxDay, day);
    this.state.act2Stats.maxKills = Math.max(this.state.act2Stats.maxKills, killed);
    this.state.act2Stats.maxTalismansCollected = Math.max(
      this.state.act2Stats.maxTalismansCollected,
      pickupsCollected
    );
    this.state.act2Stats.maxFortified = Math.max(this.state.act2Stats.maxFortified, hungTalismans);

    let nextCh = this.state.chapter;
    if (this.state.enteredFarway) {
      this.state.actIICarryOn = true;
      nextCh = 7;
    } else {
      if (nextCh === 1 && this.state.spokeToElder) nextCh = 2;
      if (nextCh === 2 && this.state.talismanSecured && this.state.faction) nextCh = 3;
      if (nextCh === 3 && this.state.survivedNight1) nextCh = 4;
      if (nextCh === 4 && this.state.clues.length >= 3) nextCh = 5;
      if (nextCh === 5 && this.state.armed && this.state.inspectedSymbol) nextCh = 6;
      if (nextCh === 6 && this.state.radioActivated && this.state.monsterSlain) nextCh = 7;
    }

    if (nextCh > this.state.chapter) {
      this.state.chapter = nextCh;
      this._storyTalkedNpcThisChapter.clear();
      this._saveState();
      if (!silent) {
        const chSpec = STORY_CHAPTERS[nextCh - 1];
        if (chSpec) {
          this.showBanner(chSpec.kicker, chSpec.title.toUpperCase(), chSpec.summary);
        }
      }
    } else {
      this._saveState();
    }
  }

  _formatDirDist(targetX, targetZ) {
    const pos = this.controller?.pos;
    if (!pos) return '';
    const dx = targetX - pos.x;
    const dz = targetZ - pos.z;
    const dist = Math.round(Math.hypot(dx, dz));
    if (dist <= 4) return 'nearby';
    const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const dir = dirs[Math.round(deg / 45) % 8];
    return `${dist}m ${dir}`;
  }

  getMapTarget() {
    if (this.state.actIICarryOn) return null;
    const ch = this.state.chapter;
    if (ch === 1) {
      const boyd = this.npcs?.npcs?.find((n) => !n.dead && n.spec.name === 'Boyd Stevens');
      return boyd
        ? { x: boyd.x, z: boyd.z, label: 'Sheriff Boyd' }
        : { x: 34, z: 72, label: 'Post Office (Sheriff Boyd)' };
    }
    if (ch === 2) {
      if (!this.state.talismanSecured) {
        const p = this.talismans?.pickups?.find((t) => !t.collected);
        if (p) return { x: p.worldPos.x, z: p.worldPos.z, label: p.label };
      }
      return { x: -56, z: 25.8, label: 'Choosing Stone' };
    }
    if (ch === 3) {
      return { x: -47.4, z: -135.5, label: 'Colony House Shelter' };
    }
    if (ch === 4) {
      const missing = CLUE_SPECS.find((c) => !this.state.clues.includes(c.id));
      if (missing) return { x: missing.x, z: missing.z, label: missing.title };
    }
    if (ch === 5) {
      if (!this.state.armed) {
        const w = this.weapons?.pickups?.find((wp) => !wp.collected);
        if (w) return { x: w.worldPos.x, z: w.worldPos.z, label: w.spec?.name || 'Weapon' };
      }
      return { x: -112, z: 169, label: 'Three-Root Symbol (Cave / Tunnels)' };
    }
    if (ch === 6) {
      if (!this.state.radioActivated) {
        return { x: -42.5, z: -135.8, label: 'Colony House Radio Relay' };
      }
      const m = this.monsters?.creatures?.find((cr) => !cr.dead);
      if (m) return { x: m.x, z: m.z, label: `Hunt ${m.spec.name}` };
      return { x: 4, z: 66, label: 'Patrol Main Street at Night' };
    }
    if (ch === 7) {
      return { x: -78, z: -193.2, label: 'Farway Tree Hollow' };
    }
    return null;
  }

  getHUDState() {
    const clk = this.atmosphere?.getClockState?.();
    const target = this.getMapTarget();
    const hint = target ? ` (${this._formatDirDist(target.x, target.z)})` : '';

    if (this.state.actIICarryOn) {
      return {
        chapterLabel: `ACT II · DAY ${clk?.day ?? 1} · CARRY-ON`,
        objectiveText:
          `Fortify shelters (${this.state.act2Stats.maxFortified}/4), hunt creatures (${this.state.act2Stats.maxKills}/3), survive to Day 5+`,
        target: null,
        isActII: true,
      };
    }

    const ch = this.state.chapter;
    const chSpec = STORY_CHAPTERS[ch - 1];
    let objectiveText = chSpec?.summary || '';

    if (ch === 1) {
      objectiveText = `Speak to Sheriff Boyd Stevens or Tian-Chen Liu${hint}`;
    } else if (ch === 2) {
      if (!this.state.talismanSecured) {
        objectiveText = `Find a Talisman first${hint}, then visit Choosing Stone`;
      } else {
        objectiveText = `Choose Town or Colony House at Choosing Stone${hint}`;
      }
    } else if (ch === 3) {
      objectiveText = clk?.isNight
        ? `Hold inside a Talisman-protected building or car until 06:00 Dawn`
        : `Prepare shelter with a Talisman & survive to Day 2 Dawn (${clk?.timeStr ?? '08:30'})`;
    } else if (ch === 4) {
      const left = 3 - this.state.clues.length;
      objectiveText = `Inspect ${left} more Town Anomaly clue${left > 1 ? 's' : ''}${hint}`;
    } else if (ch === 5) {
      if (!this.state.armed) {
        objectiveText = `Scavenge a firearm (${target?.label ?? 'Post Office / Barn'})${hint}`;
      } else {
        objectiveText = `Study the Three-Root Symbol in Underground Tunnels or Monster Cave${hint}`;
      }
    } else if (ch === 6) {
      if (!this.state.radioActivated && !this.state.monsterSlain) {
        objectiveText = `Activate Colony House Radio Relay${hint} & slay 1 Night Creature`;
      } else if (!this.state.radioActivated) {
        objectiveText = `Activate Colony House Emergency Radio Relay${hint}`;
      } else {
        objectiveText = `Slay 1 Night Creature after dusk (${this.monsters?.killedCount ?? 0}/1)`;
      }
    } else if (ch === 7) {
      objectiveText = `Enter the Farway Tree hollow north of Colony House${hint}`;
    }

    return {
      chapterLabel: `${chSpec.code} · ${chSpec.title.toUpperCase()}`,
      objectiveText,
      target,
      isActII: false,
    };
  }

  getJournalData() {
    const s = this.state;
    const st = s.act2Stats;
    return {
      chapter: s.chapter,
      actIICarryOn: s.actIICarryOn,
      faction: s.faction,
      chapters: STORY_CHAPTERS.map((c) => ({
        ...c,
        done: s.actIICarryOn ? true : c.id < s.chapter,
        active: !s.actIICarryOn && c.id === s.chapter,
      })),
      journal: s.journal,
      act2Contracts: [
        { label: `Fortify 4 Doorways with Talismans (${st.maxFortified} / 4)`, done: st.maxFortified >= 4 },
        { label: `Hunt 3 Night Creatures (${st.maxKills} / 3)`, done: st.maxKills >= 3 },
        { label: `Hunt 6 Night Creatures (${st.maxKills} / 6)`, done: st.maxKills >= 6 },
        {
          label: `Recover 6 Hidden Talismans (${st.maxTalismansCollected} / 6)`,
          done: st.maxTalismansCollected >= 6,
        },
        { label: `Survive Through Day 5 (Best: Day ${st.maxDay})`, done: st.maxDay >= 5 },
      ],
    };
  }

  resetCampaign() {
    this.state = this._defaultState();
    this._storyTalkedNpcThisChapter.clear();
    for (const [id, orb] of this.clueVisuals.entries()) {
      orb.visible = !this.state.clues.includes(id);
    }
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
    } catch (_) {
      // Ignore
    }
    this._saveState();
    const ch1 = STORY_CHAPTERS[0];
    this.showBanner(ch1.kicker, ch1.title.toUpperCase(), ch1.summary);
    triggerFromLoopEffect('Story Campaign Reset to Chapter 1: The Fallen Tree.');
  }

  update(dt, elapsed = 0) {
    const safeDt = Math.min(0.1, dt);
    if (this._bannerTimer > 0 && typeof document !== 'undefined') {
      this._bannerTimer -= safeDt;
      if (this._bannerTimer <= 0) {
        document.getElementById('story-banner')?.classList.add('hidden');
      }
    }

    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      if (!b.mesh.visible) continue;
      b.mesh.rotation.y = elapsed * 1.8 + b.phase;
      b.mesh.position.y = b.baseY + Math.sin(elapsed * 2.6 + b.phase) * 0.08;
    }

    this.evaluateProgress();
  }
}
