import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LANDMARKS } from '../data/townLayout.js';
import { getTerrainHeight, distanceToNearestRoad } from './terrain.js';
import { applyFromWorldLoop, triggerFromLoopEffect } from './fromLoop.js';
import { batchStaticGroup } from './geometryBatcher.js';
import { enhanceSceneMaterialsAndShading } from './pbrShaderSystem.js';

const VEH_GLTF_LOADER = new GLTFLoader();
let VEH_KIT = null;
let VEH_KIT_PROMISE = null;

/**
 * Preload the sculpted Blender `vehicles_kit.glb` once so Town, Motel Pool & Car Graveyard
 * synchronously instantiate hyperrealistic 1971 F-100 Pickup & 1996 Crown Victoria meshes.
 */
export function preloadVehicleKit() {
    if (VEH_KIT_PROMISE) return VEH_KIT_PROMISE;
    VEH_KIT_PROMISE = VEH_GLTF_LOADER.loadAsync('./models/vehicles_kit.glb')
        .then((gltf) => {
            const nodes = {};
            gltf.scene.traverse((obj) => {
                if (obj.isMesh) {
                    obj.castShadow = true;
                    obj.receiveShadow = true;
                    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                    for (const m of mats) {
                        if (!m) continue;
                        if (m.name === 'Mat_VehGlass') {
                            m.transparent = true;
                            m.opacity = 0.22;
                            m.side = THREE.DoubleSide;
                            m.depthWrite = false;
                        }
                    }
                }
                if (obj.name && obj.name.startsWith('VehKit_')) {
                    nodes[obj.name] = obj;
                }
            });
            enhanceSceneMaterialsAndShading(gltf.scene);
            VEH_KIT = nodes;
            return nodes;
        })
        .catch((err) => {
            console.warn('vehicles_kit.glb load failed (using procedural fallback):', err);
            VEH_KIT = null;
            return null;
        });
    return VEH_KIT_PROMISE;
}

export function getVehicleKit() {
    return VEH_KIT;
}

/**
 * Clone a sculpted vehicle body or wheel from `vehicles_kit.glb`, isolating per-car paint
 * and toggleable emissive light materials without mutating shared kit templates.
 */
function instantiateGlbVehicle(kind, options = {}) {
    const isTruck = kind === 'truck';
    const bodySrc = VEH_KIT?.[isTruck ? 'VehKit_Truck_Body' : 'VehKit_Sedan_Body'];
    const wheelSrc = VEH_KIT?.[isTruck ? 'VehKit_Truck_Wheel' : 'VehKit_Sedan_Wheel'];
    if (!bodySrc || !wheelSrc) return null;

    const car = new THREE.Group();
    car.name = options.name || (isTruck ? 'VintageBluePickupTruck' : 'Sedan');

    const paintHex = options.color ?? (isTruck ? 0x1b3068 : 0x2a4b7c);
    const carHeadlightMat = new THREE.MeshStandardMaterial({ color: 0xcfd6da, roughness: 0.16, metalness: 0.25, emissive: 0xfff1cc, emissiveIntensity: 0 });
    const carTailLightMat = new THREE.MeshStandardMaterial({ color: 0x6e1010, roughness: 0.28, metalness: 0.15, emissive: 0xff2218, emissiveIntensity: 0 });
    const carReverseMat = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.24, metalness: 0.2, emissive: 0xf4f8ff, emissiveIntensity: 0 });
    const carDomeMat = new THREE.MeshStandardMaterial({ color: 0xf0e6ce, roughness: 0.3, emissive: 0xffd28a, emissiveIntensity: 0 });
    let carDashMat = null;

    const bodyClone = bodySrc.clone(true);
    const paintCache = new Map();
    const getPaintMat = (srcMat) => {
        if (paintCache.has(srcMat)) return paintCache.get(srcMat);
        const pm = srcMat.clone();
        if (pm.color) pm.color.set(paintHex);
        if (options.roughness !== undefined) pm.roughness = options.roughness;
        if (options.metalness !== undefined) pm.metalness = options.metalness;
        paintCache.set(srcMat, pm);
        return pm;
    };

    const isStaticOnly = Boolean(options.staticOnly);
    const isStaticExceptDoors = Boolean(options.staticExceptDoors);
    const isChassisDynamic = !isStaticOnly && !isStaticExceptDoors;
    const isDoorDynamic = !isStaticOnly;

    const doorPivots = {};
    const doorMap = isTruck
        ? { FL: ['fl', 1], FR: ['fr', -1] }
        : { FL: ['fl', 1], FR: ['fr', -1], RL: ['rl', 1], RR: ['rr', -1] };

    bodyClone.traverse((node) => {
        if (node.name.includes('_SteerWheel')) {
            car.userData.steeringWheel = node;
            if (isChassisDynamic) node.userData.dynamic = true;
        }
        for (const [suffix, [key, sx]] of Object.entries(doorMap)) {
            if (node.name.endsWith(`_Door${suffix}`)) {
                doorPivots[key] = { pivot: node, sx, openAmount: 0, targetOpen: 0 };
                if (isDoorDynamic) {
                    node.traverse((dn) => {
                        dn.userData.dynamic = true;
                    });
                }
            }
        }
        if (!node.isMesh) return;
        node.castShadow = !node.name.includes('_Glass');
        node.receiveShadow = true;

        const mat = node.material;
        if (!mat) return;
        const mName = mat.name || '';
        if (mName.startsWith('Mat_VehPaint')) {
            node.material = getPaintMat(mat);
        } else if (mName === 'Mat_VehHeadlight' || node.name.includes('_Headlights')) {
            const hm = mat.clone();
            hm.emissive = new THREE.Color(0xfff1cc);
            hm.emissiveIntensity = 0;
            node.material = hm;
            if (!car.userData._headlightMatRef) car.userData._headlightMatRef = hm;
        } else if (mName === 'Mat_VehTaillight' || node.name.includes('_Taillights')) {
            node.material = carTailLightMat;
        } else if (mName === 'Mat_VehReverse' || node.name.includes('_ReverseLights')) {
            node.material = carReverseMat;
        } else if (mName === 'Mat_VehDome' || node.name.includes('_Dome')) {
            node.material = carDomeMat;
        } else if (mName === 'Mat_VehDash' || node.name.includes('_Dash')) {
            carDashMat = mat.clone();
            carDashMat.emissive = new THREE.Color(0x9be0a8);
            carDashMat.emissiveMap = carDashMat.map;
            carDashMat.emissiveIntensity = 0;
            node.material = carDashMat;
        }
    });

    // Batch all non-door rigid body/trim/seat/glass sub-meshes inside bodyClone into ~8 material meshes!
    batchStaticGroup(bodyClone);
    if (isChassisDynamic) {
        bodyClone.traverse((n) => {
            n.userData.dynamic = true;
        });
    }

    // Separate sprung chassisGroup from unsprung wheels so suspension pitch/roll/heave moves body above planted tires!
    const chassisGroup = new THREE.Group();
    chassisGroup.name = 'ChassisSprung';
    if (isChassisDynamic) chassisGroup.userData.dynamic = true;
    chassisGroup.add(bodyClone);
    car.add(chassisGroup);
    car.userData.chassisGroup = chassisGroup;

    // 4 Unsprung Wheels w/ Front Steer Pivots & Center-Axis Rolling Groups
    const halfTrack = isTruck ? 0.94 : 0.88;
    const wheelY = isTruck ? 0.42 : 0.34;
    const frontZ = isTruck ? 1.58 : 1.42;
    const rearZ = isTruck ? -1.52 : -1.42;
    const wheelAssemblies = [];

    for (const wz of [frontZ, rearZ]) {
        const isFront = wz > 0;
        for (const sx of [-1, 1]) {
            const steerPivot = new THREE.Group();
            steerPivot.position.set(sx * halfTrack, wheelY, wz);
            steerPivot.userData.isSteerPivot = isFront;
            steerPivot.userData.side = sx;
            steerPivot.userData.restY = wheelY;
            steerPivot.userData.localX = sx * halfTrack;
            steerPivot.userData.localZ = wz;
            if (isChassisDynamic) steerPivot.userData.dynamic = true;

            const spinGroup = new THREE.Group();
            spinGroup.userData.isWheel = true;
            spinGroup.userData.wheelRadius = wheelY;
            spinGroup.userData.isFront = isFront;
            if (isChassisDynamic) spinGroup.userData.dynamic = true;

            const wMesh = wheelSrc.clone(true);
            if (sx < 0) wMesh.rotation.y = Math.PI;
            wMesh.traverse((n) => {
                if (isChassisDynamic) n.userData.dynamic = true;
                if (n.isMesh) {
                    n.castShadow = true;
                    n.receiveShadow = true;
                }
            });
            spinGroup.add(wMesh);
            steerPivot.add(spinGroup);
            car.add(steerPivot);
            wheelAssemblies.push({ steerPivot, spinGroup, isFront, side: sx, restY: wheelY, localX: sx * halfTrack, localZ: wz });
        }
    }

    car.userData.wheelAssemblies = wheelAssemblies;
    car.userData.lightMats = {
        headlightMat: car.userData._headlightMatRef || carHeadlightMat,
        tailLightMat: carTailLightMat,
        reverseLightMat: carReverseMat,
        domeMat: carDomeMat,
        dashMat: carDashMat,
        lightsOn: false,
    };
    car.userData.vehicleDoorPivots = doorPivots;
    return car;
}

/**
 * Procedural 1990s Instrument Cluster & Radio Canvas Texture (unpowered/off needles & dial markings).
 */
function createDashboardGaugeTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#15181b';
    ctx.fillRect(0, 0, 256, 64);

    // Speedometer & Tachometer rings
    for (const cx of [48, 108, 152, 184]) {
        const r = cx < 130 ? 22 : 12;
        ctx.strokeStyle = '#6c757d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, 32, r, 0, Math.PI * 2);
        ctx.stroke();

        // Tick marks
        ctx.strokeStyle = '#adb5bd';
        ctx.lineWidth = 1.5;
        for (let a = -2.3; a <= 0.8; a += 0.45) {
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * (r - 5), 32 + Math.sin(a) * (r - 5));
            ctx.lineTo(cx + Math.cos(a) * (r - 1), 32 + Math.sin(a) * (r - 1));
            ctx.stroke();
        }
        // Resting red needle at 0
        ctx.strokeStyle = '#b84232';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, 32);
        ctx.lineTo(cx + Math.cos(-2.3) * (r - 4), 32 + Math.sin(-2.3) * (r - 4));
        ctx.stroke();
    }

    // Cassette stereo face on right
    ctx.fillStyle = '#202428';
    ctx.fillRect(204, 14, 44, 36);
    ctx.fillStyle = '#0d1114';
    ctx.fillRect(210, 20, 32, 9);
    ctx.fillStyle = '#5a626a';
    ctx.fillRect(210, 35, 32, 6);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Shared automotive materials factory (all headlights, blinkers & taillights completely OFF).
 */
function createSharedVehicleMaterials() {
    return {
        tireMat: new THREE.MeshStandardMaterial({ color: 0x191b1d, roughness: 0.92 }),
        steelRimMat: new THREE.MeshStandardMaterial({ color: 0x9aa4ab, roughness: 0.45, metalness: 0.55 }),
        alloyRimMat: new THREE.MeshStandardMaterial({ color: 0xbcc4ca, roughness: 0.3, metalness: 0.78 }),
        chromeMat: new THREE.MeshStandardMaterial({ color: 0xd8dfe3, roughness: 0.18, metalness: 0.92 }),
        blackTrimMat: new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.55, metalness: 0.2 }),
        grilleDarkMat: new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.75, metalness: 0.35 }),
        interiorMat: new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.9 }),
        carpetMat: new THREE.MeshStandardMaterial({ color: 0x202224, roughness: 0.96 }),
        headlinerMat: new THREE.MeshStandardMaterial({ color: 0xaba79c, roughness: 0.94 }),
        seatMat: new THREE.MeshStandardMaterial({ color: 0x45413d, roughness: 0.92 }),
        seatAccentMat: new THREE.MeshStandardMaterial({ color: 0x33302d, roughness: 0.94 }),
        doorCardMat: new THREE.MeshStandardMaterial({ color: 0x35373a, roughness: 0.88 }),
        dashGaugeMat: new THREE.MeshStandardMaterial({ map: createDashboardGaugeTexture(), roughness: 0.42 }),
        mirrorMat: new THREE.MeshStandardMaterial({ color: 0xb4c7d1, roughness: 0.08, metalness: 0.9 }),
        plateMat: new THREE.MeshStandardMaterial({ color: 0xdfe3dc, roughness: 0.65 }),
        plateAccentMat: new THREE.MeshStandardMaterial({ color: 0x9c2828, roughness: 0.6 }),
        glassMat: new THREE.MeshStandardMaterial({
            color: 0xa8c2d0,
            roughness: 0.06,
            metalness: 0.18,
            transparent: true,
            opacity: 0.16,
            side: THREE.DoubleSide,
            depthWrite: false,
        }),
        // All exterior lights OFF (unpowered lenses)
        headlightMat: new THREE.MeshStandardMaterial({ color: 0xc8cfd2, roughness: 0.22, metalness: 0.35 }),
        amberMat: new THREE.MeshStandardMaterial({ color: 0xa85f14, roughness: 0.36, metalness: 0.15 }),
        tailLightMat: new THREE.MeshStandardMaterial({ color: 0x6e1414, roughness: 0.36, metalness: 0.15 }),
    };
}

function addPart(parent, w, h, d, x, y, z, mat, cast = true, recv = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    parent.add(m);
    return m;
}

function addWheel(parent, x, y, z, radius, width, mats, vintageSteelie = false) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.userData.isWheel = true;
    g.userData.wheelRadius = radius;
    g.userData.dynamic = true;

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), mats.tireMat);
    tire.rotation.z = Math.PI * 0.5;
    tire.castShadow = true;
    g.add(tire);

    const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, width + 0.015, 14),
        vintageSteelie ? mats.steelRimMat : mats.alloyRimMat
    );
    rim.rotation.z = Math.PI * 0.5;
    g.add(rim);

    const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.32, radius * 0.34, width + 0.035, 12),
        mats.chromeMat
    );
    cap.rotation.z = Math.PI * 0.5;
    g.add(cap);

    parent.add(g);
    return g;
}

/**
 * Helper to build a sculpted car bucket seat (cushion, side bolsters, backrest, headrest posts & headrest).
 */
function addBucketSeat(parent, x, floorY, z, mats) {
    const sg = new THREE.Group();
    sg.position.set(x, floorY, z);

    // Seat base rail + cushion
    addPart(sg, 0.48, 0.14, 0.5, 0, 0.12, 0, mats.seatMat, false, true);
    // Side bolsters
    addPart(sg, 0.07, 0.18, 0.5, -0.24, 0.16, 0, mats.seatAccentMat, false, false);
    addPart(sg, 0.07, 0.18, 0.5, 0.24, 0.16, 0, mats.seatAccentMat, false, false);
    // Reclined backrest
    const back = addPart(sg, 0.5, 0.58, 0.12, 0, 0.44, -0.22, mats.seatMat, false, true);
    back.rotation.x = -0.18;
    // Twin chrome headrest posts + cushioned headrest
    for (const hx of [-0.08, 0.08]) {
        addPart(sg, 0.018, 0.14, 0.018, hx, 0.76, -0.27, mats.chromeMat, false, false);
    }
    addPart(sg, 0.24, 0.18, 0.1, 0, 0.86, -0.28, mats.seatAccentMat, false, false);

    parent.add(sg);
}

