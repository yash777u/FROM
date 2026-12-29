import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const SHARED_GLTF_LOADER = new GLTFLoader();

const TRANSPARENT_MAT_NAMES = new Set(['Mat_POGlass', 'Mat_POWaterJug']);
const DOUBLE_SIDED_MAT_NAMES = new Set(['Mat_POPineDark', 'Mat_POPineLight']);
const GLOW_MAT_NAMES = new Set(['Mat_POWarmGlow', 'Mat_POFluorTube']);

/**
 * Builds the AAA hyperrealistic FROM Series Post Office / Sheriff Boyd's Office
 * using the Blender-authored GLB asset (`/models/post_office.glb`), preserving:
 *  - Exact 3-zone floorplan (Entry Vestibule, Boyd's Office, Back Cell Room)
 *  - All 30 collision boxes & walkable floor zones
 *  - Front Door + Back Cell Door + Sliding Boyd's Revolver Drawer + Revolver pickup
 *  - Wind-rippling tattered American flag on the 11.4m front flagpole
 *  - Distance-culled interior props & dusk/night interior/window illumination
 */
export function buildExactPostOffice(lm, baseY, textures) {
  const root = new THREE.Group();
  const rotY = lm.rotY ?? 0;
  root.position.set(lm.x, baseY, lm.z);
  root.rotation.y = rotY;
  root.name = 'Landmark_post_office_exact';
  root.userData.dynamic = true;

  const FLOOR_Y = 0.24;
  const W = 14.4;
  const D = 10.2;
  const fz = D * 0.5; // +5.1
  const backWallZ = -1.35;
  const rearWallZ = -fz + 0.22;
  const partX = -1.15;

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const absCosR = Math.abs(cosR);
  const absSinR = Math.abs(sinR);
  const toWorld = (lx, lz) => ({
    x: lm.x + lx * cosR + lz * sinR,
    z: lm.z - lx * sinR + lz * cosR,
  });

  const colliders = [];
  const doors = [];
  const interactables = [];
  const floorZones = [];
  const matRefs = {};

  const interiorPropsGroup = new THREE.Group();
  interiorPropsGroup.userData.dynamic = true;
  root.add(interiorPropsGroup);

  const addLocalCollider = (lx, lz, hx, hz, activeFn = null) => {
    const w = toWorld(lx, lz);
    const c = {
      x: w.x,
      z: w.z,
      hx: absCosR * hx + absSinR * hz,
      hz: absSinR * hx + absCosR * hz,
    };
    if (activeFn) c.active = activeFn;
    colliders.push(c);
  };

  // =========================================================================
  // 1. WALKABLE FLOOR ZONES (EXACT MATCH WITH ORIGINAL)
  // =========================================================================
  floorZones.push({
    containsAndHeight(wx, wz) {
      const dx = wx - lm.x;
      const dz = wz - lm.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      if (lx >= -7.0 && lx <= 7.0 && lz >= -4.95 && lz <= 5.05) {
        return [baseY + FLOOR_Y, baseY + FLOOR_Y + 3.45];
      }
      if (lx >= -3.0 && lx <= -0.6 && lz > 5.05 && lz <= 6.4) {
        const t = Math.max(0, Math.min(1, 1 - (lz - 5.05) / 1.35));
        return baseY + t * FLOOR_Y;
      }
      return null;
    },
  });

  // =========================================================================
  // 2. STATIC COLLISION VOLUME MAP (30 COLLIDERS PRESERVED 1:1)
  // =========================================================================
  const poleX = -5.55;
  const poleZ = fz + 2.35;
  const poleH = 11.4;

  // Exterior shell walls & flagpole
  addLocalCollider(-4.85, fz, 2.35, 0.22);
  addLocalCollider(3.02, fz, 4.18, 0.22);
  addLocalCollider(-W * 0.5, 0, 0.22, D * 0.5);
  addLocalCollider(W * 0.5, 0, 0.22, D * 0.5);
  addLocalCollider(0, -fz, W * 0.5, 0.22);
  addLocalCollider(poleX, poleZ, 0.25, 0.25);

  // Vestibule back wall, cabin partition bays, cooler, postal counter & trash bin
  addLocalCollider(-4.06, 0.55, 2.99, 0.16);
  addLocalCollider(partX, 3.5, 0.16, 1.45);
  addLocalCollider(partX, -0.395, 0.16, 1.04);
  addLocalCollider(partX + 0.32, -0.1, 0.26, 0.26);
  addLocalCollider(-4.65, 2.08, 0.44, 1.52);
  addLocalCollider(-3.55, 0.95, 0.26, 0.26);

  // Boyd's Office side table, twin center desks, chairs, clerk desk, credenza & files
  const sideTableX = -0.68;
  const sideTableZ = 3.45;
  addLocalCollider(sideTableX, sideTableZ, 0.4, 1.16);

  const deskX = 2.55;
  const deskZ = 1.15;
  const desk2Z = deskZ + 1.01;
  addLocalCollider(deskX, (deskZ + desk2Z) * 0.5, 1.06, 1.06);
  addLocalCollider(deskX - 0.08, deskZ - 0.88, 0.32, 0.32);
  addLocalCollider(deskX + 0.12, desk2Z + 0.88, 0.32, 0.32);

  addLocalCollider(4.65, 4.35, 0.8, 0.42);
  addLocalCollider(4.55, 3.55, 0.32, 0.32);

  const mapZ = 1.65;
  const credX = 6.62;
  addLocalCollider(credX, mapZ, 0.4, 1.24);
  addLocalCollider(6.62, -0.48, 0.38, 0.68);

  // Rear office wall & 6x8 cubby grid
  addLocalCollider(0.195, backWallZ, 1.35, 0.16);
  addLocalCollider(4.855, backWallZ, 2.2, 0.16);
  addLocalCollider(4.65, backWallZ + 0.27, 1.22, 0.22);

  // Holding Cell & Back Room: Cot, sink, table, chair, storage racks
  addLocalCollider(5.45, -4.28, 1.02, 0.48);
  addLocalCollider(3.15, rearWallZ + 0.25, 0.38, 0.28);
  addLocalCollider(-0.45, -4.15, 0.76, 0.46);
  addLocalCollider(-0.45, -3.28, 0.32, 0.32);
  addLocalCollider(-5.0, rearWallZ + 0.32, 0.74, 0.28);
  addLocalCollider(-6.55, -0.35, 0.28, 0.74);

  // =========================================================================
  // 3. SYNCHRONOUS INTERACTIVE PIVOTS (DOORS + BOYD'S REVOLVER DRAWER)
  // =========================================================================
  // Front Door
  const doorW = 1.24;
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.userData.dynamic = true;
  frontDoorPivot.position.set(-2.48, FLOOR_Y, fz);
  root.add(frontDoorPivot);

  const doorWorld = toWorld(-1.86, fz);
  const poDoor = {
    id: 'post_office_front_door',
    label: "Sheriff's Office Door",
    isOpen: false,
    openAmount: 0,
    pivot: frontDoorPivot,
    maxAngle: 1.58,
    worldPos: new THREE.Vector3(doorWorld.x, baseY + FLOOR_Y + 1.15, doorWorld.z),
    chime: false,
    toggle() {
      this.isOpen = !this.isOpen;
      return this.isOpen;
    },
    update(dt) {
      const target = this.isOpen ? 1 : 0;
      if (Math.abs(target - this.openAmount) > 0.0005) {
        this.openAmount += (target - this.openAmount) * Math.min(1, dt * 7.5);
        this.pivot.rotation.y = this.openAmount * this.maxAngle;
      }
    },
  };
  addLocalCollider(-1.86, fz, doorW * 0.5, 0.22, () => poDoor.openAmount < 0.4);
  doors.push(poDoor);

  // Back Cell Room Door
  const backDoorW = 1.06;
  const backDoorPivot = new THREE.Group();
  backDoorPivot.userData.dynamic = true;
  backDoorPivot.position.set(1.57, FLOOR_Y, backWallZ);
  root.add(backDoorPivot);

  const backDoorWorld = toWorld(2.1, backWallZ);
  const backCellDoor = {
    id: 'back_cell_door',
    label: 'Back Cell Room Door',
    isOpen: false,
    openAmount: 0,
    pivot: backDoorPivot,
    maxAngle: 1.55,
    worldPos: new THREE.Vector3(backDoorWorld.x, baseY + FLOOR_Y + 1.15, backDoorWorld.z),
    chime: false,
    toggle() {
      this.isOpen = !this.isOpen;
      return this.isOpen;
    },
    update(dt) {
      const target = this.isOpen ? 1 : 0;
      if (Math.abs(target - this.openAmount) > 0.0005) {
        this.openAmount += (target - this.openAmount) * Math.min(1, dt * 7.0);
        this.pivot.rotation.y = this.openAmount * this.maxAngle;
      }
    },
  };
  addLocalCollider(2.1, backWallZ, backDoorW * 0.5, 0.16, () => backCellDoor.openAmount < 0.4);
  doors.push(backCellDoor);

  // Boyd's Sliding Revolver Drawer + Revolver Pickup
  const drawerGroup = new THREE.Group();
  drawerGroup.userData.dynamic = true;
  drawerGroup.position.set(deskX + 0.68, FLOOR_Y + 0.61, deskZ);
  root.add(drawerGroup);

  const revolverPivot = new THREE.Group();
  revolverPivot.userData.dynamic = true;
  drawerGroup.add(revolverPivot);

  const drawerWorld = toWorld(deskX + 0.68, deskZ - 0.55);
  const boydDrawer = {
    id: 'boyd_revolver_drawer',
    label: "Boyd's Desk Drawer",
    isOpen: false,
    openAmount: 0,
    hasRevolver: true,
    group: drawerGroup,
    revolverMesh: revolverPivot,
    worldPos: new THREE.Vector3(drawerWorld.x, baseY + FLOOR_Y + 0.65, drawerWorld.z),
    toggle() {
      this.isOpen = !this.isOpen;
      return this.isOpen;
    },
    takeRevolver() {
      if (!this.isOpen || !this.hasRevolver) return false;
      this.hasRevolver = false;
      this.revolverMesh.visible = false;
      return true;
    },
    update(dt) {
      const target = this.isOpen ? 1 : 0;
      if (Math.abs(target - this.openAmount) > 0.0005) {
        this.openAmount += (target - this.openAmount) * Math.min(1, dt * 8.0);
        this.group.position.z = deskZ - this.openAmount * 0.44;
      }
    },
  };
  doors.push(boydDrawer);
  interactables.push(boydDrawer);

  // =========================================================================
  // 4. WIND-ANIMATED TATTERED US FLAG (KEPT PROCEDURAL FOR VERTEX ANIMATION)
  // =========================================================================
  const flagW = 2.35;
  const flagH = 1.32;
  const flagGeo = new THREE.PlaneGeometry(flagW, flagH, 14, 6);
  flagGeo.translate(flagW * 0.5, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({
    map: textures.tatteredFlag,
    transparent: true,
    alphaTest: 0.15,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.userData.dynamic = true;
  flagMesh.position.set(poleX + 0.07, poleH - 1.1, poleZ);
  flagMesh.rotation.y = -0.35;
  flagMesh.castShadow = true;
  root.add(flagMesh);
  const flagBasePos = flagGeo.attributes.position.array.slice();

  // =========================================================================
  // 5. INTERIOR LIGHTING
  // =========================================================================
  const officeLight = new THREE.PointLight(0xdff0e6, 10, 18, 1.6);
  officeLight.position.set(2.4, FLOOR_Y + 2.95, 1.6);
  root.add(officeLight);

  const deskAccentLight = new THREE.PointLight(0xffcb82, 6.5, 10, 1.8);
  deskAccentLight.position.set(2.6, FLOOR_Y + 1.65, 1.4);
  root.add(deskAccentLight);

  const backRoomLight = new THREE.PointLight(0xd8eae0, 8.5, 16, 1.6);
  backRoomLight.position.set(0.5, FLOOR_Y + 2.9, -3.1);
  root.add(backRoomLight);

  // =========================================================================
  // 6. ASYNC BLENDER GLB LOADING & PIVOT WIRING
  // =========================================================================
  const loadPromise = SHARED_GLTF_LOADER.loadAsync('./models/post_office.glb')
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
            if (mat.name === 'Mat_POGlass') {
              mat.color.setHex(0x2c3134);
              mat.emissive.setHex(0xffb85c);
              mat.opacity = 0.36;
            }
          } else if (DOUBLE_SIDED_MAT_NAMES.has(mat.name)) {
            mat.side = THREE.DoubleSide;
          }
          if (GLOW_MAT_NAMES.has(mat.name)) {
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

      const attachToPivot = (nodeName, targetParent) => {
        const obj = model.getObjectByName(nodeName);
        if (!obj) return;
        obj.removeFromParent();
        obj.position.set(0, 0, 0);
        obj.rotation.set(0, 0, 0);
        obj.scale.set(1, 1, 1);
        targetParent.add(obj);
      };

      attachToPivot('DoorLeaf_post_office_front_door', frontDoorPivot);
      attachToPivot('DoorLeaf_back_cell_door', backDoorPivot);
      attachToPivot('Drawer_boyd_revolver', drawerGroup);
      attachToPivot('Prop_boyd_revolver', revolverPivot);

      const propsNode = model.getObjectByName('PO_Interior_Props');
      if (propsNode) {
        propsNode.removeFromParent();
        interiorPropsGroup.add(propsNode);
      }

      root.add(model);
    })
    .catch((err) => {
      console.error('Failed to load ./models/post_office.glb:', err);
    });

  let windTime = 0;
  const frontLight = toWorld(-1.86, fz + 1.8);

  return {
    root,
    colliders,
    doors,
    interactables,
    floorZones,
    loadPromise,
    warmLightAnchor: new THREE.Vector3(frontLight.x, baseY + 3.3, frontLight.z),
    update(dt, timeMode, cameraPos) {
      poDoor.update(dt);
      boydDrawer.update(dt);
      backCellDoor.update(dt);

      const dx = cameraPos ? cameraPos.x - lm.x : 0;
      const dz = cameraPos ? cameraPos.z - lm.z : 0;
      const distSq = dx * dx + dz * dz;

      interiorPropsGroup.visible = distSq < 55 * 55;

      const isNight = timeMode === 'night';
      const isDusk = timeMode === 'dusk';
      const lit = isNight || isDusk || distSq < 26 * 26;
      officeLight.visible = lit;
      deskAccentLight.visible = lit;
      backRoomLight.visible = lit;
      officeLight.intensity = isNight ? 13 : isDusk ? 10 : 8;
      deskAccentLight.intensity = isNight ? 10.5 : isDusk ? 7 : 4;
      backRoomLight.intensity = isNight ? 10.5 : isDusk ? 8 : 6.5;

      if (matRefs.Mat_POGlass) {
        matRefs.Mat_POGlass.emissiveIntensity = isNight ? 0.46 : isDusk ? 0.2 : 0.04;
      }
      if (matRefs.Mat_POWarmGlow) {
        matRefs.Mat_POWarmGlow.emissiveIntensity = isNight ? 2.6 : isDusk ? 2.0 : 1.0;
      }
      if (matRefs.Mat_POFluorTube) {
        matRefs.Mat_POFluorTube.emissiveIntensity = isNight ? 2.4 : isDusk ? 1.8 : 1.0;
      }

      if (distSq < 85 * 85) {
        windTime += dt * 4.2;
        const posAttr = flagGeo.attributes.position;
        const arr = posAttr.array;
        for (let i = 0; i < posAttr.count; i++) {
          const bx = flagBasePos[i * 3];
          const by = flagBasePos[i * 3 + 1];
          const reach = bx / flagW;
          arr[i * 3 + 2] =
            Math.sin(windTime - bx * 2.8 + by * 1.1) * 0.16 * reach +
            Math.cos(windTime * 1.7 - bx * 4.5) * 0.06 * reach;
        }
        posAttr.needsUpdate = true;
      }
    },
  };
}
