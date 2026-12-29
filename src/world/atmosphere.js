import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';

const PRESETS = {
  // Netflix prestige balanced dynamic range: rich teal/slate shadows, controlled highlights,
  // warm practical lights, NO washed-out noon glare or crushed pitch-black night!
  sunny: {
    skyTop: new THREE.Color('#2c4f73'),
    skyHorizon: new THREE.Color('#8ea8b8'),
    skyBottom: new THREE.Color('#3b4e40'),
    fogColor: new THREE.Color('#8fa5b3'),
    fogDensity: 0.0024,
    sunColor: new THREE.Color('#ffe8c4'),
    sunIntensity: 1.48,
    sunPos: new THREE.Vector3(124, 152, 86),
    hemiSky: new THREE.Color('#a7c2d4'),
    hemiGround: new THREE.Color('#3d4c37'),
    hemiIntensity: 0.94,
    windowEmissive: 0.12,
    signEmissive: 0.36,
    lampEmissive: 0.55,
    pointLightIntensity: 9.0,
    exposure: 0.98,
    mistOpacity: 0.2,
  },
  day: {
    skyTop: new THREE.Color('#2e4457'),
    skyHorizon: new THREE.Color('#738794'),
    skyBottom: new THREE.Color('#2d3934'),
    fogColor: new THREE.Color('#687c8a'),
    fogDensity: 0.004,
    sunColor: new THREE.Color('#d2e0ea'),
    sunIntensity: 1.22,
    sunPos: new THREE.Vector3(114, 134, 78),
    hemiSky: new THREE.Color('#92aab9'),
    hemiGround: new THREE.Color('#313d34'),
    hemiIntensity: 0.92,
    windowEmissive: 0.28,
    signEmissive: 0.9,
    lampEmissive: 1.45,
    pointLightIntensity: 20.0,
    exposure: 0.99,
    mistOpacity: 0.28,
  },
  dusk: {
    skyTop: new THREE.Color('#142438'),
    skyHorizon: new THREE.Color('#7d5952'),
    skyBottom: new THREE.Color('#1a1d24'),
    fogColor: new THREE.Color('#38485a'),
    fogDensity: 0.0048,
    sunColor: new THREE.Color('#f49b5e'),
    sunIntensity: 1.26,
    sunPos: new THREE.Vector3(-190, 42, 92),
    hemiSky: new THREE.Color('#717288'),
    hemiGround: new THREE.Color('#242726'),
    hemiIntensity: 0.78,
    windowEmissive: 1.85,
    signEmissive: 1.9,
    lampEmissive: 2.15,
    pointLightIntensity: 32.0,
    exposure: 1.0,
    mistOpacity: 0.3,
  },
  night: {
    skyTop: new THREE.Color('#091421'),
    skyHorizon: new THREE.Color('#1b2e42'),
    skyBottom: new THREE.Color('#0c141d'),
    fogColor: new THREE.Color('#142436'),
    fogDensity: 0.0058,
    sunColor: new THREE.Color('#8eb6e3'),
    sunIntensity: 0.84,
    sunPos: new THREE.Vector3(98, 132, -106),
    hemiSky: new THREE.Color('#375372'),
    hemiGround: new THREE.Color('#141f24'),
    hemiIntensity: 0.64,
    windowEmissive: 2.35,
    signEmissive: 2.35,
    lampEmissive: 2.65,
    pointLightIntensity: 42.0,
    exposure: 1.02,
    mistOpacity: 0.24,
  },
};

function createSkyDome() {
  const geo = new THREE.SphereGeometry(520, 28, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: PRESETS.day.skyTop.clone() },
      uHorizonColor: { value: PRESETS.day.skyHorizon.clone() },
      uBottomColor: { value: PRESETS.day.skyBottom.clone() },
      uSunDir: { value: PRESETS.day.sunPos.clone().normalize() },
      uSunColor: { value: PRESETS.day.sunColor.clone() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y;
        vec3 col = h >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.52))
          : mix(uHorizonColor, uBottomColor, pow(clamp(-h, 0.0, 1.0), 0.4));
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 36.0) * 0.38;
        col += uSunColor * pow(sunAmt, 6.0) * 0.11;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData.skipPbrEnhance = true;
  return mesh;
}

