import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const SHARED_GLTF_LOADER = new GLTFLoader();

/**
 * Builds the exact enterable FROM / Mel's / Tian-Chen's Diner using the detailed
 * Blender-authored GLB asset (`/models/diner.glb`), wired with full walkable floors,
 * colliders, 4 interactive hinged doors, spinning ceiling fans, dusk/night neon &
 * interior lighting, Booth #2 auto-playing radio, and booth seating.
 */
export function buildExactDiner(lm, baseY, _textures) {
  const root = new THREE.Group();
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = lm.rotY; // Math.PI -> +Z local faces North onto Main Street!
  root.name = 'Landmark_diner_exact';
  root.userData.dynamic = true;

  const FLOOR_Y = 0.62;
  const CEIL_Y = 3.68;

  // Helpers converting local (lx, lz) -> world (wx, wz) for rotY = Math.PI
  const cosR = Math.cos(lm.rotY);
  const sinR = Math.sin(lm.rotY);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const doors = [];
  const floorZones = [];
  const animatedFans = [];
  const neonGlowMats = [];
  const doorPivotById = new Map();
  const matRefs = {};

  // Helper to register an axis-aligned local collider converted to world space
  const addLocalCollider = (lx, lz, hx, hz, activeFn = null) => {
    const w = toWorld(lx, lz);
    const c = { x: w.x, z: w.z, hx, hz };
    if (activeFn) c.active = activeFn;
    colliders.push(c);
  };

  // Helper to register walkable floor / stair ramp in local bounds
  const addLocalFloorZone = (minX, maxX, minZ, maxZ, heightFn) => {
    floorZones.push({
      containsAndHeight(wx, wz) {
        const dx = wx - lm.x;
        const dz = wz - lm.z;
        const lx = dx * cosR - dz * sinR;
        const lz = dx * sinR + dz * cosR;
        if (lx >= minX && lx <= maxX && lz >= minZ && lz <= maxZ) {
          return baseY + heightFn(lx, lz);
        }
        return null;
      },
    });
  };

  // =========================================================================
  // 1. WALKABLE FLOORS, STAIR RAMPS & ROOF ZONE
  // =========================================================================
  // Interior floor zones
  addLocalFloorZone(-9.1, 8.9, -4.5, 4.15, () => FLOOR_Y);
  addLocalFloorZone(-5.5, -1.15, 4.0, 6.5, () => FLOOR_Y);
  addLocalFloorZone(-8.5, 4.3, -9.5, -4.4, () => FLOOR_Y);

  // Curved front entry steps ramp
  addLocalFloorZone(-1.25, 2.1, 4.15, 7.4, (lx, lz) => {
    const dist = Math.hypot(Math.max(0, lx - -1.25), Math.max(0, lz - 4.15));
    const t = Math.max(0, Math.min(1, 1 - (dist - 1.5) / 1.75));
    return t * FLOOR_Y;
  });

  // Side service steps ramp (in front of Door 2 at x = +9.0, z = -3.4)
  addLocalFloorZone(8.9, 10.7, -4.3, -2.5, (lx) => {
    const t = Math.max(0, Math.min(1, 1 - (lx - 9.0) / 1.55));
    return t * FLOOR_Y;
  });

  // Back storage exit steps ramp (in front of Door 4 at x = -1.8, z = -9.6)
  addLocalFloorZone(-2.8, -0.8, -11.2, -9.5, (_lx, lz) => {
    const t = Math.max(0, Math.min(1, 1 - (-9.6 - lz) / 1.45));
    return t * FLOOR_Y;
  });

  // Walkable solid Diner roof (prevents falling through roof)
  floorZones.push({
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const onMainRoof = lx >= -9.3 && lx <= 9.1 && lz >= -4.7 && lz <= 4.3;
      const onBayRoof = lx >= -5.7 && lx <= -1.1 && lz >= 4.2 && lz <= 6.7;
      const onStorageRoof = lx >= -9.3 && lx <= 4.5 && lz >= -8.6 && lz <= -4.6;
      if (onMainRoof || onBayRoof || onStorageRoof) {
        return baseY + CEIL_Y + 0.34;
      }
      return null;
    },
  });

  // =========================================================================
  // 2. STATIC & INTERIOR COLLIDERS (matching exact Blender GLB layout)
  // =========================================================================
  // Exterior planter & walls
  addLocalCollider(-3.48, 7.22, 2.35, 0.72);
  addLocalCollider(-7.4, 4.2, 1.85, 0.24);
  addLocalCollider(-3.4, 6.6, 2.25, 0.24);
  addLocalCollider(-5.6, 5.4, 0.24, 1.25);
  addLocalCollider(-1.2, 6.36, 0.2, 0.28);
  addLocalCollider(-1.2, 4.44, 0.2, 0.28);
  addLocalCollider(3.9, 4.2, 5.1, 0.24);
  addLocalCollider(9.0, 0.85, 0.24, 3.45);
  addLocalCollider(9.0, -4.35, 0.24, 0.28);
  addLocalCollider(-9.2, -0.2, 0.26, 4.5);

  // Rear divider wall & back storage room exterior walls
  addLocalCollider(-7.02, -4.6, 2.18, 0.24);
  addLocalCollider(2.72, -4.6, 6.28, 0.24);
  addLocalCollider(-8.6, -7.1, 0.24, 2.55);
  addLocalCollider(4.4, -7.1, 0.24, 2.55);
  addLocalCollider(-5.5, -9.6, 3.1, 0.24);
  addLocalCollider(1.6, -9.6, 2.8, 0.24);

  // Dining room interior fixtures
  addLocalCollider(1.3, -1.35, 4.05, 0.52);
  addLocalCollider(1.3, -3.95, 3.85, 0.45);
  addLocalCollider(6.35, -3.4, 0.72, 0.52);
  addLocalCollider(0.7, 3.15, 1.24, 0.6);
  addLocalCollider(3.95, 3.15, 1.24, 0.6);
  addLocalCollider(7.15, 3.15, 1.24, 0.6);
  addLocalCollider(-7.35, 3.1, 1.24, 0.6);
  addLocalCollider(7.65, 0.45, 0.6, 0.6);
  addLocalCollider(-5.4, -3.45, 0.16, 1.15);

  // Back storage room fixtures
  addLocalCollider(-7.9, -7.1, 0.45, 2.1);
  addLocalCollider(-5.2, -8.9, 1.65, 0.45);
  addLocalCollider(1.4, -8.9, 1.85, 0.45);
  addLocalCollider(3.55, -6.2, 0.55, 1.02);
  addLocalCollider(-6.4, -6.4, 0.72, 0.6);

  // =========================================================================
  // 3. FOUR INTERACTIVE HINGED DOORS (Synchronous Pivots for Talismans)
  // =========================================================================
  const registerHingedDoor = ({ id, label, hingeX, hingeZ, width, orientation, swingDir, chime }) => {
    const pivot = new THREE.Group();
    pivot.userData.dynamic = true;
    pivot.position.set(hingeX, FLOOR_Y, hingeZ);
    root.add(pivot);
    doorPivotById.set(id, pivot);

    const isX = orientation === 'x-wall';
    const doorCenterLocal = isX
      ? { x: hingeX, z: hingeZ + width * 0.5 }
      : { x: hingeX + width * 0.5, z: hingeZ };
    const worldCenter = toWorld(doorCenterLocal.x, doorCenterLocal.z);

    const doorObj = {
      id,
      label,
      isOpen: false,
      openAmount: 0,
      pivot,
      maxAngle: swingDir * 1.62,
      worldPos: new THREE.Vector3(worldCenter.x, baseY + FLOOR_Y + 1.15, worldCenter.z),
      chime,
      toggle() {
        this.isOpen = !this.isOpen;
        return this.isOpen;
      },
      update(dt) {
        const target = this.isOpen ? 1 : 0;
        this.openAmount += (target - this.openAmount) * Math.min(1, dt * 8.5);
        this.pivot.rotation.y = this.openAmount * this.maxAngle;
      },
    };

    addLocalCollider(
      doorCenterLocal.x,
      doorCenterLocal.z,
      isX ? 0.2 : width * 0.5,
      isX ? width * 0.5 : 0.2,
      () => doorObj.openAmount < 0.4
    );

    doors.push(doorObj);
    return doorObj;
  };

  registerHingedDoor({
    id: 'diner_front_door',
    label: 'Diner Front Door',
    hingeX: -1.2,
    hingeZ: 4.78,
    width: 1.24,
    orientation: 'x-wall',
    swingDir: 1,
    chime: true,
  });

  registerHingedDoor({
    id: 'diner_side_door',
    label: 'Diner Side Door',
    hingeX: 9.0,
    hingeZ: -4.02,
    width: 1.24,
    orientation: 'x-wall',
    swingDir: -1,
    chime: false,
  });

  registerHingedDoor({
    id: 'diner_storage_door',
    label: 'Back Storage Room Door',
    hingeX: -4.85,
    hingeZ: -4.6,
    width: 1.3,
    orientation: 'z-wall',
    swingDir: 1,
    chime: false,
  });

  registerHingedDoor({
    id: 'diner_back_exit',
    label: 'Storage Back Exit Door',
    hingeX: -2.4,
    hingeZ: -9.6,
    width: 1.2,
    orientation: 'z-wall',
    swingDir: -1,
    chime: false,
  });

  // =========================================================================
  // 4. EERIE AUTO-PLAYING WINDOW-SIDE DINER RADIO & BOOTH SEATING
  // =========================================================================
  const radioX = 3.95;
  const radioZ = 3.46;
  const radioY = FLOOR_Y + 0.79;
  const radioWorld = toWorld(radioX, radioZ);
  let radioPlaying = false;
  let radioAutoTimer = 12 + Math.random() * 12;
  let radioNoteTimer = 0;
  let radioNoteIdx = 0;
  const radioMelody = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 329.63, 246.94];

  const dinerRadioDoor = {
    id: 'diner_auto_radio',
    label: 'Window Booth Radio',
    isOpen: false,
    chime: false,
    worldPos: new THREE.Vector3(radioWorld.x, baseY + radioY + 0.22, radioWorld.z),
    getPromptText() {
      return radioPlaying ? 'Turn Off Window Radio' : 'Turn On Window Radio';
    },
    toggle() {
      radioPlaying = !radioPlaying;
      this.isOpen = radioPlaying;
      radioAutoTimer = radioPlaying ? 15 + Math.random() * 10 : 20 + Math.random() * 18;
      return radioPlaying;
    },
    update(dt, cameraPos) {
      radioAutoTimer -= dt;
      if (radioAutoTimer <= 0) {
        radioPlaying = !radioPlaying;
        this.isOpen = radioPlaying;
        radioAutoTimer = radioPlaying ? 13 + Math.random() * 9 : 18 + Math.random() * 18;
      }
      if (matRefs.Mat_RadioDial) {
        matRefs.Mat_RadioDial.emissiveIntensity = radioPlaying
          ? 2.4 + Math.sin(performance.now() * 0.012) * 0.4
          : 0.0;
      }

      if (radioPlaying && cameraPos) {
        const dist = Math.hypot(cameraPos.x - radioWorld.x, cameraPos.z - radioWorld.z);
        if (dist < 22) {
          radioNoteTimer -= dt;
          if (radioNoteTimer <= 0) {
            radioNoteTimer = 0.56;
            const ctx = window.__FROM_WORLD__?.soundscape?.ctx;
            if (ctx && ctx.state === 'running') {
              const atten = Math.max(0, 1 - dist / 22);
              const now = ctx.currentTime;
              const osc = ctx.createOscillator();
              const bp = ctx.createBiquadFilter();
              const g = ctx.createGain();
              osc.type = 'sawtooth';
              osc.frequency.setValueAtTime(radioMelody[radioNoteIdx % radioMelody.length], now);
              bp.type = 'bandpass';
              bp.frequency.value = 1150;
              bp.Q.value = 3.2;
              g.gain.setValueAtTime(0.0001, now);
              g.gain.linearRampToValueAtTime(0.065 * atten, now + 0.03);
              g.gain.exponentialRampToValueAtTime(0.0008, now + 0.5);
              osc.connect(bp);
              bp.connect(g);
              g.connect(ctx.destination);
              osc.start(now);
              osc.stop(now + 0.52);
            }
            radioNoteIdx++;
          }
        }
      }
    },
  };
  doors.push(dinerRadioDoor);

  const boothLeftW = toWorld(3.12, 3.15);
  const boothRightW = toWorld(4.78, 3.15);
  const boothExitW = toWorld(3.95, 1.85);
  const boothSeats = [
    {
      id: 'diner_booth_west',
      label: 'Diner Booth (Left Bench)',
      eyePos: new THREE.Vector3(boothLeftW.x, baseY + FLOOR_Y + 1.18, boothLeftW.z),
      exitPos: new THREE.Vector3(boothExitW.x, baseY + FLOOR_Y, boothExitW.z),
      forwardYaw: (lm.rotY || 0) - Math.PI * 0.5,
    },
    {
      id: 'diner_booth_east',
      label: 'Diner Booth (Right Bench)',
      eyePos: new THREE.Vector3(boothRightW.x, baseY + FLOOR_Y + 1.18, boothRightW.z),
      exitPos: new THREE.Vector3(boothExitW.x, baseY + FLOOR_Y, boothExitW.z),
      forwardYaw: (lm.rotY || 0) + Math.PI * 0.5,
    },
  ];
  const boothPromptW = toWorld(3.95, 2.35);
  doors.push({
    id: 'diner_booth_sit',
    label: 'Diner Booth',
    isVehicleSeat: true,
    isOpen: false,
    chime: false,
    worldPos: new THREE.Vector3(boothPromptW.x, baseY + FLOOR_Y + 0.85, boothPromptW.z),
    getPromptText(ctrl) {
      return ctrl?.seatedVehicle?.seats === boothSeats ? 'Stand Up from Booth' : 'Sit in Diner Booth';
    },
    toggle(ctrlArg) {
      const ctrl = ctrlArg;
      if (!ctrl?.enterSeat) return false;
      if (ctrl.seatedVehicle?.seats === boothSeats) {
        ctrl.exitSeat();
        return false;
      }
      ctrl.enterSeat({ seats: boothSeats, seatIndex: 0, currentSeat: boothSeats[0] });
      return true;
    },
    update() {},
  });

  // =========================================================================
  // 5. DEDICATED INTERIOR WARM LIGHTING (extracted into virtualLights by main.js)
  // =========================================================================
  const diningLight = new THREE.PointLight(0xffcb80, 14, 22, 1.6);
  diningLight.position.set(0.5, CEIL_Y - 0.7, 0.8);
  root.add(diningLight);

  const counterLight = new THREE.PointLight(0xffe0aa, 12, 18, 1.6);
  counterLight.position.set(2.0, CEIL_Y - 0.8, -2.4);
  root.add(counterLight);

  const storageLight = new THREE.PointLight(0xffd291, 9, 14, 1.7);
  storageLight.position.set(-2.2, CEIL_Y - 0.75, -7.0);
  root.add(storageLight);

  const neonSpillLight = new THREE.PointLight(0xff4234, 0, 16, 1.8);
  neonSpillLight.position.set(-2.4, CEIL_Y + 0.3, 6.2);
  root.add(neonSpillLight);

  const frontLightWorld = toWorld(-2.4, 6.8);

  // =========================================================================
  // 6. ASYNC BLENDER GLB LOADER & MATERIAL / DOOR / FAN WIRING
  // =========================================================================
  const TRANSPARENT_MAT_NAMES = new Set(['Mat_Glass', 'Mat_Blinds', 'Mat_WaterJug']);
  const GLOW_MAT_NAMES = new Set([
    'Mat_RedNeon',
    'Mat_OpenNeon',
    'Mat_WarmGlobe',
    'Mat_MelsSign',
    'Mat_FridgeGlow',
    'Mat_RadioDial',
  ]);
  const EMISSIVE_HEX_INIT = {
    Mat_InteriorWall: 0x614420,
    Mat_StorageWall: 0x4f381b,
    Mat_Ceiling: 0x6b4b22,
    Mat_Glass: 0xffb34d,
    Mat_RadioDial: 0xff9b32,
    Mat_RedNeon: 0xff281b,
    Mat_OpenNeon: 0x2ec8ff,
    Mat_WarmGlobe: 0xffab4a,
    Mat_FridgeGlow: 0xfff5e4,
  };

  const hasTransparentAncestor = (obj) => {
    let cur = obj;
    while (cur) {
      if (cur.name && cur.name.includes('Diner_Transparent')) return true;
      cur = cur.parent;
    }
    return false;
  };

  const loadPromise = SHARED_GLTF_LOADER.loadAsync('./models/diner.glb')
    .then((gltf) => {
      const model = gltf.scene;

      // Configure materials & shadow flags across all loaded meshes
      model.traverse((node) => {
        if (!node.isMesh) return;
        const isTransNode = hasTransparentAncestor(node);
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        let anyTrans = isTransNode;
        let anyGlow = false;

        for (let i = 0; i < mats.length; i++) {
          const mat = mats[i];
          if (!mat) continue;
          if (mat.name) {
            matRefs[mat.name] = mat;
            if (EMISSIVE_HEX_INIT[mat.name] !== undefined && mat.emissive) {
              mat.emissive.setHex(EMISSIVE_HEX_INIT[mat.name]);
            }
          }
          if (TRANSPARENT_MAT_NAMES.has(mat.name)) {
            anyTrans = true;
            mat.transparent = true;
            mat.depthWrite = false;
            mat.side = THREE.DoubleSide;
            if (mat.name === 'Mat_Glass') {
              mat.color.setHex(0x2c3134);
              mat.opacity = 0.34;
            }
          }
          if (GLOW_MAT_NAMES.has(mat.name)) {
            anyGlow = true;
            if (!neonGlowMats.includes(mat)) neonGlowMats.push(mat);
          }
        }

        if (anyTrans) {
          node.castShadow = false;
          node.receiveShadow = false;
          node.renderOrder = 2;
        } else if (anyGlow) {
          node.castShadow = false;
          node.receiveShadow = true;
        } else {
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });

      // Reparent 4 hinged door leaves into their synchronous pivot groups
      for (const [doorId, pivot] of doorPivotById.entries()) {
        const leafNode = model.getObjectByName(`DoorLeaf_${doorId}`);
        if (leafNode) {
          leafNode.removeFromParent();
          leafNode.position.set(0, 0, 0);
          leafNode.rotation.set(0, 0, 0);
          leafNode.scale.set(1, 1, 1);
          pivot.add(leafNode);
        }
      }

      // Hook up the 2 dynamic ceiling fan spinners
      for (const fanName of ['CeilingFan_1', 'CeilingFan_2']) {
        const fanObj = model.getObjectByName(fanName);
        if (fanObj) {
          fanObj.userData.dynamic = true;
          animatedFans.push(fanObj);
        }
      }

      root.add(model);
    })
    .catch((err) => {
      console.error('Failed to load ./models/diner.glb:', err);
    });

  return {
    root,
    colliders,
    doors,
    floorZones,
    neonGlowMats,
    neonSpillLight,
    loadPromise,
    warmLightAnchor: new THREE.Vector3(frontLightWorld.x, baseY + 4.4, frontLightWorld.z),
    update(dt, timeMode, cameraPos) {
      const dx = cameraPos ? cameraPos.x - lm.x : 0;
      const dz = cameraPos ? cameraPos.z - lm.z : 0;
      const distSq = dx * dx + dz * dz;

      if (distSq < 46 * 46) {
        for (let i = 0; i < animatedFans.length; i++) {
          animatedFans[i].rotation.y += dt * (i === 0 ? 1.8 : -1.5);
        }
      }
      for (let i = 0; i < doors.length; i++) {
        doors[i].update?.(dt, cameraPos);
      }

      const isNight = timeMode === 'night';
      const isDusk = timeMode === 'dusk';
      const nearInterior = isNight || isDusk || distSq < 28 * 28;
      diningLight.visible = nearInterior;
      counterLight.visible = nearInterior;
      storageLight.visible = isNight || isDusk || distSq < 22 * 22;

      const isDark = isNight ? 1.0 : isDusk ? 0.68 : 0.14;
      if (matRefs.Mat_RedNeon) {
        matRefs.Mat_RedNeon.emissiveIntensity = 0.55 + isDark * 2.6;
      }
      if (matRefs.Mat_OpenNeon) {
        matRefs.Mat_OpenNeon.emissiveIntensity = 0.7 + isDark * 2.0;
      }
      neonSpillLight.visible = isNight || isDusk;
      neonSpillLight.intensity = isDark * 16;

      diningLight.intensity = isNight ? 20 : isDusk ? 16 : 11;
      counterLight.intensity = isNight ? 17 : isDusk ? 14 : 9;
      storageLight.intensity = isNight ? 14 : 10;

      if (matRefs.Mat_InteriorWall) {
        matRefs.Mat_InteriorWall.emissiveIntensity = isNight ? 0.65 : isDusk ? 0.28 : 0.0;
      }
      if (matRefs.Mat_StorageWall) {
        matRefs.Mat_StorageWall.emissiveIntensity = isNight ? 0.45 : isDusk ? 0.2 : 0.0;
      }
      if (matRefs.Mat_Ceiling) {
        matRefs.Mat_Ceiling.emissiveIntensity = isNight ? 0.72 : isDusk ? 0.3 : 0.0;
      }
      if (matRefs.Mat_Glass) {
        matRefs.Mat_Glass.emissiveIntensity = isNight ? 0.45 : isDusk ? 0.2 : 0.04;
      }
    },
  };
}
