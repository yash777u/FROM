import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const SHARED_GLTF_LOADER = new GLTFLoader();

const TRANSPARENT_MAT_NAMES = new Set(['Mat_ClinicGlass']);
const DOUBLE_SIDED_MAT_NAMES = new Set(['Mat_ClinicDrape', 'Mat_ClinicCurtainBlack', 'Mat_ClinicBackdrop']);
const GLOW_MAT_NAMES = new Set([
  'Mat_ClinicFluorTube',
  'Mat_ClinicWarmGlow',
  'Mat_ClinicExitSign',
  'Mat_ClinicAmberLight',
  'Mat_ClinicRedLight',
]);

/**
 * Builds the AAA hyperrealistic FROM Series Clinic / Former Elementary & High School
 * using the Blender-authored GLB asset (`/models/clinic.glb`), preserving:
 *  - All terrain cutouts & multi-level walkable floors (steps, ramp, main hall,
 *    stage + steps, 14-step basement stairwell, and full underground basement)
 *  - Every interior/exterior wall, furniture, prop, monkey bar & Ambulance #45 collider
 *  - All 5 interactive hinged doors + sittable Clinic Chair
 *  - Distance-culled interior props and dusk/night interior lighting
 */
export function buildExactClinic(lm, baseY, _textures) {
  const root = new THREE.Group();
  const rotY = lm.rotY ?? 0;
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = rotY;
  root.name = 'Landmark_clinic_exact';
  root.userData.dynamic = true;

  const W = 28.0; // X: -14.0 .. +14.0
  const D = 18.0; // Z: -9.0 .. +9.0 (+Z = Front facing Clinic road)
  const HW = W * 0.5;
  const HD = D * 0.5;
  const FLOOR_Y = 0.92;
  const CEIL_Y = 4.92;
  const BASEMENT_Y = -2.65;

  const BS_X_TOP = 6.2;
  const BS_X_BOT = 11.4;
  const BS_Z_MIN = 5.4;
  const BS_Z_MAX = 7.6;
  const vestZ = HD - 2.35; // +6.65

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const floorZones = [];
  const doors = [];
  const signGlowMats = [];
  const doorPivotById = new Map();
  const matRefs = {};

  const interiorPropsGroup = new THREE.Group();
  interiorPropsGroup.userData.dynamic = true;
  root.add(interiorPropsGroup);

  const F1_COL = { minY: FLOOR_Y - 0.3, maxY: CEIL_Y + 0.4 };
  const B_COL = { minY: BASEMENT_Y - 0.8, maxY: FLOOR_Y - 0.65 };

  const addLocalCollider = (lx, lz, hx, hz, opts = {}) => {
    const w = toWorld(lx, lz);
    const col = { x: w.x, z: w.z, hx, hz, rotY: opts.rotY ?? rotY };
    if (opts.minY !== undefined) col.minY = baseY + opts.minY;
    if (opts.maxY !== undefined) col.maxY = baseY + opts.maxY;
    if (opts.surfTopY !== undefined) col.surfTopY = baseY + opts.surfTopY;
    if (opts.active) col.active = opts.active;
    colliders.push(col);
    return col;
  };

  const addPartitionColliders = ({ fixedCoord, start, end, doorCenter, doorW = 1.32, colOpts = F1_COL }) => {
    const d1 = doorCenter - doorW * 0.5;
    const d2 = doorCenter + doorW * 0.5;
    const seg1 = d1 - start;
    const seg2 = end - d2;
    if (seg1 > 0.05) {
      addLocalCollider(fixedCoord, start + seg1 * 0.5, 0.14, seg1 * 0.5, colOpts);
    }
    if (seg2 > 0.05) {
      addLocalCollider(fixedCoord, d2 + seg2 * 0.5, 0.14, seg2 * 0.5, colOpts);
    }
  };

  const registerHingedDoor = ({
    id,
    label,
    hingeX,
    hingeZ,
    floorY,
    doorW,
    doorH,
    axis,
    maxAngle,
    colOpts = F1_COL,
  }) => {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, floorY, hingeZ);
    pivot.userData.dynamic = true;
    root.add(pivot);
    doorPivotById.set(id, pivot);

    const dirX = axis === 'z' ? 1 : 0;
    const dirZ = axis === 'z' ? 0 : 1;
    const midW = toWorld(hingeX + dirX * doorW * 0.5, hingeZ + dirZ * doorW * 0.5);

    const doorState = {
      id,
      label,
      isOpen: false,
      openAmount: 0,
      targetOpen: 0,
      chime: false,
      pivot,
      doorW,
      doorH,
      axis,
      worldPos: new THREE.Vector3(midW.x, baseY + floorY + 1.2, midW.z),
      toggle() {
        this.isOpen = !this.isOpen;
        this.targetOpen = this.isOpen ? 1 : 0;
        return this.isOpen;
      },
      update(dt) {
        if (Math.abs(this.openAmount - this.targetOpen) > 0.004) {
          this.openAmount += (this.targetOpen - this.openAmount) * Math.min(1, dt * 7);
          this.pivot.rotation.y = this.openAmount * maxAngle;
        }
      },
    };

    addLocalCollider(
      hingeX + dirX * doorW * 0.5,
      hingeZ + dirZ * doorW * 0.5,
      axis === 'z' ? doorW * 0.5 : 0.16,
      axis === 'z' ? 0.16 : doorW * 0.5,
      { ...colOpts, active: () => doorState.openAmount < 0.45 }
    );
    doors.push(doorState);
    return doorState;
  };

  // =========================================================================
  // 1. WALKABLE FLOOR ZONES (EXACT MATCH WITH ORIGINAL)
  // =========================================================================
  floorZones.push({
    suppressesTerrain(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      return lx >= -HW + 0.15 && lx <= HW - 0.15 && lz >= -HD + 0.15 && lz <= HD - 0.15;
    },
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const heights = [];

      // Front wide concrete steps
      if (lx >= -4.2 && lx <= 1.2 && lz >= HD - 0.15 && lz <= HD + 2.2) {
        const t = Math.max(0, Math.min(1, 1 - (lz - HD) / 2.15));
        heights.push(baseY + t * FLOOR_Y);
      }
      // Wheelchair ramp along front-right
      if (lx >= 1.2 && lx <= 8.2 && lz >= HD - 0.15 && lz <= HD + 1.8) {
        const t = Math.max(0, Math.min(1, 1 - (lx - 1.2) / 7.0));
        heights.push(baseY + t * FLOOR_Y);
      }

      const inBuilding = lx >= -HW + 0.1 && lx <= HW - 0.1 && lz >= -HD + 0.1 && lz <= HD - 0.1;
      const inBSHole = lx > BS_X_TOP + 0.04 && lx < BS_X_BOT - 0.04 && lz > BS_Z_MIN + 0.04 && lz < BS_Z_MAX - 0.04;

      if (inBuilding && !inBSHole) heights.push(baseY + FLOOR_Y);

      // West School Stage (+0.74m) + steps
      if (lx >= -13.7 && lx <= -9.8 && lz >= -5.2 && lz <= 5.2) {
        heights.push(baseY + FLOOR_Y + 0.74);
      } else if (lx > -9.8 && lx <= -8.9 && lz >= -4.4 && lz <= 4.4) {
        const t = Math.max(0, Math.min(1, (-8.9 - lx) / 0.9));
        heights.push(baseY + FLOOR_Y + t * 0.74);
      }

      // Underground Basement Staircase Ramp
      if (lx >= BS_X_TOP - 0.2 && lx <= BS_X_BOT + 0.2 && lz >= BS_Z_MIN && lz <= BS_Z_MAX) {
        const t = Math.max(0, Math.min(1, (BS_X_BOT - lx) / (BS_X_BOT - BS_X_TOP)));
        heights.push(baseY + BASEMENT_Y + t * (FLOOR_Y - BASEMENT_Y));
      }

      // Underground Clinic Basement Floor
      if (inBuilding) heights.push(baseY + BASEMENT_Y);

      return heights.length > 0 ? heights : null;
    },
  });

  // =========================================================================
  // 2. STATIC COLLIDERS (EXACT 1:1 PRESERVATION)
  // =========================================================================
  // Basement outer walls & roof slab
  addLocalCollider(0, HD - 0.1, HW, 0.28, B_COL);
  addLocalCollider(0, -HD + 0.1, HW, 0.28, B_COL);
  addLocalCollider(-HW + 0.1, 0, 0.28, HD, B_COL);
  addLocalCollider(HW - 0.1, 0, 0.28, HD, B_COL);
  addLocalCollider(0, 0, HW + 0.5, HD + 0.5, { minY: CEIL_Y - 0.12, maxY: CEIL_Y + 0.9 });

  // Ground-floor exterior shell walls & wheelchair ramp railing
  addLocalCollider(-9.2, HD, 4.8, 0.22, F1_COL);
  addLocalCollider(-4.4, HD - 1.2, 0.2, 1.2, F1_COL);
  addLocalCollider(1.2, HD - 1.2, 0.2, 1.2, F1_COL);
  addLocalCollider(-3.45, vestZ, 1.85 * 0.5, 0.18, F1_COL);
  addLocalCollider(0.25, vestZ, 1.85 * 0.5, 0.18, F1_COL);
  addLocalCollider(7.6, HD, 6.4, 0.22, F1_COL);
  addLocalCollider(4.7, HD + 1.72, 3.55, 0.12, { minY: -0.2, maxY: FLOOR_Y + 1.2 });
  addLocalCollider(-HW, 0, 0.24, HD, F1_COL);
  addLocalCollider(HW, 0, 0.24, HD, F1_COL);
  addLocalCollider(0, -HD, HW, 0.24, F1_COL);

  // East Wing Spine Partitions & Cross Walls
  addPartitionColliders({ fixedCoord: 5.2, start: -HD, end: -2.4, doorCenter: -5.6, doorW: 1.32, colOpts: F1_COL });
  addPartitionColliders({ fixedCoord: 5.2, start: -2.4, end: 4.0, doorCenter: 0.8, doorW: 1.32, colOpts: F1_COL });
  addPartitionColliders({ fixedCoord: 5.2, start: 4.0, end: HD, doorCenter: 6.5, doorW: 1.36, colOpts: F1_COL });
  addLocalCollider(5.2 + (HW - 5.2) * 0.5, -2.4, (HW - 5.2) * 0.5, 0.14, F1_COL);
  addLocalCollider(5.2 + (HW - 5.2) * 0.5, 4.0, (HW - 5.2) * 0.5, 0.14, F1_COL);

  // Main Hall Furniture
  for (const rowX of [-6.4, -5.0]) {
    addLocalCollider(rowX, -2.85, 0.28, 1.15, { ...F1_COL, surfTopY: FLOOR_Y + 0.5 });
    addLocalCollider(rowX, 2.55, 0.28, 1.15, { ...F1_COL, surfTopY: FLOOR_Y + 0.5 });
  }
  addLocalCollider(-1.2, 1.4, 1.12, 0.78, { ...F1_COL, surfTopY: FLOOR_Y + 0.55 });
  addLocalCollider(-3.15, 1.4, 0.48, 0.46, F1_COL);
  const tabX = 1.8;
  const tabZ = -3.4;
  addLocalCollider(tabX, tabZ, 0.78, 0.78, { ...F1_COL, surfTopY: FLOOR_Y + 0.78 });
  addLocalCollider(-6.4, 6.8, 1.24, 0.42, { ...F1_COL, surfTopY: FLOOR_Y + 1.0 });

  // Kristi's Sleeping Room & Medical Exam Room
  addLocalCollider(11.4, -5.8, 1.2, 0.86, { ...F1_COL, surfTopY: FLOOR_Y + 0.52 });
  addLocalCollider(8.2, -8.4, 0.78, 0.36, F1_COL);
  addLocalCollider(10.2, 0.8, 1.12, 0.46, { ...F1_COL, surfTopY: FLOOR_Y + 0.86 });
  addLocalCollider(13.35, -1.1, 0.32, 0.96, F1_COL);
  addLocalCollider(9.0, 3.2, 0.82, 0.44, { ...F1_COL, surfTopY: FLOOR_Y + 0.8 });

  // Basement Stairwell Cheek Walls & Underground Basement Hall
  const bsRun = BS_X_BOT - BS_X_TOP;
  for (const side of [-1, 1]) {
    const wz = side < 0 ? BS_Z_MIN - 0.16 : BS_Z_MAX + 0.16;
    addLocalCollider((BS_X_TOP + BS_X_BOT) * 0.5, wz, bsRun * 0.5, 0.14, {
      minY: BASEMENT_Y - 0.5,
      maxY: FLOOR_Y - 0.2,
    });
  }
  addLocalCollider(2.2, -1.2, 1.18, 0.54, { ...B_COL, surfTopY: BASEMENT_Y + 0.91 });
  addLocalCollider(2.2, 0.35, 0.46, 0.32, B_COL);
  for (const [px, pz] of [[-2.0, -3.5], [-2.0, 3.5], [6.5, -3.5]]) {
    addLocalCollider(px, pz, 0.28, 0.28, B_COL);
  }
  addLocalCollider(12.2, -7.2, 1.0, 0.9, B_COL);
  for (const rx of [-2.0, 1.4, 4.8]) {
    addLocalCollider(rx, -8.2, 1.14, 0.34, B_COL);
  }
  addPartitionColliders({ fixedCoord: -5.5, start: -HD, end: -1.2, doorCenter: -5.0, doorW: 1.32, colOpts: B_COL });
  addLocalCollider(-9.75, -1.2, 4.25, 0.16, B_COL);
  addLocalCollider(-11.6, -6.4, 1.12, 0.68, { ...B_COL, surfTopY: BASEMENT_Y + 0.5 });
  addLocalCollider(-8.5, -8.35, 0.74, 0.3, B_COL);

  // Exterior Monkey Bars & Parked T.R.O.Y. Ambulance #45
  const mbX = -16.8;
  const mbZ = 3.0;
  addLocalCollider(mbX, mbZ - 1.75, 0.5, 0.14, { minY: -0.2, maxY: 2.55 });
  addLocalCollider(mbX, mbZ + 1.75, 0.5, 0.14, { minY: -0.2, maxY: 2.55 });
  const ambWorld = toWorld(14.5, 11.8);
  colliders.push({ x: ambWorld.x, z: ambWorld.z, hx: 1.3, hz: 3.1, rotY: rotY - 0.38 });

  // =========================================================================
  // 3. SYNCHRONOUS 5 INTERACTIVE HINGED DOORS + SITTABLE CLINIC CHAIR
  // =========================================================================
  registerHingedDoor({
    id: 'clinic_front_door',
    label: 'Clinic Front Door',
    hingeX: -2.45,
    hingeZ: vestZ,
    floorY: FLOOR_Y,
    doorW: 1.7,
    doorH: 2.3,
    axis: 'z',
    maxAngle: -1.52,
    colOpts: F1_COL,
  });
  registerHingedDoor({
    id: 'clinic_bedroom_door',
    label: 'Clinic Sleeping Room Door',
    hingeX: 5.2,
    hingeZ: -6.26,
    floorY: FLOOR_Y,
    doorW: 1.32,
    doorH: 2.25,
    axis: 'x',
    maxAngle: 1.52,
    colOpts: F1_COL,
  });
  registerHingedDoor({
    id: 'clinic_exam_door',
    label: 'Medical Exam Room Door',
    hingeX: 5.2,
    hingeZ: 0.14,
    floorY: FLOOR_Y,
    doorW: 1.32,
    doorH: 2.25,
    axis: 'x',
    maxAngle: 1.52,
    colOpts: F1_COL,
  });
  registerHingedDoor({
    id: 'clinic_basement_door',
    label: 'Clinic Basement Door',
    hingeX: 5.2,
    hingeZ: 5.82,
    floorY: FLOOR_Y,
    doorW: 1.36,
    doorH: 2.25,
    axis: 'x',
    maxAngle: -1.52,
    colOpts: F1_COL,
  });
  registerHingedDoor({
    id: 'clinic_basement_sleep_door',
    label: 'Basement Sleeping Room Door',
    hingeX: -5.5,
    hingeZ: -5.66,
    floorY: BASEMENT_Y,
    doorW: 1.32,
    doorH: 2.15,
    axis: 'x',
    maxAngle: -1.52,
    colOpts: B_COL,
  });

  // Sittable Clinic Chair beside Round Wooden Table
  const chX = tabX - 0.98;
  const clSeatW = toWorld(chX, tabZ);
  const clExitW = toWorld(tabX - 1.65, tabZ);
  const clSeat = {
    label: 'Clinic Chair',
    eyePos: new THREE.Vector3(clSeatW.x, baseY + FLOOR_Y + 1.24, clSeatW.z),
    exitPos: new THREE.Vector3(clExitW.x, baseY + FLOOR_Y, clExitW.z),
    forwardYaw: rotY - Math.PI * 0.5,
  };
  doors.push({
    id: 'clinic_table_seat',
    isVehicleSeat: true,
    maxRange: 1.6,
    label: 'Clinic Chair',
    isOpen: false,
    chime: false,
    worldPos: new THREE.Vector3(clSeatW.x, baseY + FLOOR_Y + 0.75, clSeatW.z),
    getPromptText(ctrl) {
      return ctrl?.seatedVehicle?.currentSeat === clSeat ? 'Stand Up from Chair' : 'Sit in Clinic Chair';
    },
    toggle(ctrl) {
      if (!ctrl?.enterSeat) return false;
      if (ctrl.seatedVehicle?.currentSeat === clSeat) {
        ctrl.exitSeat();
        return false;
      }
      ctrl.enterSeat({ seats: [clSeat], seatIndex: 0, currentSeat: clSeat });
      return true;
    },
    update() {},
  });

  // =========================================================================
  // 4. INTERIOR & BASEMENT LIGHTING
  // =========================================================================
  const interiorLights = [];
  const addLight = (hex, intensity, distance, lx, ly, lz, baseIntensity = intensity) => {
    const l = new THREE.PointLight(hex, intensity, distance, 1.45);
    l.position.set(lx, ly, lz);
    root.add(l);
    interiorLights.push({ light: l, baseIntensity });
    return l;
  };
  addLight(0xffdfb0, 12, 12, 12.2, BASEMENT_Y + 2.5, 6.2); // Stairwell landing
  addLight(0xeef6e8, 16, 26, -3.5, CEIL_Y - 0.65, 0.0);    // Main Hall
  addLight(0xffdfb0, 12, 16, 9.6, CEIL_Y - 0.75, -5.6);    // Kristi's Bedroom
  addLight(0xf0faf8, 14, 16, 9.6, CEIL_Y - 0.75, 0.8);     // Medical Exam Room
  addLight(0xe4f3f0, 16, 22, 2.2, FLOOR_Y - 1.45, -1.2);   // Underground Big Hall
  addLight(0xffcf88, 11, 14, -10.2, BASEMENT_Y + 2.65, -5.4); // Underground Sleeping Room

  // =========================================================================
  // 5. ASYNC BLENDER GLB LOADING & PIVOT WIRING
  // =========================================================================
  const loadPromise = SHARED_GLTF_LOADER.loadAsync('./models/clinic.glb')
    .then((gltf) => {
      const model = gltf.scene;
      model.userData.dynamic = true;

      model.traverse((node) => {
        node.userData.dynamic = true;
        if (!node.isMesh) return;

        const mats = Array.isArray(node.material) ? node.material : [node.material];
        let anyTrans = false;
        let anyGlow = false;

        for (const mat of mats) {
          if (!mat) continue;
          if (mat.name) matRefs[mat.name] = mat;

          if (TRANSPARENT_MAT_NAMES.has(mat.name)) {
            anyTrans = true;
            mat.transparent = true;
            mat.depthWrite = false;
            mat.side = THREE.DoubleSide;
            if (mat.name === 'Mat_ClinicGlass') {
              mat.color.setHex(0x2c3134);
              mat.emissive.setHex(0xffb85c);
              mat.opacity = 0.36;
            }
          } else if (DOUBLE_SIDED_MAT_NAMES.has(mat.name)) {
            mat.side = THREE.DoubleSide;
          }
          if (GLOW_MAT_NAMES.has(mat.name)) {
            anyGlow = true;
            if (mat.name === 'Mat_ClinicExitSign') {
              signGlowMats.push(mat);
            }
          }
        }

        if (anyTrans) {
          node.castShadow = false;
          node.receiveShadow = false;
          node.renderOrder = 2;
        } else if (anyGlow) {
          node.castShadow = false;
          node.receiveShadow = false;
        } else {
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });

      // Reparent all 5 hinged door leaves into synchronous pivot groups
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

      // Move interior props into distance-culled group for smooth FPS from town
      const propsNode = model.getObjectByName('Clinic_Interior_Props');
      if (propsNode) {
        propsNode.removeFromParent();
        interiorPropsGroup.add(propsNode);
      }

      root.add(model);
    })
    .catch((err) => {
      console.error('Failed to load ./models/clinic.glb:', err);
    });

  const frontAnchor = toWorld(-1.5, HD + 3.0);

  return {
    root,
    colliders,
    floorZones,
    doors,
    signGlowMats,
    loadPromise,
    warmLightAnchor: new THREE.Vector3(frontAnchor.x, baseY + 3.8, frontAnchor.z),
    update(dt, timeMode, cameraPos) {
      for (let i = 0; i < doors.length; i++) {
        doors[i].update?.(dt);
      }

      const dx = cameraPos ? cameraPos.x - lm.x : 0;
      const dz = cameraPos ? cameraPos.z - lm.z : 0;
      const distSq = dx * dx + dz * dz;

      interiorPropsGroup.visible = distSq < 65 * 65;

      const isNight = timeMode === 'night';
      const isDusk = timeMode === 'dusk';
      const lit = isNight || isDusk || distSq < 42 * 42;
      const mult = isNight ? 1.25 : isDusk ? 1.0 : 0.78;
      for (let i = 0; i < interiorLights.length; i++) {
        const entry = interiorLights[i];
        entry.light.visible = lit;
        entry.light.intensity = entry.baseIntensity * mult;
      }

      if (matRefs.Mat_ClinicGlass) {
        matRefs.Mat_ClinicGlass.emissiveIntensity = isNight ? 0.45 : isDusk ? 0.2 : 0.04;
      }
      if (matRefs.Mat_ClinicWarmGlow) {
        matRefs.Mat_ClinicWarmGlow.emissiveIntensity = isNight ? 2.5 : isDusk ? 1.9 : 1.0;
      }
      if (matRefs.Mat_ClinicFluorTube) {
        matRefs.Mat_ClinicFluorTube.emissiveIntensity = isNight ? 2.4 : isDusk ? 1.8 : 1.0;
      }
    },
  };
}
