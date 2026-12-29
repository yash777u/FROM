import * as THREE from 'three';
import { DEFAULT_SPAWN, WORLD_HALF } from '../data/townLayout.js';
import { getTerrainHeight } from '../world/terrain.js';
import { applyFromWorldLoop, triggerFromLoopEffect } from '../world/fromLoop.js';

const EYE_HEIGHT = 1.72;
const WALK_SPEED = 7.4;
const SPRINT_SPEED = 14.2;
const DRONE_SPEED = 24.0;
const DRONE_FAST = 52.0;
const GRAVITY = 21.0;
const JUMP_VELOCITY = 8.8;

/**
 * Dual-Platform Controller supporting Phone (Virtual Thumbstick + Touch Look + Pinch Zoom)
 * and Laptop (WASD + Pointer Lock / Click-Drag + Scroll Zoom) across 3 inspection modes:
 *   - 'walk':   First-person grounded town explorer with building collisions & flashlight
 *   - 'drone':  Free-fly camera for hillside/town inspection
 *   - 'aerial': Tactical orbit diorama camera matching the uploaded reference maps
 */
export class PlayerController {
  constructor(camera, canvas, colliders, floorZones = []) {
    this.camera = camera;
    this.canvas = canvas;
    this.colliders = colliders;
    this.floorZones = floorZones;
    this._cellSize = 16;
    this._colliderGrid = new Map();
    this._dynamicColliders = [];
    this._buildColliderGrid();

    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920;

    this.mode = 'walk'; // 'walk' | 'drone' | 'aerial'
    this.viewPerspective = 'third'; // 'third' | 'first'
    this._smoothCamDist = 3.25;
    this.character = null;
    this.currentMoveSpeed = 0;
    this.currentVerticalSpeed = 0;
    this.isSprinting = false;
    this.velY = 0;
    this.grounded = true;
    this.coyoteTime = 0;
    this.seatedVehicle = null;
    this.health = 100;
    this.maxHealth = 100;
    this.stamina = 100;
    this.maxStamina = 100;
    this.exhausted = false;
    this.isDead = false;
    this.cutsceneActive = false;
    this.horrorGrab = null;
    this.hypnotized = false;
    this.hypnotizeState = null;
    this.imprisonedInBox = false;
    this.active = false;
    this.modalOpen = false;

    // Ground/Drone state
    this.pos = new THREE.Vector3(DEFAULT_SPAWN.x, 0, DEFAULT_SPAWN.z);
    this.pos.y = getTerrainHeight(this.pos.x, this.pos.z) + EYE_HEIGHT;
    this.logicalFootY = this.pos.y - EYE_HEIGHT;
    this.yaw = DEFAULT_SPAWN.yaw;
    this.pitch = DEFAULT_SPAWN.pitch;
    this.bobPhase = 0;

    // Aerial Map Orbit state (defaults to matching Image 3 & 5 orientation!)
    this.aerialTarget = new THREE.Vector3(-4, 4, -8);
    this.aerialRadius = 295;
    this.aerialTheta = 0; // Looking from South toward North (Colony House at top!)
    this.aerialPhi = 0.62; // Crisp high-angle tactical view

    // Input states
    this.keys = new Set();
    this.joy = { x: 0, y: 0, active: false, id: null, cx: 0, cy: 0 };
    this.touchSprint = false;
    this.touchUp = false;
    this.touchDown = false;
    this.vehInput = { gas: false, rev: false, left: false, right: false, brake: false };
    this.mouseDragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this.lookTouchId = null;
    this.lookVelYaw = 0;
    this.lookVelPitch = 0;
    this.aerialTouches = new Map();
    this.prevPinchDist = 0;
    this._activeVehPointers = new Map();
    this._tmpVehWorldPos = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._joyKnobEl = null;
    this._hudCache = null;
    this._lastHudState = {
      hp: -1,
      hpDead: null,
      stam: -1,
      exhausted: null,
    };
    this._lastVehState = {
      isSeated: null,
      isDriver: null,
      isPassenger: null,
      lightsOn: null,
      kmh: -1,
      gear: '',
      fuel: -1,
      outOfFuel: null,
      hp: -1,
      onFire: null,
      fireSec: -1,
      destroyed: null,
    };

    // Player-attached flashlight + warm interior car cabin dome light (always visible=true so zero shader recompile!)
    this.flashlightOn = false;
    this.flashlight = new THREE.SpotLight(0xfff1d6, 0, 72, Math.PI / 5.4, 0.48, 1.35);
    this.flashlight.castShadow = false;
    this.flashlight.visible = true;
    this.flashlightTarget = new THREE.Object3D();
    this.flashlight.target = this.flashlightTarget;

    this.cabinLight = new THREE.PointLight(0xffdfb0, 0, 5.2, 1.45);
    this.cabinLight.castShadow = false;
    this.cabinLight.visible = true;

    this.onModeChange = null;
    this.onPerspectiveChange = null;
    this.onFlashlightChange = null;
    this.onToggleMap = null;
    this.onPlayerDeath = null;

    this._bindEvents();
    this._updateHealthHUD();
    this._syncCamera();
  }

  attachLights(scene) {
    scene.add(this.flashlight);
    scene.add(this.flashlightTarget);
    scene.add(this.cabinLight);
  }

  attachCharacter(character) {
    this.character = character;
    this._syncCharacterVisibility();
  }

  _syncCharacterVisibility() {
    if (!this.character) return;
    const showChar = !this.isDead && this.mode === 'walk' && this.viewPerspective === 'third';
    this.character.setVisible(showChar);
  }

  _getHudCache() {
    if (!this._hudCache && typeof document !== 'undefined') {
      this._hudCache = {
        hpFill: document.getElementById('player-hp-fill'),
        hpText: document.getElementById('player-hp-text'),
        mobFill: document.getElementById('mobile-hp-fill'),
        mobText: document.getElementById('mobile-hp-text'),
        sFill: document.getElementById('player-stam-fill'),
        sText: document.getElementById('player-stam-text'),
        vehHud: document.getElementById('vehicle-hud'),
        vehSpeed: document.getElementById('veh-speed'),
        vehGear: document.getElementById('veh-gear'),
        vehFuelFill: document.getElementById('veh-fuel-fill'),
        vehFuelText: document.getElementById('veh-fuel-text'),
        vehHpFill: document.getElementById('veh-hp-fill'),
        vehHpText: document.getElementById('veh-hp-text'),
        vehLightsBtn: document.getElementById('veh-btn-lights'),
      };
    }
    return this._hudCache;
  }

  _haptic(ms = 10) {
    if (!this.isTouchDevice) return;
    try {
      navigator.vibrate?.(ms);
    } catch (_) {}
  }

  _updateHealthHUD() {
    const cache = this._getHudCache();
    if (!cache) return;
    const hpPct = Math.max(0, Math.min(100, (this.health / this.maxHealth) * 100));
    const hpKey = Math.ceil(this.health);
    const sPct = Math.max(0, Math.min(100, (this.stamina / this.maxStamina) * 100));
    const stamKey = Math.ceil(sPct);
    const last = this._lastHudState;

    if (hpKey !== last.hp || this.isDead !== last.hpDead) {
      last.hp = hpKey;
      last.hpDead = this.isDead;
      const hpColor =
        hpPct <= 0 ? '#7a1614' : hpPct < 30 ? '#e0483e' : hpPct < 60 ? '#e8a848' : '#4ec978';
      const hpW = `${hpPct.toFixed(0)}%`;
      if (cache.hpFill) {
        cache.hpFill.style.width = hpW;
        cache.hpFill.style.background = hpColor;
      }
      if (cache.hpText) {
        cache.hpText.textContent = this.isDead ? 'DEAD' : `HP ${hpKey}`;
        cache.hpText.classList.toggle('low', hpPct < 35);
      }
      if (cache.mobFill) {
        cache.mobFill.style.width = hpW;
        cache.mobFill.style.background = hpColor;
      }
      if (cache.mobText) {
        cache.mobText.textContent = this.isDead ? '0' : `${hpKey}`;
        cache.mobText.classList.toggle('low', hpPct < 35);
      }
    }

    if (stamKey !== last.stam || this.exhausted !== last.exhausted) {
      last.stam = stamKey;
      last.exhausted = this.exhausted;
      if (cache.sFill) {
        cache.sFill.style.width = `${stamKey}%`;
        cache.sFill.style.background = this.exhausted
          ? '#e0643e'
          : sPct < 28
            ? '#e89648'
            : '#e8c45a';
      }
      if (cache.sText) {
        cache.sText.textContent = this.exhausted ? 'WINDED!' : `STAMINA ${stamKey}%`;
        cache.sText.classList.toggle('low', this.exhausted || sPct < 28);
      }
    }
  }

  healPlayer(amount) {
    if (this.isDead || amount <= 0) return;
    this.health = Math.min(this.maxHealth, this.health + amount);
    this._updateHealthHUD();
  }

  startHorrorGrab(creature, damage = 54, duration = 2.15, humanReveal = false) {
    if (this.isDead || this.horrorGrab || this.cutsceneActive) return false;
    if (this.seatedVehicle?.vehicleGroup?.userData?.hasCarTalisman) return false;
    this.hypnotized = false;
    this.hypnotizeState = null;
    document.getElementById('hypnotism-vignette')?.classList.remove('active');
    if (this.seatedVehicle) this.exitSeat();
    this.horrorGrab = {
      creature,
      timer: duration,
      elapsed: 0,
      duration,
      damage,
      biteAccum: 0,
      humanReveal,
    };
    const vig = document.getElementById('horror-grab-vignette');
    const txt = document.getElementById('horror-grab-text');
    if (txt) {
      txt.textContent = humanReveal
        ? `${(creature?.spec?.name || 'CREATURE').toUpperCase()} IS IN YOUR ROOM!`
        : `${(creature?.spec?.name || 'CREATURE').toUpperCase()} HAS YOU!`;
    }
    vig?.classList.add('active');
    return true;
  }

  startHypnotism(creature, targetPos = null) {
    if (this.isDead || this.hypnotized || this.horrorGrab) return false;
    if (this.seatedVehicle?.vehicleGroup?.userData?.hasCarTalisman) return false;
    if (this.seatedVehicle) this.exitSeat();
    this.hypnotized = true;
    this.hypnotizeState = {
      creature,
      targetPos: targetPos || this.findNearestDoorOrTalisman?.() || (creature ? new THREE.Vector3(creature.x, creature.y, creature.z) : null),
      elapsed: 0,
      reachTimer: 0,
    };
    const vig = document.getElementById('hypnotism-vignette');
    const txt = document.getElementById('hypnotism-text');
    if (txt) {
      txt.textContent = `HYPNOTIZED BY ${(creature?.spec?.name || 'CREATURE').toUpperCase()} — WALKING TO REMOVE THE TALISMAN…`;
    }
    vig?.classList.add('active');
    return true;
  }

