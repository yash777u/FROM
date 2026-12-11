import * as THREE from 'three';

function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureTexture(tex, repeatX = 1, repeatY = 1, isColor = true) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates shared procedural PBR-ready textures for Layer 1.
 * No external network dependencies; loads in < 80ms on mobile.
 */
export function createTownTextures() {
  const rand = seededRand(1337);

  // 1. Terrain micro-detail grass/moss texture (blends with vertex colors)
  const grassCanvas = createCanvas(512, 512);
  const gctx = grassCanvas.getContext('2d');
  gctx.fillStyle = '#c8cbbd';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 165 + Math.floor(rand() * 65);
    const g = Math.min(245, v + Math.floor(rand() * 18));
    gctx.fillStyle = `rgba(${v - 8}, ${g}, ${v - 20}, 0.28)`;
    gctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 5);
  }
  // Subtle mossy patches
  for (let i = 0; i < 95; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 10 + rand() * 36;
    const grad = gctx.createRadialGradient(x, y, 1, x, y, r);
    const dark = rand() > 0.5;
    grad.addColorStop(0, dark ? 'rgba(95, 102, 78, 0.22)' : 'rgba(218, 212, 186, 0.16)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.fillStyle = grad;
    gctx.beginPath();
    gctx.arc(x, y, r, 0, Math.PI * 2);
    gctx.fill();
  }
  const terrainDetail = configureTexture(new THREE.CanvasTexture(grassCanvas), 48, 48, true);

  // 2. Cracked Nova Scotia weathered light-grey asphalt (matches aerial reference maps)
  const makeAsphalt = (withDashes) => {
    const c = createCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#6c706c';
    ctx.fillRect(0, 0, 512, 512);

    // Pale dusty gravel shoulder verges on left/right edges
    const leftGrad = ctx.createLinearGradient(0, 0, 56, 0);
    leftGrad.addColorStop(0, '#8d8672');
    leftGrad.addColorStop(0.55, '#7c786a');
    leftGrad.addColorStop(1, 'rgba(108,112,108,0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, 56, 512);

    const rightGrad = ctx.createLinearGradient(512, 0, 456, 0);
    rightGrad.addColorStop(0, '#8d8672');
    rightGrad.addColorStop(0.55, '#7c786a');
    rightGrad.addColorStop(1, 'rgba(108,112,108,0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(456, 0, 56, 512);

    // Aggregate speckle
    for (let i = 0; i < 18000; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const l = 76 + Math.floor(rand() * 58);
      ctx.fillStyle = `rgba(${l}, ${l + 1}, ${l - 2}, 0.34)`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle tire wear ruts
    ctx.fillStyle = 'rgba(46, 48, 46, 0.24)';
    ctx.fillRect(145, 0, 48, 512);
    ctx.fillRect(319, 0, 48, 512);

    // Tar cracks
    ctx.strokeStyle = 'rgba(32, 34, 34, 0.55)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      let cx = 65 + rand() * 380;
      let cy = rand() * 512;
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rand() - 0.5) * 44;
        cy += (rand() - 0.3) * 40;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    if (withDashes) {
      // Faded yellow highway center dashes + pale white edge lines
      ctx.fillStyle = 'rgba(224, 194, 102, 0.65)';
      ctx.fillRect(249, 36, 14, 180);
      ctx.fillRect(249, 294, 14, 180);
      ctx.fillStyle = 'rgba(225, 224, 214, 0.42)';
      ctx.fillRect(60, 0, 8, 512);
      ctx.fillRect(444, 0, 8, 512);
    }

    return configureTexture(new THREE.CanvasTexture(c), 1, 1, true);
  };

  const highwayAsphalt = makeAsphalt(true);
  const townAsphalt = makeAsphalt(false);

  // 3. Pale compacted gravel / dirt lane texture
  const gravelCanvas = createCanvas(512, 512);
  const gr = gravelCanvas.getContext('2d');
  gr.fillStyle = '#998f7a';
  gr.fillRect(0, 0, 512, 512);
  // Subtle grassy wheel center ridge
  const midGrad = gr.createLinearGradient(195, 0, 317, 0);
  midGrad.addColorStop(0, 'rgba(104, 110, 74, 0)');
  midGrad.addColorStop(0.5, 'rgba(104, 110, 74, 0.32)');
  midGrad.addColorStop(1, 'rgba(104, 110, 74, 0)');
  gr.fillStyle = midGrad;
  gr.fillRect(195, 0, 122, 512);

  for (let i = 0; i < 14000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const shade = 115 + Math.floor(rand() * 72);
    gr.fillStyle = `rgba(${shade + 12}, ${shade + 6}, ${shade - 8}, 0.36)`;
    gr.fillRect(x, y, 2 + rand() * 2, 2 + rand() * 2);
  }
  const gravelRoad = configureTexture(new THREE.CanvasTexture(gravelCanvas), 1, 1, true);

  // 4. Clapboard horizontal house siding (neutral greyscale so material.color tints cleanly)
  const sidingCanvas = createCanvas(256, 256);
  const sctx = sidingCanvas.getContext('2d');
  sctx.fillStyle = '#d4d4d0';
  sctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const grad = sctx.createLinearGradient(0, y, 0, y + 16);
    grad.addColorStop(0, '#b5b5b0');
    grad.addColorStop(0.2, '#e2e2dd');
    grad.addColorStop(0.85, '#cecec8');
    grad.addColorStop(1, '#787872');
    sctx.fillStyle = grad;
    sctx.fillRect(0, y, 256, 16);
  }
  // Weathering streaks
  for (let i = 0; i < 900; i++) {
    sctx.fillStyle = `rgba(40, 42, 38, ${0.04 + rand() * 0.08})`;
    sctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 14, 1 + rand() * 3);
  }
  const clapboard = configureTexture(new THREE.CanvasTexture(sidingCanvas), 3, 2, true);

  // 5. Roof Shingles texture
  const roofCanvas = createCanvas(256, 256);
  const rctx = roofCanvas.getContext('2d');
  rctx.fillStyle = '#a0a09c';
  rctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    const offset = (row % 2) * 16;
    for (let x = -16; x < 272; x += 32) {
      const v = 135 + Math.floor(rand() * 48);
      rctx.fillStyle = `rgb(${v}, ${v - 2}, ${v - 4})`;
      rctx.fillRect(x + offset + 1, y + 1, 30, 14);
      rctx.fillStyle = 'rgba(20,20,20,0.35)';
      rctx.fillRect(x + offset, y + 14, 32, 2);
    }
  }
  const roofShingles = configureTexture(new THREE.CanvasTexture(roofCanvas), 4, 3, true);

  // 6. Cracked Pool Basin tile texture
  const poolCanvas = createCanvas(256, 256);
  const pctx = poolCanvas.getContext('2d');
  pctx.fillStyle = '#6f9ca1';
  pctx.fillRect(0, 0, 256, 256);
  pctx.strokeStyle = 'rgba(42, 62, 64, 0.35)';
  pctx.lineWidth = 1;
  for (let i = 0; i <= 256; i += 16) {
    pctx.beginPath();
    pctx.moveTo(i, 0);
    pctx.lineTo(i, 256);
    pctx.stroke();
    pctx.beginPath();
    pctx.moveTo(0, i);
    pctx.lineTo(256, i);
    pctx.stroke();
  }
  // Grime & leaves stains inside empty pool
  for (let i = 0; i < 45; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 8 + rand() * 26;
    const g = pctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(66, 70, 52, 0.45)');
    g.addColorStop(1, 'rgba(66, 70, 52, 0)');
    pctx.fillStyle = g;
    pctx.beginPath();
    pctx.arc(x, y, r, 0, Math.PI * 2);
    pctx.fill();
  }
  const poolTile = configureTexture(new THREE.CanvasTexture(poolCanvas), 4, 2, true);

  // 7. Signage helper
  const makeSignTexture = (text, subtext, bg, fg, accent) => {
    const c = createCanvas(512, 192);
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 488, 168);

    ctx.fillStyle = fg;
    ctx.font = 'bold 88px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, subtext ? 82 : 98);

    if (subtext) {
      ctx.fillStyle = accent;
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(subtext, 256, 142);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  // 8. Diner corrugated turquoise-teal metal wainscoting (exact match to FROM Diner!)
  const tealCanvas = createCanvas(256, 256);
  const tctx = tealCanvas.getContext('2d');
  tctx.fillStyle = '#258c85';
  tctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    const grad = tctx.createLinearGradient(x, 0, x + 8, 0);
    grad.addColorStop(0, '#196661');
    grad.addColorStop(0.35, '#3ab5ac');
    grad.addColorStop(0.65, '#258c85');
    grad.addColorStop(1, '#14534f');
    tctx.fillStyle = grad;
    tctx.fillRect(x, 0, 8, 256);
  }
  // Subtle Nova Scotia weathering & grime along bottom edge
  const grime = tctx.createLinearGradient(0, 175, 0, 256);
  grime.addColorStop(0, 'rgba(30, 35, 32, 0)');
  grime.addColorStop(1, 'rgba(28, 34, 30, 0.34)');
  tctx.fillStyle = grime;
  tctx.fillRect(0, 175, 256, 81);
  const dinerTealRibbed = configureTexture(new THREE.CanvasTexture(tealCanvas), 5, 1, true);

  // 9. Diner black-and-white checkered floor tile
  const checkCanvas = createCanvas(256, 256);
  const cctx = checkCanvas.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const dark = (x + y) % 2 === 0;
      cctx.fillStyle = dark ? '#252827' : '#d6d4cb';
      cctx.fillRect(x * sq, y * sq, sq, sq);
      // Slight scuff aging
      cctx.fillStyle = dark ? 'rgba(255,255,255,0.03)' : 'rgba(40,42,38,0.06)';
      cctx.fillRect(x * sq + 3, y * sq + 3, sq - 6, sq - 6);
    }
  }
  const dinerCheckerFloor = configureTexture(new THREE.CanvasTexture(checkCanvas), 6, 4, true);

  // 10. Mottled teal-green linoleum / terrazzo floor strip (under counter stools!)
  const greenLinoleumCanvas = createCanvas(256, 256);
  const glctx = greenLinoleumCanvas.getContext('2d');
  glctx.fillStyle = '#536d53';
  glctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const tone = rand();
    glctx.fillStyle =
      tone < 0.35
        ? 'rgba(130, 152, 118, 0.25)'
        : tone < 0.7
        ? 'rgba(46, 68, 52, 0.28)'
        : 'rgba(190, 198, 170, 0.16)';
    glctx.fillRect(x, y, 2 + rand() * 4, 2 + rand() * 4);
  }
  const dinerGreenFloor = configureTexture(new THREE.CanvasTexture(greenLinoleumCanvas), 5, 2, true);

  // 11. Quilted stainless-steel diamond panel (under counter front!)
  const quiltCanvas = createCanvas(256, 256);
  const qctx = quiltCanvas.getContext('2d');
  qctx.fillStyle = '#aeb6b8';
  qctx.fillRect(0, 0, 256, 256);
  qctx.strokeStyle = '#6e7678';
  qctx.lineWidth = 2;
  for (let i = -256; i < 512; i += 24) {
    qctx.beginPath();
    qctx.moveTo(i, 0);
    qctx.lineTo(i + 256, 256);
    qctx.stroke();
    qctx.beginPath();
    qctx.moveTo(i + 256, 0);
    qctx.lineTo(i, 256);
    qctx.stroke();
  }
  const quiltedSteel = configureTexture(new THREE.CanvasTexture(quiltCanvas), 6, 1, true);

  // 12. "Mel's DINER" Illuminated Fridge Header Sign (from Image 3!)
  const melsCanvas = createCanvas(512, 160);
  const mctx = melsCanvas.getContext('2d');
  mctx.fillStyle = '#f6efe0';
  mctx.fillRect(0, 0, 512, 160);
  mctx.strokeStyle = '#9e2620';
  mctx.lineWidth = 10;
  mctx.strokeRect(8, 8, 496, 144);
  mctx.fillStyle = '#b4231d';
  mctx.font = 'bold italic 76px Georgia, serif';
  mctx.textAlign = 'center';
  mctx.textBaseline = 'middle';
  mctx.fillText("Mel's DINER", 256, 82);
  const melsFridgeSign = new THREE.CanvasTexture(melsCanvas);
  melsFridgeSign.colorSpace = THREE.SRGBColorSpace;
  melsFridgeSign.needsUpdate = true;

  // 13. Slatted venetian blinds texture (partially drawn inside front windows)
  const blindsCanvas = createCanvas(128, 256);
  const bctx = blindsCanvas.getContext('2d');
  bctx.clearRect(0, 0, 128, 256);
  for (let y = 0; y < 128; y += 7) {
    bctx.fillStyle = 'rgba(218, 214, 198, 0.85)';
    bctx.fillRect(0, y, 128, 4);
    bctx.fillStyle = 'rgba(70, 68, 60, 0.35)';
    bctx.fillRect(0, y + 4, 128, 1);
  }
  const venetianBlinds = new THREE.CanvasTexture(blindsCanvas);
  venetianBlinds.colorSpace = THREE.SRGBColorSpace;
  venetianBlinds.needsUpdate = true;

  // 14. Exact Weathered Rust-Orange "MOTEL" Tier Sign (Image 2 close-up!)
  const motelTierCanvas = createCanvas(512, 176);
  const mtctx = motelTierCanvas.getContext('2d');
  mtctx.fillStyle = '#a85a3a';
  mtctx.fillRect(0, 0, 512, 176);
  // Rust & weathered grime streaks
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 512;
    const y = rand() * 176;
    mtctx.fillStyle =
      rand() > 0.45 ? 'rgba(68, 34, 22, 0.16)' : 'rgba(225, 198, 175, 0.09)';
    mtctx.fillRect(x, y, 2 + rand() * 8, 2 + rand() * 18);
  }
  mtctx.strokeStyle = '#6c3b28';
  mtctx.lineWidth = 10;
  mtctx.strokeRect(6, 6, 500, 164);
  mtctx.fillStyle = '#e8e4dc';
  mtctx.font = 'bold 104px "Trebuchet MS", Arial, sans-serif';
  mtctx.textAlign = 'center';
  mtctx.textBaseline = 'middle';
  mtctx.fillText('M O T E L', 256, 92);
  // Subtle rust drip over letters
  for (let i = 0; i < 38; i++) {
    mtctx.fillStyle = 'rgba(84, 42, 26, 0.28)';
    mtctx.fillRect(rand() * 512, 0, 3 + rand() * 6, 25 + rand() * 75);
  }
  const motelMainSign = new THREE.CanvasTexture(motelTierCanvas);
  motelMainSign.colorSpace = THREE.SRGBColorSpace;
  motelMainSign.needsUpdate = true;

  // 15. Weathered Yellow-Ochre "No VACANCY" Tier Sign (Image 2!)
  const vacCanvas = createCanvas(512, 128);
  const vctx = vacCanvas.getContext('2d');
  vctx.fillStyle = '#c89648';
  vctx.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 900; i++) {
    vctx.fillStyle = rand() > 0.5 ? 'rgba(92, 62, 26, 0.16)' : 'rgba(240, 225, 190, 0.12)';
    vctx.fillRect(rand() * 512, rand() * 128, 3 + rand() * 10, 2 + rand() * 12);
  }
  vctx.strokeStyle = '#5e4222';
  vctx.lineWidth = 8;
  vctx.strokeRect(4, 4, 504, 120);
  // Handwritten red cursive "No"
  vctx.fillStyle = '#8e2d22';
  vctx.font = 'italic bold 58px Georgia, serif';
  vctx.textAlign = 'left';
  vctx.textBaseline = 'middle';
  vctx.fillText('No', 28, 66);
  // Faded white "VACANCY"
  vctx.fillStyle = 'rgba(236, 232, 220, 0.82)';
  vctx.font = 'bold 54px Arial, sans-serif';
  vctx.fillText('V A C A N C Y', 124, 68);
  const motelVacancySign = new THREE.CanvasTexture(vacCanvas);
  motelVacancySign.colorSpace = THREE.SRGBColorSpace;
  motelVacancySign.needsUpdate = true;

  // 16. Teal-Blue "POOL" Sign Box (Image 2!)
  const poolSignCanvas = createCanvas(256, 128);
  const psctx = poolSignCanvas.getContext('2d');
  psctx.fillStyle = '#1b6d7c';
  psctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 400; i++) {
    psctx.fillStyle = 'rgba(18, 42, 48, 0.15)';
    psctx.fillRect(rand() * 256, rand() * 128, 3 + rand() * 8, 2 + rand() * 8);
  }
  psctx.fillStyle = '#e5e7e1';
  psctx.font = 'bold 58px Arial, sans-serif';
  psctx.textAlign = 'center';
  psctx.textBaseline = 'middle';
  psctx.fillText('P O O L', 128, 64);
  const motelPoolSign = new THREE.CanvasTexture(poolSignCanvas);
  motelPoolSign.colorSpace = THREE.SRGBColorSpace;
  motelPoolSign.needsUpdate = true;

  // 17. Ancient Dark Weathered & Mossy Fieldstone Masonry (Exact match to Church exterior photo!)
  const stoneWallCanvas = createCanvas(512, 512);
  const swctx = stoneWallCanvas.getContext('2d');
  swctx.fillStyle = '#3b3932'; // Deep aged dark mortar bed
  swctx.fillRect(0, 0, 512, 512);
  const stonePalette = ['#595346', '#685944', '#4b4d47', '#3f423d', '#73644c', '#524638', '#5e5c52'];
  for (let row = 0; row < 15; row++) {
    const y = row * 34;
    let x = (row % 2) * -20;
    while (x < 512) {
      const w = 30 + Math.floor(rand() * 40);
      const h = 25 + Math.floor(rand() * 8);
      swctx.fillStyle = stonePalette[Math.floor(rand() * stonePalette.length)];
      swctx.beginPath();
      swctx.roundRect(x + 3, y + 3 + (rand() - 0.5) * 3.5, w - 5, h - 3, 8);
      swctx.fill();
      swctx.strokeStyle = 'rgba(210, 200, 175, 0.14)';
      swctx.lineWidth = 1.5;
      swctx.stroke();
      x += w;
    }
  }
  // Damp lichen, dark soot & lower moss stains for centuries-old Nova Scotia look
  for (let i = 0; i < 95; i++) {
    const mx = rand() * 512;
    const my = rand() * 512;
    const mr = 14 + rand() * 44;
    const mg = swctx.createRadialGradient(mx, my, 2, mx, my, mr);
    const isMoss = rand() > 0.45;
    mg.addColorStop(0, isMoss ? 'rgba(54, 68, 38, 0.34)' : 'rgba(20, 22, 18, 0.36)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    swctx.fillStyle = mg;
    swctx.beginPath();
    swctx.arc(mx, my, mr, 0, Math.PI * 2);
    swctx.fill();
  }
  for (let i = 0; i < 6500; i++) {
    const l = 30 + Math.floor(rand() * 75);
    swctx.fillStyle = `rgba(${l}, ${l - 2}, ${l - 6}, 0.18)`;
    swctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  const churchFieldstone = configureTexture(new THREE.CanvasTexture(stoneWallCanvas), 3, 2, true);

  // 22. Crumbling Damp Lime-Plaster & Stone Cellar Wall (Exact match to Church Basement photo!)
  const cellarCanvas = createCanvas(512, 512);
  const clctx = cellarCanvas.getContext('2d');
  clctx.fillStyle = '#48473c';
  clctx.fillRect(0, 0, 512, 512);
  // Exposed rough stones peeking through peeling plaster
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 10; col++) {
      if (rand() > 0.45) {
        clctx.fillStyle = rand() > 0.5 ? '#35362e' : '#575342';
        clctx.fillRect(col * 52 + rand() * 10, row * 42 + rand() * 8, 36, 26);
      }
    }
  }
  // Patchy aged ochre-greenish damp lime plaster coat
  for (let i = 0; i < 140; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const pr = 18 + rand() * 58;
    const pg = clctx.createRadialGradient(px, py, 3, px, py, pr);
    const tone = rand();
    pg.addColorStop(
      0,
      tone < 0.4
        ? 'rgba(122, 116, 88, 0.35)'
        : tone < 0.75
        ? 'rgba(58, 66, 52, 0.38)'
        : 'rgba(26, 28, 24, 0.42)'
    );
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    clctx.fillStyle = pg;
    clctx.beginPath();
    clctx.arc(px, py, pr, 0, Math.PI * 2);
    clctx.fill();
  }
  // Vertical water seepage streaks from ground moisture
  for (let i = 0; i < 80; i++) {
    clctx.fillStyle = 'rgba(22, 25, 20, 0.25)';
    clctx.fillRect(rand() * 512, rand() * 220, 2 + rand() * 5, 60 + rand() * 180);
  }
  const cellarWall = configureTexture(new THREE.CanvasTexture(cellarCanvas), 2, 1, true);

  // 23. Secret Bunker Talisman & Ancient Rune Chalk Board
  const runeCanvas = createCanvas(256, 256);
  const rnctx = runeCanvas.getContext('2d');
  rnctx.fillStyle = '#262825';
  rnctx.fillRect(0, 0, 256, 256);
  rnctx.strokeStyle = 'rgba(218, 206, 174, 0.78)';
  rnctx.lineWidth = 3;
  // Outer protective circle & sun/moon talisman glyphs
  rnctx.beginPath();
  rnctx.arc(128, 128, 92, 0, Math.PI * 2);
  rnctx.stroke();
  rnctx.beginPath();
  rnctx.arc(128, 128, 56, 0, Math.PI * 2);
  rnctx.stroke();
  // 8 radial F-like tree runes around perimeter (FROM talisman motif!)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x1 = 128 + Math.cos(a) * 58;
    const y1 = 128 + Math.sin(a) * 58;
    const x2 = 128 + Math.cos(a) * 88;
    const y2 = 128 + Math.sin(a) * 88;
    rnctx.beginPath();
    rnctx.moveTo(x1, y1);
    rnctx.lineTo(x2, y2);
    rnctx.stroke();
  }
  // Central geometric stick-figures & sun/crescent motifs
  rnctx.beginPath();
  rnctx.moveTo(128, 76);
  rnctx.lineTo(128, 180);
  rnctx.moveTo(86, 128);
  rnctx.lineTo(170, 128);
  rnctx.stroke();
  const bunkerRuneBoard = new THREE.CanvasTexture(runeCanvas);
  bunkerRuneBoard.colorSpace = THREE.SRGBColorSpace;
  bunkerRuneBoard.needsUpdate = true;

  // 18. Tan / Ochre-Brown Running-Bond Brick (Post Office Left Wall — Image 4!)
  const brickCanvas = createCanvas(256, 256);
  const brctx = brickCanvas.getContext('2d');
  brctx.fillStyle = '#8b7e6d'; // Mortar
  brctx.fillRect(0, 0, 256, 256);
  const brickTones = ['#9c7554', '#8e6849', '#a6805e', '#835f43', '#967150'];
  const bh = 16;
  const bw = 42;
  for (let row = 0; row < 16; row++) {
    const off = (row % 2) * (bw * 0.5);
    for (let x = -bw; x < 256 + bw; x += bw) {
      brctx.fillStyle = brickTones[Math.floor(rand() * brickTones.length)];
      brctx.fillRect(x + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
    }
  }
  const postOfficeBrick = configureTexture(new THREE.CanvasTexture(brickCanvas), 3, 2, true);

  // 19. Tattered Frayed American Flag with Alpha Cutouts (Post Office Flagpole — Image 4!)
  const flagCanvas = createCanvas(256, 144);
  const fctx = flagCanvas.getContext('2d');
  fctx.clearRect(0, 0, 256, 144);
  for (let s = 0; s < 13; s++) {
    const sy = (s / 13) * 144;
    const sh = 144 / 13 + 0.5;
    // Shredded uneven fly-end length (tattered wind-torn look!)
    const shredLen = 175 + Math.sin(s * 2.3) * 38 + rand() * 36;
    fctx.fillStyle = s % 2 === 0 ? '#8f2d26' : '#d6cbb8';
    fctx.fillRect(0, sy, shredLen, sh);
  }
  // Faded navy union canton + stars
  fctx.fillStyle = '#253346';
  fctx.fillRect(0, 0, 98, 78);
  fctx.fillStyle = 'rgba(225, 220, 205, 0.78)';
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 6; c++) {
      fctx.fillRect(10 + c * 15, 9 + r * 14, 4, 4);
    }
  }
  // Weathering grime wash
  fctx.fillStyle = 'rgba(55, 48, 38, 0.24)';
  fctx.fillRect(0, 0, 210, 144);
  const tatteredFlag = new THREE.CanvasTexture(flagCanvas);
  tatteredFlag.colorSpace = THREE.SRGBColorSpace;
  tatteredFlag.needsUpdate = true;

  // 20. Chain-link diamond wire mesh texture (Motel Pool Fence — Image 1!)
  const fenceCanvas = createCanvas(128, 128);
  const fnctx = fenceCanvas.getContext('2d');
  fnctx.clearRect(0, 0, 128, 128);
  fnctx.strokeStyle = 'rgba(165, 172, 170, 0.62)';
  fnctx.lineWidth = 2;
  for (let i = -128; i < 256; i += 16) {
    fnctx.beginPath();
    fnctx.moveTo(i, 0);
    fnctx.lineTo(i + 128, 128);
    fnctx.stroke();
    fnctx.beginPath();
    fnctx.moveTo(i + 128, 0);
    fnctx.lineTo(i, 128);
    fnctx.stroke();
  }
  const chainLink = configureTexture(new THREE.CanvasTexture(fenceCanvas), 8, 1, true);

  // 21. Sheriff Boyd's Pinned US Map Board (inside Post Office / Sheriff's Office!)
  const mapCanvas = createCanvas(256, 160);
  const mpctx = mapCanvas.getContext('2d');
  mpctx.fillStyle = '#ded6c1';
  mpctx.fillRect(0, 0, 256, 160);
  mpctx.strokeStyle = '#5c4b3a';
  mpctx.lineWidth = 8;
  mpctx.strokeRect(4, 4, 248, 152);
  // Stylized continental landmass + state grid lines
  mpctx.fillStyle = '#b9be9f';
  mpctx.beginPath();
  mpctx.moveTo(32, 36);
  mpctx.lineTo(212, 38);
  mpctx.lineTo(224, 96);
  mpctx.lineTo(188, 128);
  mpctx.lineTo(118, 124);
  mpctx.lineTo(44, 112);
  mpctx.closePath();
  mpctx.fill();
  mpctx.strokeStyle = 'rgba(70,72,62,0.4)';
  mpctx.lineWidth = 1;
  for (let gx = 55; gx < 210; gx += 24) {
    mpctx.beginPath();
    mpctx.moveTo(gx, 38);
    mpctx.lineTo(gx, 122);
    mpctx.stroke();
  }
  // Red & yellow traveler origin push-pins across the map!
  for (let p = 0; p < 28; p++) {
    mpctx.fillStyle = p % 3 === 0 ? '#d4b259' : '#c9342b';
    mpctx.beginPath();
    mpctx.arc(46 + rand() * 162, 46 + rand() * 72, 3.2, 0, Math.PI * 2);
    mpctx.fill();
  }
  const sheriffMap = new THREE.CanvasTexture(mapCanvas);
  sheriffMap.colorSpace = THREE.SRGBColorSpace;
  sheriffMap.needsUpdate = true;

  return {
    terrainDetail,
    highwayAsphalt,
    townAsphalt,
    gravelRoad,
    clapboard,
    roofShingles,
    poolTile,
    dinerTealRibbed,
    dinerCheckerFloor,
    dinerGreenFloor,
    quiltedSteel,
    melsFridgeSign,
    venetianBlinds,
    motelMainSign,
    motelVacancySign,
    motelPoolSign,
    churchFieldstone,
    cellarWall,
    bunkerRuneBoard,
    postOfficeBrick,
    tatteredFlag,
    chainLink,
    sheriffMap,
    dinerSign: makeSignTexture('DINER', 'OPEN 24 HOURS', '#23282b', '#f2cf78', '#d45a44'),
    motelSign: makeSignTexture('MOTEL', 'VACANCY · POOL', '#28363a', '#f6e1a6', '#e06745'),
    postOfficeSign: makeSignTexture('POST OFFICE', 'SHERIFF STATION', '#3b2c25', '#efe6d2', '#c8a661'),
    barSign: makeSignTexture('GAS · BAR', 'BEAVER VALLEY', '#262925', '#e4d8b4', '#b86843'),
  };
}
