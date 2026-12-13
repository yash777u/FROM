import * as THREE from 'three';
import { getLandmarkBaseHeight, getTerrainHeight } from './terrain.js';
import { triggerFromLoopEffect } from './fromLoop.js';

const WEAPON_SPAWNS = [
  {
    id: 'revolver',
    name: "Boyd's Revolver",
    shortName: 'Revolver',
    lmId: 'post_office',
    damage: 38,
    range: 50,
    cooldown: 0.42,
    bonusAmmo: 12,
    x: 30.35,
    yOff: 1.38,
    z: 86.0,
    color: 0x3b3d42,
    length: 0.34,
  },
  {
    id: 'shotgun',
    name: "Donna's Shotgun",
    shortName: 'Shotgun',
    lmId: 'colony_house',
    damage: 68,
    range: 26,
    cooldown: 0.85,
    bonusAmmo: 8,
    x: -41.8,
    yOff: 1.75,
    z: -145.5,
    color: 0x4c3222,
    length: 0.92,
  },
  {
    id: 'rifle',
    name: 'Hunting Rifle',
    shortName: 'Rifle',
    lmId: 'barn',
    damage: 56,
    range: 85,
    cooldown: 0.72,
    bonusAmmo: 10,
    x: 129.5,
    yOff: 1.15,
    z: 89.5,
    color: 0x5c3e26,
    length: 1.02,
  },
  {
    id: 'pistol',
    name: '9mm Pistol',
    shortName: '9mm Pistol',
    lmId: 'clinic',
    damage: 28,
    range: 44,
    cooldown: 0.28,
    bonusAmmo: 14,
    x: 107.0,
    yOff: 1.85,
    z: -99.5,
    color: 0x222428,
    length: 0.28,
  },
];

const AMMO_SPAWNS = [
  { label: 'Post Office Ammo Box', lmId: 'post_office', x: 35.2, yOff: 0.95, z: 82.4, amount: 15 },
  { label: 'Colony House Ammo Box', lmId: 'colony_house', x: -41.2, yOff: 1.15, z: -142.8, amount: 15 },
  { label: 'Diner Storage Ammo', lmId: 'diner', x: -52.0, yOff: 1.25, z: 90.8, amount: 15 },
  { label: 'Clinic Basement Ammo', lmId: 'clinic', x: 110.4, yOff: -2.0, z: -100.5, amount: 15 },
  { label: 'Barn Ammo Box', lmId: 'barn', x: 130.5, yOff: 0.85, z: 95.0, amount: 15 },
  { label: 'Scrapyard Ammo Crate', lmId: 'car_graveyard', x: 140.0, yOff: 0.55, z: 189.0, amount: 18 },
];

function createWeaponMesh(spec) {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x26282c, metalness: 0.72, roughness: 0.35 });
  const stockMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.78 });
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, spec.length), metalMat);
  barrel.position.set(0, 0.04, 0);
  g.add(barrel);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.16, 0.12), stockMat);
  grip.position.set(0, -0.05, -spec.length * 0.32);
  grip.rotation.x = 0.22;
  g.add(grip);
  return g;
}

function createAmmoBoxMesh() {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x3f4c34, roughness: 0.82 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xd4b259, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.24), boxMat);
  body.castShadow = true;
  g.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.05, 0.25), stripeMat);
  stripe.position.y = 0.02;
  g.add(stripe);
  return g;
}

/**
 * Backpack & Weapon Hunting System:
 * - Carry up to 2 Weapons at a time (slots 0 & 1)
 * - Max 50 Bullets in Backpack
 * - Fire at Night Creatures to stagger & slay them, saving townspeople!
 */