  breakHypnotism(rescuerName = null) {
    if (!this.hypnotized) return;
    this.hypnotized = false;
    this.hypnotizeState = null;
    document.getElementById('hypnotism-vignette')?.classList.remove('active');
    // Small physical jolt from getting kicked/punched out of trance
    this.pitch = Math.max(-0.5, this.pitch - 0.14);
    this.yaw += 0.22;
    if (rescuerName) {
      const vig = document.getElementById('damage-vignette');
      if (vig) {
        vig.classList.add('hit');
        clearTimeout(this._vigTimer);
        this._vigTimer = setTimeout(() => vig.classList.remove('hit'), 220);
      }
    }
  }

  damagePlayer(amount, cause = 'Injury') {
    if (this.isDead || this.mode !== 'walk' || amount <= 0) return;
    this.health = Math.max(0, this.health - amount);
    this._updateHealthHUD();

    const vig = document.getElementById('damage-vignette');
    if (vig) {
      vig.classList.add('hit');
      clearTimeout(this._vigTimer);
      this._vigTimer = setTimeout(() => vig.classList.remove('hit'), 260);
    }

    if (this.health <= 0) {
      this.isDead = true;
      if (this.seatedVehicle) this.exitSeat();
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
      }
      this._syncCharacterVisibility();
      this._updateHealthHUD();
      const footY = this.getWalkableHeight(this.pos.x, this.pos.z, this.logicalFootY + 0.5);
      this.logicalFootY = footY;
      this.pitch = -0.58;
      if (this.onPlayerDeath) {
        this.onPlayerDeath({
          x: this.pos.x,
          footY,
          z: this.pos.z,
          yaw: this.yaw,
          cause,
        });
      }
    }
  }

  respawnPlayer() {
    this._resetTouchInputs();
    this.keys.clear();
    this.health = this.maxHealth;
    this.stamina = this.maxStamina;
    this.exhausted = false;
    this.horrorGrab = null;
    this.hypnotized = false;
    this.hypnotizeState = null;
    this.imprisonedInBox = false;
    this._smoothCamDist = 3.2;
    if (typeof document !== 'undefined') {
      document.getElementById('horror-grab-vignette')?.classList.remove('active');
      document.getElementById('hypnotism-vignette')?.classList.remove('active');
      document.getElementById('damage-vignette')?.classList.remove('hit');
    }
    this.isDead = false;
    this.velY = 0;
    this.grounded = true;
    this.teleportTo(DEFAULT_SPAWN.x, DEFAULT_SPAWN.z, DEFAULT_SPAWN.yaw);
    this._syncCharacterVisibility();
    this._updateHealthHUD();
  }

  togglePerspective(force) {
    const next =
      force === 'first' || force === 'third'
        ? force
        : this.viewPerspective === 'third'
          ? 'first'
          : 'third';
    this.viewPerspective = next;
    // Reset pitch to level windshield horizon in 1st-person, crisp elevated chase angle in 3rd-person
    if (this.seatedVehicle?.vehicleLights) {
      this.pitch = next === 'first' ? -0.02 : -0.165;
      this.yaw = this.seatedVehicle.currentSeat?.forwardYaw ?? this.yaw;
    }
    this._syncCharacterVisibility();
    this._updateControlVisibility();
    this._syncCamera();
    if (this.onPerspectiveChange) this.onPerspectiveChange(next);
  }

  triggerCharacterAction(type = 'door') {
    this.character?.playAction(type);
  }

  jump() {
    if (!this.active || this.modalOpen || this.cutsceneActive || this.horrorGrab || this.mode !== 'walk' || this.seatedVehicle) return;
    if (this.stamina < 8) return;
    if (this.grounded || this.coyoteTime > 0) {
      this.velY = JUMP_VELOCITY;
      this.grounded = false;
      this.coyoteTime = 0;
      this.stamina = Math.max(0, this.stamina - 12);
      if (this.stamina <= 0) this.exhausted = true;
      this._updateHealthHUD();
    }
  }

  _resetTouchInputs() {
    this.joy = { x: 0, y: 0, active: false, id: null, cx: 0, cy: 0 };
    this.lookVelYaw = 0;
    this.lookVelPitch = 0;
    if (typeof document !== 'undefined') {
      const joyKnob = this._joyKnobEl || document.getElementById('joystick-knob');
      if (joyKnob) {
        this._joyKnobEl = joyKnob;
        joyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      for (const id of ['veh-btn-gas', 'veh-btn-rev', 'veh-btn-left', 'veh-btn-right', 'veh-btn-brake']) {
        document.getElementById(id)?.classList.remove('active');
      }
    }
    this.vehInput.gas = false;
    this.vehInput.rev = false;
    this.vehInput.left = false;
    this.vehInput.right = false;
    this.vehInput.brake = false;
    this._activeVehPointers.clear();
    this.lookTouchId = null;
    this.mouseDragging = false;
    this.touchUp = false;
    this.touchDown = false;
  }

  setActive(active) {
    this.active = active;
    this._updateControlVisibility();
  }

  setModalOpen(open) {
    this.modalOpen = open;
    if (open) {
      this._resetTouchInputs();
    }
    if (open && document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  _syncSeatBodyClasses(seatState = this.seatedVehicle) {
    if (typeof document === 'undefined') return;
    const isSeated = Boolean(seatState?.currentSeat);
    const isDriver = Boolean(seatState?.vehicleDriver && seatState?.currentSeat?.isDriver);
    const isPassengerVehicle = Boolean(
      !isDriver && isSeated && seatState?.vehicleGroup && seatState?.seats?.length > 1
    );
    document.body.classList.toggle('is-seated', isSeated);
    document.body.classList.toggle('is-driving', isDriver);
    document.body.classList.toggle('is-vehicle-passenger', isPassengerVehicle);
    document.getElementById('veh-btn-lights')?.classList.toggle(
      'active',
      Boolean(seatState?.vehicleLights?.isOn?.())
    );
  }

  enterSeat(seatState) {
    this._resetTouchInputs();
    this.seatedVehicle = seatState;
    this._syncSeatBodyClasses(seatState);
    const seat = seatState.currentSeat;
    this.pos.copy(seat.eyePos);
    this.logicalFootY = seat.exitPos ? seat.exitPos.y : seat.eyePos.y - 1.25;
    this.velY = 0;
    this.grounded = true;
    this.yaw = seat.forwardYaw;
    // Level windshield horizon in 1st-person cockpit, clear elevated chase angle in 3rd-person!
    this.pitch = seatState.vehicleLights
      ? this.viewPerspective === 'first'
        ? -0.02
        : -0.165
      : -0.04;
    if (!seatState.vehicleLights) {
      this._smoothCamDist = Math.min(this._smoothCamDist, 1.65);
    }
    this.bobPhase = 0;
    this._updateControlVisibility();
    this._syncCamera();
  }

  switchSeat() {
    if (!this.seatedVehicle || !this.seatedVehicle.seats?.length) return;
    this._resetTouchInputs();
    const seats = this.seatedVehicle.seats;
    const nextIdx = (this.seatedVehicle.seatIndex + 1) % seats.length;
    this.seatedVehicle.seatIndex = nextIdx;
    this.seatedVehicle.currentSeat = seats[nextIdx];
    this._syncSeatBodyClasses(this.seatedVehicle);
    this.pos.copy(seats[nextIdx].eyePos);
    this._updateControlVisibility();
    this._syncCamera();
  }

  exitSeat() {
    if (!this.seatedVehicle) return;
    this._resetTouchInputs();
    const seat = this.seatedVehicle.currentSeat;
    let vehWorldX = null;
    let vehWorldZ = null;
    const drvSt = this.seatedVehicle.vehicleDriver?.state;
    if (drvSt) {
      drvSt.exitGrace = 0.8;
      vehWorldX = drvSt.x;
      vehWorldZ = drvSt.z;
    } else if (this.seatedVehicle.vehicleGroup) {
      this.seatedVehicle.vehicleGroup.updateWorldMatrix(true, false);
      this.seatedVehicle.vehicleGroup.getWorldPosition(this._tmpVehWorldPos);
      vehWorldX = this._tmpVehWorldPos.x;
      vehWorldZ = this._tmpVehWorldPos.z;
    }
    const vehRotY = drvSt ? drvSt.rotY : (this.seatedVehicle.vehicleGroup?.rotation?.y ?? 0);
    this.seatedVehicle.vehicleDriver?.onExitDriver?.();
    this.seatedVehicle.vehicleLights?.setInteriorGlow?.(false);
    this.seatedVehicle = null;
    if (typeof document !== 'undefined') {
      document.body.classList.remove('is-driving', 'is-seated', 'is-vehicle-passenger');
    }
    if (seat?.exitPos) {
      let ex = seat.exitPos.x;
      let ez = seat.exitPos.z;
      const groundHint = seat.exitPos.y + 0.18;
      let ground = this.getWalkableHeight(ex, ez, groundHint, true);
      if (this._pointHitsCollider(ex, ez, ground, 0.32)) {
        const candidates = [];
        if (vehWorldX !== null) {
          candidates.push(
            { x: 2 * vehWorldX - ex, z: 2 * vehWorldZ - ez },
            { x: vehWorldX - Math.sin(vehRotY) * 3.1, z: vehWorldZ - Math.cos(vehRotY) * 3.1 },
            { x: vehWorldX + Math.sin(vehRotY) * 3.1, z: vehWorldZ + Math.cos(vehRotY) * 3.1 }
          );
        }
        for (let i = 0; i < candidates.length; i++) {
          const cand = candidates[i];
          const candGround = this.getWalkableHeight(cand.x, cand.z, groundHint, true);
          if (!this._pointHitsCollider(cand.x, cand.z, candGround, 0.32)) {
            ex = cand.x;
            ez = cand.z;
            ground = candGround;
            break;
          }
        }
      }
      const resolved = this._resolveCollisions(ex, ez, ground);
      const finalGround = this.getWalkableHeight(resolved.x, resolved.z, ground + 0.25, true);
      this.velY = 0;
      this.grounded = true;
      this.logicalFootY = finalGround;
      this.pos.set(resolved.x, finalGround + EYE_HEIGHT, resolved.z);
    }
    this._smoothCamDist = Math.min(this._smoothCamDist, 3.0);
    this._updateControlVisibility();
    this._syncCamera();
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this._resetTouchInputs();
    if (this.seatedVehicle) this.exitSeat();
    if (typeof document !== 'undefined') {
      document.body.classList.remove('is-driving', 'is-seated', 'is-vehicle-passenger');
    }
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.mode = mode;

    if (mode === 'walk') {
      const curFoot = this.pos.y - EYE_HEIGHT;
      const ground = this.getWalkableHeight(this.pos.x, this.pos.z, curFoot);
      this.logicalFootY = ground;
      this.pos.y = ground + EYE_HEIGHT;
      this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch));
    } else if (mode === 'drone') {
      const ground = getTerrainHeight(this.pos.x, this.pos.z);
      if (this.pos.y < ground + 8) {
        this.pos.y = ground + 22;
        this.pitch = -0.28;
      }
    } else if (mode === 'aerial') {
      this.aerialTarget.set(-6, 4, -12);
      this.aerialRadius = 290;
      this.aerialTheta = 0;
      this.aerialPhi = 0.56;
    }

    this._syncCharacterVisibility();
    this._updateControlVisibility();
    if (this.onModeChange) this.onModeChange(mode);
  }

  toggleFlashlight(forceState) {
    // When seated inside ANY car, [F] / Torch toggles that car's Headlights & Taillights!
    if (this.seatedVehicle?.vehicleLights) {
      const on = this.seatedVehicle.vehicleLights.toggle(forceState);
      this.flashlight.intensity = on ? 120 : 0;
      if (this.onFlashlightChange) this.onFlashlightChange(on);
      return;
    }
    this.flashlightOn = typeof forceState === 'boolean' ? forceState : !this.flashlightOn;
    this.flashlight.intensity = this.flashlightOn ? 75 : 0;
    if (this.onFlashlightChange) this.onFlashlightChange(this.flashlightOn);
  }

  getWalkableHeight(x, z, currentFootY = Infinity, ignoreFurniture = false) {
    let terrainSuppressed = false;
    const candidates = [];
    for (let i = 0; i < this.floorZones.length; i++) {
      const zone = this.floorZones[i];
      if (!zone || typeof zone.containsAndHeight !== 'function') continue;
      if (!terrainSuppressed && zone.suppressesTerrain && zone.suppressesTerrain(x, z)) {
        terrainSuppressed = true;
      }
      const res = zone.containsAndHeight(x, z);
      if (Array.isArray(res)) {
        for (let k = 0; k < res.length; k++) {
          if (res[k] !== null) candidates.push(res[k]);
        }
      } else if (res !== null) {
        candidates.push(res);
      }
    }
    if (!terrainSuppressed || candidates.length === 0) {
      candidates.push(getTerrainHeight(x, z));
    }

    // Standable furniture surfaces (beds, tables, counters tagged with surfTopY)
    if (!ignoreFurniture) {
      const cs = this._cellSize;
      const gx = Math.floor(x / cs);
      const gz = Math.floor(z / cs);
      const bucket = this._colliderGrid.get((gx + 512) * 1024 + (gz + 512));
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          if (c.surfTopY === undefined) continue;
          const rawDx = x - c.x;
          const rawDz = z - c.z;
          const hx = Math.max(0.14, c.hx) + 0.16;
          const hz = Math.max(0.14, c.hz) + 0.16;
          let inside = false;
          if (c.rotY && Math.abs(c.rotY) > 0.01) {
            const cos = Math.cos(c.rotY);
            const sin = Math.sin(c.rotY);
            const lx = rawDx * cos - rawDz * sin;
            const lz = rawDx * sin + rawDz * cos;
            inside = Math.abs(lx) <= hx && Math.abs(lz) <= hz;
          } else {
            inside = Math.abs(rawDx) <= hx && Math.abs(rawDz) <= hz;
          }
          if (inside) candidates.push(c.surfTopY);
        }
      }
    }

    const maxStepUp = currentFootY + 1.15;
    let best = -Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const h = candidates[i];
      if (h <= maxStepUp && h > best) {
        best = h;
      }
    }
    return best > -Infinity ? best : Math.min(...candidates);
  }

  teleportTo(x, z, yaw = Math.PI) {
    this._resetTouchInputs();
    if (this.seatedVehicle) this.exitSeat();
    this.velY = 0;
    this.grounded = true;
    this.horrorGrab = null;
    this.hypnotized = false;
    this.hypnotizeState = null;
    if (typeof document !== 'undefined') {
      document.getElementById('horror-grab-vignette')?.classList.remove('active');
      document.getElementById('hypnotism-vignette')?.classList.remove('active');
    }
    const surfaceHint = getTerrainHeight(x, z) + 0.65;
    const rawGround = this.getWalkableHeight(x, z, surfaceHint, true);
    const resolved = this._resolveCollisions(x, z, rawGround);
    const ground = this.getWalkableHeight(resolved.x, resolved.z, surfaceHint, true);
    this.pos.x = resolved.x;
    this.pos.z = resolved.z;
    if (this.mode === 'aerial') {
      this.setMode('walk');
    }
    this.logicalFootY = ground;
    this.pos.y = this.mode === 'drone' ? ground + 18 : ground + EYE_HEIGHT;
    this.yaw = yaw;
    this.pitch = this.mode === 'drone' ? -0.25 : 0.04;
    this._syncCamera();
  }

  getHeadingDegrees() {
    // 0 = North (-Z), 90 = East (+X), 180 = South (+Z), 270 = West (-X)
    const dir = this._tmpDir;
    this.camera.getWorldDirection(dir);
    let deg = (Math.atan2(dir.x, -dir.z) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    return deg;
  }

  _updateControlVisibility() {
    const touchEl = document.getElementById('touch-controls');
    const joyZone = document.getElementById('joystick-zone');
    const lookZone = document.getElementById('touch-look-zone');
    const upBtn = document.getElementById('touch-up');
    const downBtn = document.getElementById('touch-down');
    const sprintBtn = document.getElementById('touch-sprint');
    const jumpBtn = document.getElementById('touch-jump');
    const desktopHint = document.getElementById('desktop-hint');
    const crosshair = document.getElementById('crosshair');

    if (!this.active) {
      touchEl?.classList.add('hidden');
      desktopHint?.classList.add('hidden');
      crosshair?.classList.add('hidden');
      return;
    }

    if (this.isTouchDevice) {
      desktopHint?.classList.add('hidden');
      crosshair?.classList.add('hidden');
      if (this.mode === 'aerial') {
        touchEl?.classList.add('hidden');
      } else {
        touchEl?.classList.remove('hidden');
        joyZone?.classList.remove('hidden');
        lookZone?.classList.remove('hidden');
        upBtn?.classList.toggle('hidden', this.mode !== 'drone');
        downBtn?.classList.toggle('hidden', this.mode !== 'drone');
        sprintBtn?.classList.toggle('hidden', this.mode === 'aerial');
        jumpBtn?.classList.toggle('hidden', this.mode !== 'walk');
      }
    } else {
      touchEl?.classList.add('hidden');
      desktopHint?.classList.remove('hidden');
      if (desktopHint) {
        if (this.mode === 'walk' && this.seatedVehicle?.currentSeat) {
          const isDriver = !!(this.seatedVehicle.vehicleDriver && this.seatedVehicle.currentSeat.isDriver);
          desktopHint.textContent = isDriver
            ? `Driving ${this.seatedVehicle.currentSeat.label} · W/S Gas/Rev · A/D Steer · Space Drift/Brake · H Horn · F Lights · E Exit`
            : `Seated in ${this.seatedVehicle.currentSeat.label} · Drag/mouse look · V 1st/3rd · F Car Lights · Q Switch Seat · E Exit`;
        } else if (this.mode === 'walk') {
          desktopHint.textContent =
            'Drag/dbl-click look · WASD move · Space jump · V 1st/3rd · E interact · Shift sprint · F light · M map';
        } else if (this.mode === 'drone') {
          desktopHint.textContent =
            'Drone Fly · Drag or click to look · WASD move · Space/E up · C/Q down · Shift boost';
        } else {
          desktopHint.textContent =
            'Aerial Map · Left-drag rotate · Right-drag or WASD pan · Scroll zoom · M blueprint';
        }
      }
      crosshair?.classList.toggle('hidden', document.pointerLockElement !== this.canvas);
    }
  }

  _bindEvents() {
    // Keyboard
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      const code = e.code;
      if (code === 'KeyM') {
        if (this.onToggleMap) this.onToggleMap();
        return;
      }
      if (this.modalOpen) return;

      if (code === 'KeyF') {
        if (e.repeat) return;
        this.toggleFlashlight();
        return;
      }
      if (code === 'KeyH' && this.mode === 'walk' && this.seatedVehicle?.vehicleDriver) {
        if (e.repeat) return;
        this.seatedVehicle.vehicleDriver.honk?.();
        return;
      }
      if (code === 'KeyV' && this.mode === 'walk') {
        if (e.repeat) return;
        this.togglePerspective();
        return;
      }
      if (code === 'Space' && this.mode === 'walk') {
        e.preventDefault();
        this.jump();
      }
      if (code === 'KeyQ' && this.mode === 'walk' && this.seatedVehicle) {
        if (e.repeat) return;
        this.switchSeat();
        return;
      }
      if (code === 'Digit1') this.setMode('walk');
      if (code === 'Digit2') this.setMode('drone');
      if (code === 'Digit3') this.setMode('aerial');
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this._resetTouchInputs();
      this.keys.clear();
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this._resetTouchInputs();
          this.keys.clear();
        }
      });
    }

    window.addEventListener('resize', () => {
      this.isTouchDevice =
        'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920;
      this._updateControlVisibility();
    });

    // Desktop Mouse + Pointer Lock
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.active || this.modalOpen) return;
      if (this.mode === 'aerial') {
        this.mouseDragging = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
        this.lastPointer = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.button === 0 && !this.isTouchDevice) {
        this.mouseDragging = 'look';
        this.lastPointer = { x: e.clientX, y: e.clientY };
      }
    });

    this.canvas.addEventListener('dblclick', () => {
      if (!this.active || this.modalOpen || this.isTouchDevice || this.mode === 'aerial') return;
      this.canvas.requestPointerLock?.();
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mouseup', () => {
      this.mouseDragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active || this.modalOpen) return;

      if (document.pointerLockElement === this.canvas && this.mode !== 'aerial') {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch - e.movementY * 0.0022));
        return;
      }

      if (!this.mouseDragging) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };

      if (this.mouseDragging === 'look') {
        this.yaw -= dx * 0.0042;
        this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch - dy * 0.0042));
      } else if (this.mouseDragging === 'orbit') {
        this.aerialTheta -= dx * 0.006;
        this.aerialPhi = Math.max(0.12, Math.min(1.38, this.aerialPhi - dy * 0.006));
      } else if (this.mouseDragging === 'pan') {
        this._panAerial(dx, dy);
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.active || this.modalOpen || this.mode !== 'aerial') return;
        e.preventDefault();
        this.aerialRadius = Math.max(55, Math.min(460, this.aerialRadius + e.deltaY * 0.28));
      },
      { passive: false }
    );

    document.addEventListener('pointerlockchange', () => {
      this._updateControlVisibility();
    });

    // Touch controls for Aerial Map mode directly on canvas
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (!this.active || this.modalOpen || this.mode !== 'aerial') return;
        for (const t of e.changedTouches) {
          this.aerialTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
        }
        if (this.aerialTouches.size === 2) {
          const [a, b] = [...this.aerialTouches.values()];
          this.prevPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (!this.active || this.modalOpen || this.mode !== 'aerial') return;
        e.preventDefault();
        if (this.aerialTouches.size === 1) {
          const t = e.changedTouches[0];
          const prev = this.aerialTouches.get(t.identifier);
          if (prev) {
            const dx = t.clientX - prev.x;
            const dy = t.clientY - prev.y;
            this.aerialTheta -= dx * 0.007;
            this.aerialPhi = Math.max(0.14, Math.min(1.38, this.aerialPhi - dy * 0.007));
            this.aerialTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
          }
        } else if (this.aerialTouches.size >= 2) {
          for (const t of e.changedTouches) {
            if (this.aerialTouches.has(t.identifier)) {
              this.aerialTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
            }
          }
          const [a, b] = [...this.aerialTouches.values()];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (this.prevPinchDist > 0) {
            this.aerialRadius = Math.max(
              55,
              Math.min(460, this.aerialRadius - (dist - this.prevPinchDist) * 1.1)
            );
          }
          this.prevPinchDist = dist;
        }
      },
      { passive: false }
    );

    const endAerialTouch = (e) => {
      for (const t of e.changedTouches) {
        this.aerialTouches.delete(t.identifier);
      }
      if (this.aerialTouches.size < 2) this.prevPinchDist = 0;
    };
    this.canvas.addEventListener('touchend', endAerialTouch);
    this.canvas.addEventListener('touchcancel', endAerialTouch);

    // Prevent iOS Safari pinch-zoom gesture on the UI chrome
    document.addEventListener(
      'gesturestart',
      (e) => e.preventDefault(),
      { passive: false }
    );
    document.addEventListener(
      'gesturechange',
      (e) => e.preventDefault(),
      { passive: false }
    );

    // Mobile Virtual Thumbstick + Look Zone
    this._bindMobileWidgets();
  }

  _bindMobileWidgets() {
    const joyZone = document.getElementById('joystick-zone');
    const joyBase = document.getElementById('joystick-base');
    const joyKnob = document.getElementById('joystick-knob');
    const lookZone = document.getElementById('touch-look-zone');
    const sprintBtn = document.getElementById('touch-sprint');
    const upBtn = document.getElementById('touch-up');
    const downBtn = document.getElementById('touch-down');
    const lightBtn = document.getElementById('touch-light');
    this._joyKnobEl = joyKnob;

    let joyMaxR = 40;

    if (joyZone && joyBase && joyKnob) {
      joyZone.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          if (this.joy.active) return;
          const t = e.changedTouches[0];
          const rect = joyBase.getBoundingClientRect();
          joyMaxR = Math.max(28, rect.width * 0.42);
          this.joy.active = true;
          this.joy.id = t.identifier;
          this.joy.cx = rect.left + rect.width * 0.5;
          this.joy.cy = rect.top + rect.height * 0.5;
          this._updateJoystick(t.clientX, t.clientY, joyMaxR, joyKnob);
        },
        { passive: false }
      );

      joyZone.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          if (!this.joy.active) return;
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === this.joy.id) {
              this._updateJoystick(t.clientX, t.clientY, joyMaxR, joyKnob);
              break;
            }
          }
        },
        { passive: false }
      );

      const resetJoy = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.joy.id) {
            this.joy.active = false;
            this.joy.id = null;
            this.joy.x = 0;
            this.joy.y = 0;
            joyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
            break;
          }
        }
      };
      joyZone.addEventListener('touchend', resetJoy);
      joyZone.addEventListener('touchcancel', resetJoy);
    }

    if (lookZone) {
      let lastX = 0;
      let lastY = 0;
      let lastLookTs = 0;
      lookZone.addEventListener(
        'touchstart',
        (e) => {
          if (this.lookTouchId !== null) return;
          const t = e.changedTouches[0];
          this.lookTouchId = t.identifier;
          lastX = t.clientX;
          lastY = t.clientY;
          lastLookTs = performance.now();
          this.lookVelYaw = 0;
          this.lookVelPitch = 0;
        },
        { passive: true }
      );

      lookZone.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === this.lookTouchId) {
              const now = performance.now();
              const dtMs = Math.max(4, Math.min(48, now - lastLookTs));
              lastLookTs = now;
              // Clamp stray OS gesture jump spikes & normalize gently across phone widths
              const rawDx = Math.max(-72, Math.min(72, t.clientX - lastX));
              const rawDy = Math.max(-72, Math.min(72, t.clientY - lastY));
              lastX = t.clientX;
              lastY = t.clientY;
              const widthFactor = Math.max(0.85, Math.min(1.25, 420 / Math.max(320, window.innerWidth)));
              const sens = 0.0052 * widthFactor;
              const dYaw = -rawDx * sens;
              const dPitch = -rawDy * sens;
              this.yaw += dYaw;
              this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + dPitch));
              // Blend short-window inertia velocity for silky camera glide on finger lift
              const instScale = 1000 / dtMs;
              this.lookVelYaw = this.lookVelYaw * 0.45 + (dYaw * instScale) * 0.55;
              this.lookVelPitch = this.lookVelPitch * 0.45 + (dPitch * instScale) * 0.55;
              break;
            }
          }
        },
        { passive: false }
      );

      const endLook = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.lookTouchId) {
            this.lookTouchId = null;
            // Drop stale inertia if finger rested still before releasing
            if (performance.now() - lastLookTs > 70) {
              this.lookVelYaw = 0;
              this.lookVelPitch = 0;
            } else {
              this.lookVelYaw = Math.max(-6, Math.min(6, this.lookVelYaw * 0.55));
              this.lookVelPitch = Math.max(-4, Math.min(4, this.lookVelPitch * 0.55));
            }
            break;
          }
        }
      };
      lookZone.addEventListener('touchend', endLook);
      lookZone.addEventListener('touchcancel', endLook);
    }

    if (sprintBtn) {
      let lastTouchMs = 0;
      const toggleSprint = () => {
        this.touchSprint = !this.touchSprint;
        sprintBtn.classList.toggle('active', this.touchSprint);
        sprintBtn.textContent = this.touchSprint ? 'RUN✓' : 'RUN';
        this._haptic(8);
      };
      sprintBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastTouchMs = performance.now();
          toggleSprint();
        },
        { passive: false }
      );
      sprintBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastTouchMs < 450) return;
        toggleSprint();
      });
    }
    if (lightBtn) {
      let lastTouchMs = 0;
      const toggleLight = () => {
        this.toggleFlashlight();
        lightBtn.classList.toggle('active', this.flashlightOn);
        this._haptic(8);
      };
      lightBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastTouchMs = performance.now();
          toggleLight();
        },
        { passive: false }
      );
      lightBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastTouchMs < 450) return;
        toggleLight();
      });
    }
    if (upBtn) {
      const stopUp = (e) => {
        e?.stopPropagation();
        this.touchUp = false;
        upBtn.classList.remove('active');
      };
      upBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.touchUp = true;
          upBtn.classList.add('active');
        },
        { passive: false }
      );
      upBtn.addEventListener('touchend', stopUp);
      upBtn.addEventListener('touchcancel', stopUp);
    }
    if (downBtn) {
      const stopDown = (e) => {
        e?.stopPropagation();
        this.touchDown = false;
        downBtn.classList.remove('active');
      };
      downBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.touchDown = true;
          downBtn.classList.add('active');
        },
        { passive: false }
      );
      downBtn.addEventListener('touchend', stopDown);
      downBtn.addEventListener('touchcancel', stopDown);
    }
    const jumpBtn = document.getElementById('touch-jump');
    if (jumpBtn) {
      let lastJumpTouch = 0;
      jumpBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastJumpTouch = performance.now();
          this.jump();
          this._haptic(10);
        },
        { passive: false }
      );
      jumpBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastJumpTouch < 450) return;
        this.jump();
      });
    }

    // Bind On-Screen Driving Control Buttons (Multi-touch Pointer events + zero-reflow thumb-slide!)
    const vehHudEl = document.getElementById('vehicle-hud');
    vehHudEl?.addEventListener('contextmenu', (e) => e.preventDefault());

    const holdButtons = [
      { id: 'veh-btn-left', key: 'left', group: 'steer' },
      { id: 'veh-btn-right', key: 'right', group: 'steer' },
      { id: 'veh-btn-gas', key: 'gas', group: 'pedal' },
      { id: 'veh-btn-rev', key: 'rev', group: 'pedal' },
      { id: 'veh-btn-brake', key: 'brake', group: 'pedal' },
    ];
    const holdMap = new Map();
    const groupRectCache = new Map(); // group -> [{ def, rect }]

    const refreshGroupRects = (group) => {
      const list = [];
      for (const def of holdMap.values()) {
        if (def.group === group && def.el) {
          list.push({ def, rect: def.el.getBoundingClientRect() });
        }
      }
      groupRectCache.set(group, list);
      return list;
    };

    const recomputeVehInputs = () => {
      for (const def of holdButtons) {
        this.vehInput[def.key] = false;
        holdMap.get(def.id)?.el?.classList.remove('active');
      }
      for (const info of this._activeVehPointers.values()) {
        this.vehInput[info.key] = true;
        info.el?.classList.add('active');
      }
    };

    const releaseVehPointer = (pointerId) => {
      if (!this._activeVehPointers.has(pointerId)) return;
      this._activeVehPointers.delete(pointerId);
      recomputeVehInputs();
    };

    const bindHold = (id, key, group) => {
      const el = document.getElementById(id);
      if (!el) return;
      holdMap.set(id, { id, key, group, el });
      const setOn = (e) => {
        e.preventDefault();
        e.stopPropagation();
        refreshGroupRects(group);
        this._activeVehPointers.set(e.pointerId, { key, el, group });
        recomputeVehInputs();
        this._haptic(6);
        try {
          el.setPointerCapture?.(e.pointerId);
        } catch (_) {
          // Pointer may already be released/inactive; input state is still tracked safely.
        }
      };
      const onMove = (e) => {
        const active = this._activeVehPointers.get(e.pointerId);
        if (!active) return;
        let rects = groupRectCache.get(active.group);
        if (!rects) rects = refreshGroupRects(active.group);
        const px = e.clientX;
        const py = e.clientY;
        let targetDef = null;
        for (let i = 0; i < rects.length; i++) {
          const item = rects[i];
          const r = item.rect;
          if (px >= r.left - 4 && px <= r.right + 4 && py >= r.top - 4 && py <= r.bottom + 4) {
            targetDef = item.def;
            break;
          }
        }
        if (targetDef && targetDef.key !== active.key) {
          this._activeVehPointers.set(e.pointerId, {
            key: targetDef.key,
            el: targetDef.el,
            group: targetDef.group,
          });
          recomputeVehInputs();
          this._haptic(5);
        }
      };
      const setOff = (e) => {
        releaseVehPointer(e.pointerId);
      };
      el.addEventListener('pointerdown', setOn);
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', setOff);
      el.addEventListener('pointercancel', setOff);
      el.addEventListener('lostpointercapture', setOff);
    };
    window.addEventListener('pointerup', (e) => releaseVehPointer(e.pointerId));
    window.addEventListener('pointercancel', (e) => releaseVehPointer(e.pointerId));
    window.addEventListener('resize', () => groupRectCache.clear());
    for (const def of holdButtons) {
      bindHold(def.id, def.key, def.group);
    }
    const vehHornBtn = document.getElementById('veh-btn-horn');
    if (vehHornBtn) {
      let lastHornTouch = 0;
      const triggerHorn = () => {
        this.seatedVehicle?.vehicleDriver?.honk?.();
        this._haptic(14);
      };
      vehHornBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastHornTouch = performance.now();
          triggerHorn();
        },
        { passive: false }
      );
      vehHornBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastHornTouch < 450) return;
        triggerHorn();
      });
    }
    const vehLightBtn = document.getElementById('veh-btn-lights');
    if (vehLightBtn) {
      let lastVehLightTouch = 0;
      vehLightBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastVehLightTouch = performance.now();
          this.toggleFlashlight();
          this._haptic(8);
        },
        { passive: false }
      );
      vehLightBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastVehLightTouch < 450) return;
        this.toggleFlashlight();
      });
    }
    const vehSeatBtn = document.getElementById('veh-btn-seat');
    if (vehSeatBtn) {
      let lastVehSeatTouch = 0;
      vehSeatBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastVehSeatTouch = performance.now();
          this.switchSeat();
          this._haptic(10);
        },
        { passive: false }
      );
      vehSeatBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastVehSeatTouch < 750) return;
        this.switchSeat();
      });
    }
  }

  _updateJoystick(clientX, clientY, maxR, knobEl) {
    let dx = clientX - this.joy.cx;
    let dy = clientY - this.joy.cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    // Smooth radial deadzone + eager mobile response curve for fast, natural phone locomotion
    const norm = Math.min(1, dist / maxR);
    const deadzone = 0.07;
    if (norm <= deadzone) {
      this.joy.x = 0;
      this.joy.y = 0;
    } else {
      const scaled = (norm - deadzone) / (1 - deadzone);
      const curved = Math.pow(scaled, 0.78);
      const dirX = dx / (dist || 1);
      const dirY = dy / (dist || 1);
      this.joy.x = dirX * curved;
      this.joy.y = dirY * curved;
    }
    knobEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
  }

  _panAerial(dx, dy) {
    const panScale = this.aerialRadius * 0.0018;
    const rightX = Math.cos(this.aerialTheta);
    const rightZ = -Math.sin(this.aerialTheta);
    const fwdX = -Math.sin(this.aerialTheta);
    const fwdZ = -Math.cos(this.aerialTheta);
    this.aerialTarget.x = Math.max(
      -210,
      Math.min(210, this.aerialTarget.x - (rightX * dx + fwdX * dy) * panScale)
    );
    this.aerialTarget.z = Math.max(
      -210,
      Math.min(210, this.aerialTarget.z - (rightZ * dx + fwdZ * dy) * panScale)
    );
  }

  _buildColliderGrid() {
    this._colliderGrid.clear();
    this._dynamicColliders = [];
    const cs = this._cellSize;
    const pad = 0.6;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.dynamic) {
        this._dynamicColliders.push(c);
        continue;
      }
      const r =
        c.rotY && Math.abs(c.rotY) > 0.01
          ? Math.hypot(c.hx, c.hz) + pad
          : Math.max(c.hx, c.hz) + pad;
      const minX = Math.floor((c.x - r) / cs);
      const maxX = Math.floor((c.x + r) / cs);
      const minZ = Math.floor((c.z - r) / cs);
      const maxZ = Math.floor((c.z + r) / cs);
      for (let gx = minX; gx <= maxX; gx++) {
        for (let gz = minZ; gz <= maxZ; gz++) {
          const key = (gx + 512) * 1024 + (gz + 512);
          let bucket = this._colliderGrid.get(key);
          if (!bucket) {
            bucket = [];
            this._colliderGrid.set(key, bucket);
          }
          bucket.push(c);
        }
      }
    }
  }

  _pointHitsCollider(x, z, footY, pad = 0.18, ignoreCollider = null, includeCarOnly = false) {
    const cs = this._cellSize;
    const gx = Math.floor(x / cs);
    const gz = Math.floor(z / cs);
    const bucket = this._colliderGrid.get((gx + 512) * 1024 + (gz + 512));
    const checkList = (list) => {
      if (!list) return false;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c === ignoreCollider) continue;
        if (c.carOnly && !includeCarOnly) continue;
        if (c.active && !c.active()) continue;
        if (c.minY !== undefined && footY < c.minY) continue;
        const effMaxY = c.surfTopY !== undefined ? c.surfTopY - 0.14 : c.maxY;
        if (effMaxY !== undefined && footY > effMaxY) continue;
        const rawDx = x - c.x;
        const rawDz = z - c.z;
        const hx = Math.max(0.14, c.hx) + pad;
        const hz = Math.max(0.14, c.hz) + pad;
        if (c.rotY && Math.abs(c.rotY) > 0.01) {
          const cos = Math.cos(c.rotY);
          const sin = Math.sin(c.rotY);
          const lx = rawDx * cos - rawDz * sin;
          const lz = rawDx * sin + rawDz * cos;
          if (Math.abs(lx) < hx && Math.abs(lz) < hz) return true;
        } else if (Math.abs(rawDx) < hx && Math.abs(rawDz) < hz) {
          return true;
        }
      }
      return false;
    };
    return checkList(bucket) || checkList(this._dynamicColliders);
  }

  _pointInsideColliderBox(c, px, pz, pad = 0.06) {
    const rawDx = px - c.x;
    const rawDz = pz - c.z;
    const hx = Math.max(0.14, c.hx) + pad;
    const hz = Math.max(0.14, c.hz) + pad;
    if (c.rotY && Math.abs(c.rotY) > 0.01) {
      const cos = Math.cos(c.rotY);
      const sin = Math.sin(c.rotY);
      const lx = rawDx * cos - rawDz * sin;
      const lz = rawDx * sin + rawDz * cos;
      return Math.abs(lx) < hx && Math.abs(lz) < hz;
    }
    return Math.abs(rawDx) < hx && Math.abs(rawDz) < hz;
  }

  isLineBlockedByWall(ax, az, bx, bz, footY) {
    const checkY = footY + 1.25;
    const cs = this._cellSize;
    for (const t of [0.25, 0.5, 0.75]) {
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      const gx = Math.floor(px / cs);
      const gz = Math.floor(pz / cs);
      const bucket = this._colliderGrid.get((gx + 512) * 1024 + (gz + 512));
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const c = bucket[i];
        if (!c || c.surfTopY !== undefined) continue;
        if (c.isVehicle) continue;
        if (c.active && !c.active()) continue;
        if (c.minY !== undefined && checkY < c.minY) continue;
        if (c.maxY !== undefined && checkY > c.maxY) continue;
        if (this._pointInsideColliderBox(c, bx, bz, 0.08)) continue;
        if (this._pointInsideColliderBox(c, px, pz, 0.06)) return true;
      }
    }
    return false;
  }

  isRayBlockedByWall(ax, az, bx, bz, footY) {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(3, Math.min(80, Math.ceil(dist / 0.9)));
    const checkY = footY + 1.25;
    const cs = this._cellSize;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      const gx = Math.floor(px / cs);
      const gz = Math.floor(pz / cs);
      const bucket = this._colliderGrid.get((gx + 512) * 1024 + (gz + 512));
      if (!bucket) continue;
      for (let k = 0; k < bucket.length; k++) {
        const c = bucket[k];
        if (!c || c.surfTopY !== undefined) continue;
        if (c.isVehicle) continue;
        if (c.active && !c.active()) continue;
        if (c.minY !== undefined && checkY < c.minY) continue;
        if (c.maxY !== undefined && checkY > c.maxY) continue;
        if (
          this._pointInsideColliderBox(c, ax, az, 0.08) ||
          this._pointInsideColliderBox(c, bx, bz, 0.08)
        ) {
          continue;
        }
        if (this._pointInsideColliderBox(c, px, pz, 0.04)) return true;
      }
    }
    return false;
  }
  _isIndoors(x, z) {
    for (let i = 0; i < this.floorZones.length; i++) {
      const zone = this.floorZones[i];
      if (!zone || zone.isCave || typeof zone.containsAndHeight !== 'function') continue;
      const res = zone.containsAndHeight(x, z);
      if (res !== null && (!Array.isArray(res) || res.length > 0)) {
        return true;
      }
    }
    return false;
  }

  _isInCave(x, z, footY = null) {
    const fy = footY ?? this.logicalFootY;
    for (let i = 0; i < this.floorZones.length; i++) {
      const zone = this.floorZones[i];
      if (!zone || !zone.isCave || typeof zone.containsAndHeight !== 'function') continue;
      const res = zone.containsAndHeight(x, z);
      if (res === null) continue;
      const h = Array.isArray(res) ? res[0] : res;
      if (typeof h === 'number' && Math.abs(h - fy) < 3.4) {
        return true;
      }
    }
    return false;
  }

  _resolveCollisions(nx, nz, footYOverride = null) {
    const pad = 0.34;
    const footY = footYOverride ?? this.pos.y - EYE_HEIGHT;
    let x = Math.max(-(WORLD_HALF - 22), Math.min(WORLD_HALF - 22, nx));
    let z = Math.max(-(WORLD_HALF - 22), Math.min(WORLD_HALF - 22, nz));
    const cs = this._cellSize;

    // Two solver passes prevent corner snagging; uses 16m spatial hash grid + dynamic vehicle colliders!
    const resolveList = (list) => {
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.carOnly) continue;
        if (c.active && !c.active()) continue;
        if (c.minY !== undefined && footY < c.minY) continue;
        const effMaxY = c.surfTopY !== undefined ? c.surfTopY - 0.14 : c.maxY;
        if (effMaxY !== undefined && footY > effMaxY) continue;
        const rawDx = x - c.x;
        const rawDz = z - c.z;
        const hx = Math.max(0.14, c.hx) + pad;
        const hz = Math.max(0.14, c.hz) + pad;

        if (c.rotY && Math.abs(c.rotY) > 0.01) {
          const cos = Math.cos(c.rotY);
          const sin = Math.sin(c.rotY);
          const lx = rawDx * cos - rawDz * sin;
          const lz = rawDx * sin + rawDz * cos;
          if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
            const ox = hx - Math.abs(lx);
            const oz = hz - Math.abs(lz);
            let pushLx = 0;
            let pushLz = 0;
            if (ox < oz) pushLx = lx > 0 ? ox : -ox;
            else pushLz = lz > 0 ? oz : -oz;
            x += pushLx * cos + pushLz * sin;
            z += -pushLx * sin + pushLz * cos;
          }
        } else if (Math.abs(rawDx) < hx && Math.abs(rawDz) < hz) {
          const ox = hx - Math.abs(rawDx);
          const oz = hz - Math.abs(rawDz);
          if (ox < oz) {
            x += rawDx > 0 ? ox : -ox;
          } else {
            z += rawDz > 0 ? oz : -oz;
          }
        }
      }
    };
    for (let pass = 0; pass < 3; pass++) {
      const gx = Math.floor(x / cs);
      const gz = Math.floor(z / cs);
      resolveList(this._colliderGrid.get((gx + 512) * 1024 + (gz + 512)));
      resolveList(this._dynamicColliders);
    }
    return { x, z };
  }

  update(dt) {
    if (!this.active || this.modalOpen || this.cutsceneActive) {
      if (!this.cutsceneActive) this._syncCamera();
      return;
    }
    if (this.isDead) {
      this._updateVehicleHUD(null);
      this._syncCamera(dt);
      return;
    }
    // Active Horror Grab & Eating Sequence: whip camera into monster's fanged face with violent shake!
    if (this.horrorGrab) {
      const g = this.horrorGrab;
      g.timer -= dt;
      g.elapsed = (g.elapsed || 0) + dt;
      g.biteAccum += dt;
      const c = g.creature;
      if (c) {
        const isMorphing = !g.humanReveal || g.elapsed >= 0.65;
        const shakeAmt = isMorphing ? 0.065 : 0.012;
        const shake = Math.sin(performance.now() * 0.055) * shakeAmt;
        const headY = c.y + 1.62;
        const dx = c.x - this.pos.x;
        const dz = c.z - this.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const camX = c.x - (dx / d) * (isMorphing ? 0.82 : 1.05) + shake;
        const camZ = c.z - (dz / d) * (isMorphing ? 0.82 : 1.05) + Math.cos(performance.now() * 0.048) * shakeAmt;
        this.camera.position.set(camX, headY + Math.sin(performance.now() * 0.07) * shakeAmt, camZ);
        this.camera.lookAt(c.x, headY - 0.04, c.z);
        this.character?.setVisible(false);
      }
      if ((!g.humanReveal || g.elapsed >= 0.7) && g.biteAccum >= 0.55) {
        g.biteAccum = 0;
        this.damagePlayer(g.damage * 0.34, `Devoured by ${c?.spec?.name || 'Night Creature'}`);
      }
      if (g.timer <= 0 || this.isDead) {
        this.horrorGrab = null;
        document.getElementById('horror-grab-vignette')?.classList.remove('active');
        this._syncCharacterVisibility();
      }
      return;
    }

    // Active Hypnotism Trance: player slowly zombie-walks toward the nearest door to remove the Talisman!
    if (this.hypnotized && this.hypnotizeState) {
      const hs = this.hypnotizeState;
      hs.elapsed += dt;
      const tgt = hs.targetPos;
      if (tgt) {
        const dx = tgt.x - this.pos.x;
        const dz = tgt.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        const targetYaw = Math.atan2(-dx, -dz);
        let diff = ((targetYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 3.5);
        this.pitch += (-0.06 - this.pitch) * Math.min(1, dt * 3);

        if (d > 1.25) {
          const step = Math.min(d - 1.1, 0.82 * dt); // Eerie very slow trance walk!
          const resolved = this._resolveCollisions(
            this.pos.x + (dx / d) * step,
            this.pos.z + (dz / d) * step,
            this.logicalFootY
          );
          this.pos.x = resolved.x;
          this.pos.z = resolved.z;
          this.logicalFootY = this.getWalkableHeight(this.pos.x, this.pos.z, this.logicalFootY + 0.3);
          this.pos.y = this.logicalFootY + EYE_HEIGHT;
          this.currentMoveSpeed = 0.82;
        } else {
          // Reached the door — slowly reaching to pull down the Talisman & open it!
          this.currentMoveSpeed = 0;
          hs.reachTimer += dt;
          if (hs.reachTimer >= 2.2) {
            const c = hs.creature;
            this.breakHypnotism();
            this.onHypnotismDoorReached?.(c);
          }
        }
      }
      if (this.character) {
        this.character.update(dt, {
          x: this.pos.x,
          footY: this.logicalFootY,
          z: this.pos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          moveSpeed: this.currentMoveSpeed,
          sprinting: false,
          verticalSpeed: 0,
          grounded: true,
          seated: false,
        });
      }
      this._syncCamera(dt);
      return;
    }

    // Apply gentle touch-look inertia after finger lift (zero-lag while touching)
    if (this.lookTouchId === null && (Math.abs(this.lookVelYaw) > 0.004 || Math.abs(this.lookVelPitch) > 0.004)) {
      this.yaw += this.lookVelYaw * dt;
      this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + this.lookVelPitch * dt));
      const damp = Math.exp(-12 * dt);
      this.lookVelYaw *= damp;
      this.lookVelPitch *= damp;
    }

    // Gather normalized movement vector (forward = +1, right = +1)
    let moveFwd = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    if (this.joy.active) {
      moveFwd -= this.joy.y;
      moveRight += this.joy.x;
    }

    const len = Math.hypot(moveFwd, moveRight);
    if (len > 1) {
      moveFwd /= len;
      moveRight /= len;
    }

    const joyMag = this.joy.active ? Math.hypot(this.joy.x, this.joy.y) : 0;
    const wantSprint =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touchSprint ||
      (this.joy.active && joyMag > 0.93);
    const isWalkingMove = this.mode === 'walk' && !this.seatedVehicle && len > 0.05;
    if (wantSprint && isWalkingMove && !this.exhausted && this.stamina > 0) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
      if (this.stamina <= 0) this.exhausted = true;
    } else {
      const regen = isWalkingMove ? 14 : 24;
      this.stamina = Math.min(this.maxStamina, this.stamina + regen * dt);
      if (this.exhausted && this.stamina >= 25) this.exhausted = false;
    }
    this._updateHealthHUD();
    const sprinting = wantSprint && !this.exhausted && this.stamina > 0;

    if (this.mode === 'aerial') {
      if (len > 0.01) {
        const panSpeed = this.aerialRadius * 0.55 * dt;
        const fwdX = -Math.sin(this.aerialTheta);
        const fwdZ = -Math.cos(this.aerialTheta);
        const rightX = Math.cos(this.aerialTheta);
        const rightZ = -Math.sin(this.aerialTheta);
        this.aerialTarget.x = Math.max(
          -220,
          Math.min(220, this.aerialTarget.x + (fwdX * moveFwd + rightX * moveRight) * panSpeed)
        );
        this.aerialTarget.z = Math.max(
          -220,
          Math.min(220, this.aerialTarget.z + (fwdZ * moveFwd + rightZ * moveRight) * panSpeed)
        );
      }
      this._syncCamera();
      return;
    }

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    if (this.mode === 'walk' && this.seatedVehicle?.currentSeat) {
      const seat = this.seatedVehicle.currentSeat;
      const driver = this.seatedVehicle.vehicleDriver;
      const canDrive = !!(driver && seat.isDriver);

      if (canDrive) {
        const joyFwd = this.joy.active ? -this.joy.y : 0;
        const gasInput = Math.min(
          1,
          (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.vehInput.gas ? 1 : 0) +
          Math.max(0, joyFwd)
        );
        const revInput = Math.min(
          1,
          (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.vehInput.rev ? 1 : 0) +
          Math.max(0, -joyFwd)
        );
        const steer = Math.max(
          -1,
          Math.min(1, moveRight + (this.vehInput.right ? 1 : 0) - (this.vehInput.left ? 1 : 0))
        );
        const handbrake = this.keys.has('Space') || this.vehInput.brake;
        driver.stepDrive(dt, gasInput, revInput, steer, handbrake, this);
        // Dynamic cinematic chase camera with gentle turn look-ahead & smooth drift follow
        if (Math.abs(driver.state.speed) > 0.25 && !this.mouseDragging && this.lookTouchId === null) {
          const isFirst = this.viewPerspective === 'first';
          const steerAmt = driver.state.smoothSteer ?? 0;
          const speedRatio = Math.min(1, Math.abs(driver.state.speed) / 14);
          const lookAhead = isFirst
            ? -steerAmt * 0.055 * speedRatio
            : -steerAmt * 0.14 * speedRatio - (driver.state.driftAngle || 0) * 0.35;
          const targetYaw = seat.forwardYaw + lookAhead;
          let diff = ((targetYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * (1 - Math.exp(-(isFirst ? 11.5 : 8.2) * dt));
          const targetPitch = isFirst ? -0.02 : -0.165;
          this.pitch += (targetPitch - this.pitch) * (1 - Math.exp(-5.5 * dt));
        }
      }

      this._updateVehicleHUD(canDrive ? driver.state : null);

      // Zero-lag lock in BOTH 1st-person and 3rd-person car driving (eliminates acceleration camera jitter!)
      if (this.seatedVehicle.vehicleLights) {
        this.pos.copy(seat.eyePos);
      } else {
        this.pos.lerp(seat.eyePos, Math.min(1, dt * 24));
      }
      this.logicalFootY = seat.eyePos.y - 1.25;
      this.currentMoveSpeed = 0;
      this.currentVerticalSpeed = 0;
      this.isSprinting = false;
      if (this.character) {
        this.character.update(dt, {
          x: this.pos.x,
          footY: this.logicalFootY,
          z: this.pos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          moveSpeed: 0,
          sprinting: false,
          verticalSpeed: 0,
          seated: true,
          seatLabel: seat.label,
          seatForwardYaw: seat.forwardYaw,
          seatEyePos: seat.eyePos,
          steerAngle: driver?.state?.steerAngle ?? 0,
          bodyRoll: driver?.state?.bodyRoll ?? 0,
        });
      }
      this._syncCamera(dt);
      return;
    }

    this._updateVehicleHUD(null);

    if (this.mode === 'walk') {
      const walkSubSteps = dt > 0.055 ? Math.min(3, Math.ceil(dt / 0.045)) : 1;
      const subDt = dt / walkSubSteps;
      const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;

      const prevX = this.pos.x;
      const prevZ = this.pos.z;
      const prevFootY = this.logicalFootY;

      for (let wStep = 0; wStep < walkSubSteps; wStep++) {
        const dx = (fwdX * moveFwd + rightX * moveRight) * speed * subDt;
        const dz = (fwdZ * moveFwd + rightZ * moveRight) * speed * subDt;

        // Integrate jump & gravity physics first so airborne feet clear low obstacles & pool rims!
        if (!this.grounded) {
          this.velY -= GRAVITY * subDt;
          this.logicalFootY += this.velY * subDt;
        } else {
          this.coyoteTime = 0.14;
        }
        if (this.coyoteTime > 0 && !this.grounded) {
          this.coyoteTime = Math.max(0, this.coyoteTime - subDt);
        }

        // Sub-step horizontal movement so sprinting up steep stairs or jumping over fences never tunnels
        const moveDist = Math.hypot(dx, dz);
        const steps = Math.max(1, Math.ceil(moveDist / 0.24));
        const stepDx = dx / steps;
        const stepDz = dz / steps;

        for (let s = 0; s < steps; s++) {
          const resolved = this._resolveCollisions(
            this.pos.x + stepDx,
            this.pos.z + stepDz,
            this.logicalFootY
          );
          this.pos.x = resolved.x;
          this.pos.z = resolved.z;

          const stepHint = this.grounded ? this.logicalFootY : this.logicalFootY + 0.55;
          const groundY = this.getWalkableHeight(this.pos.x, this.pos.z, stepHint);

          if (this.grounded) {
            if (groundY < this.logicalFootY - 0.65) {
              // Stepped off a ledge (e.g. dropping into the sunken Motel Pool) -> fall smoothly!
              this.grounded = false;
              this.velY = 0;
            } else {
              this.logicalFootY = groundY;
            }
          } else if (this.velY <= 0 && this.logicalFootY <= groundY + 0.08) {
            const impactSpeed = Math.abs(this.velY);
            this.logicalFootY = groundY;
            this.velY = 0;
            this.grounded = true;
            if (impactSpeed > 11.5) {
              const fallDmg = Math.min(100, (impactSpeed - 11.0) * 14);
              this.damagePlayer(fallDmg, 'High Fall');
            }
          } else if (this.velY > 0 && groundY > this.logicalFootY + 0.12 && groundY <= this.logicalFootY + 0.72) {
            // Smooth ledge mantle / climb boost when jumping up onto a pool rim or higher ledge!
            this.logicalFootY = groundY;
            this.velY = 0;
            this.grounded = true;
          }
        }
      }

      // FROM Inescapable Valley Loop: trying to leave the map wraps you seamlessly back inside!
      const loopRes = applyFromWorldLoop(this.pos.x, this.pos.z);
      if (loopRes.looped) {
        this.pos.x = loopRes.x;
        this.pos.z = loopRes.z;
        const loopGround = this.getWalkableHeight(this.pos.x, this.pos.z, getTerrainHeight(this.pos.x, this.pos.z) + 1.0);
        this.logicalFootY = loopGround;
        this.pos.y = loopGround + EYE_HEIGHT;
        triggerFromLoopEffect(loopRes.message);
      }

      const invDt = dt > 0.0001 ? 1 / dt : 60;
      this.currentMoveSpeed = Math.hypot(this.pos.x - prevX, this.pos.z - prevZ) * invDt;
      this.currentVerticalSpeed = (this.logicalFootY - prevFootY) * invDt;
      this.isSprinting = sprinting && this.currentMoveSpeed > 5.0;

      const targetY = this.logicalFootY + EYE_HEIGHT;
      this.pos.y += (targetY - this.pos.y) * Math.min(1, dt * 22);

      if (len > 0.05 && this.grounded) {
        this.bobPhase += dt * (sprinting ? 12.5 : 8.5);
      }

      if (this.character) {
        this.character.update(dt, {
          x: this.pos.x,
          footY: this.logicalFootY,
          z: this.pos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          moveSpeed: this.currentMoveSpeed,
          sprinting: this.isSprinting,
          verticalSpeed: this.currentVerticalSpeed,
          airborne: !this.grounded,
          velY: this.velY,
          flashlightOn: this.flashlightOn,
          seated: false,
        });
      }
    } else if (this.mode === 'drone') {
      const speed = sprinting ? DRONE_FAST : DRONE_SPEED;
      let moveUp = 0;
      if (this.keys.has('Space') || this.keys.has('KeyE') || this.touchUp) moveUp += 1;
      if (this.keys.has('KeyC') || this.keys.has('KeyQ') || this.touchDown) moveUp -= 1;

      this.pos.x = Math.max(
        -WORLD_HALF + 10,
        Math.min(WORLD_HALF - 10, this.pos.x + (fwdX * moveFwd + rightX * moveRight) * speed * dt)
      );
      this.pos.z = Math.max(
        -WORLD_HALF + 10,
        Math.min(WORLD_HALF - 10, this.pos.z + (fwdZ * moveFwd + rightZ * moveRight) * speed * dt)
      );
      const minY = getTerrainHeight(this.pos.x, this.pos.z) + 2.2;
      this.pos.y = Math.max(minY, Math.min(185, this.pos.y + moveUp * speed * 0.72 * dt));
    }

    this._syncCamera(dt);
  }

  _updateVehicleHUD(driveState) {
    const cache = this._getHudCache();
    const hud = cache?.vehHud;
    const isSeated = Boolean(this.seatedVehicle?.currentSeat);
    const isPassengerVehicle = Boolean(
      !driveState &&
        isSeated &&
        this.seatedVehicle?.vehicleGroup &&
        this.seatedVehicle?.seats?.length > 1
    );
    const isDriving = Boolean(driveState);
    const last = this._lastVehState;

    if (typeof document !== 'undefined') {
      if (isSeated !== last.isSeated) {
        last.isSeated = isSeated;
        document.body.classList.toggle('is-seated', isSeated);
      }
      if (isDriving !== last.isDriver) {
        last.isDriver = isDriving;
        document.body.classList.toggle('is-driving', isDriving);
      }
      if (isPassengerVehicle !== last.isPassenger) {
        last.isPassenger = isPassengerVehicle;
        document.body.classList.toggle('is-vehicle-passenger', isPassengerVehicle);
      }
    }
    if (!hud) return;
    if (!driveState && !isPassengerVehicle) {
      if (last.gear !== '__hidden__') {
        last.gear = '__hidden__';
        hud.classList.add('hidden');
        hud.classList.remove('passenger-only');
      }
      return;
    }
    if (last.gear === '__hidden__') {
      last.gear = '';
      hud.classList.remove('hidden');
    }
    hud.classList.toggle('passenger-only', isPassengerVehicle);
    const lightsOn = Boolean(this.seatedVehicle?.vehicleLights?.isOn?.());
    if (lightsOn !== last.lightsOn) {
      last.lightsOn = lightsOn;
      cache.vehLightsBtn?.classList.toggle('active', lightsOn);
    }
    if (!driveState) return;

    const kmh = Math.round(Math.abs(driveState.speed) * 3.6);
    if (kmh !== last.kmh) {
      last.kmh = kmh;
      if (cache.vehSpeed) cache.vehSpeed.textContent = `${kmh}`;
    }

    const gear = driveState.destroyed
      ? 'WRECK'
      : driveState.onFire
        ? 'FIRE!'
        : driveState.outOfFuel
          ? 'EMPTY'
          : driveState.drifting
            ? 'DRIFT'
            : driveState.burnout
              ? 'BURN'
              : driveState.speed > 0.3
                ? driveState.gear && driveState.gear !== 'P'
                  ? `D${driveState.gear}`
                  : 'D'
                : driveState.speed < -0.3
                  ? 'R'
                  : 'P';
    if (gear !== last.gear) {
      last.gear = gear;
      if (cache.vehGear) cache.vehGear.textContent = gear;
    }

    const pct = Math.max(0, Math.min(100, driveState.fuel));
    const fuelCeil = Math.ceil(pct);
    if (fuelCeil !== last.fuel || Boolean(driveState.outOfFuel) !== last.outOfFuel) {
      last.fuel = fuelCeil;
      last.outOfFuel = Boolean(driveState.outOfFuel);
      if (cache.vehFuelFill) {
        cache.vehFuelFill.style.width = `${fuelCeil}%`;
        cache.vehFuelFill.style.background =
          fuelCeil <= 0 ? '#b82824' : fuelCeil < 20 ? '#e0483e' : fuelCeil < 45 ? '#e8a848' : '#4ec978';
      }
      if (cache.vehFuelText) {
        cache.vehFuelText.textContent = driveState.outOfFuel ? 'OUT OF FUEL' : `FUEL ${fuelCeil}%`;
        cache.vehFuelText.classList.toggle('low', fuelCeil < 20);
      }
    }

    const hp = Math.max(0, Math.min(100, driveState.health ?? 100));
    const hpCeil = Math.ceil(hp);
    const fireSec = Math.ceil(driveState.fireTimer ?? 0);
    if (
      hpCeil !== last.hp ||
      Boolean(driveState.onFire) !== last.onFire ||
      fireSec !== last.fireSec ||
      Boolean(driveState.destroyed) !== last.destroyed
    ) {
      last.hp = hpCeil;
      last.onFire = Boolean(driveState.onFire);
      last.fireSec = fireSec;
      last.destroyed = Boolean(driveState.destroyed);
      if (cache.vehHpFill) {
        cache.vehHpFill.style.width = `${hpCeil}%`;
        cache.vehHpFill.style.background =
          driveState.onFire || hpCeil <= 0
            ? '#ff3b2f'
            : hpCeil < 30
              ? '#e0483e'
              : hpCeil < 60
                ? '#e8a848'
                : '#4ec978';
      }
      if (cache.vehHpText) {
        cache.vehHpText.textContent = driveState.destroyed
          ? 'ASHES'
          : driveState.onFire
            ? `🔥 BAIL OUT ${fireSec}s`
            : `HP ${hpCeil}%`;
        cache.vehHpText.classList.toggle('low', !driveState.onFire && hpCeil < 60);
        cache.vehHpText.classList.toggle('fire', !!driveState.onFire);
      }
    }
  }

  _syncCamera(dt = 1 / 60) {
    if (this.mode === 'aerial') {
      const sinP = Math.sin(this.aerialPhi);
      const cosP = Math.cos(this.aerialPhi);
      const cx = this.aerialTarget.x + this.aerialRadius * sinP * Math.sin(this.aerialTheta);
      const cy = this.aerialTarget.y + this.aerialRadius * cosP;
      const cz = this.aerialTarget.z + this.aerialRadius * sinP * Math.cos(this.aerialTheta);
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(this.aerialTarget);
    } else if (this.mode === 'walk' && this.viewPerspective === 'third') {
      // Glitch-free 3rd-person spring-arm camera with fine wall raycast, indoor ceiling clamp,
      // smooth damping, and automatic close-quarters character hide (zero clipping/distortion!).
      const isSeated = !!this.seatedVehicle?.currentSeat;
      const isCarSeat = isSeated && !!this.seatedVehicle?.vehicleGroup;
      const isIndoors = !isCarSeat && this._isIndoors(this.pos.x, this.pos.z);
      const isInCave = !isCarSeat && !isIndoors && this._isInCave(this.pos.x, this.pos.z, this.logicalFootY);
      const tightEnclosure = isIndoors || isInCave;
      const carDriveSt = isCarSeat ? this.seatedVehicle?.vehicleDriver?.state : null;
      const carSpd = carDriveSt ? Math.abs(carDriveSt.speed) : 0;
      const targetDist = isCarSeat
        ? (6.2 + Math.min(1.6, carSpd * 0.048))
        : isSeated
          ? 1.65
          : isInCave
            ? 1.72
            : isIndoors
              ? 2.05
              : 3.2;
      const baseRightOffset = isSeated ? 0.0 : isInCave ? 0.14 : isIndoors ? 0.16 : 0.26;
      const pivotY = isCarSeat ? this.pos.y + 1.18 : isSeated ? this.pos.y + 0.15 : this.logicalFootY + 1.56;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const cosP = Math.cos(this.pitch);
      const sinP = Math.sin(this.pitch);

      // Backward vector (opposite look direction)
      const backX = sinY * cosP;
      const backY = -sinP;
      const backZ = cosY * cosP;
      const rightX = cosY;
      const rightZ = -sinY;

      let desiredDist = targetDist;
      const samples = 20;
      const camFootCheckY = isSeated ? this.logicalFootY + 1.05 : this.logicalFootY + 0.35;
      const carIgnoreCol = isCarSeat
        ? (this.seatedVehicle?.collider || this.seatedVehicle?.vehicleDriver?.state?.collider || null)
        : null;
      const ceilClampY = isInCave ? this.logicalFootY + 2.55 : this.logicalFootY + 2.34;

      for (let i = 1; i <= samples; i++) {
        const frac = i / samples;
        const dist = targetDist * frac;
        const testX = this.pos.x + rightX * baseRightOffset * frac + backX * dist;
        const testZ = this.pos.z + rightZ * baseRightOffset * frac + backZ * dist;
        const testY = pivotY + backY * dist;

        // Pull in immediately before hitting any wall, rock overhang, furniture, or ceiling!
        const hitWall =
          (!isCarSeat || carIgnoreCol || dist > 2.4) &&
          (this._pointHitsCollider(testX, testZ, camFootCheckY, 0.2, carIgnoreCol) ||
           (tightEnclosure && this._pointHitsCollider(testX, testZ, testY, 0.22, carIgnoreCol)));
        const hitCeiling = tightEnclosure && testY > ceilClampY;
        const hitFloor = testY < this.logicalFootY + 0.32;
        if (hitWall || hitCeiling || hitFloor) {
          desiredDist = Math.max(0.05, targetDist * ((i - 1) / samples) - 0.08);
          break;
        }
      }

      // Fast pull-in on obstruction (prevents wall clip), smooth ease-out in open space (no jitter!)
      const safeDt = Math.min(0.05, Math.max(0.001, dt));
      if (desiredDist < this._smoothCamDist) {
        this._smoothCamDist += (desiredDist - this._smoothCamDist) * (1 - Math.exp(-32 * safeDt));
      } else {
        this._smoothCamDist += (desiredDist - this._smoothCamDist) * (1 - Math.exp(-9 * safeDt));
      }

      const camDist = this._smoothCamDist;
      const offsetScale = targetDist > 0.01 ? Math.min(1, camDist / targetDist) : 0;

      // Seamlessly hide character when camera pulls inside 0.72m in tight corners/stairwells
      if (this.character) {
        this.character.setVisible(camDist >= 0.72);
      }

      const cx = this.pos.x + rightX * baseRightOffset * offsetScale + backX * camDist;
      const cz = this.pos.z + rightZ * baseRightOffset * offsetScale + backZ * camDist;
      let cy = pivotY + backY * camDist;

      const minCamY = tightEnclosure
        ? this.logicalFootY + 0.40
        : this.getWalkableHeight(cx, cz, this.logicalFootY + 0.85, true) + 0.35;
      if (cy < minCamY) cy = minCamY;
      if (tightEnclosure && cy > (isInCave ? this.logicalFootY + 2.52 : this.logicalFootY + 2.32)) {
        cy = isInCave ? this.logicalFootY + 2.52 : this.logicalFootY + 2.32;
      }

      const chaseVib = isCarSeat && carSpd > 2.0
        ? Math.sin(performance.now() * 0.042) * Math.min(0.012, carSpd * (carDriveSt?.surface === 'offroad' ? 0.0005 : 0.00018))
        : 0;
      this.camera.position.set(cx, cy + chaseVib, cz);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = isCarSeat && carDriveSt ? -(carDriveSt.bodyRoll ?? 0) * 0.35 : 0;
    } else {
      const isCarCockpit = this.mode === 'walk' && !!this.seatedVehicle?.vehicleLights;
      const driveSt = this.seatedVehicle?.vehicleDriver?.state;
      const speedAbs = driveSt ? Math.abs(driveSt.speed) : 0;
      const roadVib = isCarCockpit && speedAbs > 1.5
        ? Math.sin(performance.now() * 0.045) * Math.min(0.0065, speedAbs * (driveSt?.surface === 'offroad' ? 0.0004 : 0.00022))
        : 0;
      const bob = this.mode === 'walk' && !this.seatedVehicle ? Math.sin(this.bobPhase) * 0.055 : 0;
      this.camera.position.set(this.pos.x, this.pos.y + bob + roadVib, this.pos.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = isCarCockpit
        ? Math.max(-0.48, Math.min(0.55, this.pitch))
        : this.pitch;
      // Subtle cockpit cornering roll in 1st-person driving
      this.camera.rotation.z = isCarCockpit && driveSt ? -(driveSt.bodyRoll ?? 0) * 0.55 : 0;
    }

    // Dynamic speed-responsive FOV in BOTH 1st-person & 3rd-person car driving!
    const baseFov = window.innerWidth < window.innerHeight ? 70 : 60;
    const isCarDriveCam = this.mode === 'walk' && !!this.seatedVehicle?.vehicleDriver;
    const isFirstCar = isCarDriveCam && this.viewPerspective === 'first';
    const spd = this.seatedVehicle?.vehicleDriver?.state ? Math.abs(this.seatedVehicle.vehicleDriver.state.speed) : 0;
    const targetFov = isFirstCar
      ? baseFov + 4 + Math.min(7, spd * 0.22)
      : isCarDriveCam
        ? baseFov + Math.min(9, spd * 0.28)
        : baseFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, (dt || 0.016) * 8);
      this.camera.updateProjectionMatrix();
    }

    // Update attached flashlight beam (Car Headlights + Interior Cabin Dome Light when seated, or Handheld Torch!)
    if (this.seatedVehicle?.vehicleLights) {
      const destroyed = !!this.seatedVehicle.vehicleDriver?.state?.destroyed;
      const carLit = !destroyed && this.seatedVehicle.vehicleLights.isOn();
      this.flashlight.intensity = carLit ? 120 : 0;
      if (carLit) {
        const beam = this.seatedVehicle.vehicleLights.getBeamPose();
        this.flashlight.position.copy(beam.origin);
        this.flashlightTarget.position.copy(beam.target);
      }
      // Warm interior cabin dome light & backlit gauges so inside of car is clearly lit at night!
      this.seatedVehicle.vehicleLights.setInteriorGlow?.(!destroyed);
      if (!destroyed && this.seatedVehicle.currentSeat?.eyePos) {
        const ep = this.seatedVehicle.currentSeat.eyePos;
        this.cabinLight.position.set(ep.x, ep.y + 0.16, ep.z);
        this.cabinLight.intensity = carLit ? 4.2 : 2.6;
      } else {
        this.cabinLight.intensity = 0;
      }
    } else if (this.flashlightOn) {
      this.cabinLight.intensity = 0;
      this.flashlight.intensity = 75;
      const dir = this._tmpDir;
      this.camera.getWorldDirection(dir);
      if (this.mode === 'walk' && this.viewPerspective === 'third' && this.character?.root.visible) {
        const torchPos = this.character.getTorchWorldPosition();
        this.flashlight.position.copy(torchPos);
        this.flashlightTarget.position.copy(torchPos).addScaledVector(dir, 16);
      } else {
        this.flashlight.position.copy(this.camera.position);
        this.flashlightTarget.position.copy(this.camera.position).addScaledVector(dir, 14);
      }
    } else {
      this.cabinLight.intensity = 0;
      this.flashlight.intensity = 0;
    }
  }
}