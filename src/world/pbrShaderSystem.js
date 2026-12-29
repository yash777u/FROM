import * as THREE from 'three';
import { ensureBoxProjectedUVs } from './geometryBatcher.js';

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const IS_MOBILE_TEX =
  typeof window !== 'undefined' &&
  ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920);

function wrapTex(canvas, rx = 2, ry = 2, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = IS_MOBILE_TEX ? 4 : 8;
  tex.needsUpdate = true;
  return tex;
}

let CACHED_PBR_LIBRARY = null;

/**
 * Synthesizes neutral-luminance (tinting-safe!) PBR albedo, bump, and roughness
 * detail maps for every surface family in Fromville so 100% of GLB & procedural
 * meshes have rich close-up texture and micro-normal shading while keeping their
 * exact intended base colors.
 */
export function getPbrMaterialLibrary() {
  if (CACHED_PBR_LIBRARY) return CACHED_PBR_LIBRARY;

  const rand = seededRand(90421);

  // Helper: build paired Albedo (neutral ~228..248 so material.color tints cleanly),
  // Bump (height greyscale), and Roughness maps from one procedural painter.
  const buildSet = (size, rx, ry, bumpScale, paintFn) => {
    const colC = makeCanvas(size, size);
    const bmpC = makeCanvas(size, size);
    const rghC = makeCanvas(size, size);
    paintFn(
      colC.getContext('2d'),
      bmpC.getContext('2d'),
      rghC.getContext('2d'),
      size,
      rand
    );
    return {
      map: wrapTex(colC, rx, ry, true),
      bumpMap: wrapTex(bmpC, rx, ry, false),
      roughnessMap: wrapTex(rghC, rx, ry, false),
      bumpScale,
    };
  };

  // 1. Weathered Wood Grain (furniture, beams, poles, crates, floors, rifles, doors)
  const wood = buildSet(256, 2.5, 2.5, 0.03, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#ece8e0';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#cfcfcf';
    rgh.fillRect(0, 0, S, S);

    // Plank divisions + wood grain fibers
    for (let p = 0; p < 8; p++) {
      const y0 = (p * S) / 8;
      const ph = S / 8;
      const tone = 224 + Math.floor(rnd() * 22);
      col.fillStyle = `rgb(${tone}, ${tone - 3}, ${tone - 8})`;
      col.fillRect(0, y0, S, ph);

      // Seam groove
      col.fillStyle = 'rgba(75, 65, 55, 0.28)';
      col.fillRect(0, y0, S, 2);
      bmp.fillStyle = '#2e2e2e';
      bmp.fillRect(0, y0, S, 2);
      rgh.fillStyle = '#f2f2f2';
      rgh.fillRect(0, y0, S, 2);
    }

    for (let i = 0; i < 1400; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const w = 14 + rnd() * 54;
      const dark = rnd() > 0.45;
      col.fillStyle = dark ? 'rgba(95, 80, 65, 0.12)' : 'rgba(255, 252, 246, 0.14)';
      col.fillRect(x, y, w, 1.4);
      bmp.fillStyle = dark ? 'rgba(55,55,55,0.22)' : 'rgba(205,205,205,0.2)';
      bmp.fillRect(x, y, w, 1.4);
    }
    // Subtle knots
    for (let k = 0; k < 10; k++) {
      const kx = rnd() * S;
      const ky = rnd() * S;
      col.strokeStyle = 'rgba(85, 70, 56, 0.22)';
      col.lineWidth = 1.6;
      col.beginPath();
      col.ellipse(kx, ky, 7 + rnd() * 8, 3 + rnd() * 3, 0, 0, Math.PI * 2);
      col.stroke();
    }
  });

  // 2. Painted Clapboard / Trim Wood (exterior trim, shutters, fascia, baseboards, painted doors)
  const clapboard = buildSet(256, 2.5, 2.5, 0.024, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#f0eee8';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#848484';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#c8c8c8';
    rgh.fillRect(0, 0, S, S);

    for (let y = 0; y < S; y += 16) {
      const g = col.createLinearGradient(0, y, 0, y + 16);
      g.addColorStop(0, '#dcdad3');
      g.addColorStop(0.22, '#f7f6f1');
      g.addColorStop(0.86, '#eae8e1');
      g.addColorStop(1, '#b8b5ad');
      col.fillStyle = g;
      col.fillRect(0, y, S, 16);

      bmp.fillStyle = '#3c3c3c';
      bmp.fillRect(0, y + 14, S, 2);
      bmp.fillStyle = '#b4b4b4';
      bmp.fillRect(0, y + 1, S, 2);
    }
    for (let i = 0; i < 900; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      col.fillStyle = `rgba(90, 88, 82, ${0.04 + rnd() * 0.07})`;
      col.fillRect(x, y, 4 + rnd() * 20, 1.2);
      rgh.fillStyle = rnd() > 0.5 ? 'rgba(235,235,235,0.18)' : 'rgba(145,145,145,0.16)';
      rgh.fillRect(x, y, 5 + rnd() * 14, 2);
    }
  });

  // 3. Troweled Plaster / Stucco / Ceramic (interior walls, ceilings, porcelain, drywall)
  const plaster = buildSet(256, 3, 3, 0.016, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#f2f0ea';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#d4d4d4';
    rgh.fillRect(0, 0, S, S);

    for (let i = 0; i < 2400; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const v = 212 + Math.floor(rnd() * 42);
      col.fillStyle = `rgba(${v}, ${v - 1}, ${v - 4}, 0.24)`;
      col.fillRect(x, y, 3 + rnd() * 8, 3 + rnd() * 8);

      const b = 104 + Math.floor(rnd() * 48);
      bmp.fillStyle = `rgba(${b}, ${b}, ${b}, 0.22)`;
      bmp.fillRect(x, y, 3 + rnd() * 6, 3 + rnd() * 6);
    }
    // Damp age patches
    for (let i = 0; i < 28; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const r = 12 + rnd() * 28;
      const g = col.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(128, 122, 110, 0.14)');
      g.addColorStop(1, 'rgba(128, 122, 110, 0)');
      col.fillStyle = g;
      col.beginPath();
      col.arc(x, y, r, 0, Math.PI * 2);
      col.fill();
    }
  });

  // 4. Granite / Concrete / Fieldstone / Cave Rock
  const stone = buildSet(256, 3, 3, 0.046, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#e5e4df';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#dcdcdc';
    rgh.fillRect(0, 0, S, S);

    for (let i = 0; i < 6500; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const v = 168 + Math.floor(rnd() * 86);
      col.fillStyle = `rgba(${v}, ${v}, ${v - 3}, 0.34)`;
      col.fillRect(x, y, 2 + rnd() * 3, 2 + rnd() * 3);
      const b = 60 + Math.floor(rnd() * 135);
      bmp.fillStyle = `rgba(${b}, ${b}, ${b}, 0.28)`;
      bmp.fillRect(x, y, 2 + rnd() * 3, 2 + rnd() * 3);
    }
    // Hairline stone fissures
    bmp.strokeStyle = 'rgba(28, 28, 28, 0.52)';
    col.strokeStyle = 'rgba(72, 70, 66, 0.26)';
    bmp.lineWidth = 1.5;
    col.lineWidth = 1.3;
    for (let c = 0; c < 14; c++) {
      let cx = rnd() * S;
      let cy = rnd() * S;
      bmp.beginPath();
      col.beginPath();
      bmp.moveTo(cx, cy);
      col.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rnd() - 0.5) * 36;
        cy += (rnd() - 0.5) * 36;
        bmp.lineTo(cx, cy);
        col.lineTo(cx, cy);
      }
      bmp.stroke();
      col.stroke();
    }
  });

  // 5. Masonry Brick
  const brick = buildSet(256, 3, 3, 0.04, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#cfc9be';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#383838';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#ebebeb';
    rgh.fillRect(0, 0, S, S);

    const rows = 8;
    const rh = S / rows;
    const bw = S / 4;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (bw * 0.5);
      for (let c = -1; c < 5; c++) {
        const bx = c * bw + off + 2;
        const by = r * rh + 2;
        const v = 216 + Math.floor(rnd() * 34);
        col.fillStyle = `rgb(${v}, ${v - 5}, ${v - 8})`;
        col.fillRect(bx, by, bw - 4, rh - 4);
        bmp.fillStyle = '#a8a8a8';
        bmp.fillRect(bx, by, bw - 4, rh - 4);
        rgh.fillStyle = '#c8c8c8';
        rgh.fillRect(bx, by, bw - 4, rh - 4);
      }
    }
    for (let i = 0; i < 2000; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      col.fillStyle = rnd() > 0.5 ? 'rgba(80,65,58,0.14)' : 'rgba(255,250,244,0.12)';
      col.fillRect(x, y, 2, 2);
    }
  });

  // 6. Brushed & Patinated Metal (cars, chrome, steel, brass, aluminum, appliances, weapons)
  const metal = buildSet(256, 2, 2, 0.012, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#f0f2f4';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#7c7c7c';
    rgh.fillRect(0, 0, S, S);

    for (let i = 0; i < 1800; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const len = 18 + rnd() * 52;
      const hi = rnd() > 0.5;
      col.fillStyle = hi ? 'rgba(255,255,255,0.16)' : 'rgba(130,136,142,0.13)';
      col.fillRect(x, y, len, 1);
      bmp.fillStyle = hi ? 'rgba(170,170,170,0.2)' : 'rgba(95,95,95,0.2)';
      bmp.fillRect(x, y, len, 1);
      rgh.fillStyle = hi ? 'rgba(95,95,95,0.22)' : 'rgba(165,165,165,0.22)';
      rgh.fillRect(x, y, len, 1.5);
    }
  });

  // 7. Oxidized Rusted Iron (junkyard wrecks, rusted pumps, chains, corrugated metal)
  const rust = buildSet(256, 2.5, 2.5, 0.036, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#e4ddd4';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#7e7e7e';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#bcbcbc';
    rgh.fillRect(0, 0, S, S);

    for (let i = 0; i < 3200; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const pit = rnd() > 0.52;
      col.fillStyle = pit ? 'rgba(118, 76, 52, 0.22)' : 'rgba(245, 242, 236, 0.16)';
      col.fillRect(x, y, 2 + rnd() * 5, 2 + rnd() * 5);
      bmp.fillStyle = pit ? 'rgba(46,46,46,0.3)' : 'rgba(182,182,182,0.24)';
      bmp.fillRect(x, y, 2 + rnd() * 4, 2 + rnd() * 4);
      rgh.fillStyle = pit ? 'rgba(240,240,240,0.32)' : 'rgba(110,110,110,0.24)';
      rgh.fillRect(x, y, 3 + rnd() * 5, 3 + rnd() * 5);
    }
  });

  // 8. Woven Cloth / Fabric / Upholstery / Carpet / Curtain
  const fabric = buildSet(256, 4, 4, 0.018, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#efede8';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#e2e2e2';
    rgh.fillRect(0, 0, S, S);

    for (let y = 0; y < S; y += 4) {
      col.fillStyle = y % 8 === 0 ? 'rgba(110,106,100,0.11)' : 'rgba(255,255,255,0.12)';
      col.fillRect(0, y, S, 2);
      bmp.fillStyle = y % 8 === 0 ? '#686868' : '#989898';
      bmp.fillRect(0, y, S, 2);
    }
    for (let x = 0; x < S; x += 4) {
      col.fillStyle = x % 8 === 0 ? 'rgba(105,100,96,0.1)' : 'rgba(255,255,255,0.1)';
      col.fillRect(x, 0, 2, S);
      bmp.fillStyle = 'rgba(148,148,148,0.25)';
      bmp.fillRect(x, 0, 2, S);
    }
    for (let i = 0; i < 800; i++) {
      col.fillStyle = 'rgba(95,90,85,0.08)';
      col.fillRect(rnd() * S, rnd() * S, 3, 3);
    }
  });

  // 9. Organic Skin / Leather / Vinyl / Rubber
  const organic = buildSet(256, 3, 3, 0.01, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#f5f1ec';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#b8b8b8';
    rgh.fillRect(0, 0, S, S);

    for (let i = 0; i < 3600; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const p = rnd() > 0.5;
      col.fillStyle = p ? 'rgba(155, 132, 122, 0.10)' : 'rgba(255, 252, 248, 0.12)';
      col.fillRect(x, y, 2, 2);
      bmp.fillStyle = p ? 'rgba(64,64,64,0.22)' : 'rgba(166,166,166,0.2)';
      bmp.fillRect(x, y, 1.8, 1.8);
      rgh.fillStyle = p ? 'rgba(195,195,195,0.18)' : 'rgba(128,128,128,0.18)';
      rgh.fillRect(x, y, 2.5, 2.5);
    }
  });

  // 10. Deep Furrowed Pine / Spruce Bark
  const bark = buildSet(256, 2, 4, 0.055, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#dfd9cf';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#7c7c7c';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#e6e6e6';
    rgh.fillRect(0, 0, S, S);

    for (let i = 0; i < 1600; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const h = 10 + rnd() * 38;
      const furrow = rnd() > 0.44;
      col.fillStyle = furrow ? 'rgba(68, 56, 44, 0.28)' : 'rgba(245, 238, 226, 0.2)';
      col.fillRect(x, y, 2 + rnd() * 3.5, h);
      bmp.fillStyle = furrow ? 'rgba(28,28,28,0.42)' : 'rgba(205,205,205,0.34)';
      bmp.fillRect(x, y, 2 + rnd() * 3, h);
    }
  });

  // 11. Conifer Needles / Fern / Moss Foliage
  const foliage = buildSet(256, 3, 3, 0.038, (col, bmp, rgh, S, rnd) => {
    col.fillStyle = '#e3eadc';
    col.fillRect(0, 0, S, S);
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#d4d4d4';
    rgh.fillRect(0, 0, S, S);

    for (let i = 0; i < 3400; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const ang = (rnd() - 0.5) * 2.2;
      const hi = rnd() > 0.48;
      col.save();
      col.translate(x, y);
      col.rotate(ang);
      col.fillStyle = hi ? 'rgba(246, 255, 238, 0.24)' : 'rgba(56, 78, 48, 0.24)';
      col.fillRect(-5, -1, 10, 2);
      col.restore();

      bmp.fillStyle = hi ? 'rgba(196,196,196,0.28)' : 'rgba(52,52,52,0.28)';
      bmp.fillRect(x, y, 3, 3);
    }
  });

  // 12. Neutral Window Glass Texture (subtle frosted condensation micro-droplets, zero blue tint)
  const windowGlass = buildSet(256, 1, 1, 0.008, (col, bmp, rgh, S, rnd) => {
    const grad = col.createLinearGradient(0, 0, 0, S);
    grad.addColorStop(0, '#d6d8d8');
    grad.addColorStop(0.48, '#eceee8');
    grad.addColorStop(1, '#c6c8c6');
    col.fillStyle = grad;
    col.fillRect(0, 0, S, S);

    // Soft warm-neutral interior diffusion core (no blue!)
    const rad = col.createRadialGradient(S * 0.5, S * 0.52, 10, S * 0.5, S * 0.52, S * 0.52);
    rad.addColorStop(0, 'rgba(255, 250, 240, 0.55)');
    rad.addColorStop(0.6, 'rgba(225, 220, 210, 0.25)');
    rad.addColorStop(1, 'rgba(90, 88, 84, 0.35)');
    col.fillStyle = rad;
    col.fillRect(0, 0, S, S);

    // Subtle rain condensation micro-beads on exterior glass
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#282828';
    rgh.fillRect(0, 0, S, S);
    for (let i = 0; i < 420; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const r = 1 + rnd() * 2.4;
      col.fillStyle = 'rgba(250, 250, 248, 0.22)';
      col.beginPath();
      col.arc(x, y, r, 0, Math.PI * 2);
      col.fill();
      bmp.fillStyle = 'rgba(210, 210, 210, 0.35)';
      bmp.fillRect(x, y, r, r * 1.4);
      rgh.fillStyle = 'rgba(15, 15, 15, 0.5)';
      rgh.fillRect(x, y, r, r);
    }
  });

  // 13. High-frequency Asphalt & Terrain Relief Maps (so roads & terrain hills shade & reflect streetlamps!)
  const asphaltRelief = buildSet(256, 1, 1, 0.032, (_col, bmp, rgh, S, rnd) => {
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#bcbcbc';
    rgh.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const b = 52 + Math.floor(rnd() * 150);
      bmp.fillStyle = `rgba(${b},${b},${b},0.35)`;
      bmp.fillRect(x, y, 2, 2);
    }
    // Smooth dark puddle patches with lower roughness so wet asphalt gleams!
    for (let p = 0; p < 18; p++) {
      const px = rnd() * S;
      const py = rnd() * S;
      const pr = 16 + rnd() * 36;
      const g = rgh.createRadialGradient(px, py, 2, px, py, pr);
      g.addColorStop(0, 'rgba(38, 38, 38, 0.72)');
      g.addColorStop(1, 'rgba(188, 188, 188, 0)');
      rgh.fillStyle = g;
      rgh.beginPath();
      rgh.arc(px, py, pr, 0, Math.PI * 2);
      rgh.fill();
    }
  });

  const terrainRelief = buildSet(256, 52, 52, 0.042, (_col, bmp, rgh, S, rnd) => {
    bmp.fillStyle = '#808080';
    bmp.fillRect(0, 0, S, S);
    rgh.fillStyle = '#dcdcdc';
    rgh.fillRect(0, 0, S, S);
    for (let i = 0; i < 7500; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const b = 55 + Math.floor(rnd() * 145);
      bmp.fillStyle = `rgba(${b},${b},${b},0.32)`;
      bmp.fillRect(x, y, 2, 3);
    }
  });

  CACHED_PBR_LIBRARY = {
    wood,
    clapboard,
    plaster,
    stone,
    brick,
    metal,
    rust,
    fabric,
    organic,
    bark,
    foliage,
    windowGlass,
    asphaltRelief,
    terrainRelief,
  };
  return CACHED_PBR_LIBRARY;
}

