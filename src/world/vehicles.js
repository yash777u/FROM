import * as THREE from 'three';
import { getTerrainHeight, distanceToNearestRoad } from './terrain.js';
import { batchStaticGroup } from './geometryBatcher.js';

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
            color: 0x7a96a8,
            roughness: 0.08,
            metalness: 0.25,
            transparent: true,
            opacity: 0.32,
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
    const mats = sharedMats || createSharedVehicleMaterials();
    const paintColor = options.color ?? 0x2a4b7c;
    const paintMat = new THREE.MeshStandardMaterial({
        color: paintColor,
        roughness: options.roughness ?? 0.38,
        metalness: options.metalness ?? 0.36,
    });

    const car = new THREE.Group();
    car.name = options.name || 'Sedan';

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
    // Instrument gauge cluster facing back (-Z) toward driver (+X)
    const gaugePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.22), mats.dashGaugeMat);
    gaugePanel.position.set(0.22, 0.94, 0.625);
    gaugePanel.rotation.y = Math.PI;
    car.add(gaugePanel);

    // Steering Column + 3-Spoke Steering Wheel (Driver side = +X)
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.32, 8), mats.blackTrimMat);
    col.rotation.x = Math.PI * 0.42;
    col.position.set(0.42, 0.96, 0.64);
    car.add(col);
    const steerGroup = new THREE.Group();
    steerGroup.position.set(0.42, 1.01, 0.49);
    steerGroup.rotation.x = 0.28;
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
        addPart(car, 0.34, 0.16, 0.08, sx * 0.66, 0.74, 2.29, mats.headlightMat, false, false);
        addPart(car, 0.12, 0.14, 0.08, sx * 0.86, 0.74, 2.28, mats.amberMat, false, false);
    }
    addPart(car, 0.32, 0.16, 0.03, 0, 0.48, 2.41, mats.plateMat, false, false);

    // --- Rear Bumper, Unpowered Taillights & License Plate (-Z) ---
    addPart(car, 1.88, 0.22, 0.18, 0, 0.48, -2.32, mats.blackTrimMat);
    for (const sx of [-1, 1]) {
        addPart(car, 0.44, 0.16, 0.08, sx * 0.66, 0.78, -2.29, mats.tailLightMat, false, false);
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
            eyeLocal: new THREE.Vector3(0.42, 1.24, 0.06),
            promptLocal: new THREE.Vector3(1.18, 1.0, 0.32),
            exitLocal: new THREE.Vector3(1.68, 0.0, 0.25),
        },
        {
            id: 'front_passenger',
            label: 'Front Passenger Seat',
            doorKey: 'fr',
            eyeLocal: new THREE.Vector3(-0.42, 1.24, 0.06),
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
    const mats = sharedMats || createSharedVehicleMaterials();
    const truckBlueMat = new THREE.MeshStandardMaterial({
        color: options.color ?? 0x1b3068,
        roughness: 0.34,
        metalness: 0.42,
    });

    const truck = new THREE.Group();
    truck.name = options.name || 'VintageBluePickupTruck';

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
    const gaugePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.22), mats.dashGaugeMat);
    gaugePanel.position.set(0.24, 1.26, 0.385);
    gaugePanel.rotation.y = Math.PI;
    truck.add(gaugePanel);

    // Large vintage 2-spoke steering wheel & column (Driver side = +X)
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.36, 8), mats.blackTrimMat);
    col.rotation.x = Math.PI * 0.38;
    col.position.set(0.48, 1.32, 0.42);
    truck.add(col);
    const steer = new THREE.Group();
    steer.position.set(0.48, 1.38, 0.28);
    steer.rotation.x = 0.36;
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
        addPart(truck, 0.04, 0.07, 0.18, sx * 1.0, 1.08, -2.18, mats.tailLightMat, false, false);
    }

    // --- Iconic 1970s Split Chrome Grille, Unpowered Round Headlights & Chrome Bumper ---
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
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 12), mats.headlightMat);
        lamp.rotation.x = Math.PI * 0.5;
        lamp.position.set(sx * 0.78, 0.88, 2.5);
        truck.add(lamp);
    }
    addPart(truck, 2.04, 0.2, 0.2, 0, 0.54, 2.56, mats.chromeMat);
    addPart(truck, 0.08, 0.32, 0.12, -0.46, 0.58, 2.64, mats.chromeMat);
    addPart(truck, 0.08, 0.32, 0.12, 0.46, 0.58, 2.64, mats.chromeMat);
    addPart(truck, 0.28, 0.16, 0.04, 0, 0.54, 2.67, mats.plateMat, false, false);
    addPart(truck, 0.1, 0.14, 0.045, -0.07, 0.54, 2.672, mats.plateAccentMat, false, false);

    // --- Rear Tailgate, Chrome Bumper & Unpowered Taillights ---
    addPart(truck, 1.98, 0.18, 0.18, 0, 0.54, -2.54, mats.chromeMat);
    addPart(truck, 0.3, 0.15, 0.04, 0, 0.54, -2.63, mats.plateMat, false, false);
    for (const sx of [-1, 1]) {
        addPart(truck, 0.14, 0.34, 0.08, sx * 0.9, 0.96, -2.49, mats.tailLightMat, false, false);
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
            eyeLocal: new THREE.Vector3(0.48, 1.58, -0.02),
            promptLocal: new THREE.Vector3(1.25, 1.15, 0.15),
            exitLocal: new THREE.Vector3(1.78, 0.0, 0.15),
        },
        {
            id: 'middle',
            label: 'Truck Middle Seat',
            doorKey: 'fl',
            eyeLocal: new THREE.Vector3(0.0, 1.58, -0.02),
            promptLocal: new THREE.Vector3(1.25, 1.15, -0.15),
            exitLocal: new THREE.Vector3(1.78, 0.0, -0.1),
        },
        {
            id: 'passenger',
            label: 'Truck Passenger Seat',
            doorKey: 'fr',
            eyeLocal: new THREE.Vector3(-0.48, 1.58, -0.02),
            promptLocal: new THREE.Vector3(-1.25, 1.15, 0.15),
            exitLocal: new THREE.Vector3(-1.78, 0.0, 0.15),
        },
    ];

    return truck;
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
    rearZ = -1.52
) {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const sampleGround = (lx, lz) => {
        const wx = worldX + lx * cosR + lz * sinR;
        const wz = worldZ - lx * sinR + lz * cosR;
        let h = getTerrainHeight(wx, wz);
        const roadInfo = distanceToNearestRoad(wx, wz);
        if (roadInfo.dist < 0.35) {
            const lift =
                roadInfo.type === 'highway'
                    ? 0.23
                    : roadInfo.type === 'asphalt'
                    ? 0.2
                    : roadInfo.type === 'gravel'
                    ? 0.16
                    : 0.13;
            h += lift;
        }
        return h;
    };

    const hFL = sampleGround(halfTrack, frontZ);
    const hFR = sampleGround(-halfTrack, frontZ);
    const hRL = sampleGround(halfTrack, rearZ);
    const hRR = sampleGround(-halfTrack, rearZ);

    const frontAvg = (hFL + hFR) * 0.5;
    const rearAvg = (hRL + hRR) * 0.5;
    const leftAvg = (hFL + hRL) * 0.5;
    const rightAvg = (hFR + hRR) * 0.5;
    const avgY = (hFL + hFR + hRL + hRR) * 0.25;

    // Local +Z is front, +X is left:
    // Positive rotX pitches +Z downward, so pitch = atan2(rearAvg - frontAvg, wheelbase)
    // Positive rotZ rolls +X upward, so roll = atan2(leftAvg - rightAvg, trackWidth)
    const pitch = Math.atan2(rearAvg - frontAvg, frontZ - rearZ);
    const roll = Math.atan2(leftAvg - rightAvg, halfTrack * 2);

    vehicleGroup.rotation.order = 'YXZ';
    vehicleGroup.rotation.set(pitch, rotY, roll);

    // Ensure no tire dips below local ground on convex hill crests
    const centerGround = sampleGround(0, 0);
    const baseY = Math.max(avgY, centerGround - 0.04) + 0.02;
    vehicleGroup.position.set(worldX, baseY, worldZ);
    vehicleGroup.updateMatrixWorld(true);
    return baseY;
}

