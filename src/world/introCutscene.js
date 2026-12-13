import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';

/**
 * Hands-Free Cinematic Opening Cutscene ("The Fallen Tree -> Welcome to Fromville"):
 * 1. Player's car drives straight down the dense pine-walled forest highway (no way off the road)
 * 2. Brakes sharply in front of the massive Fallen Tree while black crows circle in the sky
 * 3. Reverses & turns around in the opposite direction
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

  _buildCutsceneActors() {
    // 0. Crisp Asphalt Forest Highway with Double Yellow Center Lines (z = -312 .. -234)
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x2a2e30, roughness: 0.88 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xdca834, roughness: 0.65 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.7 });
    const segLen = 6;
    for (let z = -312; z <= -234; z += segLen) {
      const y0 = getTerrainHeight(-108, z);
      const y1 = getTerrainHeight(-108, z + segLen);
      const midY = (y0 + y1) * 0.5 + 0.14;
      const slope = Math.atan2(y1 - y0, segLen);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.18, segLen + 0.4), roadMat);
      slab.position.set(-108, midY, z + segLen * 0.5);
      slab.rotation.x = -slope;
      slab.receiveShadow = true;
      this.group.add(slab);

      for (const ox of [-0.16, 0.16]) {
        const yLine = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, segLen + 0.2), yellowMat);
        yLine.position.set(-108 + ox, midY + 0.1, z + segLen * 0.5);
        yLine.rotation.x = -slope;
        this.group.add(yLine);
      }
      for (const ox of [-4.2, 4.2]) {
        const wLine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, segLen + 0.2), whiteMat);
        wLine.position.set(-108 + ox, midY + 0.1, z + segLen * 0.5);
        wLine.rotation.x = -slope;
        this.group.add(wLine);
      }
    }

    // 1. Dense impassable pine corridor flanking the North Highway (x = -108, z = -302..-226)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1d, roughness: 0.96 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1c3420, roughness: 0.92 });
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 5.5, 6);
    const coneGeo = new THREE.ConeGeometry(2.6, 8.5, 7);

    const corridorGroup = new THREE.Group();
    for (let z = -308; z <= -246; z += 6.2) {
      for (const side of [-1, 1]) {
        for (let row = 0; row < 2; row++) {
          const tx = -108 + side * (7.2 + row * 4.6 + ((Math.abs(z * 13 + row * 7) % 10) * 0.14));
          const tz = z + (row === 1 ? 2.8 : 0);
          const ty = getTerrainHeight(tx, tz);
          const tree = new THREE.Group();
          tree.position.set(tx, ty, tz);
          const trunk = new THREE.Mesh(trunkGeo, trunkMat);
          trunk.position.y = 2.75;
          tree.add(trunk);
          const crown1 = new THREE.Mesh(coneGeo, leafMat);
          crown1.position.y = 7.4;
          tree.add(crown1);
          const crown2 = new THREE.Mesh(coneGeo, leafMat);
          crown2.scale.set(0.75, 0.72, 0.75);
          crown2.position.y = 11.2;
          tree.add(crown2);
          corridorGroup.add(tree);
        }
      }
    }
    this.group.add(corridorGroup);

    // 2. Massive Fallen Tree aligned with world fallen_tree landmark at (-108, -242)
    const treeY = getTerrainHeight(-108, -242);
    const fallenLog = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.92, 16.5, 10),
      new THREE.MeshStandardMaterial({ color: 0x433022, roughness: 0.96 })
    );
    fallenLog.rotation.z = Math.PI / 2;
    fallenLog.rotation.y = 0.12;
    fallenLog.position.set(-108, treeY + 0.72, -242);
    this.group.add(fallenLog);

    // Broken branches sticking off the fallen trunk
    for (const bx of [-3.5, 0.8, 3.8]) {
      const br = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.22, 3.4, 6),
        trunkMat
      );
      br.position.set(-108 + bx, treeY + 1.45, -241.8);
      br.rotation.set(0.45, 0.2, bx > 0 ? -0.55 : 0.55);
      this.group.add(br);
    }

    // 3. Player's Arrival Car (vintage blue-grey sedan with headlights, red brake lights & spinning wheels)
    this.car = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2c4764, roughness: 0.42, metalness: 0.35 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x20354b, roughness: 0.45, metalness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x16222c, roughness: 0.18, metalness: 0.5 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.9 });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: 0xfff4c8,
      emissive: 0xffe49c,
      emissiveIntensity: 3.2,
    });
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x991818,
      emissive: 0xff2218,
      emissiveIntensity: 0.6,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 4.6), bodyMat);
    chassis.position.y = 0.68;
    chassis.castShadow = true;
    this.car.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.64, 2.25), cabinMat);
    cabin.position.set(0, 1.32, -0.2);
    cabin.castShadow = true;
    this.car.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.5, 2.3), glassMat);
    windshield.position.set(0, 1.32, -0.2);
    this.car.add(windshield);

    // Driver silhouette inside car
    const driverHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.26, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.9 })
    );
    driverHead.position.set(-0.42, 1.34, 0.1);
    this.car.add(driverHead);

    // Headlights (+Z front) & Brake lights (-Z rear)
    for (const lx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headLightMat);
      hl.position.set(lx, 0.72, 2.31);
      this.car.add(hl);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), this.brakeLightMat);
      bl.position.set(lx, 0.74, -2.31);
      this.car.add(bl);
    }

    this.wheels = [];
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-1.02, 1.4], [1.02, 1.4], [-1.02, -1.42], [1.02, -1.42]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.36, wz);
      this.car.add(w);
      this.wheels.push(w);
    }
    this.group.add(this.car);

    // 4. Flock of 14 Black Crows circling ominous skies above the Fallen Tree
    this.crows = [];
    const crowMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.85 });
    const bodyGeo = new THREE.BoxGeometry(0.18, 0.12, 0.42);
    const wingGeo = new THREE.BoxGeometry(0.42, 0.03, 0.18);
    for (let i = 0; i < 14; i++) {
      const bird = new THREE.Group();
      const b = new THREE.Mesh(bodyGeo, crowMat);
      bird.add(b);
      const lw = new THREE.Mesh(wingGeo, crowMat);
      lw.position.set(-0.24, 0, 0);
      bird.add(lw);
      const rw = new THREE.Mesh(wingGeo, crowMat);
      rw.position.set(0.24, 0, 0);
      bird.add(rw);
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
      (typeof window !== 'undefined' && window.innerWidth <= 820);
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
      this.scene.fog.density = 0.0022; // Crisp visibility during arrival cutscene!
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

    if (t < 4.2) {
      // ACT 1: Driving straight down the dense forest highway toward the Fallen Tree
      const u = t / 4.2;
      const carZ = -300 + u * 46; // -300 -> -254
      const carY = getTerrainHeight(-108, carZ) + 0.22;
      this.car.position.set(-108, carY, carZ);
      this.car.rotation.y = 0; // +Z toward tree
      this.brakeLightMat.emissiveIntensity = 0.5;
      for (const w of this.wheels) w.rotation.x += safeDt * 11;

      this.camera.position.set(-108 + Math.sin(t * 0.45) * 1.1, carY + 3.2, carZ - 8.2);
      this.camera.lookAt(-108, carY + 1.4, carZ + 22);
      if (kickerEl) kickerEl.textContent = 'ROUTE 45 · PINE FOREST HIGHWAY';
      if (subEl) subEl.textContent = 'A quiet highway deep in the endless woods…';
    } else if (t < 7.2) {
      // ACT 2: Car brakes cleanly before the Fallen Tree (stops at -247.5, 5.5m before -242)
      const u = Math.min(1, (t - 4.2) / 1.4);
      const easeOut = 1 - (1 - u) * (1 - u);
      const carZ = -254 + easeOut * 6.5; // stops at -247.5 right before tree at -242
      const carY = getTerrainHeight(-108, carZ) + 0.22;
      this.car.position.set(-108, carY, carZ);
      this.car.rotation.y = 0;
      this.brakeLightMat.emissiveIntensity = 4.2;
      for (const w of this.wheels) w.rotation.x += safeDt * 11 * (1 - u);

      const lookLift = Math.min(1, Math.max(0, (t - 5.1) / 1.9));
      this.camera.position.set(-104.2, carY + 2.8 + lookLift * 1.8, carZ - 5.8);
      this.camera.lookAt(-108, carY + 1.2 + lookLift * 8.5, -242);
      if (kickerEl) kickerEl.textContent = 'THE FALLEN TREE';
      if (subEl) subEl.textContent = 'A massive fallen tree blocks the road. Crows circle overhead…';
    } else if (t < 10.4) {
      // ACT 3: Turning around in the opposite direction — trying to leave
      const u = (t - 7.2) / 3.2;
      const turnPhase = Math.min(1, u * 1.8);
      const yaw = turnPhase * Math.PI; // 0 -> PI (facing -Z away from tree)
      const moveBack = Math.max(0, (u - 0.35) / 0.65);
      const carZ = -247.5 - moveBack * 30.5; // -247.5 -> -278
      const carX = -108 + Math.sin(turnPhase * Math.PI) * 2.0;
      const carY = getTerrainHeight(carX, carZ) + 0.22;
      this.car.position.set(carX, carY, carZ);
      this.car.rotation.y = yaw;
      this.brakeLightMat.emissiveIntensity = 0.7;
      for (const w of this.wheels) w.rotation.x += safeDt * 9;

      this.camera.position.set(carX + 4.4, carY + 3.6, carZ + 8.5);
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