/**
 * Generates a procedural Nova Scotia misty twilight & streetlamp IBL environment map
 * using PMREMGenerator so every PBR surface (cars, chrome, glass, wet roads, stone, wood,
 * characters) receives physically based ambient & specular shading.
 */
export function createFromvilleEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(40, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {},
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 zenith = vec3(0.18, 0.27, 0.38);
        vec3 horizon = vec3(0.46, 0.54, 0.58);
        vec3 ground = vec3(0.11, 0.14, 0.12);
        vec3 col = y >= 0.0
          ? mix(horizon, zenith, pow(clamp(y, 0.0, 1.0), 0.55))
          : mix(horizon * 0.65, ground, pow(clamp(-y, 0.0, 1.0), 0.45));
        // Subtle warm streetlamp & neutral overcast bounce in reflection map
        float warmGlow = pow(max(dot(vDir, normalize(vec3(0.6, 0.25, 0.75))), 0.0), 10.0);
        float skyBounce = pow(max(dot(vDir, normalize(vec3(-0.7, 0.35, -0.65))), 0.0), 6.0);
        col += vec3(0.95, 0.68, 0.34) * warmGlow * 0.32;
        col += vec3(0.58, 0.60, 0.58) * skyBounce * 0.16;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  const rt = pmrem.fromScene(envScene, 0.03);
  skyGeo.dispose();
  skyMat.dispose();
  pmrem.dispose();
  return rt.texture;
}