/**
 * Registers interactive "Sit in ANY Seat" entries + smooth swinging door animation for any upright vehicle.
 * Works seamlessly with PlayerController.enterSeat() / exitSeat() / switchSeat()!
 */
export function registerEnterableVehicle(vehicleGroup, worldX, worldY, worldZ, rotY) {
    const seatDefs = vehicleGroup.userData.seatDefs || [];
    const doorPivots = vehicleGroup.userData.vehicleDoorPivots || {};

    vehicleGroup.updateMatrixWorld(true);
    const hasCustomTilt =
        Math.abs(vehicleGroup.rotation.x) > 0.001 || Math.abs(vehicleGroup.rotation.z) > 0.001;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const toWorld = (v) =>
        hasCustomTilt
            ? vehicleGroup.localToWorld(v.clone())
            : new THREE.Vector3(
                  worldX + v.x * cosR + v.z * sinR,
                  worldY + v.y,
                  worldZ - v.x * sinR + v.z * cosR
              );

    // Look straight out the windshield (+Z in local car space)
    // Camera forward in PlayerController is (-sin(yaw), 0, -cos(yaw)), so matching (+sinR, +cosR) is yaw = rotY + PI!
    const forwardYaw = rotY + Math.PI;

    const doorTimers = {};
    const pulseDoor = (doorKey) => {
        if (!doorPivots[doorKey]) return;
        doorPivots[doorKey].targetOpen = 1;
        doorTimers[doorKey] = 0.85; // Smoothly swings open then shuts behind you!
    };

    // Pre-build world-space seat objects so [Q] seat-switching cycles seamlessly inside this vehicle
    const worldSeats = seatDefs.map((s) => ({
        id: s.id,
        label: s.label,
        doorKey: s.doorKey,
        eyePos: toWorld(s.eyeLocal),
        exitPos: toWorld(s.exitLocal),
        forwardYaw,
        pulseDoor: () => pulseDoor(s.doorKey),
    }));

    const seatInteractables = worldSeats.map((seat, idx) => {
        const promptWorld = toWorld(seatDefs[idx].promptLocal);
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
                return `Sit in ${seat.label}`;
            },
            toggle(controllerArg) {
                const ctrl = controllerArg || window.__FROM_WORLD__?.controller;
                if (!ctrl || !ctrl.enterSeat) return false;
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
                });
                return true;
            },
        };
    });

    const update = (dt) => {
        for (const key of Object.keys(doorPivots)) {
            const d = doorPivots[key];
            if (doorTimers[key] > 0) {
                doorTimers[key] -= dt;
                if (doorTimers[key] <= 0) {
                    d.targetOpen = 0;
                }
            }
            if (Math.abs(d.openAmount - d.targetOpen) > 0.004) {
                d.openAmount += (d.targetOpen - d.openAmount) * Math.min(1, dt * 6.5);
                // Swing outward around front hinge
                d.pivot.rotation.y = d.sx * d.openAmount * 1.05;
            }
        }
    };

    return { doors: seatInteractables, update };
}

