import * as THREE from 'three';
import { getTerrainHeight, getLandmarkBaseHeight } from './terrain.js';
import { triggerFromLoopEffect } from './fromLoop.js';

const TUNNEL_Y = -9.5; // Deep, clean level beneath the entire town (zero grass/basement overlap!)

export const HIDDEN_FOREST_PORTALS = [
  { id: 'portal_nw', label: 'NW Forest Cave Portal', x: -142, z: -98, tunnelX: -64, tunnelZ: 0 },
  { id: 'portal_ne', label: 'NE Woods Cave Portal', x: 146, z: -124, tunnelX: 60, tunnelZ: -1.6 },
  { id: 'portal_east', label: 'East Barn Woods Portal', x: 148, z: 36, tunnelX: 64, tunnelZ: 1.4 },
  { id: 'portal_south', label: 'South Forest Cave Portal', x: -24, z: 178, tunnelX: 0, tunnelZ: 64 },
];

/**
 * Builds the neat, clean Underground Tunnel Network beneath the entire town:
 * - Central Vaulted Hub (0, -9.5, 0) + 4 clean stone-arched corridors (N, S, E, W)
 * - 4 Hidden Mossy Forest Cave Portals where Night Creatures emerge at dark (and players can enter/exit!)
 * - Secret Iron-Banded Tunnel Door inside Colony House Basement connecting straight to the North Tunnel!
 */
