import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const SCREENSHOT_DIR =
  '/home/yogesh/.gemini/antigravity/brain/c9932f0f-633a-4bb7-8aaf-9b84ab584111/scratch';

const PREVIEW_PORT = 4173;
const CDP_PORT = 9223;
const BASE_URL = `http://127.0.0.1:${PREVIEW_PORT}/`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function waitForHttp(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
    } catch (err) {
      lastErr = err;
    }
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${url}: ${lastErr?.message || 'not ready'}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.errors = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id) {
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) entry.reject(new Error(`${entry.method}: ${msg.error.message}`));
          else entry.resolve(msg.result);
        }
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const det = msg.params?.exceptionDetails;
        const text = det?.exception?.description || det?.text || 'Unknown Runtime exception';
        this.errors.push(`Runtime.exceptionThrown: ${text}`);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        const args = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        this.errors.push(`console.error: ${args}`);
      }
    });
  }

  async connect() {
    await this.ready;
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const msg =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        'Eval exception';
      throw new Error(`Page eval error: ${msg}`);
    }
    return res.result?.value;
  }

  close() {
    try {
      this.ws.close();
    } catch (_) {}
  }
}

async function waitForPageEval(cdp, fnExpr, timeoutMs = 30000, pollMs = 150) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await cdp.eval(fnExpr);
    if (val) return val;
    await sleep(pollMs);
  }
  throw new Error(`Timed out waiting for condition: ${fnExpr}`);
}

const AUDIT_SCRIPT = `(label) => {
  const selector = [
    '#mobile-vitals-pill',
    '.layer-pill',
    '.zone-card',
    '#player-hp-hud',
    '#objective-card',
    '#weapon-hud',
    '.hud-center-compass',
    '#btn-mobile-menu',
    '#minimap-btn',
    '#hud-toolbar',
    '#interact-prompt',
    '#talisman-prompt',
    '#joystick-zone',
    '#touch-actions .touch-fab',
    '.veh-top-row',
    '.veh-steer-group',
    '.veh-mid-group',
    '.veh-pedal-group',
    '#npc-dialogue-box',
    '#desktop-hint',
    '.loop-toast.visible',
    '#story-banner:not(.hidden)'
  ].join(', ');

  const isVisible = (el) => {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.01) {
        return false;
      }
      cur = cur.parentElement;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };

  const describe = (el) => {
    const id = el.id ? '#' + el.id : '';
    const cls = typeof el.className === 'string'
      ? el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2).map((c) => '.' + c).join('')
      : '';
    return (el.tagName.toLowerCase() + id + cls) || 'element';
  };

  const nodes = Array.from(document.querySelectorAll(selector)).filter(isVisible);
  const items = nodes.map((el) => {
    const r = el.getBoundingClientRect();
    return {
      el,
      name: describe(el),
      rect: {
        left: Math.round(r.left * 10) / 10,
        top: Math.round(r.top * 10) / 10,
        right: Math.round(r.right * 10) / 10,
        bottom: Math.round(r.bottom * 10) / 10,
        width: Math.round(r.width * 10) / 10,
        height: Math.round(r.height * 10) / 10,
      },
    };
  });

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const outOfBounds = [];
  for (const it of items) {
    const r = it.rect;
    if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) {
      outOfBounds.push({ name: it.name, rect: r, viewport: { vw, vh } });
    }
  }

  const overlaps = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const A = items[i];
      const B = items[j];
      if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
      const a = A.rect;
      const b = B.rect;
      if (a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5) {
        overlaps.push({ a: A.name, rectA: a, b: B.name, rectB: b });
      }
    }
  }

  return {
    label,
    viewport: { vw, vh },
    isMobileBody: document.body.classList.contains('is-mobile'),
    visibleCount: items.length,
    overlaps,
    outOfBounds,
  };
}`;

