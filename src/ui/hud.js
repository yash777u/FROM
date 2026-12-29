import * as THREE from 'three';
import { LANDMARKS, ROADS, CLEARING_ZONES } from '../data/townLayout.js';
import { getLandmarkBaseHeight } from '../world/terrain.js';

const MAP_EXTENT = 240; // Shows [-240..+240]m on minimap & blueprint

function worldToCanvas(x, z, size) {
  const u = (x + MAP_EXTENT) / (MAP_EXTENT * 2);
  const v = (z + MAP_EXTENT) / (MAP_EXTENT * 2);
  return [u * size, v * size];
}

/**
 * Pre-renders the static FROM Town vector base map ONCE to an offscreen canvas
 * so per-frame HUD updates only do 1 fast drawImage blit + 1 player marker (50x faster on mobile!).
 */
function createStaticMapLayer(size, detailed = false) {
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');

  // Forest dark background
  ctx.fillStyle = '#18211b';
  ctx.fillRect(0, 0, size, size);

  if (detailed) {
    ctx.strokeStyle = 'rgba(212, 178, 89, 0.08)';
    ctx.lineWidth = 1;
    const step = size / 12;
    for (let i = 1; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();
    }
  }

  // Open Town Clearings
  ctx.fillStyle = '#33402e';
  for (const c of CLEARING_ZONES) {
    const [cx, cy] = worldToCanvas(c.x, c.z, size);
    const rx = (c.rx / (MAP_EXTENT * 2)) * size;
    const ry = (c.rz / (MAP_EXTENT * 2)) * size;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Road Splines
  for (const road of ROADS) {
    ctx.beginPath();
    road.points.forEach(([x, z], idx) => {
      const [px, py] = worldToCanvas(x, z, size);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (road.type === 'highway') {
      ctx.strokeStyle = '#9aa09a';
      ctx.lineWidth = detailed ? 5.5 : 2.6;
    } else if (road.type === 'asphalt') {
      ctx.strokeStyle = '#8b918c';
      ctx.lineWidth = detailed ? 4.4 : 2.1;
    } else if (road.type === 'gravel') {
      ctx.strokeStyle = '#8d8169';
      ctx.lineWidth = detailed ? 3.2 : 1.5;
    } else {
      ctx.strokeStyle = 'rgba(145, 134, 108, 0.65)';
      ctx.lineWidth = detailed ? 2.0 : 1.0;
    }
    ctx.stroke();
  }

  // Landmark Footprints & Labels
  for (const lm of LANDMARKS) {
    const [px, py] = worldToCanvas(lm.x, lm.z, size);
    const w = Math.max(detailed ? 7 : 3, (lm.width / (MAP_EXTENT * 2)) * size);
    const d = Math.max(detailed ? 6 : 3, (lm.depth / (MAP_EXTENT * 2)) * size);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-(lm.rotY || 0));
    if (lm.kind === 'motel_pool') {
      ctx.fillStyle = '#4f9aa6';
    } else if (lm.category === 'Mystery') {
      ctx.fillStyle = '#d9694f';
    } else if (lm.id === 'colony_house' || lm.id === 'diner' || lm.id === 'post_office') {
      ctx.fillStyle = '#d4b259';
    } else {
      ctx.fillStyle = '#b95848';
    }
    ctx.fillRect(-w * 0.5, -d * 0.5, w, d);
    ctx.restore();

    if (detailed) {
      ctx.font = '600 10px Inter, sans-serif';
      ctx.fillStyle = '#efeadd';
      ctx.textAlign = 'center';
      ctx.fillText(lm.name.split(' (')[0], px, py - d * 0.5 - 5);
    }
  }

  ctx.fillStyle = 'rgba(240, 207, 120, 0.85)';
  ctx.font = `700 ${detailed ? 13 : 10}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('N ▲', 8, detailed ? 20 : 14);

  return off;
}

function drawTownMapFromCache(ctx, cacheCanvas, size, playerPos, headingDeg, detailed = false, storyTarget = null) {
  ctx.drawImage(cacheCanvas, 0, 0);

  if (storyTarget && Number.isFinite(storyTarget.x) && Number.isFinite(storyTarget.z)) {
    const [tx, ty] = worldToCanvas(storyTarget.x, storyTarget.z, size);
    const r = detailed ? 6.5 : 4.2;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.fillStyle = '#ffd56b';
    ctx.strokeStyle = '#120d05';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.35);
    ctx.lineTo(r * 1.15, 0);
    ctx.lineTo(0, r * 1.35);
    ctx.lineTo(-r * 1.15, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (detailed && storyTarget.label) {
      ctx.font = '700 10px Inter, sans-serif';
      ctx.fillStyle = '#ffe596';
      ctx.textAlign = 'center';
      ctx.fillText(`◆ ${storyTarget.label}`, 0, -r * 1.6);
    }
    ctx.restore();
  }

  const [plx, ply] = worldToCanvas(playerPos.x, playerPos.z, size);
  const rad = ((headingDeg - 90) * Math.PI) / 180;

  ctx.save();
  ctx.translate(plx, ply);
  ctx.rotate(rad);
  ctx.fillStyle = 'rgba(240, 207, 120, 0.25)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, detailed ? 26 : 16, -0.45, 0.45);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f0cf78';
  ctx.beginPath();
  ctx.arc(0, 0, detailed ? 5 : 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#090d0c';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export async function toggleFullscreenMode() {
  const doc = document;
  const el = doc.documentElement;
  const isFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);

  if (!isFs) {
    if (el.requestFullscreen) {
      await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    } else {
      // iOS iPhone Safari fallback: toggle clean immersive viewport mode
      doc.body.classList.toggle('ios-immersive');
      window.scrollTo(0, 1);
    }
    // Attempt optional landscape lock on mobile fullscreen if browser permits
    try {
      await screen.orientation?.lock?.('landscape');
    } catch (_) {
      // Portrait / unlocked still works seamlessly
    }
  } else {
    if (doc.exitFullscreen) {
      await doc.exitFullscreen().catch(() => {});
    } else if (doc.webkitExitFullscreen) {
      doc.webkitExitFullscreen();
    }
    doc.body.classList.remove('ios-immersive');
  }
  window.dispatchEvent(new Event('resize'));
}

export class TownHUD {
  constructor({
    controller,
    atmosphere,
    soundscape,
    talismans = null,
    monsters = null,
    npcs = null,
    story = null,
    introCutscene = null,
    initialVisualSettings = null,
    onVisualSettingsChange = null,
    onQualityChange,
  }) {
    this.controller = controller;
    this.atmosphere = atmosphere;
    this.soundscape = soundscape;
    this.talismans = talismans;
    this.monsters = monsters;
    this.npcs = npcs;
    this.story = story;
    this.introCutscene = introCutscene;
    this.onQualityChange = onQualityChange;
    this.onVisualSettingsChange = onVisualSettingsChange;
    this.visualSettings = {
      colorGrade: 'netflix',
      shading: 'medium',
      hdResources: true,
      bloom: true,
      grain: true,
      ...(initialVisualSettings || {}),
    };

    this.hudTop = document.getElementById('hud-top');
    this.hudToolbar = document.getElementById('hud-toolbar');
    this.zoneNameEl = document.getElementById('zone-name');
    this.zoneCoordsEl = document.getElementById('zone-coords');
    this.compassEl = document.getElementById('compass-strip');
    this.fpsEl = document.getElementById('fps-chip');
    this.clockChipEl = document.getElementById('clock-chip');
    this.mobileClockChipEl = document.getElementById('mobile-clock-chip');
    this.objectiveChapterEl = document.getElementById('objective-chapter');
    this.objectiveEl = document.getElementById('objective-text');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');
    this.fullmapCanvas = document.getElementById('fullmap-canvas');
    this.fullmapCtx = this.fullmapCanvas.getContext('2d');
    this.mapModal = document.getElementById('map-modal');
    this.settingsModal = document.getElementById('settings-modal');
    this.rulesModal = document.getElementById('rules-modal');
    this.mobileMenuDrawer = document.getElementById('mobile-menu-drawer');
    this.pinsLayer = document.getElementById('pins-layer');
    this.settingsOpen = false;
    this.rulesOpen = false;
    this.mobileMenuOpen = false;
    const isTouch =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920;
    this.isMobile = isTouch;
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('is-mobile', isTouch);
    }
    this.devMode = false;
    this.showDevBar = false;
    this.showFps = false;
    this._lastClockMode = null;

    // Clean Player Mode default: all developer overlays, toolbar & 3D pins OFF until Developer Mode is toggled ON
    this.showPins = false;
    this._hintTimer = 0;
    this._hintDismissed = false;
    this.mapOpen = false;
    this.qualityIndex = 0; // 0: HD Auto, 1: Ultra, 2: Turbo FPS
    this.qualityLabels = ['HD Auto', 'Ultra', 'Turbo FPS'];

    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.hudThrottle = 0;
    this._lastText = {
      zone: '',
      coords: '',
      clock: '',
      mobClock: '',
      clockColor: '',
      chapter: '',
      objective: '',
      compass: '',
    };

    // Pre-cache static base maps once!
    this.minimapCache = createStaticMapLayer(this.minimapCanvas.width, false);
    this.fullmapCache = createStaticMapLayer(this.fullmapCanvas.width, true);

    // Pre-create floating 3D landmark pin elements
    this.pinItems = LANDMARKS.map((lm) => {
      const el = document.createElement('div');
      el.className = 'world-pin';
      el.innerHTML = `${lm.name.split(' (')[0]}<span class="pin-dist"></span>`;
      this.pinsLayer.appendChild(el);
      return {
        lm,
        el,
        distEl: el.querySelector('.pin-dist'),
        worldPos: new THREE.Vector3(lm.x, getLandmarkBaseHeight(lm.id) + 11.5, lm.z),
      };
    });

    this._projVec = new THREE.Vector3();
    this.pinsLayer.style.display = this.showPins ? 'block' : 'none';
    this._bindUI();
    this._populateLandmarkList();
  }

  show() {
    this.hudTop.classList.remove('hud-hidden');
    this.hudToolbar.classList.remove('hud-hidden');
  }

  toggleMap(force) {
    this.mapOpen = typeof force === 'boolean' ? force : !this.mapOpen;
    this.mapModal.classList.toggle('modal-hidden', !this.mapOpen);
    this.controller.setModalOpen(
      this.mapOpen || this.settingsOpen || this.rulesOpen || this.mobileMenuOpen || Boolean(this.story?.hasOpenModal?.())
    );
    if (this.mapOpen) {
      drawTownMapFromCache(
        this.fullmapCtx,
        this.fullmapCache,
        this.fullmapCanvas.width,
        this.controller.pos,
        this.controller.getHeadingDegrees(),
        true,
        this.story?.getMapTarget?.() || null
      );
    }
  }

  _bindUI() {
    // Camera mode buttons
    document.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.controller.setMode(btn.dataset.cam);
      });
    });

    this.controller.onModeChange = (mode) => {
      document.querySelectorAll('[data-cam]').forEach((b) => {
        b.classList.toggle('active', b.dataset.cam === mode);
      });
    };

    // Time-of-day buttons
    document.querySelectorAll('[data-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.time;
        this.atmosphere.setTimeMode(mode);
        document.querySelectorAll('[data-time]').forEach((b) => {
          b.classList.toggle('active', b.dataset.time === mode);
        });
        // Auto-assist flashlight when entering Night mode
        if (mode === 'night' && !this.controller.flashlightOn) {
          this.controller.toggleFlashlight(true);
        }
      });
    });

    // 1st / 3rd Person View toggle (Desktop toolbar + Mobile drawer)
    const viewBtn = document.getElementById('btn-view');
    const touchViewBtn = document.getElementById('touch-view');
    const mobViewBtn = document.getElementById('mob-toggle-view');
    const syncViewButtons = (persp) => {
      const isThird = persp === 'third';
      if (viewBtn) {
        viewBtn.textContent = isThird ? '3rd View' : '1st View';
        viewBtn.classList.toggle('active', isThird);
      }
      if (touchViewBtn) {
        touchViewBtn.textContent = isThird ? '3RD' : '1ST';
        touchViewBtn.classList.toggle('active', isThird);
      }
      if (mobViewBtn) {
        mobViewBtn.textContent = isThird ? '👁 3rd View' : '👁 1st View';
        mobViewBtn.classList.toggle('active', isThird);
      }
    };
    viewBtn?.addEventListener('click', () => this.controller.togglePerspective());
    mobViewBtn?.addEventListener('click', () => {
      this.controller.togglePerspective();
      toggleMobileMenu(false);
    });
    if (touchViewBtn) {
      let lastViewTouch = 0;
      touchViewBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastViewTouch = performance.now();
          this.controller.togglePerspective();
        },
        { passive: false }
      );
      touchViewBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastViewTouch < 450) return;
        this.controller.togglePerspective();
      });
    }
    this.controller.onPerspectiveChange = syncViewButtons;
    syncViewButtons(this.controller.viewPerspective);

    // Flashlight button
    const lightBtn = document.getElementById('btn-flashlight');
    lightBtn.addEventListener('click', () => this.controller.toggleFlashlight());
    this.controller.onFlashlightChange = (on) => {
      lightBtn.classList.toggle('active', on);
      document.getElementById('touch-light')?.classList.toggle('active', on);
      document.getElementById('veh-btn-lights')?.classList.toggle('active', on);
    };

    // Floating 3D Landmark Pins toggle
    const pinsBtn = document.getElementById('btn-labels');
    pinsBtn.classList.toggle('active', this.showPins);
    pinsBtn.addEventListener('click', () => {
      this.showPins = !this.showPins;
      pinsBtn.classList.toggle('active', this.showPins);
      this.pinsLayer.style.display = this.showPins ? 'block' : 'none';
    });

    // Fullscreen buttons (Top HUD pill + Bottom Toolbar button + Mobile Menu)
    const fsTopBtn = document.getElementById('btn-fullscreen-top');
    const fsToolBtn = document.getElementById('btn-fullscreen');
    const mobFsBtn = document.getElementById('mob-toggle-fs');
    const syncFsButtons = () => {
      const active = Boolean(
        document.fullscreenElement ||
          document.webkitFullscreenElement ||
          document.body.classList.contains('ios-immersive')
      );
      if (fsTopBtn) {
        fsTopBtn.textContent = active ? '⛶ EXIT FULL' : '⛶ FULLSCREEN';
        fsTopBtn.classList.toggle('active', active);
      }
      if (fsToolBtn) {
        fsToolBtn.textContent = active ? '⛶ Exit' : '⛶ Full';
        fsToolBtn.classList.toggle('active', active);
      }
      if (mobFsBtn) {
        mobFsBtn.textContent = active ? '⛶ Exit Fullscreen' : '⛶ Fullscreen';
        mobFsBtn.classList.toggle('active', active);
      }
    };
    fsTopBtn?.addEventListener('click', async () => {
      await toggleFullscreenMode();
      syncFsButtons();
    });
    fsToolBtn?.addEventListener('click', async () => {
      await toggleFullscreenMode();
      syncFsButtons();
    });
    mobFsBtn?.addEventListener('click', async () => {
      await toggleFullscreenMode();
      syncFsButtons();
      toggleMobileMenu(false);
    });
    document.addEventListener('fullscreenchange', syncFsButtons);
    document.addEventListener('webkitfullscreenchange', syncFsButtons);

    // Quality toggle
    const qualBtn = document.getElementById('btn-quality');
    qualBtn.addEventListener('click', () => {
      this.qualityIndex = (this.qualityIndex + 1) % this.qualityLabels.length;
      qualBtn.textContent = this.qualityLabels[this.qualityIndex];
      if (this.onQualityChange) {
        const mode = this.qualityIndex === 0 ? 'auto' : this.qualityIndex === 1 ? 'high' : 'low';
        this.onQualityChange(mode);
      }
    });

    // Ambient Audio button
    const audioBtn = document.getElementById('btn-audio');
    const setSfxBtn = document.getElementById('set-sfx-btn');
    const syncSfx = (on) => {
      if (audioBtn) {
        audioBtn.textContent = on ? 'Sound: On' : 'Sound: Off';
        audioBtn.classList.toggle('active', on);
      }
      if (setSfxBtn) {
        setSfxBtn.textContent = on ? 'SFX: On' : 'SFX: Off';
        setSfxBtn.classList.toggle('active', on);
      }
    };
    audioBtn?.addEventListener('click', () => syncSfx(this.soundscape.toggle()));
    setSfxBtn?.addEventListener('click', () => syncSfx(this.soundscape.toggle()));

    // Settings & Developer Settings Modal
    const renderDevTalismans = () => {
      const listEl = document.getElementById('dev-talisman-list');
      if (!listEl || !this.talismans) return;
      const items = this.talismans.getDevLocations();
      listEl.innerHTML = '';
      for (const item of items) {
        const row = document.createElement('div');
        row.className = 'dev-tal-item';
        row.innerHTML = `
          <div class="dev-tal-meta">
            <span>❖ ${item.label}</span>
            <span class="dev-tal-coords">X ${item.x} · Z ${item.z} · ${item.status}</span>
          </div>
        `;
        const goBtn = document.createElement('button');
        goBtn.className = 'tool-btn';
        goBtn.type = 'button';
        goBtn.textContent = 'Go';
        goBtn.addEventListener('click', () => {
          this.controller.teleportTo(item.x, item.z + 2.2, 0);
          toggleSettings(false);
        });
        row.appendChild(goBtn);
        listEl.appendChild(row);
      }
    };
    const renderDevCharacters = () => {
      const charListEl = document.getElementById('dev-character-list');
      if (!charListEl) return;
      const roster = [
        ...(this.npcs?.getDevRoster?.() || []),
        ...(this.monsters?.getDevRoster?.() || []),
      ];
      charListEl.innerHTML = '';
      for (const ch of roster) {
        const row = document.createElement('div');
        row.className = 'dev-tal-item';
        const badgeColor = ch.kind === 'Monster' ? '#ff6f61' : '#7ae6a0';
        row.innerHTML = `
          <div class="dev-tal-meta">
            <span><span style="color:${badgeColor};margin-right:4px;">●</span>${ch.name} <small style="opacity:0.65;">(${ch.role})</small></span>
            <span class="dev-tal-coords">X ${Math.round(ch.x)} · Z ${Math.round(ch.z)} · ${ch.status}</span>
          </div>
        `;
        const goBtn = document.createElement('button');
        goBtn.className = 'tool-btn';
        goBtn.type = 'button';
        goBtn.textContent = 'Go';
        goBtn.addEventListener('click', () => {
          this.controller.teleportTo(ch.x, ch.z + 3.2, 0);
          toggleSettings(false);
        });
        row.appendChild(goBtn);
        charListEl.appendChild(row);
      }
    };

    const syncModalState = () => {
      this.controller.setModalOpen(
        this.settingsOpen ||
          this.mapOpen ||
          this.rulesOpen ||
          this.mobileMenuOpen ||
          Boolean(this.story?.hasOpenModal?.())
      );
    };

    const toggleMobileMenu = (force) => {
      this.mobileMenuOpen = typeof force === 'boolean' ? force : !this.mobileMenuOpen;
      this.mobileMenuDrawer?.classList.toggle('modal-hidden', !this.mobileMenuOpen);
      syncModalState();
    };
    document.getElementById('btn-mobile-menu')?.addEventListener('click', () => toggleMobileMenu(true));
    document.getElementById('close-mobile-menu-btn')?.addEventListener('click', () => toggleMobileMenu(false));
    document.getElementById('mobile-menu-backdrop')?.addEventListener('click', () => toggleMobileMenu(false));
    document.getElementById('mob-open-map')?.addEventListener('click', () => {
      toggleMobileMenu(false);
      this.toggleMap(true);
    });
    document.getElementById('mob-open-rules')?.addEventListener('click', () => {
      toggleMobileMenu(false);
      toggleRules(true);
    });
    document.getElementById('mob-open-settings')?.addEventListener('click', () => {
      toggleMobileMenu(false);
      toggleSettings(true);
    });

    const bindMobilePanelToggle = (btnId, bodyClass) => {
      const btn = document.getElementById(btnId);
      if (!btn) return;
      const sync = () => {
        const on = document.body.classList.contains(bodyClass);
        btn.textContent = on ? 'On' : 'Off';
        btn.classList.toggle('active', on);
      };
      sync();
      btn.addEventListener('click', () => {
        document.body.classList.toggle(bodyClass);
        sync();
      });
    };
    bindMobilePanelToggle('mob-opt-minimap', 'mob-show-minimap');
    bindMobilePanelToggle('mob-opt-info', 'mob-show-info');
    bindMobilePanelToggle('mob-opt-weapons', 'mob-show-weapons');
    bindMobilePanelToggle('mob-opt-toolbar', 'mob-show-toolbar');

    window.addEventListener('resize', () => {
      const mobileNow =
        'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920;
      this.isMobile = mobileNow;
      document.body.classList.toggle('is-mobile', mobileNow);
    });

    const toggleSettings = (force) => {
      this.settingsOpen = typeof force === 'boolean' ? force : !this.settingsOpen;
      this.settingsModal?.classList.toggle('modal-hidden', !this.settingsOpen);
      syncModalState();
      if (this.settingsOpen) {
        renderDevTalismans();
        renderDevCharacters();
      }
    };
    document.getElementById('btn-settings')?.addEventListener('click', () => toggleSettings(true));
    document.getElementById('close-settings-btn')?.addEventListener('click', () => toggleSettings(false));
    document.getElementById('settings-backdrop')?.addEventListener('click', () => toggleSettings(false));

    // Story & Journal / Rules Modal (with 3 tabs, Chapter Roadmap, Discovered Clues & Reset)
    const renderRulesProgress = () => {
      const list = document.getElementById('rules-progress-list');
      if (list) {
        const clk = this.atmosphere?.getClockState?.();
        const talCount = this.talismans?.carriedCount ?? 0;
        const slain = this.monsters?.killedCount ?? 0;
        const items = [
          { label: `Survive Past Day 1 (Current: Day ${clk?.day ?? 1})`, done: (clk?.day ?? 1) >= 2 },
          { label: `Find & Carry a Talisman (${talCount} carried)`, done: talCount > 0 },
          { label: `Hunt Night Creatures (${slain} slain)`, done: slain > 0 },
        ];
        list.innerHTML = items
          .map(
            (it) =>
              `<div class="rules-prog-item${it.done ? ' done' : ''}"><span>${it.label}</span><span>${
                it.done ? '✓' : '○'
              }</span></div>`
          )
          .join('');
      }

      const data = this.story?.getJournalData?.();
      if (!data) return;

      const factionPill = document.getElementById('story-faction-pill');
      if (factionPill) {
        factionPill.textContent =
          data.faction === 'colony'
            ? 'Sanctuary: Colony House'
            : data.faction === 'town'
            ? 'Sanctuary: Town (Boyd)'
            : 'Sanctuary: Unchosen';
      }

      const activeSummaryEl = document.getElementById('story-active-summary');
      const activeCh = data.chapters.find((c) => c.active);
      if (activeSummaryEl) {
        activeSummaryEl.textContent = data.actIICarryOn
          ? 'Act I Complete! Carry on surviving endless nights, fortifying shelters, and hunting Night Creatures.'
          : activeCh?.summary || '';
      }

      const chapList = document.getElementById('story-chapter-list');
      if (chapList) {
        chapList.innerHTML = data.chapters
          .map(
            (c) =>
              `<div class="story-chapter-item${c.done ? ' done' : c.active ? ' active' : ''}">
                <div class="story-ch-head">
                  <span><strong>${c.code}</strong> · ${c.title}</span>
                  <span>${c.done ? '✓ Done' : c.active ? '▶ Active' : 'Locked'}</span>
                </div>
                <div class="story-ch-desc">${c.done || c.active ? c.summary : 'Complete earlier chapters to unlock.'}</div>
              </div>`
          )
          .join('');
      }

      const act2List = document.getElementById('story-act2-list');
      if (act2List) {
        act2List.innerHTML = data.act2Contracts
          .map(
            (it) =>
              `<div class="rules-prog-item${it.done ? ' done' : ''}"><span>${it.label}</span><span>${
                it.done ? '✓' : '○'
              }</span></div>`
          )
          .join('');
      }

      const journalList = document.getElementById('story-journal-list');
      if (journalList) {
        journalList.innerHTML = data.journal.length
          ? data.journal
              .map(
                (j) =>
                  `<div class="story-journal-card">
                    <div class="story-j-tag">${j.tag}</div>
                    <div class="story-j-title">${j.title}</div>
                    <div class="story-j-text">${j.text}</div>
                  </div>`
              )
              .join('')
          : '<p class="rules-p">No clues recorded yet. Talk to Sheriff Boyd and investigate the town to fill your journal.</p>';
      }
    };

    const setStoryTab = (tabName) => {
      document.querySelectorAll('[data-story-tab]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.storyTab === tabName);
      });
      document.getElementById('story-pane-story')?.classList.toggle('hidden', tabName !== 'story');
      document.getElementById('story-pane-journal')?.classList.toggle('hidden', tabName !== 'journal');
      document.getElementById('story-pane-rules')?.classList.toggle('hidden', tabName !== 'rules');
    };
    document.querySelectorAll('[data-story-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setStoryTab(btn.dataset.storyTab));
    });
    document.getElementById('btn-reset-story')?.addEventListener('click', () => {
      this.story?.resetCampaign?.();
      renderRulesProgress();
      setStoryTab('story');
    });

    const toggleRules = (force) => {
      this.rulesOpen = typeof force === 'boolean' ? force : !this.rulesOpen;
      this.rulesModal?.classList.toggle('modal-hidden', !this.rulesOpen);
      syncModalState();
      if (this.rulesOpen) renderRulesProgress();
    };
    document.getElementById('btn-rules')?.addEventListener('click', () => toggleRules(true));
    document.getElementById('objective-card')?.addEventListener('click', () => toggleRules(true));
    document.getElementById('close-rules-btn')?.addEventListener('click', () => toggleRules(false));
    document.getElementById('rules-backdrop')?.addEventListener('click', () => toggleRules(false));
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyJ' && this.controller?.active && !this.controller.isDead && !this.controller.cutsceneActive && !this.mapOpen && !this.settingsOpen && !this.mobileMenuOpen && !this.story?.hasOpenModal?.()) {
        toggleRules();
      } else if (e.code === 'Escape') {
        if (this.story?.hasOpenModal?.()) {
          this.story.closeChoiceModal?.();
          this.story.closeEpilogueModal?.();
        }
        if (this.mobileMenuOpen) toggleMobileMenu(false);
        if (this.rulesOpen) toggleRules(false);
        if (this.settingsOpen) toggleSettings(false);
        if (this.mapOpen) this.toggleMap(false);
      }
    });

    // Replay Arrival Cutscene button
    document.getElementById('set-replay-intro-btn')?.addEventListener('click', () => {
      toggleSettings(false);
      this.introCutscene?.start();
    });

    // Fixed Automatic Day/Night Cycle toggle
    const cycleBtn = document.getElementById('set-cycle-btn');
    cycleBtn?.addEventListener('click', () => {
      if (!this.atmosphere?.setAutoCycle) return;
      const next = !this.atmosphere.isAutoCycle();
      this.atmosphere.setAutoCycle(next);
      cycleBtn.textContent = next ? 'Auto Cycle' : 'Paused';
      cycleBtn.classList.toggle('active', next);
    });

    // FROM Theme Music toggle & live volume sliders
    const musicBtn = document.getElementById('set-music-btn');
    const syncMusic = (on) => {
      if (musicBtn) {
        musicBtn.textContent = on ? 'Music: On' : 'Music: Off';
        musicBtn.classList.toggle('active', on);
      }
    };
    const musicVolEl = document.getElementById('set-music-vol');
    const musicVolVal = document.getElementById('set-music-vol-val');
    if (musicVolEl && this.soundscape) {
      const initPct = Math.round((this.soundscape.musicVolume ?? 0.45) * 100);
      musicVolEl.value = String(initPct);
      if (musicVolVal) musicVolVal.textContent = `${initPct}%`;
      musicVolEl.addEventListener('input', () => {
        const pct = Number(musicVolEl.value);
        this.soundscape.setMusicVolume(pct / 100);
        if (musicVolVal) musicVolVal.textContent = `${pct}%`;
      });
    }
    const sfxVolEl = document.getElementById('set-sfx-vol');
    const sfxVolVal = document.getElementById('set-sfx-vol-val');
    if (sfxVolEl && this.soundscape) {
      const initPct = Math.round((this.soundscape.sfxVolume ?? 0.65) * 100);
      sfxVolEl.value = String(initPct);
      if (sfxVolVal) sfxVolVal.textContent = `${initPct}%`;
      sfxVolEl.addEventListener('input', () => {
        const pct = Number(sfxVolEl.value);
        this.soundscape.setSfxVolume(pct / 100);
        if (sfxVolVal) sfxVolVal.textContent = `${pct}%`;
      });
    }
    musicBtn?.addEventListener('click', () => syncMusic(this.soundscape.toggleMusic()));

    // Perspective toggle inside Settings
    const setPerspBtn = document.getElementById('set-persp-btn');
    const prevPerspCb = this.controller.onPerspectiveChange;
    this.controller.onPerspectiveChange = (p) => {
      prevPerspCb?.(p);
      if (setPerspBtn) {
        setPerspBtn.textContent = p === 'third' ? '3rd Person' : '1st Person';
        setPerspBtn.classList.toggle('active', p === 'third');
      }
    };
    setPerspBtn?.addEventListener('click', () => this.controller.togglePerspective());

    // Visuals, Colour Grading, Shading & HD/SD Resource Settings
    const syncVisualChips = () => {
      const vs = this.visualSettings;
      document.querySelectorAll('[data-grade]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.grade === vs.colorGrade);
      });
      document.querySelectorAll('[data-shading]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.shading === vs.shading);
      });
      document.querySelectorAll('[data-resources]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.resources === (vs.hdResources ? 'hd' : 'sd'));
      });
      const bloomBtn = document.getElementById('set-bloom-btn');
      if (bloomBtn) {
        bloomBtn.textContent = vs.bloom ? 'On' : 'Off';
        bloomBtn.classList.toggle('active', vs.bloom);
      }
      const grainBtn = document.getElementById('set-grain-btn');
      if (grainBtn) {
        grainBtn.textContent = vs.grain ? 'On' : 'Off';
        grainBtn.classList.toggle('active', vs.grain);
      }
    };
    const updateVisual = (patch) => {
      this.visualSettings = { ...this.visualSettings, ...patch };
      syncVisualChips();
      this.onVisualSettingsChange?.(this.visualSettings);
    };
    document.querySelectorAll('[data-grade]').forEach((btn) => {
      btn.addEventListener('click', () => updateVisual({ colorGrade: btn.dataset.grade }));
    });
    document.querySelectorAll('[data-shading]').forEach((btn) => {
      btn.addEventListener('click', () => updateVisual({ shading: btn.dataset.shading }));
    });
    document.querySelectorAll('[data-resources]').forEach((btn) => {
      btn.addEventListener('click', () => updateVisual({ hdResources: btn.dataset.resources === 'hd' }));
    });
    document.getElementById('set-bloom-btn')?.addEventListener('click', () => {
      updateVisual({ bloom: !this.visualSettings.bloom });
    });
    document.getElementById('set-grain-btn')?.addEventListener('click', () => {
      updateVisual({ grain: !this.visualSettings.grain });
    });
    syncVisualChips();

    // Clean single Developer Mode master switch (one button turns ALL dev tools & overlays ON/OFF)
    const devModeBtn = document.getElementById('set-devmode-btn');
    const devDrawer = document.getElementById('dev-settings-drawer');
    const devBarBtn = document.getElementById('set-devbar-btn');
    const fpsSetBtn = document.getElementById('set-fps-btn');
    const setPinsBtn = document.getElementById('set-pins-btn');

    const applyDevBarVisibility = () => {
      document.querySelectorAll('.dev-group').forEach((g) => g.classList.toggle('dev-hidden', !this.showDevBar));
      if (devBarBtn) {
        devBarBtn.textContent = this.showDevBar ? 'Visible' : 'Hidden';
        devBarBtn.classList.toggle('active', this.showDevBar);
      }
    };
    const applyFpsVisibility = () => {
      if (this.fpsEl) this.fpsEl.style.display = this.showFps ? '' : 'none';
      if (this.zoneCoordsEl) this.zoneCoordsEl.style.display = this.showFps ? '' : 'none';
      if (fpsSetBtn) {
        fpsSetBtn.textContent = this.showFps ? 'Visible' : 'Hidden';
        fpsSetBtn.classList.toggle('active', this.showFps);
      }
    };
    const syncPins = () => {
      if (this.pinsLayer) this.pinsLayer.style.display = this.showPins ? 'block' : 'none';
      if (pinsBtn) pinsBtn.classList.toggle('active', this.showPins);
      if (setPinsBtn) {
        setPinsBtn.textContent = this.showPins ? 'On' : 'Off';
        setPinsBtn.classList.toggle('active', this.showPins);
      }
    };

    this.setDeveloperMode = (on) => {
      this.devMode = Boolean(on);
      this.showDevBar = this.devMode;
      this.showFps = this.devMode;
      this.showPins = this.devMode;
      if (typeof document !== 'undefined') {
        document.body.classList.toggle('dev-mode-on', this.devMode);
      }
      devDrawer?.classList.toggle('hidden', !this.devMode);
      if (devModeBtn) {
        devModeBtn.textContent = this.devMode ? 'On' : 'Off';
        devModeBtn.classList.toggle('active', this.devMode);
      }
      applyDevBarVisibility();
      applyFpsVisibility();
      syncPins();

      if (!this.devMode && this.controller?.mode && this.controller.mode !== 'walk') {
        this.controller.setMode('walk');
      }
      if (this.devMode && this.settingsOpen) {
        renderDevTalismans();
        renderDevCharacters();
      }
    };

    devModeBtn?.addEventListener('click', () => this.setDeveloperMode(!this.devMode));
    this.setDeveloperMode(this.devMode);

    devBarBtn?.addEventListener('click', () => {
      this.showDevBar = !this.showDevBar;
      applyDevBarVisibility();
    });
    fpsSetBtn?.addEventListener('click', () => {
      this.showFps = !this.showFps;
      applyFpsVisibility();
    });
    setPinsBtn?.addEventListener('click', () => {
      pinsBtn?.click();
      syncPins();
    });
    const setQualBtn = document.getElementById('set-quality-btn');
    setQualBtn?.addEventListener('click', () => {
      qualBtn?.click();
      if (setQualBtn && qualBtn) setQualBtn.textContent = qualBtn.textContent;
    });

    // Auto-dismiss #desktop-hint after first input so screen stays uncluttered
    const dismissHint = () => {
      if (this._hintDismissed) return;
      this._hintDismissed = true;
      document.getElementById('desktop-hint')?.classList.add('hint-faded');
    };
    window.addEventListener('pointerdown', dismissHint, { once: true });
    window.addEventListener('keydown', dismissHint, { once: true });

    // Minimap & Modal triggers
    document.getElementById('minimap-btn').addEventListener('click', () => this.toggleMap(true));
    document.getElementById('close-map-btn').addEventListener('click', () => this.toggleMap(false));
    document.getElementById('map-backdrop').addEventListener('click', () => this.toggleMap(false));
    this.controller.onToggleMap = () => this.toggleMap();

    // Click anywhere on Full Blueprint Canvas to fast-travel to nearest landmark or exact spot
    this.fullmapCanvas.addEventListener('click', (e) => {
      const rect = this.fullmapCanvas.getBoundingClientRect();
      const u = (e.clientX - rect.left) / rect.width;
      const v = (e.clientY - rect.top) / rect.height;
      const wx = u * MAP_EXTENT * 2 - MAP_EXTENT;
      const wz = v * MAP_EXTENT * 2 - MAP_EXTENT;

      // Snap to landmark if clicked close to one
      let snapped = null;
      for (const lm of LANDMARKS) {
        if (Math.hypot(lm.x - wx, lm.z - wz) < 16) {
          snapped = lm;
          break;
        }
      }

      if (snapped && snapped.teleport) {
        const tp = snapped.teleport;
        const faceYaw = Math.atan2(-(snapped.x - tp.x), -(snapped.z - tp.z));
        this.controller.teleportTo(tp.x, tp.z, faceYaw);
      } else {
        this.controller.teleportTo(wx, wz, 0);
      }
      this.toggleMap(false);
    });
  }

  _populateLandmarkList() {
    const list = document.getElementById('landmark-list');
    for (const lm of LANDMARKS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'landmark-item';
      btn.innerHTML = `<span>${lm.name}</span><span class="lm-cat">${lm.category}</span>`;
      btn.addEventListener('click', () => {
        const tp = lm.teleport || { x: lm.x, z: lm.z + 12 };
        const faceYaw = Math.atan2(-(lm.x - tp.x), -(lm.z - tp.z));
        this.controller.teleportTo(tp.x, tp.z, faceYaw);
        this.toggleMap(false);
      });
      list.appendChild(btn);
    }
  }

  update(dt, camera) {
    if (!this._hintDismissed) {
      this._hintTimer += dt;
      if (this._hintTimer >= 6.0) {
        this._hintDismissed = true;
        document.getElementById('desktop-hint')?.classList.add('hint-faded');
      }
    }

    // FPS counter
    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      const fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsEl.textContent = `${fps} FPS`;
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    const pos = this.controller.mode === 'aerial' ? this.controller.aerialTarget : this.controller.pos;

    // Throttle DOM text & Canvas2D minimap blits to ~18 Hz (huge mobile CPU/GPU sync win!)
    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.055) {
      this.hudThrottle = 0;

      // Nearest landmark zone detection
      let nearest = null;
      let minD = Infinity;
      for (const lm of LANDMARKS) {
        const d = Math.hypot(pos.x - lm.x, pos.z - lm.z);
        if (d < minD) {
          minD = d;
          nearest = lm;
        }
      }

      let zoneText = 'Central Town Meadow';
      if (nearest && minD < 34) {
        zoneText = nearest.name;
      } else if (pos.z < -60) {
        zoneText = 'Fennerty Crescent · Colony Hill';
      } else if (pos.z > 32 && pos.z < 115 && Math.abs(pos.x) < 115) {
        zoneText = 'Burnett Drive · Main Street';
      } else if (Math.hypot(pos.x, pos.z) > 170) {
        zoneText = 'Surrounding Forest Rim';
      }
      if (zoneText !== this._lastText.zone) {
        this._lastText.zone = zoneText;
        this.zoneNameEl.textContent = zoneText;
      }

      const coordText = `X ${Math.round(pos.x)} · Y ${Math.round(camera.position.y)} · Z ${Math.round(pos.z)}`;
      if (coordText !== this._lastText.coords) {
        this._lastText.coords = coordText;
        this.zoneCoordsEl.textContent = coordText;
      }

      // Update Fixed Day/Night Survival Clock & Live Objective
      const clk = this.atmosphere?.getClockState?.();
      if (clk && this.clockChipEl) {
        const moonBadge = clk.isNight && clk.moonPhaseName
          ? ` · ${clk.moonIcon || '🌙'} ${clk.moonPhaseName.toUpperCase()}`
          : '';
        const clkText = `DAY ${clk.day} · ${clk.timeStr} · ${clk.phaseLabel}${moonBadge}`;
        const clkColor = clk.isNight ? '#ff8b7e' : clk.isDusk ? '#ffd07a' : '#f0cf78';
        if (clkText !== this._lastText.clock) {
          this._lastText.clock = clkText;
          this.clockChipEl.textContent = clkText;
        }
        if (clkColor !== this._lastText.clockColor) {
          this._lastText.clockColor = clkColor;
          this.clockChipEl.style.color = clkColor;
          if (this.mobileClockChipEl) this.mobileClockChipEl.style.color = clkColor;
        }
        if (this.mobileClockChipEl) {
          const mClkText = clk.isNight ? `D${clk.day} ${clk.timeStr} ${clk.moonIcon || ''}` : `D${clk.day} ${clk.timeStr}`;
          if (mClkText !== this._lastText.mobClock) {
            this._lastText.mobClock = mClkText;
            this.mobileClockChipEl.textContent = mClkText;
          }
        }
        if (clk.mode !== this._lastClockMode) {
          this._lastClockMode = clk.mode;
          document.querySelectorAll('[data-time]').forEach((b) => {
            b.classList.toggle('active', b.dataset.time === clk.mode);
          });
          if (clk.isNight && !this.controller.flashlightOn) {
            this.controller.toggleFlashlight(true);
          }
        }
      }
      if (this.objectiveEl) {
        const storyState = this.story?.getHUDState?.();
        if (this.objectiveChapterEl && storyState?.chapterLabel && storyState.chapterLabel !== this._lastText.chapter) {
          this._lastText.chapter = storyState.chapterLabel;
          this.objectiveChapterEl.textContent = storyState.chapterLabel;
        }
        const carrying = this.talismans?.carriedCount ?? 0;
        const indoors = this.controller._isIndoors?.(pos.x, pos.z);
        const inProtectedCar = !!this.controller.seatedVehicle?.vehicleGroup?.userData?.hasCarTalisman;
        let objText = '';
        if (clk?.isNight && !inProtectedCar && !indoors) {
          objText = `DANGER: Night Creatures are hunting! Get indoors or into a Talisman car!`;
        } else if (clk?.isDusk && !inProtectedCar && !indoors) {
          objText = `Dusk (${clk.timeStr}): Creatures awaken at 19:30 — head to shelter now!`;
        } else if (storyState?.objectiveText) {
          objText = storyState.objectiveText;
        } else if (clk?.isNight) {
          objText = inProtectedCar
            ? `Night ${clk.day}: Talisman protects your car — stay inside until 06:00 dawn.`
            : `Night ${clk.day}: Hold inside shelter until 06:00 dawn.`;
        } else if (carrying === 0) {
          objText = `Day ${clk?.day ?? 1}: Talk to Sheriff Boyd or townspeople, and find a Talisman before dusk.`;
        } else {
          objText = `Day ${clk?.day ?? 1}: Carrying ${carrying} Talisman${carrying > 1 ? 's' : ''}. Explore Town, Clinic, or Caves — shelter by 19:30!`;
        }
        if (objText !== this._lastText.objective) {
          this._lastText.objective = objText;
          this.objectiveEl.textContent = objText;
        }
      }

      const deg = this.controller.getHeadingDegrees();
      const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      const idx = Math.round(deg / 45) % 8;
      const prev = dirs[(idx + 7) % 8];
      const next = dirs[(idx + 1) % 8];
      const compText = `${prev} · · · ${dirs[idx]} ${String(Math.round(deg)).padStart(
        3,
        '0'
      )}° · · · ${next}`;
      if (compText !== this._lastText.compass) {
        this._lastText.compass = compText;
        this.compassEl.textContent = compText;
      }

      const storyTarget = this.story?.getMapTarget?.() || null;

      // Fast cached minimap blit
      drawTownMapFromCache(
        this.minimapCtx,
        this.minimapCache,
        this.minimapCanvas.width,
        pos,
        deg,
        false,
        storyTarget
      );
      if (this.mapOpen) {
        drawTownMapFromCache(
          this.fullmapCtx,
          this.fullmapCache,
          this.fullmapCanvas.width,
          pos,
          deg,
          true,
          storyTarget
        );
      }
    }

    // Update 3D floating landmark pins
    if (this.showPins) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const maxDist = this.controller.mode === 'walk' ? 165 : 440;

      for (let i = 0; i < this.pinItems.length; i++) {
        const item = this.pinItems[i];
        const dist = camera.position.distanceTo(item.worldPos);
        if (dist > maxDist || dist < 6) {
          item.el.style.display = 'none';
          continue;
        }
        this._projVec.copy(item.worldPos).project(camera);
        if (this._projVec.z > 1) {
          item.el.style.display = 'none';
          continue;
        }
        const sx = (this._projVec.x * 0.5 + 0.5) * w;
        const sy = (-this._projVec.y * 0.5 + 0.5) * h;
        if (sx < -40 || sx > w + 40 || sy < 40 || sy > h - 60) {
          item.el.style.display = 'none';
          continue;
        }
        item.el.style.display = 'block';
        item.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        item.el.style.opacity = Math.max(0.28, 1 - dist / maxDist).toFixed(2);
        item.distEl.textContent = `${Math.round(dist)}m`;
      }
    }
  }
}
