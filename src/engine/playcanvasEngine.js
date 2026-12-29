import {
  ADDRESS_CLAMP_TO_EDGE,
  ADDRESS_MIRRORED_REPEAT,
  ADDRESS_REPEAT,
  Application,
  BLEND_ADDITIVEALPHA,
  BLEND_NONE,
  BLEND_NORMAL,
  BoundingBox,
  BUFFER_DYNAMIC,
  CameraFrame,
  CameraFrameEffect,
  Color,
  COMPOSESLOT_LDR,
  createGraphicsDevice,
  CULLFACE_BACK,
  CULLFACE_FRONT,
  CULLFACE_NONE,
  Entity,
  EnvLighting,
  FILLMODE_NONE,
  FILTER_LINEAR,
  FILTER_LINEAR_MIPMAP_LINEAR,
  FOG_EXP2,
  LIGHTFALLOFF_LINEAR,
  Mesh,
  MeshInstance,
  PIXELFORMAT_RGBA8,
  PlaneGeometry,
  PRIMITIVE_LINES,
  PRIMITIVE_TRIANGLES,
  Quat,
  RESOLUTION_AUTO,
  SHADOW_PCF3_32F,
  SSAOTYPE_LIGHTING,
  SSAOTYPE_NONE,
  StandardMaterial,
  Texture,
  TEXTUREPROJECTION_EQUIRECT,
  TONEMAP_ACES2,
  Vec3,
  VertexBuffer,
  VertexFormat,
  version as PC_VERSION,
} from 'playcanvas';
import * as THREE from 'three';

const pc = {
  ADDRESS_CLAMP_TO_EDGE,
  ADDRESS_MIRRORED_REPEAT,
  ADDRESS_REPEAT,
  Application,
  BLEND_ADDITIVEALPHA,
  BLEND_NONE,
  BLEND_NORMAL,
  BoundingBox,
  BUFFER_DYNAMIC,
  CameraFrame,
  CameraFrameEffect,
  Color,
  COMPOSESLOT_LDR,
  createGraphicsDevice,
  CULLFACE_BACK,
  CULLFACE_FRONT,
  CULLFACE_NONE,
  Entity,
  EnvLighting,
  FILLMODE_NONE,
  FILTER_LINEAR,
  FILTER_LINEAR_MIPMAP_LINEAR,
  FOG_EXP2,
  LIGHTFALLOFF_LINEAR,
  Mesh,
  MeshInstance,
  PIXELFORMAT_RGBA8,
  PlaneGeometry,
  PRIMITIVE_LINES,
  PRIMITIVE_TRIANGLES,
  Quat,
  RESOLUTION_AUTO,
  SHADOW_PCF3_32F,
  SSAOTYPE_LIGHTING,
  SSAOTYPE_NONE,
  StandardMaterial,
  Texture,
  TEXTUREPROJECTION_EQUIRECT,
  TONEMAP_ACES2,
  Vec3,
  VertexBuffer,
  VertexFormat,
  version: PC_VERSION,
};

const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _tmpNormMat = new THREE.Matrix3();
const _tmpV3 = new THREE.Vector3();
const _tmpSrgb = { r: 1, g: 1, b: 1 };

export function toPcColor(threeColor, out = new pc.Color(1, 1, 1, 1)) {
  if (!threeColor) return out.set(1, 1, 1, 1);
  threeColor.getRGB(_tmpSrgb, THREE.SRGBColorSpace);
  return out.set(_tmpSrgb.r, _tmpSrgb.g, _tmpSrgb.b, 1);
}

