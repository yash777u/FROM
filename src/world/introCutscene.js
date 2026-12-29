import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';
import { buildSedan } from './vehicles.js';
import { PlayerCharacter } from './playerCharacter.js';

/**
 * Hands-Free Cinematic Opening Cutscene ("The Fallen Tree -> Welcome to Fromville"):
 * Uses the exact same sculpted blue Crown Victoria Sedan (`vehicles_kit.glb`) WITH the
 * articulated `PlayerCharacter` inside driving down a detailed Route 45 pine corridor:
 * 1. Drives smoothly down the forest highway with glowing headlights & spinning detailed wheels
 * 2. Brakes sharply (headlights & red brake lights illuminating) before the detailed Fallen Tree
 * 3. Turns the front wheels & steering wheel to turn around in the opposite direction
 * 4. Sweeps dramatically into Town with "WELCOME TO FROMVILLE" title reveal, then hands control to player.
 */
export class ArrivalCutscene {
  constructor(scene, camera, controller, onComplete) {
    this.scene = scene;
    this.camera = camera;
    this.controller = controller;
    this.onComplete = onComplete;

    this.active = false;
    this.elapsed = 0;
    this.duration = 14.0;
    this._savedFogDensity = null;

    this.group = new THREE.Group();
    this.group.name = 'ArrivalIntroCutscene';
    this.group.visible = false;
    this.scene.add(this.group);

    this._buildCutsceneActors();
    this._bindSkipButton();
  }

  _buildDetailedPine(trunkGeo, trunkMat, tierGeos, leafMats, seed) {
    const tree = new THREE.Group();
    const scale = 0.88 + ((seed * 17) % 10) * 0.048;
    tree.scale.set(scale, scale * (0.94 + ((seed * 7) % 10) * 0.025), scale);

    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 3.2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const lMat = leafMats[seed % leafMats.length];
    const heights = [4.9, 7.1, 9.2, 11.1];
    for (let i = 0; i < tierGeos.length; i++) {
      const bough = new THREE.Mesh(tierGeos[i], lMat);
      bough.position.y = heights[i];
      bough.rotation.y = (seed * 1.3 + i * 0.85) % (Math.PI * 2);
      bough.castShadow = i < 2;
      bough.receiveShadow = true;
      tree.add(bough);
    }
    return tree;
  }

