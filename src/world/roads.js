import * as THREE from 'three';
import { ROADS } from '../data/townLayout.js';
import { getTerrainHeight, distanceToNearestRoad } from './terrain.js';
import { batchStaticGroup } from './geometryBatcher.js';

/**
 * Generates a terrain-conformed 3D road ribbon with crowned asphalt/gravel deck,
 * upward-facing normals (+Y), and tapered earth shoulders to prevent clipping or Z-fighting.
 */
function buildRoadRibbon(road, textures) {
  const curvePts = road.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal', 0.45);

  const approxLen = curve.getLength();
  const divisions = Math.max(32, Math.ceil(approxLen / 1.5));
  const halfW = road.width * 0.5;
  const shoulderW = halfW + 1.35;

  // Flush road deck elevation so roads, driveways, and building front steps share one seamless ground plane!
  const layerLift =
    road.type === 'highway'
      ? 0.095
      : road.type === 'asphalt'
      ? 0.08
      : road.type === 'gravel'
      ? 0.06
      : 0.045;

  // 5 cross-section vertices per slice: left-skirt, left-edge, center-crown, right-edge, right-skirt
  const profileOffsets = [-shoulderW, -halfW, 0, halfW, shoulderW];
  const profileHeights = [-0.22, layerLift - 0.02, layerLift, layerLift - 0.02, -0.22];
  const profileUVs = [0.0, 0.12, 0.5, 0.88, 1.0];

  const cols = profileOffsets.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  let accumDist = 0;
  let prevPt = null;

  for (let i = 0; i <= divisions; i++) {
    const t = i / divisions;
    const pt = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    // Right-hand side perpendicular vector along XZ plane
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

    if (prevPt) {
      accumDist += pt.distanceTo(prevPt);
    }
    prevPt = pt;

    const vCoord = accumDist / (road.type === 'highway' ? 14 : 10);
    const centerGround = getTerrainHeight(pt.x, pt.z);

    for (let c = 0; c < cols; c++) {
      const wx = pt.x + right.x * profileOffsets[c];
      const wz = pt.z + right.z * profileOffsets[c];
      const localGround = getTerrainHeight(wx, wz);
      // Keep the paved driving surface gently leveled against hillsides while skirts sink into terrain
      const isDeck = c >= 1 && c <= 3;
      const baseH = isDeck ? Math.max(localGround, centerGround * 0.65 + localGround * 0.35) : localGround;
      const wy = baseH + profileHeights[c];
      positions.push(wx, wy, wz);
      uvs.push(profileUVs[c], vCoord);
    }

    if (i < divisions) {
      const row0 = i * cols;
      const row1 = (i + 1) * cols;
      for (let c = 0; c < cols - 1; c++) {
        // Counter-clockwise winding viewed from +Y so every road normal faces UP (+Y)!
        indices.push(row0 + c, row0 + c + 1, row1 + c);
        indices.push(row0 + c + 1, row1 + c + 1, row1 + c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  let map = textures.townAsphalt;
  let color = 0xe2e2dc;
  let roughness = 0.88;
  let polyFactor = -2.5;

  if (road.type === 'highway') {
    map = textures.highwayAsphalt;
    color = 0xdfdfd9;
    polyFactor = -3.5;
  } else if (road.type === 'gravel') {
    map = textures.gravelRoad;
    color = 0xd6cfc0;
    roughness = 0.95;
    polyFactor = -1.8;
  } else if (road.type === 'trail') {
    map = textures.gravelRoad;
    color = 0xb8af96;
    roughness = 0.97;
    polyFactor = -1.2;
  }

  const mat = new THREE.MeshStandardMaterial({
    map,
    color,
    roughness,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: polyFactor,
    polygonOffsetUnits: polyFactor,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = `Road_${road.id}`;
  return { mesh, curve };
}

/**
 * Adds seamless rounded asphalt/gravel pads at major town junctions so road joins look crisp.
 */
function buildJunctionPads(group, textures) {
  const junctions = [
    { x: -105, z: -94, r: 5.8, type: 'asphalt' }, // Upper Fennerty x Highway
    { x: -104, z: -36, r: 5.8, type: 'asphalt' }, // Lower Fennerty x Highway
    { x: -98, z: 67, r: 6.2, type: 'asphalt' }, // Main Street x Highway
    { x: 6, z: 65.5, r: 5.4, type: 'asphalt' }, // Main Street x Central Lane
    { x: 6, z: 124, r: 5.8, type: 'asphalt' }, // Southern Crossroad
    { x: -6, z: -32, r: 4.8, type: 'asphalt' }, // Fennerty x Central Lane
    { x: 67, z: -88, r: 4.8, type: 'asphalt' }, // Fennerty x Clinic Spur
    { x: 108, z: 108, r: 5.6, type: 'asphalt' }, // East Loop Curve join
    { x: 96, z: 122, r: 4.8, type: 'gravel' }, // SE Track junction
  ];

  const asphaltPadMat = new THREE.MeshStandardMaterial({
    map: textures.townAsphalt,
    color: 0xdad9d2,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const gravelPadMat = new THREE.MeshStandardMaterial({
    map: textures.gravelRoad,
    color: 0xcfc7b6,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  for (const j of junctions) {
    const jr = j.r * 1.18;
    const geo = new THREE.CylinderGeometry(jr, jr + 1.1, 0.22, 16);
    const mesh = new THREE.Mesh(geo, j.type === 'asphalt' ? asphaltPadMat : gravelPadMat);
    const y = getTerrainHeight(j.x, j.z);
    mesh.position.set(j.x, y + (j.type === 'asphalt' ? -0.025 : -0.045), j.z);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function createStreetLampConeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, 'rgba(255, 218, 150, 0.20)');
  g.addColorStop(0.28, 'rgba(255, 202, 124, 0.08)');
  g.addColorStop(0.68, 'rgba(255, 188, 108, 0.02)');
  g.addColorStop(1.0, 'rgba(255, 180, 96, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStreetLampPoolTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 210, 132, 0.46)');
  g.addColorStop(0.38, 'rgba(255, 190, 104, 0.20)');
  g.addColorStop(0.72, 'rgba(235, 170, 92, 0.06)');
  g.addColorStop(1.0, 'rgba(235, 170, 92, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the iconic FROM weathered wooden utility poles, sagging wires, AND
 * detailed gooseneck / cobra-head street lamps with volumetric fog light cones
 * and ground light pools along Main Street, West Highway, Central Lane, and Colony Hill.
 */
function buildPowerLines(roadGroup) {
  const polesRoot = new THREE.Group();
  polesRoot.name = 'UtilityPolesBatched';

  const lampFxGroup = new THREE.Group();
  lampFxGroup.name = 'StreetLampVolumetricFX';
  lampFxGroup.userData.dynamic = true;

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x4b3f34,
    roughness: 0.95,
  });
  const ironPostMat = new THREE.MeshStandardMaterial({
    color: 0x2c3338,
    roughness: 0.52,
    metalness: 0.72,
  });
  const hoodMetalMat = new THREE.MeshStandardMaterial({
    color: 0x525a60,
    roughness: 0.42,
    metalness: 0.78,
  });
  const wireMat = new THREE.LineBasicMaterial({
    color: 0x181a1a,
    transparent: true,
    opacity: 0.78,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4ad,
    emissive: 0xffbe64,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const coneMat = new THREE.MeshBasicMaterial({
    map: createStreetLampConeTexture(),
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  coneMat.userData.keepUnlit = true;

  const poolMat = new THREE.MeshBasicMaterial({
    map: createStreetLampPoolTexture(),
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
  poolMat.userData.keepUnlit = true;

  const poleRuns = [
    // Along Main Street (north shoulder)
    [
      [-92, 61],
      [-68, 61],
      [-42, 60.5],
      [-14, 60.5],
      [14, 60.5],
      [42, 61],
      [70, 62.5],
      [104, 67],
    ],
    // Along West Main Highway (east shoulder)
    [
      [-99, -200],
      [-98, -145],
      [-97, -98],
      [-96, -42],
      [-95, 12],
      [-92, 61],
    ],
    // Up Central Lane toward Fennerty Crescent & Colony House
    [
      [11, 60.5],
      [9, 26],
      [4, -8],
      [-10, -37],
      [-28, -78],
      [-40, -112],
    ],
  ];

  // Dedicated Town Sidewalk Cast-Iron Street Lamps flanking south Main Street, plazas & hills
  const standaloneStreetLamps = [
    { x: -83, z: 72.5, yaw: Math.PI },       // Outside Church & Sara's House
    { x: -58, z: 72.5, yaw: Math.PI },       // Outside Tian-Chen's Diner West
    { x: -46, z: 72.5, yaw: Math.PI },       // Outside Diner Front Entrance
    { x: -24, z: 72.5, yaw: Math.PI },       // Outside Matthews House
    { x: -3.5, z: 72.5, yaw: Math.PI },      // Outside Grand Rapids Bus
    { x: 22, z: 72.5, yaw: Math.PI },        // Near The Box & Central Crosswalk
    { x: 38, z: 72.5, yaw: Math.PI },        // Outside Sheriff's Post Office
    { x: 78, z: 59.0, yaw: -0.25 },          // Outside Gas Station / Tom's Bar
    { x: 118, z: 86.0, yaw: -Math.PI * 0.5 },// Near Barn Road Turnoff
    { x: -25.5, z: -126.0, yaw: 0.35 },       // Colony House Front Driveway East (clear of parked truck)
    { x: -62.0, z: -126.5, yaw: -0.35 },      // Colony House West Porch Path (clear of parked sedan)
    { x: 95, z: -96.0, yaw: -1.1 },          // Clinic / Schoolhouse Approach
  ];

  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.6, 8);
  const crossArmGeo = new THREE.BoxGeometry(1.9, 0.14, 0.14);
  const bracketArmGeo = new THREE.CylinderGeometry(0.032, 0.04, 1.35, 6);
  const lampHoodGeo = new THREE.CylinderGeometry(0.16, 0.34, 0.2, 10);
  const lampLensGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const streetPostGeo = new THREE.CylinderGeometry(0.075, 0.13, 6.2, 8);
  const streetBaseGeo = new THREE.CylinderGeometry(0.19, 0.25, 0.55, 8);
  const coneGeo = new THREE.CylinderGeometry(0.22, 2.35, 7.0, 16, 1, true);
  const poolGeo = new THREE.CircleGeometry(6.2, 20);
  poolGeo.rotateX(-Math.PI / 2);

  const streetLampPositions = [];
  const allWireSegmentVerts = [];
  const poleColliders = [];

  const ensureOffRoad = (inX, inZ) => {
    let x = inX;
    let z = inZ;
    if (distanceToNearestRoad(x, z).dist < 1.85) {
      let bestX = x;
      let bestZ = z;
      let bestD = distanceToNearestRoad(x, z).dist;
      for (let r = 1.5; r <= 10.5 && bestD < 2.25; r += 1.5) {
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          const tx = x + Math.cos(ang) * r;
          const tz = z + Math.sin(ang) * r;
          const d = distanceToNearestRoad(tx, tz).dist;
          if (d > bestD) {
            bestD = d;
            bestX = tx;
            bestZ = tz;
          }
        }
      }
      x = bestX;
      z = bestZ;
    }
    return [x, z];
  };

  const attachLuminaire = (parentGroup, worldX, baseY, worldZ, yaw, mountHeight, reachZ = 1.05) => {
    const arm = new THREE.Mesh(bracketArmGeo, hoodMetalMat);
    arm.position.set(0, mountHeight - 0.15, reachZ * 0.5);
    arm.rotation.x = Math.PI * 0.42;
    parentGroup.add(arm);

    const hood = new THREE.Mesh(lampHoodGeo, hoodMetalMat);
    hood.position.set(0, mountHeight + 0.02, reachZ);
    hood.castShadow = true;
    parentGroup.add(hood);

    const lens = new THREE.Mesh(lampLensGeo, bulbMat);
    lens.scale.set(1.0, 0.62, 1.25);
    lens.position.set(0, mountHeight - 0.09, reachZ);
    parentGroup.add(lens);

    // Compute world coordinates of the hanging lamp head
    const wx = worldX + Math.sin(yaw) * reachZ;
    const wz = worldZ + Math.cos(yaw) * reachZ;
    const wy = baseY + mountHeight - 0.12;
    streetLampPositions.push(new THREE.Vector3(wx, wy, wz));

    // Volumetric downward fog light cone
    const coneH = Math.max(4.5, wy - getTerrainHeight(wx, wz));
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.scale.set(1, coneH / 7.2, 1);
    cone.position.set(wx, wy - coneH * 0.5 + 0.05, wz);
    cone.userData.skipPbrEnhance = true;
    cone.renderOrder = 4;
    lampFxGroup.add(cone);

    // Ground road light-pool halo
    const groundY = getTerrainHeight(wx, wz);
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.set(wx, groundY + 0.11, wz);
    pool.userData.skipPbrEnhance = true;
    pool.renderOrder = 3;
    lampFxGroup.add(pool);
  };

  for (const run of poleRuns) {
    const topLeftPts = [];
    const topRightPts = [];

    for (let i = 0; i < run.length; i++) {
      const [x, z] = ensureOffRoad(run[i][0], run[i][1]);
      const y = getTerrainHeight(x, z);

      const poleGroup = new THREE.Group();
      poleGroup.position.set(x, y, z);

      const next = run[Math.min(i + 1, run.length - 1)];
      const prev = run[Math.max(i - 1, 0)];
      const angle = Math.atan2(next[0] - prev[0], next[1] - prev[1]);
      // Aim utility pole streetlamp arm toward nearest road centerline
      const toRoadYaw = z >= 58 && z <= 68 ? 0 : angle + Math.PI * 0.5;
      poleGroup.rotation.y = angle;

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 4.2;
      pole.castShadow = true;
      poleGroup.add(pole);

      const arm = new THREE.Mesh(crossArmGeo, poleMat);
      arm.position.y = 8.1;
      poleGroup.add(arm);

      if (z > -155 && z < 95) {
        const lampHolder = new THREE.Group();
        lampHolder.rotation.y = toRoadYaw - angle;
        poleGroup.add(lampHolder);
        attachLuminaire(lampHolder, x, y, z, toRoadYaw, 7.35, 1.12);
      }

      polesRoot.add(poleGroup);
      poleColliders.push({ x, z, hx: 0.24, hz: 0.24 });

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      topLeftPts.push(new THREE.Vector3(x - cosA * 0.78, y + 8.15, z + sinA * 0.78));
      topRightPts.push(new THREE.Vector3(x + cosA * 0.78, y + 8.15, z - sinA * 0.78));
    }

    // Collect all sagging wires into ONE single LineSegments geometry (1 draw call instead of 36!)
    const collectSaggingWires = (pts) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const mid = a.clone().lerp(b, 0.5);
        mid.y -= Math.min(1.6, a.distanceTo(b) * 0.032);
        const sagCurve = new THREE.QuadraticBezierCurve3(a, mid, b);
        const samples = sagCurve.getPoints(8);
        for (let s = 0; s < samples.length - 1; s++) {
          allWireSegmentVerts.push(
            samples[s].x,
            samples[s].y,
            samples[s].z,
            samples[s + 1].x,
            samples[s + 1].y,
            samples[s + 1].z
          );
        }
      }
    };
    collectSaggingWires(topLeftPts);
    collectSaggingWires(topRightPts);
  }

  // Add standalone vintage cast-iron sidewalk street lamps
  for (const sl of standaloneStreetLamps) {
    const [x, z] = ensureOffRoad(sl.x, sl.z);
    const y = getTerrainHeight(x, z);
    const postGroup = new THREE.Group();
    postGroup.position.set(x, y, z);
    postGroup.rotation.y = sl.yaw;

    const base = new THREE.Mesh(streetBaseGeo, ironPostMat);
    base.position.y = 0.25;
    base.castShadow = true;
    postGroup.add(base);

    const post = new THREE.Mesh(streetPostGeo, ironPostMat);
    post.position.y = 3.1;
    post.castShadow = true;
    postGroup.add(post);

    attachLuminaire(postGroup, x, y, z, sl.yaw, 6.05, 0.95);
    polesRoot.add(postGroup);
    poleColliders.push({ x, z, hx: 0.22, hz: 0.22 });
  }

  // Merge all pole, iron post & luminaire meshes into minimal batched draw calls!
  batchStaticGroup(polesRoot);
  roadGroup.add(polesRoot);
  roadGroup.add(lampFxGroup);

  if (allWireSegmentVerts.length > 0) {
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(allWireSegmentVerts, 3));
    roadGroup.add(new THREE.LineSegments(wireGeo, wireMat));
  }

  return {
    lampBulbMaterial: bulbMat,
    lampConeMaterial: coneMat,
    lampPoolMaterial: poolMat,
    streetLampPositions,
    colliders: poleColliders,
  };
}

export function buildRoadNetwork(textures) {
  const group = new THREE.Group();
  group.name = 'FromRoadNetwork';

  for (const road of ROADS) {
    const { mesh } = buildRoadRibbon(road, textures);
    group.add(mesh);
  }

  buildJunctionPads(group, textures);

  const powerInfo = buildPowerLines(group);

  return { group, ...powerInfo };
}