export function buildUndergroundNetwork(scene, colliders, floorZones, doorsList) {
  const root = new THREE.Group();
  root.name = 'FromUndergroundTunnelNetwork';
  scene.add(root);

  const floorMat = new THREE.MeshStandardMaterial({ color: 0x3b3833, roughness: 0.94 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x4b4842, roughness: 0.92 });
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x322f2b, roughness: 0.9 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x3c403a, roughness: 0.96 });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x263b22, roughness: 0.94 });
  const doorWoodMat = new THREE.MeshStandardMaterial({ color: 0x3a281c, roughness: 0.92 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222428, metalness: 0.65, roughness: 0.45 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xff9e3d,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const addBox = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  // 1. Central Vaulted Underground Hub (14m x 14m at x=0, z=0, y=TUNNEL_Y)
  const HUB = 14;
  const H = 3.8;
  addBox(HUB, 0.3, HUB, 0, TUNNEL_Y - 0.15, 0, floorMat);
  addBox(HUB, 0.35, HUB, 0, TUNNEL_Y + H, 0, ribMat);
  const addTunnelFloorZone = (zx, zz, hx, hz) => {
    floorZones.push({
      x: zx,
      z: zz,
      hx,
      hz,
      y: TUNNEL_Y,
      isCave: true,
      containsAndHeight(wx, wz) {
        return Math.abs(wx - zx) <= hx && Math.abs(wz - zz) <= hz ? TUNNEL_Y : null;
      },
    });
  };
  addTunnelFloorZone(0, 0, HUB * 0.5, HUB * 0.5);

  // 4 corner pillars + warm hub lanterns
  for (const sx of [-5.2, 5.2]) {
    for (const sz of [-5.2, 5.2]) {
      addBox(0.75, H, 0.75, sx, TUNNEL_Y + H * 0.5, sz, ribMat);
      addBox(0.28, 0.34, 0.28, sx * 0.88, TUNNEL_Y + 2.4, sz * 0.88, lanternMat);
    }
  }
  const hubLight = new THREE.PointLight(0xffb464, 14, 34, 1.4);
  hubLight.position.set(0, TUNNEL_Y + 2.8, 0);
  root.add(hubLight);

  // Helper to build a neat, straight vaulted stone corridor with walkable floor & side wall colliders
  const buildCorridor = (x1, z1, x2, z2, width = 4.6) => {
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const lenX = Math.abs(x2 - x1);
    const lenZ = Math.abs(z2 - z1);
    const alongZ = lenZ >= lenX;
    const len = alongZ ? lenZ : lenX;

    const w = alongZ ? width : len;
    const d = alongZ ? len : width;

    // Clean smooth stone floor & ceiling
    addBox(w, 0.3, d, cx, TUNNEL_Y - 0.15, cz, floorMat);
    addBox(w + 0.6, 0.35, d + 0.6, cx, TUNNEL_Y + H, cz, ribMat);
    addTunnelFloorZone(cx, cz, w * 0.5, d * 0.5);

    // Solid side walls + neat arched ceiling ribs & lanterns every 16m
    if (alongZ) {
      addBox(0.4, H, d, cx - width * 0.5 - 0.2, TUNNEL_Y + H * 0.5, cz, wallMat);
      addBox(0.4, H, d, cx + width * 0.5 + 0.2, TUNNEL_Y + H * 0.5, cz, wallMat);
      colliders.push(
        { x: cx - width * 0.5 - 0.2, z: cz, hx: 0.25, hz: d * 0.5, minY: TUNNEL_Y, maxY: TUNNEL_Y + H },
        { x: cx + width * 0.5 + 0.2, z: cz, hx: 0.25, hz: d * 0.5, minY: TUNNEL_Y, maxY: TUNNEL_Y + H }
      );
      for (let z = Math.min(z1, z2) + 8; z < Math.max(z1, z2); z += 16) {
        addBox(width, 0.28, 0.35, cx, TUNNEL_Y + H - 0.16, z, ribMat);
        addBox(0.22, 0.28, 0.22, cx - width * 0.44, TUNNEL_Y + 2.35, z, lanternMat);
      }
    } else {
      addBox(w, H, 0.4, cx, TUNNEL_Y + H * 0.5, cz - width * 0.5 - 0.2, wallMat);
      addBox(w, H, 0.4, cx, TUNNEL_Y + H * 0.5, cz + width * 0.5 + 0.2, wallMat);
      colliders.push(
        { x: cx, z: cz - width * 0.5 - 0.2, hx: w * 0.5, hz: 0.25, minY: TUNNEL_Y, maxY: TUNNEL_Y + H },
        { x: cx, z: cz + width * 0.5 + 0.2, hx: w * 0.5, hz: 0.25, minY: TUNNEL_Y, maxY: TUNNEL_Y + H }
      );
      for (let x = Math.min(x1, x2) + 8; x < Math.max(x1, x2); x += 16) {
        addBox(0.35, 0.28, width, x, TUNNEL_Y + H - 0.16, cz, ribMat);
        addBox(0.22, 0.28, 0.22, x, TUNNEL_Y + 2.35, cz - width * 0.44, lanternMat);
      }
    }
  };

  // Build 4 clean underground corridors radiating under the entire town
  buildCorridor(0, -68, 0, -7); // North corridor -> Colony House Basement Secret Door
  buildCorridor(0, 7, 0, 68);   // South corridor -> South Forest Portal & Monster Cave
  buildCorridor(-68, 0, -7, 0); // West corridor  -> NW Forest Portal
  buildCorridor(7, 0, 68, 0);   // East corridor  -> NE & East Forest Portals

  // End cap walls + SOLID colliders for each corridor so nobody can walk into the void!
  addBox(5.2, H, 0.4, 0, TUNNEL_Y + H * 0.5, -68.2, wallMat);
  addBox(5.2, H, 0.4, 0, TUNNEL_Y + H * 0.5, 68.2, wallMat);
  addBox(0.4, H, 5.2, -68.2, TUNNEL_Y + H * 0.5, 0, wallMat);
  addBox(0.4, H, 5.2, 68.2, TUNNEL_Y + H * 0.5, 0, wallMat);
  colliders.push(
    { x: 0, z: -68.2, hx: 2.8, hz: 0.35, minY: TUNNEL_Y - 0.5, maxY: TUNNEL_Y + H },
    { x: 0, z: 68.2, hx: 2.8, hz: 0.35, minY: TUNNEL_Y - 0.5, maxY: TUNNEL_Y + H },
    { x: -68.2, z: 0, hx: 0.35, hz: 2.8, minY: TUNNEL_Y - 0.5, maxY: TUNNEL_Y + H },
    { x: 68.2, z: 0, hx: 0.35, hz: 2.8, minY: TUNNEL_Y - 0.5, maxY: TUNNEL_Y + H }
  );

  // Helper to safely teleport player between surface portals / Colony Basement / Underground Tunnels
  const movePlayerTo = (ctrl, tx, ty, tz, yaw, msg, enteringCave = false) => {
    if (!ctrl) return;
    if (ctrl.seatedVehicle) ctrl.exitSeat();
    ctrl.pos.set(tx, ty + 1.65, tz);
    ctrl.logicalFootY = ty;
    ctrl.velY = 0;
    ctrl.grounded = true;
    ctrl.yaw = yaw;
    ctrl.pitch = 0.0;
    if (enteringCave && !ctrl.flashlightOn) {
      ctrl.toggleFlashlight(true);
    }
    ctrl._syncCamera?.(0.016);
    triggerFromLoopEffect(msg);
  };

  // 2. Build 4 Camouflaged Hidden Forest Cave Portals on the surface + matching exits underground
  const portalWorldPositions = [];
  for (let i = 0; i < HIDDEN_FOREST_PORTALS.length; i++) {
    const p = HIDDEN_FOREST_PORTALS[i];
    const py = getTerrainHeight(p.x, p.z);
    portalWorldPositions.push(new THREE.Vector3(p.x, py, p.z));

    // Camouflaged mossy stone cave arch in the forest
    const arch = new THREE.Group();
    arch.position.set(p.x, py, p.z);
    const leftRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), rockMat);
    leftRock.position.set(-1.35, 1.1, 0);
    arch.add(leftRock);
    const rightRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), rockMat);
    rightRock.position.set(1.35, 1.1, 0);
    arch.add(rightRock);
    const topRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 0), mossMat);
    topRock.scale.set(1.5, 0.72, 1.1);
    topRock.position.set(0, 2.45, 0);
    arch.add(topRock);
    const darkOpening = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.4),
      new THREE.MeshBasicMaterial({ color: 0x050607, side: THREE.DoubleSide })
    );
    darkOpening.position.set(0, 1.2, 0.1);
    arch.add(darkOpening);
    // Solid back slab + side-rock colliders so players can't walk flat through the cave arch
    const backSlab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 0.7), rockMat);
    backSlab.position.set(0, 1.3, -0.45);
    arch.add(backSlab);
    colliders.push(
      { x: p.x - 1.45, z: p.z, hx: 0.75, hz: 0.9, minY: py - 0.5, maxY: py + 3.0 },
      { x: p.x + 1.45, z: p.z, hx: 0.75, hz: 0.9, minY: py - 0.5, maxY: py + 3.0 },
      { x: p.x, z: p.z - 0.55, hx: 1.6, hz: 0.4, minY: py - 0.5, maxY: py + 3.0 }
    );
    root.add(arch);

    // Surface -> Underground interactive portal
    if (Array.isArray(doorsList)) {
      doorsList.push({
        isPortal: true,
        label: p.label,
        worldPos: new THREE.Vector3(p.x, py + 1.1, p.z),
        getPromptText: () => `Enter ${p.label} (Underground Tunnels)`,
        toggle: (ctrl) =>
          movePlayerTo(ctrl, p.tunnelX, TUNNEL_Y, p.tunnelZ, 0, `Entered Underground Tunnels via ${p.label}`, true),
      });
    }
  }

  // Underground corridor exits back up to ALL 4 Forest Portals + Monster Cave passage!
  if (Array.isArray(doorsList)) {
    doorsList.push(
      {
        isPortal: true,
        label: 'NW Forest Exit',
        worldPos: new THREE.Vector3(-66.5, TUNNEL_Y + 1.2, 0),
        getPromptText: () => 'Climb Out to NW Forest Portal',
        toggle: (ctrl) => {
          const p = HIDDEN_FOREST_PORTALS[0];
          movePlayerTo(ctrl, p.x, getTerrainHeight(p.x, p.z), p.z + 2.5, 0, 'Emerged at NW Forest Portal');
        },
      },
      {
        isPortal: true,
        label: 'NE Woods Exit',
        worldPos: new THREE.Vector3(60.0, TUNNEL_Y + 1.2, -1.9),
        getPromptText: () => 'Climb Out to NE Woods Cave Portal',
        toggle: (ctrl) => {
          const p = HIDDEN_FOREST_PORTALS[1];
          movePlayerTo(ctrl, p.x, getTerrainHeight(p.x, p.z), p.z + 2.5, 0, 'Emerged at NE Woods Cave Portal');
        },
      },
      {
        isPortal: true,
        label: 'East Forest Exit',
        worldPos: new THREE.Vector3(66.5, TUNNEL_Y + 1.2, 0),
        getPromptText: () => 'Climb Out to East Barn Woods Portal',
        toggle: (ctrl) => {
          const p = HIDDEN_FOREST_PORTALS[2];
          movePlayerTo(ctrl, p.x, getTerrainHeight(p.x, p.z), p.z + 2.5, 0, 'Emerged at East Barn Woods Portal');
        },
      },
      {
        isPortal: true,
        label: 'South Forest Exit',
        worldPos: new THREE.Vector3(0, TUNNEL_Y + 1.2, 66.5),
        getPromptText: () => 'Climb Out to South Forest Cave Portal',
        toggle: (ctrl) => {
          const p = HIDDEN_FOREST_PORTALS[3];
          movePlayerTo(ctrl, p.x, getTerrainHeight(p.x, p.z), p.z - 2.5, Math.PI, 'Emerged at South Forest Portal');
        },
      },
      {
        isPortal: true,
        label: 'Monster Cave Passage (From Tunnel)',
        worldPos: new THREE.Vector3(0, TUNNEL_Y + 1.2, 61.5),
        getPromptText: () => 'Climb Passage -> Monster Ritual Cave',
        toggle: (ctrl) => {
          const caveBaseY = getLandmarkBaseHeight('monster_cave');
          movePlayerTo(ctrl, -112, caveBaseY - 3.8, 178.2, Math.PI, 'Entered Monster Ritual Cave from Tunnels', true);
        },
      },
      {
        isPortal: true,
        label: 'Underground Tunnel Passage (From Cave)',
        worldPos: new THREE.Vector3(-112, getLandmarkBaseHeight('monster_cave') - 2.6, 179.4),
        getPromptText: () => 'Descend Passage -> Underground Tunnels',
        toggle: (ctrl) => {
          movePlayerTo(ctrl, 0, TUNNEL_Y, 63.0, Math.PI, 'Descended into Underground Tunnels from Monster Cave', true);
        },
      }
    );
  }

  // 3. SECRET TUNNEL DOOR INSIDE COLONY HOUSE BASEMENT!
  const colonyBaseY = getLandmarkBaseHeight('colony_house');
  const colonyBsmtY = colonyBaseY - 2.65;
  const bsmtDoorX = -39.5;
  const bsmtDoorZ = -150.25;

  // Heavy iron-banded secret cellar door inside Colony House Basement
  const secretDoor = new THREE.Group();
  secretDoor.position.set(bsmtDoorX, colonyBsmtY, bsmtDoorZ);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.24), ribMat);
  frame.position.y = 1.15;
  secretDoor.add(frame);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.08, 0.12), doorWoodMat);
  panel.position.set(0, 1.08, 0.08);
  secretDoor.add(panel);
  for (const by of [0.55, 1.15, 1.75]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.09, 0.16), ironMat);
    band.position.set(0, by, 0.09);
    secretDoor.add(band);
  }
  root.add(secretDoor);

  // Matching secret iron-banded door at the North end of the Underground Tunnel (0, TUNNEL_Y, -67.8)
  const tunnelDoor = secretDoor.clone();
  tunnelDoor.position.set(0, TUNNEL_Y, -67.8);
  root.add(tunnelDoor);

  if (Array.isArray(doorsList)) {
    doorsList.push(
      {
        isPortal: true,
        label: 'Colony House Secret Tunnel Door',
        worldPos: new THREE.Vector3(bsmtDoorX, colonyBsmtY + 1.15, bsmtDoorZ + 0.5),
        getPromptText: () => 'Open Secret Tunnel Door (Enter Underground Tunnels)',
        toggle: (ctrl) =>
          movePlayerTo(
            ctrl,
            0,
            TUNNEL_Y,
            -65.5,
            Math.PI,
            'Opened Colony House Basement Secret Door -> Underground Tunnels'
          ),
      },
      {
        isPortal: true,
        label: 'Door to Colony House Basement',
        worldPos: new THREE.Vector3(0, TUNNEL_Y + 1.15, -67.2),
        getPromptText: () => 'Open Secret Door -> Colony House Basement',
        toggle: (ctrl) =>
          movePlayerTo(
            ctrl,
            bsmtDoorX,
            colonyBsmtY,
            bsmtDoorZ + 1.4,
            0,
            'Entered Colony House Basement via Secret Tunnel Door'
          ),
      }
    );
  }

  return {
    root,
    tunnelY: TUNNEL_Y,
    portals: HIDDEN_FOREST_PORTALS,
    portalWorldPositions,
  };
}
