import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';
import { triggerFromLoopEffect } from './fromLoop.js';

/**
 * Interactive Beds across Fromville:
 * - Safe Sleep (Daytime OR Nighttime inside a Talisman-protected, closed shelter):
 *   fades screen & automatically skips the night to 06:15 AM Dawn, restoring HP & Stamina!
 * - Unsafe Sleep (Nighttime without a Talisman or with door left wide open):
 *   a Night Creature slips into the room wearing its smiling human face, then morphs into
 *   its horrifying FROM monster face and triggers the Horror Grab & Eating sequence!
 */
const BED_SPOTS = [
  { label: 'Colony House Ground Bed', x: -35, yOff: 1.0, z: -151 },
  { label: 'Colony House Upper Room (Ellis & Fatima)', x: -24, yOff: 8.6, z: -151 },
  { label: 'Clinic Ward Bed', x: 109, yOff: 1.0, z: -102 },
  { label: 'Clinic Basement Cot', x: 111, yOff: -2.8, z: -110 },
  { label: 'Post Office Sheriff Cot', x: 13, yOff: 1.0, z: 81 },
  { label: "Randall's Bus Bunk", x: -49, yOff: 1.6, z: 48 },
  { label: 'Town House Bed (North)', x: -28, yOff: 1.0, z: 96 },
  { label: 'Town House Bed (East)', x: 44, yOff: 1.0, z: 92 },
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
      const baseY = getTerrainHeight(b.x, b.z);
      const worldPos = new THREE.Vector3(b.x, baseY + b.yOff, b.z);
      const interactable = {
        isBed: true,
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

    // 2. Check if any exterior door belonging to this building (within 18m) was left wide open
    if (Array.isArray(this.doorsList)) {
      for (let i = 0; i < this.doorsList.length; i++) {
        const d = this.doorsList[i];
        if (!d || d.isBed || d.isNpc || d.isSeat || d.isCorpse || d.isWeapon || d.isTalisman || !d.worldPos) continue;
        if (d.isOpen && Math.hypot(d.worldPos.x - bed.x, d.worldPos.z - bed.z) < 18) {
          return false;
        }
      }
    }
    return true;
  }

  trySleep(bed, controller) {
    if (this.sleeping || !controller || controller.isDead || controller.horrorGrab) return;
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