/**
 * Fallback semantic base-color tint table for GLB materials that exported with
 * pure white [1,1,1] and no texture map.
 */
function inferSemanticBaseColor(name, mat) {
  const n = (name || '').toLowerCase();
  if (/glass|window/.test(n)) return 0x2f3436;
  if (/brass|gold/.test(n)) return 0xc59b48;
  if (/copper/.test(n)) return 0xb86b43;
  if (/chrome|mirror|alum|steel|silver/.test(n)) return 0xc8cfd6;
  if (/iron|gun|darkmetal|darksteel|chassis|grille/.test(n)) return 0x3c4146;
  if (/rust/.test(n)) return 0x6e4230;
  if (/wood|oak|pine|timber|vinewood|crate/.test(n)) return 0x7c5b3e;
  if (/brick|terracotta/.test(n)) return 0x8a4b3c;
  if (/stone|concrete|foundation|mulch|soil/.test(n)) return 0x7d7d76;
  if (/foliage|fern|ivy|green/.test(n)) return 0x3d5c36;
  if (/skin/.test(n)) return 0xd4aa8e;
  if (/hair/.test(n)) return 0x2f251e;
  if (/blood|red|maw/.test(n)) return 0x7e1e1a;
  if (/teeth|fang|bone|sheet|pillow|paper|white|trim|ceiling|porcelain/.test(n)) return 0xeae5da;
  if (/leather|boot|belt|suitcase/.test(n)) return 0x4b3628;
  if (/tire|rubber|trimblack/.test(n)) return 0x232527;
  if (/blue|velvetblue|mailbox|fan/.test(n)) return 0x3b5f82;
  if (/yellow|amber|ochre|mustard/.test(n)) return 0xd8a648;
  if (/teal|sage/.test(n)) return 0x477571;
  if (mat.metalness > 0.5) return 0xb8c0c6;
  return 0xe6e2d8;
}

