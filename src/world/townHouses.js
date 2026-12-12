import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { batchStaticGroup } from './geometryBatcher.js';

/**
 * Generates crisp procedural 1990s/2000s interior & architectural textures.
 */
function makePatternTexture(type, primaryHex, secondaryHex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');

    if (type === 'wallpaper') {
        ctx.fillStyle = primaryHex;
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = secondaryHex;
        ctx.globalAlpha = 0.24;
        for (let x = 0; x < 128; x += 16) {
            ctx.fillRect(x, 0, 4, 128);
        }
        ctx.globalAlpha = 0.14;
        for (let y = 10; y < 128; y += 24) {
            for (let x = 8; x < 128; x += 16) {
                ctx.beginPath();
                ctx.arc(x, y, 2.4, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    } else if (type === 'woodfloor') {
        ctx.fillStyle = primaryHex;
        ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = secondaryHex;
        ctx.lineWidth = 2;
        for (let y = 0; y < 128; y += 16) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(128, y);
            ctx.stroke();
            const offset = (y % 32) * 2;
            ctx.beginPath();
            ctx.moveTo((offset + 44) % 128, y);
            ctx.lineTo((offset + 44) % 128, y + 16);
            ctx.stroke();
        }
    } else if (type === 'linoleum') {
        ctx.fillStyle = primaryHex;
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = secondaryHex;
        for (let y = 0; y < 128; y += 32) {
            for (let x = 0; x < 128; x += 32) {
                if (((x + y) / 32) % 2 === 0) {
                    ctx.fillRect(x, y, 32, 32);
                }
            }
        }
    } else if (type === 'rug') {
        ctx.fillStyle = primaryHex;
        ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = secondaryHex;
        ctx.lineWidth = 10;
        ctx.strokeRect(10, 10, 108, 108);
        ctx.lineWidth = 3;
        ctx.strokeRect(24, 24, 80, 80);
    } else if (type === 'curtain') {
        ctx.fillStyle = primaryHex;
        ctx.fillRect(0, 0, 128, 128);
        for (let x = 0; x < 128; x += 16) {
            ctx.fillStyle = 'rgba(0,0,0,0.14)';
            ctx.fillRect(x, 0, 5, 128);
            ctx.fillStyle = 'rgba(255,255,255,0.10)';
            ctx.fillRect(x + 6, 0, 4, 128);
        }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * Distinct 1990s/2000s color palettes for Houses 1-5 so each feels like a real home.
 */
const HOUSE_PALETTES = {
    grey_house: {
        wallBg: '#dfd9cc',
        wallStripe: '#9ba3a6',
        curtainHex: '#7d4d42',
        shutter: 0x3b454a,
        sofa: 0x5c6d63,
        rugA: '#6f4b3e',
        rugB: '#c8b28e',
        bedMaster: 0x4b6375,
        bedKids: 0x8f4c46,
    },
    blue_house: {
        wallBg: '#e2dfd5',
        wallStripe: '#7f97ab',
        curtainHex: '#465e73',
        shutter: 0x2f4354,
        sofa: 0x6f5544,
        rugA: '#3b5266',
        rugB: '#d1c2a3',
        bedMaster: 0x3b586e,
        bedKids: 0x537558,
    },
    liu_house: {
        wallBg: '#e6dec8',
        wallStripe: '#b89f6d',
        curtainHex: '#8a5d3b',
        shutter: 0x2c4738,
        sofa: 0x7c4f44,
        rugA: '#7a3f38',
        rugB: '#d8c290',
        bedMaster: 0x785b42,
        bedKids: 0x4c6878,
    },
    sara_house: {
        wallBg: '#dcd8cd',
        wallStripe: '#9c927d',
        curtainHex: '#566958',
        shutter: 0x454942,
        sofa: 0x4f5a66,
        rugA: '#4e5d52',
        rugB: '#cfc5b0',
        bedMaster: 0x684b5c,
        bedKids: 0x4c6b66,
    },
    matthews_house: {
        wallBg: '#e3dacb',
        wallStripe: '#a88d6c',
        curtainHex: '#7a3e3a',
        shutter: 0x4b3f36,
        sofa: 0x485e70,
        rugA: '#5f463c',
        rugB: '#cdb894',
        bedMaster: 0x566b52,
        bedKids: 0x3c587a,
    },
};

let sharedMats = null;
function getSharedHouseMaterials() {
    if (sharedMats) return sharedMats;

    const woodTex = makePatternTexture('woodfloor', '#8f6944', '#634429');
    woodTex.repeat.set(5, 5);
    const linoTex = makePatternTexture('linoleum', '#dbd4c2', '#c2b9a3');
    linoTex.repeat.set(4, 4);
    const bathTileTex = makePatternTexture('linoleum', '#d5dfe0', '#b7c7c9');
    bathTileTex.repeat.set(3, 3);

    sharedMats = {
        trimMat: new THREE.MeshStandardMaterial({ color: 0xe8e5da, roughness: 0.8 }),
        weatheredWhiteMat: new THREE.MeshStandardMaterial({ color: 0xdad7cc, roughness: 0.86 }),
        foundationMat: new THREE.MeshStandardMaterial({ color: 0x676661, roughness: 0.96 }),
        porchDeckMat: new THREE.MeshStandardMaterial({ color: 0x625a52, roughness: 0.93 }),
        brickMat: new THREE.MeshStandardMaterial({ color: 0x7c483d, roughness: 0.92 }),
        darkWoodMat: new THREE.MeshStandardMaterial({ color: 0x4a3829, roughness: 0.84 }),
        oakWoodMat: new THREE.MeshStandardMaterial({ color: 0x8b623f, roughness: 0.76 }),
        lightOakMat: new THREE.MeshStandardMaterial({ color: 0xb68b5d, roughness: 0.74 }),
        ceilingMat: new THREE.MeshStandardMaterial({
            color: 0xede9df,
            emissive: new THREE.Color(0x6b4a22),
            emissiveIntensity: 0.0,
            roughness: 0.92,
        }),
        chromeMat: new THREE.MeshStandardMaterial({ color: 0xcbd2d6, roughness: 0.25, metalness: 0.85 }),
        brassMat: new THREE.MeshStandardMaterial({ color: 0xb89646, roughness: 0.35, metalness: 0.78 }),
        applianceWhiteMat: new THREE.MeshStandardMaterial({ color: 0xe8e5db, roughness: 0.36, metalness: 0.1 }),
        darkMetalMat: new THREE.MeshStandardMaterial({ color: 0x26292c, roughness: 0.48, metalness: 0.55 }),
        crtGlassMat: new THREE.MeshStandardMaterial({ color: 0x1a2024, roughness: 0.14, metalness: 0.3 }),
        beigePlasticMat: new THREE.MeshStandardMaterial({ color: 0xd6cfb9, roughness: 0.58 }),
        porcelainMat: new THREE.MeshStandardMaterial({ color: 0xf0efea, roughness: 0.22, metalness: 0.05 }),
        mirrorMat: new THREE.MeshStandardMaterial({ color: 0xb9cbd4, roughness: 0.08, metalness: 0.88 }),
        foliageMat: new THREE.MeshStandardMaterial({ color: 0x3b5e36, roughness: 0.9 }),
        flowerAccentMat: new THREE.MeshStandardMaterial({ color: 0xb54b42, roughness: 0.85 }),
        pillowMat: new THREE.MeshStandardMaterial({ color: 0xedeae0, roughness: 0.92 }),
        glassMat: new THREE.MeshStandardMaterial({
            color: 0x9ab4c2,
            emissive: new THREE.Color(0xffb452),
            emissiveIntensity: 0.0,
            roughness: 0.12,
            metalness: 0.22,
            transparent: true,
            opacity: 0.32,
            side: THREE.DoubleSide,
            depthWrite: false,
        }),
        lampShadeMat: new THREE.MeshStandardMaterial({
            color: 0xf4e4c1,
            emissive: 0xffc470,
            emissiveIntensity: 0.26,
            roughness: 0.7,
        }),
        talismanMat: new THREE.MeshStandardMaterial({ color: 0x6c6b64, roughness: 0.94 }),
        woodFloorMat: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78 }),
        kitchenFloorMat: new THREE.MeshStandardMaterial({ map: linoTex, roughness: 0.62 }),
        bathFloorMat: new THREE.MeshStandardMaterial({ map: bathTileTex, roughness: 0.5 }),
    };

    return sharedMats;
}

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

/**
 * Builds a fully enterable, highly detailed 2-story 1990s/2000s American town house:
 * - Steep gable-front architecture with porch, shutters, flower boxes, louvered attic vent, chimney & gutters
 * - Real recessed window cutouts on ALL 4 walls (both floors) with batched static hardware + merged dynamic curtains
 * - Full interior room partitions with floor-bounded colliders (zero 2nd-floor phantom hits or stair blocking)
 * - 6 openable swinging doors (Front, Back, Study, Master Bed, Kids Bed, Bathroom)
 */
export function buildTownHouse(lm, baseY, textures) {
    const root = new THREE.Group();
    root.position.set(lm.x, baseY, lm.z);
    root.rotation.y = lm.rotY || 0;
    root.name = `Landmark_${lm.id}_DetailedHouse`;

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

    // --- House Dimensions & Levels (Generous spacious layout for comfortable 1st & 3rd-person exploration) ---
    const W = (lm.width || 10.6) + 1.4;
    const D = (lm.depth || 11.4) + 1.2;
    const hw = W * 0.5;
    const hd = D * 0.5;

    const F1_Y = 0.58; // Ground floor & front porch deck
    const F2_Y = 3.95; // Second floor (generous 3.37m 1F ceiling!)
    const EAVE_Y = 6.95; // Top of 2nd-floor walls / eave line (3.0m 2F ceiling!)
    const RIDGE_H = 3.45; // Steep American gable peak height
    const PORCH_D = 2.75;
    const DOOR_X = -1.65; // Front & Back door X center
    const STAIR_X_MAX = -hw + 1.96; // Widened stairwell edge (-3.29 on W=10.5, -3.54 on W=11.0)
    const DIV_X = -0.2; // Central hallway / rooms divider X

    const shortName = (lm.name || 'House').split(' ')[0];
    const pal = HOUSE_PALETTES[lm.id] || HOUSE_PALETTES.blue_house;
    const shared = getSharedHouseMaterials();

    const {
        trimMat,
        weatheredWhiteMat,
        foundationMat,
        porchDeckMat,
        brickMat,
        darkWoodMat,
        oakWoodMat,
        lightOakMat,
        ceilingMat,
        chromeMat,
        brassMat,
        applianceWhiteMat,
        darkMetalMat,
        crtGlassMat,
        beigePlasticMat,
        porcelainMat,
        mirrorMat,
        foliageMat,
        flowerAccentMat,
        pillowMat,
        glassMat,
        lampShadeMat,
        talismanMat,
        woodFloorMat,
        kitchenFloorMat,
        bathFloorMat,
    } = shared;

    // --- Per-House Palette-Tinted Materials ---
    const extWallMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(lm.color || '#7c9eb0'),
        map: textures.clapboard,
        roughness: 0.88,
        metalness: 0.02,
    });
    const roofMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(lm.roofColor || '#3e3d3a'),
        map: textures.roofShingles,
        roughness: 0.92,
        metalness: 0.04,
    });
    const shutterMat = new THREE.MeshStandardMaterial({ color: pal.shutter, roughness: 0.84 });
    const sofaMat = new THREE.MeshStandardMaterial({ color: pal.sofa, roughness: 0.92 });
    const bedMasterMat = new THREE.MeshStandardMaterial({ color: pal.bedMaster, roughness: 0.9 });
    const bedKidsMat = new THREE.MeshStandardMaterial({ color: pal.bedKids, roughness: 0.9 });

    const wallTex = makePatternTexture('wallpaper', pal.wallBg, pal.wallStripe);
    wallTex.repeat.set(3, 2);
    const intWallMat = new THREE.MeshStandardMaterial({
        map: wallTex,
        emissive: new THREE.Color(0x5e411e),
        emissiveIntensity: 0.0,
        roughness: 0.9,
    });

    const curtainTex = makePatternTexture('curtain', pal.curtainHex, '#ffffff');
    const curtainMat = new THREE.MeshStandardMaterial({
        map: curtainTex,
        roughness: 0.9,
        side: THREE.DoubleSide,
    });

    const rugTex = makePatternTexture('rug', pal.rugA, pal.rugB);
    const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 });

    const interiorDynamicGroup = new THREE.Group();
    interiorDynamicGroup.userData.dynamic = true;
    root.add(interiorDynamicGroup);

    const addBox = (w, h, d, x, y, z, mat, parent = root, cast = true, recv = true) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        // Unify shadow flags across small trim/prop boxes so geometryBatcher merges 1 mesh per material
        const isUnlit = mat === glassMat || mat === lampShadeMat || mat === ceilingMat || mat === rugMat || mat === crtGlassMat;
        m.castShadow = isUnlit ? false : true;
        m.receiveShadow = isUnlit ? (mat === rugMat) : true;
        parent.add(m);
        return m;
    };

    /**
     * Dual-face exterior/interior wall segment (clapboard outside, wallpaper inside).
     */
    const wallT = 0.26;
    const addDualWallSegment = (len, h, cx, cy, cz, faceDir) => {
        if (len < 0.04 || h < 0.04) return;
        const half = wallT * 0.5;
        if (faceDir === '+Z' || faceDir === '-Z') {
            const s = faceDir === '+Z' ? 1 : -1;
            addBox(len, h, half, cx, cy, cz + s * half * 0.5, extWallMat);
            addBox(len, h, half, cx, cy, cz - s * half * 0.5, intWallMat);
        } else {
            const s = faceDir === '+X' ? 1 : -1;
            addBox(half, h, len, cx + s * half * 0.5, cy, cz, extWallMat);
            addBox(half, h, len, cx - s * half * 0.5, cy, cz, intWallMat);
        }
    };

    /**
     * Double-hung window frame (static hardware batched with house) + merged dynamic pleated curtains.
     */
    const addWindowWithCurtains = (wx, wy, wz, w, h, faceDir, opts = {}) => {
        const wg = new THREE.Group();
        wg.position.set(wx, wy, wz);
        let rotAngle = 0;
        if (faceDir === '-Z') rotAngle = Math.PI;
        else if (faceDir === '+X') rotAngle = Math.PI * 0.5;
        else if (faceDir === '-X') rotAngle = -Math.PI * 0.5;
        wg.rotation.y = rotAngle;

        // Window casings, sill & double-hung muntins (consistent cast/recv flags to maximize static batching)
        addBox(w + 0.24, 0.11, wallT + 0.08, 0, h * 0.5 + 0.05, 0, trimMat, wg, true, true);
        addBox(w + 0.3, 0.11, wallT + 0.14, 0, -h * 0.5 - 0.05, 0.02, trimMat, wg, true, true);
        addBox(0.11, h, wallT + 0.08, -w * 0.5 - 0.05, 0, 0, trimMat, wg, true, true);
        addBox(0.11, h, wallT + 0.08, w * 0.5 + 0.05, 0, 0, trimMat, wg, true, true);
        addBox(w, 0.06, 0.08, 0, 0.02, 0.01, trimMat, wg, true, true);
        addBox(0.035, h * 0.5, 0.05, 0, h * 0.25, 0.01, trimMat, wg, true, true);
        addBox(0.035, h * 0.5, 0.05, -w * 0.25, h * 0.25, 0.01, trimMat, wg, true, true);
        addBox(0.035, h * 0.5, 0.05, w * 0.25, h * 0.25, 0.01, trimMat, wg, true, true);

        const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), glassMat);
        wg.add(pane);

        if (opts.shutters) {
            const shW = 0.34;
            for (const sx of [-1, 1]) {
                addBox(shW, h + 0.08, 0.05, sx * (w * 0.5 + 0.12 + shW * 0.5), 0, wallT * 0.5 + 0.04, shutterMat, wg, true, true);
            }
        }

        if (opts.flowerBox) {
            addBox(w + 0.18, 0.22, 0.26, 0, -h * 0.5 - 0.19, wallT * 0.5 + 0.14, darkWoodMat, wg, true, true);
            addBox(w + 0.08, 0.18, 0.2, 0, -h * 0.5 - 0.04, wallT * 0.5 + 0.14, foliageMat, wg, false, false);
            for (const fx of [-w * 0.3, 0, w * 0.3]) {
                addBox(0.09, 0.09, 0.09, fx, -h * 0.5 + 0.06, wallT * 0.5 + 0.16, flowerAccentMat, wg, false, false);
            }
        }

        // Static curtain hardware (rod, finials, top valance) stays in `wg` so `batchStaticGroup` merges it!
        const zIn = -(wallT * 0.5 + 0.08);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, w + 0.48, 8), darkWoodMat);
        rod.rotation.z = Math.PI * 0.5;
        rod.position.set(0, h * 0.5 + 0.12, zIn);
        rod.castShadow = true;
        rod.receiveShadow = true;
        wg.add(rod);
        for (const fx of [-1, 1]) {
            const fin = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), brassMat);
            fin.position.set(fx * (w * 0.5 + 0.26), h * 0.5 + 0.12, zIn);
            fin.castShadow = true;
            fin.receiveShadow = true;
            wg.add(fin);
        }
        addBox(w + 0.34, 0.18, 0.07, 0, h * 0.5 + 0.06, zIn - 0.02, curtainMat, wg, true, true);

        root.add(wg);

        // --- Dynamic Pleated Curtain Panels (2 single merged meshes inside distance-culled group!) ---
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
        const doorEntry = {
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
        };
        doors.push(doorEntry);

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

    /**
     * Exterior wall band with punched window/door openings and anti-tunneling colliders.
     */
    const buildPerforatedExteriorWall = (faceDir, yBase, wallH, spanMin, spanMax, fixedCoord, openings, floorColliderMinY, floorColliderMaxY) => {
        const sorted = [...openings].sort((a, b) => a.center - b.center);
        let cursor = spanMin;

        const placeSeg = (s0, s1, y0, y1) => {
            const len = s1 - s0;
            const h = y1 - y0;
            if (len < 0.04 || h < 0.04) return;
            const midS = (s0 + s1) * 0.5;
            const midY = (y0 + y1) * 0.5;
            if (faceDir === '+Z' || faceDir === '-Z') {
                addDualWallSegment(len, h, midS, midY, fixedCoord, faceDir);
            } else {
                addDualWallSegment(len, h, fixedCoord, midY, midS, faceDir);
            }
        };

        const placeSolidColliderSpan = (s0, s1) => {
            const len = s1 - s0;
            if (len < 0.08) return;
            const midS = (s0 + s1) * 0.5;
            if (faceDir === '+Z' || faceDir === '-Z') {
                addLocalCollider(midS, fixedCoord, len * 0.5, 0.28, {
                    minY: floorColliderMinY,
                    maxY: floorColliderMaxY,
                });
            } else {
                addLocalCollider(fixedCoord, midS, 0.28, len * 0.5, {
                    minY: floorColliderMinY,
                    maxY: floorColliderMaxY,
                });
            }
        };

        let colCursor = spanMin;
        for (const op of sorted) {
            const oMin = op.center - op.width * 0.5;
            const oMax = op.center + op.width * 0.5;

            placeSeg(cursor, oMin, yBase, yBase + wallH);
            if (op.bottomOff > 0.04) {
                placeSeg(oMin, oMax, yBase, yBase + op.bottomOff);
            }
            const topY = yBase + op.bottomOff + op.height;
            if (topY < yBase + wallH - 0.04) {
                placeSeg(oMin, oMax, topY, yBase + wallH);
            }

            if (!op.isDoor) {
                const wx = faceDir === '+Z' || faceDir === '-Z' ? op.center : fixedCoord;
                const wz = faceDir === '+Z' || faceDir === '-Z' ? fixedCoord : op.center;
                addWindowWithCurtains(wx, yBase + op.bottomOff + op.height * 0.5, wz, op.width, op.height, faceDir, op);
            } else {
                placeSolidColliderSpan(colCursor, oMin);
                colCursor = oMax;
            }

            cursor = oMax;
        }

        placeSeg(cursor, spanMax, yBase, yBase + wallH);
        placeSolidColliderSpan(colCursor, spanMax);
    };

    /**
     * Swinging exterior or interior door with batched leaf meshes, white casing & dynamic collider.
     */
    const addSwingingDoor = (cx, baseFloorY, cz, width, height, orientation, swingDir, isExterior, label) => {
        const frameGroup = new THREE.Group();
        frameGroup.position.set(cx, baseFloorY, cz);
        if (orientation === 'X') frameGroup.rotation.y = Math.PI * 0.5;

        const frameD = isExterior ? wallT + 0.06 : 0.2;
        addBox(0.08, height, frameD, -width * 0.5 - 0.03, height * 0.5, 0, trimMat, frameGroup, false, true);
        addBox(0.08, height, frameD, width * 0.5 + 0.03, height * 0.5, 0, trimMat, frameGroup, false, true);
        addBox(width + 0.16, 0.09, frameD, 0, height + 0.04, 0, trimMat, frameGroup, false, true);
        root.add(frameGroup);

        const pivot = new THREE.Group();
        if (orientation === 'Z') {
            pivot.position.set(cx - width * 0.5, baseFloorY, cz);
        } else {
            pivot.position.set(cx, baseFloorY, cz + width * 0.5);
            pivot.rotation.y = Math.PI * 0.5;
        }
        const baseRotY = pivot.rotation.y;

        const leafMat = isExterior ? weatheredWhiteMat : oakWoodMat;
        if (isExterior) {
            addBox(width, height * 0.52, 0.08, width * 0.5, height * 0.26, 0, leafMat, pivot);
            addBox(0.16, height * 0.48, 0.08, 0.08, height * 0.76, 0, leafMat, pivot);
            addBox(0.16, height * 0.48, 0.08, width - 0.08, height * 0.76, 0, leafMat, pivot);
            addBox(width, 0.16, 0.08, width * 0.5, height - 0.08, 0, leafMat, pivot);
            addBox(width - 0.28, 0.03, 0.05, width * 0.5, height * 0.74, 0, trimMat, pivot, true, true);
            addBox(0.03, height * 0.36, 0.05, width * 0.5, height * 0.74, 0, trimMat, pivot, true, true);
            const dg = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.32, height * 0.36), glassMat);
            dg.position.set(width * 0.5, height * 0.74, 0);
            pivot.add(dg);
        } else {
            addBox(width, height, 0.06, width * 0.5, height * 0.5, 0, leafMat, pivot, true, true);
        }

        addBox(0.06, 0.06, 0.16, width - 0.14, height * 0.46, 0, brassMat, pivot, true, true);

        // Batch door leaf parts into minimal draw calls while keeping pivot dynamic!
        batchStaticGroup(pivot);
        pivot.userData.dynamic = true;
        if (isExterior) {
            root.add(pivot);
        } else {
            interiorDynamicGroup.add(pivot);
        }

        let isOpen = false;
        let angle = 0;
        const shortLabel = isExterior
            ? cz > 0
                ? 'Front Door'
                : 'Back Door'
            : label.replace(`${shortName} `, '');
        const doorEntry = {
            label,
            shortLabel,
            isOpen,
            chime: false,
            worldPos: toWorld(cx, baseFloorY + 1.15, cz),
            toggle() {
                isOpen = !isOpen;
                this.isOpen = isOpen;
                return isOpen;
            },
        };
        doors.push(doorEntry);

        addLocalCollider(
            cx,
            cz,
            orientation === 'Z' ? width * 0.5 : 0.2,
            orientation === 'Z' ? 0.2 : width * 0.5,
            {
                minY: baseY + baseFloorY - 0.4,
                maxY: baseY + baseFloorY + height - 0.25,
                active: () => !doorEntry.isOpen,
            }
        );

        dynamicUpdaters.push((dt) => {
            const target = isOpen ? swingDir * Math.PI * 0.54 : 0;
            if (Math.abs(angle - target) > 0.004) {
                angle += (target - angle) * Math.min(1, dt * 6.5);
                pivot.rotation.y = baseRotY + angle;
                return true;
            }
            return false;
        });
    };

    /**
     * Solid interior partition wall with white baseboards & floor-bounded anti-tunneling collider.
     */
    const addInteriorPartition = (x0, z0, x1, z1, yBase, h, opts = {}) => {
        const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
        const cx = (x0 + x1) * 0.5;
        const cz = (z0 + z1) * 0.5;
        const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
        if (len < 0.05) return;

        // Capping maxY strictly below the 2nd-floor surface (h - 0.55) prevents phantom 2nd-floor collisions!
        const minY = opts.minY ?? baseY + yBase - 0.35;
        const maxY = opts.maxY ?? baseY + yBase + h - 0.55;

        if (alongX) {
            addBox(len, h, 0.16, cx, yBase + h * 0.5, cz, intWallMat);
            addBox(len, 0.14, 0.19, cx, yBase + 0.07, cz, trimMat, root, false, false);
            addLocalCollider(cx, cz, len * 0.5, 0.19, { minY, maxY });
        } else {
            addBox(0.16, h, len, cx, yBase + h * 0.5, cz, intWallMat);
            addBox(0.19, 0.14, len, cx, yBase + 0.07, cz, trimMat, root, false, false);
            addLocalCollider(cx, cz, 0.19, len * 0.5, { minY, maxY });
        }
    };

    /**
     * Classic 1990s flush-mount ceiling dome light fixture.
     */
    const addCeilingFixture = (x, ceilY, z) => {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.05, 12), brassMat);
        base.position.set(x, ceilY - 0.03, z);
        root.add(base);
        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
            lampShadeMat
        );
        dome.rotation.x = Math.PI;
        dome.position.set(x, ceilY - 0.05, z);
        root.add(dome);
    };

    // =========================================================================
    // 1. FOUNDATION, FLOOR SLABS, CEILINGS & COVERED FRONT PORCH
    // =========================================================================
    addBox(W + 0.44, 1.35, D + 0.44, 0, -0.11, 0, foundationMat);
    // Ground floor: Hardwood + Linoleum Kitchen
    addBox(W - 0.12, 0.14, D - 0.12, 0, F1_Y - 0.07, 0, woodFloorMat);
    addBox(hw - DIV_X, 0.02, hd - 0.2, (DIV_X + hw) * 0.5, F1_Y + 0.01, -hd * 0.5 - 0.1, kitchenFloorMat, root, false, true);

    // Second floor slab split cleanly around the West stairwell cutout (x: [-hw, STAIR_X_MAX], z: [-2.35, +2.55])
    const rightSlabW = hw - STAIR_X_MAX;
    const rightSlabCX = STAIR_X_MAX + rightSlabW * 0.5;
    addBox(rightSlabW, 0.18, D - 0.12, rightSlabCX, F2_Y - 0.09, 0, woodFloorMat);
    addBox(rightSlabW, 0.03, D - 0.14, rightSlabCX, F2_Y - 0.195, 0, ceilingMat, root, false, false);

    const rearLandW = STAIR_X_MAX + hw - 0.1;
    const rearLandCX = -hw + 0.05 + rearLandW * 0.5;
    const rearLandD = hd - 2.35;
    addBox(rearLandW, 0.18, rearLandD, rearLandCX, F2_Y - 0.09, -hd + rearLandD * 0.5, woodFloorMat);
    addBox(rearLandW, 0.03, rearLandD, rearLandCX, F2_Y - 0.195, -hd + rearLandD * 0.5, ceilingMat, root, false, false);

    // Front-left 2nd-floor slab split cleanly between hallway (woodFloorMat) and bathroom (bathFloorMat, zero Z-fighting!)
    const frontBathD = hd - 2.55;
    const frontSlabCZ = 2.55 + frontBathD * 0.5;
    const bathW = -2.35 - (-hw + 0.08);
    const bathCX = -hw + 0.08 + bathW * 0.5;
    addBox(bathW, 0.18, frontBathD, bathCX, F2_Y - 0.09, frontSlabCZ, bathFloorMat);
    addBox(bathW, 0.03, frontBathD, bathCX, F2_Y - 0.195, frontSlabCZ, ceilingMat, root, false, false);

    if (STAIR_X_MAX > -2.35) {
        const hallFrontW = STAIR_X_MAX - -2.35;
        const hallFrontCX = -2.35 + hallFrontW * 0.5;
        addBox(hallFrontW, 0.18, frontBathD, hallFrontCX, F2_Y - 0.09, frontSlabCZ, woodFloorMat);
        addBox(hallFrontW, 0.03, frontBathD, hallFrontCX, F2_Y - 0.195, frontSlabCZ, ceilingMat, root, false, false);
    }

    // 2nd-floor ceiling
    addBox(W - 0.1, 0.16, D - 0.1, 0, EAVE_Y + 0.02, 0, ceilingMat, root, false, false);

    // --- Full-Width Covered Front Porch ---
    const porchZ = hd + PORCH_D * 0.5;
    addBox(W + 0.34, 0.85, PORCH_D + 0.22, 0, 0.1, porchZ, foundationMat);
    addBox(W + 0.38, 0.14, PORCH_D + 0.26, 0, F1_Y - 0.06, porchZ, porchDeckMat);

    for (let lx = -hw; lx <= hw; lx += 0.45) {
        if (Math.abs(lx - DOOR_X) < 0.9) continue;
        addBox(0.05, 0.5, 0.04, lx, 0.26, hd + PORCH_D + 0.12, weatheredWhiteMat, root, false, false);
    }

    const porchRoof = addBox(W + 0.56, 0.16, PORCH_D + 0.58, 0, F2_Y - 0.12, porchZ + 0.12, roofMat);
    porchRoof.rotation.x = 0.17;
    addBox(W + 0.58, 0.2, 0.12, 0, F2_Y - 0.37, hd + PORCH_D + 0.32, trimMat);
    for (let rx = -hw + 0.25; rx <= hw - 0.25; rx += 0.85) {
        addBox(0.07, 0.1, PORCH_D + 0.15, rx, F2_Y - 0.28, porchZ, weatheredWhiteMat, root, false, false);
    }

    for (const px of [-hw + 0.18, -2.5, -0.8, hw - 0.18]) {
        addBox(0.16, F2_Y - F1_Y - 0.34, 0.16, px, F1_Y + (F2_Y - F1_Y - 0.34) * 0.5, hd + PORCH_D - 0.12, trimMat);
        addBox(0.24, 0.1, 0.24, px, F1_Y + 0.05, hd + PORCH_D - 0.12, trimMat, root, false, false);
        addBox(0.24, 0.1, 0.24, px, F2_Y - 0.38, hd + PORCH_D - 0.12, trimMat, root, false, false);
    }

    const addPicketRail = (x1, z1, x2, z2) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;
        const ang = Math.atan2(x2 - x1, z2 - z1);
        const rg = new THREE.Group();
        rg.position.set(mx, F1_Y, mz);
        rg.rotation.y = ang;
        addBox(0.09, 0.07, len, 0, 0.9, 0, trimMat, rg, false, true);
        addBox(0.07, 0.06, len, 0, 0.12, 0, trimMat, rg, false, true);
        const count = Math.max(2, Math.floor(len / 0.16));
        for (let i = 0; i <= count; i++) {
            const pz = -len * 0.5 + (i / count) * len;
            addBox(0.036, 0.76, 0.036, 0, 0.51, pz, trimMat, rg, false, false);
        }
        root.add(rg);
    };
    const porchEdgeZ = hd + PORCH_D - 0.12;
    addPicketRail(-hw + 0.18, porchEdgeZ, -2.5, porchEdgeZ);
    addPicketRail(-0.8, porchEdgeZ, hw - 0.18, porchEdgeZ);
    addPicketRail(-hw + 0.18, hd + 0.05, -hw + 0.18, porchEdgeZ);
    addPicketRail(hw - 0.18, hd + 0.05, hw - 0.18, porchEdgeZ);

    addLocalCollider((-hw + -2.5) * 0.5, porchEdgeZ, (-2.5 - -hw) * 0.5, 0.18, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.2 });
    addLocalCollider((-0.8 + hw) * 0.5, porchEdgeZ, (hw - -0.8) * 0.5, 0.18, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.2 });
    addLocalCollider(-hw + 0.18, porchZ, 0.18, PORCH_D * 0.5, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.2 });
    addLocalCollider(hw - 0.18, porchZ, 0.18, PORCH_D * 0.5, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.2 });

    // Front Porch Steps + Welcome Mat + Porch Lantern + Porch Chair
    for (let s = 0; s < 3; s++) {
        const sy = F1_Y - (s + 1) * (F1_Y / 3);
        addBox(1.8, 0.16, 0.38, DOOR_X, sy + 0.06, hd + PORCH_D + 0.22 + s * 0.36, porchDeckMat);
    }
    addBox(0.95, 0.03, 0.58, DOOR_X, F1_Y + 0.02, hd + 0.52, darkWoodMat, root, false, true);
    addBox(0.22, 0.28, 0.22, DOOR_X + 0.95, F1_Y + 2.25, hd + 0.18, darkMetalMat, root, false, false);
    addBox(0.14, 0.18, 0.14, DOOR_X + 0.95, F1_Y + 2.24, hd + 0.18, lampShadeMat, root, false, false);

    addBox(0.62, 0.08, 0.58, hw - 1.2, F1_Y + 0.44, porchZ - 0.25, weatheredWhiteMat);
    addBox(0.62, 0.65, 0.08, hw - 1.2, F1_Y + 0.78, porchZ - 0.5, weatheredWhiteMat);
    for (const [cx, cz] of [[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.24], [0.26, 0.24]]) {
        addBox(0.06, 0.44, 0.06, hw - 1.2 + cx, F1_Y + 0.22, porchZ - 0.25 + cz, weatheredWhiteMat, root, false, false);
    }

    // Back Stoop & Steps (-Z)
    addBox(2.1, 0.6, 1.3, DOOR_X, 0.28, -hd - 0.64, porchDeckMat);
    addBox(1.85, 0.28, 0.42, DOOR_X, 0.14, -hd - 1.46, porchDeckMat);

    // =========================================================================
    // 2. ALL 4 EXTERIOR WALLS WITH REAL PUNCHED WINDOWS, CURTAINS & COLLIDERS
    // =========================================================================
    const f1H = F2_Y - F1_Y;
    const f2H = EAVE_Y - F2_Y;

    // --- FRONT WALL (+Z) ---
    buildPerforatedExteriorWall(
        '+Z', F1_Y, f1H, -hw, hw, hd,
        [
            { center: -3.75, width: 1.05, bottomOff: 0.92, height: 1.42, flowerBox: false, curtainLabel: `${shortName} Hallway Curtains` },
            { center: DOOR_X, width: 1.26, bottomOff: 0, height: 2.28, isDoor: true },
            { center: 1.35, width: 1.24, bottomOff: 0.92, height: 1.46, flowerBox: true, curtainLabel: `${shortName} Living Room Curtains` },
            { center: 3.55, width: 1.24, bottomOff: 0.92, height: 1.46, flowerBox: true, curtainLabel: `${shortName} Front Window Curtains` },
        ],
        baseY - 0.3, baseY + F2_Y - 0.35
    );
    buildPerforatedExteriorWall(
        '+Z', F2_Y, f2H, -hw, hw, hd,
        [
            { center: -3.65, width: 1.05, bottomOff: 0.88, height: 1.34, shutters: true, curtainLabel: `${shortName} Bathroom Curtains` },
            { center: -1.45, width: 1.15, bottomOff: 0.85, height: 1.4, shutters: true, curtainLabel: `${shortName} Upstairs Hall Curtains` },
            { center: 2.35, width: 1.26, bottomOff: 0.85, height: 1.4, shutters: true, curtainLabel: `${shortName} Master Front Curtains` },
        ],
        baseY + F2_Y - 0.35, baseY + EAVE_Y + 0.5
    );

    // --- BACK WALL (-Z) ---
    buildPerforatedExteriorWall(
        '-Z', F1_Y, f1H, -hw, hw, -hd,
        [
            { center: -3.75, width: 1.05, bottomOff: 0.92, height: 1.36, shutters: true, curtainLabel: `${shortName} Study Curtains` },
            { center: DOOR_X, width: 1.26, bottomOff: 0, height: 2.28, isDoor: true },
            { center: 2.4, width: 1.42, bottomOff: 1.02, height: 1.24, shutters: true, startOpen: true, curtainLabel: `${shortName} Kitchen Curtains` },
        ],
        baseY - 0.3, baseY + F2_Y - 0.35
    );
    buildPerforatedExteriorWall(
        '-Z', F2_Y, f2H, -hw, hw, -hd,
        [
            { center: -2.6, width: 1.12, bottomOff: 0.85, height: 1.34, shutters: true, curtainLabel: `${shortName} Landing Curtains` },
            { center: 2.35, width: 1.24, bottomOff: 0.85, height: 1.36, shutters: true, curtainLabel: `${shortName} Kids Room Rear Curtains` },
        ],
        baseY + F2_Y - 0.35, baseY + EAVE_Y + 0.5
    );

    // --- EAST WALL (+X) ---
    buildPerforatedExteriorWall(
        '+X', F1_Y, f1H, -hd, hd, hw,
        [
            { center: -2.4, width: 1.16, bottomOff: 0.92, height: 1.38, shutters: true, curtainLabel: `${shortName} Dining Curtains` },
            { center: 2.65, width: 1.22, bottomOff: 0.92, height: 1.42, shutters: true, curtainLabel: `${shortName} Living Side Curtains` },
        ],
        baseY - 0.3, baseY + F2_Y - 0.35
    );
    buildPerforatedExteriorWall(
        '+X', F2_Y, f2H, -hd, hd, hw,
        [
            { center: -2.85, width: 1.16, bottomOff: 0.85, height: 1.36, shutters: true, curtainLabel: `${shortName} Kids Room Side Curtains` },
            { center: 2.65, width: 1.22, bottomOff: 0.85, height: 1.38, shutters: true, curtainLabel: `${shortName} Master Side Curtains` },
        ],
        baseY + F2_Y - 0.35, baseY + EAVE_Y + 0.5
    );

    // --- WEST WALL (-X) ---
    buildPerforatedExteriorWall(
        '-X', F1_Y, f1H, -hd, hd, -hw,
        [
            { center: -3.55, width: 1.05, bottomOff: 0.92, height: 1.36, shutters: true, curtainLabel: `${shortName} Study Side Curtains` },
        ],
        baseY - 0.3, baseY + F2_Y - 0.35
    );
    buildPerforatedExteriorWall(
        '-X', F2_Y, f2H, -hd, hd, -hw,
        [
            { center: -3.55, width: 1.05, bottomOff: 0.85, height: 1.34, shutters: true, curtainLabel: `${shortName} Stair Landing Curtains` },
        ],
        baseY + F2_Y - 0.35, baseY + EAVE_Y + 0.5
    );

    const totalWallH = EAVE_Y - F1_Y;
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            addBox(0.2, totalWallH + 0.1, 0.2, sx * hw, F1_Y + totalWallH * 0.5, sz * hd, trimMat);
        }
        addBox(0.12, 0.12, D + 1.1, sx * (hw + 0.52), EAVE_Y - 0.14, 0, weatheredWhiteMat, root, false, false);
        addBox(0.08, EAVE_Y, 0.08, sx * (hw + 0.14), EAVE_Y * 0.5, -hd + 0.15, weatheredWhiteMat, root, false, false);
    }

    // =========================================================================
    // 3. DETAILED GABLE PEAKS, CORNICE RETURNS, RIDGE CAP & STEPPED CHIMNEY
    // =========================================================================
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-hw, 0);
    gableShape.lineTo(0, RIDGE_H);
    gableShape.lineTo(hw, 0);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.26, bevelEnabled: false });

    for (const sz of [1, -1]) {
        const gz = sz * hd;
        const ped = new THREE.Mesh(gableGeo, extWallMat);
        ped.position.set(0, EAVE_Y, gz - 0.13);
        ped.castShadow = true;
        ped.receiveShadow = true;
        root.add(ped);

        addBox(W + 0.36, 0.16, 0.18, 0, EAVE_Y + 0.02, gz + sz * 0.12, trimMat);
        for (const sx of [-1, 1]) {
            addBox(0.68, 0.16, 0.42, sx * (hw + 0.22), EAVE_Y - 0.04, gz + sz * 0.22, trimMat);
        }

        const ventY = EAVE_Y + RIDGE_H * 0.66;
        const vz = gz + sz * 0.14;
        addBox(0.66, 0.86, 0.16, 0, ventY, vz, trimMat);
        addBox(0.74, 0.1, 0.22, 0, ventY - 0.44, vz + sz * 0.03, trimMat);
        addBox(0.46, 0.66, 0.18, 0, ventY, vz + sz * 0.01, darkMetalMat, root, false, false);
        for (let sl = -0.24; sl <= 0.24; sl += 0.12) {
            addBox(0.44, 0.04, 0.2, 0, ventY + sl, vz + sz * 0.02, weatheredWhiteMat, root, false, false);
        }
        addBox(1.5, 0.11, 0.12, 0, EAVE_Y + RIDGE_H * 0.84, gz + sz * 0.45, trimMat, root, false, false);
    }

    const slopeLen = Math.hypot(hw + 0.6, RIDGE_H + 0.16);
    const slopeAng = Math.atan2(RIDGE_H, hw);
    for (const sx of [-1, 1]) {
        const roofPlane = addBox(slopeLen, 0.18, D + 1.24, sx * (hw * 0.5 + 0.14), EAVE_Y + RIDGE_H * 0.5 - 0.05, 0, roofMat);
        roofPlane.rotation.z = -sx * slopeAng;
        for (const sz of [1, -1]) {
            const rake = addBox(slopeLen + 0.08, 0.22, 0.12, sx * (hw * 0.5 + 0.14), EAVE_Y + RIDGE_H * 0.5 - 0.06, sz * (hd + 0.6), trimMat);
            rake.rotation.z = -sx * slopeAng;
        }
    }
    addBox(0.28, 0.22, D + 1.34, 0, EAVE_Y + RIDGE_H + 0.08, 0, roofMat);
    addBox(0.14, 0.46, 0.14, 0, EAVE_Y + RIDGE_H + 0.26, hd + 0.6, trimMat, root, false, false);

    const chX = -hw * 0.3;
    const chZ = -1.2;
    addBox(0.92, 2.9, 0.92, chX, EAVE_Y + RIDGE_H * 0.72, chZ, brickMat);
    addBox(1.06, 0.16, 1.06, chX, EAVE_Y + RIDGE_H * 0.72 + 1.46, chZ, brickMat);
    addBox(1.12, 0.12, 1.12, chX, EAVE_Y + RIDGE_H * 0.72 + 1.58, chZ, foundationMat);
    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.42, 10), brickMat);
    flue.position.set(chX, EAVE_Y + RIDGE_H * 0.72 + 1.82, chZ);
    flue.castShadow = true;
    flue.receiveShadow = true;
    root.add(flue);

    // =========================================================================
    // 4. INTERIOR PARTITION WALLS & 6 OPENABLE SWINGING DOORS!
    // =========================================================================
    addSwingingDoor(DOOR_X, F1_Y, hd, 1.18, 2.24, 'Z', -1, true, `${shortName} Front Door`);
    addSwingingDoor(DOOR_X, F1_Y, -hd, 1.18, 2.24, 'Z', 1, true, `${shortName} Back Door`);
    const talisman = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), foundationMat);
    talisman.scale.set(0.85, 1.25, 0.35);
    talisman.position.set(DOOR_X + 0.9, F1_Y + 1.68, hd - 0.2);
    talisman.castShadow = true;
    talisman.receiveShadow = true;
    root.add(talisman);

    // --- GROUND FLOOR INTERIOR PARTITIONS ---
    // 1. Hallway <-> Living Room & Kitchen divider along X = DIV_X (-0.2)
    addInteriorPartition(DIV_X, 3.15, DIV_X, hd - 0.14, F1_Y, f1H);
    addInteriorPartition(DIV_X, -1.95, DIV_X, 1.05, F1_Y, f1H);
    addInteriorPartition(DIV_X, -hd + 0.14, DIV_X, -3.25, F1_Y, f1H);
    addBox(0.16, f1H - 2.38, 2.1, DIV_X, F1_Y + 2.38 + (f1H - 2.38) * 0.5, 2.1, intWallMat);
    addBox(0.16, f1H - 2.18, 1.3, DIV_X, F1_Y + 2.18 + (f1H - 2.18) * 0.5, -2.6, intWallMat);

    // 2. Living Room <-> Kitchen divider wall along Z = -0.35 (open doorway x: 1.2 to 2.6)
    addInteriorPartition(DIV_X, -0.35, 1.2, -0.35, F1_Y, f1H);
    addInteriorPartition(2.6, -0.35, hw - 0.14, -0.35, F1_Y, f1H);
    addBox(1.4, f1H - 2.32, 0.16, 1.9, F1_Y + 2.32 + (f1H - 2.32) * 0.5, -0.35, intWallMat);

    // 3. Private 90s Home Office / Study enclosure (Rear-Left behind stairs: x < -2.6, z < -2.45)
    // Cap Study front wall maxY at F2_Y - 0.9 so climbing off the top of the stairs at z = -2.35 passes smoothly over it!
    addInteriorPartition(-hw + 0.14, -2.45, -2.6, -2.45, F1_Y, f1H, { maxY: baseY + F2_Y - 0.9 });
    addInteriorPartition(-2.6, -hd + 0.14, -2.6, -4.45, F1_Y, f1H);
    addInteriorPartition(-2.6, -3.25, -2.6, -2.45, F1_Y, f1H);
    addBox(0.16, f1H - 2.18, 1.2, -2.6, F1_Y + 2.18 + (f1H - 2.18) * 0.5, -3.85, intWallMat);
    addSwingingDoor(-2.6, F1_Y, -3.85, 1.12, 2.16, 'X', 1, false, `${shortName} Study Door`);

    // --- SECOND FLOOR INTERIOR PARTITIONS & BEDROOM/BATHROOM DOORS ---
    addInteriorPartition(DIV_X, -hd + 0.14, DIV_X, -2.85, F2_Y, f2H);
    addInteriorPartition(DIV_X, -1.65, DIV_X, 0.85, F2_Y, f2H);
    addInteriorPartition(DIV_X, 2.05, DIV_X, hd - 0.14, F2_Y, f2H);
    addBox(0.16, f2H - 2.16, 1.2, DIV_X, F2_Y + 2.16 + (f2H - 2.16) * 0.5, -2.25, intWallMat);
    addBox(0.16, f2H - 2.16, 1.2, DIV_X, F2_Y + 2.16 + (f2H - 2.16) * 0.5, 1.45, intWallMat);
    addSwingingDoor(DIV_X, F2_Y, 1.45, 1.12, 2.14, 'X', 1, false, `${shortName} Master Bedroom Door`);
    addSwingingDoor(DIV_X, F2_Y, -2.25, 1.12, 2.14, 'X', 1, false, `${shortName} Kids Bedroom Door`);

    // Master Bedroom <-> Kids Bedroom divider wall along Z = -0.2
    addInteriorPartition(DIV_X, -0.2, hw - 0.14, -0.2, F2_Y, f2H);

    // Upstairs Full Bathroom enclosure (Front-Left: x: [-hw, -2.35], z: [+2.65, +hd])
    addInteriorPartition(-hw + 0.14, 2.65, -2.35, 2.65, F2_Y, f2H);
    addInteriorPartition(-2.35, 2.65, -2.35, 3.15, F2_Y, f2H);
    addInteriorPartition(-2.35, 4.35, -2.35, hd - 0.14, F2_Y, f2H);
    addBox(0.16, f2H - 2.16, 1.2, -2.35, F2_Y + 2.16 + (f2H - 2.16) * 0.5, 3.75, intWallMat);
    addSwingingDoor(-2.35, F2_Y, 3.75, 1.1, 2.14, 'X', -1, false, `${shortName} Bathroom Door`);

    // =========================================================================
    // 5. WALKABLE WOODEN STAIRCASE (Ground Floor -> 2nd Floor)
    // =========================================================================
    const stairX = -hw + 1.06;
    const stairW = 1.66;
    const stairZStart = 2.55;
    const stairZEnd = -2.35;
    const stepCount = 14;
    const rise = (F2_Y - F1_Y) / stepCount;
    const run = (stairZStart - stairZEnd) / stepCount;

    for (let i = 0; i < stepCount; i++) {
        const sy = F1_Y + (i + 0.5) * rise;
        const sz = stairZStart - (i + 0.5) * run;
        addBox(stairW, rise, run + 0.04, stairX, sy, sz, oakWoodMat);
    }

    const railRun = stairZStart - stairZEnd;
    const railRise = F2_Y - F1_Y;
    const railLen = Math.hypot(railRun, railRise);
    const rail = addBox(0.08, 0.08, railLen, STAIR_X_MAX - 0.02, F1_Y + railRise * 0.5 + 0.92, (stairZStart + stairZEnd) * 0.5, darkWoodMat);
    rail.rotation.x = Math.atan2(railRise, railRun);
    addBox(0.12, 1.12, 0.12, STAIR_X_MAX - 0.02, F1_Y + 0.56, stairZStart, darkWoodMat);

    // Ground-floor stair side stringer collider (keeps hallway walkers from clipping sideways under middle of stairs,
    // while keeping the stair entry mouth at z ∈ [+1.35, +2.70] completely open!)
    addLocalCollider(STAIR_X_MAX + 0.04, -0.5, 0.1, 1.85, {
        minY: baseY - 0.2,
        maxY: baseY + F2_Y - 0.35,
    });

    // 2nd Floor Stairwell Balustrade Guardrail (narrowed to 0.10m so stair exit is > 0.92m clear all the way up!)
    addBox(0.08, 0.07, railRun + 0.16, STAIR_X_MAX + 0.08, F2_Y + 0.94, (stairZStart + stairZEnd) * 0.5, darkWoodMat);
    for (let bz = stairZEnd; bz <= stairZStart; bz += 0.36) {
        addBox(0.04, 0.9, 0.04, STAIR_X_MAX + 0.08, F2_Y + 0.45, bz, trimMat, root, false, false);
    }
    addLocalCollider(STAIR_X_MAX + 0.08, (stairZStart + stairZEnd) * 0.5, 0.1, railRun * 0.5, {
        minY: baseY + F2_Y - 0.25,
        maxY: baseY + EAVE_Y,
    });

    // =========================================================================
    // 6. RICH 1990s / 2000s GROUND FLOOR FURNISHINGS & CEILING LIGHTS
    // =========================================================================
    addCeilingFixture(DOOR_X, F2_Y - 0.2, 1.8);
    addCeilingFixture(2.5, F2_Y - 0.2, 2.6);
    addCeilingFixture(2.2, F2_Y - 0.2, -2.5);
    addCeilingFixture(-3.9, F2_Y - 0.2, -3.9);

    // Entry Hallway
    addBox(1.15, 0.02, 4.4, DOOR_X, F1_Y + 0.015, 1.2, rugMat, root, false, true);
    addBox(0.42, 0.78, 1.25, DIV_X - 0.34, F1_Y + 0.39, 3.8, oakWoodMat);
    addLocalCollider(DIV_X - 0.34, 3.8, 0.24, 0.64, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.2 });
    addBox(0.22, 0.1, 0.24, DIV_X - 0.34, F1_Y + 0.83, 3.9, weatheredWhiteMat, root, true, true);
    addBox(0.07, 0.06, 0.28, DIV_X - 0.34, F1_Y + 0.9, 3.9, weatheredWhiteMat, root, true, true);
    const coatPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.75, 8), darkWoodMat);
    coatPole.position.set(-2.95, F1_Y + 0.88, hd - 0.65);
    coatPole.castShadow = true;
    coatPole.receiveShadow = true;
    root.add(coatPole);
    addBox(0.42, 0.06, 0.42, -2.95, F1_Y + 0.03, hd - 0.65, darkWoodMat, root, false, false);

    // Living Room (Front-Right)
    const lrX = 2.55;
    const lrZ = 2.65;
    addBox(3.4, 0.02, 2.8, lrX, F1_Y + 0.015, lrZ, rugMat, root, false, true);
    addBox(0.92, 0.44, 2.3, 1.0, F1_Y + 0.22, lrZ, sofaMat);
    addBox(0.26, 0.86, 2.3, 0.68, F1_Y + 0.43, lrZ, sofaMat);
    addBox(0.92, 0.62, 0.22, 1.0, F1_Y + 0.31, lrZ - 1.06, sofaMat);
    addBox(0.92, 0.62, 0.22, 1.0, F1_Y + 0.31, lrZ + 1.06, sofaMat);
    addLocalCollider(1.0, lrZ, 0.52, 1.18, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.4 });

    // Living Room Armchair + collider
    addBox(0.92, 0.44, 0.88, 2.45, F1_Y + 0.22, hd - 1.15, sofaMat);
    addBox(0.92, 0.84, 0.24, 2.45, F1_Y + 0.42, hd - 0.82, sofaMat);
    addLocalCollider(2.45, hd - 1.15, 0.48, 0.46, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.4 });

    // Coffee Table + Magazine + TV Remote + standable surfTopY collider
    addBox(0.75, 0.08, 1.35, 2.38, F1_Y + 0.44, lrZ, oakWoodMat);
    addLocalCollider(2.38, lrZ, 0.4, 0.68, { minY: baseY - 0.2, surfTopY: baseY + F1_Y + 0.48 });
    for (const [tx, tz] of [[-0.32, -0.58], [0.32, -0.58], [-0.32, 0.58], [0.32, 0.58]]) {
        addBox(0.06, 0.42, 0.06, 2.38 + tx, F1_Y + 0.21, lrZ + tz, oakWoodMat, root, false, false);
    }
    addBox(0.22, 0.02, 0.28, 2.32, F1_Y + 0.49, lrZ + 0.2, trimMat, root, false, false);
    addBox(0.06, 0.03, 0.18, 2.45, F1_Y + 0.495, lrZ - 0.25, darkMetalMat, root, false, false);

    // 90s CRT TV Entertainment Center
    addBox(1.85, 0.72, 0.62, 3.65, F1_Y + 0.36, 0.16, darkWoodMat);
    addBox(0.54, 0.1, 0.4, 3.65, F1_Y + 0.52, 0.22, darkMetalMat, root, false, false);
    addBox(0.74, 0.62, 0.54, 3.65, F1_Y + 1.03, 0.16, darkMetalMat);
    addBox(0.6, 0.48, 0.04, 3.65, F1_Y + 1.04, 0.44, darkMetalMat, root, false, false);
    addLocalCollider(3.65, 0.16, 0.96, 0.38, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.8 });

    // Standing Floor Lamp
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.55, 8), brassMat);
    lampPole.position.set(hw - 0.75, F1_Y + 0.78, hd - 0.75);
    lampPole.castShadow = true;
    lampPole.receiveShadow = true;
    root.add(lampPole);
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.32, 12), lampShadeMat);
    lampShade.position.set(hw - 0.75, F1_Y + 1.58, hd - 0.75);
    root.add(lampShade);

    // Eat-In Kitchen & Dining (Rear-Right)
    const kitX = (0.6 + hw - 0.25) * 0.5;
    const kitW = hw - 0.85;
    addBox(kitW, 0.88, 0.68, kitX, F1_Y + 0.44, -hd + 0.5, oakWoodMat);
    addBox(kitW + 0.04, 0.06, 0.72, kitX, F1_Y + 0.91, -hd + 0.5, weatheredWhiteMat);
    addBox(0.76, 0.04, 0.48, 2.4, F1_Y + 0.94, -hd + 0.5, chromeMat, root, false, false);
    addBox(0.05, 0.28, 0.05, 2.4, F1_Y + 1.08, -hd + 0.28, chromeMat, root, false, false);
    addBox(1.25, 0.78, 0.38, 1.08, F1_Y + 1.98, -hd + 0.36, oakWoodMat);
    addBox(1.15, 0.78, 0.38, hw - 0.88, F1_Y + 1.98, -hd + 0.36, oakWoodMat);

    // Fridge + Stove + Microwave + colliders
    addBox(0.84, 1.88, 0.8, hw - 0.62, F1_Y + 0.94, -hd + 1.55, applianceWhiteMat);
    addBox(0.04, 0.42, 0.04, hw - 1.05, F1_Y + 1.52, -hd + 1.28, chromeMat, root, false, false);
    addBox(0.04, 0.58, 0.04, hw - 1.05, F1_Y + 0.88, -hd + 1.28, chromeMat, root, false, false);
    addBox(0.76, 0.9, 0.82, hw - 0.58, F1_Y + 0.45, -1.25, applianceWhiteMat);
    addBox(0.04, 0.46, 0.62, hw - 0.97, F1_Y + 0.44, -1.25, darkMetalMat, root, false, false);
    for (const [bx, bz] of [[-0.16, -0.18], [0.16, -0.18], [-0.16, 0.18], [0.16, 0.18]]) {
        const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 10), darkMetalMat);
        burner.position.set(hw - 0.58 + bx, F1_Y + 0.92, -1.25 + bz);
        burner.castShadow = true;
        burner.receiveShadow = true;
        root.add(burner);
    }
    addBox(0.52, 0.32, 0.38, 1.05, F1_Y + 1.1, -hd + 0.5, applianceWhiteMat);
    addBox(0.32, 0.2, 0.03, 0.98, F1_Y + 1.1, -hd + 0.7, darkMetalMat, root, false, false);
    addLocalCollider(kitX, -hd + 0.5, kitW * 0.5, 0.42, { minY: baseY - 0.2, maxY: baseY + F1_Y + 2.0 });
    addLocalCollider(hw - 0.6, -hd + 1.55, 0.48, 0.48, { minY: baseY - 0.2, maxY: baseY + F1_Y + 2.0 });
    addLocalCollider(hw - 0.58, -1.25, 0.42, 0.44, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.8 });

    // Dining Table + 4 Chairs (Jump-standable surfTopY + Sittable interaction!)
    const dinX = 1.85;
    const dinZ = -2.65;
    addBox(1.5, 0.08, 1.02, dinX, F1_Y + 0.76, dinZ, lightOakMat);
    addLocalCollider(dinX, dinZ, 0.76, 0.52, { minY: baseY - 0.2, surfTopY: baseY + F1_Y + 0.8 });
    const dinSeatW = toWorld(dinX, F1_Y + 1.32, dinZ);
    const dinExitW = toWorld(dinX - 1.15, F1_Y, dinZ);
    const dinSeat = {
        id: `${lm.id}_dining_table_seat`,
        label: 'Dining Table',
        eyePos: dinSeatW,
        exitPos: dinExitW,
        forwardYaw: rotY,
    };
    doors.push({
        id: `${lm.id}_sit_dining`,
        label: 'Dining Table',
        isVehicleSeat: true,
        isOpen: false,
        chime: false,
        worldPos: toWorld(dinX, F1_Y + 0.85, dinZ),
        getPromptText(ctrl) {
            return ctrl?.seatedVehicle?.currentSeat === dinSeat ? 'Stand Up from Table' : 'Sit on Dining Table';
        },
        toggle(ctrlArg) {
            const ctrl = ctrlArg || window.__FROM_WORLD__?.controller;
            if (!ctrl?.enterSeat) return false;
            if (ctrl.seatedVehicle?.currentSeat === dinSeat) {
                ctrl.exitSeat();
                return false;
            }
            ctrl.enterSeat({ seats: [dinSeat], seatIndex: 0, currentSeat: dinSeat });
            return true;
        },
        update() {},
    });
    for (const [tx, tz] of [[-0.65, -0.42], [0.65, -0.42], [-0.65, 0.42], [0.65, 0.42]]) {
        addBox(0.07, 0.74, 0.07, dinX + tx, F1_Y + 0.37, dinZ + tz, lightOakMat, root, false, false);
    }
    for (const [cx, cz, ry] of [
        [dinX - 0.4, dinZ - 0.72, 0],
        [dinX + 0.4, dinZ - 0.72, 0],
        [dinX - 0.4, dinZ + 0.72, Math.PI],
        [dinX + 0.4, dinZ + 0.72, Math.PI],
    ]) {
        const ch = new THREE.Group();
        ch.position.set(cx, F1_Y, cz);
        ch.rotation.y = ry;
        addBox(0.44, 0.06, 0.44, 0, 0.44, 0, lightOakMat, ch, false, true);
        addBox(0.44, 0.48, 0.06, 0, 0.7, -0.19, lightOakMat, ch, false, false);
        addBox(0.05, 0.44, 0.05, -0.18, 0.22, -0.18, lightOakMat, ch, false, false);
        addBox(0.05, 0.44, 0.05, 0.18, 0.22, -0.18, lightOakMat, ch, false, false);
        addBox(0.05, 0.44, 0.05, -0.18, 0.22, 0.18, lightOakMat, ch, false, false);
        addBox(0.05, 0.44, 0.05, 0.18, 0.22, 0.18, lightOakMat, ch, false, false);
        root.add(ch);
    }
    addLocalCollider(dinX, dinZ, 0.84, 0.74, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.5 });

    // Private 90s Home Office / Study (Rear-Left)
    const deskX = -hw + 0.72;
    const deskZ = -hd + 1.35;
    addBox(0.74, 0.74, 1.45, deskX, F1_Y + 0.37, deskZ, oakWoodMat);
    addBox(0.38, 0.36, 0.38, deskX - 0.04, F1_Y + 0.94, deskZ, weatheredWhiteMat);
    addBox(0.03, 0.26, 0.3, deskX + 0.16, F1_Y + 0.95, deskZ, darkMetalMat, root, false, false);
    addBox(0.18, 0.03, 0.44, deskX + 0.22, F1_Y + 0.76, deskZ, weatheredWhiteMat, root, true, true);
    addBox(0.38, 0.42, 0.2, deskX, F1_Y + 0.96, deskZ - 0.48, weatheredWhiteMat);
    addLocalCollider(deskX, deskZ, 0.46, 0.78, { minY: baseY - 0.2, maxY: baseY + F1_Y + 1.6 });

    // =========================================================================
    // 7. RICH 2ND FLOOR FURNISHINGS & CEILING LIGHTS
    // =========================================================================
    addCeilingFixture(2.5, EAVE_Y - 0.08, 2.6);
    addCeilingFixture(2.5, EAVE_Y - 0.08, -2.8);
    addCeilingFixture(-3.8, EAVE_Y - 0.08, 4.1);
    addCeilingFixture(-1.4, EAVE_Y - 0.08, 0.5);

    // Master Bedroom (Front-Right)
    const mbX = hw - 1.6;
    const mbZ = 2.65;
    addBox(2.2, 0.02, 2.4, mbX - 0.3, F2_Y + 0.015, mbZ, rugMat, root, false, true);
    addBox(2.15, 0.52, 1.78, mbX, F2_Y + 0.26, mbZ, bedMasterMat);
    addBox(0.14, 1.18, 1.84, hw - 0.46, F2_Y + 0.59, mbZ, darkWoodMat);
    addBox(0.42, 0.18, 0.68, hw - 0.82, F2_Y + 0.6, mbZ - 0.44, applianceWhiteMat, root, false, false);
    addBox(0.42, 0.18, 0.68, hw - 0.82, F2_Y + 0.6, mbZ + 0.44, applianceWhiteMat, root, false, false);
    addLocalCollider(mbX, mbZ, 1.1, 0.92, { minY: baseY + F2_Y - 0.3, surfTopY: baseY + F2_Y + 0.56 });

    for (const nz of [mbZ - 1.25, mbZ + 1.25]) {
        addBox(0.48, 0.58, 0.48, hw - 0.64, F2_Y + 0.29, nz, darkWoodMat);
        const bl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.22, 10), lampShadeMat);
        bl.position.set(hw - 0.64, F2_Y + 0.76, nz);
        root.add(bl);
    }
    addBox(0.54, 1.05, 1.45, DIV_X + 0.42, F2_Y + 0.525, 3.65, oakWoodMat);
    addBox(0.05, 0.85, 1.1, DIV_X + 0.14, F2_Y + 1.55, 3.65, mirrorMat, root, false, false);
    addLocalCollider(DIV_X + 0.42, 3.65, 0.3, 0.74, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });

    // 90s Kids / Teen Bedroom (Rear-Right)
    const kbX = hw - 1.4;
    const kbZ = -2.85;
    addBox(1.98, 0.48, 1.15, kbX, F2_Y + 0.24, kbZ, bedKidsMat);
    addBox(0.12, 0.95, 1.2, hw - 0.42, F2_Y + 0.48, kbZ, lightOakMat);
    addBox(0.38, 0.16, 0.65, hw - 0.76, F2_Y + 0.55, kbZ, applianceWhiteMat, root, false, false);
    addLocalCollider(kbX, kbZ, 1.0, 0.6, { minY: baseY + F2_Y - 0.3, surfTopY: baseY + F2_Y + 0.52 });
    addBox(1.25, 0.72, 0.62, 1.65, F2_Y + 0.36, -hd + 0.58, lightOakMat);
    addBox(0.44, 0.22, 0.18, 1.65, F2_Y + 0.83, -hd + 0.55, darkMetalMat, root, false, false);
    addBox(0.42, 1.55, 0.95, DIV_X + 0.36, F2_Y + 0.78, -4.1, lightOakMat);
    addLocalCollider(1.65, -hd + 0.58, 0.64, 0.34, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });
    addLocalCollider(DIV_X + 0.36, -4.1, 0.24, 0.5, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });

    // Full Bathroom (Front-Left)
    addBox(0.82, 0.56, 1.75, -hw + 0.62, F2_Y + 0.28, hd - 1.2, porcelainMat);
    addBox(0.64, 0.44, 1.55, -hw + 0.62, F2_Y + 0.36, hd - 1.2, bathFloorMat, root, false, false);
    const sRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.75, 8), chromeMat);
    sRod.rotation.x = Math.PI * 0.5;
    sRod.position.set(-hw + 1.02, F2_Y + 2.15, hd - 1.2);
    sRod.castShadow = true;
    sRod.receiveShadow = true;
    root.add(sRod);
    addBox(0.88, 0.82, 0.54, -3.15, F2_Y + 0.41, hd - 0.46, weatheredWhiteMat);
    addBox(0.76, 0.68, 0.06, -3.15, F2_Y + 1.48, hd - 0.22, mirrorMat, root, false, false);
    addBox(0.44, 0.42, 0.64, -3.55, F2_Y + 0.21, 3.15, porcelainMat);
    addBox(0.42, 0.46, 0.22, -3.55, F2_Y + 0.62, 2.9, porcelainMat);
    addLocalCollider(-hw + 0.62, hd - 1.2, 0.48, 0.92, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });
    addLocalCollider(-3.15, hd - 0.46, 0.46, 0.3, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });
    addLocalCollider(-3.55, 3.15, 0.26, 0.36, { minY: baseY + F2_Y - 0.3, maxY: baseY + EAVE_Y });

    // =========================================================================
    // 8. WARM INTERIOR LIGHTS (Active at Dusk / Night when player is nearby)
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
    // 9. WALKABLE FLOOR ZONES (Early-Exit Bounds + Clean Staircase & 2nd Floor)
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

            // 1. Ground Floor interior
            if (Math.abs(lx) <= hw - 0.08 && Math.abs(lz) <= hd - 0.08) {
                heights.push(baseY + F1_Y);
            }

            // 2. Front Porch Deck
            if (Math.abs(lx) <= hw + 0.2 && lz >= hd - 0.1 && lz <= hd + PORCH_D + 0.15) {
                heights.push(baseY + F1_Y);
            }

            // 3. Front Porch Steps ramp
            if (Math.abs(lx - DOOR_X) <= 1.0 && lz > hd + PORCH_D && lz <= hd + PORCH_D + 1.35) {
                const t = 1 - (lz - (hd + PORCH_D)) / 1.35;
                heights.push(baseY + Math.max(0, Math.min(1, t)) * F1_Y);
            }

            // 4. Back Stoop & Steps ramp
            if (Math.abs(lx - DOOR_X) <= 1.05 && lz < -hd + 0.1 && lz >= -hd - 1.75) {
                const t = 1 - Math.max(0, -hd - 0.9 - lz) / 0.85;
                heights.push(baseY + Math.max(0, Math.min(1, t)) * F1_Y);
            }

            // 5. Walkable Interior Staircase (generous +/-0.35 Z ramp mouth for seamless entry & top exit)
            if (lx >= -hw + 0.05 && lx <= STAIR_X_MAX + 0.18 && lz >= stairZEnd - 0.35 && lz <= stairZStart + 0.35) {
                const t = Math.max(0, Math.min(1, (stairZStart - lz) / (stairZStart - stairZEnd)));
                heights.push(baseY + F1_Y + t * (F2_Y - F1_Y));
            }

            // 6. Second Floor (excluding stairwell opening)
            if (Math.abs(lx) <= hw - 0.08 && Math.abs(lz) <= hd - 0.08) {
                const inStairHole = lx < STAIR_X_MAX - 0.02 && lz > stairZEnd + 0.04 && lz < stairZStart - 0.06;
                if (!inStairHole) {
                    heights.push(baseY + F2_Y);
                }
            }

            // 7. Walkable Pitched Gable Roof (prevents falling through house roof!)
            if (Math.abs(lx) <= hw + 0.35 && Math.abs(lz) <= hd + 0.35) {
                const roofSlope = Math.max(0, 1 - Math.abs(lx) / (hw + 0.35)) * RIDGE_H;
                heights.push(baseY + EAVE_Y + roofSlope);
            }

            return heights.length > 0 ? heights : null;
        },
    });

    // Batch all static geometry inside this house for crisp 60 FPS!
    batchStaticGroup(root);
    root.userData.dynamic = true;

    let hasActiveAnim = false;

    return {
        root,
        colliders,
        doors,
        floorZones,
        warmLightAnchor: new THREE.Vector3(lm.x, baseY + 3.2, lm.z),
        update(dt, timeMode, camPos) {
            const dx = camPos ? camPos.x - lm.x : 0;
            const dz = camPos ? camPos.z - lm.z : 0;
            const dSq = dx * dx + dz * dz;

            // Distance-cull dynamic interior curtains & interior doors when > 30m away!
            interiorDynamicGroup.visible = dSq < 30 * 30;

            if (dSq < 32 * 32 || hasActiveAnim) {
                let anyMoved = false;
                for (let i = 0; i < dynamicUpdaters.length; i++) {
                    if (dynamicUpdaters[i](dt)) anyMoved = true;
                }
                hasActiveAnim = anyMoved;
            }

            // Keep all house lights ALWAYS ON at Night & Dusk (GPU cost stays flat via unified light pool!)
            const isNight = timeMode === 'night';
            const isDusk = timeMode === 'dusk';
            const lit = isNight || isDusk;
            const targetI = isNight ? 11.5 : isDusk ? 5.5 : 0;
            for (let i = 0; i < interiorLights.length; i++) {
                interiorLights[i].visible = lit;
                interiorLights[i].intensity = targetI;
            }
            intWallMat.emissiveIntensity = isNight ? 0.68 : isDusk ? 0.28 : 0.0;
            ceilingMat.emissiveIntensity = isNight ? 0.72 : isDusk ? 0.28 : 0.0;
            lampShadeMat.emissiveIntensity = isNight ? 2.5 : isDusk ? 1.45 : 0.26;
            glassMat.emissiveIntensity = isNight ? 0.42 : isDusk ? 0.16 : 0.0;
        },
    };
}