/**
 * Builds a detailed, enterable 4-Door American Sedan with:
 * - Hollow cabin tub, carpeted floor, center console, gear shifter, pedals
 * - Detailed dashboard with procedural gauges, cassette stereo, steering wheel & column
 * - Rearview mirror, dual sun visors, headliner, 4 sculpted seats (Driver, Front Pass, Rear L/R)
 * - 4 hinged side doors that swing open smoothly when entering/exiting any seat
 * - Unpowered (OFF) headlights, blinkers & taillights
 *
 * Local orientation: +Z = Front nose, -Z = Rear trunk, +X = Left (Driver side), -X = Right (Passenger side).
 */
export function buildSedan(options = {}, sharedMats = null) {
    const glbSedan = instantiateGlbVehicle('sedan', options);
    if (glbSedan) {
        glbSedan.userData.seatDefs = [
            {
                id: 'driver',
                label: 'Driver Seat',
                doorKey: 'fl',
                eyeLocal: new THREE.Vector3(0.42, 1.3, 0.14),
                promptLocal: new THREE.Vector3(1.18, 1.0, 0.32),
                exitLocal: new THREE.Vector3(1.68, 0.0, 0.25),
            },
            {
                id: 'front_passenger',
                label: 'Front Passenger Seat',
                doorKey: 'fr',
                eyeLocal: new THREE.Vector3(-0.42, 1.3, 0.14),
                promptLocal: new THREE.Vector3(-1.18, 1.0, 0.32),
                exitLocal: new THREE.Vector3(-1.68, 0.0, 0.25),
            },
            {
                id: 'rear_left',
                label: 'Rear Left Seat',
                doorKey: 'rl',
                eyeLocal: new THREE.Vector3(0.42, 1.23, -0.74),
                promptLocal: new THREE.Vector3(1.18, 1.0, -0.62),
                exitLocal: new THREE.Vector3(1.68, 0.0, -0.65),
            },
            {
                id: 'rear_right',
                label: 'Rear Right Seat',
                doorKey: 'rr',
                eyeLocal: new THREE.Vector3(-0.42, 1.23, -0.74),
                promptLocal: new THREE.Vector3(-1.18, 1.0, -0.62),
                exitLocal: new THREE.Vector3(-1.68, 0.0, -0.65),
            },
        ];
        return glbSedan;
    }
    const mats = sharedMats || createSharedVehicleMaterials();
    const paintColor = options.color ?? 0x2a4b7c;
    const paintMat = new THREE.MeshStandardMaterial({
        color: paintColor,
        roughness: options.roughness ?? 0.38,
        metalness: options.metalness ?? 0.36,
    });

    const car = new THREE.Group();
    car.name = options.name || 'Sedan';

    // Per-car headlight, taillight, ceiling dome lamp & backlit dash materials!
    const carHeadlightMat = mats.headlightMat.clone();
    carHeadlightMat.emissive = new THREE.Color(0xfff1cc);
    carHeadlightMat.emissiveIntensity = 0.0;
    const carTailLightMat = mats.tailLightMat.clone();
    carTailLightMat.emissive = new THREE.Color(0xff281e);
    carTailLightMat.emissiveIntensity = 0.0;
    const carDomeMat = new THREE.MeshStandardMaterial({
        color: 0xf0e6ce,
        emissive: 0xffd28a,
        emissiveIntensity: 0.0,
        roughness: 0.3,
    });
    const carDashMat = mats.dashGaugeMat.clone();
    carDashMat.emissive = new THREE.Color(0x9be0a8);
    carDashMat.emissiveMap = carDashMat.map;
    carDashMat.emissiveIntensity = 0.0;
    car.userData.lightMats = {
        headlightMat: carHeadlightMat,
        tailLightMat: carTailLightMat,
        domeMat: carDomeMat,
        dashMat: carDashMat,
        lightsOn: false,
    };

    const CAB_FLOOR_Y = 0.44;
    const doorPivots = {};

    // --- Undercarriage, Engine Bay (+Z) & Trunk (-Z) (Leaving center cabin HOLLOW!) ---
    addPart(car, 1.72, 0.16, 4.38, 0, 0.34, 0, mats.blackTrimMat);
    // Front engine bay & fenders (z: +0.92 to +2.28)
    addPart(car, 1.84, 0.56, 1.38, 0, 0.72, 1.6, paintMat);
    const hood = addPart(car, 1.76, 0.14, 1.46, 0, 1.0, 1.54, paintMat);
    hood.rotation.x = 0.055;
    // Rear trunk & quarter panels (z: -2.28 to -1.06)
    addPart(car, 1.84, 0.56, 1.24, 0, 0.72, -1.68, paintMat);
    addPart(car, 1.76, 0.12, 1.12, 0, 1.01, -1.72, paintMat);
    // Lower cabin rocker sills (left & right beneath doors)
    for (const sx of [-1, 1]) {
        addPart(car, 0.12, 0.16, 2.02, sx * 0.86, 0.44, -0.06, paintMat);
    }

    // --- Detailed Hollow Cabin Interior ---
    // Carpeted cabin floor + center transmission tunnel
    addPart(car, 1.58, 0.04, 2.02, 0, CAB_FLOOR_Y, -0.06, mats.carpetMat, false, true);
    addPart(car, 0.28, 0.14, 1.98, 0, CAB_FLOOR_Y + 0.08, -0.06, mats.carpetMat, false, true);
    // Center console + automatic gear shifter + handbrake + cupholders
    addPart(car, 0.26, 0.24, 0.88, 0, CAB_FLOOR_Y + 0.24, 0.28, mats.interiorMat, false, true);
    const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.22, 8), mats.chromeMat);
    shifter.position.set(0, CAB_FLOOR_Y + 0.44, 0.48);
    shifter.rotation.x = -0.18;
    car.add(shifter);
    addPart(car, 0.09, 0.045, 0.045, 0, CAB_FLOOR_Y + 0.55, 0.46, mats.blackTrimMat, false, false);

    // Dashboard, Instrument Cluster Gauges, Stereo, Glovebox & Firewall
    addPart(car, 1.62, 0.34, 0.42, 0, 0.88, 0.84, mats.interiorMat, false, true);
    addPart(car, 1.64, 0.06, 0.46, 0, 1.05, 0.86, mats.blackTrimMat, false, true);
    // Instrument gauge cluster facing back (-Z) toward driver (+X) + ceiling dome lamp!
    const gaugePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.22), carDashMat);
    gaugePanel.position.set(0.22, 0.94, 0.625);
    gaugePanel.rotation.y = Math.PI;
    car.add(gaugePanel);
    addPart(car, 0.22, 0.025, 0.14, 0, 1.54, 0.06, carDomeMat, false, false);

    // Steering Column + 3-Spoke Steering Wheel (Driver side = +X)
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.32, 8), mats.blackTrimMat);
    col.rotation.x = Math.PI * 0.42;
    col.position.set(0.42, 0.96, 0.64);
    car.add(col);
    const steerGroup = new THREE.Group();
    steerGroup.position.set(0.42, 1.01, 0.49);
    steerGroup.rotation.x = 0.28;
    steerGroup.userData.dynamic = true;
    car.userData.steeringWheel = steerGroup;
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 8, 18), mats.blackTrimMat);
    steerGroup.add(wheelRim);
    addPart(steerGroup, 0.28, 0.035, 0.025, 0, 0, 0, mats.blackTrimMat, false, false);
    addPart(steerGroup, 0.035, 0.14, 0.025, 0, -0.07, 0, mats.blackTrimMat, false, false);
    addPart(steerGroup, 0.09, 0.07, 0.035, 0, 0, 0.01, mats.interiorMat, false, false);
    car.add(steerGroup);

    // Footwell pedals (Driver side +X)
    addPart(car, 0.06, 0.12, 0.02, 0.32, 0.56, 0.86, mats.blackTrimMat, false, false);
    addPart(car, 0.1, 0.08, 0.02, 0.44, 0.58, 0.86, mats.blackTrimMat, false, false);

    // 4 Sculpted Seats: Driver (+0.42, +0.08), Front Passenger (-0.42, +0.08), Rear Left/Right (-0.72)
    addBucketSeat(car, 0.42, CAB_FLOOR_Y, 0.08, mats);
    addBucketSeat(car, -0.42, CAB_FLOOR_Y, 0.08, mats);
    // Rear bench cushion + contoured backrest + center armrest + 2 headrests + parcel shelf
    addPart(car, 1.48, 0.16, 0.52, 0, CAB_FLOOR_Y + 0.14, -0.74, mats.seatMat, false, true);
    const rearBack = addPart(car, 1.48, 0.54, 0.14, 0, CAB_FLOOR_Y + 0.46, -0.98, mats.seatMat, false, true);
    rearBack.rotation.x = -0.16;
    addPart(car, 0.22, 0.12, 0.38, 0, CAB_FLOOR_Y + 0.32, -0.74, mats.seatAccentMat, false, false);
    addPart(car, 0.24, 0.16, 0.09, 0.42, CAB_FLOOR_Y + 0.78, -1.03, mats.seatAccentMat, false, false);
    addPart(car, 0.24, 0.16, 0.09, -0.42, CAB_FLOOR_Y + 0.78, -1.03, mats.seatAccentMat, false, false);
    addPart(car, 1.5, 0.06, 0.34, 0, 1.04, -1.16, mats.interiorMat, false, false);

    // --- Greenhouse Roof, Headliner, Rearview Mirror, Sun Visors, Pillars & Windshields ---
    addPart(car, 1.56, 0.06, 1.9, 0, 1.54, -0.14, paintMat);
    addPart(car, 1.5, 0.03, 1.82, 0, 1.5, -0.14, mats.headlinerMat, false, false);
    // Interior dome light (unpowered)
    addPart(car, 0.16, 0.025, 0.12, 0, 1.48, -0.05, mats.headlightMat, false, false);
    // Rearview mirror & sun visors
    addPart(car, 0.22, 0.065, 0.03, 0, 1.38, 0.68, mats.blackTrimMat, false, false);
    addPart(car, 0.2, 0.05, 0.01, 0, 1.38, 0.66, mats.mirrorMat, false, false);
    addPart(car, 0.42, 0.1, 0.02, 0.42, 1.44, 0.72, mats.headlinerMat, false, false);
    addPart(car, 0.42, 0.1, 0.02, -0.42, 1.44, 0.72, mats.headlinerMat, false, false);

    const fGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.68), mats.glassMat);
    fGlass.position.set(0, 1.28, 0.96);
    fGlass.rotation.x = -0.66;
    car.add(fGlass);

    const rGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.66), mats.glassMat);
    rGlass.position.set(0, 1.28, -1.24);
    rGlass.rotation.x = 0.64;
    car.add(rGlass);

    for (const sx of [-1, 1]) {
        const aPil = addPart(car, 0.08, 0.64, 0.08, sx * 0.77, 1.28, 0.93, paintMat);
        aPil.rotation.x = -0.62;
        addPart(car, 0.08, 0.56, 0.1, sx * 0.79, 1.26, -0.08, mats.blackTrimMat);
        const cPil = addPart(car, 0.09, 0.64, 0.14, sx * 0.77, 1.28, -1.17, paintMat);
        cPil.rotation.x = 0.56;
    }

    // --- 4 HINGED SWINGING SIDE DOORS (Front Left, Front Right, Rear Left, Rear Right) ---
    const addCarDoor = (key, sx, hingeZ, doorLen, hasMirror) => {
        const pivot = new THREE.Group();
        pivot.position.set(sx * 0.89, 0.76, hingeZ);
        pivot.userData.dynamic = true;

        const midZ = -doorLen * 0.5;
        // Exterior painted lower door skin
        addPart(pivot, 0.06, 0.52, doorLen - 0.04, 0, 0, midZ, paintMat);
        // Chrome body trim & exterior door handle
        addPart(pivot, 0.02, 0.045, doorLen - 0.06, sx * 0.035, -0.08, midZ, mats.chromeMat, false, false);
        addPart(pivot, 0.035, 0.04, 0.14, sx * 0.04, 0.12, -doorLen + 0.18, mats.chromeMat, false, false);
        // Interior door card & armrest
        addPart(pivot, 0.04, 0.46, doorLen - 0.1, -sx * 0.04, 0, midZ, mats.doorCardMat, false, false);
        addPart(pivot, 0.07, 0.06, doorLen * 0.45, -sx * 0.07, 0.02, midZ, mats.blackTrimMat, false, false);
        // Upper window frame + transparent glass
        addPart(pivot, 0.05, 0.05, doorLen - 0.06, -sx * 0.06, 0.72, midZ, paintMat, false, false);
        addPart(pivot, 0.05, 0.48, 0.05, -sx * 0.05, 0.49, -doorLen + 0.05, mats.blackTrimMat, false, false);
        const wGlass = new THREE.Mesh(new THREE.PlaneGeometry(doorLen - 0.12, 0.46), mats.glassMat);
        wGlass.rotation.y = Math.PI * 0.5;
        wGlass.position.set(-sx * 0.05, 0.49, midZ);
        pivot.add(wGlass);

        if (hasMirror) {
            addPart(pivot, 0.16, 0.1, 0.11, sx * 0.1, 0.28, -0.18, paintMat);
        }

        car.add(pivot);
        doorPivots[key] = { pivot, sx, openAmount: 0, targetOpen: 0 };
    };

    addCarDoor('fl', 1, 0.92, 1.0, true);
    addCarDoor('fr', -1, 0.92, 1.0, true);
    addCarDoor('rl', 1, -0.1, 0.96, false);
    addCarDoor('rr', -1, -0.1, 0.96, false);

    // --- Front Grille, Unpowered Headlights, Blinkers & Bumper (+Z) ---
    addPart(car, 1.88, 0.22, 0.18, 0, 0.48, 2.32, mats.blackTrimMat);
    addPart(car, 0.88, 0.2, 0.08, 0, 0.74, 2.29, mats.grilleDarkMat);
    addPart(car, 0.92, 0.03, 0.09, 0, 0.84, 2.29, mats.chromeMat, false, false);
    addPart(car, 0.92, 0.03, 0.09, 0, 0.64, 2.29, mats.chromeMat, false, false);
    for (const sx of [-1, 1]) {
        addPart(car, 0.34, 0.16, 0.08, sx * 0.66, 0.74, 2.29, carHeadlightMat, false, false);
        addPart(car, 0.12, 0.14, 0.08, sx * 0.86, 0.74, 2.28, mats.amberMat, false, false);
    }
    addPart(car, 0.32, 0.16, 0.03, 0, 0.48, 2.41, mats.plateMat, false, false);

    // --- Rear Bumper, Taillights & License Plate (-Z) ---
    addPart(car, 1.88, 0.22, 0.18, 0, 0.48, -2.32, mats.blackTrimMat);
    for (const sx of [-1, 1]) {
        addPart(car, 0.44, 0.16, 0.08, sx * 0.66, 0.78, -2.29, carTailLightMat, false, false);
    }
    addPart(car, 0.32, 0.16, 0.03, 0, 0.72, -2.31, mats.plateMat, false, false);

    // --- 4 Alloy Wheels ---
    for (const wz of [1.42, -1.42]) {
        for (const sx of [-1, 1]) {
            addWheel(car, sx * 0.88, 0.34, wz, 0.34, 0.22, mats, false);
        }
    }

    // Attach metadata for enterable seats & animated doors
    car.userData.vehicleDoorPivots = doorPivots;
    car.userData.seatDefs = [
        {
            id: 'driver',
            label: 'Driver Seat',
            doorKey: 'fl',
            eyeLocal: new THREE.Vector3(0.42, 1.3, 0.14),
            promptLocal: new THREE.Vector3(1.18, 1.0, 0.32),
            exitLocal: new THREE.Vector3(1.68, 0.0, 0.25),
        },
        {
            id: 'front_passenger',
            label: 'Front Passenger Seat',
            doorKey: 'fr',
            eyeLocal: new THREE.Vector3(-0.42, 1.3, 0.14),
            promptLocal: new THREE.Vector3(-1.18, 1.0, 0.32),
            exitLocal: new THREE.Vector3(-1.68, 0.0, 0.25),
        },
        {
            id: 'rear_left',
            label: 'Rear Left Seat',
            doorKey: 'rl',
            eyeLocal: new THREE.Vector3(0.42, 1.23, -0.74),
            promptLocal: new THREE.Vector3(1.18, 1.0, -0.62),
            exitLocal: new THREE.Vector3(1.68, 0.0, -0.65),
        },
        {
            id: 'rear_right',
            label: 'Rear Right Seat',
            doorKey: 'rr',
            eyeLocal: new THREE.Vector3(-0.42, 1.23, -0.74),
            promptLocal: new THREE.Vector3(-1.18, 1.0, -0.62),
            exitLocal: new THREE.Vector3(-1.68, 0.0, -0.65),
        },
    ];

    return car;
}

