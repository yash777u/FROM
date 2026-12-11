import * as THREE from 'three';
import { DEFAULT_SPAWN, WORLD_HALF } from '../data/townLayout.js';
import { getTerrainHeight } from '../world/terrain.js';

const EYE_HEIGHT = 1.72;
const WALK_SPEED = 6.2;
const SPRINT_SPEED = 12.0;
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
    this._buildColliderGrid();

    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 820;

    this.mode = 'walk'; // 'walk' | 'drone' | 'aerial'
    this.viewPerspective = 'third'; // 'third' | 'first'
    this.character = null;
    this.currentMoveSpeed = 0;
    this.currentVerticalSpeed = 0;
    this.isSprinting = false;
    this.velY = 0;
    this.grounded = true;
    this.coyoteTime = 0;
    this.seatedVehicle = null;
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
    this.mouseDragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this.lookTouchId = null;
    this.aerialTouches = new Map();
    this.prevPinchDist = 0;

    // Player-attached flashlight kept visible=true (intensity 0 when off) so toggling never recompiles GLSL shaders!
    this.flashlightOn = false;
    this.flashlight = new THREE.SpotLight(0xfff1d6, 0, 72, Math.PI / 5.4, 0.48, 1.35);
    this.flashlight.castShadow = false;
    this.flashlight.visible = true;
    this.flashlightTarget = new THREE.Object3D();
    this.flashlight.target = this.flashlightTarget;

    this.onModeChange = null;
    this.onPerspectiveChange = null;
    this.onFlashlightChange = null;
    this.onToggleMap = null;

    this._bindEvents();
    this._syncCamera();
  }

  attachLights(scene) {
    scene.add(this.flashlight);
    scene.add(this.flashlightTarget);
  }

  attachCharacter(character) {
    this.character = character;
    this._syncCharacterVisibility();
  }

  _syncCharacterVisibility() {
    if (!this.character) return;
    const showChar = this.mode === 'walk' && this.viewPerspective === 'third';
    this.character.setVisible(showChar);
  }

  togglePerspective(force) {
    const next =
      force === 'first' || force === 'third'
        ? force
        : this.viewPerspective === 'third'
        ? 'first'
        : 'third';
    this.viewPerspective = next;
    this._syncCharacterVisibility();
    this._updateControlVisibility();
    this._syncCamera();
    if (this.onPerspectiveChange) this.onPerspectiveChange(next);
  }

  triggerCharacterAction(type = 'door') {
    this.character?.playAction(type);
  }

  jump() {
    if (!this.active || this.modalOpen || this.mode !== 'walk' || this.seatedVehicle) return;
    if (this.grounded || this.coyoteTime > 0) {
      this.velY = JUMP_VELOCITY;
      this.grounded = false;
      this.coyoteTime = 0;
    }
  }

  setActive(active) {
    this.active = active;
    this._updateControlVisibility();
  }

  setModalOpen(open) {
    this.modalOpen = open;
    if (open && document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  enterSeat(seatState) {
    this.seatedVehicle = seatState;
    const seat = seatState.currentSeat;
    this.pos.copy(seat.eyePos);
    this.yaw = seat.forwardYaw;
    this.pitch = -0.04;
    this.bobPhase = 0;
    this._updateControlVisibility();
    this._syncCamera();
  }

  switchSeat() {
    if (!this.seatedVehicle || !this.seatedVehicle.seats?.length) return;
    const seats = this.seatedVehicle.seats;
    const nextIdx = (this.seatedVehicle.seatIndex + 1) % seats.length;
    this.seatedVehicle.seatIndex = nextIdx;
    this.seatedVehicle.currentSeat = seats[nextIdx];
    this.pos.copy(seats[nextIdx].eyePos);
    this._updateControlVisibility();
    this._syncCamera();
  }

  exitSeat() {
    if (!this.seatedVehicle) return;
    const seat = this.seatedVehicle.currentSeat;
    this.seatedVehicle = null;
    if (seat?.exitPos) {
      const ground = this.getWalkableHeight(seat.exitPos.x, seat.exitPos.z, seat.exitPos.y + 0.6);
      this.logicalFootY = ground;
      this.pos.set(seat.exitPos.x, ground + EYE_HEIGHT, seat.exitPos.z);
    }
    this._updateControlVisibility();
    this._syncCamera();
  }

  setMode(mode) {
    if (mode === this.mode) return;
    if (this.seatedVehicle) this.exitSeat();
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
    this.flashlightOn = typeof forceState === 'boolean' ? forceState : !this.flashlightOn;
    this.flashlight.intensity = this.flashlightOn ? 75 : 0;
    if (this.onFlashlightChange) this.onFlashlightChange(this.flashlightOn);
  }

  getWalkableHeight(x, z, currentFootY = Infinity) {
    let terrainSuppressed = false;
    const candidates = [];
    for (let i = 0; i < this.floorZones.length; i++) {
      const zone = this.floorZones[i];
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
    if (this.seatedVehicle) this.exitSeat();
    this.pos.x = x;
    this.pos.z = z;
    const surfaceHint = getTerrainHeight(x, z) + 0.65;
    const ground = this.getWalkableHeight(x, z, surfaceHint);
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
    const dir = new THREE.Vector3();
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
          desktopHint.textContent =
            `Seated in ${this.seatedVehicle.currentSeat.label} · Drag/mouse look · V 1st/3rd view · Q switch seat · E exit car`;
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
        this.toggleFlashlight();
        return;
      }
      if (code === 'KeyV' && this.mode === 'walk') {
        this.togglePerspective();
        return;
      }
      if (code === 'Space' && this.mode === 'walk') {
        e.preventDefault();
        this.jump();
      }
      if (code === 'KeyQ' && this.mode === 'walk' && this.seatedVehicle) {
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

    const maxR = 40;

    if (joyZone && joyBase && joyKnob) {
      joyZone.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          const t = e.changedTouches[0];
          const rect = joyBase.getBoundingClientRect();
          this.joy.active = true;
          this.joy.id = t.identifier;
          this.joy.cx = rect.left + rect.width * 0.5;
          this.joy.cy = rect.top + rect.height * 0.5;
          this._updateJoystick(t.clientX, t.clientY, maxR, joyKnob);
        },
        { passive: false }
      );

      joyZone.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
            if (t.identifier === this.joy.id) {
              this._updateJoystick(t.clientX, t.clientY, maxR, joyKnob);
            }
          }
        },
        { passive: false }
      );

      const resetJoy = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === this.joy.id) {
            this.joy.active = false;
            this.joy.id = null;
            this.joy.x = 0;
            this.joy.y = 0;
            joyKnob.style.transform = 'translate(0px, 0px)';
          }
        }
      };
      joyZone.addEventListener('touchend', resetJoy);
      joyZone.addEventListener('touchcancel', resetJoy);
    }

    if (lookZone) {
      let lastX = 0;
      let lastY = 0;
      lookZone.addEventListener(
        'touchstart',
        (e) => {
          if (this.lookTouchId !== null) return;
          const t = e.changedTouches[0];
          this.lookTouchId = t.identifier;
          lastX = t.clientX;
          lastY = t.clientY;
        },
        { passive: true }
      );

      lookZone.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
            if (t.identifier === this.lookTouchId) {
              const dx = t.clientX - lastX;
              const dy = t.clientY - lastY;
              lastX = t.clientX;
              lastY = t.clientY;
              this.yaw -= dx * 0.0055;
              this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - dy * 0.0055));
            }
          }
        },
        { passive: false }
      );

      const endLook = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === this.lookTouchId) {
            this.lookTouchId = null;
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
      upBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.touchUp = true;
      });
      upBtn.addEventListener('touchend', () => {
        this.touchUp = false;
      });
    }
    if (downBtn) {
      downBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.touchDown = true;
      });
      downBtn.addEventListener('touchend', () => {
        this.touchDown = false;
      });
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
        },
        { passive: false }
      );
      jumpBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastJumpTouch < 450) return;
        this.jump();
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
    this.joy.x = dx / maxR;
    this.joy.y = dy / maxR;
    knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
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
    const cs = this._cellSize;
    const pad = 0.6;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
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

  _resolveCollisions(nx, nz, footYOverride = null) {
    const pad = 0.34;
    const footY = footYOverride ?? this.pos.y - EYE_HEIGHT;
    let x = Math.max(-(WORLD_HALF - 22), Math.min(WORLD_HALF - 22, nx));
    let z = Math.max(-(WORLD_HALF - 22), Math.min(WORLD_HALF - 22, nz));
    const cs = this._cellSize;

    // Two solver passes prevent corner snagging; uses 16m spatial hash grid for O(1) lookup!
    for (let pass = 0; pass < 2; pass++) {
      const gx = Math.floor(x / cs);
      const gz = Math.floor(z / cs);
      const bucket = this._colliderGrid.get((gx + 512) * 1024 + (gz + 512));
      if (!bucket) break;
      for (let i = 0; i < bucket.length; i++) {
        const c = bucket[i];
        if (c.active && !c.active()) continue;
        if (c.minY !== undefined && footY < c.minY) continue;
        if (c.maxY !== undefined && footY > c.maxY) continue;
        const rawDx = x - c.x;
        const rawDz = z - c.z;
        const hx = Math.max(0.14, c.hx) + pad;
        const hz = Math.max(0.14, c.hz) + pad;

        if (c.rotY && Math.abs(c.rotY) > 0.01) {
          // True 2D Oriented Bounding Box (OBB) resolution for rotated buildings!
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
    }
    return { x, z };
  }

  update(dt) {
    if (!this.active || this.modalOpen) {
      this._syncCamera();
      return;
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

    const sprinting =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;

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
      this.pos.lerp(this.seatedVehicle.currentSeat.eyePos, Math.min(1, dt * 14));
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
          seatLabel: this.seatedVehicle.currentSeat.label,
          seatForwardYaw: this.seatedVehicle.currentSeat.forwardYaw,
          seatEyePos: this.seatedVehicle.currentSeat.eyePos,
        });
      }
      this._syncCamera();
      return;
    }

    if (this.mode === 'walk') {
      const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
      const dx = (fwdX * moveFwd + rightX * moveRight) * speed * dt;
      const dz = (fwdZ * moveFwd + rightZ * moveRight) * speed * dt;

      const prevX = this.pos.x;
      const prevZ = this.pos.z;
      const prevFootY = this.logicalFootY;

      // Integrate jump & gravity physics first so airborne feet clear low obstacles & pool rims!
      if (!this.grounded) {
        this.velY -= GRAVITY * dt;
        this.logicalFootY += this.velY * dt;
      } else {
        this.coyoteTime = 0.14;
      }
      if (this.coyoteTime > 0 && !this.grounded) {
        this.coyoteTime = Math.max(0, this.coyoteTime - dt);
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
          this.logicalFootY = groundY;
          this.velY = 0;
          this.grounded = true;
        } else if (this.velY > 0 && groundY > this.logicalFootY + 0.12 && groundY <= this.logicalFootY + 0.72) {
          // Smooth ledge mantle / climb boost when jumping up onto a pool rim or higher ledge!
          this.logicalFootY = groundY;
          this.velY = 0;
          this.grounded = true;
        }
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

    this._syncCamera();
  }

  _syncCamera() {
    if (this.mode === 'aerial') {
      const sinP = Math.sin(this.aerialPhi);
      const cosP = Math.cos(this.aerialPhi);
      const cx = this.aerialTarget.x + this.aerialRadius * sinP * Math.sin(this.aerialTheta);
      const cy = this.aerialTarget.y + this.aerialRadius * cosP;
      const cz = this.aerialTarget.z + this.aerialRadius * sinP * Math.cos(this.aerialTheta);
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(this.aerialTarget);
    } else if (this.mode === 'walk' && this.viewPerspective === 'third') {
      // Smooth 3rd-person over-the-shoulder spring-arm camera with wall collision pull-in!
      const isSeated = !!this.seatedVehicle?.currentSeat;
      const targetDist = isSeated ? 4.3 : 3.25;
      const rightOffset = isSeated ? 0.0 : 0.28;
      const pivotY = isSeated ? this.pos.y + 0.12 : this.logicalFootY + 1.54;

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

      let camDist = targetDist;
      const samples = 5;
      for (let i = 1; i <= samples; i++) {
        const frac = i / samples;
        const testX = this.pos.x + rightX * rightOffset * frac + backX * targetDist * frac;
        const testZ = this.pos.z + rightZ * rightOffset * frac + backZ * targetDist * frac;
        const resolved = this._resolveCollisions(testX, testZ, this.logicalFootY);
        if (Math.hypot(resolved.x - testX, resolved.z - testZ) > 0.14) {
          camDist = Math.max(0.9, targetDist * ((i - 0.65) / samples));
          break;
        }
      }

      const cx = this.pos.x + rightX * rightOffset + backX * camDist;
      const cz = this.pos.z + rightZ * rightOffset + backZ * camDist;
      let cy = pivotY + backY * camDist;
      const minCamY = Math.min(this.logicalFootY + 0.45, getTerrainHeight(cx, cz) + 0.35);
      if (cy < minCamY) cy = minCamY;

      this.camera.position.set(cx, cy, cz);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = 0;
    } else {
      const bob = this.mode === 'walk' && !this.seatedVehicle ? Math.sin(this.bobPhase) * 0.055 : 0;
      this.camera.position.set(this.pos.x, this.pos.y + bob, this.pos.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = 0;
    }

    // Update attached flashlight beam
    if (this.flashlightOn) {
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      this.flashlight.position.copy(this.camera.position);
      this.flashlightTarget.position.copy(this.camera.position).addScaledVector(dir, 14);
    }
  }
}