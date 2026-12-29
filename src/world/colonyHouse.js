import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SHARED_GLTF_LOADER = new GLTFLoader();

/**
 * Builds the AAA hyperrealistic 5-level FROM Series Colony House using the
 * Blender-authored GLB asset (`/models/colony_house.glb`), wired with full
 * walkable floors (Stone Basement -> F1 -> F2 -> F3 Attic -> Level 4 Rooftop),
 * floor-banded colliders, 5 interactive hinged doors, 34 interactive pleated
 * window curtains, sittable dining/basement chairs, distance-culled props,
 * and warm dusk/night interior lighting.
 */
export function buildColonyHouse(lm, baseY, _textures) {
  const root = new THREE.Group();
  const rotY = lm.rotY ?? 0;
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = rotY;
  root.name = 'Landmark_colony_house_exact';
  root.userData.dynamic = true;

  const BASEMENT_Y = -2.65;
  const FLOOR1_Y = 0.85;
  const STORY_H = 3.8;
  const FLOOR2_Y = FLOOR1_Y + STORY_H; // 4.65
  const FLOOR3_Y = FLOOR2_Y + STORY_H; // 8.45
  const MANSARD_H = 3.65;
  const ROOF_Y = FLOOR3_Y + MANSARD_H; // 12.10

  const W = 22.0; // X: -11.0 .. +11.0
  const D = 13.6; // Z: -6.8  .. +6.8
  const F3_HW = 9.8; // Floor 3 X: -9.8 .. +9.8
  const F3_HD = 5.8; // Floor 3 Z: -5.8 .. +5.8

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const absCosR = Math.abs(cosR);
  const absSinR = Math.abs(sinR);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const doors = []; // Interactive doors + interactive window curtains + seats
  const floorZones = [];
  const animatedCurtains = [];
  const doorPivotById = new Map();
  const matRefs = {};

  const interiorDynamicGroup = new THREE.Group();
  interiorDynamicGroup.userData.dynamic = true;
  root.add(interiorDynamicGroup);

  const interiorPropsGroup = new THREE.Group();
  interiorPropsGroup.name = 'Colony_Interior_Props';
  interiorPropsGroup.userData.dynamic = true;
  root.add(interiorPropsGroup);

  // Materials for interactive window curtains (mounted dynamically on interior windows)
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xbc994b, roughness: 0.35, metalness: 0.78 });
  const curtainF1Mat = new THREE.MeshStandardMaterial({ color: 0x69302e, roughness: 0.92, side: THREE.DoubleSide });
  const curtainF2Mat = new THREE.MeshStandardMaterial({ color: 0x3f5363, roughness: 0.92, side: THREE.DoubleSide });
  const curtainF3Mat = new THREE.MeshStandardMaterial({ color: 0x8f5d5c, roughness: 0.92, side: THREE.DoubleSide });

  const addCurtainBox = (w, h, d, x, y, z, mat, parent = interiorPropsGroup) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = false;
    m.receiveShadow = true;
    if (parent !== interiorPropsGroup && parent !== interiorDynamicGroup) {
      m.userData.dynamic = true;
    }
    parent.add(m);
    return m;
  };

  const addLocalCollider = (lx, lz, hx, hz, opts = {}) => {
    const w = toWorld(lx, lz);
    const c = {
      x: w.x,
      z: w.z,
      hx: absCosR * hx + absSinR * hz,
      hz: absSinR * hx + absCosR * hz,
    };
    if (opts.active) c.active = opts.active;
    if (opts.minY !== undefined) c.minY = baseY + opts.minY;
    if (opts.maxY !== undefined) c.maxY = baseY + opts.maxY;
    if (opts.surfTopY !== undefined) c.surfTopY = baseY + opts.surfTopY;
    if (opts.carOnly) c.carOnly = true;
    colliders.push(c);
  };

  // Strictly non-overlapping Y-bands for all 5 walkable levels (Basement -> Rooftop)
  const B_COL = { minY: BASEMENT_Y - 1.0, maxY: FLOOR1_Y - 0.55 };
  const F1_COL = { minY: FLOOR1_Y - 0.55, maxY: FLOOR1_Y + 2.7 };
  const F2_COL = { minY: FLOOR2_Y - 0.85, maxY: FLOOR2_Y + 2.7 };
  const F3_COL = { minY: FLOOR3_Y - 0.85, maxY: FLOOR3_Y + 2.7 };
  const ROOF_COL = { minY: ROOF_Y - 0.85, maxY: ROOF_Y + 4.5 };

  // Helper: Interactive Hinged Door (synchronous pivot for TalismanManager)
  const registerHingedDoor = ({
    id,
    label,
    hingeX,
    hingeZ,
    floorY,
    doorW,
    axis = 'z',
    maxAngle = 1.52,
    colOpts = F1_COL,
  }) => {
    const pivot = new THREE.Group();
    pivot.userData.dynamic = true;
    pivot.position.set(hingeX, floorY, hingeZ);
    root.add(pivot);
    doorPivotById.set(id, pivot);

    const cx = axis === 'z' ? hingeX + doorW * 0.5 : hingeX;
    const cz = axis === 'z' ? hingeZ : hingeZ + doorW * 0.5;
    const wp = toWorld(cx, cz);

    const doorObj = {
      id,
      label,
      isOpen: false,
      openAmount: 0,
      pivot,
      maxAngle,
      worldPos: new THREE.Vector3(wp.x, baseY + floorY + 1.15, wp.z),
      chime: false,
      toggle() {
        this.isOpen = !this.isOpen;
        return this.isOpen;
      },
      update(dt) {
        const target = this.isOpen ? 1 : 0;
        if (Math.abs(target - this.openAmount) > 0.0005) {
          this.openAmount += (target - this.openAmount) * Math.min(1, dt * 7.2);
          this.pivot.rotation.y = this.openAmount * this.maxAngle;
        }
      },
    };
    addLocalCollider(
      cx,
      cz,
      axis === 'z' ? doorW * 0.5 + 0.04 : 0.22,
      axis === 'z' ? 0.22 : doorW * 0.5 + 0.04,
      { ...colOpts, active: () => doorObj.openAmount < 0.45 }
    );
    doors.push(doorObj);
    return doorObj;
  };

  // Helper: Interactive Pleated Victorian Window Curtains
  let curtainCounter = 0;
  const addInteractiveCurtain = ({ cx, floorY, cz, winW, winH, axis, sillH, wallCoord, curtainMat, label = 'Window Curtains' }) => {
    curtainCounter++;
    const inwardSign = wallCoord > 0 ? -1 : 1;
    const drapeW = winW + 0.44;
    const halfW = drapeW * 0.5;
    const drapeH = winH + 0.34;
    const rodY = floorY + sillH + winH + 0.16;
    const drapeMidY = rodY - drapeH * 0.5 - 0.02;
    const leftOffset = 0.255;
    const rightOffset = 0.285;

    if (axis === 'z') {
      const rz = cz + inwardSign * 0.27;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, drapeW + 0.24, 6), brassMat);
      rod.rotation.z = Math.PI * 0.5;
      rod.position.set(cx, rodY, rz);
      interiorDynamicGroup.add(rod);
      addCurtainBox(0.04, 0.04, 0.12, cx - halfW, rodY, cz + inwardSign * 0.21, brassMat);
      addCurtainBox(0.04, 0.04, 0.12, cx + halfW, rodY, cz + inwardSign * 0.21, brassMat);
      addCurtainBox(drapeW + 0.08, 0.14, 0.12, cx, rodY - 0.04, cz + inwardSign * 0.26, curtainMat);
    } else {
      const rx = cx + inwardSign * 0.27;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, drapeW + 0.24, 6), brassMat);
      rod.rotation.x = Math.PI * 0.5;
      rod.position.set(rx, rodY, cz);
      interiorDynamicGroup.add(rod);
      addCurtainBox(0.12, 0.04, 0.04, cx + inwardSign * 0.21, rodY, cz - halfW, brassMat);
      addCurtainBox(0.12, 0.04, 0.04, cx + inwardSign * 0.21, rodY, cz + halfW, brassMat);
      addCurtainBox(0.12, 0.14, drapeW + 0.08, cx + inwardSign * 0.26, rodY - 0.04, cz, curtainMat);
    }

    const leftPivot = new THREE.Group();
    const rightPivot = new THREE.Group();
    leftPivot.userData.dynamic = true;
    rightPivot.userData.dynamic = true;

    const panelW = halfW + 0.02;
    const makeMergedDrape = (isAxisZ, signXDir) => {
      const parts = [];
      const addPartGeo = (w, h, d, ox, oy, oz) => {
        const g = new THREE.BoxGeometry(w, h, d);
        g.translate(ox, oy, oz);
        parts.push(g);
      };
      if (isAxisZ) {
        addPartGeo(panelW, drapeH, 0.026, signXDir * panelW * 0.5, 0, 0);
        for (const f of [0.25, 0.55, 0.82]) {
          addPartGeo(0.04, drapeH - 0.04, 0.016, signXDir * panelW * f, 0, inwardSign * 0.018);
        }
      } else {
        addPartGeo(0.026, drapeH, panelW, 0, 0, signXDir * panelW * 0.5);
        for (const f of [0.25, 0.55, 0.82]) {
          addPartGeo(0.016, drapeH - 0.04, 0.04, inwardSign * 0.018, 0, signXDir * panelW * f);
        }
      }
      const merged = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      const mesh = new THREE.Mesh(merged, curtainMat);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.userData.dynamic = true;
      return mesh;
    };

    if (axis === 'z') {
      leftPivot.position.set(cx - halfW, drapeMidY, cz + inwardSign * leftOffset);
      rightPivot.position.set(cx + halfW, drapeMidY, cz + inwardSign * rightOffset);
      leftPivot.add(makeMergedDrape(true, 1));
      rightPivot.add(makeMergedDrape(true, -1));
    } else {
      leftPivot.position.set(cx + inwardSign * leftOffset, drapeMidY, cz - halfW);
      rightPivot.position.set(cx + inwardSign * rightOffset, drapeMidY, cz + halfW);
      leftPivot.add(makeMergedDrape(false, 1));
      rightPivot.add(makeMergedDrape(false, -1));
    }
    interiorDynamicGroup.add(leftPivot);
    interiorDynamicGroup.add(rightPivot);

    const ix = axis === 'x' ? cx + inwardSign * 0.5 : cx;
    const iz = axis === 'z' ? cz + inwardSign * 0.5 : cz;
    const wp = toWorld(ix, iz);

    const curtainObj = {
      id: `colony_curtain_${curtainCounter}`,
      label,
      isOpen: true,
      openAmount: 1,
      worldPos: new THREE.Vector3(wp.x, baseY + floorY + 1.5, wp.z),
      chime: false,
      toggle() {
        this.isOpen = !this.isOpen;
        return this.isOpen;
      },
      update(dt) {
        const target = this.isOpen ? 1 : 0;
        if (Math.abs(target - this.openAmount) > 0.001) {
          this.openAmount += (target - this.openAmount) * Math.min(1, dt * 6.5);
          const s = 1.0 - this.openAmount * 0.82;
          if (axis === 'z') {
            leftPivot.scale.x = s;
            rightPivot.scale.x = s;
          } else {
            leftPivot.scale.z = s;
            rightPivot.scale.z = s;
          }
        }
      },
    };
    // Initialize curtains parted open so they never overlap windowpanes until closed
    if (axis === 'z') {
      leftPivot.scale.x = 0.18;
      rightPivot.scale.x = 0.18;
    } else {
      leftPivot.scale.z = 0.18;
      rightPivot.scale.z = 0.18;
    }
    doors.push(curtainObj);
    animatedCurtains.push(curtainObj);
    return curtainObj;
  };

  // =========================================================================
  // 1. 5-LEVEL WALKABLE FLOOR ZONES (Basement + F1 + F2 + F3 Attic + Rooftop)
  // =========================================================================
  const S1_X_MIN = -4.55;
  const S1_X_MAX = -2.25;
  const S1_Z_BOT = 0.2;
  const S1_Z_TOP = -5.6;

  const SB_X_MIN = -4.45;
  const SB_X_MAX = -2.35;
  const SB_Z_TOP = -3.6;
  const SB_Z_BOT = 1.6;

  const S2_X_MIN = -6.65;
  const S2_X_MAX = -4.75;
  const S2_Z_BOT = -4.0;
  const S2_Z_TOP = 1.8;

  const S3_X_MIN = -1.95;
  const S3_X_MAX = 0.05;
  const S3_Z_BOT = 1.2;
  const S3_Z_TOP = -3.8;

  floorZones.push({
    suppressesTerrain(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      return lx >= -10.9 && lx <= 10.9 && lz >= -6.7 && lz <= 6.7;
    },
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const heights = [];

      if (lx >= -5.2 && lx <= -1.6 && lz > 10.4 && lz <= 12.4) {
        const t = Math.max(0, Math.min(1, 1 - (lz - 10.4) / 2.0));
        heights.push(baseY + t * FLOOR1_Y);
      }
      const onFrontPorch = lx >= -5.8 && lx <= 13.0 && lz >= 6.6 && lz <= 10.6;
      const onEastPorch = lx >= 10.6 && lx <= 13.0 && lz >= -2.2 && lz <= 10.6;
      if (onFrontPorch || onEastPorch) heights.push(baseY + FLOOR1_Y);

      const inMainFootprint = lx >= -10.9 && lx <= 10.9 && lz >= -6.7 && lz <= 6.7;
      const inBayAlcove = lx >= -10.2 && lx <= -7.0 && lz >= 6.7 && lz <= 8.1;
      const inSBHole =
        lx > SB_X_MIN + 0.06 && lx < SB_X_MAX - 0.06 && lz > SB_Z_TOP + 0.06 && lz < S1_Z_BOT - 0.06;

      if ((inMainFootprint && !inSBHole) || inBayAlcove) heights.push(baseY + FLOOR1_Y);

      if (lx >= SB_X_MIN && lx <= SB_X_MAX && lz >= SB_Z_TOP - 0.18 && lz <= SB_Z_BOT + 0.18) {
        const t = Math.max(0, Math.min(1, (SB_Z_BOT - lz) / (SB_Z_BOT - SB_Z_TOP)));
        heights.push(baseY + BASEMENT_Y + t * (FLOOR1_Y - BASEMENT_Y));
      }

      if (inMainFootprint) heights.push(baseY + BASEMENT_Y);

      if (lx >= S1_X_MIN && lx <= S1_X_MAX && lz >= S1_Z_TOP - 0.15 && lz <= S1_Z_BOT + 0.15) {
        const t = Math.max(0, Math.min(1, (S1_Z_BOT - lz) / (S1_Z_BOT - S1_Z_TOP)));
        heights.push(baseY + FLOOR1_Y + t * (FLOOR2_Y - FLOOR1_Y));
      }

      const inS1Hole =
        lx > S1_X_MIN + 0.08 && lx < S1_X_MAX - 0.08 && lz > S1_Z_TOP + 0.12 && lz < S1_Z_BOT - 0.05;
      if (inMainFootprint && !inS1Hole) heights.push(baseY + FLOOR2_Y);

      const onSouthRoofTerrace = lx >= -5.6 && lx <= 12.9 && lz >= 6.6 && lz <= 10.55;
      const onEastRoofTerrace = lx >= 10.6 && lx <= 12.9 && lz >= -2.1 && lz <= 10.55;
      if (onSouthRoofTerrace || onEastRoofTerrace) heights.push(baseY + FLOOR2_Y);

      if (lx >= S2_X_MIN && lx <= S2_X_MAX && lz >= S2_Z_BOT - 0.15 && lz <= S2_Z_TOP + 0.15) {
        const t = Math.max(0, Math.min(1, (lz - S2_Z_BOT) / (S2_Z_TOP - S2_Z_BOT)));
        heights.push(baseY + FLOOR2_Y + t * (FLOOR3_Y - FLOOR2_Y));
      }

      const inF3Footprint = lx >= -F3_HW && lx <= F3_HW && lz >= -F3_HD && lz <= F3_HD;
      const inS2Hole =
        lx > S2_X_MIN + 0.08 && lx < S2_X_MAX - 0.08 && lz > S2_Z_BOT + 0.05 && lz < S2_Z_TOP - 0.12;
      if (inF3Footprint && !inS2Hole) heights.push(baseY + FLOOR3_Y);

      if (lx >= S3_X_MIN && lx <= S3_X_MAX && lz >= S3_Z_TOP - 0.15 && lz <= S3_Z_BOT + 0.15) {
        const t = Math.max(0, Math.min(1, (S3_Z_BOT - lz) / (S3_Z_BOT - S3_Z_TOP)));
        heights.push(baseY + FLOOR3_Y + t * (ROOF_Y - FLOOR3_Y));
      }

      const inRoofDeck = lx >= -9.6 && lx <= 9.6 && lz >= -5.6 && lz <= 5.6;
      const inS3Hole =
        lx > S3_X_MIN + 0.08 && lx < S3_X_MAX - 0.08 && lz > S3_Z_TOP + 0.12 && lz < S3_Z_BOT - 0.05;
      if (inRoofDeck && !inS3Hole) heights.push(baseY + ROOF_Y);

      return heights.length > 0 ? heights : null;
    },
  });

  // =========================================================================
  // 2. COLLIDERS, DOORS, CURTAINS & SEATS ACROSS ALL 5 LEVELS
  // =========================================================================
  // Basement perimeter & stairwell cheek colliders
  addLocalCollider(0, D * 0.5 - 0.1, W * 0.5, 0.3, B_COL);
  addLocalCollider(0, -D * 0.5 + 0.1, W * 0.5, 0.3, B_COL);
  addLocalCollider(-W * 0.5 + 0.1, 0, 0.3, D * 0.5, B_COL);
  addLocalCollider(W * 0.5 - 0.1, 0, 0.3, D * 0.5, B_COL);

  const sbRun = SB_Z_BOT - SB_Z_TOP;
  for (const side of [-1, 1]) {
    const wallX = side < 0 ? SB_X_MIN - 0.22 : SB_X_MAX + 0.22;
    addLocalCollider(wallX, (SB_Z_TOP + SB_Z_BOT) * 0.5, 0.16, sbRun * 0.5 + 0.15, {
      minY: BASEMENT_Y - 0.6,
      maxY: FLOOR1_Y - 0.25,
    });
  }

  // Under-S1 sloped side walls & north enclosure
  const s1Run = S1_Z_BOT - S1_Z_TOP;
  addLocalCollider(S1_X_MAX, -5.32, 0.12, 0.24, { minY: FLOOR1_Y - 0.12, maxY: FLOOR2_Y + 1.6 });
  addLocalCollider(S1_X_MAX, -1.65, 0.12, 1.82, { minY: FLOOR1_Y - 0.12, maxY: FLOOR2_Y + 1.6 });
  addLocalCollider(S1_X_MIN, (S1_Z_TOP + S1_Z_BOT) * 0.5, 0.14, s1Run * 0.5, { minY: FLOOR1_Y - 0.12, maxY: FLOOR2_Y + 1.6 });
  addLocalCollider((S1_X_MIN + S1_X_MAX) * 0.5, S1_Z_TOP, (S1_X_MAX - S1_X_MIN) * 0.5, 0.14, F1_COL);

  const basementDoor = registerHingedDoor({
    id: 'colony_basement_door',
    label: 'Basement Door',
    hingeX: S1_X_MAX,
    hingeZ: -4.96,
    floorY: FLOOR1_Y,
    doorW: 1.24,
    axis: 'x',
    maxAngle: -1.52,
    colOpts: F1_COL,
  });

  // Basement props colliders + sittable yellow vinyl chair
  const tabX = 2.8;
  const tabZ = 0.9;
  addLocalCollider(tabX, tabZ, 1.12, 0.72, { ...B_COL, surfTopY: BASEMENT_Y + 0.81 });
  const bTabSeatW = toWorld(tabX + 1.45, tabZ + 0.85);
  const bTabExitW = toWorld(tabX + 1.45, tabZ - 0.1);
  const bTabSeat = {
    id: 'colony_basement_chair_seat',
    label: 'Basement Chair',
    eyePos: new THREE.Vector3(bTabSeatW.x, baseY + BASEMENT_Y + 1.24, bTabSeatW.z),
    exitPos: new THREE.Vector3(bTabExitW.x, baseY + BASEMENT_Y, bTabExitW.z),
    forwardYaw: rotY + Math.PI * 0.25,
  };
  doors.push({
    id: 'colony_sit_basement_table',
    label: 'Basement Chair',
    isVehicleSeat: true,
    maxRange: 1.55,
    isOpen: false,
    chime: false,
    worldPos: new THREE.Vector3(bTabSeatW.x, baseY + BASEMENT_Y + 0.75, bTabSeatW.z),
    getPromptText(ctrl) {
      return ctrl?.seatedVehicle?.currentSeat === bTabSeat ? 'Stand Up from Chair' : 'Sit in Basement Chair';
    },
    toggle(ctrlArg) {
      const ctrl = ctrlArg;
      if (!ctrl?.enterSeat) return false;
      if (ctrl.seatedVehicle?.currentSeat === bTabSeat) {
        ctrl.exitSeat();
        return false;
      }
      ctrl.enterSeat({ seats: [bTabSeat], seatIndex: 0, currentSeat: bTabSeat });
      return true;
    },
    update() {},
  });
  addLocalCollider(tabX + 1.45, tabZ + 0.85, 0.3, 0.3, B_COL);
  addLocalCollider(-1.35, -4.6, 0.42, 0.32, B_COL);
  addLocalCollider(-6.2, -4.4, 0.28, 0.28, B_COL);
  for (const [bx, bz, bw, bd] of [
    [-6.8, 2.2, 0.62, 0.52],
    [-7.6, 2.9, 0.54, 0.48],
    [-5.8, 3.4, 0.58, 0.54],
    [6.8, -4.4, 0.72, 0.62],
  ]) {
    addLocalCollider(bx, bz, bw * 0.52, bd * 0.52, B_COL);
  }
  addLocalCollider(10.1, -0.6, 0.38, 1.42, B_COL);
  addLocalCollider(-10.1, 1.8, 0.36, 0.86, B_COL);

  // Ground/Foundation & Exterior Skirt Colliders (prevents vehicles clipping porch/walls/bay from ground!)
  const CAR_SKIRT_COL = { minY: -1.6, maxY: FLOOR1_Y + 0.15 };
  addLocalCollider(-8.4, 6.8, 2.8, 0.35, CAR_SKIRT_COL);
  addLocalCollider(3.6, 8.75, 9.5, 2.05, CAR_SKIRT_COL);
  addLocalCollider(11.95, 2.3, 1.25, 4.5, CAR_SKIRT_COL);
  addLocalCollider(-8.6, 7.6, 1.85, 0.85, CAR_SKIRT_COL);
  addLocalCollider(-5.25, 11.4, 0.25, 1.1, { minY: -1.6, maxY: FLOOR1_Y + 0.9 });
  addLocalCollider(-1.55, 11.4, 0.25, 1.1, { minY: -1.6, maxY: FLOOR1_Y + 0.9 });
  addLocalCollider(-3.4, 11.4, 1.85, 1.15, { minY: -1.6, maxY: FLOOR1_Y + 0.9, carOnly: true });

  // Porch & F2 Terrace Railings + Porch Furnishings
  addLocalCollider(5.75, 10.45, 7.15, 0.18, F1_COL);
  addLocalCollider(12.9, 4.2, 0.18, 6.3, F1_COL);
  addLocalCollider(11.9, -2.0, 1.15, 0.18, F1_COL);
  addLocalCollider(2.6, 8.2, 0.48, 0.48, F1_COL);
  addLocalCollider(4.1, 8.3, 0.36, 0.36, F1_COL);
  addLocalCollider(5.6, 8.2, 0.48, 0.48, F1_COL);
  addLocalCollider(11.8, 3.2, 0.48, 0.48, F1_COL);

  addLocalCollider(3.65, 10.5, 9.35, 0.18, F2_COL);
  addLocalCollider(12.95, 4.2, 0.18, 6.35, F2_COL);
  addLocalCollider(-5.65, 8.6, 0.18, 1.9, F2_COL);
  addLocalCollider(11.85, -2.05, 1.15, 0.18, F2_COL);

  // Pierced exterior wall colliders + interactive curtains
  const wallT = 0.28;
  const registerExteriorWall = ({ axis, fixedCoord, start, end, floorY, openings, colOpts, curtainMat }) => {
    let cursor = start;
    for (const op of openings) {
      const opStart = op.c - op.w * 0.5;
      const opEnd = op.c + op.w * 0.5;
      if (opStart - cursor > 0.02) {
        const len = opStart - cursor;
        const mid = (cursor + opStart) * 0.5;
        if (axis === 'z') {
          addLocalCollider(mid, fixedCoord, len * 0.5, wallT * 0.5, colOpts);
        } else {
          addLocalCollider(fixedCoord, mid, wallT * 0.5, len * 0.5, colOpts);
        }
      }
      if (op.type === 'window') {
        const sillH = op.sillH ?? 0.96;
        const winH = op.h ?? 2.0;
        const wx = axis === 'z' ? op.c : fixedCoord;
        const wz = axis === 'z' ? fixedCoord : op.c;
        if (axis === 'z') {
          addLocalCollider(op.c, fixedCoord, op.w * 0.5, wallT * 0.5, colOpts);
        } else {
          addLocalCollider(fixedCoord, op.c, wallT * 0.5, op.w * 0.5, colOpts);
        }
        addInteractiveCurtain({
          cx: wx,
          floorY,
          cz: wz,
          winW: op.w,
          winH,
          axis,
          sillH,
          wallCoord: fixedCoord,
          curtainMat,
          label: op.label || 'Window Curtains',
        });
      }
      cursor = opEnd;
    }
    if (end - cursor > 0.02) {
      const len = end - cursor;
      const mid = (cursor + end) * 0.5;
      if (axis === 'z') {
        addLocalCollider(mid, fixedCoord, len * 0.5, wallT * 0.5, colOpts);
      } else {
        addLocalCollider(fixedCoord, mid, wallT * 0.5, len * 0.5, colOpts);
      }
    }
  };

  // Floor 1 Exterior Walls & Bay Window
  registerExteriorWall({
    axis: 'z',
    fixedCoord: 6.8,
    start: -11.0,
    end: 11.0,
    floorY: FLOOR1_Y,
    colOpts: F1_COL,
    curtainMat: curtainF1Mat,
    openings: [
      { type: 'bay', c: -8.6, w: 3.2, h: 3.12 },
      { type: 'door', c: -3.4, w: 1.5, h: 2.5 },
      { type: 'window', c: 0.6, w: 1.5, h: 2.0, sillH: 0.96, label: 'Parlor Curtains' },
      { type: 'window', c: 4.6, w: 1.5, h: 2.0, sillH: 0.96, label: 'Parlor Curtains' },
      { type: 'window', c: 8.6, w: 1.5, h: 2.0, sillH: 0.96, label: 'Parlor Curtains' },
    ],
  });
  addInteractiveCurtain({
    cx: -8.6,
    floorY: FLOOR1_Y,
    cz: 8.2,
    winW: 2.4,
    winH: 1.92,
    axis: 'z',
    sillH: 0.96,
    wallCoord: 8.2,
    curtainMat: curtainF1Mat,
    label: 'Bay Window Curtains',
  });
  addLocalCollider(-8.6, 8.2, 1.7, 0.18, F1_COL);
  addLocalCollider(-10.2, 7.5, 0.18, 0.72, F1_COL);
  addLocalCollider(-7.0, 7.5, 0.18, 0.72, F1_COL);

  registerExteriorWall({
    axis: 'z',
    fixedCoord: -6.8,
    start: -11.0,
    end: 11.0,
    floorY: FLOOR1_Y,
    colOpts: F1_COL,
    curtainMat: curtainF1Mat,
    openings: [
      { type: 'window', c: -7.8, w: 1.6, h: 1.95, sillH: 0.96, label: 'Dining Hall Curtains' },
      { type: 'window', c: 1.5, w: 1.8, h: 1.95, sillH: 0.96, label: 'Hall Curtains' },
      { type: 'window', c: 7.2, w: 1.8, h: 1.95, sillH: 0.96, label: 'Parlor Curtains' },
    ],
  });
  registerExteriorWall({
    axis: 'x',
    fixedCoord: -11.0,
    start: -6.8,
    end: 6.8,
    floorY: FLOOR1_Y,
    colOpts: F1_COL,
    curtainMat: curtainF1Mat,
    openings: [
      { type: 'window', c: -2.8, w: 1.6, h: 1.95, sillH: 0.96, label: 'Dining Curtains' },
      { type: 'window', c: 2.6, w: 1.6, h: 1.95, sillH: 0.96, label: 'West Hall Curtains' },
    ],
  });
  registerExteriorWall({
    axis: 'x',
    fixedCoord: 11.0,
    start: -6.8,
    end: 6.8,
    floorY: FLOOR1_Y,
    colOpts: F1_COL,
    curtainMat: curtainF1Mat,
    openings: [
      { type: 'window', c: -4.2, w: 1.5, h: 1.95, sillH: 0.96, label: 'Fireside Curtains' },
      { type: 'window', c: 4.2, w: 1.5, h: 1.95, sillH: 0.96, label: 'Fireside Curtains' },
    ],
  });

  // Floor 2 Exterior Walls
  registerExteriorWall({
    axis: 'z',
    fixedCoord: 6.8,
    start: -11.0,
    end: 11.0,
    floorY: FLOOR2_Y,
    colOpts: F2_COL,
    curtainMat: curtainF2Mat,
    openings: [
      { type: 'window', c: -8.9, w: 1.7, h: 2.0, sillH: 0.96, label: 'SW Bedroom Curtains' },
      { type: 'window', c: -3.4, w: 1.85, h: 2.0, sillH: 0.96, label: 'Tower Alcove Curtains' },
      { type: 'window', c: 1.9, w: 1.6, h: 2.0, sillH: 0.96, label: 'South Bedroom Curtains' },
      { type: 'door', c: 7.3, w: 1.42, h: 2.46 },
      { type: 'window', c: 9.4, w: 2.1, h: 2.2, sillH: 0.84, label: 'Moon Suite South Curtains' },
    ],
  });
  registerExteriorWall({
    axis: 'z',
    fixedCoord: -6.8,
    start: -11.0,
    end: 11.0,
    floorY: FLOOR2_Y,
    colOpts: F2_COL,
    curtainMat: curtainF2Mat,
    openings: [
      { type: 'window', c: -8.9, w: 1.7, h: 2.0, sillH: 0.96, label: 'NW Bedroom Curtains' },
      { type: 'window', c: -3.4, w: 1.7, h: 2.0, sillH: 0.96, label: 'Stair Landing Curtains' },
      { type: 'window', c: 2.3, w: 1.7, h: 2.0, sillH: 0.96, label: 'Study Curtains' },
      { type: 'window', c: 7.6, w: 2.2, h: 2.1, sillH: 0.9, label: 'NE Bedroom North Curtains' },
    ],
  });
  registerExteriorWall({
    axis: 'x',
    fixedCoord: -11.0,
    start: -6.8,
    end: 6.8,
    floorY: FLOOR2_Y,
    colOpts: F2_COL,
    curtainMat: curtainF2Mat,
    openings: [
      { type: 'window', c: -3.6, w: 1.7, h: 2.0, sillH: 0.96, label: 'NW Bedroom West Curtains' },
      { type: 'window', c: 3.2, w: 1.7, h: 2.0, sillH: 0.96, label: 'SW Bedroom West Curtains' },
    ],
  });
  registerExteriorWall({
    axis: 'x',
    fixedCoord: 11.0,
    start: -6.8,
    end: 6.8,
    floorY: FLOOR2_Y,
    colOpts: F2_COL,
    curtainMat: curtainF2Mat,
    openings: [
      { type: 'window', c: -4.1, w: 3.2, h: 2.2, sillH: 0.84, label: 'NE Bedroom Moon Curtains' },
      { type: 'window', c: -0.05, w: 1.7, h: 2.05, sillH: 0.92, label: 'Corridor Moon Curtains' },
      { type: 'window', c: 4.0, w: 4.2, h: 2.2, sillH: 0.84, label: 'Moon Suite Panoramic Curtains' },
    ],
  });

  // Floor 3 Attic Perimeter Walls
  registerExteriorWall({
    axis: 'z',
    fixedCoord: F3_HD,
    start: -F3_HW,
    end: F3_HW,
    floorY: FLOOR3_Y,
    colOpts: F3_COL,
    curtainMat: curtainF3Mat,
    openings: [
      { type: 'window', c: -8.2, w: 2.0, h: 2.05, sillH: 0.88, label: "Victor's Dormer Curtains" },
      { type: 'window', c: -3.4, w: 1.9, h: 2.25, sillH: 0.82, label: 'Tower Dormer Curtains' },
      { type: 'window', c: 1.1, w: 1.45, h: 2.05, sillH: 0.88, label: 'Attic Hall Dormer Curtains' },
      { type: 'window', c: 4.8, w: 1.55, h: 2.05, sillH: 0.88, label: 'SE Attic Dormer Curtains' },
      { type: 'window', c: 8.1, w: 1.55, h: 2.05, sillH: 0.88, label: 'SE Attic Corner Curtains' },
    ],
  });
  registerExteriorWall({
    axis: 'z',
    fixedCoord: -F3_HD,
    start: -F3_HW,
    end: F3_HW,
    floorY: FLOOR3_Y,
    colOpts: F3_COL,
    curtainMat: curtainF3Mat,
    openings: [
      { type: 'window', c: -8.2, w: 1.7, h: 2.0, sillH: 0.88, label: "Victor's North Curtains" },
      { type: 'window', c: -3.4, w: 1.7, h: 2.0, sillH: 0.88, label: 'North Attic Curtains' },
      { type: 'window', c: 6.0, w: 2.2, h: 2.05, sillH: 0.88, label: 'Fatima & Ellis North Curtains' },
    ],
  });
  registerExteriorWall({
    axis: 'x',
    fixedCoord: -F3_HW,
    start: -F3_HD,
    end: F3_HD,
    floorY: FLOOR3_Y,
    colOpts: F3_COL,
    curtainMat: curtainF3Mat,
    openings: [
      { type: 'window', c: -2.8, w: 1.7, h: 2.0, sillH: 0.88, label: "Victor's West Curtains" },
      { type: 'window', c: 2.8, w: 1.7, h: 2.0, sillH: 0.88, label: "Victor's SW Curtains" },
    ],
  });
  registerExteriorWall({
    axis: 'x',
    fixedCoord: F3_HW,
    start: -F3_HD,
    end: F3_HD,
    floorY: FLOOR3_Y,
    colOpts: F3_COL,
    curtainMat: curtainF3Mat,
    openings: [
      { type: 'window', c: -3.0, w: 2.4, h: 2.1, sillH: 0.84, label: 'NE Attic Moon Curtains' },
      { type: 'window', c: 3.0, w: 2.4, h: 2.1, sillH: 0.84, label: 'SE Attic Moon Curtains' },
    ],
  });

  // Floor 1 Doors, Foyer & Parlor Colliders
  const mainFrontDoor = registerHingedDoor({
    id: 'colony_main_front_door',
    label: 'Colony House Main Door',
    hingeX: -4.15,
    hingeZ: 6.8,
    floorY: FLOOR1_Y,
    doorW: 1.5,
    axis: 'z',
    maxAngle: 1.52,
    colOpts: F1_COL,
  });
  addLocalCollider(-5.4, 5.6, 0.14, 1.22, F1_COL);
  addLocalCollider(-1.4, 5.6, 0.14, 1.22, F1_COL);
  addLocalCollider(-4.72, 4.4, 0.68, 0.14, F1_COL);
  addLocalCollider(-2.08, 4.4, 0.68, 0.14, F1_COL);

  const innerFoyerDoor = registerHingedDoor({
    id: 'colony_inner_foyer_door',
    label: 'Inner Hall Gate',
    hingeX: -4.04,
    hingeZ: 4.4,
    floorY: FLOOR1_Y,
    doorW: 1.28,
    axis: 'z',
    maxAngle: 1.54,
    colOpts: F1_COL,
  });

  for (const ax of [1.8, -1.6]) {
    for (const cz of [-2.4, 2.4]) {
      addLocalCollider(ax, cz, 0.24, 0.24, F1_COL);
    }
  }
  addLocalCollider(10.45, 0, 0.52, 1.48, F1_COL);
  addLocalCollider(4.4, 0.2, 0.52, 1.35, F1_COL);
  addLocalCollider(6.8, 2.6, 1.15, 0.48, F1_COL);
  addLocalCollider(6.6, 0.2, 0.6, 0.88, { ...F1_COL, surfTopY: FLOOR1_Y + 0.52 });
  addLocalCollider(9.4, -5.2, 0.48, 0.48, F1_COL);
  addLocalCollider(9.5, -6.38, 0.84, 0.26, F1_COL);
  addLocalCollider(6.6, -2.5, 0.48, 0.48, F1_COL);
  addLocalCollider(2.5, 6.38, 0.84, 0.26, F1_COL);
  addLocalCollider(4.35, -5.95, 0.82, 0.55, F1_COL);
  addLocalCollider(-1.2, -6.25, 0.34, 0.26, F1_COL);
  addLocalCollider(-7.8, -1.2, 1.12, 2.68, { ...F1_COL, surfTopY: FLOOR1_Y + 0.84 });

  // Sittable East-Side Dining Chairs
  const cChairZs = [-2.8, -1.7, -0.6, 0.5];
  for (let ci = 0; ci < cChairZs.length; ci++) {
    const cz = cChairZs[ci];
    const cDinW = toWorld(-6.55, cz);
    const cDinExitW = toWorld(-5.65, cz);
    const cDinSeat = {
      id: `colony_dining_chair_${ci + 1}`,
      label: 'Dining Chair',
      eyePos: new THREE.Vector3(cDinW.x, baseY + FLOOR1_Y + 1.24, cDinW.z),
      exitPos: new THREE.Vector3(cDinExitW.x, baseY + FLOOR1_Y, cDinExitW.z),
      forwardYaw: rotY + Math.PI * 0.5,
    };
    doors.push({
      id: `colony_sit_dining_chair_${ci + 1}`,
      label: 'Dining Chair',
      isVehicleSeat: true,
      maxRange: 1.45,
      isOpen: false,
      chime: false,
      worldPos: new THREE.Vector3(cDinW.x, baseY + FLOOR1_Y + 0.75, cDinW.z),
      getPromptText(ctrl) {
        return ctrl?.seatedVehicle?.currentSeat === cDinSeat ? 'Stand Up from Chair' : 'Sit on Dining Chair';
      },
      toggle(ctrlArg) {
        const ctrl = ctrlArg;
        if (!ctrl?.enterSeat) return false;
        if (ctrl.seatedVehicle?.currentSeat === cDinSeat) {
          ctrl.exitSeat();
          return false;
        }
        ctrl.enterSeat({ seats: [cDinSeat], seatIndex: 0, currentSeat: cDinSeat });
        return true;
      },
      update() {},
    });
  }
  addLocalCollider(-10.45, -0.1, 0.32, 0.7, F1_COL);
  addLocalCollider(-10.45, -5.6, 0.26, 0.79, F1_COL);
  addLocalCollider(-6.0, -6.15, 0.56, 0.32, F1_COL);
  addLocalCollider(-6.1, 5.3, 0.26, 0.76, F1_COL);
  addLocalCollider(-9.1, 7.15, 0.48, 0.48, F1_COL);
  addLocalCollider(-7.8, 7.3, 0.36, 0.36, F1_COL);

  // Staircase Colliders Helper (S1, S2, S3)
  const addStairColliders = ({ xMin, xMax, zBot, zTop, yBot, yTop, hollowUnder = false }) => {
    const sw = xMax - xMin;
    const midX = (xMin + xMax) * 0.5;
    const dirZ = zTop < zBot ? -1 : 1;
    const run = Math.abs(zTop - zBot);
    const midZ = (zBot + zTop) * 0.5;
    if (!hollowUnder) {
      const bodyStart = zBot + dirZ * 1.25;
      const bodyMidZ = (bodyStart + zTop) * 0.5;
      const bodyHalfZ = Math.abs(zTop - bodyStart) * 0.5;
      addLocalCollider(midX, bodyMidZ, sw * 0.5 + 0.04, bodyHalfZ, { minY: yBot - 1.0, maxY: yBot + 0.14 });
      addLocalCollider(xMin - 0.05, midZ, 0.11, run * 0.5 + 0.05, { minY: yBot + 0.15, maxY: yTop + 1.8 });
      addLocalCollider(xMax + 0.05, midZ, 0.11, run * 0.5 + 0.05, { minY: yBot + 0.15, maxY: yTop + 1.8 });
    } else {
      addLocalCollider(xMin - 0.05, midZ, 0.11, run * 0.5 + 0.05, { minY: yBot + 1.65, maxY: yTop + 1.8 });
      addLocalCollider(xMax + 0.05, midZ, 0.11, run * 0.5 + 0.05, { minY: yBot + 1.65, maxY: yTop + 1.8 });
    }
    const endZ = zBot + (dirZ === -1 ? 0.05 : -0.05);
    addLocalCollider(midX, endZ, sw * 0.5, 0.14, { minY: yTop - 0.85, maxY: yTop + 2.5 });
    for (const gx of [xMin - 0.04, xMax + 0.04]) {
      addLocalCollider(gx, midZ, 0.14, run * 0.5 + 0.06, { minY: yTop - 0.85, maxY: yTop + 2.5 });
    }
  };
  addStairColliders({ xMin: S1_X_MIN, xMax: S1_X_MAX, zBot: S1_Z_BOT, zTop: S1_Z_TOP, yBot: FLOOR1_Y, yTop: FLOOR2_Y, hollowUnder: true });
  addStairColliders({ xMin: S2_X_MIN, xMax: S2_X_MAX, zBot: S2_Z_BOT, zTop: S2_Z_TOP, yBot: FLOOR2_Y, yTop: FLOOR3_Y });
  addStairColliders({ xMin: S3_X_MIN, xMax: S3_X_MAX, zBot: S3_Z_BOT, zTop: S3_Z_TOP, yBot: FLOOR3_Y, yTop: ROOF_Y });

  // Partition Colliders Helpers (F2 & F3)
  const makePartitionColliders = (colOpts) => ({
    addWallZ(x1, x2, z, doorX = null, doorW = 1.45) {
      if (doorX === null) {
        addLocalCollider((x1 + x2) * 0.5, z, (x2 - x1) * 0.5, 0.12, colOpts);
        return;
      }
      const leftLen = doorX - doorW * 0.5 - x1;
      const rightLen = x2 - (doorX + doorW * 0.5);
      if (leftLen > 0.05) addLocalCollider(x1 + leftLen * 0.5, z, leftLen * 0.5, 0.12, colOpts);
      if (rightLen > 0.05) addLocalCollider(x2 - rightLen * 0.5, z, rightLen * 0.5, 0.12, colOpts);
    },
    addWallX(z1, z2, x, doorZ = null, doorW = 1.45) {
      if (doorZ === null) {
        addLocalCollider(x, (z1 + z2) * 0.5, 0.12, (z2 - z1) * 0.5, colOpts);
        return;
      }
      const backLen = doorZ - doorW * 0.5 - z1;
      const frontLen = z2 - (doorZ + doorW * 0.5);
      if (backLen > 0.05) addLocalCollider(x, z1 + backLen * 0.5, 0.12, backLen * 0.5, colOpts);
      if (frontLen > 0.05) addLocalCollider(x, z2 - frontLen * 0.5, 0.12, frontLen * 0.5, colOpts);
    },
  });

  // Floor 2 Partitions & Furniture Colliders
  const f2 = makePartitionColliders(F2_COL);
  f2.addWallZ(-10.9, -6.8, -0.6, null);
  f2.addWallX(-6.7, -0.6, -6.8, -5.3, 1.45);
  f2.addWallX(-0.6, 6.7, -6.8, 4.4, 1.45);
  f2.addWallX(1.4, 6.7, -0.6, null);
  f2.addWallZ(-0.6, 4.4, 1.4, 1.9, 1.45);
  f2.addWallZ(4.4, 10.9, 1.4, 6.2, 1.5);
  f2.addWallX(1.4, 6.7, 4.4, null);
  f2.addWallX(-6.7, -1.5, 0.2, null);
  f2.addWallZ(0.2, 4.4, -1.5, 2.3, 1.45);
  f2.addWallZ(4.4, 10.9, -1.5, 7.4, 1.45);
  f2.addWallX(-6.7, -1.5, 4.4, null);

  addLocalCollider(10.1, 0.8, 0.36, 0.36, F2_COL);
  addLocalCollider(-9.5, -3.2, 1.05, 0.78, F2_COL);
  addLocalCollider(-10.2, -1.8, 0.32, 0.28, F2_COL);
  addLocalCollider(-7.35, -2.2, 0.32, 0.7, F2_COL);
  addLocalCollider(-7.7, -3.2, 0.32, 0.56, F2_COL);
  addLocalCollider(-9.5, 1.6, 1.05, 0.78, F2_COL);
  addLocalCollider(-10.2, 0.25, 0.32, 0.28, F2_COL);
  addLocalCollider(-7.35, 1.2, 0.36, 0.68, F2_COL);
  addLocalCollider(-10.1, 4.9, 0.5, 0.82, F2_COL);
  addLocalCollider(-3.4, 5.75, 0.48, 0.48, F2_COL);
  addLocalCollider(-2.1, 5.7, 0.36, 0.36, F2_COL);
  addLocalCollider(-1.05, 4.1, 0.26, 0.84, F2_COL);
  addLocalCollider(3.0, 4.6, 0.78, 1.05, F2_COL);
  addLocalCollider(1.8, 5.8, 0.32, 0.28, F2_COL);
  addLocalCollider(0.02, 4.0, 0.32, 0.7, F2_COL);
  addLocalCollider(0.35, 5.65, 0.48, 0.48, F2_COL);
  addLocalCollider(3.95, 2.5, 0.26, 0.66, F2_COL);
  addLocalCollider(2.2, -5.5, 0.82, 0.5, F2_COL);
  addLocalCollider(3.95, -3.9, 0.26, 0.94, F2_COL);
  addLocalCollider(0.65, -3.9, 0.26, 0.84, F2_COL);
  addLocalCollider(0.95, -5.7, 0.48, 0.48, F2_COL);
  addLocalCollider(5.9, -4.4, 1.05, 0.78, F2_COL);
  addLocalCollider(5.1, -5.8, 0.32, 0.28, F2_COL);
  addLocalCollider(5.05, -2.4, 0.36, 0.68, F2_COL);
  addLocalCollider(9.2, -2.05, 0.7, 0.32, F2_COL);
  addLocalCollider(9.4, -4.9, 0.48, 0.48, F2_COL);

  const roofTerraceDoor = registerHingedDoor({
    id: 'colony_roof_terrace_door',
    label: 'Moon Terrace Roof Door',
    hingeX: 6.59,
    hingeZ: 6.8,
    floorY: FLOOR2_Y,
    doorW: 1.42,
    axis: 'z',
    maxAngle: -1.52,
    colOpts: F2_COL,
  });
  addLocalCollider(10.35, 4.0, 0.38, 1.85, F2_COL);
  addLocalCollider(5.55, 4.55, 1.05, 0.78, F2_COL);
  addLocalCollider(4.95, 3.15, 0.32, 0.28, F2_COL);
  addLocalCollider(8.6, 2.0, 0.7, 0.32, F2_COL);
  addLocalCollider(9.2, 3.4, 0.36, 0.36, F2_COL);
  addLocalCollider(1.8, 8.6, 0.48, 0.48, F2_COL);
  addLocalCollider(9.4, 8.8, 0.48, 0.48, F2_COL);
  addLocalCollider(11.7, 7.2, 0.48, 0.48, F2_COL);
  addLocalCollider(10.6, 8.6, 0.36, 0.36, F2_COL);

  // Floor 3 Attic Partitions & Furniture Colliders
  const f3 = makePartitionColliders(F3_COL);
  f3.addWallX(-5.8, 5.8, -6.8, 3.4, 1.45);
  f3.addWallX(-5.8, 0.0, 2.6, -3.0, 1.45);
  f3.addWallX(0.0, 5.8, 2.6, 3.0, 1.45);
  f3.addWallZ(2.6, 9.8, 0.0, null);

  addLocalCollider(1.4, -5.0, 0.56, 0.32, F3_COL);
  addLocalCollider(2.25, 0.0, 0.26, 0.74, F3_COL);
  addLocalCollider(-4.1, -5.0, 0.38, 0.38, F3_COL);
  addLocalCollider(-8.5, -3.4, 1.05, 0.78, F3_COL);
  addLocalCollider(-9.15, -4.8, 0.32, 0.28, F3_COL);
  addLocalCollider(-8.3, 0.8, 0.82, 0.5, F3_COL);
  addLocalCollider(-7.12, -3.8, 0.25, 0.66, F3_COL);
  addLocalCollider(-8.9, 4.7, 0.56, 0.32, F3_COL);
  addLocalCollider(-3.4, 4.65, 0.48, 0.48, F3_COL);
  addLocalCollider(-2.15, 4.6, 0.36, 0.36, F3_COL);
  addLocalCollider(-6.35, 4.85, 0.26, 0.66, F3_COL);

  addLocalCollider(4.85, -4.15, 1.05, 0.78, { ...F3_COL, surfTopY: FLOOR3_Y + 0.65 });
  addLocalCollider(3.55, -4.85, 0.32, 0.28, F3_COL);
  addLocalCollider(6.15, -4.85, 0.32, 0.28, F3_COL);
  addLocalCollider(8.5, -3.85, 0.58, 0.65, F3_COL);
  addLocalCollider(8.22, -1.48, 0.48, 0.48, F3_COL);

  addLocalCollider(6.2, 4.0, 1.05, 0.78, F3_COL);
  addLocalCollider(4.8, 4.7, 0.32, 0.28, F3_COL);
  addLocalCollider(6.2, 0.48, 0.7, 0.32, F3_COL);
  addLocalCollider(3.35, 0.85, 0.68, 0.36, F3_COL);
  addLocalCollider(8.65, 2.2, 0.48, 0.48, F3_COL);
  addLocalCollider(7.8, 4.0, 0.32, 0.56, F3_COL);

  // Level 4 Rooftop Chimneys, Penthouse, Railings & Observatory Colliders
  for (const cz of [-3.2, 2.8]) {
    addLocalCollider(8.6, cz, 0.78, 0.78, ROOF_COL);
  }
  const phMidX = (S3_X_MIN + S3_X_MAX) * 0.5;
  const phMidZ = (S3_Z_BOT + S3_Z_TOP) * 0.5;
  const phLen = S3_Z_BOT - S3_Z_TOP + 0.25;
  addLocalCollider(S3_X_MIN - 0.08, phMidZ, 0.14, phLen * 0.5, ROOF_COL);
  addLocalCollider(S3_X_MAX + 0.08, phMidZ, 0.14, phLen * 0.5, ROOF_COL);
  addLocalCollider(phMidX, S3_Z_BOT + 0.08, 1.18, 0.14, ROOF_COL);

  const rooftopDoor = registerHingedDoor({
    id: 'colony_rooftop_door',
    label: 'Crown Rooftop Access Door',
    hingeX: S3_X_MIN + 0.36,
    hingeZ: S3_Z_TOP - 0.04,
    floorY: ROOF_Y,
    doorW: 1.28,
    axis: 'z',
    maxAngle: 1.52,
    colOpts: ROOF_COL,
  });

  const rw = F3_HW - 0.15;
  const rd = F3_HD - 0.15;
  addLocalCollider(0, rd, rw, 0.18, ROOF_COL);
  addLocalCollider(0, -rd, rw, 0.18, ROOF_COL);
  addLocalCollider(-rw, 0, 0.18, rd, ROOF_COL);
  addLocalCollider(rw, 0, 0.18, rd, ROOF_COL);
  addLocalCollider(4.4, 3.6, 0.48, 0.48, ROOF_COL);
  addLocalCollider(5.6, 3.5, 0.36, 0.36, ROOF_COL);
  addLocalCollider(6.4, 0.2, 0.48, 0.48, ROOF_COL);
  addLocalCollider(-6.5, 3.2, 0.48, 0.48, ROOF_COL);
  addLocalCollider(-7.8, -3.8, 0.56, 0.32, ROOF_COL);

  // =========================================================================
  // 3. INTERIOR WARM POINT LIGHTS (extracted into virtualLights by main.js)
  // =========================================================================
  const stairLanternLight = new THREE.PointLight(0xffb866, 10, 11, 1.6);
  stairLanternLight.position.set(SB_X_MIN + 0.41, (FLOOR1_Y + BASEMENT_Y) * 0.5 + 1.35, (SB_Z_TOP + SB_Z_BOT) * 0.5);
  root.add(stairLanternLight);

  const basementLight1 = new THREE.PointLight(0xffcb80, 12, 18, 1.5);
  basementLight1.position.set(1.5, BASEMENT_Y + 2.85, 0.5);
  root.add(basementLight1);

  const basementLight2 = new THREE.PointLight(0xffbd72, 10, 16, 1.5);
  basementLight2.position.set(-4.5, BASEMENT_Y + 2.85, -2.5);
  root.add(basementLight2);

  const ellisLampLight = new THREE.PointLight(0xffe0a8, 11, 10, 1.6);
  ellisLampLight.position.set(8.35, FLOOR3_Y + 1.38, -1.38);
  root.add(ellisLampLight);

  const foyerLight = new THREE.PointLight(0xffcb80, 7, 9, 1.6);
  foyerLight.position.set(-3.4, FLOOR1_Y + 3.1, 5.6);
  root.add(foyerLight);

  const hallLight = new THREE.PointLight(0xffcf88, 15, 25, 1.5);
  hallLight.position.set(0.5, FLOOR1_Y + 3.1, 0.0);
  root.add(hallLight);

  const upstairsLight = new THREE.PointLight(0xffd494, 13, 24, 1.5);
  upstairsLight.position.set(1.5, FLOOR2_Y + 3.0, -0.05);
  root.add(upstairsLight);

  const moonSuiteLight = new THREE.PointLight(0xffcf8a, 9, 14, 1.6);
  moonSuiteLight.position.set(7.6, FLOOR2_Y + 2.8, 4.0);
  root.add(moonSuiteLight);

  const atticLight = new THREE.PointLight(0xffd190, 14, 25, 1.5);
  atticLight.position.set(0.0, FLOOR3_Y + 2.7, 0.0);
  root.add(atticLight);

  // =========================================================================
  // 4. ASYNC BLENDER GLB LOADER & MATERIAL / DOOR / PROP CULL WIRING
  // =========================================================================
  const TRANSPARENT_MAT_NAMES = new Set(['Mat_ColonyGlass', 'Mat_ColonySheerCurtain']);
  const DOUBLE_SIDED_MAT_NAMES = new Set(['Mat_ColonyIvy', 'Mat_ColonyFern', 'Mat_ColonyCurtainF1', 'Mat_ColonyCurtainF2', 'Mat_ColonyCurtainF3']);
  const EMISSIVE_HEX_INIT = {
    Mat_ColonyGlass: 0xffb34d,
    Mat_ColonyWarmGlow: 0xffb24c,
    Mat_ColonyPlaster: 0x5c411f,
    Mat_ColonyBlueDamask: 0x382a18,
    Mat_ColonyAtticPlaster: 0x573e1d,
    Mat_ColonyCeiling: 0x6b4b22,
  };

  const hasTransparentAncestor = (obj) => {
    let cur = obj;
    while (cur) {
      if (cur.name && cur.name.includes('Colony_Transparent')) return true;
      cur = cur.parent;
    }
    return false;
  };

  const loadPromise = SHARED_GLTF_LOADER.loadAsync('./models/colony_house.glb')
    .then((gltf) => {
      const model = gltf.scene;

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
            if (mat.name === 'Mat_ColonyGlass') {
              mat.color.setHex(0x2c3134);
              mat.opacity = 0.36;
            }
          } else if (DOUBLE_SIDED_MAT_NAMES.has(mat.name)) {
            mat.side = THREE.DoubleSide;
          }
          if (mat.name === 'Mat_ColonyWarmGlow') {
            anyGlow = true;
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

      // Reparent 5 hinged door leaves into synchronous pivot groups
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
      const propsNode = model.getObjectByName('Colony_Interior_Props');
      if (propsNode) {
        propsNode.removeFromParent();
        interiorPropsGroup.add(propsNode);
      }

      root.add(model);
    })
    .catch((err) => {
      console.error('Failed to load ./models/colony_house.glb:', err);
    });

  const frontAnchor = toWorld(-3.4, 11.5);

  return {
    root,
    colliders,
    doors,
    floorZones,
    loadPromise,
    warmLightAnchor: new THREE.Vector3(frontAnchor.x, baseY + 5.5, frontAnchor.z),
    update(dt, timeMode, cameraPos) {
      mainFrontDoor.update(dt);
      innerFoyerDoor.update(dt);
      basementDoor.update(dt);
      roofTerraceDoor.update(dt);
      rooftopDoor.update(dt);

      const dx = cameraPos ? cameraPos.x - lm.x : 0;
      const dz = cameraPos ? cameraPos.z - lm.z : 0;
      const distSq = dx * dx + dz * dz;

      const nearBuilding = distSq < 60 * 60;
      interiorDynamicGroup.visible = nearBuilding;
      interiorPropsGroup.visible = nearBuilding;

      if (nearBuilding) {
        for (let i = 0; i < animatedCurtains.length; i++) {
          animatedCurtains[i].update(dt);
        }
      }

      const isNight = timeMode === 'night';
      const isDusk = timeMode === 'dusk';
      const lit = isNight || isDusk || distSq < 38 * 38;

      stairLanternLight.visible = lit;
      foyerLight.visible = lit;
      hallLight.visible = lit;
      upstairsLight.visible = lit;
      moonSuiteLight.visible = lit;
      atticLight.visible = lit;
      ellisLampLight.visible = lit;
      basementLight1.visible = lit;
      basementLight2.visible = lit;

      const mult = isNight ? 1.35 : isDusk ? 1.05 : 0.72;
      stairLanternLight.intensity = 10 * mult;
      foyerLight.intensity = 7 * mult;
      hallLight.intensity = 15 * mult;
      upstairsLight.intensity = 13 * mult;
      moonSuiteLight.intensity = 9 * mult;
      atticLight.intensity = 14 * mult;
      ellisLampLight.intensity = 11 * mult;
      basementLight1.intensity = 12 * mult;
      basementLight2.intensity = 10 * mult;

      if (matRefs.Mat_ColonyGlass) {
        matRefs.Mat_ColonyGlass.emissiveIntensity = isNight ? 0.48 : isDusk ? 0.22 : 0.04;
      }
      if (matRefs.Mat_ColonyWarmGlow) {
        matRefs.Mat_ColonyWarmGlow.emissiveIntensity = isNight ? 2.4 : isDusk ? 1.8 : 1.0;
      }
      if (matRefs.Mat_ColonyPlaster) {
        matRefs.Mat_ColonyPlaster.emissiveIntensity = isNight ? 0.55 : isDusk ? 0.22 : 0.0;
      }
      if (matRefs.Mat_ColonyBlueDamask) {
        matRefs.Mat_ColonyBlueDamask.emissiveIntensity = isNight ? 0.45 : isDusk ? 0.18 : 0.0;
      }
      if (matRefs.Mat_ColonyAtticPlaster) {
        matRefs.Mat_ColonyAtticPlaster.emissiveIntensity = isNight ? 0.5 : isDusk ? 0.2 : 0.0;
      }
      if (matRefs.Mat_ColonyCeiling) {
        matRefs.Mat_ColonyCeiling.emissiveIntensity = isNight ? 0.6 : isDusk ? 0.25 : 0.0;
      }
    },
  };
}