/**
 * Builds the Enterable Classic 1970s Navy-Blue Pickup Truck modeled after reference image_925b64.jpg
 * with detailed hollow cab interior, full bench seat (Driver, Middle & Passenger seats),
 * vintage metal dash with gauges, floor gearshift, 2 swinging cab doors, and unpowered headlights.
 */
export function buildVintagePickupTruck(options = {}, sharedMats = null) {
    const glbTruck = instantiateGlbVehicle('truck', options);
    if (glbTruck) {
        glbTruck.userData.seatDefs = [
            {
                id: 'driver',
                label: 'Truck Driver Seat',
                doorKey: 'fl',
                eyeLocal: new THREE.Vector3(0.48, 1.63, 0.05),
                promptLocal: new THREE.Vector3(1.25, 1.15, 0.15),
                exitLocal: new THREE.Vector3(1.78, 0.0, 0.15),
            },
            {
                id: 'middle',
                label: 'Truck Middle Seat',
                doorKey: 'fl',
                eyeLocal: new THREE.Vector3(0.0, 1.63, 0.05),
                promptLocal: new THREE.Vector3(1.25, 1.15, -0.15),
                exitLocal: new THREE.Vector3(1.78, 0.0, -0.1),
            },
            {
                id: 'passenger',
                label: 'Truck Passenger Seat',
                doorKey: 'fr',
                eyeLocal: new THREE.Vector3(-0.48, 1.63, 0.05),
                promptLocal: new THREE.Vector3(-1.25, 1.15, 0.15),
                exitLocal: new THREE.Vector3(-1.78, 0.0, 0.15),
            },
        ];
        return glbTruck;
    }
    const mats = sharedMats || createSharedVehicleMaterials();
    const truckBlueMat = new THREE.MeshStandardMaterial({
        color: options.color ?? 0x1b3068,
        roughness: 0.34,
        metalness: 0.42,
    });

    const truck = new THREE.Group();
    truck.name = options.name || 'VintageBluePickupTruck';

    // Per-truck headlight, taillight, ceiling dome lamp & backlit dash materials!
    const truckHeadlightMat = mats.headlightMat.clone();
    truckHeadlightMat.emissive = new THREE.Color(0xfff1cc);
    truckHeadlightMat.emissiveIntensity = 0.0;
    const truckTailLightMat = mats.tailLightMat.clone();
    truckTailLightMat.emissive = new THREE.Color(0xff281e);
    truckTailLightMat.emissiveIntensity = 0.0;
    const truckDomeMat = new THREE.MeshStandardMaterial({
        color: 0xf0e6ce,
        emissive: 0xffd28a,
        emissiveIntensity: 0.0,
        roughness: 0.3,
    });
    const truckDashMat = mats.dashGaugeMat.clone();
    truckDashMat.emissive = new THREE.Color(0x9be0a8);
    truckDashMat.emissiveMap = truckDashMat.map;
    truckDashMat.emissiveIntensity = 0.0;
    truck.userData.lightMats = {
        headlightMat: truckHeadlightMat,
        tailLightMat: truckTailLightMat,
        domeMat: truckDomeMat,
        dashMat: truckDashMat,
        lightsOn: false,
    };

    const CAB_FLOOR_Y = 0.72;
    const doorPivots = {};

    // --- High-Clearance Chassis Frame & Exhaust Pipe ---
    addPart(truck, 1.56, 0.22, 4.75, 0, 0.48, 0, mats.blackTrimMat);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.65, 6), mats.chromeMat);
    exhaust.rotation.x = Math.PI * 0.5;
    exhaust.position.set(0.68, 0.44, -2.42);
    truck.add(exhaust);

    // --- Front Hood & Sculpted Fenders ---
    addPart(truck, 1.98, 0.68, 1.84, 0, 0.94, 1.56, truckBlueMat);
    addPart(truck, 1.24, 0.08, 1.72, 0, 1.31, 1.5, truckBlueMat);

    // --- Hollow Single Cab ---
    addPart(truck, 1.84, 0.06, 1.18, 0, CAB_FLOOR_Y, 0.14, mats.carpetMat, false, true);
    addPart(truck, 1.86, 0.09, 1.2, 0, 1.96, 0.08, truckBlueMat);
    addPart(truck, 1.78, 0.03, 1.12, 0, 1.91, 0.08, mats.headlinerMat, false, false);
    // Lower cab rear bulkhead + rear window wall
    addPart(truck, 1.96, 0.66, 0.12, 0, 1.02, -0.44, truckBlueMat);
    addPart(truck, 0.24, 0.64, 0.12, -0.84, 1.64, -0.44, truckBlueMat);
    addPart(truck, 0.24, 0.64, 0.12, 0.84, 1.64, -0.44, truckBlueMat);
    addPart(truck, 1.92, 0.12, 0.12, 0, 1.9, -0.44, truckBlueMat);
    const rCabWin = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.52), mats.glassMat);
    rCabWin.position.set(0, 1.62, -0.44);
    truck.add(rCabWin);

    // Detailed 70s Cab Interior (Metal Dash, Gauges, Steering Wheel, Floor Shifter, Bench Seat)
    addPart(truck, 1.76, 0.34, 0.38, 0, 1.22, 0.58, truckBlueMat, false, true);
    addPart(truck, 1.78, 0.06, 0.42, 0, 1.39, 0.6, mats.blackTrimMat, false, true);
    const gaugePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.22), truckDashMat);
    gaugePanel.position.set(0.24, 1.26, 0.385);
    gaugePanel.rotation.y = Math.PI;
    truck.add(gaugePanel);
    addPart(truck, 0.22, 0.025, 0.14, 0, 1.88, 0.14, truckDomeMat, false, false);

    // Large vintage 2-spoke steering wheel & column (Driver side = +X)
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.36, 8), mats.blackTrimMat);
    col.rotation.x = Math.PI * 0.38;
    col.position.set(0.48, 1.32, 0.42);
    truck.add(col);
    const steer = new THREE.Group();
    steer.position.set(0.48, 1.38, 0.28);
    steer.rotation.x = 0.36;
    steer.userData.dynamic = true;
    truck.userData.steeringWheel = steer;
    steer.add(new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 8, 18), mats.blackTrimMat));
    addPart(steer, 0.34, 0.035, 0.02, 0, 0, 0, mats.chromeMat, false, false);
    truck.add(steer);

    // Floor-mounted manual gearshift lever + round knob
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.52, 8), mats.chromeMat);
    stick.position.set(0.06, CAB_FLOOR_Y + 0.26, 0.36);
    stick.rotation.x = -0.22;
    truck.add(stick);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), mats.blackTrimMat);
    knob.position.set(0.06, CAB_FLOOR_Y + 0.52, 0.3);
    truck.add(knob);

    // Full-width 70s Vinyl Bench Seat (Driver / Middle / Passenger)
    addPart(truck, 1.68, 0.18, 0.54, 0, CAB_FLOOR_Y + 0.18, -0.05, mats.seatMat, false, true);
    const benchBack = addPart(truck, 1.68, 0.58, 0.15, 0, CAB_FLOOR_Y + 0.52, -0.3, mats.seatMat, false, true);
    benchBack.rotation.x = -0.14;
    // Rearview mirror
    addPart(truck, 0.22, 0.06, 0.025, 0, 1.78, 0.54, mats.blackTrimMat, false, false);

    // Windshield + chrome trim & wipers
    const fWin = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.64), mats.glassMat);
    fWin.position.set(0, 1.63, 0.72);
    fWin.rotation.x = -0.3;
    truck.add(fWin);
    addPart(truck, 1.82, 0.04, 0.05, 0, 1.92, 0.65, mats.chromeMat, false, false);
    for (const wx of [-0.36, 0.36]) {
        addPart(truck, 0.42, 0.025, 0.03, wx, 1.35, 0.8, mats.chromeMat, false, false);
    }
    for (const sx of [-1, 1]) {
        const aPil = addPart(truck, 0.08, 0.66, 0.08, sx * 0.91, 1.64, 0.68, truckBlueMat);
        aPil.rotation.x = -0.28;
    }

    // --- 2 HINGED SWINGING CAB DOORS (Driver Left + Passenger Right) w/ Classic Tripod Mirrors ---
    for (const [key, sx] of [['fl', 1], ['fr', -1]]) {
        const pivot = new THREE.Group();
        pivot.position.set(sx * 0.96, 1.0, 0.66);
        pivot.userData.dynamic = true;

        const dLen = 1.08;
        const midZ = -dLen * 0.5;
        addPart(pivot, 0.07, 0.66, dLen - 0.04, 0, 0, midZ, truckBlueMat);
        addPart(pivot, 0.04, 0.58, dLen - 0.1, -sx * 0.045, 0, midZ, mats.doorCardMat, false, false);
        addPart(pivot, 0.04, 0.045, 0.14, sx * 0.045, 0.18, -dLen + 0.18, mats.chromeMat, false, false);
        // Upper door window frame + glass
        addPart(pivot, 0.05, 0.05, dLen - 0.08, -sx * 0.04, 0.88, midZ, truckBlueMat, false, false);
        addPart(pivot, 0.05, 0.58, 0.05, -sx * 0.04, 0.6, -dLen + 0.05, truckBlueMat, false, false);
        const sWin = new THREE.Mesh(new THREE.PlaneGeometry(dLen - 0.14, 0.56), mats.glassMat);
        sWin.rotation.y = Math.PI * 0.5;
        sWin.position.set(-sx * 0.04, 0.6, midZ);
        pivot.add(sWin);

        // Classic 70s tripod-arm side mirror mounted on door!
        addPart(pivot, 0.22, 0.03, 0.03, sx * 0.12, 0.44, -0.2, mats.blackTrimMat, false, false);
        const lowerArm = addPart(pivot, 0.03, 0.34, 0.03, sx * 0.1, 0.24, -0.18, mats.blackTrimMat, false, false);
        lowerArm.rotation.z = sx * -0.42;
        addPart(pivot, 0.08, 0.22, 0.15, sx * 0.22, 0.44, -0.2, mats.blackTrimMat);

        truck.add(pivot);
        doorPivots[key] = { pivot, sx, openAmount: 0, targetOpen: 0 };
    }

    // --- Long Pickup Bed + Black Tonneau Cover ---
    addPart(truck, 1.98, 0.68, 2.04, 0, 0.94, -1.47, truckBlueMat);
    addPart(truck, 1.94, 0.06, 1.98, 0, 1.31, -1.47, mats.blackTrimMat);

    for (const sx of [-1, 1]) {
        addPart(truck, 0.035, 0.045, 1.84, sx * 0.995, 1.02, 1.56, mats.chromeMat, false, false);
        addPart(truck, 0.035, 0.045, 2.04, sx * 0.995, 1.02, -1.47, mats.chromeMat, false, false);
        addPart(truck, 0.04, 0.07, 0.18, sx * 1.0, 1.08, 2.15, mats.amberMat, false, false);
        addPart(truck, 0.04, 0.07, 0.18, sx * 1.0, 1.08, -2.18, truckTailLightMat, false, false);
    }

    // --- Iconic 1970s Split Chrome Grille, Round Headlights & Chrome Bumper ---
    addPart(truck, 1.92, 0.56, 0.08, 0, 0.94, 2.48, mats.chromeMat);
    addPart(truck, 0.58, 0.26, 0.09, -0.34, 0.88, 2.49, mats.grilleDarkMat);
    addPart(truck, 0.58, 0.26, 0.09, 0.34, 0.88, 2.49, mats.grilleDarkMat);
    addPart(truck, 1.24, 0.035, 0.11, 0, 0.88, 2.49, mats.chromeMat, false, false);
    addPart(truck, 1.26, 0.1, 0.09, 0, 1.12, 2.49, mats.grilleDarkMat);
    for (const sx of [-1, 1]) {
        addPart(truck, 0.26, 0.1, 0.1, sx * 0.78, 1.12, 2.49, mats.amberMat, false, false);
        const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), mats.grilleDarkMat);
        bucket.rotation.x = Math.PI * 0.5;
        bucket.position.set(sx * 0.78, 0.88, 2.49);
        truck.add(bucket);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 12), truckHeadlightMat);
        lamp.rotation.x = Math.PI * 0.5;
        lamp.position.set(sx * 0.78, 0.88, 2.5);
        truck.add(lamp);
    }
    addPart(truck, 2.04, 0.2, 0.2, 0, 0.54, 2.56, mats.chromeMat);
    addPart(truck, 0.08, 0.32, 0.12, -0.46, 0.58, 2.64, mats.chromeMat);
    addPart(truck, 0.08, 0.32, 0.12, 0.46, 0.58, 2.64, mats.chromeMat);
    addPart(truck, 0.28, 0.16, 0.04, 0, 0.54, 2.67, mats.plateMat, false, false);
    addPart(truck, 0.1, 0.14, 0.045, -0.07, 0.54, 2.672, mats.plateAccentMat, false, false);

    // --- Rear Tailgate, Chrome Bumper & Taillights ---
    addPart(truck, 1.98, 0.18, 0.18, 0, 0.54, -2.54, mats.chromeMat);
    addPart(truck, 0.3, 0.15, 0.04, 0, 0.54, -2.63, mats.plateMat, false, false);
    for (const sx of [-1, 1]) {
        addPart(truck, 0.14, 0.34, 0.08, sx * 0.9, 0.96, -2.49, truckTailLightMat, false, false);
    }

    // --- 4 Chunky Vintage Tires w/ Grey Steelies & Chrome Dog-Dish Hubcaps ---
    for (const wz of [1.58, -1.52]) {
        for (const sx of [-1, 1]) {
            addWheel(truck, sx * 0.94, 0.42, wz, 0.42, 0.26, mats, true);
        }
    }

    truck.userData.vehicleDoorPivots = doorPivots;
    truck.userData.seatDefs = [
        {
            id: 'driver',
            label: 'Truck Driver Seat',
            doorKey: 'fl',
            eyeLocal: new THREE.Vector3(0.48, 1.63, 0.05),
            promptLocal: new THREE.Vector3(1.25, 1.15, 0.15),
            exitLocal: new THREE.Vector3(1.78, 0.0, 0.15),
        },
        {
            id: 'middle',
            label: 'Truck Middle Seat',
            doorKey: 'fl',
            eyeLocal: new THREE.Vector3(0.0, 1.63, 0.05),
            promptLocal: new THREE.Vector3(1.25, 1.15, -0.15),
            exitLocal: new THREE.Vector3(1.78, 0.0, -0.1),
        },
        {
            id: 'passenger',
            label: 'Truck Passenger Seat',
            doorKey: 'fr',
            eyeLocal: new THREE.Vector3(-0.48, 1.63, 0.05),
            promptLocal: new THREE.Vector3(-1.25, 1.15, 0.15),
            exitLocal: new THREE.Vector3(-1.78, 0.0, 0.15),
        },
    ];

    return truck;
}

/**
 * Procedural high-contrast "T.R.O.Y. AMBULANCE 45" livery decal texture for Ambulance #45.
 */
function createAmbulanceLiveryTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#ece9df';
    ctx.fillRect(0, 0, 512, 256);

    // Racing Navy & Emergency Red stripes
    ctx.fillStyle = '#18375c';
    ctx.fillRect(0, 140, 512, 34);
    ctx.fillStyle = '#b91f1a';
    ctx.fillRect(0, 128, 512, 12);

    // Bold Red Cross Emblem
    ctx.fillStyle = '#c4211b';
    ctx.fillRect(42, 48, 22, 62);
    ctx.fillRect(22, 68, 62, 22);

    // Sharp lettering
    ctx.fillStyle = '#18375c';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('T.R.O.Y. AMBULANCE', 112, 68);
    ctx.fillStyle = '#b91f1a';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('RESCUE UNIT  #45', 112, 114);

    // Subtle Nova Scotia weathering/dust
    ctx.fillStyle = 'rgba(72, 64, 52, 0.10)';
    ctx.fillRect(0, 220, 512, 36);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * Builds the high-detail, fully enterable & drivable Type-I "T.R.O.Y. AMBULANCE #45"
 * with opening cab + rear patient doors, interior gurney stretcher, dashboard gauges,
 * steering wheel, working headlights/taillights, and flashing emergency roof strobes.
 */
export function buildAmbulance45(options = {}, sharedMats = null) {
    const mats = sharedMats || createSharedVehicleMaterials();
    const amb = new THREE.Group();
    amb.name = options.name || 'clinic_ambulance_45';

    const bodyWhiteMat = new THREE.MeshStandardMaterial({ color: 0xebe8df, roughness: 0.36, metalness: 0.14 });
    const stripeNavyMat = new THREE.MeshStandardMaterial({ color: 0x18375c, roughness: 0.42, metalness: 0.18 });
    const rescueRedMat = new THREE.MeshStandardMaterial({ color: 0xc2221c, roughness: 0.38, metalness: 0.16 });
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.85 });
    const liveryMat = new THREE.MeshStandardMaterial({
        map: createAmbulanceLiveryTexture(),
        roughness: 0.40,
        metalness: 0.12,
    });

    const ambHeadlightMat = mats.headlightMat.clone();
    const ambTailLightMat = mats.tailLightMat.clone();
    const ambReverseMat = new THREE.MeshStandardMaterial({ color: 0xd0d6da, roughness: 0.25 });
    const ambDomeMat = new THREE.MeshStandardMaterial({
        color: 0xffefd2,
        emissive: 0xffb858,
        emissiveIntensity: 0.0,
        roughness: 0.3,
    });
    const ambDashMat = mats.dashGaugeMat.clone();
    ambDashMat.emissive = new THREE.Color(0x52c48c);
    ambDashMat.emissiveMap = ambDashMat.map;
    ambDashMat.emissiveIntensity = 0.0;

    const strobeRedMat = new THREE.MeshStandardMaterial({
        color: 0xcc1f1a,
        emissive: 0xff281e,
        emissiveIntensity: 0.0,
        roughness: 0.2,
    });
    const strobeAmberMat = new THREE.MeshStandardMaterial({
        color: 0xd87412,
        emissive: 0xff9a18,
        emissiveIntensity: 0.0,
        roughness: 0.2,
    });

    amb.userData.lightMats = {
        headlightMat: ambHeadlightMat,
        tailLightMat: ambTailLightMat,
        reverseLightMat: ambReverseMat,
        domeMat: ambDomeMat,
        dashMat: ambDashMat,
        strobeRedMat,
        strobeAmberMat,
        lightsOn: false,
    };

    const chassisGroup = new THREE.Group();
    chassisGroup.name = 'ChassisSprung';
    chassisGroup.userData.dynamic = true;
    amb.add(chassisGroup);
    amb.userData.chassisGroup = chassisGroup;

    const CAB_FLOOR_Y = 0.72;
    const doorPivots = {};

    // Chassis steel rails & diamond-plate rear bumper step + front chrome bumper
    addPart(chassisGroup, 1.62, 0.22, 5.55, 0, 0.48, 0.22, mats.blackTrimMat);
    addPart(chassisGroup, 2.28, 0.20, 0.26, 0, 0.48, -2.52, mats.chromeMat);
    addPart(chassisGroup, 2.12, 0.22, 0.20, 0, 0.50, 3.30, mats.chromeMat);
    addPart(chassisGroup, 0.34, 0.16, 0.04, 0, 0.50, 3.41, mats.plateMat, false, false);

    // Front cab engine hood, wheel-arch fenders & contoured nose
    addPart(chassisGroup, 2.04, 0.68, 1.18, 0, 0.96, 2.66, bodyWhiteMat);
    addPart(chassisGroup, 1.48, 0.10, 1.12, 0, 1.32, 2.60, bodyWhiteMat);
    addPart(chassisGroup, 1.54, 0.38, 0.08, 0, 0.94, 3.24, mats.grilleDarkMat);
    for (const gy of [0.84, 0.94, 1.04]) {
        addPart(chassisGroup, 1.48, 0.03, 0.09, 0, gy, 3.25, mats.chromeMat, false, false);
    }
    for (const sx of [-1, 1]) {
        addPart(chassisGroup, 0.24, 0.15, 0.08, sx * 0.84, 0.94, 3.24, ambHeadlightMat, false, false);
        addPart(chassisGroup, 0.20, 0.09, 0.08, sx * 0.84, 0.78, 3.24, mats.amberMat, false, false);
        // Side fender wheel flares
        addPart(chassisGroup, 0.10, 0.16, 0.92, sx * 1.05, 0.88, 2.15, mats.blackTrimMat);
    }

    // Hollow Cab + Windshield + Back Wall + Detailed Interior
    addPart(chassisGroup, 1.98, 0.07, 1.34, 0, CAB_FLOOR_Y, 1.62, mats.carpetMat, false, true);
    addPart(chassisGroup, 2.02, 0.12, 1.24, 0, 1.98, 1.68, bodyWhiteMat);
    addPart(chassisGroup, 1.94, 0.03, 1.14, 0, 1.92, 1.68, mats.headlinerMat, false, false);
    addPart(chassisGroup, 2.04, 1.18, 0.10, 0, 1.34, 1.00, bodyWhiteMat);

    // Dashboard, illuminated gauge cluster, steering wheel & column
    addPart(chassisGroup, 1.88, 0.36, 0.42, 0, 1.22, 2.08, mats.interiorMat, false, true);
    addPart(chassisGroup, 1.90, 0.06, 0.44, 0, 1.40, 2.10, mats.blackTrimMat, false, true);
    const gaugePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.22), ambDashMat);
    gaugePanel.position.set(0.42, 1.26, 1.875);
    gaugePanel.rotation.y = Math.PI;
    chassisGroup.add(gaugePanel);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.36, 8), mats.blackTrimMat);
    col.rotation.x = Math.PI * 0.38;
    col.position.set(0.48, 1.32, 1.92);
    chassisGroup.add(col);
    const steer = new THREE.Group();
    steer.position.set(0.48, 1.38, 1.78);
    steer.rotation.x = 0.36;
    steer.userData.dynamic = true;
    amb.userData.steeringWheel = steer;
    steer.add(new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.02, 8, 16), mats.blackTrimMat));
    addPart(steer, 0.33, 0.03, 0.02, 0, 0, 0, mats.chromeMat, false, false);
    chassisGroup.add(steer);

    // Twin Cab Seats + Center Ambulance Radio Console
    for (const sx of [-0.50, 0.50]) {
        addPart(chassisGroup, 0.56, 0.18, 0.54, sx, CAB_FLOOR_Y + 0.16, 1.48, mats.seatMat, false, true);
        const sBack = addPart(chassisGroup, 0.54, 0.60, 0.14, sx, CAB_FLOOR_Y + 0.52, 1.22, mats.seatMat, false, true);
        sBack.rotation.x = -0.14;
    }
    addPart(chassisGroup, 0.34, 0.42, 0.62, 0, CAB_FLOOR_Y + 0.22, 1.56, mats.blackTrimMat, false, true);
    addPart(chassisGroup, 0.22, 0.06, 0.025, 0, 1.78, 2.02, mats.blackTrimMat, false, false);
    addPart(chassisGroup, 0.22, 0.025, 0.14, 0, 1.89, 1.66, ambDomeMat, false, false);

    // Sloping Cab Windshield + A-Pillars + Wipers
    const fWin = new THREE.Mesh(new THREE.PlaneGeometry(1.80, 0.64), mats.glassMat);
    fWin.position.set(0, 1.66, 2.22);
    fWin.rotation.x = -0.28;
    chassisGroup.add(fWin);
    for (const sx of [-1, 1]) {
        const aPil = addPart(chassisGroup, 0.09, 0.66, 0.09, sx * 0.96, 1.66, 2.20, bodyWhiteMat);
        aPil.rotation.x = -0.26;
    }
    for (const wx of [-0.38, 0.38]) {
        addPart(chassisGroup, 0.44, 0.025, 0.03, wx, 1.38, 2.30, mats.chromeMat, false, false);
    }

    // Main Insulated Type-I Patient Module Box (Roof, Side Walls, Livery Panels, Interior Stretcher & Cabinet!)
    // Floor & roof of patient module (-2.42 .. +1.00 = length 3.42m, width 2.28m)
    addPart(chassisGroup, 2.28, 0.12, 3.44, 0, 0.72, -0.70, mats.carpetMat, true, true);
    addPart(chassisGroup, 2.30, 0.14, 3.48, 0, 2.48, -0.70, bodyWhiteMat);
    addPart(chassisGroup, 2.34, 0.08, 3.52, 0, 2.55, -0.70, mats.chromeMat);
    addPart(chassisGroup, 2.28, 0.10, 3.44, 0, 1.24, -0.70, stripeNavyMat);
    addPart(chassisGroup, 2.29, 0.06, 3.45, 0, 1.32, -0.70, rescueRedMat);

    // Side & front module walls (hollow back opening for opening double rear doors!)
    addPart(chassisGroup, 0.10, 1.72, 3.42, -1.09, 1.60, -0.70, bodyWhiteMat);
    addPart(chassisGroup, 0.10, 1.72, 3.42, 1.09, 1.60, -0.70, bodyWhiteMat);
    addPart(chassisGroup, 2.24, 1.72, 0.10, 0, 1.60, 0.98, bodyWhiteMat);
    for (const sx of [-1.148, 1.148]) {
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.32, 1.64), liveryMat);
        panel.position.set(sx, 1.60, -0.70);
        panel.rotation.y = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        chassisGroup.add(panel);
    }

    // Patient Module Interior: Stretcher Gurney Cot + Medical Supply Cabinet + Bench!
    addPart(chassisGroup, 0.68, 0.10, 1.98, -0.25, 1.24, -0.72, mats.chromeMat, false, true);
    addPart(chassisGroup, 0.64, 0.14, 1.88, -0.25, 1.36, -0.72, sheetMat, false, true);
    addPart(chassisGroup, 0.42, 0.09, 0.34, -0.25, 1.46, 0.02, sheetMat, false, false);
    addPart(chassisGroup, 0.36, 1.48, 2.80, 0.84, 1.48, -0.68, bodyWhiteMat, false, true);
    addPart(chassisGroup, 0.06, 0.28, 0.08, 0.65, 1.92, -0.68, rescueRedMat, false, false);
    addPart(chassisGroup, 0.06, 0.08, 0.28, 0.65, 1.92, -0.68, rescueRedMat, false, false);

    // Taillights & Reverse Lamps mounted cleanly on rear box corners
    for (const sx of [-0.94, 0.94]) {
        addPart(chassisGroup, 0.18, 0.24, 0.07, sx, 0.96, -2.43, ambTailLightMat, false, false);
        addPart(chassisGroup, 0.16, 0.12, 0.07, sx, 0.78, -2.43, ambReverseMat, false, false);
        addPart(chassisGroup, 0.22, 0.14, 0.09, sx, 2.38, -2.43, strobeRedMat, false, false);
        addPart(chassisGroup, 0.20, 0.14, 0.12, sx, 2.48, 0.94, strobeAmberMat, false, false);
    }

    // Cab Roof Emergency AeroDynic Lightbar!
    addPart(chassisGroup, 1.56, 0.16, 0.30, 0, 2.12, 1.66, mats.chromeMat);
    addPart(chassisGroup, 0.56, 0.18, 0.26, 0, 2.13, 1.66, strobeRedMat);
    addPart(chassisGroup, 0.42, 0.18, 0.26, -0.52, 2.13, 1.66, strobeAmberMat);
    addPart(chassisGroup, 0.42, 0.18, 0.26, 0.52, 2.13, 1.66, strobeRedMat);

    // Batch all 60+ rigid Ambulance body/livery/bumper/interior/rail boxes into ~12 material-grouped meshes!
    batchStaticGroup(chassisGroup);
    chassisGroup.traverse((n) => {
        n.userData.dynamic = true;
    });

    // Hinged Front Cab Doors (fl, fr) + Mirrors + Double Hinged Rear Patient Doors (rl, rr)
    for (const [key, sx] of [['fl', 1], ['fr', -1]]) {
        const pivot = new THREE.Group();
        pivot.position.set(sx * 1.00, 1.02, 2.14);
        pivot.userData.dynamic = true;
        const dLen = 1.06;
        const midZ = -dLen * 0.5;
        addPart(pivot, 0.07, 0.64, dLen - 0.04, 0, 0, midZ, bodyWhiteMat);
        addPart(pivot, 0.075, 0.10, dLen - 0.04, sx * 0.005, 0.14, midZ, stripeNavyMat, false, false);
        addPart(pivot, 0.04, 0.56, dLen - 0.10, -sx * 0.04, 0, midZ, mats.doorCardMat, false, false);
        addPart(pivot, 0.04, 0.045, 0.14, sx * 0.045, 0.18, -dLen + 0.18, mats.chromeMat, false, false);
        addPart(pivot, 0.05, 0.05, dLen - 0.08, -sx * 0.04, 0.88, midZ, bodyWhiteMat, false, false);
        addPart(pivot, 0.05, 0.58, 0.05, -sx * 0.04, 0.60, -dLen + 0.05, bodyWhiteMat, false, false);
        const sWin = new THREE.Mesh(new THREE.PlaneGeometry(dLen - 0.14, 0.54), mats.glassMat);
        sWin.rotation.y = Math.PI * 0.5;
        sWin.position.set(-sx * 0.04, 0.60, midZ);
        pivot.add(sWin);
        addPart(pivot, 0.22, 0.03, 0.03, sx * 0.12, 0.44, -0.2, mats.blackTrimMat, false, false);
        addPart(pivot, 0.08, 0.22, 0.15, sx * 0.22, 0.44, -0.2, mats.blackTrimMat);
        amb.add(pivot);
        doorPivots[key] = { pivot, sx, openAmount: 0, targetOpen: 0 };
    }

    for (const [key, sx] of [['rl', 1], ['rr', -1]]) {
        const pivot = new THREE.Group();
        pivot.position.set(sx * 0.98, 1.60, -2.42);
        pivot.userData.dynamic = true;
        const leafW = 0.96;
        const leafCx = -sx * (leafW * 0.5);
        addPart(pivot, leafW - 0.02, 1.64, 0.08, leafCx, 0, 0, bodyWhiteMat);
        addPart(pivot, leafW - 0.04, 0.10, 0.09, leafCx, -0.32, 0, stripeNavyMat, false, false);
        addPart(pivot, leafW - 0.04, 0.06, 0.09, leafCx, -0.24, 0, rescueRedMat, false, false);
        addPart(pivot, 0.36, 0.44, 0.095, leafCx, 0.34, 0, mats.glassMat, false, false);
        addPart(pivot, 0.05, 0.16, 0.06, -sx * 0.82, 0.0, -0.05, mats.chromeMat, false, false);
        amb.add(pivot);
        doorPivots[key] = { pivot, sx: -sx, openAmount: 0, targetOpen: 0 };
    }

    // 4 Articulated Steerable & Spinning Heavy Ambulance Wheels
    const wheelAssemblies = [];
    for (const wz of [2.04, -1.68]) {
        const isFront = wz > 0;
        for (const sx of [-1, 1]) {
            const steerPivot = new THREE.Group();
            steerPivot.position.set(sx * 1.02, 0.42, wz);
            steerPivot.userData.isSteerPivot = isFront;
            steerPivot.userData.side = sx;
            steerPivot.userData.restY = 0.42;
            steerPivot.userData.localX = sx * 1.02;
            steerPivot.userData.localZ = wz;
            steerPivot.userData.dynamic = true;

            const spinGroup = new THREE.Group();
            spinGroup.userData.isWheel = true;
            spinGroup.userData.wheelRadius = 0.42;
            spinGroup.userData.isFront = isFront;
            spinGroup.userData.dynamic = true;
            addWheel(spinGroup, 0, 0, 0, 0.42, 0.28, mats, true);

            steerPivot.add(spinGroup);
            amb.add(steerPivot);
            wheelAssemblies.push({ steerPivot, spinGroup, isFront, side: sx, restY: 0.42, localX: sx * 1.02, localZ: wz });
        }
    }
    amb.userData.wheelAssemblies = wheelAssemblies;
    amb.userData.vehicleDoorPivots = doorPivots;
    amb.userData.seatDefs = [
        {
            id: 'driver',
            label: 'Ambulance Driver',
            doorKey: 'fl',
            eyeLocal: new THREE.Vector3(0.50, 1.63, 1.48),
            promptLocal: new THREE.Vector3(1.28, 1.15, 1.62),
            exitLocal: new THREE.Vector3(1.86, 0.0, 1.62),
        },
        {
            id: 'paramedic',
            label: 'Ambulance Paramedic Seat',
            doorKey: 'fr',
            eyeLocal: new THREE.Vector3(-0.50, 1.63, 1.48),
            promptLocal: new THREE.Vector3(-1.28, 1.15, 1.62),
            exitLocal: new THREE.Vector3(-1.86, 0.0, 1.62),
        },
        {
            id: 'patient_bay',
            label: 'Ambulance Patient Bay',
            doorKey: 'rr',
            eyeLocal: new THREE.Vector3(0.25, 1.64, -0.82),
            promptLocal: new THREE.Vector3(0.0, 1.25, -2.75),
            exitLocal: new THREE.Vector3(0.0, 0.0, -3.25),
        },
    ];

    return amb;
}

