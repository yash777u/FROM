import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SHARED_HOUSE_GLTF_LOADER = new GLTFLoader();
let sharedHouseModelPromise = null;

function loadSharedHouseModel() {
    if (!sharedHouseModelPromise) {
        sharedHouseModelPromise = SHARED_HOUSE_GLTF_LOADER.loadAsync('./models/town_house.glb');
    }
    return sharedHouseModelPromise;
}

/**
 * Generates crisp procedural pleated curtain texture per house palette.
 */
function makeCurtainTexture(primaryHex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 16) {
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.fillRect(x, 0, 5, 128);
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(x + 6, 0, 4, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * Distinct 1990s/2000s color palettes for Houses 1-5 so each feels like a real home
 * while sharing one high-detail Blender GLB geometry & texture set.
 */
const HOUSE_PALETTES = {
    grey_house: {
        wallBg: '#dfd9cc',
        curtainHex: '#7d4d42',
        shutter: 0x3b454a,
        sofa: 0x5c6d63,
        rugA: '#8c6152',
        bedMaster: 0x4b6375,
        bedKids: 0x8f4c46,
    },
    blue_house: {
        wallBg: '#e2dfd5',
        curtainHex: '#465e73',
        shutter: 0x2f4354,
        sofa: 0x6f5544,
        rugA: '#4c6982',
        bedMaster: 0x3b586e,
        bedKids: 0x537558,
    },
    liu_house: {
        wallBg: '#e6dec8',
        curtainHex: '#8a5d3b',
        shutter: 0x2c4738,
        sofa: 0x7c4f44,
        rugA: '#965048',
        bedMaster: 0x785b42,
        bedKids: 0x4c6878,
    },
    sara_house: {
        wallBg: '#dcd8cd',
        curtainHex: '#566958',
        shutter: 0x454942,
        sofa: 0x4f5a66,
        rugA: '#607365',
        bedMaster: 0x684b5c,
        bedKids: 0x4c6b66,
    },
    matthews_house: {
        wallBg: '#e3dacb',
        curtainHex: '#7a3e3a',
        shutter: 0x4b3f36,
        sofa: 0x485e70,
        rugA: '#7a5b4e',
        bedMaster: 0x566b52,
        bedKids: 0x3c587a,
    },
};

/**
 * Builds a single merged pleated curtain panel geometry (3 depth-staggered pleats merged into 1 mesh).
 */
function buildMergedPleatedPanelGeometry(panelW, panelH, sideSign) {
    const subW = panelW / 3;
    const tempGeos = [];
    for (let i = 0; i < 3; i++) {
        const g = new THREE.BoxGeometry(subW + 0.01, panelH, 0.055);
        const offset = (i + 0.5) * subW;
        g.translate(-sideSign * offset, 0, i % 2 === 0 ? -0.015 : 0.015);
        const nonIdx = g.index ? g.toNonIndexed() : g;
        if (nonIdx !== g) g.dispose();
        tempGeos.push(nonIdx);
    }
    const merged = mergeGeometries(tempGeos, false);
    for (const g of tempGeos) g.dispose();
    return merged;
}

const TINTED_MAT_NAMES = new Set([
    'Mat_HouseSiding',
    'Mat_HouseRoof',
    'Mat_HouseShutter',
    'Mat_HouseWallpaper',
    'Mat_HouseSofa',
    'Mat_HouseRug',
    'Mat_HouseBedMaster',
    'Mat_HouseBedKids',
    'Mat_Ceiling',
    'Mat_LampShade',
    'Mat_Glass',
]);

/**
 * Builds a fully enterable, AAA-detailed 2-story 1990s/2000s American town house
 * from the shared Blender asset (`/models/town_house.glb`) with per-house color tinting,
 * 6 openable swinging doors, 14 interactive curtains, sittable dining chairs, walkable
 * staircase & roof, floor-bounded colliders, and warm dusk/night lighting.
 */
export function buildTownHouse(lm, baseY, _textures) {
    const root = new THREE.Group();
    root.position.set(lm.x, baseY, lm.z);
    root.rotation.y = lm.rotY || 0;
    root.name = `Landmark_${lm.id}_DetailedHouse`;
    root.userData.dynamic = true;

    const rotY = lm.rotY || 0;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const absCos = Math.abs(cosR);
    const absSin = Math.abs(sinR);

    const toWorld = (lx, ly, lz) =>
        new THREE.Vector3(
            lm.x + lx * cosR + lz * sinR,
            baseY + ly,
            lm.z - lx * sinR + lz * cosR
        );

    const toLocalXZ = (wx, wz) => {
        const dx = wx - lm.x;
        const dz = wz - lm.z;
        return {
            lx: dx * cosR - dz * sinR,
            lz: dx * sinR + dz * cosR,
        };
    };

    const colliders = [];
    const doors = [];
    const floorZones = [];
    const dynamicUpdaters = [];
    const interiorLights = [];
    const doorPivotByKey = new Map();
    const matRefs = {};

    const addLocalCollider = (lx, lz, hx, hz, opts = {}) => {
        const wp = toWorld(lx, 0, lz);
        colliders.push({
            x: wp.x,
            z: wp.z,
            hx: absCos * hx + absSin * hz,
            hz: absSin * hx + absCos * hz,
            ...opts,
        });
    };

    // Canonical Shared Dimensions (matching public/models/town_house.glb)
    const W = 12.2;
    const D = 12.6;
    const hw = W * 0.5; // 6.1
    const hd = D * 0.5; // 6.3
    const F1_Y = 0.58;
    const F2_Y = 3.95;
    const EAVE_Y = 6.95;
    const RIDGE_H = 3.55;
    const PORCH_D = 2.75;
    const DOOR_X = -1.65;
    const STAIR_X_MAX = -hw + 1.96; // -4.14
    const DIV_X = -0.2;
    const WALL_T = 0.26;
    const f1H = F2_Y - F1_Y;
    const f2H = EAVE_Y - F2_Y;

    const shortName = (lm.name || 'House').split(' ')[0];
    const pal = HOUSE_PALETTES[lm.id] || HOUSE_PALETTES.blue_house;

    const curtainTex = makeCurtainTexture(pal.curtainHex);
    const curtainMat = new THREE.MeshStandardMaterial({
        map: curtainTex,
        roughness: 0.9,
        side: THREE.DoubleSide,
    });

    const interiorDynamicGroup = new THREE.Group();
    interiorDynamicGroup.userData.dynamic = true;
    root.add(interiorDynamicGroup);

    const interiorPropsGroup = new THREE.Group();
    interiorPropsGroup.userData.dynamic = true;
    root.add(interiorPropsGroup);

    // =========================================================================
    // 1. INTERACTIVE PLEATED WINDOW CURTAINS (14 windows, distance-culled)
    // =========================================================================
    const addDynamicCurtains = (wx, wy, wz, w, h, faceDir, opts = {}) => {
        let rotAngle = 0;
        if (faceDir === '-Z') rotAngle = Math.PI;
        else if (faceDir === '+X') rotAngle = Math.PI * 0.5;
        else if (faceDir === '-X') rotAngle = -Math.PI * 0.5;

        const zIn = -(WALL_T * 0.5 + 0.08);
        const cg = new THREE.Group();
        cg.position.set(wx, wy, wz);
        cg.rotation.y = rotAngle;

        const panelW = w * 0.54;
        const panelH = h + 0.32;
        const leftPanel = new THREE.Mesh(buildMergedPleatedPanelGeometry(panelW, panelH, -1), curtainMat);
        leftPanel.position.set(-w * 0.54, -0.05, zIn);
        const rightPanel = new THREE.Mesh(buildMergedPleatedPanelGeometry(panelW, panelH, 1), curtainMat);
        rightPanel.position.set(w * 0.54, -0.05, zIn);
        cg.add(leftPanel, rightPanel);
        interiorDynamicGroup.add(cg);

        let isOpen = opts.startOpen ?? false;
        let progress = isOpen ? 1 : 0;
        const applyScale = (t) => {
            const sx = 1.0 - t * 0.68;
            leftPanel.scale.x = sx;
            rightPanel.scale.x = sx;
        };
        applyScale(progress);

        const inVec = new THREE.Vector3(0, 0, zIn - 0.22).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotAngle);
        doors.push({
            label: opts.curtainLabel || `${shortName} Curtains`,
            shortLabel: 'Curtains',
            isCurtain: true,
            maxRange: 1.75,
            isOpen,
            chime: false,
            worldPos: toWorld(wx + inVec.x, wy - 0.1, wz + inVec.z),
            canInteract: (playerPos) => {
                const { lx, lz } = toLocalXZ(playerPos.x, playerPos.z);
                return Math.abs(lx) < hw - 0.1 && Math.abs(lz) < hd - 0.1;
            },
            toggle() {
                isOpen = !isOpen;
                this.isOpen = isOpen;
                return isOpen;
            },
        });

        dynamicUpdaters.push((dt) => {
            const target = isOpen ? 1 : 0;
            if (Math.abs(progress - target) > 0.004) {
                progress += (target - progress) * Math.min(1, dt * 7.5);
                applyScale(progress);
                return true;
            }
            return false;
        });
    };

    const registerWallCollidersAndCurtains = (faceDir, yBase, spanMin, spanMax, fixedCoord, openings, minY, maxY) => {
        const sorted = [...openings].sort((a, b) => a.center - b.center);
        let colCursor = spanMin;

        const placeSolidColliderSpan = (s0, s1) => {
            const len = s1 - s0;
            if (len < 0.08) return;
            const midS = (s0 + s1) * 0.5;
            if (faceDir === '+Z' || faceDir === '-Z') {
                addLocalCollider(midS, fixedCoord, len * 0.5, 0.28, { minY, maxY });
            } else {
                addLocalCollider(fixedCoord, midS, 0.28, len * 0.5, { minY, maxY });
            }
        };

        for (const op of sorted) {
            const oMin = op.center - op.width * 0.5;
            const oMax = op.center + op.width * 0.5;
            if (!op.isDoor) {
                const wx = faceDir === '+Z' || faceDir === '-Z' ? op.center : fixedCoord;
                const wz = faceDir === '+Z' || faceDir === '-Z' ? fixedCoord : op.center;
                addDynamicCurtains(wx, yBase + op.bottomOff + op.height * 0.5, wz, op.width, op.height, faceDir, op);
            } else {
                placeSolidColliderSpan(colCursor, oMin);
                colCursor = oMax;
            }
        }
        placeSolidColliderSpan(colCursor, spanMax);
    };

    // Front Wall (+Z)
    registerWallCollidersAndCurtains('+Z', F1_Y, -hw, hw, hd, [
        { center: -3.75, width: 1.05, bottomOff: 0.92, height: 1.42, curtainLabel: `${shortName} Hallway Curtains` },
        { center: DOOR_X, width: 1.26, bottomOff: 0, height: 2.28, isDoor: true },
        { center: 1.35, width: 1.24, bottomOff: 0.92, height: 1.46, curtainLabel: `${shortName} Living Room Curtains` },
        { center: 3.55, width: 1.24, bottomOff: 0.92, height: 1.46, curtainLabel: `${shortName} Front Window Curtains` },
    ], baseY - 0.3, baseY + F2_Y - 0.35);

    registerWallCollidersAndCurtains('+Z', F2_Y, -hw, hw, hd, [
        { center: -3.65, width: 1.05, bottomOff: 0.88, height: 1.34, curtainLabel: `${shortName} Bathroom Curtains` },
        { center: -1.45, width: 1.15, bottomOff: 0.85, height: 1.4, curtainLabel: `${shortName} Upstairs Hall Curtains` },
        { center: 2.35, width: 1.26, bottomOff: 0.85, height: 1.4, curtainLabel: `${shortName} Master Front Curtains` },
    ], baseY + F2_Y - 0.35, baseY + EAVE_Y + 0.5);

    // Back Wall (-Z)
    registerWallCollidersAndCurtains('-Z', F1_Y, -hw, hw, -hd, [
        { center: -3.75, width: 1.05, bottomOff: 0.92, height: 1.36, curtainLabel: `${shortName} Study Curtains` },
        { center: DOOR_X, width: 1.26, bottomOff: 0, height: 2.28, isDoor: true },
        { center: 2.4, width: 1.42, bottomOff: 1.02, height: 1.24, startOpen: true, curtainLabel: `${shortName} Kitchen Curtains` },
    ], baseY - 0.3, baseY + F2_Y - 0.35);

    registerWallCollidersAndCurtains('-Z', F2_Y, -hw, hw, -hd, [
        { center: -2.6, width: 1.12, bottomOff: 0.85, height: 1.34, curtainLabel: `${shortName} Landing Curtains` },
        { center: 2.35, width: 1.24, bottomOff: 0.85, height: 1.36, curtainLabel: `${shortName} Kids Room Rear Curtains` },
    ], baseY + F2_Y - 0.35, baseY + EAVE_Y + 0.5);

    // East Wall (+X)
    registerWallCollidersAndCurtains('+X', F1_Y, -hd, hd, hw, [
        { center: -2.4, width: 1.16, bottomOff: 0.92, height: 1.38, curtainLabel: `${shortName} Dining Curtains` },
        { center: 2.65, width: 1.22, bottomOff: 0.92, height: 1.42, curtainLabel: `${shortName} Living Side Curtains` },
    ], baseY - 0.3, baseY + F2_Y - 0.35);

    registerWallCollidersAndCurtains('+X', F2_Y, -hd, hd, hw, [
        { center: -2.85, width: 1.16, bottomOff: 0.85, height: 1.36, curtainLabel: `${shortName} Kids Room Side Curtains` },
        { center: 2.65, width: 1.22, bottomOff: 0.85, height: 1.38, curtainLabel: `${shortName} Master Side Curtains` },
    ], baseY + F2_Y - 0.35, baseY + EAVE_Y + 0.5);

    // West Wall (-X)
    registerWallCollidersAndCurtains('-X', F1_Y, -hd, hd, -hw, [
        { center: -3.55, width: 1.05, bottomOff: 0.92, height: 1.36, curtainLabel: `${shortName} Study Side Curtains` },
    ], baseY - 0.3, baseY + F2_Y - 0.35);

    registerWallCollidersAndCurtains('-X', F2_Y, -hd, hd, -hw, [
        { center: -3.55, width: 1.05, bottomOff: 0.85, height: 1.34, curtainLabel: `${shortName} Stair Landing Curtains` },
    ], baseY + F2_Y - 0.35, baseY + EAVE_Y + 0.5);

    // =========================================================================
    // 2. PORCH, STAIR & INTERIOR PARTITION COLLIDERS
    // =========================================================================
    const porchEdgeZ = hd + PORCH_D - 0.12;
    const porchZ = hd + PORCH_D * 0.5;
    addLocalCollider((-hw + -2.5) * 0.5, porchEdgeZ, (-2.5 - -hw) * 0.5, 0.18, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.2 });
    addLocalCollider((-0.8 + hw) * 0.5, porchEdgeZ, (hw - -0.8) * 0.5, 0.18, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.2 });
    addLocalCollider(-hw + 0.18, porchZ, 0.18, PORCH_D * 0.5, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.2 });
    addLocalCollider(hw - 0.18, porchZ, 0.18, PORCH_D * 0.5, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.2 });

    const addPartitionCollider = (x0, z0, x1, z1, yBase, h, opts = {}) => {
        const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
        const cx = (x0 + x1) * 0.5;
        const cz = (z0 + z1) * 0.5;
        const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
        if (len < 0.05) return;
        const minY = opts.minY ?? baseY + yBase - 0.35;
        const maxY = opts.maxY ?? baseY + yBase + h - 0.55;
        if (alongX) {
            addLocalCollider(cx, cz, len * 0.5, 0.19, { minY, maxY });
        } else {
            addLocalCollider(cx, cz, 0.19, len * 0.5, { minY, maxY });
        }
    };

    // 1F Partitions
    addPartitionCollider(DIV_X, 3.15, DIV_X, hd - 0.14, F1_Y, f1H);
    addPartitionCollider(DIV_X, -1.95, DIV_X, 1.05, F1_Y, f1H);
    addPartitionCollider(DIV_X, -hd + 0.14, DIV_X, -3.25, F1_Y, f1H);
    addPartitionCollider(DIV_X, -0.35, 1.2, -0.35, F1_Y, f1H);
    addPartitionCollider(2.6, -0.35, hw - 0.14, -0.35, F1_Y, f1H);
    addPartitionCollider(-hw + 0.14, -2.45, -2.6, -2.45, F1_Y, f1H, { maxY: baseY + F2_Y - 0.9 });
    addPartitionCollider(-2.6, -hd + 0.14, -2.6, -4.45, F1_Y, f1H);
    addPartitionCollider(-2.6, -3.25, -2.6, -2.45, F1_Y, f1H);

    // 2F Partitions
    addPartitionCollider(DIV_X, -hd + 0.14, DIV_X, -2.85, F2_Y, f2H);
    addPartitionCollider(DIV_X, -1.65, DIV_X, 0.85, F2_Y, f2H);
    addPartitionCollider(DIV_X, 2.05, DIV_X, hd - 0.14, F2_Y, f2H);
    addPartitionCollider(DIV_X, -0.2, hw - 0.14, -0.2, F2_Y, f2H);
    addPartitionCollider(-hw + 0.14, 2.65, -2.35, 2.65, F2_Y, f2H);
    addPartitionCollider(-2.35, 2.65, -2.35, 3.15, F2_Y, f2H);
    addPartitionCollider(-2.35, 4.35, -2.35, hd - 0.14, F2_Y, f2H);

    // Stairwell colliders
    const stairZStart = 2.55;
    const stairZEnd = -2.35;
    const railRun = stairZStart - stairZEnd;
    addLocalCollider(STAIR_X_MAX + 0.04, -0.5, 0.1, 1.85, { minY: baseY - 0.2, maxY: baseY + F2_Y - 0.35 });
    addLocalCollider(STAIR_X_MAX + 0.08, (stairZStart + stairZEnd) * 0.5, 0.1, railRun * 0.5, {
        minY: baseY + F2_Y - 0.25,
        maxY: baseY + EAVE_Y,
    });

    // Furniture Colliders (including jump-standable surfTopY)
    const lrZ = 2.65;
    addLocalCollider(DIV_X - 0.34, 3.8, 0.24, 0.64, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.2 });
    addLocalCollider(1.0, lrZ, 0.52, 1.18, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.4 });
    addLocalCollider(2.45, hd - 1.15, 0.48, 0.46, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.4 });
    addLocalCollider(2.38, lrZ, 0.4, 0.68, { minY: baseY - 0.2, surfTopY: baseY + F1_Y + 0.48 });
    addLocalCollider(3.65, 0.16, 0.96, 0.38, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.8 });

    const kitX = (0.6 + hw - 0.25) * 0.5;
    const kitW = hw - 0.85;
    addLocalCollider(kitX, -hd + 0.5, kitW * 0.5, 0.42, { minY: baseY - 0.2, maxY: baseY + F1_Y + 2.0 });
    addLocalCollider(hw - 0.6, -hd + 1.55, 0.48, 0.48, { minY: baseY - 0.2, maxY: baseY + F1_Y + 2.0 });
    addLocalCollider(hw - 0.58, -1.25, 0.42, 0.44, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.8 });

    const dinX = 1.85;
    const dinZ = -2.65;
    addLocalCollider(dinX, dinZ, 0.76, 0.52, { minY: baseY - 0.2, surfTopY: baseY + F1_Y + 0.8 });
    addLocalCollider(dinX, dinZ, 0.84, 0.74, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.5 });

    const deskX = -hw + 0.72;
    const deskZ = -hd + 1.35;
    addLocalCollider(deskX, deskZ, 0.46, 0.78, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.6 });

    const mbX = hw - 1.6;
    const mbZ = 2.65;
    addLocalCollider(mbX, mbZ, 1.1, 0.92, { minY: baseY + F2_Y - 0.3, surfTopY: baseY + F2_Y + 0.56 });
    addLocalCollider(DIV_X + 0.42, 3.65, 0.3, 0.74, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });

    const kbX = hw - 1.4;
    const kbZ = -2.85;
    addLocalCollider(kbX, kbZ, 1.0, 0.6, { minY: baseY + F2_Y - 0.3, surfTopY: baseY + F2_Y + 0.52 });
    addLocalCollider(1.65, -hd + 0.58, 0.64, 0.34, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });
    addLocalCollider(DIV_X + 0.36, -4.1, 0.24, 0.5, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });

    addLocalCollider(-hw + 0.62, hd - 1.2, 0.48, 0.92, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });
    addLocalCollider(-3.15, hd - 0.46, 0.46, 0.3, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });
    addLocalCollider(-3.55, 3.15, 0.26, 0.36, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });

    // =========================================================================
    // 3. SIX HINGED DOORS (Synchronous Pivots for TalismanManager)
    // =========================================================================
    const registerDoor = ({ key, pivotX, pivotY, pivotZ, colX, colZ, width, height, orientation, swingDir, isExterior, label }) => {
        const pivot = new THREE.Group();
        pivot.userData.dynamic = true;
        pivot.position.set(pivotX, pivotY, pivotZ);
        if (isExterior) {
            root.add(pivot);
        } else {
            interiorDynamicGroup.add(pivot);
        }
        doorPivotByKey.set(key, pivot);

        let isOpen = false;
        let angle = 0;
        const shortLabel = isExterior
            ? colZ > 0
                ? 'Front Door'
                : 'Back Door'
            : label.replace(`${shortName} `, '');

        const doorEntry = {
            id: `${lm.id}_${key}`,
            label,
            shortLabel,
            pivot,
            isOpen,
            chime: false,
            worldPos: toWorld(colX, pivotY + 1.15, colZ),
            toggle() {
                isOpen = !isOpen;
                this.isOpen = isOpen;
                return isOpen;
            },
        };
        doors.push(doorEntry);

        addLocalCollider(
            colX,
            colZ,
            orientation === 'Z' ? width * 0.5 : 0.2,
            orientation === 'Z' ? 0.2 : width * 0.5,
            {
                minY: baseY + pivotY - 0.4,
                maxY: baseY + pivotY + height - 0.25,
                active: () => !doorEntry.isOpen,
            }
        );

        dynamicUpdaters.push((dt) => {
            const target = isOpen ? swingDir * Math.PI * 0.54 : 0;
            if (Math.abs(angle - target) > 0.004) {
                angle += (target - angle) * Math.min(1, dt * 6.5);
                pivot.rotation.y = angle;
                return true;
            }
            return false;
        });
    };

    registerDoor({
        key: 'front',
        pivotX: DOOR_X - 0.59,
        pivotY: F1_Y,
        pivotZ: hd,
        colX: DOOR_X,
        colZ: hd,
        width: 1.18,
        height: 2.24,
        orientation: 'Z',
        swingDir: -1,
        isExterior: true,
        label: `${shortName} Front Door`,
    });
    registerDoor({
        key: 'back',
        pivotX: DOOR_X - 0.59,
        pivotY: F1_Y,
        pivotZ: -hd,
        colX: DOOR_X,
        colZ: -hd,
        width: 1.18,
        height: 2.24,
        orientation: 'Z',
        swingDir: 1,
        isExterior: true,
        label: `${shortName} Back Door`,
    });
    registerDoor({
        key: 'study',
        pivotX: -2.6,
        pivotY: F1_Y,
        pivotZ: -3.29,
        colX: -2.6,
        colZ: -3.85,
        width: 1.12,
        height: 2.16,
        orientation: 'X',
        swingDir: 1,
        isExterior: false,
        label: `${shortName} Study Door`,
    });
    registerDoor({
        key: 'master',
        pivotX: DIV_X,
        pivotY: F2_Y,
        pivotZ: 2.01,
        colX: DIV_X,
        colZ: 1.45,
        width: 1.12,
        height: 2.14,
        orientation: 'X',
        swingDir: -1,
        isExterior: false,
        label: `${shortName} Master Bedroom Door`,
    });
    registerDoor({
        key: 'kids',
        pivotX: DIV_X,
        pivotY: F2_Y,
        pivotZ: -1.69,
        colX: DIV_X,
        colZ: -2.25,
        width: 1.12,
        height: 2.14,
        orientation: 'X',
        swingDir: -1,
        isExterior: false,
        label: `${shortName} Kids Bedroom Door`,
    });
    registerDoor({
        key: 'bath',
        pivotX: -2.35,
        pivotY: F2_Y,
        pivotZ: 4.30,
        colX: -2.35,
        colZ: 3.75,
        width: 1.1,
        height: 2.14,
        orientation: 'X',
        swingDir: 1,
        isExterior: false,
        label: `${shortName} Bathroom Door`,
    });

    // =========================================================================
    // 4. SITTABLE DINING CHAIRS
    // =========================================================================
    const chairConfigs = [
        [dinX - 0.4, dinZ - 0.72, dinZ - 1.42, rotY + Math.PI],
        [dinX + 0.4, dinZ - 0.72, dinZ - 1.42, rotY + Math.PI],
        [dinX - 0.4, dinZ + 0.72, dinZ + 1.42, rotY],
        [dinX + 0.4, dinZ + 0.72, dinZ + 1.42, rotY],
    ];
    for (let ci = 0; ci < chairConfigs.length; ci++) {
        const [cx, cz, exitZ, faceYaw] = chairConfigs[ci];
        const cSeat = {
            id: `${lm.id}_dining_chair_${ci + 1}`,
            label: 'Dining Chair',
            eyePos: toWorld(cx, F1_Y + 1.22, cz),
            exitPos: toWorld(cx, F1_Y, exitZ),
            forwardYaw: faceYaw,
        };
        doors.push({
            id: `${lm.id}_sit_chair_${ci + 1}`,
            label: 'Dining Chair',
            isVehicleSeat: true,
            maxRange: 1.35,
            isOpen: false,
            chime: false,
            worldPos: toWorld(cx, F1_Y + 0.75, cz),
            getPromptText(ctrl) {
                return ctrl?.seatedVehicle?.currentSeat === cSeat ? 'Stand Up from Chair' : 'Sit on Dining Chair';
            },
            toggle(ctrlArg) {
                const ctrl = ctrlArg;
                if (!ctrl?.enterSeat) return false;
                if (ctrl.seatedVehicle?.currentSeat === cSeat) {
                    ctrl.exitSeat();
                    return false;
                }
                ctrl.enterSeat({ seats: [cSeat], seatIndex: 0, currentSeat: cSeat });
                return true;
            },
            update() {},
        });
    }

    // =========================================================================
    // 5. WARM INTERIOR LIGHTS
    // =========================================================================
    const f1Light = new THREE.PointLight(0xffcb82, 0, 14, 1.6);
    f1Light.position.set(1.2, F1_Y + 2.45, 0.6);
    f1Light.visible = false;
    f1Light.userData.dynamic = true;
    root.add(f1Light);
    interiorLights.push(f1Light);

    const f2Light = new THREE.PointLight(0xffcf8c, 0, 12, 1.6);
    f2Light.position.set(0.8, F2_Y + 2.35, 0.5);
    f2Light.visible = false;
    f2Light.userData.dynamic = true;
    root.add(f2Light);
    interiorLights.push(f2Light);

    // =========================================================================
    // 6. WALKABLE FLOOR ZONES (Ground, Porch, Steps, Stairs, 2nd Floor, Roof)
    // =========================================================================
    const maxBoundX = hw + PORCH_D + 2.5;
    const maxBoundZ = hd + PORCH_D + 2.5;

    floorZones.push({
        containsAndHeight(wx, wz) {
            if (Math.abs(wx - lm.x) > maxBoundX || Math.abs(wz - lm.z) > maxBoundZ) {
                return null;
            }
            const { lx, lz } = toLocalXZ(wx, wz);
            const heights = [];

            if (Math.abs(lx) <= hw - 0.08 && Math.abs(lz) <= hd - 0.08) {
                heights.push(baseY + F1_Y);
            }
            if (Math.abs(lx) <= hw + 0.2 && lz >= hd - 0.1 && lz <= hd + PORCH_D + 0.15) {
                heights.push(baseY + F1_Y);
            }
            if (Math.abs(lx - DOOR_X) <= 1.0 && lz > hd + PORCH_D && lz <= hd + PORCH_D + 1.35) {
                const t = 1 - (lz - (hd + PORCH_D)) / 1.35;
                heights.push(baseY + Math.max(0, Math.min(1, t)) * F1_Y);
            }
            if (Math.abs(lx - DOOR_X) <= 1.05 && lz < -hd + 0.1 && lz >= -hd - 1.75) {
                const t = 1 - Math.max(0, -hd - 0.9 - lz) / 0.85;
                heights.push(baseY + Math.max(0, Math.min(1, t)) * F1_Y);
            }
            if (lx >= -hw + 0.05 && lx <= STAIR_X_MAX + 0.18 && lz >= stairZEnd - 0.35 && lz <= stairZStart + 0.35) {
                const t = Math.max(0, Math.min(1, (stairZStart - lz) / (stairZStart - stairZEnd)));
                heights.push(baseY + F1_Y + t * (F2_Y - F1_Y));
            }
            if (Math.abs(lx) <= hw - 0.08 && Math.abs(lz) <= hd - 0.08) {
                const inStairHole = lx < STAIR_X_MAX - 0.02 && lz > stairZEnd + 0.04 && lz < stairZStart - 0.06;
                if (!inStairHole) {
                    heights.push(baseY + F2_Y);
                }
            }
            if (Math.abs(lx) <= hw + 0.35 && Math.abs(lz) <= hd + 0.35) {
                const roofSlope = Math.max(0, 1 - Math.abs(lx) / (hw + 0.35)) * RIDGE_H;
                heights.push(baseY + EAVE_Y + roofSlope);
            }
            return heights.length > 0 ? heights : null;
        },
    });

    // =========================================================================
    // 7. CLONE SHARED GLB MODEL, APPLY PER-HOUSE PALETTE & REPARENT DOORS
    // =========================================================================
    const loadPromise = loadSharedHouseModel()
        .then((gltf) => {
            const model = gltf.scene.clone(true);
            const clonedMatByName = new Map();

            const getPerHouseMat = (mat) => {
                if (!mat || !mat.name || !TINTED_MAT_NAMES.has(mat.name)) return mat;
                let cloned = clonedMatByName.get(mat.name);
                if (cloned) return cloned;

                cloned = mat.clone();
                if (mat.name === 'Mat_HouseSiding') {
                    cloned.color.set(lm.color || '#7c9eb0');
                } else if (mat.name === 'Mat_HouseRoof') {
                    cloned.color.set(lm.roofColor || '#3e3d3a');
                } else if (mat.name === 'Mat_HouseShutter') {
                    cloned.color.setHex(pal.shutter);
                } else if (mat.name === 'Mat_HouseWallpaper') {
                    cloned.color.set(pal.wallBg);
                    cloned.emissive.setHex(0x5e411e);
                    cloned.emissiveIntensity = 0.0;
                } else if (mat.name === 'Mat_HouseSofa') {
                    cloned.color.setHex(pal.sofa);
                } else if (mat.name === 'Mat_HouseRug') {
                    cloned.color.set(pal.rugA);
                } else if (mat.name === 'Mat_HouseBedMaster') {
                    cloned.color.setHex(pal.bedMaster);
                } else if (mat.name === 'Mat_HouseBedKids') {
                    cloned.color.setHex(pal.bedKids);
                } else if (mat.name === 'Mat_Ceiling') {
                    cloned.emissive.setHex(0x6b4a22);
                    cloned.emissiveIntensity = 0.0;
                } else if (mat.name === 'Mat_LampShade') {
                    cloned.emissive.setHex(0xffc470);
                    cloned.emissiveIntensity = 0.26;
                } else if (mat.name === 'Mat_Glass') {
                    cloned.color.setHex(0x2c3134);
                    cloned.emissive.setHex(0xffb452);
                    cloned.emissiveIntensity = 0.04;
                    cloned.transparent = true;
                    cloned.opacity = 0.36;
                    cloned.depthWrite = false;
                    cloned.side = THREE.DoubleSide;
                }

                clonedMatByName.set(mat.name, cloned);
                matRefs[mat.name] = cloned;
                return cloned;
            };

            const isTransparentNode = (obj) => {
                let cur = obj;
                while (cur) {
                    if (cur.name && cur.name.includes('House_Transparent')) return true;
                    cur = cur.parent;
                }
                return false;
            };

            model.traverse((node) => {
                if (!node.isMesh) return;
                const transNode = isTransparentNode(node);
                if (Array.isArray(node.material)) {
                    node.material = node.material.map((m) => getPerHouseMat(m));
                } else {
                    node.material = getPerHouseMat(node.material);
                }

                const mats = Array.isArray(node.material) ? node.material : [node.material];
                const hasGlass = transNode || mats.some((m) => m?.name === 'Mat_Glass');
                const hasLamp = mats.some((m) => m?.name === 'Mat_LampShade');

                if (hasGlass) {
                    node.castShadow = false;
                    node.receiveShadow = false;
                    node.renderOrder = 2;
                } else if (hasLamp) {
                    node.castShadow = false;
                    node.receiveShadow = false;
                } else {
                    node.castShadow = true;
                    node.receiveShadow = true;
                }
            });

            // Reparent 6 door leaves into synchronous hinge pivots
            for (const [key, pivot] of doorPivotByKey.entries()) {
                const leaf = model.getObjectByName(`DoorLeaf_${key}`);
                if (leaf) {
                    leaf.removeFromParent();
                    leaf.position.set(0, 0, 0);
                    leaf.rotation.set(0, 0, 0);
                    leaf.scale.set(1, 1, 1);
                    pivot.add(leaf);
                }
            }

            // Move House_Interior_Props into distance-culled group
            const propsNode = model.getObjectByName('House_Interior_Props');
            if (propsNode) {
                propsNode.removeFromParent();
                interiorPropsGroup.add(propsNode);
            }

            root.add(model);
        })
        .catch((err) => {
            console.error(`Failed to load ./models/town_house.glb for ${lm.id}:`, err);
        });

    let hasActiveAnim = false;

    return {
        root,
        colliders,
        doors,
        floorZones,
        loadPromise,
        warmLightAnchor: new THREE.Vector3(lm.x, baseY + 3.2, lm.z),
        update(dt, timeMode, camPos) {
            const dx = camPos ? camPos.x - lm.x : 0;
            const dz = camPos ? camPos.z - lm.z : 0;
            const dSq = dx * dx + dz * dz;

            // Distance-cull dynamic curtains/doors (>30m) and detailed interior props (>45m)
            interiorDynamicGroup.visible = dSq < 30 * 30;
            interiorPropsGroup.visible = dSq < 45 * 45;

            if (dSq < 32 * 32 || hasActiveAnim) {
                let anyMoved = false;
                for (let i = 0; i < dynamicUpdaters.length; i++) {
                    if (dynamicUpdaters[i](dt)) anyMoved = true;
                }
                hasActiveAnim = anyMoved;
            }

            const isNight = timeMode === 'night';
            const isDusk = timeMode === 'dusk';
            const lit = isNight || isDusk;
            const targetI = isNight ? 11.5 : isDusk ? 5.5 : 0;
            for (let i = 0; i < interiorLights.length; i++) {
                interiorLights[i].visible = lit;
                interiorLights[i].intensity = targetI;
            }
            if (matRefs.Mat_HouseWallpaper) {
                matRefs.Mat_HouseWallpaper.emissiveIntensity = isNight ? 0.68 : isDusk ? 0.28 : 0.0;
            }
            if (matRefs.Mat_Ceiling) {
                matRefs.Mat_Ceiling.emissiveIntensity = isNight ? 0.72 : isDusk ? 0.28 : 0.0;
            }
            if (matRefs.Mat_LampShade) {
                matRefs.Mat_LampShade.emissiveIntensity = isNight ? 2.5 : isDusk ? 1.45 : 0.26;
            }
            if (matRefs.Mat_Glass) {
                matRefs.Mat_Glass.emissiveIntensity = isNight ? 0.45 : isDusk ? 0.2 : 0.04;
            }
        },
    };
}