/**
 * Places the Enterable Vintage Blue Pickup Truck in town (the White & Blue Sedans are spawned
 * inside motelPool.js so there are no duplicates).
 */
export function buildTownVehicles() {
    const group = new THREE.Group();
    group.name = 'FromTownVehicles';

    const sharedMats = createSharedVehicleMaterials();
    const colliders = [];
    const doors = [];
    const updaters = [];

    const VEHICLE_PLACEMENTS = [
        {
            id: 'vintage_blue_truck',
            type: 'truck',
            color: 0x1b3068,
            x: -32.0,
            z: -120.5, // Parked along Colony House gravel driveway
            rotY: 0.42,
            hx: 1.08,
            hz: 2.62,
        },
    ];

    for (const cfg of VEHICLE_PLACEMENTS) {
        const meshGroup =
            cfg.type === 'truck'
                ? buildVintagePickupTruck({ name: cfg.id, color: cfg.color }, sharedMats)
                : buildSedan({ name: cfg.id, color: cfg.color }, sharedMats);

        const groundY = alignVehicleToTerrain(
            meshGroup,
            cfg.x,
            cfg.z,
            cfg.rotY,
            cfg.type === 'truck' ? 0.94 : 0.88,
            cfg.type === 'truck' ? 1.58 : 1.38,
            cfg.type === 'truck' ? -1.52 : -1.36
        );
        group.add(meshGroup);

        colliders.push({
            x: cfg.x,
            z: cfg.z,
            hx: cfg.hx,
            hz: cfg.hz,
            rotY: cfg.rotY,
        });

        const reg = registerEnterableVehicle(meshGroup, cfg.x, groundY, cfg.z, cfg.rotY);
        doors.push(...reg.doors);
        updaters.push(reg.update);
    }

    batchStaticGroup(group);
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