/**
 * Aligns a vehicle group to the underlying terrain slope (and road crown lift) across all 4 wheels
 * so tires sit flush on hillsides (e.g., Colony House driveway) and never sink halfway into the ground.
 */
export function alignVehicleToTerrain(
    vehicleGroup,
    worldX,
    worldZ,
    rotY,
    halfTrack = 0.94,
    frontZ = 1.58,
    rearZ = -1.52,
    smoothAlpha = 1.0
) {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);

    // Sample road lift ONCE at vehicle center (5x faster than checking road segments per wheel!)
    let roadLift = 0;
    const roadInfo = distanceToNearestRoad(worldX, worldZ);
    if (roadInfo.dist < 1.2) {
        roadLift =
            roadInfo.type === 'highway'
                ? 0.095
                : roadInfo.type === 'asphalt'
                ? 0.08
                : roadInfo.type === 'gravel'
                ? 0.06
                : 0.045;
    }

    const sampleH = (lx, lz) =>
        getTerrainHeight(worldX + lx * cosR + lz * sinR, worldZ - lx * sinR + lz * cosR) + roadLift;

    const hFL = sampleH(halfTrack, frontZ);
    const hFR = sampleH(-halfTrack, frontZ);
    const hRL = sampleH(halfTrack, rearZ);
    const hRR = sampleH(-halfTrack, rearZ);

    const frontAvg = (hFL + hFR) * 0.5;
    const rearAvg = (hRL + hRR) * 0.5;
    const leftAvg = (hFL + hRL) * 0.5;
    const rightAvg = (hFR + hRR) * 0.5;
    const avgY = (hFL + hFR + hRL + hRR) * 0.25;

    const targetPitch = Math.atan2(rearAvg - frontAvg, frontZ - rearZ);
    const targetRoll = Math.atan2(leftAvg - rightAvg, halfTrack * 2);

    vehicleGroup.rotation.order = 'YXZ';
    if (smoothAlpha >= 0.99) {
        vehicleGroup.rotation.set(targetPitch, rotY, targetRoll);
        const baseY = avgY + 0.02;
        vehicleGroup.position.set(worldX, baseY, worldZ);
        vehicleGroup.updateMatrixWorld(true);
        return baseY;
    } else {
        vehicleGroup.rotation.x += (targetPitch - vehicleGroup.rotation.x) * smoothAlpha;
        vehicleGroup.rotation.y = rotY;
        vehicleGroup.rotation.z += (targetRoll - vehicleGroup.rotation.z) * smoothAlpha;
        return avgY + 0.02;
    }
}

/**
 * Registers interactive "Sit in ANY Seat" entries, outward swinging doors, and optional
 * realistic DRIVABLE vehicle physics with fuel depletion & out-of-fuel shutoff!
 */