function classifyMaterialSet(mat, meshName, lib) {
  const label = `${mat.name || ''} ${meshName || ''}`.toLowerCase();

  // Road & Terrain special cases
  if (/^road_/i.test(meshName || '')) return { set: lib.asphaltRelief, keepExistingMap: true, isRoad: true };
  if (/terrain/i.test(meshName || '')) return { set: lib.terrainRelief, keepExistingMap: true, isTerrain: true };

  // Building Windows (neutral dark/clear glass, NO blue tint!)
  const isVehicleGlass = /veh|windshield|headlight|taillight|reverse|amber|bottle|jug|mirror|visor|eyemonster/.test(label);
  if (!isVehicleGlass && (/mat_colonyglass|mat_poglass|mat_clinicglass|mat_glass|window|winmat/.test(label))) {
    return { set: lib.windowGlass, isBuildingWindow: true };
  }

  if (/brick|terracotta/.test(label)) return { set: lib.brick };
  if (/rust|wreck|junk|scrap|corrugated/.test(label)) return { set: lib.rust };
  if (/chrome|brass|gold|copper|steel|iron|metal|alum|alloy|rotor|steelie|chassis|grille|gun|blade|axe|revolver|pipe|can|foil/.test(label) || mat.metalness >= 0.45) {
    return { set: lib.metal };
  }
  if (/bark|trunk|logfence|branch|fallen/.test(label)) return { set: lib.bark };
  if (/foliage|needle|pine|fern|ivy|bush|shrub|moss|grass|leaf|hay/.test(label)) return { set: lib.foliage };
  if (/stone|rock|boulder|concrete|foundation|cave|tunnel|grave|talisman|soil|dirt|mulch|asphalt/.test(label)) {
    return { set: lib.stone };
  }
  if (/skin|head|hand|face|leather|boot|belt|vinyl|seat|dash|doorcard|tire|goat|corpse|maw/.test(label)) {
    return { set: lib.organic };
  }
  if (/cloth|shirt|jacket|pant|skirt|dress|coat|veil|curtain|drape|sofa|bed|quilt|sheet|pillow|blanket|rug|carpet|headliner|towel|flag|rope|cardboard|paper|book|cork|blotter/.test(label)) {
    return { set: lib.fabric };
  }
  if (/siding|clapboard|trim|fascia|drip|shutter|baseboard|doorwhite|blind/.test(label)) {
    return { set: lib.clapboard };
  }
  if (/wood|oak|timber|plank|pew|desk|table|chair|bench|barn|crate|barrel|floor|pole|crossarm/.test(label)) {
    return { set: lib.wood };
  }
  return { set: lib.plaster };
}