/**
 * Circling flock of crows soaring over the town (classic FROM omen!).
 */
function createCrowFlock(count = 16) {
  const group = new THREE.Group();
  const bodyGeo = new THREE.ConeGeometry(0.18, 0.85, 5);
  bodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new THREE.BoxGeometry(1.15, 0.05, 0.34);
  const crowMat = new THREE.MeshStandardMaterial({
    name: 'Mat_CrowFeathers',
    color: 0x16191d,
    roughness: 0.72,
    metalness: 0.08,
  });

  const birds = [];
  for (let i = 0; i < count; i++) {
    const bird = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, crowMat);
    const wingL = new THREE.Mesh(wingGeo, crowMat);
    wingL.position.x = -0.5;
    const wingR = new THREE.Mesh(wingGeo, crowMat);
    wingR.position.x = 0.5;
    bird.add(body, wingL, wingR);

    const centerX = i % 2 === 0 ? -42 : -20;
    const centerZ = i % 2 === 0 ? -120 : 58;
    const radius = 26 + (i * 7) % 45;
    const height = 28 + (i * 5) % 24;
    const speed = 0.18 + (i % 5) * 0.035;
    const phase = (i / count) * Math.PI * 2;

    birds.push({ bird, wingL, wingR, centerX, centerZ, radius, height, speed, phase });
    group.add(bird);
  }

  return {
    group,
    update(elapsed) {
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        const a = elapsed * b.speed + b.phase;
        const x = b.centerX + Math.cos(a) * b.radius;
        const z = b.centerZ + Math.sin(a) * b.radius;
        const y = b.height + Math.sin(elapsed * 0.7 + b.phase) * 2.2;
        b.bird.position.set(x, y, z);
        b.bird.rotation.y = -a;
        const flap = Math.sin(elapsed * 6.5 + b.phase * 3) * 0.38;
        b.wingL.rotation.z = flap;
        b.wingR.rotation.z = -flap;
      }
    },
  };
}

function createBillowingFogSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  const lobes = [
    [64, 66, 56, 0.24],
    [48, 62, 40, 0.16],
    [80, 68, 42, 0.16],
    [64, 52, 38, 0.14],
  ];
  for (const [lx, ly, lr, alpha] of lobes) {
    const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, lr);
    g.addColorStop(0.0, `rgba(232, 240, 246, ${alpha})`);
    g.addColorStop(0.55, `rgba(216, 228, 236, ${alpha * 0.48})`);
    g.addColorStop(1.0, 'rgba(210, 224, 234, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Two-layer camera-wrapping volumetric valley fog system:
 * 1) Ground-hugging valley fog banks rolling across roads, streetlamp pools & meadows
 * 2) Mid-canopy forest mist curling among pine treetops
 */
