import * as THREE from 'three';
import { buildTownVehicles } from './world/vehicles.js';
import { PlayerCharacter } from './world/playerCharacter.js';
import { createTownTextures } from './world/textures.js';
import { buildTerrain } from './world/terrain.js';
import { buildRoadNetwork } from './world/roads.js';
import { buildTownLandmarks } from './world/buildings.js';
import { buildForestAndFoliage } from './world/foliage.js';
import { createAtmosphere, AmbientSoundscape } from './world/atmosphere.js';
import { InteractionManager } from './world/interactions.js';
import { TalismanManager } from './world/talismans.js';
import { CorpseManager } from './world/corpses.js';
import { MonsterManager } from './world/monsters.js';
import { TownNPCManager } from './world/npcs.js';
import { ArrivalCutscene } from './world/introCutscene.js';
import { BedManager } from './world/beds.js';
import { WeaponManager } from './world/weapons.js';
import { StoryManager } from './world/storyManager.js';
import { TheBoxManager } from './world/theBox.js';
import { buildUndergroundNetwork } from './world/undergroundTunnels.js';
import { PlayerController } from './controls/playerController.js';
import { TownHUD, toggleFullscreenMode } from './ui/hud.js';

const canvas = document.getElementById('game-canvas');
const loadingScreen = document.getElementById('loading-screen');
const loadingFill = document.getElementById('loading-bar-fill');
const loadingStatus = document.getElementById('loading-status');
const enterBtn = document.getElementById('enter-btn');
const enterFsBtn = document.getElementById('enter-fs-btn');
const deviceHint = document.getElementById('device-hint');

// Start FROM theme music immediately from the moment the loading screen appears!
const soundscape = new AmbientSoundscape();
soundscape.startMusicOnLoad();

const isMobile =
  'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 820;

if (deviceHint) {
  deviceHint.textContent = isMobile
    ? 'Mobile Touch Mode detected · Virtual thumbstick + drag look + pinch zoom'
    : 'Desktop Mode detected · WASD move · Drag or double-click look · 1/2/3 camera · M map';
}

function setProgress(pct, label) {
  loadingFill.style.width = `${pct}%`;
  loadingStatus.textContent = label;
}

// Renderer configured with hardware MSAA on BOTH Mobile & Desktop (fast on tile GPUs now that draw calls are batched!)
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  stencil: false,
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
// On mobile, update shadow map every 2nd frame (30Hz shadows, 60Hz camera) -> cuts shadow GPU cost in half!
renderer.shadowMap.autoUpdate = !isMobile;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

let currentQualityMode = 'auto'; // 'auto' | 'high' | 'low'
const nativeDpr = window.devicePixelRatio || 1;
let activeDpr = Math.min(nativeDpr, isMobile ? 1.5 : 2.0);

const applyPixelRatio = (qualityMode = currentQualityMode, customDpr = null) => {
  currentQualityMode = qualityMode;
  if (customDpr !== null) {
    activeDpr = customDpr;
  } else if (qualityMode === 'high') {
    activeDpr = Math.min(nativeDpr, 2.25);
  } else if (qualityMode === 'low') {
    activeDpr = Math.min(nativeDpr, 1.1);
  } else {
    // Crisp HD default on mobile (1.5x + MSAA) & desktop (2.0x)
    activeDpr = Math.min(nativeDpr, isMobile ? 1.5 : 2.0);
  }
  renderer.setPixelRatio(activeDpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
};
applyPixelRatio('auto');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  isMobile ? 66 : 60,
  window.innerWidth / window.innerHeight,
  0.1,
  950
);

