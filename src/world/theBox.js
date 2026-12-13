import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';
import { triggerFromLoopEffect } from './fromLoop.js';

/**
 * The Box — Sheriff Boyd's iconic FROM Series wooden slatted punishment cage.
 * Located near the Post Office / Main Street (x = 24, z = 72).
 * When a player murders a Town Survivor and gets caught by the townspeople:
 * - They are locked inside The Box (cannot escape through the solid wooden bars)
 * - Darkness falls (Night mode), Night Creatures gather around The Box
 * - A creature breaks in and devours the prisoner -> Full Game Restart required!
 */
export class TheBoxManager {
  constructor(scene, colliders) {
    this.scene = scene;
    this.colliders = colliders;
    this.x = 24;
    this.z = 72;
    this.y = getTerrainHeight(this.x, this.z);
    this.imprisoned = false;
    this.nightTimer = 0;
    this.attackTriggered = false;

    this.group = new THREE.Group();
    this.group.name = 'FromTheBoxCage';
    this.group.position.set(this.x, this.y, this.z);
    this.scene.add(this.group);

    this._buildCageMesh();
  }

  _buildCageMesh() {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x564331, roughness: 0.94 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2d20, roughness: 0.96 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x26282a, metalness: 0.65, roughness: 0.5 });

    const W = 2.6;
    const H = 2.45;
    const D = 2.6;

    // Raised wooden pallet floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.18, D + 0.2), darkWoodMat);
    floor.position.y = 0.09;
    floor.receiveShadow = true;
    floor.castShadow = true;
    this.group.add(floor);

    // 4 heavy corner posts
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, H, 0.16), darkWoodMat);
        post.position.set(sx * (W * 0.5 - 0.08), H * 0.5 + 0.12, sz * (D * 0.5 - 0.08));
        post.castShadow = true;
        this.group.add(post);
      }
    }

    // Slatted wooden walls on all 4 sides (gaps so you can see the monsters staring in!)
    for (let i = 0; i < 6; i++) {
      const sy = 0.42 + i * 0.36;
      const slatF = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.06), woodMat);
      slatF.position.set(0, sy, D * 0.5 - 0.04);
      slatF.castShadow = true;
      this.group.add(slatF);

      const slatB = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.06), woodMat);
      slatB.position.set(0, sy, -D * 0.5 + 0.04);
      slatB.castShadow = true;
      this.group.add(slatB);

      const slatL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, D), woodMat);
      slatL.position.set(-W * 0.5 + 0.04, sy, 0);
      slatL.castShadow = true;
      this.group.add(slatL);

      const slatR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, D), woodMat);
      slatR.position.set(W * 0.5 - 0.04, sy, 0);
      slatR.castShadow = true;
      this.group.add(slatR);
    }

    // Slatted roof beams + heavy iron padlock bar on front
    const roofFrame = new THREE.Mesh(new THREE.BoxGeometry(W + 0.24, 0.14, D + 0.24), darkWoodMat);
    roofFrame.position.y = H + 0.16;
    roofFrame.castShadow = true;
    this.group.add(roofFrame);

    const lockBar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.08), ironMat);
    lockBar.position.set(0, 1.35, D * 0.5 + 0.04);
    this.group.add(lockBar);

    // Solid perimeter colliders (so nobody walks through The Box from outside, and prisoner stays trapped inside!)
    if (Array.isArray(this.colliders)) {
      const minY = this.y;
      const maxY = this.y + H + 0.4;
      this.colliders.push(
        { x: this.x, z: this.z + D * 0.5, hx: W * 0.5, hz: 0.16, minY, maxY },
        { x: this.x, z: this.z - D * 0.5, hx: W * 0.5, hz: 0.16, minY, maxY },
        { x: this.x - W * 0.5, z: this.z, hx: 0.16, hz: D * 0.5, minY, maxY },
        { x: this.x + W * 0.5, z: this.z, hx: 0.16, hz: D * 0.5, minY, maxY }
      );
    }
  }

  lockPlayerInBox(controller, atmosphere) {
    if (this.imprisoned || !controller) return;
    this.imprisoned = true;
    this.nightTimer = 0;
    this.attackTriggered = false;

    if (controller.seatedVehicle) controller.exitSeat();
    controller._resetTouchInputs?.();
    controller.keys?.clear?.();
    controller.setMode('walk');
    controller.pos.set(this.x, this.y + 0.18 + 1.65, this.z);
    controller.logicalFootY = this.y + 0.18;
    controller.velY = 0;
    controller.grounded = true;
    controller.yaw = 0;
    controller.pitch = -0.05;
    controller.imprisonedInBox = true;
    controller._syncCamera?.(0.016);

    // Fast-forward to Nightfall so the Night Creatures come for you!
    atmosphere?.setTimeMode?.('night', true);
    triggerFromLoopEffect(
      'THE TOWN CAUGHT YOU! You have been locked in THE BOX for the night…'
    );
  }

  update(dt, controller, monsters) {
    if (!this.imprisoned || !controller || controller.isDead) return;
    const safeDt = Math.min(0.05, dt);

    // Keep prisoner strictly clamped inside the wooden slats of The Box
    controller.pos.x = Math.max(this.x - 0.72, Math.min(this.x + 0.72, controller.pos.x));
    controller.pos.z = Math.max(this.z - 0.72, Math.min(this.z + 0.72, controller.pos.z));
    controller.logicalFootY = this.y + 0.18;

    this.nightTimer += safeDt;

    // Summon 3 Night Creatures right outside The Box slats, staring in before breaking through!
    if (monsters?.creatures?.length && !this.attackTriggered) {
      for (let i = 0; i < Math.min(3, monsters.creatures.length); i++) {
        const c = monsters.creatures[i];
        c.dead = false;
        c.state = 'hunting';
        const ang = (i - 1) * 0.75;
        const dist = Math.max(1.55, 4.2 - this.nightTimer * 0.48);
        c.x = this.x + Math.sin(ang) * dist;
        c.z = this.z + Math.cos(ang) * dist;
        c.y = getTerrainHeight(c.x, c.z);
        c.yaw = Math.atan2(this.x - c.x, this.z - c.z);
        c.rig.root.position.set(c.x, c.y, c.z);
        c.rig.root.rotation.y = c.yaw;
        c.rig.setMonsterForm(this.nightTimer > 3.2);
      }

      if (this.nightTimer >= 5.5) {
        this.attackTriggered = true;
        const attacker = monsters.creatures[0];
        // Fatal execution in The Box!
        controller.startHorrorGrab?.(attacker, 160, 2.8, true);
      }
    }
  }
}
