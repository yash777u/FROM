import * as THREE from 'three';
import { buildTownVehicles } from './world/vehicles.js';
import { PlayerCharacter } from './world/playerCharacter.js';
import { preloadCharacterKit } from './world/characterModels.js';
import { preloadVehicleKit } from './world/vehicles.js';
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
import {
  createFromvilleEnvironment,
  enhanceSceneMaterialsAndShading,
} from './world/pbrShaderSystem.js';
import { createPostProcessing } from './world/postprocessing.js';
import { createPlayCanvasEngineBridge } from './engine/playcanvasEngine.js';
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
  'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920;

if (deviceHint) {
  deviceHint.textContent = isMobile
    ? 'PlayCanvas v2 Clustered + Three.js Engine · Mobile Touch Mode · Thumbstick + drag look'
    : 'PlayCanvas v2 Clustered + Three.js Engine · WASD move · Drag/dblclick look · 1/2/3 cam · M map';
}

function setProgress(pct, label) {
  loadingFill.style.width = `${pct}%`;
  loadingStatus.textContent = label;
}

// Hybrid Engine-on-Engine state:
// PlayCanvas v2.25 owns #game-canvas for Clustered Lighting + CameraFrame HDR Post-FX,
// while Three.js runs the procedural/GLB scene graph, spatial collisions & gameplay simulation!
const rendererProxy = {
  toneMappingExposure: 1.05,
  shadowMap: {
    enabled: true,
    type: isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap,
    autoUpdate: false,
    needsUpdate: false,
  },
};