// Async staged world build so loading UI animates smoothly
async function initWorld() {
  const initialQuality = isMobile ? 'low' : 'high';
  const nextFrame = () => new Promise((r) => requestAnimationFrame(r));

  setProgress(18, 'Synthesizing Nova Scotia textures…');
  await nextFrame();
  const textures = createTownTextures();

  setProgress(38, 'Sculpting Beaver Bank valley & Colony Hill…');
  await nextFrame();
  const terrainMesh = buildTerrain(textures, initialQuality);
  scene.add(terrainMesh);

  setProgress(58, 'Laying Fennerty Crescent, Burnett Dr & utility lines…');
  await nextFrame();
  const roadNet = buildRoadNetwork(textures);
  scene.add(roadNet.group);

  setProgress(76, 'Constructing 24 canonical town landmarks…');
  await nextFrame();
  const landmarks = buildTownLandmarks(textures);
  if (landmarks.readyPromises?.length) {
    setProgress(82, 'Loading high-detail Blender assets…');
    await Promise.allSettled(landmarks.readyPromises);
  }
  scene.add(landmarks.group);

  // Extract all 27 per-building PointLights into a virtual list so ONLY the fixed 2-3 light pool
  // renders in WebGL shaders (eliminates Night lag & GLSL shader recompilation freezes!)
  landmarks.group.updateMatrixWorld(true);
  const virtualLights = [];
  const lightsToDetach = [];
  landmarks.group.traverse((obj) => {
    if (obj.isPointLight) {
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      virtualLights.push({ light: obj, worldPos: wp });
      lightsToDetach.push(obj);
    }
  });
  for (let i = 0; i < lightsToDetach.length; i++) {
    lightsToDetach[i].parent?.remove(lightsToDetach[i]);
  }

  // Enterable town vehicles (Vintage Blue Pickup Truck + swinging doors & seat interactions)
  const vehicles = buildTownVehicles();
  scene.add(vehicles.group);
  landmarks.colliders.push(...vehicles.colliders);
  landmarks.doors.push(...vehicles.doors);

  setProgress(90, 'Planting instanced evergreen forest perimeter…');
  await nextFrame();
  const foliage = buildForestAndFoliage(initialQuality);
  scene.add(foliage.group);
  landmarks.colliders.push(...roadNet.colliders, ...foliage.colliders);

  setProgress(97, 'Initializing sky, valley mist & dual controls…');
  await nextFrame();
  const atmosphere = createAtmosphere(scene, renderer, {
    windowMat: landmarks.windowMat,
    signGlowMats: landmarks.signGlowMats,
    lampBulbMaterial: roadNet.lampBulbMaterial,
    warmLightAnchors: landmarks.warmLightAnchors,
    virtualLights,
    quality: initialQuality,
  });

  const controller = new PlayerController(
    camera,
    canvas,
    landmarks.colliders,
    landmarks.floorZones
  );
  controller.attachLights(scene);
  const character = new PlayerCharacter();
  scene.add(character.root);
  controller.attachCharacter(character);

  const interactions = new InteractionManager(landmarks.doors, soundscape, controller);
  const talismans = new TalismanManager(scene, landmarks.doors, controller);
  const corpses = new CorpseManager(scene, landmarks.doors);
  const underground = buildUndergroundNetwork(
    scene,
    landmarks.colliders,
    landmarks.floorZones,
    landmarks.doors
  );
  const theBox = new TheBoxManager(scene, landmarks.colliders);
  controller._buildColliderGrid();
  const monsters = new MonsterManager(
    scene,
    landmarks.monsterCave,
    talismans,
    landmarks.colliders,
    landmarks.floorZones,
    underground.portals,
    landmarks.doors
  );
  const npcs = new TownNPCManager(scene, landmarks.doors, landmarks.colliders, landmarks.floorZones);
  const beds = new BedManager(landmarks.doors, atmosphere, talismans, monsters);
  const weapons = new WeaponManager(scene, landmarks.doors, controller, monsters, npcs, corpses);
  const story = new StoryManager({
    scene,
    doorsList: landmarks.doors,
    floorZones: landmarks.floorZones,
    controller,
    atmosphere,
    talismans,
    weapons,
    monsters,
    npcs,
    corpses,
    soundscape,
  });
  npcs.setStoryManager(story);

  // Hypnotism Door/Talisman Target Finder & Door Breach Callback
  controller.findNearestDoorOrTalisman = () => {
    let bestPos = null;
    let bestD = 26;
    for (let i = 0; i < landmarks.doors.length; i++) {
      const d = landmarks.doors[i];
      if (
        !d ||
        d.isBed ||
        d.isNpc ||
        d.isVehicleSeat ||
        d.isSeat ||
        d.isPortal ||
        d.isCurtain ||
        d.isLightSwitch ||
        d.isTalisman ||
        d.isCorpse ||
        d.isWeapon ||
        d.isStory ||
        !d.worldPos ||
        /seat|chair|stool|booth|light|switch|radio|drawer|cabinet|dresser|desk|chest|curtain/i.test(d.label || '')
      ) continue;
      const dist = Math.hypot(d.worldPos.x - controller.pos.x, d.worldPos.z - controller.pos.z);
      if (dist < bestD) {
        bestD = dist;
        bestPos = d.worldPos.clone();
      }
    }
    return bestPos;
  };
  controller.onHypnotismDoorReached = (creature) => {
    const removed = talismans.removeNearestGateTalisman(controller.pos.x, controller.pos.z, 12);
    // Open nearest door so the waiting creature can surge in!
    for (let i = 0; i < landmarks.doors.length; i++) {
      const d = landmarks.doors[i];
      if (
        !d ||
        d.isBed ||
        d.isNpc ||
        d.isVehicleSeat ||
        d.isSeat ||
        d.isPortal ||
        d.isCurtain ||
        d.isLightSwitch ||
        d.isTalisman ||
        d.isCorpse ||
        d.isWeapon ||
        d.isStory ||
        !d.worldPos ||
        /seat|chair|stool|booth|light|switch|radio|drawer|cabinet|dresser|desk|chest|curtain/i.test(d.label || '')
      ) continue;
      if (!d.isOpen && Math.hypot(d.worldPos.x - controller.pos.x, d.worldPos.z - controller.pos.z) < 6) {
        d.toggle?.();
        break;
      }
    }
    if (removed) {
      monsters.spawnBedAmbush(controller);
    }
    if (creature) {
      controller.startHorrorGrab(creature, 75, 2.5, true);
    }
  };

  let hud = null;
  const introCutscene = new ArrivalCutscene(scene, camera, controller, () => {
    controller.setActive(true);
    hud?.show();
    story.onGameStart();
  });

  const deathScreen = document.getElementById('death-screen');
  const deathCauseEl = document.getElementById('death-cause');
  const respawnBtn = document.getElementById('btn-respawn');
  controller.onPlayerDeath = ({ x, footY, z, yaw, cause }) => {
    corpses.spawnCorpse(x, footY, z, yaw, cause);
    // If devoured by a Night Creature, your fallen self also joins their army!
    if (cause && cause.toLowerCase().includes('devoured')) {
      monsters.addTurnedVictim(
        'Survivor',
        { top: 0x3b4a42, shirt: 0xd0ccc2, bottom: 0x262d36, hair: 0x231d19 },
        x,
        footY,
        z,
        yaw
      );
    }
    const executedInBox = !!theBox.imprisoned;
    if (deathCauseEl) {
      deathCauseEl.textContent = executedInBox
        ? 'EXECUTED IN THE BOX — Night Creatures devoured you. Restart Required!'
        : `Cause: ${cause}`;
    }
    if (respawnBtn) {
      respawnBtn.textContent = executedInBox ? 'Restart Game' : 'Respawn in Town';
    }
    deathScreen?.classList.remove('hidden');
  };
  respawnBtn?.addEventListener('click', () => {
    if (theBox.imprisoned) {
      // Executed in The Box -> Full Game Restart!
      window.location.reload();
      return;
    }
    deathScreen?.classList.add('hidden');
    controller.respawnPlayer();
  });

  hud = new TownHUD({
    controller,
    atmosphere,
    soundscape,
    talismans,
    monsters,
    npcs,
    story,
    introCutscene,
    onQualityChange: (mode) => {
      const effective = mode === 'auto' ? (isMobile ? 'low' : 'high') : mode;
      renderer.shadowMap.type =
        mode === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      applyPixelRatio(mode);
      atmosphere.setShadowQuality(effective);
    },
  });

  setProgress(100, `Layer 1 Ready · ${foliage.treeCount.toLocaleString()} conifers · 24 landmarks`);
  enterBtn.classList.remove('hidden');
  enterFsBtn?.classList.remove('hidden');

  // Expose debug handle for fast iteration in future layers
  window.__FROM_WORLD__ = {
    scene,
    camera,
    controller,
    atmosphere,
    hud,
    interactions,
    landmarks,
    vehicles,
    corpses,
    monsters,
    npcs,
    beds,
    weapons,
    theBox,
    underground,
    introCutscene,
    story,
  };

  const startTown = () => {
    loadingScreen.classList.add('fade-out');
    setTimeout(() => loadingScreen.classList.add('hidden'), 650);
    if (soundscape.musicEnabled) soundscape.toggleMusic(true);

    // Play the skippable Fallen Tree arrival intro on every fresh launch; hands control over on finish/skip
    introCutscene.start();
  };

  enterBtn.addEventListener('click', startTown);
  enterFsBtn?.addEventListener('click', async () => {
    await toggleFullscreenMode();
    startTown();
  });

  // Handle window resize & mobile orientation changes
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = window.innerWidth < window.innerHeight ? 70 : 60;
    camera.updateProjectionMatrix();
    applyPixelRatio('auto');
  });

  // Main render loop with smooth Automatic Dynamic Resolution Scaling (DRS) in 'auto' mode
  const clock = new THREE.Clock();
  let elapsed = 0;
  let drsFrames = 0;
  let drsAccum = 0;
  let frameCount = 0;

  function animate() {
    requestAnimationFrame(animate);
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    elapsed += dt;
    frameCount++;

    // Adaptive Dynamic Resolution Scaler (keeps 45-60 FPS on phones without sacrificing crispness unless needed!)
    if (controller.active && currentQualityMode === 'auto' && rawDt < 0.25) {
      drsFrames++;
      drsAccum += rawDt;
      if (drsAccum >= 1.1) {
        const avgFps = drsFrames / drsAccum;
        const maxAuto = Math.min(nativeDpr, isMobile ? 1.55 : 2.0);
        const minAuto = Math.min(nativeDpr, 1.05);
        if (avgFps < 43 && activeDpr > minAuto + 0.04) {
          applyPixelRatio('auto', Math.max(minAuto, activeDpr - 0.16));
        } else if (avgFps > 56 && activeDpr < maxAuto - 0.04) {
          applyPixelRatio('auto', Math.min(maxAuto, activeDpr + 0.1));
        }
        drsFrames = 0;
        drsAccum = 0;
      }
    }

    // Tighten camera.far in dense Night/Dusk fog on mobile so hidden distant geometry frustum-culls!
    if (isMobile) {
      const timeMode = atmosphere.getTimeMode();
      const targetFar =
        controller.mode === 'aerial'
          ? 950
          : timeMode === 'night'
            ? 215
            : timeMode === 'dusk'
              ? 340
              : timeMode === 'sunny'
                ? 680
                : 540;
      if (camera.far !== targetFar) {
        camera.far = targetFar;
        camera.updateProjectionMatrix();
      }
      if (frameCount % 2 === 0) {
        renderer.shadowMap.needsUpdate = true;
      }
    }

    // Gentle pre-entry showcase pan across town before user clicks "Enter The Town"
    if (introCutscene.active) {
      introCutscene.update(dt);
    } else if (!controller.active) {
      const a = elapsed * 0.08;
      camera.position.set(Math.sin(a) * 195, 76, 120 + Math.cos(a) * 65);
      camera.lookAt(-12, 6, -15);
    } else {
      controller.update(dt);
      interactions.update(controller.pos, controller.mode, controller.modalOpen);
      talismans.update(controller.pos, controller.mode === 'walk' && !controller.modalOpen, elapsed);
      hud.update(dt, camera);
    }

    landmarks.update(dt, atmosphere.getTimeMode(), camera.position);
    vehicles.update(dt);
    corpses.update(dt);
    weapons.update(dt, elapsed);
    story.update(dt, elapsed);
    theBox.update(dt, controller, monsters);
    npcs.update(dt, atmosphere.getTimeMode(), controller, {
      corpses,
      theBox,
      atmosphere,
      talismans,
      monsters,
    });
    monsters.update(dt, atmosphere.getTimeMode(), controller, npcs, corpses);
    atmosphere.update(
      dt,
      elapsed,
      camera.position,
      controller.mode === 'aerial',
      !controller.active || introCutscene.active
    );
    renderer.render(scene, camera);
  }

  animate();
}

initWorld().catch((err) => {
  console.error('Failed to initialize FROM Layer 1:', err);
  loadingStatus.textContent = `Init error: ${err.message}`;
});