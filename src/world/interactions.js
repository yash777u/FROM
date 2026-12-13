/**
 * Reusable World Interaction Manager (Doors, Curtains, Enterable Vehicle Seats & Props)
 * Works seamlessly on both Laptop ([E] key / click prompt) and Phone (floating tap prompt).
 */
export class InteractionManager {
  constructor(doors, soundscape, controller = null) {
    this.doors = doors;
    this.soundscape = soundscape;
    this.controller = controller;
    this.activeTarget = null;

    this.promptBtn = document.getElementById('interact-prompt');
    this.promptKey = document.getElementById('interact-key');
    this.promptText = document.getElementById('interact-text');

    this.isTouch =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920;

    if (this.promptKey) {
      this.promptKey.textContent = this.isTouch ? '●' : 'E';
    }

    window.addEventListener('resize', () => {
      this.isTouch =
        'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920;
      if (this.promptKey) {
        this.promptKey.textContent = this.isTouch ? '●' : 'E';
      }
      if (this.activeTarget) {
        this._syncPromptText();
      }
    });

    if (this.promptBtn) {
      let lastTouchMs = 0;
      this.promptBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastTouchMs = performance.now();
          this.interact();
        },
        { passive: false }
      );
      this.promptBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastTouchMs < 750) return;
        this.interact();
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyE' && this.activeTarget) {
        this.interact();
      }
    });
  }

  _getController() {
    return this.controller || window.__FROM_WORLD__?.controller || null;
  }

  _playDoorSound(isOpen, hasChime, isVehicle = false) {
    if (!this.soundscape || !this.soundscape.ctx || !this.soundscape.enabled) return;
    const ctx = this.soundscape.ctx;
    const now = ctx.currentTime;

    // Subtle latch click or heavier car door thud
    const click = ctx.createOscillator();
    const clickGain = ctx.createGain();
    click.type = isVehicle ? 'sine' : 'triangle';
    click.frequency.setValueAtTime(isVehicle ? (isOpen ? 135 : 95) : isOpen ? 240 : 165, now);
    click.frequency.exponentialRampToValueAtTime(isVehicle ? 42 : 75, now + (isVehicle ? 0.14 : 0.08));
    clickGain.gain.setValueAtTime(isVehicle ? 0.2 : 0.12, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + (isVehicle ? 0.15 : 0.09));
    click.connect(clickGain);
    clickGain.connect(ctx.destination);
    click.start(now);
    click.stop(now + (isVehicle ? 0.16 : 0.1));

    // Iconic retro metal Diner front-door bell chime!
    if (hasChime && isOpen) {
      const bell = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(1480, now + 0.04);
      bellGain.gain.setValueAtTime(0.075, now + 0.04);
      bellGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.65);
      bell.connect(bellGain);
      bellGain.connect(ctx.destination);
      bell.start(now + 0.04);
      bell.stop(now + 0.68);
    }
  }

  interact() {
    const ctrl = this._getController();
    if (
      !ctrl?.active ||
      ctrl.modalOpen ||
      ctrl.cutsceneActive ||
      ctrl.isDead ||
      ctrl.horrorGrab ||
      ctrl.hypnotized ||
      ctrl.mode !== 'walk'
    ) {
      return;
    }
    // If seated in a vehicle, pressing [E] / tapping always exits the current seat cleanly!
    if (ctrl?.seatedVehicle) {
      const seat = ctrl.seatedVehicle.currentSeat;
      seat?.pulseDoor?.();
      ctrl.exitSeat();
      this._playDoorSound(false, false, true);
      this._syncPromptText();
      return;
    }

    if (!this.activeTarget) return;
    const nowOpen = this.activeTarget.toggle(ctrl);
    if (!this.activeTarget.isVehicleSeat) {
      const lbl = (this.activeTarget.label || '').toLowerCase();
      const actionType = lbl.includes('curtain')
        ? 'curtain'
        : lbl.includes('drawer') || lbl.includes('cabinet') || lbl.includes('dresser') || lbl.includes('desk') || lbl.includes('chest')
        ? 'drawer'
        : 'door';
      ctrl?.triggerCharacterAction?.(actionType);
    }
    this._playDoorSound(nowOpen, this.activeTarget.chime, !!this.activeTarget.isVehicleSeat);
    this._syncPromptText();
  }

  _syncPromptText() {
    if (!this.promptText) return;
    const ctrl = this._getController();
    if (ctrl?.seatedVehicle?.currentSeat) {
      const seatName = ctrl.seatedVehicle.currentSeat.label;
      this.promptText.textContent = this.isTouch
        ? `Exit ${seatName}`
        : `Exit ${seatName} (Q switch seat)`;
      return;
    }
    if (!this.activeTarget) return;
    if (typeof this.activeTarget.getPromptText === 'function') {
      this.promptText.textContent = this.activeTarget.getPromptText(ctrl);
      return;
    }
    const verb = this.activeTarget.isOpen ? 'Close' : 'Open';
    const label = this.isTouch
      ? this.activeTarget.shortLabel || this.activeTarget.label
      : this.activeTarget.label;
    this.promptText.textContent = `${verb} ${label}`;
  }

  update(playerPos, cameraMode, modalOpen) {
    if (cameraMode !== 'walk' || modalOpen) {
      this.activeTarget = null;
      this.promptBtn?.classList.add('hidden');
      return;
    }

    const ctrl = this._getController();
    if (ctrl?.seatedVehicle?.currentSeat) {
      this.activeTarget = { isVehicleSeat: true, label: ctrl.seatedVehicle.currentSeat.label };
      this._syncPromptText();
      this.promptBtn?.classList.remove('hidden');
      return;
    }

    let closestPrimary = null;
    let minPrimaryD = 3.15;
    let closestCurtain = null;
    let minCurtainD = 1.8;

    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (!d || !d.worldPos) continue;
      const maxYDiff = d.isPortal ? 2.1 : 1.95;
      if (Math.abs(playerPos.y - d.worldPos.y) > maxYDiff) continue;
      if (d.canInteract && !d.canInteract(playerPos)) continue;
      const dist = Math.hypot(playerPos.x - d.worldPos.x, playerPos.z - d.worldPos.z);
      const maxRange = d.maxRange ?? (d.isVehicleSeat ? 2.55 : d.isCurtain ? 1.75 : 3.15);
      if (dist >= maxRange) continue;
      if (
        (d.isVehicleSeat || d.isBed || d.isNpc || d.isWeapon) &&
        ctrl?.isLineBlockedByWall?.(
          playerPos.x,
          playerPos.z,
          d.worldPos.x,
          d.worldPos.z,
          ctrl.logicalFootY ?? playerPos.y - 1.72
        )
      ) {
        continue;
      }
      if (d.isCurtain) {
        if (dist < minCurtainD) {
          minCurtainD = dist;
          closestCurtain = d;
        }
      } else if (dist < minPrimaryD) {
        minPrimaryD = dist;
        closestPrimary = d;
      }
    }

    const closest = closestPrimary || closestCurtain;

    if (closest) {
      if (this.activeTarget !== closest) {
        this.activeTarget = closest;
        this._syncPromptText();
      }
      this.promptBtn?.classList.remove('hidden');
    } else {
      this.activeTarget = null;
      this.promptBtn?.classList.add('hidden');
    }
  }
}