function isObjectChainVisible(obj) {
  let cur = obj;
  while (cur) {
    if (cur.visible === false) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * Distinguishes TRULY moving meshes (doors, curtains, fans, flags, vehicles, characters,
 * NPCs, monsters, weapons, talismans, corpses, cutscene) from static landmark building walls
 * whose top-level `Landmark_*` group was only tagged `userData.dynamic = true` to skip
 * Three.js's global `batchStaticGroup`.
 */
function classifyObjectMobility(obj) {
  let cullGroup = null;
  let cur = obj;
  while (cur) {
    const nm = cur.name || '';
    if (
      nm.startsWith('DoorLeaf_') ||
      nm.startsWith('Drawer_') ||
      nm.startsWith('Prop_boyd_revolver') ||
      nm.startsWith('CeilingFan_') ||
      nm === 'PlayerCorpses' ||
      nm.includes('Player') ||
      nm.includes('Monster') ||
      nm.includes('NPC') ||
      nm.includes('Weapon') ||
      nm.includes('Talisman') ||
      nm.includes('TheBox') ||
      nm.startsWith('CharKit_')
    ) {
      return { isMoving: true, cullGroup: null };
    }
    // Distance-culled interior prop containers or whole-scene cutscene group (static geometry whose group visibility toggles!)
    if (nm.includes('Interior_Props') || nm.includes('InteriorDynamic') || nm === 'ArrivalIntroCutscene') {
      if (!nm.includes('InteriorDynamic')) {
        cullGroup = cur;
      }
    }
    if (
      cur.userData?.dynamic &&
      !nm.startsWith('Landmark_') &&
      !nm.includes('Exterior_Shell') &&
      !nm.includes('Interior_Architecture') &&
      !nm.includes('_Static') &&
      !nm.includes('_Transparent') &&
      !nm.includes('Interior_Props') &&
      !nm.startsWith('BatchedStaticMesh') &&
      nm !== 'Scene' &&
      nm !== 'AuxScene' &&
      nm !== 'StreetLampVolumetricFX' &&
      (cur === obj ||
        nm === 'ChassisSprung' ||
        nm.startsWith('VehKit_') ||
        (cur.children?.length > 0 &&
          cur.children.length <= 10 &&
          !nm.includes('Props') &&
          !nm.includes('InteriorDynamic') &&
          cur.children.every((ch) => ch.isMesh && !ch.name?.includes('Exterior_Shell') && !ch.name?.includes('Interior_Architecture'))))
    ) {
      // Genuine moving leaf or drivable vehicle assembly
      return { isMoving: true, cullGroup: null };
    }
    if (cur.userData?.dynamic && (nm.includes('Props') || nm.includes('InteriorDynamic')) && nm !== 'StreetLampVolumetricFX') {
      cullGroup = cur;
    }
    cur = cur.parent;
  }
  if (obj.userData?.dynamic && obj.geometry?.type === 'PlaneGeometry' && obj.castShadow) {
    return { isMoving: true, cullGroup: null }; // Waving Post Office US Flag
  }
  return { isMoving: false, cullGroup };
}

function isInteriorPropAncestor(obj) {
  let cur = obj;
  while (cur) {
    const nm = cur.name || '';
    if (nm.includes('Interior_Props') || nm.includes('Interior_Architecture')) return true;
    cur = cur.parent;
  }
  return false;
}

/**
 * Custom Zero-Extra-Pass 35mm Film Grain CameraFrameEffect (Dual GLSL + WGSL).
 * Updates its uniform directly via cached ScopeId so `cameraFrame.update()` NEVER
 * has to rebuild the render-pass graph on every frame!
 */
const FILM_GRAIN_GLSL = `
  uniform vec4 uFilmGrainParams; // x: timeSeed, y: intensity, z: width, w: height

  float pcFilmHash(vec2 p, float t) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031 + vec3(t * 0.173, t * 0.291, t * 0.419));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 applyFilmGrain(vec3 color, vec2 uv) {
    vec2 grainCoord = floor(uv * uFilmGrainParams.zw * 0.94);
    float tSeed = uFilmGrainParams.x;
    float n1 = pcFilmHash(grainCoord, tSeed);
    float n2 = pcFilmHash(grainCoord + vec2(17.0, 31.0), tSeed + 0.37);
    float grain = (n1 + n2 - 1.0);
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float weight = mix(1.0, 0.25, smoothstep(0.55, 0.98, luma)) * smoothstep(0.035, 0.25, luma);
    return clamp(color + vec3(grain * uFilmGrainParams.y * weight), vec3(0.0), vec3(1.0));
  }
`;

const FILM_GRAIN_WGSL = `
  uniform uFilmGrainParams: vec4f;

  fn pcFilmHash(p: vec2f, t: f32) -> f32 {
    var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031 + vec3f(t * 0.173, t * 0.291, t * 0.419));
    p3 = p3 + dot(p3, vec3f(p3.y, p3.z, p3.x) + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  fn applyFilmGrain(color: vec3f, uv: vec2f) -> vec3f {
    let grainCoord = floor(uv * uniform.uFilmGrainParams.zw * 0.94);
    let tSeed = uniform.uFilmGrainParams.x;
    let n1 = pcFilmHash(grainCoord, tSeed);
    let n2 = pcFilmHash(grainCoord + vec2f(17.0, 31.0), tSeed + 0.37);
    let grain = (n1 + n2 - 1.0);
    let luma = dot(color, vec3f(0.2126, 0.7152, 0.0722));
    let weight = mix(1.0, 0.25, smoothstep(0.55, 0.98, luma)) * smoothstep(0.035, 0.25, luma);
    return clamp(color + vec3f(grain * uniform.uFilmGrainParams.y * weight), vec3f(0.0), vec3f(1.0));
  }
`;

class FilmGrainEffect extends pc.CameraFrameEffect {
  intensity = 0.012;
  time = 0;
  width = 1280;
  height = 720;
  _params = new Float32Array(4);
  _scopeId = null;

  constructor(device) {
    super(device, 'filmGrain', {
      slot: pc.COMPOSESLOT_LDR,
      glsl: FILM_GRAIN_GLSL,
      wgsl: FILM_GRAIN_WGSL,
    });
    this._scopeId = device.scope.resolve('uFilmGrainParams');
  }

  get active() {
    return this.enabled && this.intensity > 0.0001;
  }

  syncUniformFast(elapsed, w, h) {
    this.time = elapsed;
    this.width = w;
    this.height = h;
    this._params[0] = (elapsed * 24.0) % 1.0;
    this._params[1] = this.intensity;
    this._params[2] = w;
    this._params[3] = h;
    this._scopeId.setValue(this._params);
  }

  update() {
    this.syncUniformFast(this.time, this.width, this.height);
  }
}

function buildEquirectSkyCanvas(
  topCol,
  horizonCol,
  bottomCol,
  { timeMode = 'day', moonIllum = 0.5, moonPhase = 0.5, sunDir = null } = {}
) {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  const toCss = (col, a = 1) =>
    `rgba(${Math.round(Math.min(1, col.r) * 255)}, ${Math.round(Math.min(1, col.g) * 255)}, ${Math.round(Math.min(1, col.b) * 255)}, ${a})`;

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, toCss(topCol));
  g.addColorStop(0.47, toCss(horizonCol));
  g.addColorStop(0.55, toCss(horizonCol));
  g.addColorStop(1.0, toCss(bottomCol));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const isNight = timeMode === 'night';
  const isDusk = timeMode === 'dusk';

  if (isNight || isDusk) {
    const nightVis = isNight ? 1.0 : 0.35;
    const moonWash = isNight ? 1.0 - moonIllum * 0.55 : 0.6;

    // Soft tilted Milky Way galaxy band across the night dome
    ctx.save();
    ctx.translate(W * 0.52, H * 0.24);
    ctx.rotate(-0.32);
    const mwGrad = ctx.createLinearGradient(0, -34, 0, 34);
    const mwAlpha = 0.28 * nightVis * moonWash;
    mwGrad.addColorStop(0.0, 'rgba(90, 115, 165, 0)');
    mwGrad.addColorStop(0.35, `rgba(115, 138, 195, ${mwAlpha * 0.65})`);
    mwGrad.addColorStop(0.5, `rgba(182, 186, 224, ${mwAlpha})`);
    mwGrad.addColorStop(0.65, `rgba(135, 128, 182, ${mwAlpha * 0.6})`);
    mwGrad.addColorStop(1.0, 'rgba(90, 115, 165, 0)');
    ctx.fillStyle = mwGrad;
    ctx.fillRect(-W * 0.65, -34, W * 1.3, 68);
    // Faint dust-cloud knots along Milky Way core
    for (let i = 0; i < 42; i++) {
      const mx = ((i * 73) % W) - W * 0.5;
      const my = Math.sin(i * 1.7) * 14;
      const mr = 10 + (i % 16);
      const kg = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
      kg.addColorStop(0, `rgba(210, 212, 240, ${0.12 * nightVis * moonWash})`);
      kg.addColorStop(1, 'rgba(120, 140, 190, 0)');
      ctx.fillStyle = kg;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Multi-magnitude starfield
    const starCount = isNight ? 320 : 90;
    for (let i = 0; i < starCount; i++) {
      const sx = ((i * 197 + 43) % W);
      const sy = ((i * 89 + 17) % Math.floor(H * 0.44));
      const r = i % 19 === 0 ? 1.55 : i % 7 === 0 ? 1.15 : 0.72;
      const alpha = (0.35 + ((i * 37) % 65) / 100) * nightVis * moonWash;
      const warm = i % 5 === 0;
      ctx.fillStyle = warm
        ? `rgba(255, 238, 208, ${alpha})`
        : `rgba(214, 230, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Moon Disc + Lunar Phase Terminator + Soft Halo
    const u = sunDir ? ((Math.atan2(sunDir.x, -sunDir.z) / (Math.PI * 2)) + 1.0) % 1.0 : 0.38;
    const v = sunDir ? 0.5 - Math.asin(Math.max(-0.98, Math.min(0.98, sunDir.y))) / Math.PI : 0.24;
    const mx = u * W;
    const my = Math.min(H * 0.42, Math.max(22, v * H));
    const mr = 9.5;
    const haloR = 32 + moonIllum * 34;
    const halo = ctx.createRadialGradient(mx, my, mr * 0.6, mx, my, haloR);
    halo.addColorStop(0, `rgba(210, 226, 250, ${(0.12 + moonIllum * 0.42) * nightVis})`);
    halo.addColorStop(1, 'rgba(130, 165, 215, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Moon lit face clipped cleanly to phase
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.clip();
    // Subtle dark earthshine disk
    ctx.fillStyle = `rgba(38, 48, 66, ${0.75 * nightVis})`;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    if (moonIllum > 0.04) {
      ctx.fillStyle = `rgba(236, 242, 252, ${0.96 * nightVis})`;
      ctx.beginPath();
      const waxing = moonPhase <= 0.5;
      if (moonIllum > 0.94) {
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
      } else {
        // Draw crescent/quarter/gibbous lit half + terminator ellipse
        ctx.arc(mx, my, mr, waxing ? -Math.PI * 0.5 : Math.PI * 0.5, waxing ? Math.PI * 0.5 : -Math.PI * 0.5, false);
        ctx.fill();
        const termW = Math.abs(Math.cos(moonPhase * Math.PI * 2)) * mr;
        ctx.fillStyle = moonIllum > 0.5 ? `rgba(236, 242, 252, ${0.96 * nightVis})` : `rgba(38, 48, 66, ${0.85 * nightVis})`;
        ctx.beginPath();
        ctx.ellipse(mx, my, Math.max(0.5, termW), mr, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      // Subtle lunar maria craters
      ctx.fillStyle = 'rgba(130, 142, 160, 0.22)';
      ctx.beginPath();
      ctx.arc(mx - 2.4, my - 1.5, 2.2, 0, Math.PI * 2);
      ctx.arc(mx + 2.8, my + 2.1, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Daytime / Dusk Sun Disc & Soft Clouds
  if (!isNight) {
    const u = sunDir ? ((Math.atan2(sunDir.x, -sunDir.z) / (Math.PI * 2)) + 1.0) % 1.0 : 0.62;
    const v = sunDir ? 0.5 - Math.asin(Math.max(-0.98, Math.min(0.98, sunDir.y))) / Math.PI : 0.26;
    const sx = u * W;
    const sy = Math.min(H * 0.45, Math.max(18, v * H));
    const sunHalo = ctx.createRadialGradient(sx, sy, 4, sx, sy, isDusk ? 72 : 54);
    sunHalo.addColorStop(0, isDusk ? 'rgba(255, 212, 148, 0.95)' : 'rgba(255, 250, 232, 0.95)');
    sunHalo.addColorStop(0.28, isDusk ? 'rgba(255, 162, 102, 0.45)' : 'rgba(255, 240, 204, 0.34)');
    sunHalo.addColorStop(1, 'rgba(255, 220, 180, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sx, sy, isDusk ? 72 : 54, 0, Math.PI * 2);
    ctx.fill();

    // Soft layered clouds across upper dome
    const cloudCount = timeMode === 'sunny' ? 24 : 38;
    const cloudBase = isDusk
      ? 'rgba(232, 168, 142,'
      : timeMode === 'sunny'
        ? 'rgba(246, 249, 252,'
        : 'rgba(218, 226, 234,';
    for (let i = 0; i < cloudCount; i++) {
      const cx = ((i * 67 + 20) % W);
      const cy = 22 + ((i * 31) % 78);
      const cw = 26 + (i % 5) * 14;
      const ch = 7 + (i % 3) * 5;
      const alpha = (timeMode === 'sunny' ? 0.34 : 0.48) - (cy / 240);
      const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, cw);
      cg.addColorStop(0, `${cloudBase} ${Math.max(0.08, alpha)})`);
      cg.addColorStop(1, `${cloudBase} 0)`);
      ctx.save();
      ctx.scale(1, ch / cw);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy * (cw / ch), cw, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Faint moonlit clouds at night (brighter on Full Moon!)
    for (let i = 0; i < 16; i++) {
      const cx = ((i * 97 + 15) % W);
      const cy = 28 + ((i * 29) % 68);
      const cw = 32 + (i % 4) * 14;
      const ch = 8 + (i % 3) * 4;
      const alpha = 0.08 + moonIllum * 0.14;
      const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, cw);
      cg.addColorStop(0, `rgba(148, 172, 206, ${alpha})`);
      cg.addColorStop(1, 'rgba(120, 145, 180, 0)');
      ctx.save();
      ctx.scale(1, ch / cw);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy * (cw / ch), cw, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  return c;
}

/**
 * PlayCanvas v2.25 Primary Game Engine Runtime:
 * - Supports live progressive Terrain-First world streaming (`bridgeSubtree` + immediate live rendering)
 * - Merges static world & building sub-meshes per material to eliminate draw-call lag
 * - Hosts native PlayCanvas Game Engine entities (`addNativeEntity` / `onNativeUpdate`, e.g. Drivable Ambulance #45)
 * - Runs simultaneous GPU Clustered Lighting (31 streetlamps + 47 interiors + emergency strobes + headlights)
 * - Runs Academy ACES 2.0 (`TONEMAP_ACES2`) Cinema Color Grading, SSAO, TAA, Bloom, Vignette & fine 35mm Film Grain
 */
export async function createPlayCanvasEngineBridge(canvas, { isMobile = false } = {}) {
  const preferWebGpu =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('webgpu');

  const device = await pc.createGraphicsDevice(canvas, {
    deviceTypes: preferWebGpu ? ['webgpu', 'webgl2'] : ['webgl2'],
    antialias: false,
    powerPreference: 'high-performance',
    alpha: false,
  });

  let isSoftwareGl = false;
  try {
    const gl = device.gl;
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);
    }
  } catch {}

  const app = new pc.Application(canvas, { graphicsDevice: device });
  app.setCanvasFillMode(pc.FILLMODE_NONE);
  app.setCanvasResolution(pc.RESOLUTION_AUTO);

  const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  device.maxPixelRatio = isSoftwareGl ? 1.0 : Math.min(nativeDpr, isMobile ? 1.15 : 1.55);
  app.resizeCanvas(window.innerWidth, window.innerHeight);

  // =========================================================================
  // 1. ULTRA-FAST GPU CLUSTERED LIGHTING (ZERO SHADOW-ATLAS THRASHING)
  // =========================================================================
  const lighting = app.scene.lighting;
  lighting.cells = new pc.Vec3(16, 4, 16);
  lighting.maxLightsPerCell = 48;
  // Disable per-omni/spot shadow atlas compilation so lit shaders stay compact & evaluate
  // 60+ simultaneous clustered lights in 1 single lookup at 60-120 FPS; Sun uses 2-cascade PCF3 shadows!
  lighting.shadowsEnabled = false;
  lighting.cookiesEnabled = false;
  lighting.areaLightsEnabled = false;

  app.scene.fog.type = pc.FOG_EXP2;
  app.scene.fog.color.set(0.42, 0.48, 0.53);
  app.scene.fog.density = 0.0044;
  app.scene.ambientLight.set(0.30, 0.34, 0.36);
  app.scene.exposure = 1.22;

  // =========================================================================
  // 2. CAMERA & ACADEMY ACES 2.0 CINEMA COLOR GRADING PIPELINE
  // =========================================================================
  const cameraEntity = new pc.Entity('FromvillePlayCanvasCamera');
  cameraEntity.addComponent('camera', {
    fov: isMobile ? 66 : 60,
    nearClip: 0.14,
    farClip: 850,
    clearColor: new pc.Color(0.38, 0.45, 0.50, 1),
  });
  app.root.addChild(cameraEntity);

  const cameraFrame = new pc.CameraFrame(app, cameraEntity.camera);
  cameraFrame.rendering.toneMapping = pc.TONEMAP_ACES2;
  cameraFrame.rendering.sharpness = isSoftwareGl || isMobile ? 0.0 : 0.28;
  cameraFrame.rendering.samples = 1;
  cameraFrame.rendering.renderTargetScale = isSoftwareGl ? 0.5 : isMobile ? 0.85 : 1.0;

  // Screen-Space Ambient Occlusion (crisp contact grounding at lighter sample cost!)
  cameraFrame.ssao.type = isSoftwareGl || isMobile ? pc.SSAOTYPE_NONE : pc.SSAOTYPE_LIGHTING;
  cameraFrame.ssao.intensity = 0.48;
  cameraFrame.ssao.radius = 2.8;
  cameraFrame.ssao.samples = 6;
  cameraFrame.ssao.power = 3.6;
  cameraFrame.ssao.blurEnabled = true;

  // Temporal Anti-Aliasing
  cameraFrame.taa.enabled = !isSoftwareGl && !isMobile;
  cameraFrame.taa.jitter = 0.5;

  // Physical HDR Mipmap Bloom — subtle Netflix halation glow on streetlamps & headlights
  cameraFrame.bloom.intensity = isSoftwareGl ? 0.0 : isMobile ? 0.008 : 0.018;
  cameraFrame.bloom.threshold = 0.96;
  cameraFrame.bloom.blurLevel = isMobile ? 4 : 8;

  // Netflix Prestige ACES 2.0 Color Grading (cool-teal shadows, warm amber highs, balanced contrast)
  cameraFrame.grading.enabled = true;
  cameraFrame.grading.contrast = 1.07;
  cameraFrame.grading.saturation = 0.97;
  cameraFrame.grading.brightness = 1.03;
  cameraFrame.grading.mixerRed.set(1.03, 0.0, -0.02);
  cameraFrame.grading.mixerGreen.set(0.0, 1.01, -0.01);
  cameraFrame.grading.mixerBlue.set(-0.02, 0.01, 1.04);

  // Strong shadow lift + highlight roll-off stops "too dark / too light" swings across all times of day
  cameraFrame.colorEnhance.enabled = !isSoftwareGl;
  cameraFrame.colorEnhance.shadows = 0.34;
  cameraFrame.colorEnhance.highlights = -0.26;
  cameraFrame.colorEnhance.midtones = 0.05;
  cameraFrame.colorEnhance.vibrance = 0.14;
  cameraFrame.colorEnhance.dehaze = 0.09;

  // Subtle Prestige Optical Vignette
  cameraFrame.vignette.intensity = 0.16;
  cameraFrame.vignette.inner = 0.62;
  cameraFrame.vignette.outer = 1.2;
  cameraFrame.vignette.curvature = 0.5;

  // Ultra-fine 35mm Cinema Film Grain
  const filmGrain = new FilmGrainEffect(device);
  filmGrain.intensity = 0.008;
  cameraFrame.addEffect(filmGrain);
  cameraFrame.update();

  // =========================================================================
  // 3. SKYBOX & PREFILTERED IBL ENVIRONMENT ATLAS
  // =========================================================================
  let envSourceTex = null;
  let envSkyboxCube = null;
  let envAtlasTex = null;
  let lastEnvPhaseKey = '';

  function updateEnvironmentIBL(
    topThreeCol,
    horizonThreeCol,
    bottomThreeCol,
    phaseKey,
    skyOpts = {}
  ) {
    if (phaseKey === lastEnvPhaseKey && envAtlasTex) return;
    lastEnvPhaseKey = phaseKey;

    const cTop = toPcColor(topThreeCol, new pc.Color());
    const cHor = toPcColor(horizonThreeCol, new pc.Color());
    const cBot = toPcColor(bottomThreeCol, new pc.Color());
    const skyCanvas = buildEquirectSkyCanvas(cTop, cHor, cBot, skyOpts);

    if (envSourceTex) envSourceTex.destroy();
    if (envSkyboxCube) envSkyboxCube.destroy();
    if (envAtlasTex) envAtlasTex.destroy();

    envSourceTex = new pc.Texture(device, {
      name: 'FromvilleEquirectSky',
      width: skyCanvas.width,
      height: skyCanvas.height,
      format: pc.PIXELFORMAT_RGBA8,
      projection: pc.TEXTUREPROJECTION_EQUIRECT,
      srgb: true,
      mipmaps: false,
      minFilter: pc.FILTER_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_REPEAT,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    envSourceTex.setSource(skyCanvas);

    envSkyboxCube = pc.EnvLighting.generateSkyboxCubemap(envSourceTex, 128);
    const lightingSrc = pc.EnvLighting.generateLightingSource(envSourceTex, { size: 128 });
    envAtlasTex = pc.EnvLighting.generateAtlas(lightingSrc);
    lightingSrc.destroy();

    app.scene.skybox = envSkyboxCube;
    app.scene.envAtlas = envAtlasTex;
    app.scene.skyboxMip = 1;
  }

  updateEnvironmentIBL(
    new THREE.Color('#3e5466'),
    new THREE.Color('#7a8c98'),
    new THREE.Color('#36423a'),
    'init'
  );

  // =========================================================================
  // 4. NATIVE PLAYCANVAS ENTITIES & STATIC BATCHING / MATERIAL CONVERTERS
  // =========================================================================
  const nativeRoot = new pc.Entity('FromvilleNativePlayCanvasEntities');
  app.root.addChild(nativeRoot);
  const nativeUpdaters = [];

  function addNativeEntity(entity, updateFn = null) {
    nativeRoot.addChild(entity);
    if (typeof updateFn === 'function') {
      nativeUpdaters.push(updateFn);
    }
    return entity;
  }

  const texCache = new Map();
  const matCache = new Map();
  const animatedMaterials = []; // Only truly dynamic materials (~45 instead of 1,339!)
  const meshCache = new Map();
  const bridgedObjects = new WeakSet();

  const dynamicMeshBindings = []; // Only truly moving nodes (~190 instead of 3,713!)
  const cullGroupBindings = new Map(); // threeGroup -> { threeGroup, pcGroupEntity, lastVis }
  const dynamicLineBindings = [];
  const dynamicBillboardBindings = [];
  const dynamicRingBindings = [];
  const dynamicLightBindings = [];

  function getOrCreateCullGroupEntity(threeGroup) {
    if (!threeGroup) return app.root;
    let entry = cullGroupBindings.get(threeGroup);
    if (!entry) {
      const ent = new pc.Entity(threeGroup.name || 'CullGroup');
      ent.enabled = isObjectChainVisible(threeGroup);
      app.root.addChild(ent);
      entry = { threeGroup, pcGroupEntity: ent, lastVis: ent.enabled };
      cullGroupBindings.set(threeGroup, entry);
    }
    return entry.pcGroupEntity;
  }

  function wrapAddressMode(threeWrap) {
    if (threeWrap === THREE.RepeatWrapping) return pc.ADDRESS_REPEAT;
    if (threeWrap === THREE.MirroredRepeatWrapping) return pc.ADDRESS_MIRRORED_REPEAT;
    return pc.ADDRESS_CLAMP_TO_EDGE;
  }

  function convertTexture(threeTex, forceLinear = false) {
    if (!threeTex || !threeTex.image) return null;
    const key = `${threeTex.uuid}_${forceLinear ? 'lin' : 'col'}`;
    if (texCache.has(key)) return texCache.get(key);

    const img = threeTex.image;
    const w = img.width || img.videoWidth || 256;
    const h = img.height || img.videoHeight || 256;
    const isSrgb = !forceLinear && threeTex.colorSpace === THREE.SRGBColorSpace;

    const pcTex = new pc.Texture(device, {
      name: threeTex.name || `Tex_${threeTex.uuid.slice(0, 6)}`,
      width: w,
      height: h,
      format: pc.PIXELFORMAT_RGBA8,
      srgb: isSrgb,
      flipY: Boolean(threeTex.flipY),
      mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      anisotropy: isSoftwareGl ? 1 : isMobile ? 4 : 8,
      addressU: wrapAddressMode(threeTex.wrapS),
      addressV: wrapAddressMode(threeTex.wrapT),
    });
    pcTex.setSource(img);
    texCache.set(key, pcTex);
    return pcTex;
  }

  function isLikelyAnimatedMaterial(threeMat, meshName = '') {
    const nm = `${threeMat.name || ''} ${meshName}`.toLowerCase();
    if (/^road_/i.test(meshName)) return true;
    if (threeMat.userData?.keepUnlit) return true;
    if (threeMat.emissive && (threeMat.emissive.r > 0.01 || threeMat.emissive.g > 0.01 || threeMat.emissive.b > 0.01)) {
      return true;
    }
    if (/headlight|taillight|reverselight|strobe|neon|glow|fluor|bulb|flame|smoke|fire|dome|dash|corpse/.test(nm)) {
      return true;
    }
    return false;
  }

  function convertMaterial(threeMat, hasVertexColors = false, meshName = '') {
    if (!threeMat) {
      const fallback = new pc.StandardMaterial();
      fallback.update();
      return fallback;
    }
    const isAnimatedMat = isLikelyAnimatedMaterial(threeMat, meshName);
    const texSig = [
      threeMat.map ? `${threeMat.map.uuid}:${threeMat.map.repeat.x.toFixed(2)},${threeMat.map.repeat.y.toFixed(2)}` : '0',
      threeMat.normalMap ? threeMat.normalMap.uuid : '0',
      threeMat.bumpMap ? threeMat.bumpMap.uuid : '0',
      threeMat.roughnessMap ? threeMat.roughnessMap.uuid : '0',
      threeMat.metalnessMap ? threeMat.metalnessMap.uuid : '0',
      threeMat.emissiveMap ? threeMat.emissiveMap.uuid : '0',
    ].join('|');
    const key = !isAnimatedMat
      ? `st_${threeMat.isMeshBasicMaterial ? 'b' : 's'}_${threeMat.color ? threeMat.color.getHexString() : 'fff'}_r${Math.round((threeMat.roughness ?? 0.82) * 20)}_m${Math.round((threeMat.metalness ?? 0.04) * 20)}_vc${hasVertexColors ? 1 : 0}_s${threeMat.side}_t${threeMat.transparent ? Math.round((threeMat.opacity ?? 1) * 20) : 'op'}_a${Math.round((threeMat.alphaTest ?? 0) * 20)}_f${threeMat.fog !== false ? 1 : 0}_${texSig}`
      : `${threeMat.uuid}_vc${hasVertexColors ? 1 : 0}`;
    if (matCache.has(key)) return matCache.get(key);

    const pm = new pc.StandardMaterial();
    pm.name = threeMat.name || `PCMat_${threeMat.uuid.slice(0, 6)}`;
    pm.useAO = true;

    const isUnlit =
      Boolean(threeMat.isMeshBasicMaterial) ||
      Boolean(threeMat.isLineBasicMaterial) ||
      Boolean(threeMat.userData?.keepUnlit);
    pm.useLighting = !isUnlit;
    pm.useSkybox = !isUnlit;
    pm.useFog = threeMat.fog !== false;

    if (threeMat.color) {
      toPcColor(threeMat.color, pm.diffuse);
      if (isUnlit) {
        toPcColor(threeMat.color, pm.emissive);
        pm.emissiveIntensity = 1.0;
        pm.diffuse.set(0, 0, 0);
      }
    }

    if (hasVertexColors || threeMat.vertexColors) {
      pm.diffuseVertexColor = true;
      pm.vertexColorGamma = false;
    }

    if (threeMat.map) {
      const dTex = convertTexture(threeMat.map, false);
      if (dTex) {
        if (isUnlit) {
          pm.emissiveMap = dTex;
          pm.emissiveMapTiling.set(threeMat.map.repeat.x, threeMat.map.repeat.y);
          pm.emissiveMapOffset.set(threeMat.map.offset.x, threeMat.map.offset.y);
          if (threeMat.transparent) {
            pm.opacityMap = dTex;
            pm.opacityMapChannel = 'a';
            pm.opacityMapTiling.set(threeMat.map.repeat.x, threeMat.map.repeat.y);
            pm.opacityMapOffset.set(threeMat.map.offset.x, threeMat.map.offset.y);
          }
        } else {
          pm.diffuseMap = dTex;
          pm.diffuseMapTiling.set(threeMat.map.repeat.x, threeMat.map.repeat.y);
          pm.diffuseMapOffset.set(threeMat.map.offset.x, threeMat.map.offset.y);
          if (threeMat.transparent || threeMat.alphaTest > 0) {
            pm.opacityMap = dTex;
            pm.opacityMapChannel = 'a';
            pm.opacityMapTiling.set(threeMat.map.repeat.x, threeMat.map.repeat.y);
            pm.opacityMapOffset.set(threeMat.map.offset.x, threeMat.map.offset.y);
          }
        }
      }
    }

    if (!isUnlit) {
      pm.useMetalness = true;
      pm.metalness = threeMat.metalness ?? 0.04;
      if (threeMat.metalnessMap) {
        const mTex = convertTexture(threeMat.metalnessMap, true);
        if (mTex) {
          pm.metalnessMap = mTex;
          pm.metalnessMapChannel = 'b';
          pm.metalnessMapTiling.set(threeMat.metalnessMap.repeat.x, threeMat.metalnessMap.repeat.y);
        }
      }

      pm.glossInvert = true;
      pm.gloss = threeMat.roughness ?? 0.82;
      const rSrc = threeMat.roughnessMap || threeMat.metalnessMap;
      if (rSrc) {
        const rTex = convertTexture(rSrc, true);
        if (rTex) {
          pm.glossMap = rTex;
          pm.glossMapChannel = 'g';
          pm.glossMapTiling.set(rSrc.repeat.x, rSrc.repeat.y);
        }
      }

      if (threeMat.normalMap) {
        const nTex = convertTexture(threeMat.normalMap, true);
        if (nTex) {
          pm.normalMap = nTex;
          pm.normalMapTiling.set(threeMat.normalMap.repeat.x, threeMat.normalMap.repeat.y);
          pm.bumpiness = threeMat.normalScale ? threeMat.normalScale.x : 1.0;
        }
      } else if (threeMat.bumpMap && !isSoftwareGl) {
        const bTex = convertTexture(threeMat.bumpMap, true);
        if (bTex) {
          pm.heightMap = bTex;
          pm.heightMapChannel = 'r';
          pm.heightMapTiling.set(threeMat.bumpMap.repeat.x, threeMat.bumpMap.repeat.y);
          pm.bumpiness = Math.min(1.25, (threeMat.bumpScale ?? 0.025) * 11.0);
        }
      }

      if (threeMat.emissive) {
        toPcColor(threeMat.emissive, pm.emissive);
        pm.emissiveIntensity = threeMat.emissiveIntensity ?? 0.0;
      }
      if (threeMat.emissiveMap) {
        const eTex = convertTexture(threeMat.emissiveMap, false);
        if (eTex) {
          pm.emissiveMap = eTex;
          pm.emissiveMapTiling.set(threeMat.emissiveMap.repeat.x, threeMat.emissiveMap.repeat.y);
        }
      }
    }

    if (threeMat.alphaTest > 0) {
      pm.alphaTest = threeMat.alphaTest;
    }

    if (threeMat.transparent) {
      pm.blendType =
        threeMat.blending === THREE.AdditiveBlending ? pc.BLEND_ADDITIVEALPHA : pc.BLEND_NORMAL;
      pm.opacity = threeMat.opacity ?? 1.0;
      pm.depthWrite = Boolean(threeMat.depthWrite);
    } else {
      pm.blendType = pc.BLEND_NONE;
      pm.opacity = 1.0;
      pm.depthWrite = threeMat.depthWrite !== false;
    }

    pm.cull =
      threeMat.side === THREE.DoubleSide
        ? pc.CULLFACE_NONE
        : threeMat.side === THREE.BackSide
        ? pc.CULLFACE_FRONT
        : pc.CULLFACE_BACK;

    pm.update();
    matCache.set(key, pm);

    if (isAnimatedMat) {
      animatedMaterials.push({
        threeMat,
        pcMat: pm,
        isUnlit,
        lastEmissiveI: threeMat.emissiveIntensity ?? -1,
        lastRoughness: threeMat.roughness ?? -1,
        lastMetalness: threeMat.metalness ?? -1,
        lastOpacity: threeMat.opacity ?? 1,
        lastColorHex: threeMat.color ? threeMat.color.getHex() : -1,
        lastEmissiveHex: threeMat.emissive ? threeMat.emissive.getHex() : -1,
      });
    }
    return pm;
  }

  function extractFloatArray(attr) {
    if (!attr) return null;
    if (attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute) {
      return attr.array;
    }
    const out = new Float32Array(attr.count * attr.itemSize);
    for (let i = 0; i < attr.count; i++) {
      for (let k = 0; k < attr.itemSize; k++) {
        out[i * attr.itemSize + k] = attr.getComponent(i, k);
      }
    }
    return out;
  }

  function convertBufferGeometryToSubMeshes(geo) {
    if (!geo || !geo.attributes?.position) return [];
    if (meshCache.has(geo.uuid)) return meshCache.get(geo.uuid);

    if (!geo.attributes.normal) {
      geo.computeVertexNormals();
    }

    const posArr = extractFloatArray(geo.attributes.position);
    const normArr = extractFloatArray(geo.attributes.normal);
    const uvArr = geo.attributes.uv ? extractFloatArray(geo.attributes.uv) : null;

    let colors32 = null;
    if (geo.attributes.color) {
      const cAttr = geo.attributes.color;
      const vCount = cAttr.count;
      colors32 = new Uint8Array(vCount * 4);
      for (let i = 0; i < vCount; i++) {
        colors32[i * 4] = Math.max(0, Math.min(255, Math.round(cAttr.getX(i) * 255)));
        colors32[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(cAttr.getY(i) * 255)));
        colors32[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(cAttr.getZ(i) * 255)));
        colors32[i * 4 + 3] = 255;
      }
    }

    const idxAttr = geo.index;
    const groups =
      geo.groups && geo.groups.length > 0
        ? geo.groups
        : [{ start: 0, count: idxAttr ? idxAttr.count : geo.attributes.position.count, materialIndex: 0 }];

    const subMeshes = [];
    for (const grp of groups) {
      if (grp.count <= 0) continue;
      const pcMesh = new pc.Mesh(device);
      pcMesh.setPositions(posArr);
      if (normArr) pcMesh.setNormals(normArr);
      if (uvArr) pcMesh.setUvs(0, uvArr);
      if (colors32) pcMesh.setColors32(colors32);

      if (idxAttr) {
        const subIdx = new Uint32Array(grp.count);
        for (let i = 0; i < grp.count; i++) {
          subIdx[i] = idxAttr.getX(grp.start + i);
        }
        pcMesh.setIndices(subIdx);
      } else if (groups.length > 1) {
        const subIdx = new Uint32Array(grp.count);
        for (let i = 0; i < grp.count; i++) {
          subIdx[i] = grp.start + i;
        }
        pcMesh.setIndices(subIdx);
      }
      pcMesh.update(pc.PRIMITIVE_TRIANGLES);
      subMeshes.push({ pcMesh, materialIndex: grp.materialIndex || 0 });
    }

    meshCache.set(geo.uuid, subMeshes);
    return subMeshes;
  }

  function applyWorldMatrixToEntity(threeObj, entity) {
    threeObj.matrixWorld.decompose(_tmpPos, _tmpQuat, _tmpScale);
    entity.setPosition(_tmpPos.x, _tmpPos.y, _tmpPos.z);
    entity.setRotation(_tmpQuat.x, _tmpQuat.y, _tmpQuat.z, _tmpQuat.w);
    entity.setLocalScale(_tmpScale.x, _tmpScale.y, _tmpScale.z);
  }

  // Camera-facing quad mesh for billboards
  const billboardQuadMesh = pc.Mesh.fromGeometry(device, new pc.PlaneGeometry({ width: 1, height: 1 }));
  {
    billboardQuadMesh.setPositions(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0]));
    billboardQuadMesh.setNormals(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]));
    billboardQuadMesh.setUvs(0, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    billboardQuadMesh.setIndices(new Uint16Array([0, 1, 2, 2, 1, 3]));
    billboardQuadMesh.update(pc.PRIMITIVE_TRIANGLES);
  }

  let bridgedMeshCount = 0;
  let mergedStaticBatchCount = 0;
  let bridgedInstancedCount = 0;

  /**
   * Merges static non-moving sub-meshes sharing the same PlayCanvas material & parent container
   * into single world-space PlayCanvas Meshes — slashing thousands of static building draw calls
   * and directional shadow draw calls down to minimal combined batches!
   */
  function flushStaticBatchBuckets(buckets) {
    for (const bucket of buckets.values()) {
      const { pcMat, parentEntity, castShadow, receiveShadow, chunks } = bucket;
      if (chunks.length === 0) continue;

      if (chunks.length === 1 && chunks[0].directEntity) {
        chunks[0].directEntity();
        continue;
      }

      let totalVerts = 0;
      let totalIdx = 0;
      let anyColor = false;
      for (let i = 0; i < chunks.length; i++) {
        totalVerts += chunks[i].vCount;
        totalIdx += chunks[i].iCount;
        if (chunks[i].colors) anyColor = true;
      }
      if (totalVerts === 0 || totalIdx === 0) continue;

      const mergedPos = new Float32Array(totalVerts * 3);
      const mergedNorm = new Float32Array(totalVerts * 3);
      const mergedUv = new Float32Array(totalVerts * 2);
      const mergedCol = anyColor ? new Uint8Array(totalVerts * 4) : null;
      if (mergedCol) mergedCol.fill(255);
      const mergedIdx = new Uint32Array(totalIdx);

      let vOff = 0;
      let iOff = 0;
      for (let c = 0; c < chunks.length; c++) {
        const ch = chunks[c];
        const mw = ch.matrixWorld;
        _tmpNormMat.getNormalMatrix(mw);

        const pos = ch.posAttr;
        const norm = ch.normAttr;
        const uv = ch.uvAttr;
        for (let v = 0; v < ch.vCount; v++) {
          _tmpV3.set(pos.getX(v), pos.getY(v), pos.getZ(v)).applyMatrix4(mw);
          mergedPos[(vOff + v) * 3] = _tmpV3.x;
          mergedPos[(vOff + v) * 3 + 1] = _tmpV3.y;
          mergedPos[(vOff + v) * 3 + 2] = _tmpV3.z;

          if (norm) {
            _tmpV3.set(norm.getX(v), norm.getY(v), norm.getZ(v)).applyMatrix3(_tmpNormMat).normalize();
            mergedNorm[(vOff + v) * 3] = _tmpV3.x;
            mergedNorm[(vOff + v) * 3 + 1] = _tmpV3.y;
            mergedNorm[(vOff + v) * 3 + 2] = _tmpV3.z;
          } else {
            mergedNorm[(vOff + v) * 3 + 1] = 1;
          }

          if (uv) {
            mergedUv[(vOff + v) * 2] = uv.getX(v);
            mergedUv[(vOff + v) * 2 + 1] = uv.getY(v);
          }

          if (mergedCol && ch.colors) {
            mergedCol[(vOff + v) * 4] = Math.max(0, Math.min(255, Math.round(ch.colors.getX(v) * 255)));
            mergedCol[(vOff + v) * 4 + 1] = Math.max(0, Math.min(255, Math.round(ch.colors.getY(v) * 255)));
            mergedCol[(vOff + v) * 4 + 2] = Math.max(0, Math.min(255, Math.round(ch.colors.getZ(v) * 255)));
            mergedCol[(vOff + v) * 4 + 3] = 255;
          }
        }

        if (ch.idxAttr) {
          for (let k = 0; k < ch.iCount; k++) {
            mergedIdx[iOff + k] = vOff + ch.idxAttr.getX(ch.grpStart + k);
          }
        } else {
          for (let k = 0; k < ch.iCount; k++) {
            mergedIdx[iOff + k] = vOff + ch.grpStart + k;
          }
        }

        vOff += ch.vCount;
        iOff += ch.iCount;
      }

      const pcMesh = new pc.Mesh(device);
      pcMesh.setPositions(mergedPos);
      pcMesh.setNormals(mergedNorm);
      pcMesh.setUvs(0, mergedUv);
      if (mergedCol) pcMesh.setColors32(mergedCol);
      pcMesh.setIndices(mergedIdx);
      pcMesh.update(pc.PRIMITIVE_TRIANGLES);

      const ent = new pc.Entity(`StaticBatch_${pcMat.name}`);
      const mi = new pc.MeshInstance(pcMesh, pcMat, ent);
      mi.castShadow = castShadow;
      mi.receiveShadow = receiveShadow;
      mi.cull = true;
      ent.addComponent('render', {
        meshInstances: [mi],
        castShadows: castShadow,
        receiveShadows: receiveShadow,
      });
      parentEntity.addChild(ent);
      mergedStaticBatchCount++;
    }
  }

  function bridgeSubtree(rootObj) {
    if (!rootObj) return;
    rootObj.updateMatrixWorld(true);
    const staticBuckets = new Map();

    rootObj.traverse((obj) => {
      if (bridgedObjects.has(obj)) return;
      if (obj.isMesh && obj.material?.isShaderMaterial) {
        bridgedObjects.add(obj);
        return;
      }

      // 1. Hardware-Instanced Meshes
      if (obj.isInstancedMesh && obj.geometry && obj.count > 0) {
        bridgedObjects.add(obj);
        const subMeshes = convertBufferGeometryToSubMeshes(obj.geometry);
        if (subMeshes.length === 0) return;

        const hasVC = Boolean(obj.geometry.attributes.color);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const isRainRings = false;

        const instFormat = pc.VertexFormat.getDefaultInstancingFormat(device);
        const matrixData = new Float32Array(obj.count * 16);

        const rootMat = obj.matrixWorld;
        const instMat = new THREE.Matrix4();
        const combinedMat = new THREE.Matrix4();
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, instMat);
          combinedMat.multiplyMatrices(rootMat, instMat);
          combinedMat.toArray(matrixData, i * 16);
        }

        const vb = new pc.VertexBuffer(
          device,
          instFormat,
          obj.count,
          isRainRings ? { usage: pc.BUFFER_DYNAMIC, data: matrixData } : { data: matrixData }
        );

        const entity = new pc.Entity(obj.name || 'InstancedBatch');
        const meshInstances = subMeshes.map(({ pcMesh, materialIndex }) => {
          const pcMat = convertMaterial(mats[materialIndex] || mats[0], hasVC, obj.name);
          const mi = new pc.MeshInstance(pcMesh, pcMat, entity);
          mi.castShadow = Boolean(obj.castShadow) && !isRainRings;
          mi.receiveShadow = Boolean(obj.receiveShadow);
          mi.setInstancing(vb);
          mi.instancingCount = obj.count;
          mi.cull = false;
          return mi;
        });

        entity.addComponent('render', {
          meshInstances,
          castShadows: Boolean(obj.castShadow) && !isRainRings,
          receiveShadows: Boolean(obj.receiveShadow),
        });
        entity.render.customAabb = new pc.BoundingBox(new pc.Vec3(0, 10, 0), new pc.Vec3(450, 80, 450));
        app.root.addChild(entity);
        bridgedInstancedCount++;

        if (isRainRings) {
          dynamicRingBindings.push({
            instMesh: obj,
            entity,
            vb,
            count: obj.count,
            matrixData,
          });
        }
        return;
      }

      // 2. Standard 3D Meshes (Static Merged vs. Truly Moving Entities)
      if ((obj.isMesh || obj.isSkinnedMesh) && obj.geometry) {
        bridgedObjects.add(obj);
        bridgedMeshCount++;

        const geo = obj.geometry;
        if (!geo.attributes?.position || geo.attributes.position.count === 0) return;
        if (!geo.attributes.normal) geo.computeVertexNormals();

        const hasVC = Boolean(geo.attributes.color);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const { isMoving, cullGroup } = classifyObjectMobility(obj);

        // Skip directional sun shadow casting on indoor room clutter to keep 60+ FPS!
        const indoorProp = isInteriorPropAncestor(obj);
        const shouldCastShadow = Boolean(obj.castShadow) && !indoorProp;
        const shouldReceiveShadow = Boolean(obj.receiveShadow);

        // Static non-moving mesh (and initially visible inside its parent chain) -> Merge by material!
        const localVisible = obj.visible !== false && (cullGroup ? true : isObjectChainVisible(obj));
        if (!isMoving && !obj.isSkinnedMesh && localVisible && geo.attributes.position.count < 16000) {
          const parentEntity = getOrCreateCullGroupEntity(cullGroup);
          const idxAttr = geo.index;
          const groups =
            geo.groups && geo.groups.length > 0
              ? geo.groups
              : [{ start: 0, count: idxAttr ? idxAttr.count : geo.attributes.position.count, materialIndex: 0 }];

          for (const grp of groups) {
            if (grp.count <= 0) continue;
            const srcMat = mats[grp.materialIndex || 0] || mats[0];
            const pcMat = convertMaterial(srcMat, hasVC, obj.name);
            const bKey = `${parentEntity.getGuid()}_${pcMat.id}_${shouldCastShadow ? 1 : 0}_${shouldReceiveShadow ? 1 : 0}`;
            let bucket = staticBuckets.get(bKey);
            if (!bucket) {
              bucket = {
                pcMat,
                parentEntity,
                castShadow: shouldCastShadow,
                receiveShadow: shouldReceiveShadow,
                chunks: [],
              };
              staticBuckets.set(bKey, bucket);
            }
            bucket.chunks.push({
              matrixWorld: obj.matrixWorld.clone(),
              posAttr: geo.attributes.position,
              normAttr: geo.attributes.normal,
              uvAttr: geo.attributes.uv,
              colors: geo.attributes.color || null,
              idxAttr,
              vCount: geo.attributes.position.count,
              grpStart: grp.start,
              iCount: grp.count,
            });
          }
          return;
        }

        // Large static mesh (like Terrain) or Truly Moving Dynamic Entity
        const subMeshes = convertBufferGeometryToSubMeshes(geo);
        if (subMeshes.length === 0) return;

        const entity = new pc.Entity(obj.name || 'MeshEntity');
        const meshInstances = subMeshes.map(({ pcMesh, materialIndex }) => {
          const srcMat = mats[materialIndex] || mats[0];
          const pcMat = convertMaterial(srcMat, hasVC, obj.name);
          const mi = new pc.MeshInstance(pcMesh, pcMat, entity);
          mi.castShadow = shouldCastShadow;
          mi.receiveShadow = shouldReceiveShadow;
          return mi;
        });

        entity.addComponent('render', {
          meshInstances,
          castShadows: shouldCastShadow,
          receiveShadows: shouldReceiveShadow,
        });
        applyWorldMatrixToEntity(obj, entity);
        entity.enabled = isObjectChainVisible(obj);
        const parentEntity = !isMoving && cullGroup ? getOrCreateCullGroupEntity(cullGroup) : app.root;
        parentEntity.addChild(entity);

        if (isMoving) {
          const isWavingFlag = Boolean(obj.userData?.dynamic && geo.type === 'PlaneGeometry' && obj.castShadow);
          const lastMat = new Float32Array(16);
          lastMat.set(obj.matrixWorld.elements);
          dynamicMeshBindings.push({
            threeObj: obj,
            entity,
            subMeshes: isWavingFlag ? subMeshes : null,
            lastMat,
            lastVis: entity.enabled,
          });
        }
        return;
      }

      // 3. LineSegments
      if (obj.isLineSegments && obj.geometry?.attributes?.position) {
        bridgedObjects.add(obj);
        const posArr = extractFloatArray(obj.geometry.attributes.position);
        const pcMesh = new pc.Mesh(device);
        pcMesh.setPositions(posArr);
        pcMesh.update(pc.PRIMITIVE_LINES);

        const pcMat = new pc.StandardMaterial();
        pcMat.useLighting = false;
        pcMat.useSkybox = false;
        toPcColor(obj.material?.color || new THREE.Color(0x181a1a), pcMat.emissive);
        pcMat.diffuse.set(0, 0, 0);
        pcMat.emissiveIntensity = 1.0;
        if (obj.material?.transparent) {
          pcMat.blendType = pc.BLEND_NORMAL;
          pcMat.opacity = obj.material.opacity ?? 0.75;
          pcMat.depthWrite = false;
        }
        pcMat.update();

        const entity = new pc.Entity(obj.name || 'LineSegments');
        const mi = new pc.MeshInstance(pcMesh, pcMat, entity);
        mi.cull = false;
        entity.addComponent('render', {
          meshInstances: [mi],
          castShadows: false,
          receiveShadows: false,
        });
        entity.render.customAabb = new pc.BoundingBox(new pc.Vec3(0, 10, 0), new pc.Vec3(450, 120, 450));
        applyWorldMatrixToEntity(obj, entity);
        entity.enabled = isObjectChainVisible(obj);
        app.root.addChild(entity);

        return;
      }

      // 4. Points -> Camera-Facing Billboards
      if (obj.isPoints && obj.geometry?.attributes?.position && obj.material) {
        bridgedObjects.add(obj);
        const count = obj.geometry.attributes.position.count;
        if (count <= 0) return;

        const pcMat = new pc.StandardMaterial();
        pcMat.useLighting = false;
        pcMat.useSkybox = false;
        pcMat.useFog = false;
        pcMat.diffuse.set(0, 0, 0);
        toPcColor(obj.material.color || new THREE.Color(0xffffff), pcMat.emissive);
        pcMat.emissiveIntensity = 1.0;
        if (obj.material.map) {
          const pTex = convertTexture(obj.material.map, false);
          if (pTex) {
            pcMat.emissiveMap = pTex;
            pcMat.opacityMap = pTex;
            pcMat.opacityMapChannel = 'a';
          }
        }
        pcMat.blendType =
          obj.material.blending === THREE.AdditiveBlending ? pc.BLEND_ADDITIVEALPHA : pc.BLEND_NORMAL;
        pcMat.opacity = obj.material.opacity ?? 0.3;
        pcMat.depthWrite = false;
        pcMat.cull = pc.CULLFACE_NONE;
        pcMat.update();

        const instFormat = pc.VertexFormat.getDefaultInstancingFormat(device);
        const matrixData = new Float32Array(count * 16);
        const vb = new pc.VertexBuffer(device, instFormat, count, {
          usage: pc.BUFFER_DYNAMIC,
          data: matrixData,
        });

        const entity = new pc.Entity(obj.name || 'BillboardCloud');
        const mi = new pc.MeshInstance(billboardQuadMesh, pcMat, entity);
        mi.setInstancing(vb);
        mi.instancingCount = count;
        mi.cull = false;
        entity.addComponent('render', {
          meshInstances: [mi],
          castShadows: false,
          receiveShadows: false,
        });
        entity.render.customAabb = new pc.BoundingBox(new pc.Vec3(0, 15, 0), new pc.Vec3(450, 120, 450));
        app.root.addChild(entity);

        dynamicBillboardBindings.push({
          threePoints: obj,
          entity,
          pcMat,
          vb,
          count,
          matrixData,
          isFog: obj.parent?.name === 'FromvilleLayeredFog',
        });
        return;
      }

      // 5. Dynamic SpotLights / PointLights on Player or Vehicles
      if ((obj.isSpotLight || obj.isPointLight) && obj.parent) {
        if (obj.parent.isScene && obj.isPointLight && obj.distance === 34) {
          bridgedObjects.add(obj);
          return;
        }
        bridgedObjects.add(obj);
        const isSpot = Boolean(obj.isSpotLight);
        const entity = new pc.Entity(obj.name || (isSpot ? 'DynamicSpotLight' : 'DynamicOmniLight'));
        entity.addComponent('light', {
          type: isSpot ? 'spot' : 'omni',
          color: toPcColor(obj.color, new pc.Color()),
          intensity: 0,
          range: Math.max(6, obj.distance || (isSpot ? 48 : 18)),
          falloffMode: pc.LIGHTFALLOFF_LINEAR,
          innerConeAngle: isSpot ? THREE.MathUtils.radToDeg((obj.angle || 0.5) * 0.55) : 20,
          outerConeAngle: isSpot ? THREE.MathUtils.radToDeg(obj.angle || 0.55) : 45,
          castShadows: false,
        });
        app.root.addChild(entity);
        dynamicLightBindings.push({ threeLight: obj, entity, isSpot });
      }
    });

    flushStaticBatchBuckets(staticBuckets);
  }

  // =========================================================================
  // 5. DEDICATED CLUSTERED LIGHTING ENTITIES (2-CASCADE SUN + 31 LAMPS + 47 INTERIORS)
  // =========================================================================
  const sunEntity = new pc.Entity('FromvilleCascadedSun');
  sunEntity.addComponent('light', {
    type: 'directional',
    color: new pc.Color(0.92, 0.94, 0.95),
    intensity: 1.8,
    castShadows: !isSoftwareGl,
    shadowDistance: isMobile ? 82 : 105,
    shadowResolution: isSoftwareGl || isMobile ? 1024 : 2048,
    shadowType: pc.SHADOW_PCF3_32F,
    numCascades: isSoftwareGl || isMobile ? 1 : 2,
    cascadeDistribution: 0.6,
    shadowBias: 0.14,
    normalOffsetBias: 0.04,
  });
  app.root.addChild(sunEntity);
  const sunDownAxis = new pc.Vec3(0, -1, 0);
  const sunTargetDir = new pc.Vec3(0, -1, 0);
  const sunQuat = new pc.Quat();

  const clusteredStreetLamps = [];
  const clusteredInteriorLights = [];

  function registerWorldClusteredLights({ streetLampPositions = [], virtualLights = [] }) {
    for (let i = 0; i < streetLampPositions.length; i++) {
      const p = streetLampPositions[i];
      const spotEnt = new pc.Entity(`StreetLamp_Spot_${i}`);
      spotEnt.setPosition(p.x, p.y, p.z);
      // Natural warm-halide streetlight (preserves crisp asphalt & clapboard colors without orange sepia!)
      spotEnt.addComponent('light', {
        type: 'spot',
        color: new pc.Color(1.0, 0.90, 0.73),
        intensity: 3.8,
        range: 26,
        innerConeAngle: 26,
        outerConeAngle: 72,
        falloffMode: pc.LIGHTFALLOFF_LINEAR,
        castShadows: false,
      });
      app.root.addChild(spotEnt);
      clusteredStreetLamps.push({ entity: spotEnt, pos: p });
    }

    for (let i = 0; i < virtualLights.length; i++) {
      const v = virtualLights[i];
      const omniEnt = new pc.Entity(`BuildingInterior_Omni_${i}`);
      omniEnt.setPosition(v.worldPos.x, v.worldPos.y, v.worldPos.z);
      omniEnt.addComponent('light', {
        type: 'omni',
        color: toPcColor(v.light.color, new pc.Color()),
        intensity: 2.4,
        range: Math.max(10, Math.min(24, v.light.distance || 16)),
        falloffMode: pc.LIGHTFALLOFF_LINEAR,
        castShadows: false,
      });
      app.root.addChild(omniEnt);
      clusteredInteriorLights.push({ entity: omniEnt, source: v.light, worldPos: v.worldPos });
    }
  }

  // =========================================================================
  // 6. ULTRA-LOW-OVERHEAD PER-FRAME SYNC (< 0.5ms JS CPU TIME!)
  // =========================================================================
  const _billboardRight = new THREE.Vector3();
  const _billboardUp = new THREE.Vector3();
  const _billboardFwd = new THREE.Vector3();
  const _targetWp = new THREE.Vector3();
  let frameCounter = 0;
  let watchedSpawnGroups = [];
  let watchedSpawnCounts = [];

  function watchDynamicSpawnGroups(groups = []) {
    watchedSpawnGroups = groups.filter(Boolean);
    watchedSpawnCounts = watchedSpawnGroups.map((g) => g.children.length);
  }

  function syncFromThree({
    threeScene,
    threeCamera,
    atmosphere,
    sunThreeLight,
    hemiThreeLight,
    dt = 0.016,
    elapsed = 0,
  }) {
    frameCounter++;

    // O(1) spawn check: only bridge newly spawned corpse/monster children when child count grows!
    for (let i = 0; i < watchedSpawnGroups.length; i++) {
      const grp = watchedSpawnGroups[i];
      if (grp.children.length !== watchedSpawnCounts[i]) {
        watchedSpawnCounts[i] = grp.children.length;
        bridgeSubtree(grp);
      }
    }

    // Update transforms ONLY on moving top-level simulation subtrees + camera (skips 3,000+ static trees, road & terrain!)
    const threeChildren = threeScene.children;
    for (let i = 0; i < threeChildren.length; i++) {
      const ch = threeChildren[i];
      const nm = ch.name || '';
      if (
        nm === 'FromValleyTerrain' ||
        nm === 'FromRoadNetwork' ||
        nm === 'FromForestAndFoliage' ||
        nm === 'FromUndergroundTunnelNetwork'
      ) {
        continue;
      }
      if (nm === 'FromTownLandmarks') {
        const lms = ch.children;
        for (let k = 0; k < lms.length; k++) {
          const lmGroup = lms[k];
          if (lmGroup.userData?.dynamic) lmGroup.updateMatrixWorld(true);
        }
        continue;
      }
      ch.updateMatrixWorld(true);
    }
    threeCamera.updateMatrixWorld(true);

    // Run native PlayCanvas Game Engine entity updaters (e.g. Drivable Ambulance #45!)
    for (let i = 0; i < nativeUpdaters.length; i++) {
      nativeUpdaters[i](dt, elapsed);
    }

    // 1. Sync Camera
    threeCamera.matrixWorld.decompose(_tmpPos, _tmpQuat, _tmpScale);
    cameraEntity.setPosition(_tmpPos.x, _tmpPos.y, _tmpPos.z);
    cameraEntity.setRotation(_tmpQuat.x, _tmpQuat.y, _tmpQuat.z, _tmpQuat.w);
    if (cameraEntity.camera.fov !== threeCamera.fov) {
      cameraEntity.camera.fov = threeCamera.fov;
    }
    if (cameraEntity.camera.farClip !== threeCamera.far) {
      cameraEntity.camera.farClip = threeCamera.far;
    }

    // 2. Sync Fog, Skybox IBL & 2-Cascade Directional Sun
    if (threeScene.fog) {
      toPcColor(threeScene.fog.color, app.scene.fog.color);
      toPcColor(threeScene.fog.color, cameraEntity.camera.clearColor);
      app.scene.fog.density = threeScene.fog.density;
    }

        const timeMode = atmosphere?.getTimeMode?.() || 'day';

    if (hemiThreeLight) {
      const clk = atmosphere?.getClockState?.();
      const moonIllum = clk?.moonIllumination ?? 0.5;
      const moonPhase = clk?.moonPhase ?? 0.5;
      const nightBright = 0.62 + moonIllum * 0.72; // New Moon dark (0.62) -> Full Moon bright (1.34)
      toPcColor(hemiThreeLight.color, app.scene.ambientLight);
      app.scene.skyboxIntensity =
        timeMode === 'night'
          ? nightBright
          : timeMode === 'dusk'
            ? 1.18
            : timeMode === 'day'
              ? 1.32
              : 1.42;
      if (threeScene.fog) {
        const sunDirVec = sunThreeLight
          ? _tmpDir.subVectors(sunThreeLight.position, sunThreeLight.target.position).normalize()
          : null;
        const iblKey = `${timeMode}_${clk?.day ?? 1}`;
        updateEnvironmentIBL(
          hemiThreeLight.color,
          threeScene.fog.color,
          hemiThreeLight.groundColor || hemiThreeLight.color,
          iblKey,
          { timeMode, moonIllum, moonPhase, sunDir: sunDirVec }
        );
      }
    }

    if (sunThreeLight) {
      toPcColor(sunThreeLight.color, sunEntity.light.color);
      sunEntity.light.intensity = sunThreeLight.intensity * 1.35;
      _tmpDir.subVectors(sunThreeLight.target.position, sunThreeLight.position).normalize();
      sunTargetDir.set(_tmpDir.x, _tmpDir.y, _tmpDir.z);
      sunQuat.setFromDirections(sunDownAxis, sunTargetDir);
      sunEntity.setRotation(sunQuat);
    }

    // 3. Sync Clustered Street Lamps & Building Interiors
    const liveMobile = isMobile || device.width <= 960;
    const isDaylightMode = timeMode === 'day' || timeMode === 'sunny';
    const lampPower =
      timeMode === 'night' ? 4.4 : timeMode === 'dusk' ? 3.2 : 0.0;

    const lampMaxDistSq = isSoftwareGl ? 68 * 68 : liveMobile ? 95 * 95 : 155 * 155;
    for (let i = 0; i < clusteredStreetLamps.length; i++) {
      const sl = clusteredStreetLamps[i];
      if (lampPower <= 0.05) {
        if (sl.entity.enabled) sl.entity.enabled = false;
        continue;
      }
      const dx = sl.pos.x - _tmpPos.x;
      const dz = sl.pos.z - _tmpPos.z;
      const active = dx * dx + dz * dz < lampMaxDistSq;
      sl.entity.enabled = active;
      if (active) sl.entity.light.intensity = lampPower;
    }

    const intMaxDistSq = isDaylightMode
      ? 24 * 24
      : isSoftwareGl
        ? 36 * 36
        : liveMobile
          ? 52 * 52
          : 82 * 82;
    for (let i = 0; i < clusteredInteriorLights.length; i++) {
      const il = clusteredInteriorLights[i];
      const dx = il.worldPos.x - _tmpPos.x;
      const dz = il.worldPos.z - _tmpPos.z;
      const active = Boolean(il.source.visible) && il.source.intensity > 0.1 && dx * dx + dz * dz < intMaxDistSq;
      il.entity.enabled = active;
      if (active) {
        il.entity.light.intensity = Math.min(4.2, il.source.intensity * 0.22);
      }
    }

    // 4. Sync O(1) Distance-Culled Interior Prop Group Containers (~14 groups total!)
    for (const entry of cullGroupBindings.values()) {
      const vis = isObjectChainVisible(entry.threeGroup);
      if (vis !== entry.lastVis) {
        entry.pcGroupEntity.enabled = vis;
        entry.lastVis = vis;
      }
    }

    // 5. Sync Dynamic Player & Vehicle Clustered Lights
    for (let i = 0; i < dynamicLightBindings.length; i++) {
      const b = dynamicLightBindings[i];
      const l = b.threeLight;
      const active = isObjectChainVisible(l) && l.intensity > 0.05;
      b.entity.enabled = active;
      if (!active) continue;

      l.getWorldPosition(_tmpDir);
      b.entity.setPosition(_tmpDir.x, _tmpDir.y, _tmpDir.z);
      toPcColor(l.color, b.entity.light.color);
      b.entity.light.intensity = Math.min(7.5, l.intensity * (b.isSpot ? 0.18 : 0.24));

      if (b.isSpot && l.target) {
        l.target.getWorldPosition(_targetWp);
        _targetWp.sub(_tmpDir).normalize();
        sunTargetDir.set(_targetWp.x, _targetWp.y, _targetWp.z);
        sunQuat.setFromDirections(sunDownAxis, sunTargetDir);
        b.entity.setRotation(sunQuat);
      }
    }

    // 6. Sync Truly Moving Entities (~190 doors, vehicles, wheels, characters, NPCs, monsters!)
    for (let i = 0; i < dynamicMeshBindings.length; i++) {
      const b = dynamicMeshBindings[i];
      const vis = isObjectChainVisible(b.threeObj);
      if (vis !== b.lastVis) {
        b.entity.enabled = vis;
        b.lastVis = vis;
      }
      if (!vis) continue;

      const el = b.threeObj.matrixWorld.elements;
      const prev = b.lastMat;
      let moved = false;
      for (let k = 0; k < 16; k++) {
        if (el[k] !== prev[k]) {
          moved = true;
          break;
        }
      }
      if (moved) {
        prev.set(el);
        applyWorldMatrixToEntity(b.threeObj, b.entity);
      }

      if (b.subMeshes) {
        const posArr = extractFloatArray(b.threeObj.geometry.attributes.position);
        for (let s = 0; s < b.subMeshes.length; s++) {
          b.subMeshes[s].pcMesh.setPositions(posArr);
          b.subMeshes[s].pcMesh.update(pc.PRIMITIVE_TRIANGLES);
        }
      }
    }

    // 7. Sync Rain Streaks & Expanding Ripple Rings (only when active!)
    for (let i = 0; i < dynamicLineBindings.length; i++) {
      const b = dynamicLineBindings[i];
      const vis = isObjectChainVisible(b.threeLine) && (b.threeLine.material?.opacity ?? 0) > 0.01;
      b.entity.enabled = vis;
      if (!vis) continue;
      const posArr = extractFloatArray(b.threeLine.geometry.attributes.position);
      b.pcMesh.setPositions(posArr);
      b.pcMesh.update(pc.PRIMITIVE_LINES);
      if (Math.abs(b.pcMat.opacity - b.threeLine.material.opacity) > 0.01) {
        b.pcMat.opacity = b.threeLine.material.opacity;
        b.pcMat.update();
      }
    }

    for (let i = 0; i < dynamicRingBindings.length; i++) {
      const b = dynamicRingBindings[i];
      const vis = isObjectChainVisible(b.instMesh);
      b.entity.enabled = vis;
      if (!vis) continue;
      b.matrixData.set(b.instMesh.instanceMatrix.array);
      b.vb.setData(b.matrixData);
    }

    // 8. Sync Billboards (Fog throttled to every 2nd frame to halve buffer uploads!)
    _billboardRight.set(1, 0, 0).applyQuaternion(_tmpQuat);
    _billboardUp.set(0, 1, 0).applyQuaternion(_tmpQuat);
    _billboardFwd.set(0, 0, 1).applyQuaternion(_tmpQuat);

    for (let i = 0; i < dynamicBillboardBindings.length; i++) {
      const b = dynamicBillboardBindings[i];
      const pts = b.threePoints;
      const mat = pts.material;
      const op = (mat?.opacity ?? 0) * (b.isFog ? 0.38 : 0.85);
      const vis = isObjectChainVisible(pts) && op > 0.01;
      b.entity.enabled = vis;
      if (!vis) continue;
      if (b.isFog && frameCounter % 2 !== i % 2) continue;

      if (Math.abs(b.pcMat.opacity - op) > 0.01) {
        toPcColor(mat.color, b.pcMat.emissive);
        b.pcMat.opacity = op;
        b.pcMat.update();
      }

      const size = mat.size || 1.0;
      const posAttr = pts.geometry.attributes.position;
      const out = b.matrixData;
      const rx = _billboardRight.x * size;
      const ry = _billboardRight.y * size;
      const rz = _billboardRight.z * size;
      const ux = _billboardUp.x * size;
      const uy = _billboardUp.y * size;
      const uz = _billboardUp.z * size;
      const fx = _billboardFwd.x * size;
      const fy = _billboardFwd.y * size;
      const fz = _billboardFwd.z * size;

      for (let k = 0; k < b.count; k++) {
        const py = posAttr.getY(k);
        const o = k * 16;
        if (py < -900) {
          out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 0;
          out[o + 4] = 0; out[o + 5] = 0; out[o + 6] = 0; out[o + 7] = 0;
          out[o + 8] = 0; out[o + 9] = 0; out[o + 10] = 0; out[o + 11] = 0;
          out[o + 12] = 0; out[o + 13] = -9999; out[o + 14] = 0; out[o + 15] = 1;
          continue;
        }
        out[o] = rx;      out[o + 1] = ry;      out[o + 2] = rz;      out[o + 3] = 0;
        out[o + 4] = ux;  out[o + 5] = uy;      out[o + 6] = uz;      out[o + 7] = 0;
        out[o + 8] = fx;  out[o + 9] = fy;      out[o + 10] = fz;     out[o + 11] = 0;
        out[o + 12] = posAttr.getX(k);
        out[o + 13] = py;
        out[o + 14] = posAttr.getZ(k);
        out[o + 15] = 1;
      }
      b.vb.setData(out);
    }

    // 9. Sync Animated Materials (~45 materials instead of 1,339!)
    for (let i = 0; i < animatedMaterials.length; i++) {
      const tm = animatedMaterials[i];
      const src = tm.threeMat;
      const dst = tm.pcMat;
      let dirty = false;

      if (!tm.isUnlit) {
        const ei = src.emissiveIntensity ?? 0;
        if (Math.abs(ei - tm.lastEmissiveI) > 0.015) {
          dst.emissiveIntensity = ei;
          tm.lastEmissiveI = ei;
          dirty = true;
        }
        const rgh = src.roughness ?? 0.82;
        if (Math.abs(rgh - tm.lastRoughness) > 0.015) {
          dst.gloss = rgh;
          tm.lastRoughness = rgh;
          dirty = true;
        }
        const met = src.metalness ?? 0.04;
        if (Math.abs(met - tm.lastMetalness) > 0.015) {
          dst.metalness = met;
          tm.lastMetalness = met;
          dirty = true;
        }
        if (src.emissive) {
          const eh = src.emissive.getHex();
          if (eh !== tm.lastEmissiveHex) {
            toPcColor(src.emissive, dst.emissive);
            tm.lastEmissiveHex = eh;
            dirty = true;
          }
        }
      }

      if (src.color) {
        const ch = src.color.getHex();
        if (ch !== tm.lastColorHex) {
          if (tm.isUnlit) toPcColor(src.color, dst.emissive);
          else toPcColor(src.color, dst.diffuse);
          tm.lastColorHex = ch;
          dirty = true;
        }
      }

      const op = src.opacity ?? 1.0;
      if (Math.abs(op - tm.lastOpacity) > 0.015) {
        dst.opacity = op;
        dst.visible = op > 0.005;
        tm.lastOpacity = op;
        dirty = true;
      }

      if (dirty) dst.update();
    }

    // 10. Fast O(1) Film Grain Uniform Update (NO cameraFrame.update() render-graph rebuild!)
    filmGrain.syncUniformFast(elapsed, device.width, device.height);
  }

  let lastCanvasW = -1;
  let lastCanvasH = -1;
  let lastCanvasDpr = -1;

  function setSize(width, height, dpr = 1.0) {
    const effDpr = isSoftwareGl ? 1.0 : dpr;
    if (width === lastCanvasW && height === lastCanvasH && Math.abs(effDpr - lastCanvasDpr) < 0.005) {
      return;
    }
    lastCanvasW = width;
    lastCanvasH = height;
    lastCanvasDpr = effDpr;
    device.maxPixelRatio = effDpr;
    app.resizeCanvas(width, height);
    filmGrain.syncUniformFast(filmGrain.time, device.width, device.height);
    cameraFrame.update();
  }

  function setQuality(mode = 'high') {
    const low = mode === 'low' || isSoftwareGl;
    cameraFrame.ssao.type = low || isMobile ? pc.SSAOTYPE_NONE : pc.SSAOTYPE_LIGHTING;
    cameraFrame.taa.enabled = !low && !isMobile;
    cameraFrame.rendering.sharpness = low || isMobile ? 0.0 : 0.28;
    cameraFrame.rendering.renderTargetScale = isSoftwareGl ? 0.5 : isMobile ? (low ? 0.78 : 0.88) : low ? 0.85 : 1.0;
    cameraFrame.bloom.intensity = isSoftwareGl || low ? 0.0 : isMobile ? 0.008 : 0.02;
    cameraFrame.bloom.blurLevel = low || isMobile ? 4 : 8;
    cameraFrame.colorEnhance.enabled = !isSoftwareGl && !low;
    sunEntity.light.shadowDistance = low ? 58 : isMobile ? 76 : 115;
    sunEntity.light.shadowResolution = low ? 768 : isMobile ? 1024 : 2048;
    sunEntity.light.numCascades = low || isMobile ? 1 : 2;
    cameraFrame.update();
  }

  const GRADE_PRESETS = {
    netflix: {
      contrast: 1.07,
      saturation: 0.97,
      brightness: 1.03,
      mixerR: [1.03, 0.0, -0.02],
      mixerG: [0.0, 1.01, -0.01],
      mixerB: [-0.02, 0.01, 1.04],
      shadows: 0.34,
      highlights: -0.26,
      midtones: 0.05,
      vibrance: 0.14,
      dehaze: 0.09,
      vignette: 0.16,
      grain: 0.008,
      bloom: 0.018,
    },
    golden: {
      contrast: 1.09,
      saturation: 1.08,
      brightness: 1.05,
      mixerR: [1.06, 0.02, -0.01],
      mixerG: [0.01, 1.02, -0.01],
      mixerB: [-0.03, 0.0, 0.96],
      shadows: 0.28,
      highlights: -0.2,
      midtones: 0.06,
      vibrance: 0.18,
      dehaze: 0.08,
      vignette: 0.14,
      grain: 0.006,
      bloom: 0.022,
    },
    horror: {
      contrast: 1.16,
      saturation: 0.78,
      brightness: 0.98,
      mixerR: [0.96, 0.0, 0.0],
      mixerG: [0.0, 1.03, 0.02],
      mixerB: [0.0, 0.02, 1.07],
      shadows: 0.2,
      highlights: -0.28,
      midtones: -0.02,
      vibrance: 0.06,
      dehaze: 0.14,
      vignette: 0.24,
      grain: 0.016,
      bloom: 0.016,
    },
    retro: {
      contrast: 1.03,
      saturation: 0.9,
      brightness: 1.04,
      mixerR: [1.05, 0.02, 0.0],
      mixerG: [0.01, 1.0, 0.01],
      mixerB: [-0.02, 0.02, 0.95],
      shadows: 0.4,
      highlights: -0.22,
      midtones: 0.04,
      vibrance: 0.08,
      dehaze: 0.02,
      vignette: 0.2,
      grain: 0.022,
      bloom: 0.02,
    },
    natural: {
      contrast: 1.02,
      saturation: 1.04,
      brightness: 1.04,
      mixerR: [1.0, 0.0, 0.0],
      mixerG: [0.0, 1.0, 0.0],
      mixerB: [0.0, 0.0, 1.0],
      shadows: 0.26,
      highlights: -0.18,
      midtones: 0.03,
      vibrance: 0.12,
      dehaze: 0.06,
      vignette: 0.08,
      grain: 0.0,
      bloom: 0.012,
    },
  };

  function setVisualSettings({
    colorGrade = 'netflix',
    shading = isMobile ? 'medium' : 'high',
    hdResources = true,
    bloom = true,
    grain = true,
  } = {}) {
    const g = GRADE_PRESETS[colorGrade] || GRADE_PRESETS.netflix;
    const isHd = Boolean(hdResources) && !isSoftwareGl;

    cameraFrame.grading.enabled = true;
    cameraFrame.grading.contrast = g.contrast;
    cameraFrame.grading.saturation = g.saturation;
    cameraFrame.grading.brightness = g.brightness;
    cameraFrame.grading.mixerRed.set(g.mixerR[0], g.mixerR[1], g.mixerR[2]);
    cameraFrame.grading.mixerGreen.set(g.mixerG[0], g.mixerG[1], g.mixerG[2]);
    cameraFrame.grading.mixerBlue.set(g.mixerB[0], g.mixerB[1], g.mixerB[2]);

    cameraFrame.colorEnhance.enabled = isHd;
    cameraFrame.colorEnhance.shadows = g.shadows;
    cameraFrame.colorEnhance.highlights = g.highlights;
    cameraFrame.colorEnhance.midtones = g.midtones;
    cameraFrame.colorEnhance.vibrance = g.vibrance;
    cameraFrame.colorEnhance.dehaze = g.dehaze;

    cameraFrame.vignette.intensity = g.vignette;

    filmGrain.enabled = Boolean(grain) && g.grain > 0;
    filmGrain.intensity = Boolean(grain) ? g.grain : 0;

    cameraFrame.bloom.intensity = !bloom || !isHd ? 0.0 : isMobile ? g.bloom * 0.45 : g.bloom;
    cameraFrame.bloom.blurLevel = isMobile || !isHd ? 4 : 8;
    cameraFrame.rendering.renderTargetScale = isSoftwareGl ? 0.5 : !isHd ? (isMobile ? 0.78 : 0.85) : isMobile ? 0.88 : 1.0;

    cameraFrame.ssao.type =
      !isHd || isMobile || shading !== 'high' ? pc.SSAOTYPE_NONE : pc.SSAOTYPE_LIGHTING;
    cameraFrame.taa.enabled = isHd && !isMobile && shading === 'high';
    cameraFrame.rendering.sharpness = isHd && !isMobile ? 0.24 : 0.0;

    if (shading === 'off' || isSoftwareGl) {
      sunEntity.light.castShadows = false;
    } else if (shading === 'medium' || !isHd) {
      sunEntity.light.castShadows = true;
      sunEntity.light.shadowDistance = isMobile ? 68 : 88;
      sunEntity.light.shadowResolution = isMobile ? 768 : 1024;
      sunEntity.light.numCascades = 1;
    } else {
      sunEntity.light.castShadows = true;
      sunEntity.light.shadowDistance = isMobile ? 76 : 110;
      sunEntity.light.shadowResolution = isMobile ? 1024 : 2048;
      sunEntity.light.numCascades = isMobile ? 1 : 2;
    }

    const targetAniso = isSoftwareGl || !isHd ? 1 : isMobile ? 4 : 8;
    for (const tex of texCache.values()) {
      tex.anisotropy = targetAniso;
    }

    cameraFrame.update();
  }

  function getStats() {
    let activeStreetLamps = 0;
    for (let i = 0; i < clusteredStreetLamps.length; i++) {
      if (clusteredStreetLamps[i].entity.enabled) activeStreetLamps++;
    }
    let activeInteriors = 0;
    for (let i = 0; i < clusteredInteriorLights.length; i++) {
      if (clusteredInteriorLights[i].entity.enabled) activeInteriors++;
    }
    return {
      engine: `PlayCanvas v${pc.version} Primary Game Engine`,
      playcanvasVersion: pc.version,
      backend: device.isWebGPU ? 'WebGPU' : 'WebGL2',
      isSoftwareGl,
      bridgedMeshes: bridgedMeshCount,
      mergedStaticBatches: mergedStaticBatchCount,
      bridgedInstancedBatches: bridgedInstancedCount,
      dynamicMeshes: dynamicMeshBindings.length,
      cullGroups: cullGroupBindings.size,
      animatedMaterialsTracked: animatedMaterials.length,
      nativeEntities: nativeRoot.children.length,
      clusteredStreetLampsTotal: clusteredStreetLamps.length,
      clusteredStreetLampsActive: activeStreetLamps,
      clusteredInteriorLightsTotal: clusteredInteriorLights.length,
      clusteredInteriorLightsActive: activeInteriors,
      dynamicVehicleAndPlayerLights: dynamicLightBindings.length,
      postFx: {
        toneMapping: 'ACES2',
        ssao: cameraFrame.ssao.type !== pc.SSAOTYPE_NONE,
        taa: cameraFrame.taa.enabled,
        bloom: cameraFrame.bloom.intensity > 0,
        contrast: cameraFrame.grading.contrast,
        saturation: cameraFrame.grading.saturation,
        vignette: cameraFrame.vignette.intensity,
        filmGrain: filmGrain.intensity,
      },
    };
  }

  return {
    pc,
    app,
    device,
    cameraEntity,
    cameraFrame,
    filmGrain,
    sunEntity,
    nativeRoot,
    addNativeEntity,
    bridgeSubtree,
    scanAndBridgeScene: bridgeSubtree,
    watchDynamicSpawnGroups,
    registerWorldClusteredLights,
    syncFromThree,
    setSize,
    setQuality,
    setVisualSettings,
    getStats,
  };
}
