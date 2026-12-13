import * as THREE from 'three';
import { LANDMARKS } from '../data/townLayout.js';
import { getLandmarkBaseHeight, getTerrainHeight } from './terrain.js';
import { triggerFromLoopEffect } from './fromLoop.js';

/**
 * Procedural carved slate-stone FROM Talisman rune texture (matching the hanging talisman!).
 */
function createTalismanTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 160;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#5c6469';
  ctx.fillRect(0, 0, 128, 160);
  // Subtle weathered stone grain
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect((i * 37) % 128, (i * 53) % 160, 4, 4);
  }
  // Etched dark rune-tree & radial FROM glyphs
  ctx.strokeStyle = '#1b2024';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(64, 42, 11, 0, Math.PI * 2);
  ctx.moveTo(64, 54);
  ctx.lineTo(64, 132);
  ctx.moveTo(42, 74);
  ctx.lineTo(64, 60);
  ctx.lineTo(86, 74);
  ctx.moveTo(38, 98);
  ctx.lineTo(64, 82);
  ctx.lineTo(90, 98);
  ctx.moveTo(46, 122);
  ctx.lineTo(64, 108);
  ctx.lineTo(82, 122);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedTalismanGeo = null;
let sharedTalismanMat = null;
let sharedCordMat = null;
let sharedGlintTex = null;

/**
 * Crisp 4-point coin-like star glint texture for intermittent collectible shine.
 */
function createGlintTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  // Soft bright center core
  const rad = ctx.createRadialGradient(32, 32, 0, 32, 32, 18);
  rad.addColorStop(0, 'rgba(255,252,235,1)');
  rad.addColorStop(0.35, 'rgba(255,240,195,0.55)');
  rad.addColorStop(1, 'rgba(255,240,195,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 64, 64);

  // Crisp 4-point diamond star rays (like sunlight glinting off a coin!)
  ctx.fillStyle = 'rgba(255,254,242,0.95)';
  ctx.beginPath();
  ctx.moveTo(32, 2);
  ctx.lineTo(35, 29);
  ctx.lineTo(62, 32);
  ctx.lineTo(35, 35);
  ctx.lineTo(32, 62);
  ctx.lineTo(29, 35);
  ctx.lineTo(2, 32);
  ctx.lineTo(29, 29);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTalismanMesh(withCoinGlint = false) {
  if (!sharedTalismanGeo) {
    // Original weathered dark carved slate rock (authentic FROM stone structure)
    sharedTalismanGeo = new THREE.CylinderGeometry(0.135, 0.125, 0.05, 11);
    sharedTalismanGeo.rotateX(Math.PI * 0.5);
    sharedTalismanGeo.scale(0.88, 1.28, 1.0);
    sharedTalismanMat = new THREE.MeshStandardMaterial({
      map: createTalismanTexture(),
      emissive: new THREE.Color(0xfff1cc),
      emissiveIntensity: 0.0,
      roughness: 0.86,
      metalness: 0.14,
    });
    sharedCordMat = new THREE.MeshStandardMaterial({ color: 0x8b7355, roughness: 0.96 });
    sharedGlintTex = createGlintTexture();
  }

  const g = new THREE.Group();
  g.userData.dynamic = true;
  const stone = new THREE.Mesh(sharedTalismanGeo, sharedTalismanMat);
  stone.castShadow = true;
  g.add(stone);

  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.011, 6, 10), sharedCordMat);
  loop.position.y = 0.19;
  g.add(loop);

  if (withCoinGlint) {
    const glintMat = new THREE.SpriteMaterial({
      map: sharedGlintTex,
      color: 0xfff6dc,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glint = new THREE.Sprite(glintMat);
    glint.position.set(0.05, 0.06, 0.07);
    glint.scale.setScalar(0.001);
    glint.userData.isGlint = true;
    g.add(glint);
    g.userData.glintSprite = glint;
  }

  return g;
}

/**
 * Manages Collectible & Placeable FROM Talismans across the entire town:
 * - 10 Talismans hidden in distinct landmarks (ONLY 1 at Colony House main gate!)
 * - Can hang/place & take back Talismans on ALL building gates/doors AND inside EVERY car!
 */
export class TalismanManager {
  constructor(scene, allDoors, controller) {
    this.scene = scene;
    this.controller = controller;
    this.inventoryCount = 0;
    this.activeAction = null;

    this.root = new THREE.Group();
    this.root.name = 'FromTalismans';
    this.scene.add(this.root);

    this.countEl = document.getElementById('talisman-count');
    this.mobileCountEl = document.getElementById('mobile-talisman-count');
    this.promptBtn = document.getElementById('talisman-prompt');
    this.promptText = document.getElementById('talisman-prompt-text');

    // Helper: attach a hung Talisman directly onto a door's swinging pivot so it moves WITH the door!
    const attachMeshToGateSlot = (slot) => {
      const m = createTalismanMesh(true);
      if (slot.pivot) {
        const prevRot = slot.pivot.rotation.y;
        slot.pivot.rotation.y = 0;
        slot.pivot.updateWorldMatrix(true, false);
        const localPos = slot.pivot.worldToLocal(slot.worldPos.clone());
        // Offset 0.075m onto the door face so it hangs flush on the wood without clipping
        localPos.z += 0.075;
        m.position.copy(localPos);
        slot.pivot.add(m);
        slot.pivot.rotation.y = prevRot;
        slot.pivot.updateWorldMatrix(true, false);
      } else {
        m.position.copy(slot.worldPos);
        this.root.add(m);
      }
      slot.mesh = m;
    };

    // 1. Build Placeable Gate Slots on ALL Building Gates/Doors (attached to door.pivot!)
    this.gateSlots = [];
    for (let i = 0; i < allDoors.length; i++) {
      const d = allDoors[i];
      if (
        !d?.worldPos ||
        d.isVehicleSeat ||
        d.isLightSwitch ||
        d.isCurtain ||
        d.isPortal ||
        d.isBed ||
        d.isNpc ||
        d.isWeapon ||
        d.isCorpse
      ) {
        continue;
      }
      const lbl = (d.label || '').toLowerCase();
      if (/curtain|radio|drawer|cabinet|dresser|desk|chest|light|switch/i.test(lbl)) continue;

      const isColonyMainGate = d.id === 'colony_main_front_door';
      const slotPos = d.worldPos.clone();
      slotPos.y += 0.35;

      const slot = {
        id: `gate_${d.id || i}`,
        label: d.label || 'Gate',
        worldPos: slotPos,
        pivot: d.pivot || null,
        hasTalisman: isColonyMainGate, // ONLY ONE Talisman starts at Colony House gate!
        mesh: null,
      };
      if (slot.hasTalisman) {
        attachMeshToGateSlot(slot);
      }
      this.gateSlots.push(slot);
    }
    this._attachMeshToGateSlot = attachMeshToGateSlot;

    // 2. Spawn 9 Hidden Collectible Talismans across Other Town Landmarks (10 total including Colony Gate!)
    this.pickups = [];
    const byId = (id) => LANDMARKS.find((l) => l.id === id);
    const addPickup = (id, label, lmId, lx, ly, lz) => {
      const lm = byId(lmId);
      if (!lm) return;
      const baseY = getLandmarkBaseHeight(lmId);
      const cosR = Math.cos(lm.rotY || 0);
      const sinR = Math.sin(lm.rotY || 0);
      const wx = lm.x + lx * cosR + lz * sinR;
      const wz = lm.z - lx * sinR + lz * cosR;
      const wy = ly === null ? getTerrainHeight(wx, wz) + 0.65 : baseY + ly;
      const mesh = createTalismanMesh(true);
      mesh.position.set(wx, wy, wz);
      this.root.add(mesh);
      this.pickups.push({
        id,
        label,
        lmId,
        baseY: wy,
        worldPos: new THREE.Vector3(wx, wy, wz),
        collected: false,
        mesh,
      });
    };

    addPickup('tal_post_office', "Boyd's Office Talisman", 'post_office', 0.4, 1.35, -1.8);
    addPickup('tal_diner_storage', 'Diner Storage Talisman', 'diner', -2.2, 1.5, -7.2);
    addPickup('tal_church_altar', 'Church Altar Talisman', 'church', -0.5, 1.55, -5.7);
    addPickup('tal_church_bunker', 'Secret Bunker Talisman', 'church', -2.1, -2.05, -13.45);
    addPickup('tal_grey_house', 'Grey House Talisman', 'grey_house', 3.4, 4.75, 2.2);
    addPickup('tal_liu_house', 'Liu House Talisman', 'liu_house', 1.85, 1.55, -2.65);
    addPickup('tal_junkyard', 'Scrapyard Talisman', 'car_graveyard', -18.2, null, 8.5);
    addPickup('tal_lake_pier', 'Forest Lake Pier Talisman', 'brundles_lake', 0.0, 0.35, 9.4);
    addPickup('tal_farway_tree', 'Farway Tree Talisman', 'farway_tree', 0.0, 1.35, 2.1);

    // 3. Distribute 6 Additional Hidden Talismans deep in the Forest!
    const addWorldPickup = (id, label, wx, wz) => {
      const wy = getTerrainHeight(wx, wz) + 0.65;
      const mesh = createTalismanMesh(true);
      mesh.position.set(wx, wy, wz);
      this.root.add(mesh);
      this.pickups.push({
        id,
        label,
        lmId: 'forest',
        baseY: wy,
        worldPos: new THREE.Vector3(wx, wy, wz),
        collected: false,
        mesh,
      });
    };
    addWorldPickup('tal_forest_nw_cairn', 'NW Forest Cairn Talisman', -155, -135);
    addWorldPickup('tal_forest_north_ridge', 'North Woods Ridge Talisman', 12, -210);
    addWorldPickup('tal_forest_ne_stream', 'NE Clinic Forest Talisman', 168, -142);
    addWorldPickup('tal_forest_east_barn', 'East Barn Woods Talisman', 172, 28);
    addWorldPickup('tal_forest_sw_cave', 'SW Cave Ridge Talisman', -158, 128);
    addWorldPickup('tal_forest_south_pine', 'South Forest Trail Talisman', -42, 198);

    this._bindEvents();
    this._syncHUD();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (
        e.code === 'KeyT' &&
        this.controller?.active &&
        !this.controller.modalOpen &&
        !this.controller.isDead &&
        !this.controller.cutsceneActive
      ) {
        this.performAction();
      }
    });
    if (this.promptBtn) {
      let lastTouch = 0;
      this.promptBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastTouch = performance.now();
          this.performAction();
        },
        { passive: false }
      );
      this.promptBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastTouch < 750) return;
        this.performAction();
      });
    }
  }

  _syncHUD() {
    if (this.countEl) {
      this.countEl.textContent = `${this.inventoryCount}`;
    }
    if (this.mobileCountEl) {
      this.mobileCountEl.textContent = `${this.inventoryCount}`;
    }
  }

  performAction() {
    if (!this.activeAction) return false;
    const act = this.activeAction;

    if (act.type === 'pickup') {
      act.target.collected = true;
      act.target.mesh.visible = false;
      this.inventoryCount++;
      this.controller?.triggerCharacterAction?.('drawer');
    } else if (act.type === 'hang_gate' && this.inventoryCount > 0) {
      const slot = act.target;
      slot.hasTalisman = true;
      if (!slot.mesh) {
        this._attachMeshToGateSlot(slot);
      }
      slot.mesh.visible = true;
      this.inventoryCount--;
      this.controller?.triggerCharacterAction?.('door');
    } else if (act.type === 'take_gate') {
      const slot = act.target;
      slot.hasTalisman = false;
      if (slot.mesh) slot.mesh.visible = false;
      this.inventoryCount++;
      this.controller?.triggerCharacterAction?.('door');
    } else if (act.type === 'hang_car' && this.inventoryCount > 0) {
      const vg = act.target;
      vg.userData.hasCarTalisman = true;
      const isTruck = (vg.name || '').toLowerCase().includes('truck');
      if (!vg.userData.carTalismanMesh) {
        const m = createTalismanMesh(true);
        // Hang right beneath rearview mirror / upper center windshield inside car or truck!
        if (isTruck) {
          m.position.set(0, 1.62, 0.5);
        } else {
          m.position.set(0, 1.24, 0.6);
        }
        m.scale.setScalar(0.75);
        m.userData.isTalisman = true;
        vg.add(m);
        vg.userData.carTalismanMesh = m;
      }
      vg.userData.carTalismanMesh.visible = true;
      vg.userData.carTalismanMesh.userData.isTalisman = true;
      this.inventoryCount--;
      triggerFromLoopEffect('Talisman hung inside car — Night Creatures cannot enter while you stay inside!');
    } else if (act.type === 'take_car') {
      const vg = act.target;
      vg.userData.hasCarTalisman = false;
      if (vg.userData.carTalismanMesh) {
        vg.userData.carTalismanMesh.visible = false;
        vg.userData.carTalismanMesh.userData.isTalisman = false;
      }
      this.inventoryCount++;
      triggerFromLoopEffect('Removed Talisman from car — Vehicle is no longer protected!');
    }

    this._syncHUD();
    return true;
  }

  /**
   * Returns all Talisman locations & live status for the Developer Settings locator list.
   */
  getDevLocations() {
    const list = [];
    for (let i = 0; i < this.gateSlots.length; i++) {
      const s = this.gateSlots[i];
      if (s.hasTalisman) {
        list.push({
          label: `${s.label} (Hung)`,
          x: Math.round(s.worldPos.x),
          z: Math.round(s.worldPos.z),
          status: 'Hung',
        });
      }
    }
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      list.push({
        label: p.label,
        x: Math.round(p.worldPos.x),
        z: Math.round(p.worldPos.z),
        status: p.collected ? 'Taken' : 'Hidden',
      });
    }
    return list;
  }

  get carriedCount() {
    return this.inventoryCount;
  }

  hasTalismanNear(x, z, radius = 26) {
    for (let i = 0; i < this.gateSlots.length; i++) {
      const s = this.gateSlots[i];
      if (!s.hasTalisman) continue;
      if (Math.hypot(s.worldPos.x - x, s.worldPos.z - z) <= radius) return true;
    }
    return false;
  }

  findNearestLoosePickup(x, z, maxRadius = 110) {
    let best = null;
    let bestD = maxRadius;
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (p.collected) continue;
      const d = Math.hypot(p.worldPos.x - x, p.worldPos.z - z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  npcPickupTalisman(pickup) {
    if (!pickup || pickup.collected) return false;
    pickup.collected = true;
    if (pickup.mesh) pickup.mesh.visible = false;
    return true;
  }

  findNearestUnprotectedGateSlot(x, z, maxRadius = 26) {
    let best = null;
    let bestD = maxRadius;
    for (let i = 0; i < this.gateSlots.length; i++) {
      const s = this.gateSlots[i];
      if (s.hasTalisman) continue;
      const d = Math.hypot(s.worldPos.x - x, s.worldPos.z - z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  npcHangTalismanOnSlot(slot) {
    if (!slot || slot.hasTalisman) return false;
    slot.hasTalisman = true;
    if (!slot.mesh) {
      this._attachMeshToGateSlot(slot);
    }
    if (slot.mesh) slot.mesh.visible = true;
    return true;
  }

  getSafeTalismanGatePositions() {
    const out = [];
    for (let i = 0; i < this.gateSlots.length; i++) {
      const s = this.gateSlots[i];
      if (s.hasTalisman) out.push(s.worldPos);
    }
    return out;
  }

  removeNearestGateTalisman(x, z, radius = 14) {
    let best = null;
    let bestD = radius;
    for (let i = 0; i < this.gateSlots.length; i++) {
      const s = this.gateSlots[i];
      if (!s.hasTalisman) continue;
      const d = Math.hypot(s.worldPos.x - x, s.worldPos.z - z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    if (best) {
      best.hasTalisman = false;
      if (best.mesh) {
        best.mesh.parent?.remove(best.mesh);
        best.mesh = null;
      }
      this.inventoryCount += 1;
      this._syncHUD();
      return best;
    }
    return null;
  }

  update(playerPos, isWalkMode, elapsed = 0) {
    // Keep carved stone authentic & grounded; trigger sudden crisp coin-like glint every ~3.4s!
    const updateGlint = (mesh, phaseOffset) => {
      const glint = mesh?.userData?.glintSprite;
      if (!glint) return;
      const cycle = (elapsed + phaseOffset) % 3.4;
      if (cycle < 0.42) {
        // Sharp flash peak at 0.16s, fades out by 0.42s
        const t = cycle < 0.16 ? cycle / 0.16 : 1 - (cycle - 0.16) / 0.26;
        const flash = t * t;
        glint.material.opacity = flash * 0.95;
        const sz = 0.22 + flash * 0.62;
        glint.scale.set(sz, sz, 1);
      } else {
        glint.material.opacity = 0;
        glint.scale.set(0.001, 0.001, 1);
      }
    };

    const sway = Math.sin(elapsed * 1.6) * 0.05;
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      if (!p.collected) {
        updateGlint(p.mesh, i * 0.73);
      }
    }
    for (let i = 0; i < this.gateSlots.length; i++) {
      const g = this.gateSlots[i];
      if (g.hasTalisman && g.mesh) {
        g.mesh.rotation.z = sway;
        updateGlint(g.mesh, i * 0.51 + 1.1);
      }
    }

    this.activeAction = null;
    if (!isWalkMode || !this.controller?.active) {
      this.promptBtn?.classList.add('hidden');
      return;
    }

    // 1. Inside ANY car -> Hang or Take Talisman from rearview mirror!
    const seatedCar = this.controller.seatedVehicle?.vehicleGroup;
    if (seatedCar) {
      if (seatedCar.userData.hasCarTalisman) {
        this.activeAction = { type: 'take_car', target: seatedCar, text: 'Take Car Talisman' };
      } else if (this.inventoryCount > 0) {
        this.activeAction = { type: 'hang_car', target: seatedCar, text: 'Hang Talisman in Car' };
      }
    } else {
      // 2. Check nearby loose collectible Talismans first
      let bestDist = 3.2;
      for (let i = 0; i < this.pickups.length; i++) {
        const p = this.pickups[i];
        if (p.collected) continue;
        const d = p.worldPos.distanceTo(playerPos);
        if (d < bestDist) {
          bestDist = d;
          this.activeAction = { type: 'pickup', target: p, text: `Take ${p.label}` };
        }
      }

      // 3. Otherwise check nearby building gates/doors to Hang or Take a Talisman!
      if (!this.activeAction) {
        let bestGateDist = 3.5;
        for (let i = 0; i < this.gateSlots.length; i++) {
          const s = this.gateSlots[i];
          const d = s.worldPos.distanceTo(playerPos);
          if (d < bestGateDist) {
            if (s.hasTalisman) {
              bestGateDist = d;
              this.activeAction = { type: 'take_gate', target: s, text: `Take Talisman (${s.label})` };
            } else if (this.inventoryCount > 0) {
              bestGateDist = d;
              this.activeAction = { type: 'hang_gate', target: s, text: `Hang Talisman (${s.label})` };
            }
          }
        }
      }
    }

    if (this.promptBtn) {
      if (this.activeAction) {
        this.promptBtn.classList.remove('hidden');
        if (this.promptText) this.promptText.textContent = this.activeAction.text;
      } else {
        this.promptBtn.classList.add('hidden');
      }
    }
  }
}