function createLayeredValleyFog(quality = 'high') {
  const group = new THREE.Group();
  group.name = 'FromvilleLayeredFog';
  group.userData.skipPbrEnhance = true;

  const tex = createBillowingFogSpriteTexture();
  const isLow = quality === 'low';

  const makeLayer = (count, radius, minH, maxH, size, baseOpacity, driftSpeed) => {
    const positions = new Float32Array(count * 3);
    const relX = new Float32Array(count);
    const relZ = new Float32Array(count);
    const relH = new Float32Array(count);
    const phase = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      relX[i] = (Math.random() * 2 - 1) * radius;
      relZ[i] = (Math.random() * 2 - 1) * radius;
      relH[i] = minH + Math.random() * (maxH - minH);
      phase[i] = Math.random() * Math.PI * 2;
      positions[i * 3] = relX[i];
      positions[i * 3 + 1] = getTerrainHeight(relX[i], relZ[i]) + relH[i];
      positions[i * 3 + 2] = relZ[i];
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: tex,
      color: 0xc8d6e0,
      size,
      transparent: true,
      opacity: baseOpacity,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.userData.skipPbrEnhance = true;
    points.renderOrder = 3;
    group.add(points);

    return { points, geo, mat, positions, relX, relZ, relH, phase, count, radius, baseOpacity, driftSpeed };
  };

  const lowBank = makeLayer(isLow ? 85 : 165, 145, 1.5, 5.6, isLow ? 22 : 26, 0.34, 1.45);
  const canopyMist = makeLayer(isLow ? 70 : 130, 210, 7.5, 22.0, isLow ? 32 : 38, 0.24, 0.85);
  const tintColor = new THREE.Color();
  const mistBlendColor = new THREE.Color(0xdbe6f0);

  return {
    group,
    update(dt, elapsed, cameraPos, fogColor, opacityTarget, rainBoost = 0) {
      tintColor.copy(fogColor).lerp(mistBlendColor, 0.32);

      for (const layer of [lowBank, canopyMist]) {
        layer.mat.color.copy(tintColor);
        const targetOp = Math.min(0.62, opacityTarget * (layer === lowBank ? 1.05 : 0.76) + rainBoost * 0.14);
        layer.mat.opacity += (targetOp - layer.mat.opacity) * Math.min(1, dt * 2.5);

        const cx = cameraPos.x;
        const cz = cameraPos.z;
        const R = layer.radius;
        for (let i = 0; i < layer.count; i++) {
          layer.relX[i] += dt * layer.driftSpeed;
          layer.relZ[i] += Math.sin(elapsed * 0.25 + layer.phase[i]) * dt * 0.35;
          if (layer.relX[i] > R) layer.relX[i] -= R * 2;
          else if (layer.relX[i] < -R) layer.relX[i] += R * 2;
          if (layer.relZ[i] > R) layer.relZ[i] -= R * 2;
          else if (layer.relZ[i] < -R) layer.relZ[i] += R * 2;

          const wx = cx + layer.relX[i];
          const wz = cz + layer.relZ[i];
          const wy = getTerrainHeight(wx, wz) + layer.relH[i] + Math.sin(elapsed * 0.4 + layer.phase[i]) * 0.45;
          layer.positions[i * 3] = wx;
          layer.positions[i * 3 + 1] = wy;
          layer.positions[i * 3 + 2] = wz;
        }
        layer.geo.attributes.position.needsUpdate = true;
      }
    },
  };
}

/**
 * Procedural Web Audio soundscape:
 * - Nova Scotia pine wind, valley drone & occasional rain patter (ambient SFX)
 * - Background theme music with independent Music ON/OFF control in Settings
 */
export class AmbientSoundscape {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.enabled = false;
    this.musicEnabled = false;
    this._themeAudio = null;
    this._unlockBound = null;
    const savedMusic = typeof localStorage !== 'undefined' ? parseFloat(localStorage.getItem('from_music_vol')) : NaN;
    const savedSfx = typeof localStorage !== 'undefined' ? parseFloat(localStorage.getItem('from_sfx_vol')) : NaN;
    this.musicVolume = Number.isFinite(savedMusic) ? Math.max(0, Math.min(1, savedMusic)) : 0.45;
    this.sfxVolume = Number.isFinite(savedSfx) ? Math.max(0, Math.min(1, savedSfx)) : 0.65;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0;
      this.masterGain.connect(this.ctx.destination);

      // Filtered brown/pink-ish wind noise through pines
      const bufSize = this.ctx.sampleRate * 4;
      const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.4;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 280;
      filter.Q.value = 1.4;

      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 135;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      const drone = this.ctx.createOscillator();
      const droneGain = this.ctx.createGain();
      drone.type = 'sine';
      drone.frequency.value = 54;
      droneGain.gain.value = 0.045;
      drone.connect(droneGain);
      droneGain.connect(this.masterGain);
      drone.start();

      noise.connect(filter);
      filter.connect(this.masterGain);
      noise.start();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggle(force) {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    this.enabled = typeof force === 'boolean' ? force : !this.enabled;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.linearRampToValueAtTime(this.enabled ? 0.34 * this.sfxVolume : 0.0, now + 0.5);
    return this.enabled;
  }