export function registerEnterableVehicle(
    vehicleGroup,
    worldX,
    worldY,
    worldZ,
    rotY,
    driveOpts = null
) {
    const seatDefs = vehicleGroup.userData.seatDefs || [];
    const doorPivots = vehicleGroup.userData.vehicleDoorPivots || {};

    const isDrivable = !!driveOpts?.drivable;
    const parentOff = driveOpts?.parentOffset || { x: 0, y: 0, z: 0 };
    const halfTrack = driveOpts?.halfTrack ?? 0.9;
    const frontZ = driveOpts?.frontZ ?? 1.45;
    const rearZ = driveOpts?.rearZ ?? -1.42;

    // Collect wheel meshes (separating rear wheels for burnout/drift spin & front steer pivots!)
    const wheels = [];
    const rearWheels = [];
    const wheelAssemblies = vehicleGroup.userData.wheelAssemblies || [];
    const chassisGroup = vehicleGroup.userData.chassisGroup || null;
    const isTruck = vehicleGroup.name.includes('Truck') || halfTrack > 0.91;
    vehicleGroup.traverse((obj) => {
        if (obj.userData?.isWheel) {
            wheels.push(obj);
            if (obj.userData.isFront === false || obj.position.z < 0) rearWheels.push(obj);
        }
    });

    // Pooled 3D smoke, fire, explosion & road skidmark system (zero GC lag on mobile!)
    const smokePuffs = [];
    const fireFlames = [];
    const skidMarks = [];
    let explosionFlash = null;
    let smokeEmitTimer = 0;
    let hoodSmokeTimer = 0;
    let skidEmitTimer = 0;
    let smokeIdx = 0;
    let skidIdx = 0;

    if (isDrivable) {
        const smokeGeo = new THREE.SphereGeometry(0.26, 6, 5);
        for (let i = 0; i < 20; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: 0xd8dce0,
                transparent: true,
                opacity: 0,
                depthWrite: false,
            });
            const m = new THREE.Mesh(smokeGeo, mat);
            m.visible = false;
            m.userData.dynamic = true;
            vehicleGroup.add(m);
            smokePuffs.push({ mesh: m, mat, life: 0, maxLife: 0.9, vx: 0, vy: 0, vz: 0 });
        }

        // Flickering hood/cabin flames (shown during GTA fire countdown!)
        const flameGeo = new THREE.ConeGeometry(0.38, 1.15, 6);
        const flameColors = [0xff5a1f, 0xff9a24, 0xffd24c, 0xff3b14];
        for (let i = 0; i < 6; i++) {
            const fMat = new THREE.MeshBasicMaterial({
                color: flameColors[i % flameColors.length],
                transparent: true,
                opacity: 0.88,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            const f = new THREE.Mesh(flameGeo, fMat);
            f.position.set(((i % 3) - 1) * 0.42, 1.15, frontZ * 0.55 - Math.floor(i / 3) * 0.85);
            f.visible = false;
            f.userData.dynamic = true;
            vehicleGroup.add(f);
            fireFlames.push(f);
        }

        // Expanding explosion fireball sphere
        const expMat = new THREE.MeshBasicMaterial({
            color: 0xff8c2b,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        explosionFlash = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 8), expMat);
        explosionFlash.position.set(0, 1.1, 0);
        explosionFlash.visible = false;
        explosionFlash.userData.dynamic = true;
        vehicleGroup.add(explosionFlash);

        // Pooled dark rubber tire skidmarks laid onto roads during drifts & burnouts!
        const skidGeo = new THREE.PlaneGeometry(0.28, 0.85);
        skidGeo.rotateX(-Math.PI * 0.5);
        const skidMat = new THREE.MeshBasicMaterial({
            color: 0x111214,
            transparent: true,
            opacity: 0.52,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -4,
        });
        for (let i = 0; i < 90; i++) {
            const sm = new THREE.Mesh(skidGeo, skidMat);
            sm.visible = false;
            sm.userData.dynamic = true;
            skidMarks.push(sm);
        }
    }

    const driveState = isDrivable
        ? {
              drivable: true,
              isTruck,
              x: worldX,
              y: worldY,
              z: worldZ,
              rotY,
              vx: 0,
              vz: 0,
              speed: 0,
              vLat: 0,
              yawRate: 0,
              driftAngle: 0,
              bodyRoll: 0,
              appliedBodyRoll: 0,
              steerAngle: 0,
              wheelSteerAngle: 0,
              gear: 'P',
              gearNum: 1,
              rpm: 820,
              shiftTimer: 0,
              braking: false,
              reversing: false,
              surface: 'asphalt',
              surfaceIntensity: 0,
              suspHeave: 0,
              suspHeaveVel: 0,
              suspPitch: 0,
              suspPitchVel: 0,
              suspRoll: 0,
              suspRollVel: 0,
              prevGroundY: worldY,
              fuel: driveOpts.initialFuel ?? 100,
              maxFuel: 100,
              health: 100,
              maxHealth: 100,
              onFire: false,
              fireTimer: 0,
              destroyed: false,
              explosionTimer: 0,
              exitGrace: 0,
              outOfFuel: false,
              burnout: false,
              drifting: false,
              burnoutRpm: 0,
              drivenThisFrame: false,
              idleTimer: 0,
              collider: driveOpts.collider || null,
          }
        : null;

    // Continuous Web Audio car engine + tire screech synthesizer (cleanly muted when exiting!)
    let carAudio = null;
    const ensureCarAudio = () => {
        if (carAudio) return carAudio;
        const ctx = window.__FROM_WORLD__?.soundscape?.ctx;
        if (!ctx || ctx.state !== 'running') return null;
        try {
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            osc1.type = 'sawtooth';
            osc2.type = 'triangle';
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 180;
            filter.Q.value = 1.8;
            const engineGain = ctx.createGain();
            engineGain.gain.value = 0.0001;
            osc1.connect(filter);
            osc2.connect(filter);
            filter.connect(engineGain);
            engineGain.connect(ctx.destination);
            osc1.start();
            osc2.start();

            // Filtered noise for tire screech / gravel slide
            const bufLen = Math.floor(ctx.sampleRate * 0.6);
            const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
            const noiseSrc = ctx.createBufferSource();
            noiseSrc.buffer = buf;
            noiseSrc.loop = true;
            const screechFilter = ctx.createBiquadFilter();
            screechFilter.type = 'bandpass';
            screechFilter.frequency.value = 1150;
            screechFilter.Q.value = 3.2;
            const screechGain = ctx.createGain();
            screechGain.gain.value = 0.0001;
            noiseSrc.connect(screechFilter);
            screechFilter.connect(screechGain);
            screechGain.connect(ctx.destination);
            noiseSrc.start();

            carAudio = { ctx, osc1, osc2, filter, engineGain, screechFilter, screechGain, active: true };
            return carAudio;
        } catch {
            return null;
        }
    };
    const updateCarAudio = (rpm, throttleLoad, slipIntensity, isGravelOrOffroad) => {
        const audio = ensureCarAudio();
        if (!audio || !audio.active) return;
        const now = audio.ctx.currentTime;
        const baseHz = isTruck ? 34 : 42;
        const maxHz = isTruck ? 124 : 148;
        const tRpm = Math.max(0, Math.min(1, (rpm - 750) / 5200));
        const freq = baseHz + tRpm * (maxHz - baseHz);
        audio.osc1.frequency.setTargetAtTime(freq, now, 0.04);
        audio.osc2.frequency.setTargetAtTime(freq * 1.98, now, 0.04);
        audio.filter.frequency.setTargetAtTime(160 + tRpm * 520 + throttleLoad * 240, now, 0.05);
        audio.engineGain.gain.setTargetAtTime(0.022 + tRpm * 0.024 + throttleLoad * 0.014, now, 0.05);

        const sVol = Math.max(0, Math.min(1, slipIntensity)) * (isGravelOrOffroad ? 0.032 : 0.045);
        audio.screechFilter.frequency.setTargetAtTime(isGravelOrOffroad ? 620 : 1280, now, 0.04);
        audio.screechGain.gain.setTargetAtTime(Math.max(0.0001, sVol), now, 0.04);
    };
    const stopCarAudio = () => {
        if (!carAudio) return;
        try {
            const now = carAudio.ctx.currentTime;
            carAudio.engineGain.gain.setTargetAtTime(0.0001, now, 0.05);
            carAudio.screechGain.gain.setTargetAtTime(0.0001, now, 0.03);
        } catch {
            // Audio context may be closed
        }
    };

    if (driveOpts?.collider) {
        driveOpts.collider.isVehicle = true;
    }

    if (isDrivable) {
        vehicleGroup.userData.dynamic = true;
    }

    const _seatEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    const computeSeatWorld = (v, cx, cy, cz, cRotY) => {
        _seatEuler.set(vehicleGroup.rotation.x || 0, cRotY, vehicleGroup.rotation.z || 0, 'YXZ');
        const p = v.clone().applyEuler(_seatEuler);
        p.x += cx;
        p.y += cy;
        p.z += cz;
        return p;
    };

    const doorTimers = {};
    const pulseDoor = (doorKey) => {
        if (!doorPivots[doorKey]) return;
        doorPivots[doorKey].targetOpen = 1;
        doorTimers[doorKey] = 0.85;
    };

    // Pre-build world-space seat objects (kept dynamically synced when driving!)
    const worldSeats = seatDefs.map((s) => ({
        id: s.id,
        label: s.label,
        doorKey: s.doorKey,
        isDriver: s.id === 'driver',
        eyePos: computeSeatWorld(s.eyeLocal, worldX, worldY, worldZ, rotY),
        exitPos: computeSeatWorld(s.exitLocal, worldX, worldY, worldZ, rotY),
        forwardYaw: rotY + Math.PI,
        pulseDoor: () => pulseDoor(s.doorKey),
    }));

    const syncSeatsAndPrompts = () => {
        const cx = driveState ? driveState.x : worldX;
        const cy = driveState ? driveState.y : worldY;
        const cz = driveState ? driveState.z : worldZ;
        const cRotY = driveState ? driveState.rotY : rotY;
        for (let i = 0; i < seatDefs.length; i++) {
            worldSeats[i].eyePos.copy(computeSeatWorld(seatDefs[i].eyeLocal, cx, cy, cz, cRotY));
            worldSeats[i].exitPos.copy(computeSeatWorld(seatDefs[i].exitLocal, cx, cy, cz, cRotY));
            worldSeats[i].forwardYaw = cRotY + Math.PI;
            seatInteractables[i].worldPos.copy(computeSeatWorld(seatDefs[i].promptLocal, cx, cy, cz, cRotY));
        }
    };

    // Helper to spawn a smoke puff (white tire smoke, grey/black engine smoke, or charred ash wisps!)
    const spawnSmokePuff = (lx, ly, lz, vx, vy, vz, colorHex = 0xd8dce0, opacity = 0.55, maxLife = 0.85, startScale = 0.55) => {
        if (smokePuffs.length === 0) return;
        const p = smokePuffs[smokeIdx % smokePuffs.length];
        smokeIdx++;
        p.life = 0.001;
        p.maxLife = maxLife;
        p.mesh.visible = true;
        p.mesh.position.set(lx, ly, lz);
        p.mesh.scale.setScalar(startScale);
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.mat.color.setHex(colorHex);
        p.mat.opacity = opacity;
    };

    // Lay persistent rubber tire skidmarks on the road/ground beneath both rear tires!
    const laySkidMarks = (safeDt) => {
        if (!driveState || skidMarks.length === 0 || !vehicleGroup.parent) return;
        skidEmitTimer -= safeDt;
        if (skidEmitTimer > 0) return;
        skidEmitTimer = 0.045;
        const st = driveState;
        const cosR = Math.cos(st.rotY);
        const sinR = Math.sin(st.rotY);
        for (const side of [-1, 1]) {
            const sm = skidMarks[skidIdx % skidMarks.length];
            skidIdx++;
            if (!sm.parent) vehicleGroup.parent.add(sm);
            const wx = st.x + side * halfTrack * cosR + rearZ * sinR;
            const wz = st.z - side * halfTrack * sinR + rearZ * cosR;
            sm.position.set(wx - parentOff.x, st.y - parentOff.y + 0.035, wz - parentOff.z);
            sm.rotation.y = st.rotY + st.driftAngle * 0.5;
            sm.visible = true;
        }
    };

    // Synthesize crisp Web Audio crash / explosion / horn SFX
    const playCarSfx = (kind) => {
        const ctx = window.__FROM_WORLD__?.soundscape?.ctx;
        if (!ctx || ctx.state !== 'running') return;
        const now = ctx.currentTime;
        if (kind === 'horn') {
            for (const freq of [415, 523.25]) {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'sawtooth';
                o.frequency.setValueAtTime(freq, now);
                g.gain.setValueAtTime(0.055, now);
                g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
                o.connect(g);
                g.connect(ctx.destination);
                o.start(now);
                o.stop(now + 0.3);
            }
        } else if (kind === 'crash' || kind === 'explode') {
            const dur = kind === 'explode' ? 1.15 : 0.25;
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = kind === 'explode' ? 'sawtooth' : 'triangle';
            o.frequency.setValueAtTime(kind === 'explode' ? 115 : 170, now);
            o.frequency.exponentialRampToValueAtTime(kind === 'explode' ? 24 : 45, now + dur);
            g.gain.setValueAtTime(kind === 'explode' ? 0.35 : 0.16, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + dur);
            o.connect(g);
            g.connect(ctx.destination);
            o.start(now);
            o.stop(now + dur + 0.02);
        }
    };

    // Permanently char vehicle into a burned-out ash husk after explosion!
    let lastController = null;
    const detonateToAshes = (controller) => {
        const st = driveState;
        if (!st || st.destroyed) return;
        st.destroyed = true;
        st.onFire = false;
        st.speed = 0;
        st.fuel = 0;
        st.outOfFuel = true;
        st.explosionTimer = 1.25;

        playCarSfx('explode');

        stopCarAudio();
        // Turn off flames & flash big explosion fireball
        for (let i = 0; i < fireFlames.length; i++) fireFlames[i].visible = false;
        if (explosionFlash) {
            explosionFlash.visible = true;
            explosionFlash.scale.setScalar(0.6);
            explosionFlash.material.opacity = 0.95;
        }
        // Burst of dark explosion smoke & ash clouds
        for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2;
            spawnSmokePuff(
                Math.cos(ang) * 0.6,
                0.9,
                Math.sin(ang) * 1.1,
                Math.cos(ang) * 2.4,
                2.2 + Math.random() * 1.8,
                Math.sin(ang) * 2.4,
                i % 2 === 0 ? 0x1e1d1c : 0x524e4a,
                0.82,
                1.6,
                1.1
            );
        }

        // Char every body panel to matte soot/ash & shatter windows!
        const ashCharMat = new THREE.MeshStandardMaterial({ color: 0x1c1b1a, roughness: 0.99, metalness: 0.05 });
        vehicleGroup.traverse((obj) => {
            if (!obj.isMesh || obj === explosionFlash || obj.userData?.isGlint) return;
            if (fireFlames.includes(obj)) return;
            if (smokePuffs.some((sp) => sp.mesh === obj)) return;
            if (obj.material?.transparent && obj.material?.opacity < 0.5) {
                obj.visible = false; // Shatter glass windows!
                return;
            }
            obj.material = ashCharMat;
        });
        // Kill headlights/taillights/interior dome permanently
        if (vehicleGroup.userData.lightMats) {
            vehicleGroup.userData.lightMats.lightsOn = false;
            vehicleGroup.userData.lightMats.headlightMat.emissiveIntensity = 0;
            vehicleGroup.userData.lightMats.tailLightMat.emissiveIntensity = 0;
            if (vehicleGroup.userData.lightMats.domeMat) vehicleGroup.userData.lightMats.domeMat.emissiveIntensity = 0;
            if (vehicleGroup.userData.lightMats.dashMat) vehicleGroup.userData.lightMats.dashMat.emissiveIntensity = 0;
        }
        // Settle charred chassis slightly lower on blown tires
        vehicleGroup.rotation.z += 0.07;
        vehicleGroup.position.y -= 0.14;
        st.y -= 0.14;
        st.appliedBodyRoll = 0;

        // Auto-eject player safely if still inside when it explodes, and apply Vice City blast damage!
        const ctrl = controller || lastController || window.__FROM_WORLD__?.controller;
        if (ctrl?.seatedVehicle?.vehicleGroup === vehicleGroup) {
            ctrl.exitSeat();
            ctrl.damagePlayer?.(100, 'Vehicle Explosion');
        } else if (ctrl?.pos && ctrl.damagePlayer) {
            const dist = Math.hypot(ctrl.pos.x - st.x, ctrl.pos.z - st.z);
            if (dist < 7.0) {
                const blastDmg = Math.max(15, Math.round((1 - dist / 7.0) * 85));
                ctrl.damagePlayer(blastDmg, 'Vehicle Explosion');
            }
        }
    };

    // Full 12-point oriented car footprint collision test against ALL buildings, trees, rocks, poles, fences, Colony steps & other cars!
    const carHalfW = Math.max(0.85, (driveOpts?.collider?.hx ?? halfTrack) - 0.06);
    const carFrontL = frontZ + 0.58;
    const carRearL = rearZ - 0.58;
    const carProbePts = [
        [-carHalfW, carFrontL],
        [0, carFrontL + 0.1],
        [carHalfW, carFrontL],
        [-carHalfW, carFrontL * 0.45],
        [carHalfW, carFrontL * 0.45],
        [-carHalfW, 0],
        [carHalfW, 0],
        [-carHalfW, carRearL * 0.45],
        [carHalfW, carRearL * 0.45],
        [-carHalfW, carRearL],
        [0, carRearL - 0.1],
        [carHalfW, carRearL],
    ];
    const checkCarFootprint = (cx, cz, cy, cRotY, ctrl) => {
        if (!ctrl?._pointHitsCollider) return false;
        const cosR = Math.cos(cRotY);
        const sinR = Math.sin(cRotY);
        const ignore = driveState?.collider;
        for (let i = 0; i < carProbePts.length; i++) {
            const [lx, lz] = carProbePts[i];
            const px = cx + lx * cosR + lz * sinR;
            const pz = cz - lx * sinR + lz * cosR;
            if (
                ctrl._pointHitsCollider(px, pz, cy + 0.42, 0.24, ignore, true) ||
                ctrl._pointHitsCollider(px, pz, cy + 0.92, 0.24, ignore, true) ||
                ctrl._pointHitsCollider(px, pz, cy + 1.48, 0.24, ignore, true)
            ) {
                return true;
            }
        }
        return false;
    };

    // Shared 2D motion, terrain alignment, suspension spring & wheel kinematics integrator!
    const integrateVehicleMotion = (safeDt, controller, targetPitchForce = 0, targetRollForce = 0, idleBuzz = 0) => {
        const st = driveState;
        if (!st || st.destroyed) return;

        // 1. Update sprung suspension spring-damper ODEs EVEN at standstill (settles brakes & bumps!)
        const pitchStiff = isTruck ? 64 : 84;
        const pitchDamp = isTruck ? 8.5 : 10.5;
        st.suspPitchVel += ((targetPitchForce - st.suspPitch) * pitchStiff - st.suspPitchVel * pitchDamp) * safeDt;
        st.suspPitch = Math.max(-0.075, Math.min(0.075, st.suspPitch + st.suspPitchVel * safeDt));

        const rollStiff = isTruck ? 58 : 76;
        const rollDamp = isTruck ? 8.0 : 9.8;
        st.suspRollVel += ((targetRollForce - st.suspRoll) * rollStiff - st.suspRollVel * rollDamp) * safeDt;
        st.suspRoll = Math.max(-0.09, Math.min(0.09, st.suspRoll + st.suspRollVel * safeDt));
        st.bodyRoll = st.suspRoll;

        // 2. Integrate horizontal velocity (vx, vz) in world space w/ sub-stepped footprint collisions
        const totalDx = st.vx * safeDt;
        const totalDz = st.vz * safeDt;
        const totalDist = Math.hypot(totalDx, totalDz);
        const signedForwardDist = st.speed * safeDt;

        if (totalDist > 1e-4) {
            const rawEndX = st.x + totalDx;
            const rawEndZ = st.z + totalDz;
            const loopRes = applyFromWorldLoop(rawEndX, rawEndZ);
            const ctrl = controller || lastController || window.__FROM_WORLD__?.controller;

            if (loopRes.looped) {
                st.x = loopRes.x;
                st.z = loopRes.z;
                st.y = getTerrainHeight(st.x, st.z);
                st.prevGroundY = st.y;
                if (ctrl?.seatedVehicle?.vehicleGroup === vehicleGroup) {
                    triggerFromLoopEffect(loopRes.message);
                }
            } else {
                const subSteps = Math.max(1, Math.ceil(totalDist / 0.35));
                const stepX = totalDx / subSteps;
                const stepZ = totalDz / subSteps;
                let hit = false;
                for (let s = 0; s < subSteps; s++) {
                    const testX = st.x + stepX;
                    const testZ = st.z + stepZ;
                    if (checkCarFootprint(testX, testZ, st.y, st.rotY, ctrl)) {
                        hit = true;
                        break;
                    }
                    st.x = testX;
                    st.z = testZ;
                }

                if (hit) {
                    const impactSpeed = totalDist / Math.max(0.001, safeDt);
                    if (impactSpeed > 7.5 && (st.crashCooldown ?? 0) <= 0) {
                        const dmg = Math.min(24, (impactSpeed - 7.5) * 1.9);
                        st.health = Math.max(0, st.health - dmg);
                        st.crashCooldown = 0.45;
                        playCarSfx('crash');
                        st.suspPitchVel += (st.speed >= 0 ? 1.0 : -1.0) * Math.min(1.4, impactSpeed * 0.08);
                        if (impactSpeed > 11.0 && ctrl?.seatedVehicle?.vehicleGroup === vehicleGroup) {
                            const riderDmg = Math.min(20, (impactSpeed - 10.5) * 1.6);
                            ctrl.damagePlayer?.(riderDmg, 'Car Crash');
                        }
                        if (st.health <= 0 && !st.onFire && !st.destroyed) {
                            st.onFire = true;
                            st.fireTimer = 4.5;
                        }
                    }
                    const moveAngle = Math.atan2(totalDx, totalDz);
                    const sepX = st.x - Math.sin(moveAngle) * 0.08;
                    const sepZ = st.z - Math.cos(moveAngle) * 0.08;
                    if (!checkCarFootprint(sepX, sepZ, st.y, st.rotY, ctrl)) {
                        st.x = sepX;
                        st.z = sepZ;
                    }
                    st.vx *= -0.14;
                    st.vz *= -0.14;
                    st.speed *= -0.14;
                    if (Math.abs(st.speed) < 0.8) {
                        st.vx = 0;
                        st.vz = 0;
                        st.speed = 0;
                    }
                    st.driftAngle *= 0.2;
                }
            }

            // Push foot-player aside if struck by moving vehicle
            if (ctrl?.pos && !ctrl.seatedVehicle && !ctrl.isDead && ctrl.mode === 'walk' && (st.exitGrace ?? 0) <= 0) {
                const dxP = ctrl.pos.x - st.x;
                const dzP = ctrl.pos.z - st.z;
                const cosR = Math.cos(st.rotY);
                const sinR = Math.sin(st.rotY);
                const lxP = dxP * cosR - dzP * sinR;
                const lzP = dxP * sinR + dzP * cosR;
                const padW = carHalfW + 0.48;
                const padL = Math.max(carFrontL, Math.abs(carRearL)) + 0.42;
                if (Math.abs(lxP) < padW && Math.abs(lzP) < padL && Math.abs(ctrl.logicalFootY - st.y) < 1.8) {
                    const ox = padW - Math.abs(lxP);
                    const oz = padL - Math.abs(lzP);
                    let pushLx = 0;
                    let pushLz = 0;
                    if (ox < oz) pushLx = lxP >= 0 ? ox : -ox;
                    else pushLz = lzP >= 0 ? oz : -oz;
                    const pushX = pushLx * cosR + pushLz * sinR;
                    const pushZ = -pushLx * sinR + pushLz * cosR;
                    if (ctrl._resolveCollisions) {
                        const pushed = ctrl._resolveCollisions(ctrl.pos.x + pushX, ctrl.pos.z + pushZ, ctrl.logicalFootY);
                        ctrl.pos.x = pushed.x;
                        ctrl.pos.z = pushed.z;
                    } else {
                        ctrl.pos.x += pushX;
                        ctrl.pos.z += pushZ;
                    }
                    const impact = Math.abs(st.speed);
                    if (impact > 4.0) ctrl.damagePlayer?.(Math.min(60, (impact - 3.5) * 4.2), 'Hit by Vehicle');
                }
            }
        }

        // 3. Terrain alignment + spring heave excited by road height deltas & gravel/offroad bumps!
        const alpha = 1 - Math.exp(-15 * safeDt);
        const targetY = alignVehicleToTerrain(
            vehicleGroup,
            st.x,
            st.z,
            st.rotY,
            halfTrack,
            frontZ,
            rearZ,
            alpha
        );
        const groundDeltaY = targetY - (st.prevGroundY ?? targetY);
        st.prevGroundY = targetY;
        st.y += (targetY - st.y) * alpha;

        // Offroad & gravel suspension bump harmonic excitation
        const bumpAmp = st.surface === 'offroad' ? 0.028 : st.surface === 'gravel' ? 0.014 : 0.002;
        const speedNorm = Math.min(1.0, Math.abs(st.speed) / 14.0);
        const bumpWave = Math.sin(performance.now() * 0.022 + st.x * 0.7) * bumpAmp * speedNorm;
        const heaveStiff = isTruck ? 86 : 112;
        const heaveDamp = isTruck ? 10.5 : 13.0;
        st.suspHeaveVel += ((-st.suspHeave + bumpWave) * heaveStiff - groundDeltaY * 32 - st.suspHeaveVel * heaveDamp) * safeDt;
        st.suspHeave = Math.max(-0.085, Math.min(0.085, st.suspHeave + st.suspHeaveVel * safeDt));

        vehicleGroup.position.set(st.x - parentOff.x, st.y - parentOff.y, st.z - parentOff.z);

        // Apply sprung pitch/roll/heave cleanly to chassisGroup while wheels stay planted on terrain!
        if (chassisGroup) {
            chassisGroup.position.y = st.suspHeave + idleBuzz;
            chassisGroup.rotation.x = st.suspPitch;
            chassisGroup.rotation.z = st.suspRoll;
        } else {
            vehicleGroup.rotation.z -= st.appliedBodyRoll || 0;
            st.appliedBodyRoll = st.suspRoll;
            vehicleGroup.rotation.z += st.appliedBodyRoll;
        }

        // 4. Spin wheels proportional to forward motion & keep tires anchored to ground across heave/pitch/roll!
        for (let i = 0; i < wheels.length; i++) {
            const r = wheels[i].userData.wheelRadius || 0.4;
            wheels[i].rotation.x += signedForwardDist / r;
        }
        const wheelTurnRad = st.wheelSteerAngle || 0;
        for (let i = 0; i < wheelAssemblies.length; i++) {
            const wa = wheelAssemblies[i];
            if (wa.isFront) {
                // Subtle Ackermann geometry: inner wheel turns slightly sharper than outer wheel!
                const innerBoost = (wa.side * wheelTurnRad < 0) ? 1.14 : 0.92;
                wa.steerPivot.rotation.y = wheelTurnRad * innerBoost;
            }
            const dyLocal = Math.max(-0.06, Math.min(0.06, -st.suspHeave * 0.5));
            wa.steerPivot.position.y = wa.restY + dyLocal;
        }

        if (st.collider) {
            st.collider.x = st.x;
            st.collider.z = st.z;
            st.collider.rotY = st.rotY;
        }
        syncSeatsAndPrompts();
    };

    const emitBurnoutSmoke = (safeDt, rpmIntensity) => {
        smokeEmitTimer -= safeDt;
        const interval = Math.max(0.035, 0.13 - rpmIntensity * 0.085);
        if (smokeEmitTimer <= 0) {
            smokeEmitTimer = interval;
            for (const side of [-1, 1]) {
                spawnSmokePuff(
                    side * halfTrack + (Math.random() - 0.5) * 0.14,
                    0.18,
                    rearZ - 0.18 + (Math.random() - 0.5) * 0.12,
                    side * (0.25 + Math.random() * 0.35),
                    0.9 + rpmIntensity * 1.1,
                    -1.2 - rpmIntensity * 1.6,
                    0xd8dce0,
                    0.56,
                    0.75 + Math.random() * 0.35,
                    0.55
                );
            }
        }
    };

    // Real 2D Tire-Slip Physics, 4-Speed Gearbox, Suspension Pitch/Roll/Heave, Live Lights & Web Audio Engine
    const lightMatsRef = vehicleGroup.userData.lightMats;
    const syncBrakesAndReverse = (braking, reversing) => {
        if (!lightMatsRef || driveState?.destroyed) return;
        const tailBase = lightMatsRef.lightsOn ? 1.8 : 0.0;
        lightMatsRef.tailLightMat.emissiveIntensity = braking ? 3.8 : tailBase;
        if (lightMatsRef.reverseLightMat) {
            lightMatsRef.reverseLightMat.emissiveIntensity = reversing ? 2.6 : 0.0;
        }
    };

    const vehicleDriver = isDrivable
        ? {
              state: driveState,
              honk() {
                  if (!driveState.destroyed) playCarSfx('horn');
              },
              onExitDriver() {
                  driveState.braking = false;
                  driveState.reversing = false;
                  syncBrakesAndReverse(false, false);
                  stopCarAudio();
              },
              stepDrive(dt, gasInput, revInput, steerInput, handbrake, controller) {
                  if (controller) lastController = controller;
                  const st = driveState;
                  const safeDt = Math.min(0.05, dt);
                  st.drivenThisFrame = true;
                  st.idleTimer = 0;
                  if (st.destroyed) {
                      st.vx = 0;
                      st.vz = 0;
                      st.speed = 0;
                      st.drifting = false;
                      st.burnout = false;
                      stopCarAudio();
                      return;
                  }

                  const gas = st.fuel > 0 ? gasInput : 0;
                  const rev = st.fuel > 0 ? revInput : 0;
                  // Smooth pedal ramp for progressive launch & braking feel
                  st.smoothGas = (st.smoothGas ?? 0) + (gas - (st.smoothGas ?? 0)) * (1 - Math.exp(-14.0 * safeDt));
                  st.smoothRev = (st.smoothRev ?? 0) + (rev - (st.smoothRev ?? 0)) * (1 - Math.exp(-14.0 * safeDt));
                  const effGas = st.smoothGas;
                  const effRev = st.smoothRev;
                  const isBurnout = gas > 0.1 && rev > 0.1 && !st.outOfFuel;
                  st.burnout = isBurnout;

                  // Detect driving surface under car (asphalt highway, gravel lane, or bouncy off-road terrain!)
                  const roadInfo = distanceToNearestRoad(st.x, st.z);
                  st.surface =
                      roadInfo.dist < 2.2
                          ? roadInfo.type === 'gravel'
                              ? 'gravel'
                              : 'asphalt'
                          : 'offroad';

                  const hpFactor = st.health < 20 ? 0.72 : st.health < 45 ? 0.88 : 1.0;
                  const maxFwd = (isTruck ? 28.5 : 33.0) * hpFactor;
                  const baseAccel = (isTruck ? 16.8 : 18.8) * hpFactor;

                  if (st.fuel <= 0) {
                      st.fuel = 0;
                      st.outOfFuel = true;
                  } else if (isBurnout) {
                      st.fuel = Math.max(0, st.fuel - 0.38 * safeDt);
                  } else if (gas > 0.05 || rev > 0.05) {
                      st.fuel = Math.max(0, st.fuel - (0.20 * Math.max(gas, rev) + 0.02) * safeDt);
                  } else if (Math.abs(st.speed) > 0.2) {
                      st.fuel = Math.max(0, st.fuel - 0.015 * safeDt);
                  }
                  if (st.fuel <= 0) st.outOfFuel = true;

                  // Decompose world velocity into local forward (+Z) & lateral (+X) axes
                  const sinR = Math.sin(st.rotY);
                  const cosR = Math.cos(st.rotY);
                  let vFwd = st.vx * sinR + st.vz * cosR;
                  let vLat = st.vx * cosR - st.vz * sinR;

                  // 4-Speed Automatic Gearbox + Shift Pulse + Realistic RPM
                  const prevGear = st.gearNum || 1;
                  const absFwd = Math.abs(vFwd);
                  let nextGear = 1;
                  if (vFwd < -0.4 || (rev > 0.1 && absFwd < 0.8 && !isBurnout)) {
                      st.gear = 'R';
                      nextGear = 1;
                  } else if (absFwd < 0.25 && gas < 0.05 && !handbrake) {
                      st.gear = 'P';
                      nextGear = 1;
                  } else {
                      if (absFwd > 23.0) nextGear = 4;
                      else if (absFwd > 15.5) nextGear = 3;
                      else if (absFwd > 8.5) nextGear = 2;
                      else nextGear = 1;
                      st.gear = `${nextGear}`;
                  }
                  if (nextGear > prevGear && gas > 0.2 && absFwd > 4.0) {
                      st.shiftTimer = 0.12;
                      st.suspPitchVel -= 0.16; // Crisp automatic upshift nod!
                  }
                  st.gearNum = nextGear;
                  if (st.shiftTimer > 0) st.shiftTimer = Math.max(0, st.shiftTimer - safeDt);

                  const gearTops = [0, 9.5, 17.5, 24.5, maxFwd];
                  const gLow = gearTops[nextGear - 1] * 0.55;
                  const gHigh = Math.max(gLow + 4.0, gearTops[nextGear]);
                  const speedRatio = Math.max(0, Math.min(1, (absFwd - gLow) / (gHigh - gLow)));
                  const targetRpm = st.outOfFuel
                      ? 0
                      : isBurnout
                        ? 4200 + st.burnoutRpm * 1600
                        : st.gear === 'P'
                          ? 820 + gas * 1800
                          : st.shiftTimer > 0
                            ? 2600
                            : 1200 + speedRatio * 3900 + gas * 700;
                  st.rpm += (targetRpm - st.rpm) * Math.min(1, safeDt * 12);

                  // Longitudinal Throttle, Engine Braking, Service Brakes & Burnouts
                  const wantDrift =
                      !isBurnout &&
                      handbrake &&
                      Math.abs(steerInput) > 0.15 &&
                      vFwd > 5.5;
                  st.drifting = wantDrift;

                  let brakingNow = false;
                  let longAccel = 0;

                  if (isBurnout) {
                      brakingNow = true;
                      const dec = 28.0 * safeDt;
                      vFwd = Math.abs(vFwd) <= dec ? 0 : vFwd - Math.sign(vFwd) * dec;
                      vLat *= Math.exp(-8.0 * safeDt);
                      st.burnoutRpm = Math.min(1, st.burnoutRpm + safeDt * 1.5);
                      const spinRate = (19 + st.burnoutRpm * 27) * safeDt;
                      for (let i = 0; i < rearWheels.length; i++) {
                          rearWheels[i].rotation.x += spinRate;
                      }
                      emitBurnoutSmoke(safeDt, st.burnoutRpm);
                      laySkidMarks(safeDt);
                  } else {
                      st.burnoutRpm = Math.max(0, st.burnoutRpm - safeDt * 2.5);
                      if (handbrake && !wantDrift) {
                          brakingNow = true;
                          const dec = 27.0 * safeDt;
                          longAccel = vFwd > 0.2 ? -25.0 : vFwd < -0.2 ? 25.0 : 0;
                          vFwd = Math.abs(vFwd) <= dec ? 0 : vFwd - Math.sign(vFwd) * dec;
                          if (Math.abs(vFwd) > 4.0) laySkidMarks(safeDt);
                      } else if (wantDrift) {
                          brakingNow = true;
                          vFwd = Math.max(5.0, vFwd - 2.8 * safeDt);
                          longAccel = -2.8;
                          emitBurnoutSmoke(safeDt, 0.72);
                          laySkidMarks(safeDt);
                      } else if (gas > 0.04) {
                          if (vFwd < -0.25) {
                              brakingNow = true;
                              longAccel = 25.0;
                              vFwd = Math.min(0, vFwd + 25.0 * safeDt);
                          } else {
                              // Smooth punchy launch torque curve tapering gently near top speed
                              const shiftMul = st.shiftTimer > 0 ? 0.58 : 1.0;
                              const speedFrac = Math.min(1, vFwd / maxFwd);
                              const torqueFactor = 1.28 - 0.68 * Math.pow(speedFrac, 1.15);
                              longAccel = baseAccel * effGas * torqueFactor * shiftMul;
                              vFwd = Math.min(maxFwd, vFwd + longAccel * safeDt);
                          }
                      } else if (rev > 0.04) {
                          if (vFwd > 0.25) {
                              brakingNow = true;
                              longAccel = -26.0;
                              vFwd = Math.max(0, vFwd - 26.0 * safeDt);
                          } else {
                              longAccel = -13.5 * effRev;
                              vFwd = Math.max(-12.5, vFwd + longAccel * safeDt);
                          }
                      } else {
                          const surfDrag = st.surface === 'offroad' ? 2.8 : st.surface === 'gravel' ? 2.2 : 1.45;
                          const aeroDrag = 0.01 * vFwd * Math.abs(vFwd);
                          const totalDrag = (surfDrag + (st.outOfFuel ? 1.5 : 0) + Math.abs(aeroDrag)) * safeDt;
                          longAccel = vFwd > 0.1 ? -surfDrag : vFwd < -0.1 ? surfDrag : 0;
                          vFwd = Math.abs(vFwd) <= totalDrag ? 0 : vFwd - Math.sign(vFwd) * totalDrag;
                      }
                  }

                  st.braking = brakingNow;
                  st.reversing = !isBurnout && st.gear === 'R' && !brakingNow;
                  syncBrakesAndReverse(st.braking, st.reversing);

                  // Crisp turn-in & fast return-to-center steering response
                  const steerRate = Math.abs(steerInput) < Math.abs(st.smoothSteer ?? 0) ? 16.0 : 12.5;
                  st.smoothSteer =
                      (st.smoothSteer ?? 0) +
                      (steerInput - (st.smoothSteer ?? 0)) * (1 - Math.exp(-steerRate * safeDt));
                  const effSteer = st.smoothSteer;
                  const targetWheelSteer = -effSteer * 0.56;
                  st.wheelSteerAngle =
                      (st.wheelSteerAngle ?? 0) +
                      (targetWheelSteer - (st.wheelSteerAngle ?? 0)) * (1 - Math.exp(-15.0 * safeDt));

                  const targetSteerWheel = -effSteer * 1.45;
                  st.steerAngle =
                      (st.steerAngle ?? 0) +
                      (targetSteerWheel - (st.steerAngle ?? 0)) * (1 - Math.exp(-15.0 * safeDt));
                  if (vehicleGroup.userData.steeringWheel) {
                      vehicleGroup.userData.steeringWheel.rotation.z = st.steerAngle;
                  }

                  // Realistic speed-sensitive bicycle steering yaw + true lateral tire slip
                  let yawRate = 0;
                  if (Math.abs(vFwd) > 0.12 && Math.abs(effSteer) > 0.01) {
                      const lowSpeedRamp = Math.min(1, Math.abs(vFwd) / 1.9);
                      const highSpeedCalm = 1.0 - Math.min(0.42, (Math.abs(vFwd) / maxFwd) * 0.42);
                      const driftBoost = wantDrift ? 1.42 : 1.0;
                      const steerAuthority = isTruck ? 1.88 : 2.08;
                      const dirSign = vFwd >= 0 ? 1 : -1;
                      yawRate = -effSteer * steerAuthority * lowSpeedRamp * highSpeedCalm * driftBoost * dirSign;
                      const nextRotY = st.rotY + yawRate * safeDt;
                      if (!checkCarFootprint(st.x, st.z, st.y, nextRotY, controller)) {
                          st.rotY = nextRotY;
                      } else {
                          yawRate = 0;
                      }
                  }
                  st.yawRate = yawRate;

                  // Lateral tire grip depends on surface and handbrake slip
                  const baseGrip =
                      wantDrift ? 2.4 :
                      st.surface === 'offroad' ? 5.6 :
                      st.surface === 'gravel' ? 7.2 :
                      isTruck ? 9.4 : 10.8;
                  // Turning induces mild real centrifugal lateral slip velocity; tires bite smoothly
                  const cornerSlipForce = vFwd * yawRate * (wantDrift ? 0.48 : 0.12);
                  vLat += cornerSlipForce * safeDt;
                  vLat *= Math.exp(-baseGrip * safeDt);
                  if (Math.abs(vLat) < 0.02) vLat = 0;
                  st.vLat = vLat;
                  st.speed = vFwd;
                  st.driftAngle = Math.atan2(vLat, Math.max(2.5, Math.abs(vFwd)));

                  // Reconstruct new world velocity after heading rotated!
                  const nSin = Math.sin(st.rotY);
                  const nCos = Math.cos(st.rotY);
                  st.vx = vFwd * nSin + vLat * nCos;
                  st.vz = vFwd * nCos - vLat * nSin;

                  // Surface gravel/offroad dust & asphalt cornering screech!
                  const absSlip = Math.abs(vLat);
                  if ((absSlip > 2.2 || (st.surface !== 'asphalt' && absFwd > 7.5 && gas > 0.3)) && !wantDrift && !isBurnout) {
                      smokeEmitTimer -= safeDt;
                      if (smokeEmitTimer <= 0) {
                          smokeEmitTimer = st.surface === 'asphalt' ? 0.09 : 0.12;
                          const dustCol = st.surface === 'offroad' ? 0x6b5c47 : 0x8f8370;
                          for (const side of [-1, 1]) {
                              spawnSmokePuff(
                                  side * halfTrack,
                                  0.18,
                                  rearZ - 0.2,
                                  side * 0.25,
                                  0.65,
                                  -1.0,
                                  st.surface === 'asphalt' ? 0xd8dce0 : dustCol,
                                  st.surface === 'asphalt' ? 0.32 : 0.38,
                                  0.65,
                                  0.45
                              );
                          }
                      }
                      if (st.surface === 'asphalt' && absSlip > 2.5) laySkidMarks(safeDt);
                  }

                  // Compute sprung chassis forces: acceleration squats (-X rot), braking dives (+X rot), cornering rolls!
                  const targetPitchForce = Math.max(
                      -0.055,
                      Math.min(0.065, -longAccel * 0.0022 + (brakingNow && absFwd > 1.0 ? 0.028 : 0))
                  );
                  const latAccel = vFwd * (-yawRate) + vLat * 2.4;
                  const rollGain = isTruck ? 0.0046 : 0.0036;
                  const targetRollForce = Math.max(-0.075, Math.min(0.075, -latAccel * rollGain));
                  const idleBuzz = st.outOfFuel ? 0 : Math.sin(performance.now() * 0.075) * 0.0014 * (0.4 + 0.6 * (1 - Math.min(1, absFwd / 10)));

                  const slipSound = isBurnout
                      ? st.burnoutRpm
                      : wantDrift
                        ? 0.8
                        : Math.max(0, (absSlip - 1.4) / 5.0);
                  if (!st.outOfFuel) {
                      updateCarAudio(st.rpm, Math.max(gas, rev), slipSound, st.surface !== 'asphalt');
                  } else {
                      stopCarAudio();
                  }

                  integrateVehicleMotion(safeDt, controller, targetPitchForce, targetRollForce, idleBuzz);
              },
          }
        : null;

    // Per-car toggleable Headlights, Taillights, Dome Light & Backlit Dashboard controller!
    const lightMats = vehicleGroup.userData.lightMats;
    const _beamPose = {
        origin: new THREE.Vector3(),
        target: new THREE.Vector3(),
    };
    const vehicleLights = {
        isOn() {
            return !!lightMats?.lightsOn;
        },
        setInteriorGlow(occupied) {
            if (!lightMats || driveState?.destroyed) return;
            const lit = !!lightMats.lightsOn;
            if (lightMats.domeMat) {
                lightMats.domeMat.emissiveIntensity = lit ? 2.4 : occupied ? 1.5 : 0.0;
            }
            if (lightMats.dashMat) {
                lightMats.dashMat.emissiveIntensity = lit ? 1.35 : occupied ? 0.85 : 0.0;
            }
        },
        toggle(force) {
            if (!lightMats || driveState?.destroyed) return false;
            lightMats.lightsOn = typeof force === 'boolean' ? force : !lightMats.lightsOn;
            lightMats.headlightMat.emissiveIntensity = lightMats.lightsOn ? 3.2 : 0.0;
            lightMats.tailLightMat.emissiveIntensity = lightMats.lightsOn ? 2.4 : 0.0;
            if (lightMats.strobeRedMat) lightMats.strobeRedMat.emissiveIntensity = lightMats.lightsOn ? 2.6 : 0.0;
            if (lightMats.strobeAmberMat) lightMats.strobeAmberMat.emissiveIntensity = lightMats.lightsOn ? 2.2 : 0.0;
            this.setInteriorGlow(true);
            return lightMats.lightsOn;
        },
        getBeamPose() {
            const cx = driveState ? driveState.x : worldX;
            const cy = driveState ? driveState.y : worldY;
            const cz = driveState ? driveState.z : worldZ;
            const cRotY = driveState ? driveState.rotY : rotY;
            const sinR = Math.sin(cRotY);
            const cosR = Math.cos(cRotY);
            _beamPose.origin.set(cx + sinR * (frontZ + 0.95), cy + 0.88, cz + cosR * (frontZ + 0.95));
            _beamPose.target.set(cx + sinR * (frontZ + 22), cy + 0.15, cz + cosR * (frontZ + 22));
            return _beamPose;
        },
    };

    const seatInteractables = worldSeats.map((seat, idx) => {
        const promptWorld = computeSeatWorld(seatDefs[idx].promptLocal, worldX, worldY, worldZ, rotY);
        return {
            isVehicleSeat: true,
            label: seat.label,
            isOpen: false,
            chime: false,
            worldPos: promptWorld,
            getPromptText(controller) {
                if (controller?.seatedVehicle?.currentSeat === seat) {
                    return `Exit ${seat.label}`;
                }
                if (isDrivable && driveState.destroyed) {
                    return 'Burned-Out Wreck (Ashes)';
                }
                if (isDrivable && seat.isDriver) {
                    const pct = Math.ceil(driveState.fuel);
                    return pct > 0
                        ? `Drive ${seat.label} (Fuel ${pct}%)`
                        : `${seat.label} (Out of Fuel)`;
                }
                return `Sit in ${seat.label}`;
            },
            toggle(controllerArg) {
                const ctrl = controllerArg;
                if (!ctrl || !ctrl.enterSeat) return false;
                lastController = ctrl;
                if (isDrivable && driveState.destroyed) return false;
                if (ctrl.seatedVehicle && ctrl.seatedVehicle.currentSeat === seat) {
                    seat.pulseDoor();
                    ctrl.exitSeat();
                    return false;
                }
                seat.pulseDoor();
                ctrl.enterSeat({
                    seats: worldSeats,
                    seatIndex: idx,
                    currentSeat: seat,
                    vehicleDriver,
                    vehicleLights,
                    vehicleGroup,
                    collider: driveOpts?.collider || null,
                });
                return true;
            },
        };
    });

    const update = (dt) => {
        const safeDt = Math.min(0.05, dt);
        if (lightMats?.strobeRedMat && lightMats?.strobeAmberMat && lightMats.lightsOn && !driveState?.destroyed) {
            const flash = Math.sin(performance.now() * 0.016) > 0;
            lightMats.strobeRedMat.emissiveIntensity = flash ? 3.2 : 0.15;
            lightMats.strobeAmberMat.emissiveIntensity = flash ? 0.15 : 2.8;
        }
        for (const key of Object.keys(doorPivots)) {
            const d = doorPivots[key];
            if (doorTimers[key] > 0) {
                doorTimers[key] -= safeDt;
                if (doorTimers[key] <= 0) {
                    d.targetOpen = 0;
                }
            }
            if (Math.abs(d.openAmount - d.targetOpen) > 0.004) {
                d.openAmount += (d.targetOpen - d.openAmount) * Math.min(1, safeDt * 6.5);
                // Swing OUTWARD around front hinge
                d.pivot.rotation.y = -d.sx * d.openAmount * 1.05;
            }
        }

        // Unoccupied coasting, suspension settling, engine damage smoke, fire countdown & explosion
        if (driveState) {
            if (!driveState.drivenThisFrame && !driveState.destroyed) {
                driveState.idleTimer = (driveState.idleTimer || 0) + safeDt;
                if (driveState.idleTimer > 0.15) {
                    stopCarAudio();
                    if (driveState.braking || driveState.reversing) {
                        driveState.braking = false;
                        driveState.reversing = false;
                        syncBrakesAndReverse(false, false);
                    }
                }
                if (Math.abs(driveState.speed) > 0.02 || Math.hypot(driveState.vx, driveState.vz) > 0.02 ||
                    Math.abs(driveState.suspPitch) > 0.001 || Math.abs(driveState.suspRoll) > 0.001 || Math.abs(driveState.suspHeave) > 0.001) {
                    const coastDecay = Math.exp(-2.2 * safeDt);
                    driveState.vx *= coastDecay;
                    driveState.vz *= coastDecay;
                    driveState.speed *= coastDecay;
                    if (Math.hypot(driveState.vx, driveState.vz) < 0.05) {
                        driveState.vx = 0;
                        driveState.vz = 0;
                        driveState.speed = 0;
                    }
                    integrateVehicleMotion(safeDt, null, 0, 0, 0);
                }
            }
            driveState.drivenThisFrame = false;

            if (driveState.crashCooldown > 0) {
                driveState.crashCooldown = Math.max(0, driveState.crashCooldown - safeDt);
            }
            if (driveState.exitGrace > 0) {
                driveState.exitGrace = Math.max(0, driveState.exitGrace - safeDt);
            }
            // Multi-stage Vice City engine damage smoke -> fire -> explosion -> smoldering ash!
            if (driveState.onFire && !driveState.destroyed) {
                driveState.fireTimer -= safeDt;
                const ctrlNear = lastController || window.__FROM_WORLD__?.controller;
                if (ctrlNear?.pos && ctrlNear.damagePlayer && !ctrlNear.isDead) {
                    const distToFire = Math.hypot(ctrlNear.pos.x - driveState.x, ctrlNear.pos.z - driveState.z);
                    if (distToFire < 3.0 || ctrlNear.seatedVehicle?.vehicleGroup === vehicleGroup) {
                        ctrlNear.damagePlayer(14 * safeDt, 'Car Fire');
                    }
                }
                const tNow = performance.now() * 0.018;
                for (let i = 0; i < fireFlames.length; i++) {
                    const f = fireFlames[i];
                    f.visible = true;
                    f.scale.set(
                        0.85 + Math.sin(tNow + i * 1.7) * 0.25,
                        0.9 + Math.cos(tNow * 1.3 + i) * 0.35,
                        0.85 + Math.sin(tNow + i * 2.1) * 0.25
                    );
                }
                hoodSmokeTimer -= safeDt;
                if (hoodSmokeTimer <= 0) {
                    hoodSmokeTimer = 0.09;
                    spawnSmokePuff(
                        (Math.random() - 0.5) * 0.6,
                        1.35,
                        frontZ * 0.55,
                        (Math.random() - 0.5) * 0.4,
                        2.1,
                        (Math.random() - 0.5) * 0.4,
                        0x181818,
                        0.72,
                        1.1,
                        0.7
                    );
                }
                if (driveState.fireTimer <= 0) {
                    detonateToAshes(null);
                }
            } else if (!driveState.destroyed && driveState.health < 45) {
                hoodSmokeTimer -= safeDt;
                const darkSmoke = driveState.health < 20;
                if (hoodSmokeTimer <= 0) {
                    hoodSmokeTimer = darkSmoke ? 0.14 : 0.28;
                    spawnSmokePuff(
                        (Math.random() - 0.5) * 0.5,
                        1.12,
                        frontZ * 0.65,
                        (Math.random() - 0.5) * 0.3,
                        1.35,
                        -0.4,
                        darkSmoke ? 0x262626 : 0xb8bec2,
                        darkSmoke ? 0.62 : 0.42,
                        1.05,
                        0.45
                    );
                }
            } else if (driveState.destroyed) {
                // Smoldering grey ash wisps rising from the burned-out husk
                hoodSmokeTimer -= safeDt;
                if (hoodSmokeTimer <= 0) {
                    hoodSmokeTimer = 0.42;
                    spawnSmokePuff(
                        (Math.random() - 0.5) * 0.8,
                        0.95,
                        (Math.random() - 0.5) * 1.2,
                        (Math.random() - 0.5) * 0.2,
                        0.85,
                        (Math.random() - 0.5) * 0.2,
                        0x4a4846,
                        0.32,
                        1.4,
                        0.5
                    );
                }
            }

            // Animate explosion fireball flash
            if (driveState.explosionTimer > 0 && explosionFlash) {
                driveState.explosionTimer -= safeDt;
                const prog = 1 - Math.max(0, driveState.explosionTimer) / 1.25;
                explosionFlash.scale.setScalar(0.8 + prog * 5.8);
                explosionFlash.material.opacity = Math.max(0, (1 - prog) * 0.92);
                if (driveState.explosionTimer <= 0) explosionFlash.visible = false;
            }
        }

        // Animate active burnout tire smoke puffs
        for (let i = 0; i < smokePuffs.length; i++) {
            const p = smokePuffs[i];
            if (p.life <= 0) continue;
            p.life += safeDt;
            if (p.life >= p.maxLife) {
                p.life = 0;
                p.mesh.visible = false;
                continue;
            }
            const frac = p.life / p.maxLife;
            p.mesh.position.x += p.vx * safeDt;
            p.mesh.position.y += p.vy * safeDt;
            p.mesh.position.z += p.vz * safeDt;
            p.mesh.scale.setScalar(0.55 + frac * 2.4);
            p.mat.opacity = (1 - frac) * 0.52;
        }
    };

    return { doors: seatInteractables, update, vehicleDriver };
}

