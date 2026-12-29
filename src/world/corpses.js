import * as THREE from 'three';
import { enhanceSceneMaterialsAndShading } from './pbrShaderSystem.js';

const SKIN_FRESH = new THREE.Color(0xd8a98a);
const SKIN_PALE = new THREE.Color(0x98a196);
const SKIN_DECAY = new THREE.Color(0x5e6b4a);
const SKIN_BONE = new THREE.Color(0xcbc3ac);

const JACKET_FRESH = new THREE.Color(0x3b4942);
const JACKET_ROTTED = new THREE.Color(0x1f221e);

const JEANS_FRESH = new THREE.Color(0x263445);
const JEANS_ROTTED = new THREE.Color(0x191d21);

const FLANNEL_FRESH = new THREE.Color(0x7b2d26);
const FLANNEL_ROTTED = new THREE.Color(0x2e1a18);

const STAGE_LABELS = ['Fresh', 'Pale & Cold', 'Decomposing', 'Skeletal Remains'];

/**
 * Manages fallen player corpses, progressive visual decomposition over time
 * (Fresh -> Pale & Cold -> Decomposing with buzzing flies -> Skeletal Remains),
 * and interactive burial into a dirt grave mound with a wooden cross.
 */
export class CorpseManager {
  constructor(scene, interactables) {
    this.scene = scene;
    this.interactables = interactables;
    this.group = new THREE.Group();
    this.group.name = 'PlayerCorpses';
    this.scene.add(this.group);
    this.corpses = [];

    this._flyGeo = new THREE.SphereGeometry(0.016, 4, 4);
    this._flyMat = new THREE.MeshBasicMaterial({ color: 0x10120e });
    this._dirtMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1e, roughness: 0.98 });
    this._woodMat = new THREE.MeshStandardMaterial({ color: 0x523c28, roughness: 0.92 });
    this._stoneMat = new THREE.MeshStandardMaterial({ color: 0x676560, roughness: 0.95 });
  }

  spawnCorpse(x, footY, z, yaw = 0, cause = 'Unknown') {
    const root = new THREE.Group();
    root.position.set(x, footY, z);
    root.rotation.y = yaw;
    this.group.add(root);

    // Individual materials per corpse so each body decomposes independently
    const skinMat = new THREE.MeshStandardMaterial({ color: SKIN_FRESH.clone(), roughness: 0.78 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: JACKET_FRESH.clone(), roughness: 0.9 });
    const flannelMat = new THREE.MeshStandardMaterial({ color: FLANNEL_FRESH.clone(), roughness: 0.94 });
    const jeansMat = new THREE.MeshStandardMaterial({ color: JEANS_FRESH.clone(), roughness: 0.92 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x261c15, roughness: 0.88 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 0.92 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.6 });

    const bodyGroup = new THREE.Group();
    // Lay character flat on back along local Z (head toward +Z, feet toward -Z)
    bodyGroup.position.y = 0.12;
    bodyGroup.rotation.x = -Math.PI / 2;
    root.add(bodyGroup);

    const mkBox = (w, h, d, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    const pelvis = mkBox(0.32, 0.14, 0.18, jeansMat);
    pelvis.position.set(0, 0, 0);
    bodyGroup.add(pelvis);

    const chest = mkBox(0.36, 0.46, 0.2, jacketMat);
    chest.position.set(0, 0.3, 0);
    bodyGroup.add(chest);

    const shirt = mkBox(0.11, 0.36, 0.21, flannelMat);
    shirt.position.set(0, 0.31, -0.005);
    bodyGroup.add(shirt);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.65, 0);
    headGroup.rotation.z = (Math.random() - 0.5) * 0.45;
    bodyGroup.add(headGroup);

    const skull = mkBox(0.22, 0.24, 0.21, skinMat);
    headGroup.add(skull);

    const hairTop = mkBox(0.235, 0.085, 0.225, hairMat);
    hairTop.position.set(0, 0.1, 0.01);
    headGroup.add(hairTop);

    const eyes = [];
    for (const ex of [-0.048, 0.048]) {
      const eye = mkBox(0.032, 0.026, 0.015, eyeMat);
      eye.position.set(ex, 0.01, -0.108);
      headGroup.add(eye);
      eyes.push(eye);
    }

    // Splayed fallen arms
    const limbs = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.24, 0.46, 0);
      arm.rotation.z = side * (0.42 + Math.random() * 0.28);
      bodyGroup.add(arm);
      const upper = mkBox(0.105, 0.28, 0.105, jacketMat);
      upper.position.y = -0.13;
      arm.add(upper);
      const fore = mkBox(0.09, 0.25, 0.09, jacketMat);
      fore.position.y = -0.37;
      arm.add(fore);
      const hand = mkBox(0.075, 0.085, 0.075, skinMat);
      hand.position.y = -0.52;
      arm.add(hand);
      limbs.push(upper, fore, hand);
    }

    // Slightly parted fallen legs
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.1, -0.06, 0);
      leg.rotation.z = side * (0.1 + Math.random() * 0.1);
      bodyGroup.add(leg);
      const thigh = mkBox(0.13, 0.38, 0.13, jeansMat);
      thigh.position.y = -0.2;
      leg.add(thigh);
      const shin = mkBox(0.11, 0.36, 0.11, jeansMat);
      shin.position.y = -0.55;
      leg.add(shin);
      const boot = mkBox(0.12, 0.1, 0.2, bootMat);
      boot.position.set(0, -0.76, -0.04);
      leg.add(boot);
      limbs.push(thigh, shin);
    }

    // Ground decay stain disc
    const stainMat = new THREE.MeshBasicMaterial({
      color: 0x221c16,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const stain = new THREE.Mesh(new THREE.CircleGeometry(0.75, 14), stainMat);
    stain.rotation.x = -Math.PI / 2;
    stain.position.set(0, 0.025, 0.15);
    root.add(stain);

    // Pooled orbiting flies (hidden until Stage 2 Decomposing)
    const flies = [];
    for (let i = 0; i < 6; i++) {
      const fly = new THREE.Mesh(this._flyGeo, this._flyMat);
      fly.visible = false;
      root.add(fly);
      flies.push({
        mesh: fly,
        phase: i * 1.17 + Math.random() * 2,
        radius: 0.22 + Math.random() * 0.32,
        height: 0.24 + Math.random() * 0.35,
        speed: 3.4 + Math.random() * 2.4,
      });
    }

    // Grave mound + wooden cross (hidden until buried)
    const graveGroup = new THREE.Group();
    graveGroup.visible = false;
    root.add(graveGroup);

    const mound = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.3, 1.95), this._dirtMat);
    mound.position.set(0, 0.12, 0.05);
    mound.receiveShadow = true;
    mound.castShadow = true;
    graveGroup.add(mound);

    const moundTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 1.65), this._dirtMat);
    moundTop.position.set(0, 0.3, 0.05);
    moundTop.receiveShadow = true;
    graveGroup.add(moundTop);

    // Weathered wooden cross at head of grave
    const crossPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.07), this._woodMat);
    crossPost.position.set(0, 0.52, -0.96);
    crossPost.rotation.z = 0.04;
    crossPost.castShadow = true;
    graveGroup.add(crossPost);

    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.07), this._woodMat);
    crossBar.position.set(0, 0.78, -0.96);
    crossBar.rotation.z = 0.04;
    crossBar.castShadow = true;
    graveGroup.add(crossBar);

    for (const [sx, sz, r] of [
      [-0.32, -0.82, 0.12],
      [0.28, -0.85, 0.1],
      [0.05, -0.78, 0.09],
    ]) {
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), this._stoneMat);
      stone.position.set(sx, r * 0.55, sz);
      stone.castShadow = true;
      graveGroup.add(stone);
    }

    const corpse = {
      id: `corpse_${this.corpses.length + 1}`,
      x,
      footY,
      z,
      cause,
      age: 0,
      stage: 0, // 0: Fresh, 1: Pale, 2: Decomposing, 3: Skeletal
      buried: false,
      root,
      bodyGroup,
      chest,
      pelvis,
      shirt,
      hairTop,
      eyes,
      limbs,
      stainMat,
      flies,
      graveGroup,
      mats: { skinMat, jacketMat, flannelMat, jeansMat },
    };
    enhanceSceneMaterialsAndShading(root);

    const bury = (ctrl) => {
      if (corpse.buried) return false;
      corpse.buried = true;
      corpse.bodyGroup.visible = false;
      corpse.stainMat.opacity = 0;
      for (const f of corpse.flies) f.mesh.visible = false;
      corpse.graveGroup.visible = true;
      ctrl?.triggerCharacterAction?.('door');
      return true;
    };
    corpse.bury = bury;

    const interactable = {
      id: corpse.id,
      isCorpse: true,
      label: 'Fallen Body',
      isOpen: false,
      chime: false,
      canInteract: () => !corpse.buried,
      worldPos: new THREE.Vector3(x, footY + 0.65, z),
      getPromptText() {
        if (corpse.buried) return 'Buried Grave (Rest in Peace)';
        return `Bury Body (${STAGE_LABELS[corpse.stage]})`;
      },
      toggle(ctrl) {
        return bury(ctrl);
      },
    };
    corpse.interactable = interactable;
    if (this.interactables) {
      this.interactables.push(interactable);
    }

    this.corpses.push(corpse);
    return corpse;
  }

  update(dt) {
    const safeDt = Math.min(0.1, dt);
    for (let i = 0; i < this.corpses.length; i++) {
      const c = this.corpses[i];
      if (c.buried) continue;

      c.age += safeDt;
      const age = c.age;

      if (age < 25) {
        c.stage = 0;
      } else if (age < 65) {
        c.stage = 1;
        const t = (age - 25) / 40;
        c.mats.skinMat.color.copy(SKIN_FRESH).lerp(SKIN_PALE, t);
        c.mats.jacketMat.color.copy(JACKET_FRESH).lerp(JACKET_ROTTED, t * 0.35);
        c.mats.jeansMat.color.copy(JEANS_FRESH).lerp(JEANS_ROTTED, t * 0.35);
        c.mats.flannelMat.color.copy(FLANNEL_FRESH).lerp(FLANNEL_ROTTED, t * 0.35);
        c.stainMat.opacity = t * 0.24;
      } else if (age < 125) {
        c.stage = 2;
        const t = (age - 65) / 60;
        c.mats.skinMat.color.copy(SKIN_PALE).lerp(SKIN_DECAY, t);
        c.mats.jacketMat.color.copy(JACKET_FRESH).lerp(JACKET_ROTTED, 0.35 + t * 0.45);
        c.mats.jeansMat.color.copy(JEANS_FRESH).lerp(JEANS_ROTTED, 0.35 + t * 0.45);
        c.mats.flannelMat.color.copy(FLANNEL_FRESH).lerp(FLANNEL_ROTTED, 0.35 + t * 0.45);
        c.stainMat.opacity = 0.24 + t * 0.22;
        c.chest.scale.set(1 - t * 0.12, 1, 1 - t * 0.14);
      } else {
        c.stage = 3;
        const t = Math.min(1, (age - 125) / 45);
        c.mats.skinMat.color.copy(SKIN_DECAY).lerp(SKIN_BONE, t);
        c.mats.jacketMat.color.copy(JACKET_ROTTED);
        c.mats.jeansMat.color.copy(JEANS_ROTTED);
        c.mats.flannelMat.color.copy(FLANNEL_ROTTED);
        c.stainMat.opacity = 0.46;
        c.hairTop.visible = t < 0.35;
        // Thin limbs and torso down to withered skeletal proportions
        const thin = 1 - t * 0.36;
        c.chest.scale.set(0.88 * thin, 1, 0.86 * thin);
        c.pelvis.scale.set(thin, 1, thin);
        for (let k = 0; k < c.limbs.length; k++) {
          c.limbs[k].scale.set(thin, 1, thin);
        }
        for (let k = 0; k < c.eyes.length; k++) {
          c.eyes[k].scale.set(1 + t * 0.55, 1 + t * 0.65, 1);
        }
      }

      // Animate buzzing flies in Stage 2 & Stage 3
      const showFlies = c.stage >= 2;
      for (let f = 0; f < c.flies.length; f++) {
        const fly = c.flies[f];
        fly.mesh.visible = showFlies;
        if (showFlies) {
          const ang = age * fly.speed + fly.phase;
          fly.mesh.position.set(
            Math.cos(ang) * fly.radius,
            fly.height + Math.sin(ang * 2.1) * 0.08,
            0.15 + Math.sin(ang * 1.3) * fly.radius * 1.4
          );
        }
      }
    }
  }
}