  setMusicVolume(vol) {
    this.musicVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    try {
      localStorage.setItem('from_music_vol', String(this.musicVolume));
    } catch {}
    if (this._themeAudio) {
      this._themeAudio.volume = this.musicVolume;
    }
    return this.musicVolume;
  }

  setSfxVolume(vol) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    try {
      localStorage.setItem('from_sfx_vol', String(this.sfxVolume));
    } catch {}
    if (this.ctx && this.masterGain && this.enabled) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(0.34 * this.sfxVolume, now + 0.08);
    }
    return this.sfxVolume;
  }

  _ensureThemeAudio() {
    if (!this._themeAudio && typeof Audio !== 'undefined') {
      const el = new Audio('/theme-music.mp3');
      el.loop = true;
      el.preload = 'auto';
      el.volume = this.musicVolume;
      this._themeAudio = el;
    }
    return this._themeAudio;
  }

  _clearAutoplayUnlock() {
    if (!this._unlockBound || typeof window === 'undefined') return;
    window.removeEventListener('pointerdown', this._unlockBound);
    window.removeEventListener('keydown', this._unlockBound);
    window.removeEventListener('touchstart', this._unlockBound);
    this._unlockBound = null;
  }

  startMusicOnLoad() {
    this.musicEnabled = true;
    const el = this._ensureThemeAudio();
    if (!el) return;
    el.volume = this.musicVolume;
    const tryPlay = () => {
      if (!this.musicEnabled) {
        this._clearAutoplayUnlock();
        return;
      }
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => this._clearAutoplayUnlock()).catch(() => {
          if (!this._unlockBound && typeof window !== 'undefined') {
            this._unlockBound = () => tryPlay();
            window.addEventListener('pointerdown', this._unlockBound, { passive: true });
            window.addEventListener('keydown', this._unlockBound, { passive: true });
            window.addEventListener('touchstart', this._unlockBound, { passive: true });
          }
        });
      }
    };
    tryPlay();
  }

  toggleMusic(force) {
    this.musicEnabled = typeof force === 'boolean' ? force : !this.musicEnabled;
    const el = this._ensureThemeAudio();

    if (el) {
      el.volume = this.musicVolume;
      if (this.musicEnabled) {
        el.play().then(() => this._clearAutoplayUnlock()).catch(() => {});
      } else {
        this._clearAutoplayUnlock();
        el.pause();
      }
    }
    return this.musicEnabled;
  }
}

/**
 * Manages Sky, Layered Valley Fog,
 * Directional Sun/Moon Shadows, Street Lamps, and Blue Building Windows.
 */
