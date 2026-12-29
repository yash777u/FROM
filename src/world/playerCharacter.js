import * as THREE from 'three';
import { getCharacterKit, cloneKitPart } from './characterModels.js';

function damp(current, target, speed, dt) {
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

function dampAngle(current, target, speed, dt) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-speed * dt));
}

/**
 * Articulated, lightweight 3rd-person FROM Town Survivor character (~1.74m tall)
 * with smooth procedural animations for:
 *   - idle, walk, run
 *   - stair climbing (ascent & descent)
 *   - sitting in vehicles (driver wheel-hold & passenger pose)
 *   - interacting: removing/drawing curtains, opening/closing drawers, opening doors
 *
 * Local forward = -Z (matching Three.js camera forward when yaw = 0).
 */
export class PlayerCharacter {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'PlayerCharacter';

    // Shared PBR materials (lightweight for 60 FPS on mobile)
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x3b4942, roughness: 0.88 });
    const flannelMat = new THREE.MeshStandardMaterial({ color: 0x7b2d26, roughness: 0.92 });
    const jeansMat = new THREE.MeshStandardMaterial({ color: 0x263445, roughness: 0.9 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x2e2118, roughness: 0.86 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd8a98a, roughness: 0.72 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 0.92 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x453222, roughness: 0.8 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x4b4336, roughness: 0.92 });

    const mkBox = (w, h, d, mat, cast = true) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      return m;
    };

    const kit = getCharacterKit();
    const useKit = !!(kit && kit.CharKit_Head_Male);
    const addPlayerKitPart = (parent, kitName, tintHex, yOffset = 0) => {
      const part = cloneKitPart(kitName, tintHex !== undefined ? { tintHex } : {});
      if (!part) return null;
      part.rotation.y = Math.PI; // Flip +Z Blender kit meshes to PlayerCharacter -Z forward
      if (yOffset !== 0) part.position.y += yOffset;
      parent.add(part);
      return part;
    };

    // Hips root (y = 0.92m standing)
    this.hips = new THREE.Group();
    this.hips.position.y = 0.92;
    this.root.add(this.hips);

    if (useKit) {
      addPlayerKitPart(this.hips, 'CharKit_Pelvis', 0x263445);
      addPlayerKitPart(this.hips, 'CharKit_Belt');
    } else {
      const pelvis = mkBox(0.32, 0.14, 0.2, jeansMat);
      this.hips.add(pelvis);
      const belt = mkBox(0.34, 0.05, 0.22, leatherMat, false);
      belt.position.y = 0.06;
      this.hips.add(belt);
    }

    // Torso pivot
    this.torso = new THREE.Group();
    this.torso.position.y = 0.08;
    this.hips.add(this.torso);

    if (useKit) {
      addPlayerKitPart(this.torso, 'CharKit_Torso_Male', 0x3b4942);
      addPlayerKitPart(this.torso, 'CharKit_ShirtFront', 0x7b2d26);
      addPlayerKitPart(this.torso, 'CharKit_JacketLapels', 0x3b4942);
      addPlayerKitPart(this.torso, 'CharKit_Backpack', 0x4b4336);
    } else {
      // Jacket torso + flannel undershirt peek + collar
      const chest = mkBox(0.36, 0.46, 0.22, jacketMat);
      chest.position.y = 0.24;
      this.torso.add(chest);

      const shirtFront = mkBox(0.11, 0.36, 0.232, flannelMat, false);
      shirtFront.position.set(0, 0.25, -0.005);
      this.torso.add(shirtFront);

      const collar = mkBox(0.24, 0.07, 0.2, jacketMat, false);
      collar.position.set(0, 0.48, 0.01);
      this.torso.add(collar);

      // Compact canvas daypack on back (+Z is back since forward is -Z)
      const pack = mkBox(0.26, 0.34, 0.12, packMat);
      pack.position.set(0, 0.26, 0.16);
      this.torso.add(pack);
      const packFlap = mkBox(0.27, 0.08, 0.13, leatherMat, false);
      packFlap.position.set(0, 0.41, 0.16);
      this.torso.add(packFlap);
    }

    // Head & Neck pivot
    this.head = new THREE.Group();
    this.head.position.y = 0.51;
    this.torso.add(this.head);

    if (useKit) {
      addPlayerKitPart(this.head, 'CharKit_Head_Male', 0xd8a98a);
      addPlayerKitPart(this.head, 'CharKit_Hair_scruffy', 0x241c16);
    } else {
      const neck = mkBox(0.1, 0.09, 0.1, skinMat, false);
      neck.position.y = 0.04;
      this.head.add(neck);

      const skull = mkBox(0.22, 0.24, 0.22, skinMat);
      skull.position.y = 0.18;
      this.head.add(skull);

      // Hair cap + back hair
      const hairTop = mkBox(0.24, 0.09, 0.24, hairMat, false);
      hairTop.position.set(0, 0.28, 0.01);
      this.head.add(hairTop);
      const hairBack = mkBox(0.235, 0.18, 0.08, hairMat, false);
      hairBack.position.set(0, 0.18, 0.09);
      this.head.add(hairBack);

      // Subtle eyes on face (-Z front)
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.4 });
      for (const ex of [-0.048, 0.048]) {
        const eye = mkBox(0.028, 0.022, 0.015, eyeMat, false);
        eye.position.set(ex, 0.19, -0.112);
        this.head.add(eye);
      }
    }

    // Arms helper (shoulder -> upperArm -> elbow -> foreArm + hand)
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (useKit ? 0.156 : 0.23), useKit ? 0.405 : 0.43, 0);
      this.torso.add(shoulder);

      const elbow = new THREE.Group();
      elbow.position.y = -0.26;
      shoulder.add(elbow);

      if (useKit) {
        addPlayerKitPart(shoulder, 'CharKit_UpperArm', 0x3b4942);
        addPlayerKitPart(elbow, 'CharKit_Forearm', 0x3b4942);
        addPlayerKitPart(elbow, 'CharKit_Hand', 0xd8a98a);
      } else {
        const upper = mkBox(0.11, 0.28, 0.11, jacketMat);
        upper.position.y = -0.12;
        shoulder.add(upper);

        const fore = mkBox(0.095, 0.26, 0.095, jacketMat);
        fore.position.y = -0.12;
        elbow.add(fore);

        const hand = mkBox(0.075, 0.09, 0.075, skinMat, false);
        hand.position.y = -0.27;
        elbow.add(hand);
      }

      return { shoulder, elbow };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    this.leftShoulder = leftArm.shoulder;
    this.leftElbow = leftArm.elbow;
    this.rightShoulder = rightArm.shoulder;
    this.rightElbow = rightArm.elbow;

    // Handheld Flashlight / Torch mounted in Character's Right Hand (visible when Light / Night mode is ON!)
    this.torchGroup = new THREE.Group();
    this.torchGroup.position.set(0, useKit ? -0.30 : -0.27, -0.04);
    const torchMetalMat = new THREE.MeshStandardMaterial({ color: 0x1b1f22, roughness: 0.45, metalness: 0.72 });
    const torchLensMat = new THREE.MeshStandardMaterial({
      color: 0xfff6dc,
      emissive: 0xffd27d,
      emissiveIntensity: 2.6,
      roughness: 0.15,
    });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.24, 8), torchMetalMat);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0, -0.06);
    this.torchGroup.add(barrel);
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.028, 0.06, 8), torchMetalMat);
    bezel.rotation.x = Math.PI * 0.5;
    bezel.position.set(0, 0, -0.19);
    this.torchGroup.add(bezel);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.015, 8), torchLensMat);
    lens.rotation.x = Math.PI * 0.5;
    lens.position.set(0, 0, -0.22);
    this.torchGroup.add(lens);
    this.torchLens = new THREE.Object3D();
    this.torchLens.position.set(0, 0, -0.25);
    this.torchGroup.add(this.torchLens);
    this.torchGroup.visible = false;
    this.rightElbow.add(this.torchGroup);

    // Legs helper (hip -> thigh -> knee -> shin + boot)
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * (useKit ? 0.090 : 0.1), -0.05, 0);
      this.hips.add(hip);

      const knee = new THREE.Group();
      knee.position.y = -0.42;
      hip.add(knee);

      if (useKit) {
        addPlayerKitPart(hip, 'CharKit_Thigh', 0x263445);
        addPlayerKitPart(knee, 'CharKit_Calf', 0x263445);
        addPlayerKitPart(knee, 'CharKit_Boot');
      } else {
        const thigh = mkBox(0.135, 0.42, 0.14, jeansMat);
        thigh.position.y = -0.21;
        hip.add(thigh);

        const shin = mkBox(0.12, 0.4, 0.125, jeansMat);
        shin.position.y = -0.19;
        knee.add(shin);

        const boot = mkBox(0.13, 0.12, 0.22, bootMat);
        boot.position.set(0, -0.4, -0.04);
        knee.add(boot);
      }

      return { hip, knee };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);
    this.leftHip = leftLeg.hip;
    this.leftKnee = leftLeg.knee;
    this.rightHip = rightLeg.hip;
    this.rightKnee = rightLeg.knee;

    // Animation state
    this.cycle = 0;
    this.idleTime = 0;
    this.facingYaw = 0;
    this.actionType = null; // 'door' | 'curtain' | 'drawer'
    this.actionTimer = 0;
    this.actionDuration = 0.65;
  }

  /**
   * Triggers a one-shot upper-body interaction animation:
   * 'curtain' (sweeping arms apart), 'drawer' (reach & pull back), or 'door' (reach & open).
   */
  playAction(type = 'door') {
    this.actionType = type;
    this.actionTimer = type === 'curtain' ? 0.72 : type === 'drawer' ? 0.68 : 0.52;
    this.actionDuration = this.actionTimer;
  }

  setVisible(v) {
    this.root.visible = v;
  }

  getTorchWorldPosition(target = new THREE.Vector3()) {
    this.root.updateMatrixWorld(true);
    return this.torchLens.getWorldPosition(target);
  }

  /**
   * Updates character world transform & full procedural skeletal pose.
   */
  update(dt, state) {
    const {
      x,
      footY,
      z,
      yaw,
      pitch,
      moveSpeed,
      sprinting,
      verticalSpeed,
      airborne,
      velY,
      flashlightOn,
      seated,
      seatLabel,
      seatForwardYaw,
      seatEyePos,
      steerAngle = 0,
      bodyRoll = 0,
    } = state;

    this.torchGroup.visible = !!flashlightOn && !seated;

    this.idleTime += dt;
    if (this.actionTimer > 0) {
      this.actionTimer = Math.max(0, this.actionTimer - dt);
      if (this.actionTimer === 0) this.actionType = null;
    }

    // Target joint angles
    let hipY = 0.92;
    let torsoPitch = 0;
    let torsoYaw = 0;
    let torsoRoll = 0;
    let headPitch = 0;
    let headYaw = 0;

    let lHipX = 0, rHipX = 0;
    let lKneeX = 0, rKneeX = 0;
    let lShX = 0, rShX = 0;
    let lShZ = 0.08, rShZ = -0.08;
    let lElbX = 0.14, rElbX = 0.14;

    if (seated && seatEyePos) {
      // Position character cleanly inside the cabin so head stays strictly below roof AND boots rest on floorboard!
      this.root.position.set(seatEyePos.x, seatEyePos.y - 1.36, seatEyePos.z);
      const carYaw = seatForwardYaw ?? yaw;
      this.facingYaw = carYaw;
      this.root.rotation.y = this.facingYaw;

      hipY = 0.62;
      torsoPitch = -0.06;
      // Thighs angled slightly forward-up (+1.62) & knees tucked (-1.15) so boots stay strictly inside cabin floor!
      lHipX = 1.62;
      rHipX = 1.62;
      lKneeX = -1.15;
      rKneeX = -1.15;

      const isDriver = (seatLabel || '').toLowerCase().includes('driver');
      if (isDriver) {
        // Both hands grip & visibly turn the steering wheel with torso leaning softly into corners!
        const stTurn = Math.max(-1.45, Math.min(1.45, steerAngle));
        lShX = 1.08 + stTurn * 0.18;
        rShX = 1.08 - stTurn * 0.18;
        lShZ = -0.14 - stTurn * 0.12;
        rShZ = 0.14 - stTurn * 0.12;
        lElbX = 0.58 - stTurn * 0.08;
        rElbX = 0.58 + stTurn * 0.08;
        torsoRoll = -(bodyRoll || 0) * 0.85;
      } else {
        // Relaxed passenger hands resting near lap
        lShX = 0.52;
        rShX = 0.52;
        lShZ = 0.06;
        rShZ = -0.06;
        lElbX = 0.92;
        rElbX = 0.92;
        torsoRoll = -(bodyRoll || 0) * 0.65;
      }

      // Head looks around with camera relative to car heading
      let relYaw = ((yaw - carYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (relYaw < -Math.PI) relYaw += Math.PI * 2;
      headYaw = Math.max(-1.05, Math.min(1.05, relYaw));
      headPitch = Math.max(-0.45, Math.min(0.45, pitch * 0.7));
    } else {
      // Grounded / climbing / running
      this.root.position.set(x, footY, z);
      this.facingYaw = dampAngle(this.facingYaw, yaw, moveSpeed > 0.2 ? 14 : 9, dt);
      this.root.rotation.y = this.facingYaw;

      const isClimbing = !airborne && moveSpeed > 0.35 && Math.abs(verticalSpeed) > 0.55;
      const isMoving = moveSpeed > 0.25;

      if (airborne) {
        // Dynamic Jump / Vault pose: knees tuck up on ascent, legs extend to land on descent!
        const rising = (velY ?? 0) > 0.4;
        hipY = rising ? 0.96 : 0.9;
        torsoPitch = rising ? 0.18 : 0.06;
        lHipX = rising ? 0.95 : 0.38;
        rHipX = rising ? 0.55 : 0.18;
        lKneeX = rising ? -1.25 : -0.45;
        rKneeX = rising ? -0.85 : -0.25;
        lShX = rising ? 1.15 : 0.45;
        rShX = rising ? 0.95 : 0.45;
        lShZ = rising ? 0.28 : 0.38;
        rShZ = rising ? -0.28 : -0.38;
        lElbX = rising ? 0.85 : 0.42;
        rElbX = rising ? 0.85 : 0.42;
      } else if (isClimbing) {
        // Expressive stair-climbing cycle (high knee lift, balanced arms, forward lean on ascent)
        const climbRate = sprinting ? 12.5 : 8.8;
        this.cycle += dt * climbRate;
        const s = Math.sin(this.cycle);
        const c = Math.cos(this.cycle);
        const ascending = verticalSpeed > 0;

        hipY = 0.9 + Math.abs(s) * 0.055;
        torsoPitch = ascending ? 0.22 : -0.06;
        torsoYaw = s * 0.1;

        // High-stepping knees
        lHipX = Math.max(-0.22, s * 0.88 + 0.35);
        rHipX = Math.max(-0.22, -s * 0.88 + 0.35);
        lKneeX = -Math.max(0.18, (s > 0 ? s : 0.15) * 1.15);
        rKneeX = -Math.max(0.18, (s < 0 ? -s : 0.15) * 1.15);

        // Counter-balancing arms
        lShX = -s * 0.62 + 0.22;
        rShX = s * 0.62 + 0.22;
        lElbX = 0.72 + Math.max(0, -c) * 0.35;
        rElbX = 0.72 + Math.max(0, c) * 0.35;
      } else if (isMoving && sprinting) {
        // Energetic sprint animation
        this.cycle += dt * 13.2;
        const s = Math.sin(this.cycle);
        const c = Math.cos(this.cycle);

        hipY = 0.89 + Math.abs(c) * 0.075;
        torsoPitch = 0.24;
        torsoYaw = -s * 0.16;

        lHipX = s * 0.95;
        rHipX = -s * 0.95;
        lKneeX = -Math.max(0.08, -c * 1.15 + 0.22);
        rKneeX = -Math.max(0.08, c * 1.15 + 0.22);

        lShX = -s * 0.98;
        rShX = s * 0.98;
        lShZ = 0.12;
        rShZ = -0.12;
        lElbX = 1.28;
        rElbX = 1.28;
      } else if (isMoving) {
        // Natural walk cycle
        this.cycle += dt * 8.4;
        const s = Math.sin(this.cycle);
        const c = Math.cos(this.cycle);

        hipY = 0.915 + Math.abs(c) * 0.032;
        torsoPitch = 0.06;
        torsoYaw = -s * 0.08;

        lHipX = s * 0.56;
        rHipX = -s * 0.56;
        lKneeX = -Math.max(0.04, -c * 0.68 + 0.1);
        rKneeX = -Math.max(0.04, c * 0.68 + 0.1);

        lShX = -s * 0.52;
        rShX = s * 0.52;
        lElbX = 0.32 + Math.max(0, -s) * 0.25;
        rElbX = 0.32 + Math.max(0, s) * 0.25;
      } else {
        // Calm idle breathing
        const breath = Math.sin(this.idleTime * 2.1);
        hipY = 0.92 + breath * 0.008;
        torsoPitch = breath * 0.015;
        lShZ = 0.08 + breath * 0.015;
        rShZ = -0.08 - breath * 0.015;
        lElbX = 0.18;
        rElbX = 0.18;
      }

      headPitch = Math.max(-0.42, Math.min(0.42, pitch * 0.55));
    }

    // Hold handheld torch / flashlight forward in right hand when turned on!
    if (flashlightOn && !seated && !(this.actionType && this.actionTimer > 0)) {
      const aimPitch = Math.max(-0.55, Math.min(0.65, pitch * 0.72));
      rShX = 1.18 + aimPitch;
      rShZ = -0.06;
      rElbX = 0.36;
    }

    // Layer upper-body interaction animation (curtains, drawers, doors) cleanly on top!
    if (this.actionType && this.actionTimer > 0) {
      const p = 1 - this.actionTimer / this.actionDuration; // 0 -> 1
      const env = Math.sin(p * Math.PI); // Smooth ease in & out

      if (this.actionType === 'curtain') {
        // Parting / removing curtains: both hands reach up-forward and sweep wide apart!
        const sweep = Math.sin(Math.min(1, p * 1.25) * Math.PI * 0.5);
        torsoPitch += 0.1 * env;
        lShX = THREE.MathUtils.lerp(lShX, 1.55, env);
        rShX = THREE.MathUtils.lerp(rShX, 1.55, env);
        lShZ = THREE.MathUtils.lerp(lShZ, 0.15 + sweep * 0.72, env);
        rShZ = THREE.MathUtils.lerp(rShZ, -0.15 - sweep * 0.72, env);
        lElbX = THREE.MathUtils.lerp(lElbX, 0.45, env);
        rElbX = THREE.MathUtils.lerp(rElbX, 0.45, env);
      } else if (this.actionType === 'drawer') {
        // Opening / closing drawer: lean in, right arm reaches forward then pulls back!
        const pull = p < 0.45 ? p / 0.45 : 1 - (p - 0.45) / 0.55;
        torsoPitch += 0.2 * env;
        torsoYaw += -0.14 * env;
        rShX = THREE.MathUtils.lerp(rShX, 0.85 + pull * 0.55, env);
        rElbX = THREE.MathUtils.lerp(rElbX, 0.25 + (1 - pull) * 0.95, env);
        lShX = THREE.MathUtils.lerp(lShX, 0.35, env * 0.6);
      } else {
        // Opening / closing door: crisp right-hand reach & push/pull
        torsoYaw += -0.16 * env;
        rShX = THREE.MathUtils.lerp(rShX, 1.32, env);
        rShZ = THREE.MathUtils.lerp(rShZ, -0.18, env);
        rElbX = THREE.MathUtils.lerp(rElbX, 0.42, env);
      }
    }

    // Smoothly damp all joints
    const k = 16;
    this.hips.position.y = damp(this.hips.position.y, hipY, k, dt);
    this.torso.rotation.x = damp(this.torso.rotation.x, torsoPitch, k, dt);
    this.torso.rotation.y = damp(this.torso.rotation.y, torsoYaw, k, dt);
    this.torso.rotation.z = damp(this.torso.rotation.z, torsoRoll, k, dt);
    this.head.rotation.x = damp(this.head.rotation.x, headPitch, k, dt);
    this.head.rotation.y = damp(this.head.rotation.y, headYaw, k, dt);

    this.leftHip.rotation.x = damp(this.leftHip.rotation.x, lHipX, k, dt);
    this.rightHip.rotation.x = damp(this.rightHip.rotation.x, rHipX, k, dt);
    this.leftKnee.rotation.x = damp(this.leftKnee.rotation.x, lKneeX, k, dt);
    this.rightKnee.rotation.x = damp(this.rightKnee.rotation.x, rKneeX, k, dt);

    this.leftShoulder.rotation.x = damp(this.leftShoulder.rotation.x, lShX, k, dt);
    this.rightShoulder.rotation.x = damp(this.rightShoulder.rotation.x, rShX, k, dt);
    this.leftShoulder.rotation.z = damp(this.leftShoulder.rotation.z, lShZ, k, dt);
    this.rightShoulder.rotation.z = damp(this.rightShoulder.rotation.z, rShZ, k, dt);
    this.leftElbow.rotation.x = damp(this.leftElbow.rotation.x, lElbX, k, dt);
    this.rightElbow.rotation.x = damp(this.rightElbow.rotation.x, rElbX, k, dt);
  }
}