/**
 * Places the 2 Drivable Working Vehicles near Colony House (Vintage Blue Pickup Truck + Classic Dark-Green Sedan).
 */
export function buildTownVehicles() {
    const group = new THREE.Group();
    group.name = 'FromTownVehicles';

    const sharedMats = createSharedVehicleMaterials();
    const colliders = [];
    const doors = [];
    const updaters = [];

    const clinicLm = LANDMARKS.find((l) => l.id === 'clinic');
    const cCos = clinicLm ? Math.cos(clinicLm.rotY || 0) : 1;
    const cSin = clinicLm ? Math.sin(clinicLm.rotY || 0) : 0;
    const ambX = clinicLm ? clinicLm.x + 14.5 * cCos + 11.8 * cSin : 99.6;
    const ambZ = clinicLm ? clinicLm.z - 14.5 * cSin + 11.8 * cCos : -85.2;
    const ambRot = (clinicLm?.rotY || -1.35) - 0.38;

    const VEHICLE_PLACEMENTS = [
        {
            id: 'vintage_blue_truck',
            type: 'truck',
            color: 0x1b3068,
            x: -32.0,
            z: -120.5, // Parked along Colony House East gravel driveway
            rotY: 0.42,
            hx: 1.08,
            hz: 2.62,
            drivable: true,
            initialFuel: 100,
        },
        {
            id: 'colony_green_sedan',
            type: 'sedan',
            color: 0x26483b,
            x: -56.5,
            z: -118.5, // Parked along Colony House West gravel driveway
            rotY: -0.35,
            hx: 1.02,
            hz: 2.42,
            drivable: true,
            initialFuel: 85,
        },
        {
            id: 'clinic_ambulance_45',
            type: 'ambulance',
            color: 0xebe8df,
            x: ambX,
            z: ambZ,
            rotY: ambRot,
            hx: 1.18,
            hz: 2.95,
            drivable: true,
            initialFuel: 92,
        },
    ];

    for (const cfg of VEHICLE_PLACEMENTS) {
        const meshGroup =
            cfg.type === 'ambulance'
                ? buildAmbulance45({ name: cfg.id }, sharedMats)
                : cfg.type === 'truck'
                  ? buildVintagePickupTruck({ name: cfg.id, color: cfg.color }, sharedMats)
                  : buildSedan({ name: cfg.id, color: cfg.color }, sharedMats);

        const halfTrack = cfg.type === 'ambulance' ? 1.02 : cfg.type === 'truck' ? 0.94 : 0.88;
        const frontZ = cfg.type === 'ambulance' ? 2.04 : cfg.type === 'truck' ? 1.58 : 1.38;
        const rearZ = cfg.type === 'ambulance' ? -1.68 : cfg.type === 'truck' ? -1.52 : -1.36;

        const groundY = alignVehicleToTerrain(
            meshGroup,
            cfg.x,
            cfg.z,
            cfg.rotY,
            halfTrack,
            frontZ,
            rearZ
        );
        meshGroup.userData.dynamic = true;
        group.add(meshGroup);

        const col = {
            x: cfg.x,
            z: cfg.z,
            hx: cfg.hx,
            hz: cfg.hz,
            rotY: cfg.rotY,
            dynamic: !!cfg.drivable,
        };
        colliders.push(col);

        const reg = registerEnterableVehicle(meshGroup, cfg.x, groundY, cfg.z, cfg.rotY, {
            drivable: cfg.drivable,
            initialFuel: cfg.initialFuel,
            collider: col,
            halfTrack,
            frontZ,
            rearZ,
        });
        doors.push(...reg.doors);
        updaters.push(reg.update);
    }

    return {
        group,
        colliders,
        doors,
        update(dt) {
            for (let i = 0; i < updaters.length; i++) {
                updaters[i](dt);
            }
        },
    };
}