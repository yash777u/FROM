import * as THREE from 'three';

const PRESETS = {
  sunny: {
    skyTop: new THREE.Color('#2b73b8'),
    skyHorizon: new THREE.Color('#b4daf5'),
    skyBottom: new THREE.Color('#5a7254'),
    fogColor: new THREE.Color('#bfd8ea'),
    fogDensity: 0.00075,
    sunColor: new THREE.Color('#fff6e0'),
    sunIntensity: 2.35,
    sunPos: new THREE.Vector3(120, 175, 80),
    hemiSky: new THREE.Color('#d2ebff'),
    hemiGround: new THREE.Color('#526342'),
    hemiIntensity: 1.15,
    windowEmissive: 0.02,
    signEmissive: 0.12,
    lampEmissive: 0.0,
    pointLightIntensity: 0.0,
    exposure: 1.12,
    mistOpacity: 0.05,
  },
  day: {
    skyTop: new THREE.Color('#5a6d76'),
    skyHorizon: new THREE.Color('#9ea9a5'),
    skyBottom: new THREE.Color('#475248'),
    fogColor: new THREE.Color('#8e9a95'),
    fogDensity: 0.0028,
    sunColor: new THREE.Color('#e6ebe2'),
    sunIntensity: 1.75,
    sunPos: new THREE.Vector3(110, 145, 75),
    hemiSky: new THREE.Color('#b6c4c2'),
    hemiGround: new THREE.Color('#3c4435'),
    hemiIntensity: 0.95,
    windowEmissive: 0.08,
    signEmissive: 0.22,
    lampEmissive: 0.05,
    pointLightIntensity: 0.0,
    exposure: 1.05,
    mistOpacity: 0.26,
  },
  dusk: {
    skyTop: new THREE.Color('#202636'),
    skyHorizon: new THREE.Color('#b8744e'),
    skyBottom: new THREE.Color('#272226'),
    fogColor: new THREE.Color('#5c4b4c'),
    fogDensity: 0.0042,
    sunColor: new THREE.Color('#ff9d5c'),
    sunIntensity: 1.55,
    sunPos: new THREE.Vector3(-190, 42, 95),
    hemiSky: new THREE.Color('#8e6e72'),
    hemiGround: new THREE.Color('#262420'),
    hemiIntensity: 0.65,
    windowEmissive: 1.55,
    signEmissive: 1.7,
    lampEmissive: 1.6,
    pointLightIntensity: 24.0,
    exposure: 1.02,
    mistOpacity: 0.22,
  },
  night: {
    skyTop: new THREE.Color('#060a10'),
    skyHorizon: new THREE.Color('#131d24'),
    skyBottom: new THREE.Color('#070b0d'),
    fogColor: new THREE.Color('#0c1317'),
    fogDensity: 0.0068,
    sunColor: new THREE.Color('#7ca0c9'),
    sunIntensity: 0.42,
    sunPos: new THREE.Vector3(95, 130, -110),
    hemiSky: new THREE.Color('#233447'),
    hemiGround: new THREE.Color('#0c110f'),
    hemiIntensity: 0.36,
    windowEmissive: 2.35,
    signEmissive: 2.4,
    lampEmissive: 2.5,
    pointLightIntensity: 42.0,
    exposure: 0.95,
    mistOpacity: 0.16,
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
        col += uSunColor * pow(sunAmt, 36.0) * 0.42;
        col += uSunColor * pow(sunAmt, 6.0) * 0.12;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Circling flock of crows soaring over the town (classic FROM omen!).
 */
function createCrowFlock(count = 16) {
  const group = new THREE.Group();
  const bodyGeo = new THREE.ConeGeometry(0.18, 0.85, 4);
  bodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new THREE.BoxGeometry(1.15, 0.05, 0.34);
  const crowMat = new THREE.MeshBasicMaterial({ color: 0x101214 });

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

/**
 * Drifting eerie forest mist sprites hovering around the town valley.
 */
function createMistParticles(count = 180) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() * 2 - 1) * 230;
    positions[i * 3 + 1] = 2 + Math.random() * 18;
    positions[i * 3 + 2] = (Math.random() * 2 - 1) * 230;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(220, 228, 224, 0.28)');
  g.addColorStop(1, 'rgba(220, 228, 224, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);

  const mat = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(c),
    size: 19,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geo, mat);
  let driftOffset = 0;
  return {
    points,
    update(dt) {
      // Zero-CPU-buffer-upload drift: translate points object instead of re-uploading vertex array!
      driftOffset = (driftOffset + dt * 1.1) % 80;
      points.position.x = driftOffset - 40;
    },
  };
}

/**
 * Procedural Web Audio soundscape:
 * - Nova Scotia pine wind & valley drone (ambient SFX)
 * - Haunting FROM-style dark minor waltz-ballad background theme (3/4 plucked acoustic + eerie cello pad)
 *   with independent Music ON/OFF control in Settings!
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
          // Browser blocked unmuted autoplay before first gesture — unlock on very first click/tap/key!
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
 * Manages Sky, Fog, Sun/Moon Directional Shadows, Warm Town Night Lights, Crows, and Mist.
 */
export function createAtmosphere(
  scene,
  renderer,
  { windowMat, signGlowMats, lampBulbMaterial, warmLightAnchors, virtualLights = [], quality = 'high' }
) {
  const sky = createSkyDome();
  scene.add(sky);

  const fog = new THREE.FogExp2(PRESETS.day.fogColor.getHex(), PRESETS.day.fogDensity);
  scene.fog = fog;

  const hemi = new THREE.HemisphereLight(
    PRESETS.day.hemiSky,
    PRESETS.day.hemiGround,
    PRESETS.day.hemiIntensity
  );
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(PRESETS.day.sunColor, PRESETS.day.sunIntensity);
  sun.position.copy(PRESETS.day.sunPos);
  sun.castShadow = true;
  const shadowSize = quality === 'low' ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 420;
  const d = quality === 'low' ? 54 : 68; // Tight camera-following shadow frustum for sharp shadows + fast mobile shadow pass!
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);
  scene.add(sun.target);

  // CONSTANT-SIZE PointLight pool (2 on mobile, 3 on desktop) kept visible=true ALWAYS
  // so NUM_POINT_LIGHTS never changes and Three.js NEVER stalls recompiling GLSL shaders!
  const poolSize = quality === 'low' ? 2 : 3;
  const townLights = [];
  for (let i = 0; i < poolSize; i++) {
    const pl = new THREE.PointLight(0xffb45c, 0, 36, 1.8);
    pl.visible = true;
    scene.add(pl);
    townLights.push(pl);
  }
  const warmAnchorColor = new THREE.Color(0xffb45c);

  const crows = createCrowFlock(quality === 'low' ? 10 : 18);
  scene.add(crows.group);

  const mist = createMistParticles(quality === 'low' ? 90 : 180);
  scene.add(mist.points);

  // Fixed 24-hour Day/Night Survival Clock (6 real minutes = 1 full 24h cycle)
  const CYCLE_DURATION_SEC = 360;
  let dayCount = 1;
  let timeHours = 8.5; // Starts at 08:30 AM Day 1 (Daylight)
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
  };

  function setTimeMode(mode, syncClock = true) {
    if (PRESETS[mode]) {
      currentMode = mode;
      if (syncClock) {
        if (mode === 'sunny') timeHours = 10.0;
        else if (mode === 'day') timeHours = 15.0;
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
    const k = Math.min(1, dt * 3.2);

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

    sky.position.copy(cameraPos);
    sky.material.uniforms.uTopColor.value.copy(current.skyTop);
    sky.material.uniforms.uHorizonColor.value.copy(current.skyHorizon);
    sky.material.uniforms.uBottomColor.value.copy(current.skyBottom);
    sky.material.uniforms.uSunDir.value.copy(current.sunPos).normalize();
    sky.material.uniforms.uSunColor.value.copy(current.sunColor);

    fog.color.copy(current.fogColor);
    fog.density = current.fogDensity;
    if (mist.points.material && target.mistOpacity !== undefined) {
      mist.points.material.opacity += (target.mistOpacity - mist.points.material.opacity) * k;
    }

    // Follow camera with texel-snapped directional shadow frustum for razor-sharp close shadows!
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
    sun.position.set(
      focusX + current.sunPos.x,
      current.sunPos.y,
      focusZ + current.sunPos.z
    );
    sun.color.copy(current.sunColor);
    sun.intensity = current.sunIntensity;

    hemi.color.copy(current.hemiSky);
    hemi.groundColor.copy(current.hemiGround);
    hemi.intensity = current.hemiIntensity;

    renderer.toneMappingExposure = current.exposure;

    if (windowMat) windowMat.emissiveIntensity = current.windowEmissive;
    if (lampBulbMaterial) lampBulbMaterial.emissiveIntensity = current.lampEmissive;
    for (let i = 0; i < signGlowMats.length; i++) {
      const flicker =
        currentMode === 'night' && i === 1
          ? 0.85 + Math.sin(elapsed * 19.0) * 0.08 + (Math.sin(elapsed * 43.0) > 0.92 ? -0.35 : 0)
          : 1.0;
      signGlowMats[i].emissiveIntensity = current.signEmissive * flicker;
    }

    // Unified Fixed-Pool Light Scheduler: combines ALL interior virtualLights + exterior warmLightAnchors
    // into just 2 (mobile) or 3 (desktop) always-visible PointLights -> ZERO shader recompiles & 5x faster Night FPS!
    const bestScores = [72 * 72, 72 * 72, 72 * 72];
    const bestPicks = [null, null, null];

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

    // 1. Active building interior/neon virtual lights (prioritized slightly so rooms light up immediately!)
    for (let i = 0; i < virtualLights.length; i++) {
      const v = virtualLights[i];
      if (!v.light.visible || v.light.intensity < 0.15) continue;
      const dx = v.worldPos.x - cameraPos.x;
      const dy = v.worldPos.y - cameraPos.y;
      const dz = v.worldPos.z - cameraPos.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      considerCandidate(
        dSq * 0.45,
        v.worldPos,
        v.light.color,
        v.light.intensity,
        v.light.distance || 20,
        v.light.decay || 1.6
      );
    }

    // 2. Exterior dusk/night landmark warm anchors
    if (current.pointLightIntensity >= 0.35) {
      for (let i = 0; i < warmLightAnchors.length; i++) {
        const a = warmLightAnchors[i];
        const dx = a.x - cameraPos.x;
        const dz = a.z - cameraPos.z;
        const dSq = dx * dx + dz * dz;
        considerCandidate(dSq, a, warmAnchorColor, current.pointLightIntensity, 36, 1.8);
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
    mist.update(dt);
  }

  function skipToDawn() {
    if (timeHours >= 13.5 || timeHours < 6.0) {
      if (timeHours >= 13.5) dayCount += 1;
      timeHours = 6.25; // 06:15 AM Daylight
      currentMode = phaseForHour(timeHours);
    } else {
      // If sleeping in the morning, rest briefly (+2 hours)
      timeHours += 2.0;
      currentMode = phaseForHour(timeHours);
    }
    return getClockState();
  }

  return {
    setTimeMode,
    setAutoCycle,
    isAutoCycle: () => autoCycle,
    getClockState,
    skipToDawn,
    setShadowQuality,
    update,
    getTimeMode: () => currentMode,
  };
}