let pcEngine = null;
let fallbackRenderer = null;
let postprocessing = null;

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
    activeDpr = Math.min(nativeDpr, isMobile ? 1.5 : 2.0);
  }
  if (pcEngine) {
    pcEngine.setSize(window.innerWidth, window.innerHeight, activeDpr);
  } else if (fallbackRenderer) {
    fallbackRenderer.setPixelRatio(activeDpr);
    fallbackRenderer.setSize(window.innerWidth, window.innerHeight, false);
    postprocessing?.setSize(window.innerWidth, window.innerHeight, activeDpr);
  }
};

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

  setProgress(8, 'Booting PlayCanvas v2.25 Clustered HDR Engine…');
  await nextFrame();
  try {
    pcEngine = await createPlayCanvasEngineBridge(canvas, { isMobile });
  } catch (pcErr) {
    console.warn('PlayCanvas init failed, falling back to Three.js WebGLRenderer:', pcErr);
    fallbackRenderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    fallbackRenderer.shadowMap.enabled = true;
    fallbackRenderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    fallbackRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    fallbackRenderer.outputColorSpace = THREE.SRGBColorSpace;
    scene.environment = createFromvilleEnvironment(fallbackRenderer);
    scene.environmentIntensity = 0.72;
    postprocessing = createPostProcessing(fallbackRenderer, scene, camera, { isMobile });
  }
  applyPixelRatio('auto');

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

  setProgress(72, 'Loading sculpted vehicle & character kits…');
  await Promise.allSettled([preloadVehicleKit(), preloadCharacterKit()]);

  setProgress(76, 'Constructing 24 canonical town landmarks…');
  await nextFrame();
  const landmarks = buildTownLandmarks(textures);
  if (landmarks.readyPromises?.length) {
    setProgress(82, 'Loading high-detail Blender buildings…');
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

  setProgress(97, 'Applying universal PBR textures, shading & valley atmosphere…');
  await nextFrame();
  const blueWindowSet = new Set([landmarks.windowMat]);
  const initialAudit = enhanceSceneMaterialsAndShading(scene, { blueWindowSet });

  const atmosphere = createAtmosphere(scene, fallbackRenderer || rendererProxy, {
    windowMat: landmarks.windowMat,
    blueWindowSet,
    signGlowMats: landmarks.signGlowMats,
    lampBulbMaterial: roadNet.lampBulbMaterial,
    lampConeMaterial: roadNet.lampConeMaterial,
    lampPoolMaterial: roadNet.lampPoolMaterial,
    streetLampPositions: roadNet.streetLampPositions,
    warmLightAnchors: landmarks.warmLightAnchors,
    virtualLights,
    roadMaterials: initialAudit.roadMaterials,
    soundscape,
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

  // Final project-wide pass after underground tunnels, The Box, player, NPCs, monsters, weapons,
  // talismans, corpses, and cutscene meshes are attached so 100% of models have base color, texture & shading!
  const materialAudit = enhanceSceneMaterialsAndShading(scene, { blueWindowSet });

  if (pcEngine) {
    setProgress(99, 'Bridging world into PlayCanvas Clustered Lighting & CameraFrame…');
    await nextFrame();
    pcEngine.scanAndBridgeScene(scene);
    pcEngine.registerWorldClusteredLights({
      streetLampPositions: roadNet.streetLampPositions,
      virtualLights,
    });
    pcEngine.setQuality(initialQuality);
  }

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

  // Load & apply saved visual, shading & HD/SD resource preferences
  const defaultVisualSettings = {
    colorGrade: 'netflix',
    shading: isMobile ? 'medium' : 'high',
    hdResources: true,
    bloom: true,
    grain: true,
  };
  let visualSettings = { ...defaultVisualSettings };
  try {
    const raw = localStorage.getItem('from_visual_settings');
    if (raw) visualSettings = { ...defaultVisualSettings, ...JSON.parse(raw) };
  } catch {}

  const applyVisualSettings = (next) => {
    visualSettings = { ...visualSettings, ...next };
    try {
      localStorage.setItem('from_visual_settings', JSON.stringify(visualSettings));
    } catch {}
    const qMode = !visualSettings.hdResources ? 'low' : visualSettings.shading === 'high' ? 'high' : 'auto';
    applyPixelRatio(qMode);
    if (fallbackRenderer) {
      fallbackRenderer.shadowMap.enabled = visualSettings.shading !== 'off';
      fallbackRenderer.shadowMap.type =
        visualSettings.shading === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      fallbackRenderer.shadowMap.needsUpdate = true;
    }
    atmosphere.setShadowQuality(visualSettings.shading === 'high' && visualSettings.hdResources ? 'high' : 'low');
    pcEngine?.setVisualSettings?.(visualSettings);
    postprocessing?.setVisualSettings?.(visualSettings);
  };
  applyVisualSettings(visualSettings);

  hud = new TownHUD({
    controller,
    atmosphere,
    soundscape,
    talismans,
    monsters,
    npcs,
    story,
    introCutscene,
    initialVisualSettings: visualSettings,
    onVisualSettingsChange: applyVisualSettings,
    onQualityChange: (mode) => {
      const effective = mode === 'auto' ? (isMobile ? 'low' : 'high') : mode;
      if (fallbackRenderer) {
        fallbackRenderer.shadowMap.type =
          mode === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      }
      applyPixelRatio(mode);
      atmosphere.setShadowQuality(effective);
      pcEngine?.setQuality(effective);
    },
  });

  setProgress(
    100,
    `Ready · PlayCanvas v2 Clustered + Three.js · ${foliage.treeCount.toLocaleString()} conifers · 24 landmarks`
  );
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
    playcanvas: pcEngine,
    postprocessing,
    materialAudit,
    streetLampCount: roadNet.streetLampPositions.length,
    windowMaterialCount: blueWindowSet.size,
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

  // Handle window resize & mobile orientation changes (rAF-debounced & preserves manual quality mode!)
  let resizeRaf = 0;
  let lastResizeW = window.innerWidth;
  let lastResizeH = window.innerHeight;
  window.addEventListener('resize', () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w === lastResizeW && h === lastResizeH) return;
      lastResizeW = w;
      lastResizeH = h;
      camera.aspect = w / h;
      camera.fov = w < h ? 70 : 60;
      camera.updateProjectionMatrix();
      applyPixelRatio(currentQualityMode);
    });
  });

  // Unified Engine-on-Engine Frame Step: Three.js runs world/physics/AI simulation,
  // then PlayCanvas v2.25 executes GPU Clustered Lighting & CameraFrame HDR Post-FX!
  const clock = new THREE.Clock();
  let elapsed = 0;
  let drsFrames = 0;
  let drsAccum = 0;
  let drsCooldown = 1.5;
  let frameCount = 0;
  let lastStepDt = 0.016;

  function stepSimulation(rawDt) {
    const dt = Math.min(rawDt, 0.05);
    lastStepDt = dt;
    elapsed += dt;
    frameCount++;

    // Adaptive Dynamic Resolution Scaler with hysteresis & cooldown (eliminates shimmer/rebuild spikes!)
    if (controller.active && currentQualityMode === 'auto' && rawDt > 0 && rawDt < 0.2) {
      if (drsCooldown > 0) {
        drsCooldown -= rawDt;
      } else {
        drsFrames++;
        drsAccum += rawDt;
        if (drsAccum >= 1.8) {
          const avgFps = drsFrames / drsAccum;
          const maxAuto = Math.min(nativeDpr, isMobile ? 1.5 : 2.0);
          const minAuto = Math.min(nativeDpr, isMobile ? 0.95 : 1.05);
          if (avgFps < 40 && activeDpr > minAuto + 0.05) {
            applyPixelRatio('auto', Math.max(minAuto, Number((activeDpr - 0.15).toFixed(2))));
            drsCooldown = 2.6;
          } else if (avgFps > 57 && activeDpr < maxAuto - 0.05) {
            applyPixelRatio('auto', Math.min(maxAuto, Number((activeDpr + 0.1).toFixed(2))));
            drsCooldown = 3.2;
          }
          drsFrames = 0;
          drsAccum = 0;
        }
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
      if (fallbackRenderer && frameCount % 2 === 0) {
        fallbackRenderer.shadowMap.needsUpdate = true;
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
    camera.updateMatrixWorld(true);
  }

  if (pcEngine) {
    pcEngine.app.on('update', (rawDt) => {
      stepSimulation(rawDt);
      pcEngine.syncFromThree({
        threeScene: scene,
        threeCamera: camera,
        atmosphere,
        sunThreeLight: atmosphere.sunLight,
        hemiThreeLight: atmosphere.hemiLight,
        dt: lastStepDt,
        elapsed,
      });
    });
    pcEngine.app.start();
  } else {
    function fallbackAnimate() {
      requestAnimationFrame(fallbackAnimate);
      stepSimulation(clock.getDelta());
      postprocessing.render(elapsed);
    }
    fallbackAnimate();
  }
}

initWorld().catch((err) => {
  console.error('Failed to initialize FROM Layer 1:', err);
  loadingStatus.textContent = `Init error: ${err.message}`;
});