  _buildHighwaySign(x, z, y) {
    const signGroup = new THREE.Group();
    signGroup.position.set(x, y, z);
    // Face approaching traffic (-Z toward +Z camera in Act 1!)
    signGroup.rotation.y = Math.PI + 0.14;

    const postMat = new THREE.MeshStandardMaterial({ color: 0x453a30, roughness: 0.92 });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.75, 0.11), postMat);
    post.position.y = 1.37;
    post.castShadow = true;
    signGroup.add(post);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#b98d2d';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#181816';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 172);
    ctx.fillStyle = '#181816';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ROUTE 45', 128, 82);
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('SLOW', 128, 138);
    ctx.fillStyle = 'rgba(30, 26, 20, 0.22)';
    ctx.fillRect(0, 0, 256, 24);
    ctx.fillRect(0, 160, 256, 32);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.78, 0.05),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0.04 })
    );
    plate.position.set(0, 2.42, 0.06);
    plate.castShadow = true;
    signGroup.add(plate);
    return signGroup;
  }

  _buildCutsceneActors() {
    // Shared exact road surface sampler so the slab, shoulders, stripes, AND car tires
    // stay 100% locked on the highway surface with zero sinking, floating, or slope clipping!
    const segLen = 6;
    const roadStartZ = -312;
    const roadEndZ = -234;
    this._sampleRoadY = (z) => {
      const clampedZ = Math.max(roadStartZ, Math.min(roadEndZ, z));
      const idx = Math.floor((clampedZ - roadStartZ) / segLen);
      const z0 = roadStartZ + idx * segLen;
      const z1 = z0 + segLen;
      const t = Math.max(0, Math.min(1, (clampedZ - z0) / segLen));
      const y0 = getTerrainHeight(-108, z0) + 0.25;
      const y1 = getTerrainHeight(-108, z1) + 0.25;
      return y0 + (y1 - y0) * t;
    };

    // 0. Detailed Asphalt Forest Highway w/ Gravel Shoulders, Stripes & Reflective Guard Posts
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x252a2e,
      roughness: 0.84,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const shoulderMat = new THREE.MeshStandardMaterial({
      color: 0x4b4439,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: 0,
      polygonOffsetUnits: -1,
    });
    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xe2b13c,
      roughness: 0.62,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xd8dde2,
      roughness: 0.68,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3f3327, roughness: 0.92 });
    const reflectorMat = new THREE.MeshStandardMaterial({
      color: 0xffd27a,
      emissive: 0xff9b28,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    });

    const slabGeo = new THREE.BoxGeometry(9.6, 0.18, segLen + 0.65);
    const shoulderGeo = new THREE.BoxGeometry(2.2, 0.15, segLen + 0.65);
    const yLineGeo = new THREE.BoxGeometry(0.11, 0.015, segLen + 0.25);
    const wLineGeo = new THREE.BoxGeometry(0.12, 0.015, segLen + 0.25);
    const guardPostGeo = new THREE.BoxGeometry(0.14, 0.92, 0.14);
    const reflectorGeo = new THREE.BoxGeometry(0.08, 0.14, 0.04);

    for (let z = roadStartZ; z < roadEndZ; z += segLen) {
      const y0 = getTerrainHeight(-108, z);
      const y1 = getTerrainHeight(-108, z + segLen);
      const topMidY = (y0 + y1) * 0.5 + 0.25;
      const centerMidY = topMidY - 0.09;
      const slope = Math.atan2(y1 - y0, segLen);
      const midZ = z + segLen * 0.5;

      const slab = new THREE.Mesh(slabGeo, roadMat);
      slab.position.set(-108, centerMidY, midZ);
      slab.rotation.x = -slope;
      slab.receiveShadow = true;
      this.group.add(slab);

      for (const side of [-1, 1]) {
        const sh = new THREE.Mesh(shoulderGeo, shoulderMat);
        sh.position.set(-108 + side * 5.8, centerMidY - 0.025, midZ);
        sh.rotation.x = -slope;
        sh.receiveShadow = true;
        this.group.add(sh);

        // Wooden roadside delineator posts with glowing amber reflectors every 6m
        const gp = new THREE.Mesh(guardPostGeo, postMat);
        gp.position.set(-108 + side * 6.05, topMidY + 0.36, z + 0.5);
        gp.castShadow = true;
        this.group.add(gp);

        const rf = new THREE.Mesh(reflectorGeo, reflectorMat);
        rf.position.set(-108 + side * 5.96, topMidY + 0.68, z + 0.5);
        this.group.add(rf);
      }

      for (const ox of [-0.16, 0.16]) {
        const yLine = new THREE.Mesh(yLineGeo, yellowMat);
        yLine.position.set(-108 + ox, topMidY + 0.008, midZ);
        yLine.rotation.x = -slope;
        this.group.add(yLine);
      }
      for (const ox of [-4.2, 4.2]) {
        const wLine = new THREE.Mesh(wLineGeo, whiteMat);
        wLine.position.set(-108 + ox, topMidY + 0.008, midZ);
        wLine.rotation.x = -slope;
        this.group.add(wLine);
      }
    }

    // Weathered Route 45 Highway Sign on right shoulder before the Fallen Tree
    this.group.add(this._buildHighwaySign(-102.2, -264, this._sampleRoadY(-264) - 0.05));

    // 1. Dense Multi-Tiered Nova Scotia Evergreen Forest Corridor (lifted natural pine greens so shadow sides stay rich!)
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x4b3829, roughness: 0.96 });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: 0x2a4b35, roughness: 0.92 }),
      new THREE.MeshStandardMaterial({ color: 0x33573d, roughness: 0.94 }),
      new THREE.MeshStandardMaterial({ color: 0x243f2d, roughness: 0.95 }),
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 6.4, 7);
    const tierGeos = [
      new THREE.ConeGeometry(2.85, 4.4, 8),
      new THREE.ConeGeometry(2.3, 4.2, 8),
      new THREE.ConeGeometry(1.72, 3.8, 7),
      new THREE.ConeGeometry(1.12, 3.4, 7),
    ];

    const corridorGroup = new THREE.Group();
    let seed = 1;
    for (let z = -310; z <= -238; z += 5.4) {
      for (const side of [-1, 1]) {
        for (let row = 0; row < 3; row++) {
          seed++;
          const jitterX = ((seed * 31) % 10) * 0.19;
          const jitterZ = ((seed * 19) % 10) * 0.24 - 1.2;
          const tx = -108 + side * (7.9 + row * 4.5 + jitterX);
          const tz = z + jitterZ;
          const ty = getTerrainHeight(tx, tz);
          const pine = this._buildDetailedPine(trunkGeo, barkMat, tierGeos, leafMats, seed);
          pine.position.set(tx, ty - 0.15, tz);
          corridorGroup.add(pine);
        }
      }
    }
    this.group.add(corridorGroup);

    // 2. Detailed Massive Fallen Pine Tree blocking Route 45 at (-108, -242)
    const treeY = this._sampleRoadY(-242);
    const fallenGroup = new THREE.Group();
    fallenGroup.position.set(-108, treeY, -242);

    const logMat = new THREE.MeshStandardMaterial({ color: 0x453123, roughness: 0.96 });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x354629, roughness: 0.96 });
    const fallenLog = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.92, 17.5, 12),
      logMat
    );
    fallenLog.rotation.z = Math.PI / 2;
    fallenLog.rotation.y = 0.09;
    fallenLog.position.set(-0.2, 0.62, 0);
    fallenLog.castShadow = true;
    fallenLog.receiveShadow = true;
    fallenGroup.add(fallenLog);

    // Splintered upturned root ball & earth clods on the left shoulder
    const rootBall = new THREE.Group();
    rootBall.position.set(-8.6, 0.9, 0.72);
    const dirtCore = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.45, 1),
      new THREE.MeshStandardMaterial({ color: 0x392b1f, roughness: 0.98 })
    );
    dirtCore.scale.set(0.8, 1.15, 1.25);
    dirtCore.castShadow = true;
    rootBall.add(dirtCore);
    for (let r = 0; r < 8; r++) {
      const root = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.18, 2.3, 6),
        logMat
      );
      const a = (r / 8) * Math.PI * 2;
      root.position.set(-0.35, Math.sin(a) * 0.9, Math.cos(a) * 0.9);
      root.rotation.set(Math.cos(a) * 0.65, 0.2, 1.25 + Math.sin(a) * 0.35);
      root.castShadow = true;
      rootBall.add(root);
    }
    fallenGroup.add(rootBall);

    // Moss patches & jagged snapped branches + evergreen boughs hanging off the fallen trunk
    const mossPatchGeo = new THREE.BoxGeometry(2.2, 0.14, 0.8);
    for (const mx of [-4.2, -0.6, 2.8]) {
      const mp = new THREE.Mesh(mossPatchGeo, mossMat);
      mp.position.set(mx, 1.18, -0.1);
      mp.rotation.y = 0.09;
      fallenGroup.add(mp);
    }
    for (const [bx, bz, ry, rz] of [
      [-4.8, -0.25, 0.3, 0.55],
      [-1.4, 0.38, -0.4, -0.48],
      [1.8, -0.3, 0.25, 0.62],
      [4.5, 0.22, -0.35, -0.52],
    ]) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.17, 3.8, 6), logMat);
      br.position.set(bx, 1.32, bz);
      br.rotation.set(0.45, ry, rz);
      br.castShadow = true;
      fallenGroup.add(br);

      // Angled flat-ish evergreen branch sprigs (not upright traffic cones!)
      const sprig = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 6), leafMats[0]);
      sprig.scale.set(1.15, 0.52, 0.85);
      sprig.position.set(bx + Math.sin(-rz) * 1.15, 1.48, bz + 0.72);
      sprig.rotation.set(1.22, ry, rz * 0.6);
      sprig.castShadow = true;
      fallenGroup.add(sprig);
    }

    // Scattered rocks & bark debris on the asphalt before the trunk
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x55524c, roughness: 0.94 });
    for (const [rx, rz, rs] of [
      [-3.4, -1.8, 0.24], [-1.1, -1.5, 0.18], [1.9, -2.0, 0.28], [3.6, -1.4, 0.2],
      [-2.2, -2.6, 0.15], [0.8, -2.9, 0.16],
    ]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
      rock.position.set(rx, rs * 0.6, rz);
      rock.rotation.set(rx, rz, 0.5);
      rock.receiveShadow = true;
      fallenGroup.add(rock);
    }
    this.group.add(fallenGroup);

    // 3. REAL Sculpted Blue Crown Victoria Sedan (`vehicles_kit.glb`) + Articulated Player Driver Inside!
    this.car = buildSedan({
      name: 'ArrivalCutsceneSedan',
      color: 0x264463,
      roughness: 0.34,
      metalness: 0.44,
    });
    this.car.rotation.order = 'YXZ';
    this.car.userData.dynamic = true;
    this.wheelAssemblies = this.car.userData.wheelAssemblies || [];
    this.lightMats = this.car.userData.lightMats || null;
    if (this.lightMats) {
      this.lightMats.lightsOn = true;
      this.lightMats.headlightMat.emissiveIntensity = 3.4;
      this.lightMats.tailLightMat.emissiveIntensity = 1.4;
      if (this.lightMats.domeMat) this.lightMats.domeMat.emissiveIntensity = 1.35;
      if (this.lightMats.dashMat) this.lightMats.dashMat.emissiveIntensity = 1.15;
    }

    // Attach real PlayerCharacter seated INSIDE the driver's seat gripping the wheel!
    this.driverChar = new PlayerCharacter();
    this.driverChar.root.name = 'CutsceneDriverCharacter';
    this.driverChar.root.traverse((obj) => {
      obj.userData.dynamic = true;
    });
    const driverSeatDef = this.car.userData.seatDefs?.[0] || {
      label: 'Driver Seat',
      eyeLocal: new THREE.Vector3(0.42, 1.3, 0.14),
    };
    this._driverSeatPos = driverSeatDef.eyeLocal.clone();
    this.driverChar.setVisible(true);
    // Parent directly inside the car's sprung chassis so driver moves, pitches, and rolls WITH the car!
    const driverParent = this.car.userData.chassisGroup || this.car;
    driverParent.add(this.driverChar.root);

    // Soft warm interior dome glow so the player character is visibly illuminated through the glass!
    this.cabinLight = new THREE.PointLight(0xffdfb0, 3.6, 4.4, 1.5);
    this.cabinLight.position.set(0.0, 1.42, 0.15);
    driverParent.add(this.cabinLight);

    // Real forward headlight SpotLight illuminating the pine highway & Fallen Tree!
    this.headlightBeam = new THREE.SpotLight(0xfff0d0, 95, 62, Math.PI / 4.8, 0.55, 1.25);
    this.headlightBeam.position.set(0, 0.85, 2.35);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, 0.25, 24);
    this.headlightBeam.target = this.headlightTarget;
    driverParent.add(this.headlightBeam, this.headlightTarget);

    this.group.add(this.car);

    // 4. Flock of 14 Black Crows circling ominous skies above the Fallen Tree
    this.crows = [];
    const crowMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.84 });
    const bodyGeo = new THREE.BoxGeometry(0.16, 0.11, 0.44);
    const wingGeo = new THREE.BoxGeometry(0.46, 0.028, 0.17);
    for (let i = 0; i < 14; i++) {
      const bird = new THREE.Group();
      const b = new THREE.Mesh(bodyGeo, crowMat);
      bird.add(b);
      const lw = new THREE.Mesh(wingGeo, crowMat);
      lw.position.set(-0.25, 0, 0);
      bird.add(lw);
      const rw = new THREE.Mesh(wingGeo, crowMat);
      rw.position.set(0.25, 0, 0);
      bird.add(rw);
      bird.traverse((bn) => {
        bn.userData.dynamic = true;
      });
      this.group.add(bird);
      this.crows.push({
        group: bird,
        lw,
        rw,
        angle: (i / 14) * Math.PI * 2,
        radius: 6 + (i % 5) * 3.4,
        height: treeY + 10.5 + (i % 4) * 2.8,
        speed: 0.55 + (i % 3) * 0.18,
        phase: i * 0.9,
      });
    }
  }

  _bindSkipButton() {
    if (typeof document === 'undefined') return;
    const isTouch =
      (typeof window !== 'undefined' && 'ontouchstart' in window) ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
      (typeof window !== 'undefined' && window.innerWidth <= 920);
    const btn = document.getElementById('btn-skip-intro');
    if (btn) {
      btn.textContent = isTouch ? 'Skip Intro ›' : 'Skip Intro [Space] ›';
      let lastTouch = 0;
      btn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastTouch = performance.now();
          this.finish();
        },
        { passive: false }
      );
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastTouch < 600) return;
        this.finish();
      });
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', (e) => {
        if (!this.active) return;
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
          e.preventDefault();
          this.finish();
        }
      });
    }
  }

  start() {
    this.active = true;
    this.elapsed = 0;
    this.group.visible = true;
    if (this.scene?.fog) {
      this._savedFogDensity = this.scene.fog.density;
      this.scene.fog.density = 0.0022;
    }
    if (this.controller) {
      this.controller.cutsceneActive = true;
    }
    if (typeof document !== 'undefined') {
      document.body?.classList?.add('cutscene-active');
      const ov = document.getElementById('intro-overlay');
      const kicker = document.getElementById('intro-kicker');
      const title = document.getElementById('intro-title');
      const sub = document.getElementById('intro-subtitle');
      if (ov) ov.classList.remove('hidden');
      if (kicker) kicker.textContent = 'ROUTE 45 · PINE FOREST HIGHWAY';
      if (title) title.classList.remove('visible');
      if (sub) sub.textContent = 'A quiet highway deep in the endless woods…';
    }
  }

  finish() {
    if (!this.active) return;
    this.active = false;
    this.group.visible = false;
    if (this.scene?.fog && this._savedFogDensity !== null) {
      this.scene.fog.density = this._savedFogDensity;
      this._savedFogDensity = null;
    }
    if (this.controller) {
      this.controller.cutsceneActive = false;
      this.controller._syncCamera?.(0.016);
    }
    if (typeof document !== 'undefined') {
      document.body?.classList?.remove('cutscene-active');
      document.getElementById('intro-overlay')?.classList.add('hidden');
      document.getElementById('intro-title')?.classList.remove('visible');
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('from_intro_seen', '1');
      }
    } catch {
      // ignore storage errors
    }
    this.onComplete?.();
  }

  _updateCarAndDriver(safeDt, wheelSpinSpeed, steerAmount, braking) {
    // Update detailed spinning wheels & front steering pivots
    for (let i = 0; i < this.wheelAssemblies.length; i++) {
      const wa = this.wheelAssemblies[i];
      if (wa.spinGroup) wa.spinGroup.rotation.x += wheelSpinSpeed * safeDt;
      if (wa.isFront && wa.steerPivot) wa.steerPivot.rotation.y = steerAmount * 0.42;
    }
    // Turn the interior steering wheel mesh & update the seated PlayerCharacter pose!
    if (this.car.userData.steeringWheel) {
      this.car.userData.steeringWheel.rotation.z = steerAmount * 1.25;
    }
    this.driverChar.update(safeDt, {
      x: 0,
      footY: 0,
      z: 0,
      yaw: Math.PI, // Car faces +Z, PlayerCharacter forward is -Z -> PI aligns driver forward!
      pitch: -0.02,
      moveSpeed: 0,
      sprinting: false,
      verticalSpeed: 0,
      seated: true,
      seatLabel: 'Driver Seat',
      seatForwardYaw: Math.PI,
      seatEyePos: this._driverSeatPos,
      steerAngle: steerAmount * 1.25,
      bodyRoll: steerAmount * 0.035,
    });
    if (this.lightMats) {
      this.lightMats.tailLightMat.emissiveIntensity = braking ? 4.4 : 1.4;
      this.lightMats.headlightMat.emissiveIntensity = 3.4;
    }
  }

  update(dt) {
    if (!this.active) return false;
    const safeDt = Math.min(0.05, dt);
    this.elapsed += safeDt;

    // Animate circling black crows overhead at (-108, -242)
    for (let i = 0; i < this.crows.length; i++) {
      const cr = this.crows[i];
      cr.angle += safeDt * cr.speed;
      const cx = -108 + Math.cos(cr.angle) * cr.radius;
      const cz = -242 + Math.sin(cr.angle) * cr.radius;
      cr.group.position.set(cx, cr.height + Math.sin(this.elapsed * 2 + cr.phase) * 0.7, cz);
      cr.group.rotation.y = -cr.angle;
      const flap = Math.sin(this.elapsed * 13 + cr.phase) * 0.55;
      cr.lw.rotation.z = flap;
      cr.rw.rotation.z = -flap;
    }

    const t = this.elapsed;
    const kickerEl = typeof document !== 'undefined' ? document.getElementById('intro-kicker') : null;
    const subEl = typeof document !== 'undefined' ? document.getElementById('intro-subtitle') : null;
    const titleEl = typeof document !== 'undefined' ? document.getElementById('intro-title') : null;

    if (this.scene?.fog) this.scene.fog.density = 0.0022;

    const placeCarOnRoad = (carX, carZ, yaw, brakeDip = 0) => {
      const fwdZ = Math.cos(yaw);
      const wheelBaseHalf = 1.42;
      const frontY = this._sampleRoadY(carZ + fwdZ * wheelBaseHalf);
      const rearY = this._sampleRoadY(carZ - fwdZ * wheelBaseHalf);
      const centerRoadY = Math.max(this._sampleRoadY(carZ), (frontY + rearY) * 0.5);
      const pitch = Math.atan2(frontY - rearY, wheelBaseHalf * 2) - brakeDip;
      this.car.position.set(carX, centerRoadY + 0.018, carZ);
      this.car.rotation.order = 'YXZ';
      this.car.rotation.y = yaw;
      this.car.rotation.x = -pitch;
      this.car.rotation.z = 0;
      return centerRoadY + 0.018;
    };

    if (t < 4.2) {
      // ACT 1: Sleek 3/4 rear-side tracking shot showing sculpted sedan, pine corridor & Fallen Tree ahead!
      const u = t / 4.2;
      const carZ = -300 + u * 46; // -300 -> -254
      const carY = placeCarOnRoad(-108, carZ, 0);
      this._updateCarAndDriver(safeDt, 11.5, Math.sin(t * 0.6) * 0.05, false);

      this.camera.position.set(-104.9 + Math.sin(t * 0.4) * 0.5, carY + 2.45, carZ - 6.8);
      this.camera.lookAt(-108, carY + 1.25, carZ + 12);
      if (kickerEl) kickerEl.textContent = 'ROUTE 45 · PINE FOREST HIGHWAY';
      if (subEl) subEl.textContent = 'A quiet highway deep in the endless woods…';
    } else if (t < 7.2) {
      // ACT 2: Car brakes cleanly before the Fallen Tree — close 3/4 hero shot showing player inside!
      const u = Math.min(1, (t - 4.2) / 1.4);
      const easeOut = 1 - (1 - u) * (1 - u);
      const carZ = -254 + easeOut * 6.5; // stops at -247.5 right before tree at -242
      const brakeDip = Math.sin(Math.min(1, (t - 4.2) / 1.2) * Math.PI) * 0.032;
      const carY = placeCarOnRoad(-108, carZ, 0, brakeDip);
      this._updateCarAndDriver(safeDt, 11.5 * (1 - u), 0, true);

      const lookLift = Math.min(1, Math.max(0, (t - 5.1) / 1.9));
      this.camera.position.set(-103.6, carY + 2.15 + lookLift * 1.4, carZ - 3.6);
      this.camera.lookAt(-108, carY + 1.22 + lookLift * 5.2, -244.5);
      if (kickerEl) kickerEl.textContent = 'THE FALLEN TREE';
      if (subEl) subEl.textContent = 'A massive fallen tree blocks the road. Crows circle overhead…';
    } else if (t < 10.4) {
      // ACT 3: Turning around in the opposite direction — driver visibly turns the wheel!
      const u = (t - 7.2) / 3.2;
      const turnPhase = Math.min(1, u * 1.8);
      const yaw = turnPhase * Math.PI; // 0 -> PI (facing -Z away from tree)
      const moveBack = Math.max(0, (u - 0.35) / 0.65);
      const carZ = -247.5 - moveBack * 30.5; // -247.5 -> -278
      const carX = -108 + Math.sin(turnPhase * Math.PI) * 2.0;
      const carY = placeCarOnRoad(carX, carZ, yaw);
      const steerAmt = turnPhase < 1 ? Math.sin(turnPhase * Math.PI) : 0;
      this._updateCarAndDriver(safeDt, 9.2, steerAmt, false);

      this.camera.position.set(carX + 4.4, carY + 3.4, carZ + 8.2);
      this.camera.lookAt(carX, carY + 1.3, carZ - 8);
      if (kickerEl) kickerEl.textContent = 'NO WAY BACK';
      if (subEl) subEl.textContent = 'You turn around to find another way out…';
    } else if (t < this.duration) {
      // ACT 4: Dramatic sweep over Town Center -> "WELCOME TO FROMVILLE"
      const u = (t - 10.4) / (this.duration - 10.4);
      const smooth = u * u * (3 - 2 * u);
      const camX = THREE.MathUtils.lerp(-58, 6, smooth);
      const camY = THREE.MathUtils.lerp(22, 6.8, smooth);
      const camZ = THREE.MathUtils.lerp(94, 72, smooth);
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(-12, 5.5, 18);
      if (kickerEl) kickerEl.textContent = 'NO ESCAPE';
      if (titleEl) titleEl.classList.add('visible');
      if (subEl) subEl.textContent = 'Once you see the tree… the road only leads here.';
    } else {
      this.finish();
      return false;
    }

    return true;
  }
}