export class WeaponManager {
  constructor(scene, doorsList, controller, monsters, npcs = null, corpses = null) {
    this.scene = scene;
    this.doorsList = doorsList;
    this.controller = controller;
    this.monsters = monsters;
    this.npcs = npcs;
    this.corpses = corpses;

    this.group = new THREE.Group();
    this.group.name = 'FromWeaponsAndAmmo';
    this.scene.add(this.group);

    this.slots = [null, null]; // Max 2 weapons carried!
    this.activeSlot = 0;
    this.ammo = 0;
    this.maxAmmo = 50; // Strict 50-bullet backpack cap!
    this.fireCooldown = 0;

    this.pickups = [];
    this.ammoBoxes = [];
    this._aimDir = new THREE.Vector3();
    this._toTarget = new THREE.Vector3();
    this._muzzleTimer = 0;
    this._recoilAmt = 0;
    this._crosshairEl =
      typeof document !== 'undefined' ? document.getElementById('weapon-crosshair') : null;

    this._buildHeldViewmodel();
    this._spawnWorldItems();
    this._bindControls();
    this._syncHUD();
  }

  _buildHeldViewmodel() {
    if (!this.controller?.camera) return;
    this.heldGroup = new THREE.Group();
    this.heldGroup.position.set(0.28, -0.24, -0.46);
    this.heldGroup.visible = false;

    const metalMat = new THREE.MeshStandardMaterial({ color: 0x2a2d32, metalness: 0.78, roughness: 0.3 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.82 });
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.055, 0.34), metalMat);
    barrel.position.set(0, 0.02, -0.08);
    this.heldGroup.add(barrel);

    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.085, 8), metalMat);
    cylinder.rotation.x = Math.PI / 2;
    cylinder.position.set(0, 0.015, 0.01);
    this.heldGroup.add(cylinder);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.13, 0.07), gripMat);
    grip.position.set(0, -0.06, 0.06);
    grip.rotation.x = 0.28;
    this.heldGroup.add(grip);

    // Bright orange-gold muzzle flash star!
    this.muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc855 })
    );
    this.muzzleFlash.position.set(0, 0.025, -0.28);
    this.muzzleFlash.visible = false;
    this.heldGroup.add(this.muzzleFlash);

    this.controller.camera.add(this.heldGroup);
    // Ensure camera is in scene so its child viewmodel renders!
    if (this.controller.camera.parent !== this.scene) {
      this.scene.add(this.controller.camera);
    }
  }

  _spawnWorldItems() {
    for (let i = 0; i < WEAPON_SPAWNS.length; i++) {
      const spec = WEAPON_SPAWNS[i];
      const baseY = spec.lmId ? getLandmarkBaseHeight(spec.lmId) : getTerrainHeight(spec.x, spec.z);
      const wy = baseY + spec.yOff;
      const mesh = createWeaponMesh(spec);
      mesh.position.set(spec.x, wy, spec.z);
      this.group.add(mesh);

      const item = {
        spec,
        mesh,
        collected: false,
        worldPos: new THREE.Vector3(spec.x, wy, spec.z),
      };
      this.pickups.push(item);

      if (Array.isArray(this.doorsList)) {
        const interactable = {
          isWeapon: true,
          label: spec.name,
          worldPos: item.worldPos,
          getPromptText: () =>
            item.collected
              ? ''
              : `Pick up ${spec.name} (+${spec.bonusAmmo} ammo)`,
          toggle: () => this.pickupWeapon(item, interactable),
        };
        this.doorsList.push(interactable);
      }
    }

    for (let i = 0; i < AMMO_SPAWNS.length; i++) {
      const a = AMMO_SPAWNS[i];
      const baseY = a.lmId ? getLandmarkBaseHeight(a.lmId) : getTerrainHeight(a.x, a.z);
      const wy = baseY + a.yOff;
      const mesh = createAmmoBoxMesh();
      mesh.position.set(a.x, wy, a.z);
      this.group.add(mesh);

      const box = {
        ...a,
        mesh,
        collected: false,
        worldPos: new THREE.Vector3(a.x, wy, a.z),
      };
      this.ammoBoxes.push(box);

      if (Array.isArray(this.doorsList)) {
        const interactable = {
          isWeapon: true,
          label: a.label,
          worldPos: box.worldPos,
          getPromptText: () =>
            box.collected
              ? ''
              : this.ammo >= this.maxAmmo
              ? `Backpack Full (${this.maxAmmo}/${this.maxAmmo} bullets)`
              : `Take ${a.label} (+${a.amount} bullets)`,
          toggle: () => this.pickupAmmo(box, interactable),
        };
        this.doorsList.push(interactable);
      }
    }
  }

  pickupWeapon(item, interactable = null) {
    if (!item || item.collected) return false;
    // Place into first empty slot (max 2 weapons), or swap active slot if both full
    let slotIdx = this.slots.findIndex((s) => s === null);
    if (slotIdx === -1) slotIdx = this.activeSlot;

    const replaced = this.slots[slotIdx];
    this.slots[slotIdx] = { ...item.spec };
    this.activeSlot = slotIdx;
    this.ammo = Math.min(this.maxAmmo, this.ammo + (item.spec.bonusAmmo || 0));

    item.collected = true;
    item.mesh.visible = false;
    if (interactable && Array.isArray(this.doorsList)) {
      const idx = this.doorsList.indexOf(interactable);
      if (idx >= 0) this.doorsList.splice(idx, 1);
    }

    triggerFromLoopEffect(
      replaced
        ? `Swapped ${replaced.shortName} for ${item.spec.name} · Ammo ${this.ammo}/${this.maxAmmo}`
        : `Equipped ${item.spec.name} (Slot ${slotIdx + 1}/2) · Ammo ${this.ammo}/${this.maxAmmo}`
    );
    this._syncHUD();
    return true;
  }

  pickupAmmo(box, interactable = null) {
    if (!box || box.collected) return false;
    if (this.ammo >= this.maxAmmo) {
      triggerFromLoopEffect(`Backpack ammo full (${this.maxAmmo}/${this.maxAmmo} bullets)!`);
      return false;
    }
    const added = Math.min(box.amount, this.maxAmmo - this.ammo);
    this.ammo += added;
    box.collected = true;
    box.mesh.visible = false;
    if (interactable && Array.isArray(this.doorsList)) {
      const idx = this.doorsList.indexOf(interactable);
      if (idx >= 0) this.doorsList.splice(idx, 1);
    }
    triggerFromLoopEffect(`+${added} bullets added to Backpack (${this.ammo}/${this.maxAmmo})`);
    this._syncHUD();
    return true;
  }

  selectSlot(idx) {
    if (idx !== 0 && idx !== 1) return;
    this.activeSlot = idx;
    this._syncHUD();
  }

  getActiveWeapon() {
    return this.slots[this.activeSlot] || this.slots[0] || this.slots[1] || null;
  }

  _playGunshot(weapon) {
    const ctx = typeof window !== 'undefined' ? window.__FROM_WORLD__?.soundscape?.ctx : null;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const dur = weapon.id === 'shotgun' ? 0.28 : 0.16;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.28));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(weapon.id === 'shotgun' ? 0.34 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  fire() {
    if (
      !this.controller ||
      !this.controller.active ||
      this.controller.isDead ||
      this.controller.cutsceneActive ||
      this.controller.hypnotized ||
      this.controller.horrorGrab ||
      this.controller.seatedVehicle ||
      this.controller.modalOpen ||
      this.controller.mode !== 'walk'
    ) {
      return { fired: false, hit: false };
    }
    const weapon = this.getActiveWeapon();
    if (!weapon) return { fired: false, hit: false };
    if (this.fireCooldown > 0) return { fired: false, hit: false };
    if (this.ammo <= 0) {
      triggerFromLoopEffect('Out of ammo! Find ammo boxes around Town (max 50 in backpack).');
      return { fired: false, hit: false };
    }

    this.ammo -= 1;
    this.fireCooldown = weapon.cooldown;
    this._muzzleTimer = 0.08;
    this._recoilAmt = weapon.id === 'shotgun' ? 0.14 : 0.085;
    if (this.muzzleFlash) this.muzzleFlash.visible = true;
    this._playGunshot(weapon);
    this._syncHUD();

    // Gunshot noise echoes and wakes up sleeping creatures in nearby caves!
    const origin = this.controller.camera.position;
    this.monsters?.notifyNoise?.(origin.x, this.controller.logicalFootY ?? origin.y, origin.z, 42, 'Gunshot');

    // Recoil kick
    this.controller.pitch = Math.min(1.25, this.controller.pitch + (weapon.id === 'shotgun' ? 0.055 : 0.024));

    // Aim ray from camera against all living Night Creatures
    this.controller.camera.getWorldDirection(this._aimDir).normalize();

    let bestCreature = null;
    let bestDist = weapon.range;
    const footY = this.controller.logicalFootY ?? origin.y - 1.72;
    const creatures = this.monsters?.creatures || [];
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      if (c.dead) continue;
      // Target chest/head center
      this._toTarget.set(c.x - origin.x, c.y + 1.25 - origin.y, c.z - origin.z);
      const proj = this._toTarget.dot(this._aimDir);
      if (proj < 0.5 || proj > bestDist) continue;
      const perpSq = this._toTarget.lengthSq() - proj * proj;
      const hitRad = weapon.id === 'shotgun' ? 1.35 : 0.78;
      if (perpSq <= hitRad * hitRad) {
        if (this.controller.isRayBlockedByWall?.(origin.x, origin.z, c.x, c.z, footY)) continue;
        bestDist = proj;
        bestCreature = c;
      }
    }

    if (bestCreature) {
      const res = this.monsters.damageCreature(bestCreature, weapon.damage);
      if (typeof document !== 'undefined') {
        const flash = document.getElementById('weapon-hit-feedback');
        if (flash) {
          flash.textContent = res.killed
            ? `✦ SLAIN ${res.name.toUpperCase()}!`
            : `✦ HIT ${res.name} · FROZEN/SLOWED 10s (${Math.round(res.hp)} HP)`;
          flash.classList.remove('hidden');
          clearTimeout(this._hitTimer);
          this._hitTimer = setTimeout(() => flash.classList.add('hidden'), 1200);
        }
      }
      return { fired: true, hit: true, killed: res.killed, name: res.name };
    }

    // Also check if player shot a living human Town Survivor -> triggers Witness & Town Manhunt!
    const livingNpcs = this.npcs?.npcs || [];
    for (let i = 0; i < livingNpcs.length; i++) {
      const n = livingNpcs[i];
      if (n.dead) continue;
      this._toTarget.set(n.x - origin.x, n.y + 1.25 - origin.y, n.z - origin.z);
      const proj = this._toTarget.dot(this._aimDir);
      if (proj < 0.5 || proj > weapon.range) continue;
      const perpSq = this._toTarget.lengthSq() - proj * proj;
      if (perpSq <= 0.72 * 0.72) {
        if (this.controller.isRayBlockedByWall?.(origin.x, origin.z, n.x, n.z, footY)) continue;
        this.npcs.killNpc(n, `Shot with ${weapon.shortName}`, this.corpses, origin);
        return { fired: true, hit: true, killed: true, name: n.spec.name, human: true };
      }
    }

    return { fired: true, hit: false };
  }

  _bindControls() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    window.addEventListener('keydown', (e) => {
      if (!this.controller?.active || this.controller.modalOpen) return;
      if (e.code === 'Digit4') this.selectSlot(0);
      else if (e.code === 'Digit5') this.selectSlot(1);
      else if (e.code === 'KeyG') {
        if (e.repeat) return;
        this.fire();
      }
    });

    // Left-Click on canvas fires equipped weapon (instant when pointer-locked, or clean non-drag click!)
    const canvasEl = document.getElementById('game-canvas');
    if (canvasEl) {
      let downX = 0;
      let downY = 0;
      canvasEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.pointerType === 'touch') return;
        downX = e.clientX;
        downY = e.clientY;
        if (document.pointerLockElement === canvasEl && this.getActiveWeapon()) {
          this.fire();
        }
      });
      canvasEl.addEventListener('pointerup', (e) => {
        if (e.button !== 0 || e.pointerType === 'touch') return;
        if (document.pointerLockElement === canvasEl) return;
        if (!this.getActiveWeapon()) return;
        if (Math.hypot(e.clientX - downX, e.clientY - downY) < 6) {
          this.fire();
        }
      });
    }

    document.getElementById('weapon-slot-1')?.addEventListener('click', () => this.selectSlot(0));
    document.getElementById('weapon-slot-2')?.addEventListener('click', () => this.selectSlot(1));
    document.getElementById('btn-fire-weapon')?.addEventListener('click', () => this.fire());
    const touchFire = document.getElementById('touch-fire');
    if (touchFire) {
      let lastFireTouch = 0;
      touchFire.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastFireTouch = performance.now();
          this.fire();
        },
        { passive: false }
      );
      touchFire.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastFireTouch < 750) return;
        this.fire();
      });
    }
  }

  _syncHUD() {
    if (typeof document === 'undefined') return;
    const hudEl = document.getElementById('weapon-hud');
    const s1 = document.getElementById('weapon-slot-1');
    const s2 = document.getElementById('weapon-slot-2');
    const ammoEl = document.getElementById('weapon-ammo-count');
    const fireBtn = document.getElementById('btn-fire-weapon');
    const touchFire = document.getElementById('touch-fire');
    const crosshair = document.getElementById('weapon-crosshair');

    const hasAnyWeapon = !!(this.slots[0] || this.slots[1]);
    if (hudEl) {
      hudEl.classList.toggle('hidden', !hasAnyWeapon && this.ammo <= 0);
    }

    if (s1) {
      s1.textContent = this.slots[0] ? `1: ${this.slots[0].shortName}` : '1: Empty';
      s1.classList.toggle('active', this.activeSlot === 0 && !!this.slots[0]);
    }
    if (s2) {
      s2.textContent = this.slots[1] ? `2: ${this.slots[1].shortName}` : '2: Empty';
      s2.classList.toggle('active', this.activeSlot === 1 && !!this.slots[1]);
    }
    if (ammoEl) ammoEl.textContent = `${this.ammo} / ${this.maxAmmo}`;
    const hasWeapon = !!this.getActiveWeapon();
    if (fireBtn) fireBtn.classList.toggle('hidden', !hasWeapon);
    if (touchFire) touchFire.classList.toggle('hidden', !hasWeapon);
    if (crosshair) crosshair.classList.toggle('hidden', !hasWeapon);
  }

  update(dt, elapsed) {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this._muzzleTimer > 0) {
      this._muzzleTimer -= dt;
      if (this._muzzleTimer <= 0 && this.muzzleFlash) this.muzzleFlash.visible = false;
    }
    if (this._recoilAmt > 0) {
      this._recoilAmt = Math.max(0, this._recoilAmt - dt * 0.65);
    }

    // Show & animate 3D held Revolver/Weapon in hand when equipped and walking!
    const w = this.getActiveWeapon();
    const showGun =
      !!w &&
      this.controller?.active &&
      !this.controller.isDead &&
      !this.controller.cutsceneActive &&
      !this.controller.seatedVehicle &&
      this.controller.mode === 'walk';
    if (this.heldGroup) {
      this.heldGroup.visible = showGun;
      if (showGun) {
        const bob = Math.sin(elapsed * 7) * (this.controller.currentMoveSpeed > 0.4 ? 0.012 : 0.002);
        this.heldGroup.position.set(0.28, -0.24 + bob + this._recoilAmt * 0.25, -0.46 + this._recoilAmt);
        this.heldGroup.rotation.x = this._recoilAmt * 2.2;
      }
    }
    const crosshair = this._crosshairEl || (typeof document !== 'undefined' ? document.getElementById('weapon-crosshair') : null);
    if (crosshair) {
      crosshair.classList.toggle('hidden', !(showGun && !this.controller?.modalOpen));
    }

    // Gentle hover/spin on uncollected weapon pickups so they're easy to spot in Colony House / Boyd's Office!
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p.collected) {
        p.mesh.rotation.y = elapsed * 1.1 + i;
      }
    }
  }
}
