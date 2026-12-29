import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Custom FROM Cinema Grade Shader:
 * - Filmic S-curve contrast & toe/shoulder shaping
 * - Subtle atmospheric cold-shadow / warm-highlight horror split-tone
 * - Gentle optical lens vignette
 * - Luminance-weighted temporal 35mm analog film grain
 */
const FromCinemaGradeShader = {
  name: 'FromCinemaGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uContrast: { value: 1.07 },
    uSaturation: { value: 0.95 },
    uGrainIntensity: { value: 0.024 },
    uVignette: { value: 0.18 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uGrainIntensity;
    uniform float uVignette;
    uniform vec2 uResolution;
    varying vec2 vUv;

    // Fast high-frequency spatio-temporal hash without trig banding artifacts
    float filmHash(vec2 p, float t) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031 + vec3(t * 0.173, t * 0.291, t * 0.419));
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // 1. Subtle Nova Scotia horror desaturation preserving blue windows & warm streetlamps
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // 2. Filmic S-curve contrast centered around perceptual mid-grey
      vec3 centered = (col - 0.46) * uContrast + 0.46;
      vec3 sCurve = smoothstep(0.0, 1.0, clamp(col, 0.0, 1.0));
      col = clamp(mix(centered, mix(centered, sCurve, 0.22), 0.85), 0.0, 1.0);

      // Netflix prestige cool-teal shadow lift & warm-amber highlight balance
      float shadowMask = pow(clamp(1.0 - luma, 0.0, 1.0), 1.6);
      float highMask = smoothstep(0.55, 0.98, luma);
      col += vec3(-0.006, 0.008, 0.018) * shadowMask;
      col += vec3(0.014, 0.006, -0.008) * highMask;
      col = mix(col, vec3(luma + 0.03), 0.04 * shadowMask);

      // 3. Gentle optical lens vignette
      vec2 centeredUv = vUv - 0.5;
      float distSq = dot(centeredUv, centeredUv);
      float vig = 1.0 - distSq * uVignette * 1.65;
      col *= clamp(vig, 0.62, 1.0);

      // 4. Luminance-weighted 35mm organic film grain (strongest in foggy shadows/midtones, clean in bright peaks)
      vec2 grainCoord = floor(vUv * uResolution * 0.85);
      float tSeed = fract(uTime * 24.0);
      float n1 = filmHash(grainCoord, tSeed);
      float n2 = filmHash(grainCoord + vec2(17.0, 31.0), tSeed + 0.37);
      // Triangular PDF distribution for natural silver-halide grain feel
      float grain = (n1 + n2 - 1.0);
      float grainWeight = mix(1.0, 0.32, smoothstep(0.55, 0.98, luma)) * mix(0.65, 1.0, smoothstep(0.0, 0.14, luma));
      col = clamp(col + grain * uGrainIntensity * grainWeight, 0.0, 1.0);

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

/**
 * Builds the postprocessing composer:
 * RenderPass -> UnrealBloomPass (subtle halation on streetlamps & blue windows)
 * -> OutputPass (ACES Filmic + sRGB) -> FromCinemaGradePass (Contrast + Vignette + 35mm Film Grain).
 */
export function createPostProcessing(renderer, scene, camera, { isMobile = false } = {}) {
  const size = renderer.getSize(new THREE.Vector2());
  const dpr = renderer.getPixelRatio();

  let isSoftwareGl = false;
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);
  } catch {}

  const maxSamples =
    !isSoftwareGl && renderer.capabilities.isWebGL2
      ? Math.min(4, renderer.capabilities.maxSamples || 0)
      : 0;
  const samples = isMobile || isSoftwareGl ? 0 : maxSamples;

  const rt = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(size.width * dpr)),
    Math.max(1, Math.floor(size.height * dpr)),
    {
      type: isSoftwareGl ? THREE.UnsignedByteType : THREE.HalfFloatType,
      samples,
    }
  );
  rt.texture.name = 'FromvilleComposerRT';

  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(dpr);
  composer.setSize(size.width, size.height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(size.width * 0.5)), Math.max(1, Math.floor(size.height * 0.5))),
    isMobile ? 0.2 : 0.28,  // strength
    0.52,                   // radius
    0.82                    // threshold
  );
  bloomPass.enabled = !isSoftwareGl && !isMobile;
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const gradePass = new ShaderPass(FromCinemaGradeShader);
  gradePass.uniforms.uResolution.value.set(size.width * dpr, size.height * dpr);
  composer.addPass(gradePass);

  function setSize(width, height, pixelRatio = renderer.getPixelRatio()) {
    const effDpr = isSoftwareGl ? 1 : pixelRatio;
    composer.setPixelRatio(effDpr);
    composer.setSize(width, height);
    bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    gradePass.uniforms.uResolution.value.set(width * effDpr, height * effDpr);
  }

  function render(elapsed) {
    gradePass.uniforms.uTime.value = elapsed;
    composer.render();
  }

  return {
    composer,
    bloomPass,
    gradePass,
    setSize,
    render,
    setContrast(v) {
      gradePass.uniforms.uContrast.value = v;
    },
    setFilmGrain(v) {
      gradePass.uniforms.uGrainIntensity.value = v;
    },
    setVisualSettings({ colorGrade = 'netflix', bloom = true, grain = true, hdResources = true } = {}) {
      const presets = {
        netflix: { c: 1.07, s: 0.95, v: 0.18, g: 0.024, b: 0.24 },
        golden: { c: 1.09, s: 1.08, v: 0.16, g: 0.018, b: 0.28 },
        horror: { c: 1.18, s: 0.78, v: 0.28, g: 0.044, b: 0.22 },
        retro: { c: 1.02, s: 0.88, v: 0.24, g: 0.052, b: 0.24 },
        natural: { c: 1.02, s: 1.04, v: 0.1, g: 0.0, b: 0.14 },
      };
      const p = presets[colorGrade] || presets.netflix;
      gradePass.uniforms.uContrast.value = p.c;
      gradePass.uniforms.uSaturation.value = p.s;
      gradePass.uniforms.uVignette.value = p.v;
      gradePass.uniforms.uGrainIntensity.value = grain ? p.g : 0;
      bloomPass.enabled = !isSoftwareGl && Boolean(bloom) && Boolean(hdResources);
      bloomPass.strength = p.b;
    },
  };
}