export function createAtmosphere(
  scene,
  renderer,
  {
    windowMat,
    blueWindowSet = null,
    signGlowMats = [],
    lampBulbMaterial,
    lampConeMaterial = null,
    lampPoolMaterial = null,
    streetLampPositions = [],
    warmLightAnchors = [],
    virtualLights = [],
    roadMaterials = [],
    soundscape = null,
    quality = 'high',
  }
) {
  const sky = createSkyDome();
  scene.add(sky);

  // Start at 16:36 (gloomy late-afternoon Nova Scotia MIST approaching DUSK: safe from Night
  // Creatures on arrival while fog, street lamps, blue glowing windows & occasional rain shine!)
  const CYCLE_DURATION_SEC = 360;
  let dayCount = 1;
  let timeHours = 16.6;
  let autoCycle = true;

  function phaseForHour(h) {
    if (h >= 6.0 && h < 13.5) return 'sunny';
    if (h >= 13.5 && h < 17.5) return 'day';
    if (h >= 17.5 && h < 19.5) return 'dusk';
    return 'night';
  }

  function labelForMode(mode) {
    if (mode === 'sunny') return 'DAYLIGHT';
    if (mode === 'day') return 'MIST';
    if (mode === 'dusk') return 'DUSK';
    return 'NIGHT';
  }

  function formatHours(h) {
    const wrapped = ((h % 24) + 24) % 24;
    const hh = Math.floor(wrapped);
    const mm = Math.floor((wrapped - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  let currentMode = phaseForHour(timeHours);
  const initPreset = PRESETS[currentMode] || PRESETS.day;

  const fog = new THREE.FogExp2(initPreset.fogColor.getHex(), initPreset.fogDensity);
  scene.fog = fog;

  const hemi = new THREE.HemisphereLight(
    initPreset.hemiSky,
    initPreset.hemiGround,
    initPreset.hemiIntensity
  );
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(initPreset.sunColor, initPreset.sunIntensity);
  sun.position.copy(initPreset.sunPos);
  sun.castShadow = true;
  const shadowSize = quality === 'low' ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 420;
  const d = quality === 'low' ? 54 : 68;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);
  scene.add(sun.target);

  // CONSTANT-SIZE PointLight pool (4 on mobile, 6 on desktop) kept visible=true ALWAYS
  // so NUM_POINT_LIGHTS never changes and Three.js NEVER stalls recompiling GLSL shaders!
  const poolSize = quality === 'low' ? 4 : 6;
  const townLights = [];
  for (let i = 0; i < poolSize; i++) {
    const pl = new THREE.PointLight(0xffc26e, 0, 34, 1.75);
    pl.visible = true;
    scene.add(pl);
    townLights.push(pl);
  }
  const streetLampColor = new THREE.Color(0xffc26e);
  const warmWindowSpillColor = new THREE.Color(0xffb85e);

  const crows = createCrowFlock(quality === 'low' ? 10 : 18);
  scene.add(crows.group);

  const layeredFog = createLayeredValleyFog(quality);
  scene.add(layeredFog.group);

  // Set clean dry road material baseline once (no per-frame wetness updates)
  for (let i = 0; i < roadMaterials.length; i++) {
    const rm = roadMaterials[i];
    if (!rm) continue;
    rm.roughness = 0.88;
    rm.metalness = 0.03;
    rm.envMapIntensity = 0.78;
  }

  const current = {
    skyTop: initPreset.skyTop.clone(),
    skyHorizon: initPreset.skyHorizon.clone(),
    skyBottom: initPreset.skyBottom.clone(),
    fogColor: initPreset.fogColor.clone(),
    fogDensity: initPreset.fogDensity,
    sunColor: initPreset.sunColor.clone(),
    sunIntensity: initPreset.sunIntensity,
    sunPos: initPreset.sunPos.clone(),
    hemiSky: initPreset.hemiSky.clone(),
    hemiGround: initPreset.hemiGround.clone(),
    hemiIntensity: initPreset.hemiIntensity,
    windowEmissive: initPreset.windowEmissive,
    signEmissive: initPreset.signEmissive,
    lampEmissive: initPreset.lampEmissive,
    pointLightIntensity: initPreset.pointLightIntensity,
    exposure: initPreset.exposure,
    mistOpacity: initPreset.mistOpacity,
  };

  function setTimeMode(mode, syncClock = true) {
    if (PRESETS[mode]) {
      currentMode = mode;
      if (syncClock) {
        if (mode === 'sunny') timeHours = 10.0;
        else if (mode === 'day') timeHours = 15.5;
        else if (mode === 'dusk') timeHours = 18.25;
        else if (mode === 'night') timeHours = 22.0;
      }
    }
  }

  function setAutoCycle(enabled) {
    autoCycle = !!enabled;
  }

  function getClockState() {
    const h = ((timeHours % 24) + 24) % 24;
    const isNight = currentMode === 'night';
    const isDusk = currentMode === 'dusk';
    return {
      day: dayCount,
      hours: h,
      timeStr: formatHours(h),
      mode: currentMode,
      phaseLabel: labelForMode(currentMode),
      autoCycle,
      isNight,
      isDusk,
    };
  }

  function setShadowQuality(q) {
    const size = q === 'low' ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
  }

  const bestScores = new Float64Array(poolSize);
  const bestPicks = new Array(poolSize);

  function update(dt, elapsed, cameraPos, isAerial = false, pauseClock = false) {
    if (autoCycle && !pauseClock) {
      timeHours += (dt / CYCLE_DURATION_SEC) * 24;
      if (timeHours >= 24) {
        timeHours -= 24;
        dayCount += 1;
      }
      currentMode = phaseForHour(timeHours);
    }

    const target = PRESETS[currentMode];
    const k = Math.min(1, dt * 3.0);

    current.skyTop.lerp(target.skyTop, k);
    current.skyHorizon.lerp(target.skyHorizon, k);
    current.skyBottom.lerp(target.skyBottom, k);
    current.fogColor.lerp(target.fogColor, k);
    current.fogDensity += (target.fogDensity - current.fogDensity) * k;
    current.sunColor.lerp(target.sunColor, k);
    current.sunIntensity += (target.sunIntensity - current.sunIntensity) * k;
    current.sunPos.lerp(target.sunPos, k);
    current.hemiSky.lerp(target.hemiSky, k);
    current.hemiGround.lerp(target.hemiGround, k);
    current.hemiIntensity += (target.hemiIntensity - current.hemiIntensity) * k;
    current.windowEmissive += (target.windowEmissive - current.windowEmissive) * k;
    current.signEmissive += (target.signEmissive - current.signEmissive) * k;
    current.lampEmissive += (target.lampEmissive - current.lampEmissive) * k;
    current.pointLightIntensity += (target.pointLightIntensity - current.pointLightIntensity) * k;
    current.exposure += (target.exposure - current.exposure) * k;
    current.mistOpacity += ((target.mistOpacity ?? 0.3) - current.mistOpacity) * k;

    fog.color.copy(current.fogColor);
    fog.density = current.fogDensity;

    sky.position.copy(cameraPos);
    sky.material.uniforms.uTopColor.value.copy(current.skyTop);
    sky.material.uniforms.uHorizonColor.value.copy(current.fogColor);
    sky.material.uniforms.uBottomColor.value.copy(current.skyBottom);
    sky.material.uniforms.uSunDir.value.copy(current.sunPos).normalize();
    sky.material.uniforms.uSunColor.value.copy(current.sunColor);

    if (scene.environment) {
      scene.environmentIntensity =
        currentMode === 'night' ? 0.38 : currentMode === 'dusk' ? 0.56 : 0.72;
    }

    // Follow camera with texel-snapped directional shadow frustum
    const frustumHalf = isAerial ? 175 : quality === 'low' ? 54 : 68;
    if (sun.shadow.camera.right !== frustumHalf) {
      sun.shadow.camera.left = -frustumHalf;
      sun.shadow.camera.right = frustumHalf;
      sun.shadow.camera.top = frustumHalf;
      sun.shadow.camera.bottom = -frustumHalf;
      sun.shadow.camera.updateProjectionMatrix();
    }
    const snap = 4.0;
    const focusX = isAerial ? 0 : Math.round(cameraPos.x / snap) * snap;
    const focusZ = isAerial ? 0 : Math.round(cameraPos.z / snap) * snap;
    sun.target.position.set(focusX, 0, focusZ);
    sun.position.set(focusX + current.sunPos.x, current.sunPos.y, focusZ + current.sunPos.z);
    sun.color.copy(current.sunColor);
    sun.intensity = current.sunIntensity;

    hemi.color.copy(current.hemiSky);
    hemi.groundColor.copy(current.hemiGround);
    hemi.intensity = current.hemiIntensity;

    renderer.toneMappingExposure = current.exposure;

    // Warm Natural Window Emissive + Street Lamp Bulb, Fog-Cone & Road-Pool Brightness
    if (windowMat) windowMat.emissiveIntensity = current.windowEmissive;

    const lampBoost = current.lampEmissive;
    if (lampBulbMaterial) lampBulbMaterial.emissiveIntensity = lampBoost;
    if (lampConeMaterial) {
      const coneAlpha = Math.min(0.62, Math.max(0.0, (lampBoost - 0.3) * 0.24));
      lampConeMaterial.opacity = coneAlpha;
      lampConeMaterial.visible = coneAlpha > 0.015;
    }
    if (lampPoolMaterial) {
      const poolAlpha = Math.min(0.72, Math.max(0.0, (lampBoost - 0.25) * 0.28));
      lampPoolMaterial.opacity = poolAlpha;
      lampPoolMaterial.visible = poolAlpha > 0.015;
    }

    for (let i = 0; i < signGlowMats.length; i++) {
      const flicker =
        currentMode === 'night' && i === 1
          ? 0.85 + Math.sin(elapsed * 19.0) * 0.08 + (Math.sin(elapsed * 43.0) > 0.92 ? -0.35 : 0)
          : 1.0;
      signGlowMats[i].emissiveIntensity = current.signEmissive * flicker;
    }

    // Unified Fixed-Pool Light Scheduler: combines interior virtualLights, Street Lamps, and
    // Blue-Window building exterior spill lights into `poolSize` always-visible PointLights!
    for (let i = 0; i < poolSize; i++) {
      bestScores[i] = 88 * 88;
      bestPicks[i] = null;
    }

    const considerCandidate = (score, pos, color, intensity, distance, decay) => {
      if (score >= bestScores[poolSize - 1]) return;
      let slot = poolSize - 1;
      while (slot > 0 && score < bestScores[slot - 1]) {
        bestScores[slot] = bestScores[slot - 1];
        bestPicks[slot] = bestPicks[slot - 1];
        slot--;
      }
      bestScores[slot] = score;
      bestPicks[slot] = { pos, color, intensity, distance, decay };
    };

    // 1. Active building interior/neon virtual lights (highest priority when player is inside/right at door)
    for (let i = 0; i < virtualLights.length; i++) {
      const v = virtualLights[i];
      if (!v.light.visible || v.light.intensity < 0.15) continue;
      const dx = v.worldPos.x - cameraPos.x;
      const dy = v.worldPos.y - cameraPos.y;
      const dz = v.worldPos.z - cameraPos.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < 26 * 26) {
        considerCandidate(
          dSq * 0.42,
          v.worldPos,
          v.light.color,
          v.light.intensity,
          v.light.distance || 20,
          v.light.decay || 1.6
        );
      }
    }

    const extLightPower = current.pointLightIntensity;
    if (extLightPower >= 1.0) {
      // 2. Street Lamps along Main Street, Highway, Central Lane & Colony Hill
      for (let i = 0; i < streetLampPositions.length; i++) {
        const lp = streetLampPositions[i];
        const dx = lp.x - cameraPos.x;
        const dz = lp.z - cameraPos.z;
        const dSq = dx * dx + dz * dz;
        considerCandidate(dSq * 0.78, lp, streetLampColor, extLightPower * 0.95, 34, 1.75);
      }

      // 3. Warm Window / Porch Exterior Facade Spill Anchors
      for (let i = 0; i < warmLightAnchors.length; i++) {
        const a = warmLightAnchors[i];
        const dx = a.x - cameraPos.x;
        const dz = a.z - cameraPos.z;
        const dSq = dx * dx + dz * dz;
        considerCandidate(dSq * 0.95, a, warmWindowSpillColor, extLightPower * 0.72, 30, 1.8);
      }
    }

    for (let i = 0; i < poolSize; i++) {
      const pick = bestPicks[i];
      const pl = townLights[i];
      if (pick) {
        pl.position.copy(pick.pos);
        pl.color.copy(pick.color);
        pl.intensity = pick.intensity;
        pl.distance = pick.distance;
        pl.decay = pick.decay;
      } else {
        pl.intensity = 0;
      }
    }

    crows.update(elapsed);
    layeredFog.update(dt, elapsed, cameraPos, current.fogColor, current.mistOpacity, 0);
  }

  function skipToDawn() {
    if (timeHours >= 13.5 || timeHours < 6.0) {
      if (timeHours >= 13.5) dayCount += 1;
      timeHours = 6.25;
      currentMode = phaseForHour(timeHours);
    } else {
      timeHours += 2.0;
      currentMode = phaseForHour(timeHours);
    }
    return getClockState();
  }

  return {
    sunLight: sun,
    hemiLight: hemi,
    setTimeMode,
    setAutoCycle,
    isAutoCycle: () => autoCycle,
    getClockState,
    skipToDawn,
    setShadowQuality,
    setWeatherMode: () => {},
    getWeatherState: () => ({ mode: 'clear', isRaining: false, rainIntensity: 0, wetness: 0 }),
    update,
    getTimeMode: () => currentMode,
  };
}
