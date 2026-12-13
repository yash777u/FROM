import * as THREE from 'three';
import { getLandmarkBaseHeight, getTerrainHeight } from './terrain.js';
import { triggerFromLoopEffect } from './fromLoop.js';

/**
 * Interactive Beds across Fromville (aligned with real indoor bed meshes):
 * - Safe Sleep (Daytime OR Nighttime inside a Talisman-protected, closed shelter):
 *   fades screen & automatically skips the night to 06:15 AM Dawn, restoring HP & Stamina!
 * - Unsafe Sleep (Nighttime without a Talisman or with door left wide open):
 *   a Night Creature slips into the room wearing its smiling human face, then morphs into
 *   its horrifying FROM monster face and triggers the Horror Grab & Eating sequence!
 */
const BED_SPOTS = [
  { label: 'Colony House 2F Bedroom Bed', lmId: 'colony_house', x: -53.5, yOff: 5.3, z: -147.2 },
  { label: 'Colony House Moon Suite Bed', lmId: 'colony_house', x: -38.45, yOff: 5.3, z: -139.45 },
  { label: 'Colony House 3F Loft Bed', lmId: 'colony_house', x: -39.15, yOff: 9.1, z: -148.15 },
  { label: 'Clinic Ward Bed', lmId: 'clinic', x: 116.16, yOff: 1.45, z: -92.15 },
  { label: 'Clinic Basement Cot', lmId: 'clinic', x: 111.7, yOff: -2.1, z: -114.72 },
  { label: 'Post Office Cell Cot', lmId: 'post_office', x: 26.55, yOff: 0.95, z: 90.28 },
  { label: "Grand Rapids Bus Bunk", lmId: 'bus', x: 1.8, yOff: 1.65, z: 96.8 },
  { label: "Matthews' House Upstairs Bed", lmId: 'matthews_house', x: -30.8, yOff: 4.5, z: 88.85 },
  { label: "Liu's House Upstairs Bed", lmId: 'liu_house', x: 28.8, yOff: 4.5, z: 44.15 },
];

export class BedManager {
  constructor(doorsList, atmosphere, talismans, monsters) {
    this.doorsList = doorsList;
    this.atmosphere = atmosphere;
    this.talismans = talismans;
    this.monsters = monsters;
    this.sleeping = false;
    this.beds = [];

    for (let i = 0; i < BED_SPOTS.length; i++) {
      const b = BED_SPOTS[i];
      const baseY = b.lmId ? getLandmarkBaseHeight(b.lmId) : getTerrainHeight(b.x, b.z);
      const worldPos = new THREE.Vector3(b.x, baseY + b.yOff, b.z);
      const interactable = {
        isBed: true,
        maxRange: 2.35,
        label: b.label,
        worldPos,
        getPromptText: () => {
          const clk = this.atmosphere?.getClockState?.();
          return clk?.isNight || clk?.isDusk
            ? `Sleep on ${b.label} (Skip Night)`
            : `Rest on ${b.label}`;
        },
        toggle: (ctrl) => this.trySleep(b, ctrl),
      };
      this.beds.push(interactable);
      if (Array.isArray(this.doorsList)) {
        this.doorsList.push(interactable);
      }
    }
  }

  _isBedSafeAtNight(bed) {
    // 1. Check if any placed/hanging Talisman is protecting this building/bus (within 28m)
    const hasTalisman = this.talismans?.hasTalismanNear?.(bed.x, bed.z, 28) ?? false;
    if (!hasTalisman) return false;

    // 2. Check if any exterior door belonging to this building (within 15m) was left wide open
    if (Array.isArray(this.doorsList)) {
      for (let i = 0; i < this.doorsList.length; i++) {
        const d = this.doorsList[i];
        if (
          !d ||
          d.isBed ||
          d.isNpc ||
          d.isVehicleSeat ||
          d.isSeat ||
          d.isCorpse ||
          d.isWeapon ||
          d.isTalisman ||
          d.isLightSwitch ||
          d.isCurtain ||
          d.isPortal ||
          !d.worldPos
        ) {
          continue;
        }
        if (/curtain|drawer|cabinet|dresser|desk|chest|radio|light|switch|cell|bedroom|bathroom|closet|interior|attic|loft|storage|bath/i.test(d.label || '')) {
          continue;
        }
        if (d.isOpen && Math.hypot(d.worldPos.x - bed.x, d.worldPos.z - bed.z) < 15) {
          return false;
        }
      }
    }
    return true;
  }

  trySleep(bed, controller) {
    if (this.sleeping || !controller || controller.isDead || controller.horrorGrab) return;
    if (controller.seatedVehicle) controller.exitSeat();
    controller._resetTouchInputs?.();
    controller.keys?.clear?.();
    const clk = this.atmosphere?.getClockState?.();
    const isDark = !!(clk?.isNight || clk?.isDusk);
    const isSafe = !isDark || this._isBedSafeAtNight(bed);

    this.sleeping = true;
    controller.cutsceneActive = true;

    const overlay = typeof document !== 'undefined' ? document.getElementById('sleep-overlay') : null;
    const textEl = typeof document !== 'undefined' ? document.getElementById('sleep-text') : null;
    if (textEl) {
      textEl.textContent = isSafe
        ? isDark
          ? 'Talisman holds the dark at bay… Sleeping until dawn…'
          : 'Resting safely on the bed…'
        : 'You drift off without a Talisman… Something opens the door…';
    }
    overlay?.classList.add('active');

    setTimeout(() => {
      overlay?.classList.remove('active');
      controller.cutsceneActive = false;
      this.sleeping = false;

      if (isSafe) {
        const nextClk = this.atmosphere?.skipToDawn?.();
        controller.healPlayer?.(40);
        controller.stamina = controller.maxStamina;
        controller.exhausted = false;
        triggerFromLoopEffect(
          isDark
            ? `Survived the night! Welcome to Day ${nextClk?.day ?? 2} (${nextClk?.timeStr ?? '06:15'}).`
            : 'Rested — Health & Stamina restored.'
        );
      } else {
        // UNSAFE SLEEP AMBUSH: Monster appears as smiling human face, then morphs into FROM creature & eats you!
        const creature = this.monsters?.spawnBedAmbush?.(controller);
        if (creature) {
          controller.startHorrorGrab?.(creature, 88, 2.9, true);
        }
      }
    }, 1150);
  }
}