async function runAudit(cdp, label) {
  await sleep(140);
  const res = await cdp.eval(`(${AUDIT_SCRIPT})(${JSON.stringify(label)})`);
  if (res.overlaps.length > 0 || res.outOfBounds.length > 0) {
    console.error(`FAIL [${label}] (${res.viewport.vw}x${res.viewport.vh}):`, JSON.stringify(res, null, 2));
    throw new Error(
      `UI overlap/bounds failure in ${label}: ${res.overlaps.length} overlaps, ${res.outOfBounds.length} outOfBounds`
    );
  }
  console.log(
    `PASS [${label}] (${res.viewport.vw}x${res.viewport.vh}) — ${res.visibleCount} visible HUD items, 0 overlaps, 0 out-of-bounds`
  );
  return res;
}

async function setViewport(cdp, { width, height, mobile }) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', mobile ? {
    enabled: true,
    maxTouchPoints: 5,
  } : {
    enabled: false,
  });
  await cdp.eval(`(() => {
    window.dispatchEvent(new Event('resize'));
    return { w: window.innerWidth, h: window.innerHeight, isMobile: document.body.classList.contains('is-mobile') };
  })()`);
  await sleep(160);
}

async function main() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const userDataDir = `/tmp/from-e2e-chrome-${process.pid}`;
  let previewProc = null;
  let chromeProc = null;
  let cdp = null;

  try {
    console.log('1. Starting Vite preview server on port', PREVIEW_PORT);
    previewProc = spawn(
      'npx',
      ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PREVIEW_PORT), '--strictPort'],
      { cwd: ROOT_DIR, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    await waitForHttp(BASE_URL, 15000);

    console.log('2. Launching headless Google Chrome with SwiftShader WebGL');
    const chromeBin = fs.existsSync('/usr/bin/google-chrome-stable')
      ? '/usr/bin/google-chrome-stable'
      : '/opt/google/chrome/google-chrome';
    chromeProc = spawn(
      chromeBin,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${userDataDir}`,
        '--no-sandbox',
        '--disable-gpu-sandbox',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--window-size=1280,720',
        'about:blank',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    const targetsRes = await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/list`, 15000);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    assert(pageTarget?.webSocketDebuggerUrl, 'Missing CDP page target');

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('DOM.enable');

    console.log('3. Navigating to', BASE_URL);
    await cdp.send('Page.navigate', { url: BASE_URL });

    await waitForPageEval(
      cdp,
      `(() => {
        const b = document.getElementById('enter-btn');
        return Boolean(b && !b.classList.contains('hidden'));
      })()`,
      40000
    );

    await cdp.eval(`document.getElementById('enter-btn').click()`);
    await waitForPageEval(
      cdp,
      `(() => {
        const skip = document.getElementById('btn-skip-intro');
        const active = window.__FROM_WORLD__?.controller?.active;
        return Boolean((skip && !skip.classList.contains('hidden')) || active);
      })()`,
      15000
    );
    await cdp.eval(`document.getElementById('btn-skip-intro')?.click()`);
    await waitForPageEval(
      cdp,
      `Boolean(window.__FROM_WORLD__?.controller?.active === true)`,
      15000
    );
    console.log('   Game entered & controller active!');

    // Test Desktop BEFORE enabling touch emulation so window.ontouchstart stays clean
    const viewports = [
      { name: 'Desktop', width: 1280, height: 720, mobile: false },
      { name: 'Mobile Portrait Narrow', width: 360, height: 640, mobile: true },
      { name: 'Mobile Portrait Standard', width: 390, height: 844, mobile: true },
      { name: 'Mobile Landscape Short', width: 667, height: 375, mobile: true },
      { name: 'Mobile Landscape Wide', width: 844, height: 390, mobile: true },
    ];

    for (const vp of viewports) {
      console.log(`\n=== Viewport: ${vp.name} (${vp.width}x${vp.height}, mobile=${vp.mobile}) ===`);
      await setViewport(cdp, vp);

      const cleanSetup = `(() => {
        const { controller } = window.__FROM_WORLD__;
        if (controller.seatedVehicle) controller.exitSeat();
        document.body.classList.remove('mob-show-toolbar', 'mob-show-minimap', 'mob-show-info', 'mob-show-weapons');
        document.getElementById('story-banner')?.classList.add('hidden');
        document.getElementById('loop-toast')?.classList.remove('visible');
        document.getElementById('talisman-prompt')?.classList.add('hidden');
        document.getElementById('interact-prompt')?.classList.add('hidden');
        document.getElementById('npc-dialogue-box')?.classList.add('hidden');
        return document.body.classList.contains('is-mobile');
      })()`;
      const bodyMobile = await cdp.eval(cleanSetup);
      assert(bodyMobile === vp.mobile, `Expected body.is-mobile=${vp.mobile} for ${vp.name}, got ${bodyMobile}`);

      // a) Walking mode checks
      await runAudit(cdp, `${vp.name} / walking-default`);

      await cdp.eval(`(() => {
        document.getElementById('interact-prompt').classList.remove('hidden');
        document.getElementById('interact-text').textContent = 'Open Diner Front Door';
        const dlg = document.getElementById('npc-dialogue-box');
        dlg.classList.remove('hidden');
        document.getElementById('npc-dialogue-text').textContent = 'Stay inside once the sun sets.';
      })()`);
      await runAudit(cdp, `${vp.name} / walking-prompt-dialogue`);

      if (vp.mobile) {
        await cdp.eval(`document.body.classList.add('mob-show-toolbar', 'mob-show-minimap', 'mob-show-info', 'mob-show-weapons')`);
        await runAudit(cdp, `${vp.name} / walking-all-optional-panels`);
        await cdp.eval(`document.body.classList.remove('mob-show-toolbar', 'mob-show-minimap', 'mob-show-info', 'mob-show-weapons')`);
      }

      await cdp.eval(`(() => {
        document.getElementById('interact-prompt').classList.add('hidden');
        document.getElementById('npc-dialogue-box').classList.add('hidden');
      })()`);

      // b) Car Driving mode checks
      const entered = await cdp.eval(`(() => {
        const { controller, landmarks } = window.__FROM_WORLD__;
        const drvDoor = landmarks.doors.find((d) => d && d.isVehicleSeat && /driver/i.test(d.label || ''));
        if (!drvDoor) return { ok: false, reason: 'No driver seat found' };
        drvDoor.toggle(controller);
        controller.update(0.016);
        return {
          ok: Boolean(controller.seatedVehicle?.vehicleDriver && controller.seatedVehicle?.currentSeat?.isDriver),
          label: controller.seatedVehicle?.currentSeat?.label,
          isDriving: document.body.classList.contains('is-driving'),
          hudVisible: !document.getElementById('vehicle-hud').classList.contains('hidden'),
        };
      })()`);
      assert(entered.ok && entered.isDriving && entered.hudVisible, `Failed to enter driver seat: ${JSON.stringify(entered)}`);

      if (vp.mobile) {
        const mobCheck = await cdp.eval(`(() => {
          const keysHidden = Array.from(document.querySelectorAll('.veh-btn-key')).every(
            (el) => getComputedStyle(el).display === 'none'
          );
          const joyHidden = getComputedStyle(document.getElementById('joystick-zone')).display === 'none';
          const actHidden = getComputedStyle(document.getElementById('touch-actions')).display === 'none';
          const btns = ['veh-btn-left', 'veh-btn-right', 'veh-btn-horn', 'veh-btn-lights', 'veh-btn-seat', 'veh-btn-gas', 'veh-btn-rev', 'veh-btn-brake'];
          const minDim = Math.min(...btns.map((id) => {
            const r = document.getElementById(id).getBoundingClientRect();
            return Math.min(r.width, r.height);
          }));
          return { keysHidden, joyHidden, actHidden, minDim };
        })()`);
        assert(mobCheck.keysHidden, `Desktop key hints should be hidden on mobile (${vp.name})`);
        assert(mobCheck.joyHidden && mobCheck.actHidden, `Walking touch controls should be hidden while driving (${vp.name})`);
        assert(mobCheck.minDim >= 36, `Driving buttons too small on ${vp.name}: minDim=${mobCheck.minDim}`);
      }

      // Ensure interact prompt reflects Exit Driver Seat
      await cdp.eval(`(() => {
        window.__FROM_WORLD__.interactions.update(
          window.__FROM_WORLD__.controller.pos,
          window.__FROM_WORLD__.controller.mode,
          false
        );
      })()`);
      await runAudit(cdp, `${vp.name} / driving-default`);

      // Capture required screenshots
      if (vp.name === 'Mobile Portrait Standard' || vp.name === 'Mobile Landscape Wide') {
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
        const outFile =
          vp.name === 'Mobile Portrait Standard'
            ? path.join(SCREENSHOT_DIR, 'mobile-portrait-driving.png')
            : path.join(SCREENSHOT_DIR, 'mobile-landscape-driving.png');
        fs.writeFileSync(outFile, Buffer.from(shot.data, 'base64'));
        console.log(`   Saved screenshot: ${outFile}`);
      }

      // Driving + stacked prompts (#interact-prompt + #talisman-prompt)
      await cdp.eval(`document.getElementById('talisman-prompt').classList.remove('hidden')`);
      await runAudit(cdp, `${vp.name} / driving-stacked-prompts`);
      await cdp.eval(`document.getElementById('talisman-prompt').classList.add('hidden')`);

      // Driving + all optional panels + NPC dialogue
      await cdp.eval(`(() => {
        if (document.body.classList.contains('is-mobile')) {
          document.body.classList.add('mob-show-toolbar', 'mob-show-minimap', 'mob-show-info', 'mob-show-weapons');
        }
        const dlg = document.getElementById('npc-dialogue-box');
        dlg.classList.remove('hidden');
        document.getElementById('npc-dialogue-text').textContent = 'Keep your headlights on through the mist.';
      })()`);
      await runAudit(cdp, `${vp.name} / driving-all-optional-panels`);
      await cdp.eval(`(() => {
        document.body.classList.remove('mob-show-toolbar', 'mob-show-minimap', 'mob-show-info', 'mob-show-weapons');
        document.getElementById('npc-dialogue-box').classList.add('hidden');
      })()`);

      // Driving + loop toast
      await cdp.eval(`(() => {
        const lt = document.getElementById('loop-toast');
        lt.textContent = 'The road bends through the fog—back into Fromville.';
        lt.classList.add('visible');
      })()`);
      await runAudit(cdp, `${vp.name} / driving-loop-toast`);
      await cdp.eval(`document.getElementById('loop-toast').classList.remove('visible')`);

      // Driving + story banner
      await cdp.eval(`document.getElementById('story-banner').classList.remove('hidden')`);
      await runAudit(cdp, `${vp.name} / driving-story-banner`);
      await cdp.eval(`document.getElementById('story-banner').classList.add('hidden')`);

      // Passenger mode check
      await cdp.eval(`(() => {
        document.getElementById('veh-btn-seat').click();
        window.__FROM_WORLD__.controller.update(0.016);
        window.__FROM_WORLD__.interactions.update(
          window.__FROM_WORLD__.controller.pos,
          window.__FROM_WORLD__.controller.mode,
          false
        );
      })()`);
      const passInfo = await cdp.eval(`(() => ({
        isPass: document.body.classList.contains('is-vehicle-passenger'),
        isDrv: document.body.classList.contains('is-driving'),
        passOnly: document.getElementById('vehicle-hud').classList.contains('passenger-only'),
        seatVis: getComputedStyle(document.getElementById('veh-btn-seat')).display !== 'none',
        lightsVis: getComputedStyle(document.getElementById('veh-btn-lights')).display !== 'none',
        steerVis: getComputedStyle(document.querySelector('.veh-steer-group')).display !== 'none',
        pedalVis: getComputedStyle(document.querySelector('.veh-pedal-group')).display !== 'none',
        hornVis: getComputedStyle(document.getElementById('veh-btn-horn')).display !== 'none',
      }))()`);
      assert(
        passInfo.isPass && !passInfo.isDrv && passInfo.passOnly && passInfo.seatVis && passInfo.lightsVis && !passInfo.steerVis && !passInfo.pedalVis && !passInfo.hornVis,
        `Passenger mode visibility check failed on ${vp.name}: ${JSON.stringify(passInfo)}`
      );
      await runAudit(cdp, `${vp.name} / passenger-default`);

      if (vp.mobile) {
        await cdp.eval(`document.body.classList.add('mob-show-toolbar')`);
        await runAudit(cdp, `${vp.name} / passenger-toolbar`);
        await cdp.eval(`document.body.classList.remove('mob-show-toolbar')`);
      }

      // Exit vehicle cleanly
      await cdp.eval(`(() => {
        window.__FROM_WORLD__.controller.exitSeat();
        window.__FROM_WORLD__.controller.update(0.016);
      })()`);
    }

    // Interactive Mobile Driving Touch Tests on 390x844
    console.log('\n=== Interactive Mobile Driving Touch Tests (390x844) ===');
    await setViewport(cdp, { name: 'Mobile Portrait Standard', width: 390, height: 844, mobile: true });
    await cdp.eval(`(() => {
      const { controller, landmarks, interactions } = window.__FROM_WORLD__;
      const drvDoor = landmarks.doors.find((d) => d && d.isVehicleSeat && /driver/i.test(d.label || ''));
      drvDoor.toggle(controller);
      controller.update(0.016);
      interactions.update(controller.pos, controller.mode, false);
    })()`);
    await sleep(120);

    // 1. Multi-touch GAS (pointerId 1) + LEFT (pointerId 2)
    const multiTouchState = await cdp.eval(`(() => {
      const gas = document.getElementById('veh-btn-gas');
      const left = document.getElementById('veh-btn-left');
      const gR = gas.getBoundingClientRect();
      const lR = left.getBoundingClientRect();
      gas.dispatchEvent(new PointerEvent('pointerdown', {
        pointerId: 1, bubbles: true, cancelable: true,
        clientX: gR.left + gR.width / 2, clientY: gR.top + gR.height / 2
      }));
      left.dispatchEvent(new PointerEvent('pointerdown', {
        pointerId: 2, bubbles: true, cancelable: true,
        clientX: lR.left + lR.width / 2, clientY: lR.top + lR.height / 2
      }));
      const ctrl = window.__FROM_WORLD__.controller;
      return {
        gas: ctrl.vehInput.gas,
        left: ctrl.vehInput.left,
        gasActive: gas.classList.contains('active'),
        leftActive: left.classList.contains('active'),
      };
    })()`);
    assert(
      multiTouchState.gas && multiTouchState.left && multiTouchState.gasActive && multiTouchState.leftActive,
      `Multi-touch GAS+LEFT failed: ${JSON.stringify(multiTouchState)}`
    );
    console.log('PASS: Multi-touch GAS + LEFT simultaneous hold active');

    await sleep(650);
    const speedCheck = await cdp.eval(`(() => {
      const ctrl = window.__FROM_WORLD__.controller;
      return {
        rawSpeed: ctrl.seatedVehicle?.vehicleDriver?.state?.speed ?? 0,
        hudSpeed: Number(document.getElementById('veh-speed').textContent),
      };
    })()`);
    assert(speedCheck.rawSpeed > 0.3 && speedCheck.hudSpeed > 0, `Vehicle did not accelerate: ${JSON.stringify(speedCheck)}`);
    console.log(`PASS: Vehicle accelerated while holding GAS+LEFT (speed=${speedCheck.rawSpeed.toFixed(2)} m/s, HUD=${speedCheck.hudSpeed} KM/H)`);

    // 2. Thumb-slide LEFT -> RIGHT on pointerId 2
    const slideState = await cdp.eval(`(() => {
      const left = document.getElementById('veh-btn-left');
      const right = document.getElementById('veh-btn-right');
      const rR = right.getBoundingClientRect();
      left.dispatchEvent(new PointerEvent('pointermove', {
        pointerId: 2, bubbles: true, cancelable: true,
        clientX: rR.left + rR.width / 2, clientY: rR.top + rR.height / 2
      }));
      const ctrl = window.__FROM_WORLD__.controller;
      return {
        gas: ctrl.vehInput.gas,
        left: ctrl.vehInput.left,
        right: ctrl.vehInput.right,
        leftActive: left.classList.contains('active'),
        rightActive: right.classList.contains('active'),
      };
    })()`);
    assert(
      slideState.gas && !slideState.left && slideState.right && !slideState.leftActive && slideState.rightActive,
      `Thumb-slide LEFT->RIGHT failed: ${JSON.stringify(slideState)}`
    );
    console.log('PASS: Thumb-slide LEFT -> RIGHT switched steering cleanly while GAS remained held');

    // 3. Release pointers
    const releaseState = await cdp.eval(`(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, bubbles: true }));
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2, bubbles: true }));
      const ctrl = window.__FROM_WORLD__.controller;
      return { ...ctrl.vehInput };
    })()`);
    assert(
      !releaseState.gas && !releaseState.rev && !releaseState.left && !releaseState.right && !releaseState.brake,
      `Release did not clear vehInput: ${JSON.stringify(releaseState)}`
    );
    console.log('PASS: Releasing pointers cleared all vehicle inputs');

    // 4. Headlights toggle
    const lightsToggle = await cdp.eval(`(() => {
      const btn = document.getElementById('veh-btn-lights');
      const lights = window.__FROM_WORLD__.controller.seatedVehicle.vehicleLights;
      const before = lights.isOn();
      btn.click();
      const after1 = lights.isOn();
      const active1 = btn.classList.contains('active');
      btn.click();
      const after2 = lights.isOn();
      const active2 = btn.classList.contains('active');
      return { before, after1, active1, after2, active2 };
    })()`);
    assert(
      lightsToggle.after1 !== lightsToggle.before &&
        lightsToggle.active1 === lightsToggle.after1 &&
        lightsToggle.after2 === lightsToggle.before &&
        lightsToggle.active2 === lightsToggle.after2,
      `Headlights toggle mismatch: ${JSON.stringify(lightsToggle)}`
    );
    console.log('PASS: Headlights button toggles lights and syncs .active state');

    // 5. Seat switch cycling
    const seatCycle = await cdp.eval(`(() => {
      const btn = document.getElementById('veh-btn-seat');
      const ctrl = window.__FROM_WORLD__.controller;
      const seatCount = ctrl.seatedVehicle.seats.length;
      btn.click();
      ctrl.update(0.016);
      const passengerOk = document.body.classList.contains('is-vehicle-passenger') &&
        document.getElementById('vehicle-hud').classList.contains('passenger-only');
      for (let i = 1; i < seatCount; i++) {
        btn.click();
      }
      ctrl.update(0.016);
      const backToDriver = document.body.classList.contains('is-driving') &&
        !document.getElementById('vehicle-hud').classList.contains('passenger-only');
      return { seatCount, passengerOk, backToDriver };
    })()`);
    assert(seatCycle.passengerOk && seatCycle.backToDriver, `Seat cycle failed: ${JSON.stringify(seatCycle)}`);
    console.log(`PASS: Seat switch cycled through ${seatCycle.seatCount} seats (passenger-only -> driver)`);

    // 6. Exit via #interact-prompt
    const exited = await cdp.eval(`(() => {
      document.getElementById('interact-prompt').click();
      const ctrl = window.__FROM_WORLD__.controller;
      ctrl.update(0.016);
      return {
        seatedVehicle: ctrl.seatedVehicle,
        hudHidden: document.getElementById('vehicle-hud').classList.contains('hidden'),
        isDriving: document.body.classList.contains('is-driving'),
        isSeated: document.body.classList.contains('is-seated'),
        isPassenger: document.body.classList.contains('is-vehicle-passenger'),
      };
    })()`);
    assert(
      exited.seatedVehicle === null &&
        exited.hudHidden &&
        !exited.isDriving &&
        !exited.isSeated &&
        !exited.isPassenger,
      `Exit via interact prompt failed: ${JSON.stringify(exited)}`
    );
    console.log('PASS: Tapping #interact-prompt exited vehicle and restored walking HUD cleanly');

    assert(cdp.errors.length === 0, `Console/runtime errors detected:\n${cdp.errors.join('\n')}`);
    console.log('\nALL E2E CHECKS PASSED WITH 0 OVERLAPS AND 0 CONSOLE ERRORS.');
  } finally {
    cdp?.close();
    if (chromeProc) {
      try { chromeProc.kill('SIGKILL'); } catch (_) {}
    }
    if (previewProc) {
      try { previewProc.kill('SIGKILL'); } catch (_) {}
    }
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('\nE2E TEST FAILED:', err);
  process.exit(1);
});