/**
 * Upgrades a single Object3D hierarchy (or the entire Three.js Scene) so that:
 * 1. Every solid mesh uses a shaded PBR material (converting unshaded MeshBasicMaterial where appropriate)
 * 2. Every mesh has an explicit Base Color (`material.color`)
 * 3. Every mesh has a Texture (`material.map`) + valid non-zero UVs
 * 4. Every mesh has micro-surface PBR Shading (`bumpMap`/`normalMap`, `roughnessMap`, vertex normals, IBL `envMapIntensity`, shadows)
 * 5. Building window glass materials are registered for synchronized Blue Window illumination
 */
export function enhanceSceneMaterialsAndShading(root, { blueWindowSet = null } = {}) {
  const lib = getPbrMaterialLibrary();
  const processedMats = new Set();
  const processedGeos = new Set();
  const basicConvertedCache = new Map();
  const roadMaterials = [];

  let totalMeshes = 0;
  let texturedMeshes = 0;
  let shadedMeshes = 0;
  let baseColoredMeshes = 0;

  root.traverse((obj) => {
    if (!obj.isMesh && !obj.isInstancedMesh && !obj.isSkinnedMesh) return;
    if (obj.userData?.skipPbrEnhance) return;

    // Ensure geometry has smooth/valid normals & non-zero UVs so textures & shading always render
    const geo = obj.geometry;
    if (geo && !processedGeos.has(geo)) {
      processedGeos.add(geo);
      if (!geo.attributes.normal) {
        geo.computeVertexNormals();
      }
      ensureBoxProjectedUVs(geo, 0.45);
    }

    // Convert unshaded MeshBasicMaterial on solid 3D world models to lit MeshStandardMaterial
    const convertIfBasic = (m) => {
      if (!m) return m;
      if (m.isShaderMaterial || m.isPointsMaterial || m.isLineBasicMaterial) return m;
      if (m.isMeshBasicMaterial && !m.userData?.keepUnlit) {
        if (basicConvertedCache.has(m)) return basicConvertedCache.get(m);
        const std = new THREE.MeshStandardMaterial({
          name: m.name || 'ConvertedStandardMat',
          color: m.color ? m.color.clone() : new THREE.Color(0xd8d4cc),
          map: m.map || null,
          transparent: m.transparent,
          opacity: m.opacity,
          alphaTest: m.alphaTest,
          side: m.side,
          depthWrite: m.depthWrite,
          vertexColors: m.vertexColors,
          roughness: 0.78,
          metalness: 0.06,
        });
        if (m.color && m.transparent && m.opacity < 0.9) {
          std.emissive = m.color.clone();
          std.emissiveIntensity = 0.35;
        }
        basicConvertedCache.set(m, std);
        return std;
      }
      return m;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(convertIfBasic);
    } else if (obj.material) {
      obj.material = convertIfBasic(obj.material);
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    let isTransOrGlow = false;

    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i];
      if (!mat || (!mat.isMeshStandardMaterial && !mat.isMeshPhysicalMaterial)) continue;

      const info = classifyMaterialSet(mat, obj.name, lib);
      if (info.isRoad && !roadMaterials.includes(mat)) {
        roadMaterials.push(mat);
      }

      if (!processedMats.has(mat)) {
        processedMats.add(mat);
        const hadMap = Boolean(mat.map);

        // 1. Base Color Guarantee
        if (!mat.color) {
          mat.color = new THREE.Color(0xe4e0d8);
        } else if (!hadMap && !mat.vertexColors) {
          // If glTF defaulted to pure 1.0 white with no texture, assign semantic tint
          if (mat.color.r > 0.985 && mat.color.g > 0.985 && mat.color.b > 0.985 && mat.name) {
            mat.color.setHex(inferSemanticBaseColor(mat.name, mat));
          }
        }

        // 2. Natural Building Window Glass (neutral dark glass + warm interior tungsten glow, NO blue!)
        if (info.isBuildingWindow) {
          mat.color.setHex(0x2c3134);
          if (mat.emissive) {
            mat.emissive.setHex(0xffb85c);
          }
          if (!mat.map) {
            mat.map = info.set.map;
          }
          mat.roughness = Math.min(mat.roughness ?? 0.18, 0.18);
          mat.metalness = Math.max(mat.metalness ?? 0.2, 0.2);
          if (blueWindowSet) {
            blueWindowSet.add(mat);
          }
        }

        // 3. Texture Everywhere Guarantee
        if (!mat.map && info.set?.map) {
          mat.map = info.set.map;
        }

        // 4. Micro-Surface PBR Shading Guarantee (Bump/Normal + Roughness + IBL Reflection)
        if (!mat.normalMap && !mat.bumpMap && info.set?.bumpMap) {
          mat.bumpMap = info.set.bumpMap;
          mat.bumpScale = Math.min(0.052, (info.set.bumpScale ?? 0.024) * 1.12);
        }
        if (!mat.roughnessMap && !mat.metalnessMap && info.set?.roughnessMap) {
          mat.roughnessMap = info.set.roughnessMap;
        }
        if (mat.envMapIntensity === undefined || mat.envMapIntensity === 1.0) {
          mat.envMapIntensity = mat.metalness > 0.4 ? 1.25 : 0.86;
        }

        mat.needsUpdate = true;
      } else if (info.isBuildingWindow && blueWindowSet) {
        blueWindowSet.add(mat);
      }

      if (mat.transparent || (mat.emissiveIntensity && mat.emissiveIntensity > 1.2)) {
        isTransOrGlow = true;
      }
    }

    // Ensure proper shadow receiving/casting for grounded 3D shading
    if (!isTransOrGlow) {
      obj.receiveShadow = true;
      if (!obj.isInstancedMesh && obj.name !== 'FromValleyTerrain' && !/^Road_/.test(obj.name || '')) {
        if (obj.castShadow === undefined) obj.castShadow = true;
      }
    }

    totalMeshes++;
    const primary = mats[0];
    if (primary) {
      if (primary.color) baseColoredMeshes++;
      if (primary.map) texturedMeshes++;
      if ((primary.isMeshStandardMaterial || primary.isMeshPhysicalMaterial) && (primary.normalMap || primary.bumpMap)) {
        shadedMeshes++;
      }
    }
  });

  return {
    totalMeshes,
    baseColoredMeshes,
    texturedMeshes,
    shadedMeshes,
    uniqueMaterialsEnhanced: processedMats.size,
    roadMaterials,
  };
}
