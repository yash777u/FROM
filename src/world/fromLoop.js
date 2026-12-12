/**
 * FROM Series — Inescapable Town Loop Logic
 *
 * Just like the show, nobody can leave the valley:
 *  - Driving or walking past the North Highway exit loops seamlessly onto the
 *    South Forest Road heading straight back toward Town & Diner (and vice versa).
 *  - Venturing past any deep forest perimeter wraps smoothly onto the opposite
 *    side of the valley, keeping momentum and heading intact.
 */

export const LOOP_LIMIT = 304;
export const LOOP_REENTRY = 292;

let lastLoopToastAt = 0;
let mistClearTimer = null;
let toastClearTimer = null;

/**
 * Checks if (x, z) has crossed the valley boundary and returns the wrapped
 * coordinates + whether a loop occurred + atmospheric message.
 */
export function applyFromWorldLoop(x, z) {
  let looped = false;
  let viaHighway = false;
  let nx = x;
  let nz = z;

  // 1. Canonical Highway Loop: North Highway (-108, -320) <-> South Forest Road (22, 320)
  if (nz < -LOOP_LIMIT && Math.abs(nx - -108) < 36) {
    nx = 22 + (nx - -108) * 0.25;
    nz = LOOP_REENTRY;
    looped = true;
    viaHighway = true;
  } else if (nz > LOOP_LIMIT && Math.abs(nx - 22) < 36) {
    nx = -108 + (nx - 22) * 0.25;
    nz = -LOOP_REENTRY;
    looped = true;
    viaHighway = true;
  } else {
    // 2. Deep Forest / Valley Perimeter Toroidal Wrap
    if (nx < -LOOP_LIMIT) {
      nx = LOOP_REENTRY;
      looped = true;
    } else if (nx > LOOP_LIMIT) {
      nx = -LOOP_REENTRY;
      looped = true;
    }

    if (nz < -LOOP_LIMIT) {
      nz = LOOP_REENTRY;
      looped = true;
    } else if (nz > LOOP_LIMIT) {
      nz = -LOOP_REENTRY;
      looped = true;
    }
  }

  return {
    x: nx,
    z: nz,
    looped,
    viaHighway,
    message: viaHighway
      ? 'The road loops back into town… You cannot leave FROM.'
      : 'The woods turn you back into the valley… There is no way out.',
  };
}

/**
 * Triggers a subtle eerie mist flash, HUD message, and low atmospheric swell
 * whenever the player or their car loops back into the valley.
 */
export function triggerFromLoopEffect(message) {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastLoopToastAt < 1800) return;
  lastLoopToastAt = now;

  if (typeof document !== 'undefined') {
    const mist = document.getElementById('loop-mist-flash');
    if (mist) {
      mist.classList.add('active');
      clearTimeout(mistClearTimer);
      mistClearTimer = setTimeout(() => mist.classList.remove('active'), 950);
    }
    const toast = document.getElementById('loop-toast');
    if (toast) {
      toast.textContent = message;
      toast.classList.add('visible');
      clearTimeout(toastClearTimer);
      toastClearTimer = setTimeout(() => toast.classList.remove('visible'), 3600);
    }
  }

  // Subtle low eerie chord swell if Web Audio is active
  const ctx = typeof window !== 'undefined' ? window.__FROM_WORLD__?.soundscape?.ctx : null;
  if (ctx && ctx.state === 'running') {
    const t = ctx.currentTime;
    for (const freq of [110, 164.81]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + 1.4);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 1.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.55);
    }
  }
}
