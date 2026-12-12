/**
 * TouchControls — Multi-touch Mobile & Tablet FPS Controller (CoD Mobile / PUBG Mobile style).
 * Independent pointer/touch tracking supports simultaneous:
 *  - Left virtual analog joystick (360° movement + auto-sprint past 82% outer ring)
 *  - Right-half swipe-to-aim camera rotation
 *  - Fire button supporting BOTH hold-to-auto-fire AND drag-to-aim while firing
 *  - ADS toggle, Jump, Crouch toggle, Reload, Skill [Q], Grenade [G], Medkit [H], Dynamic Interact [E]
 */

/**
 * Pure math helper converting drag offset (dx, dy) into clamped analog vector & sprint flag.
 */
export function computeJoystickVector(dx, dy, maxRadius = 54) {
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    return { x: 0, y: 0, knobX: 0, knobY: 0, magnitude: 0, sprint: false };
  }
  const clamped = Math.min(dist, maxRadius);
  const nx = dx / dist;
  const ny = dy / dist;
  const magnitude = clamped / maxRadius;
  return {
    x: Number((nx * magnitude).toFixed(3)),
    y: Number((ny * magnitude).toFixed(3)),
    knobX: nx * clamped,
    knobY: ny * clamped,
    magnitude: Number(magnitude.toFixed(3)),
    sprint: magnitude >= 0.82 && ny < -0.35,
  };
}

export function detectTouchCapability() {
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touchPoints = typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0;
  return Boolean(coarse || touchPoints || 'ontouchstart' in window);
}

export class TouchControls {
  constructor(engine) {
    this.engine = engine;
    this.root = document.getElementById('touch-controls-root');
    this.mounted = false;
    this.active = false;
    this.portraitDismissed = false;

    this._joyPointerId = null;
    this._joyOrigin = { x: 0, y: 0 };
    this._lookPointerId = null;
    this._lookLast = { x: 0, y: 0 };
    this._firePointerId = null;
    this._fireLast = { x: 0, y: 0 };
    this._maxRadius = 52;
  }

  shouldShow() {
    const mode = this.engine.saveManager.data.settings.touchControls || 'auto';
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    return detectTouchCapability();
  }

  syncVisibility(gameState) {
    const show = gameState === 'PLAYING' && this.shouldShow();
    this.active = show;
    if (!this.root) return;

    if (show && !this.mounted) {
      this._mount();
    }
    this.root.classList.toggle('hidden', !show);
    document.body.classList.toggle('touch-mode', this.shouldShow());

    if (!show) {
      this._resetPointers();
    } else {
      this._syncPortraitHint();
    }
  }

  _mount() {
    this.mounted = true;
    this.root.innerHTML = `
      <!-- Right-side full-area swipe pad for smooth FPS camera look -->
      <div id="touch-look-zone" class="touch-look-zone" aria-label="Xoay góc nhìn"></div>

      <!-- Subtle non-blocking orientation tip in narrow portrait mode -->
      <div id="touch-portrait-tip" class="touch-portrait-tip hidden">
        <span>Xoay ngang điện thoại để có tầm nhìn FPS rộng nhất</span>
        <button id="touch-portrait-close" type="button" aria-label="Đóng gợi ý">✕</button>
      </div>

      <!-- Left Thumb Virtual Analog Joystick + Secondary Fire -->
      <div class="touch-left-cluster">
        <button id="touch-fire-left" class="t-btn t-btn--fire-alt" type="button" aria-label="Bắn phụ">BẮN</button>
        <div id="touch-joystick" class="touch-joystick" aria-label="Di chuyển">
          <div class="touch-joy-ring">
            <span class="joy-sprint-label">SPRINT</span>
            <div id="touch-joy-knob" class="touch-joy-knob"></div>
          </div>
        </div>
      </div>

      <!-- Dynamic Contextual Interact Button (Terminals / Doors / Secret Caches / Loot) -->
      <button id="touch-interact-btn" class="touch-interact-btn hidden" type="button">
        <span class="t-key">E</span>
        <span id="touch-interact-text">TƯƠNG TÁC</span>
      </button>

      <!-- Right Thumb Ergonomic Action Cluster -->
      <div class="touch-right-cluster">
        <div class="touch-utility-row">
          <button id="touch-medkit-btn" class="t-btn t-btn--sm" type="button" aria-label="Medkit">
            <span>+</span><small id="t-med-qty">3</small>
          </button>
          <button id="touch-grenade-btn" class="t-btn t-btn--sm" type="button" aria-label="Lựu đạn">
            <span>◉</span><small id="t-gren-qty">4</small>
          </button>
          <button id="touch-skill-btn" class="t-btn t-btn--skill" type="button" aria-label="Kỹ năng Q">
            <span>Q</span><small id="t-skill-cd">OK</small>
          </button>
        </div>

        <div class="touch-combat-arc">
          <button id="touch-ads-btn" class="t-btn t-btn--med" type="button" aria-label="Ngắm ADS">ADS</button>
          <button id="touch-jump-btn" class="t-btn t-btn--med" type="button" aria-label="Nhảy">NHẢY</button>
          <button id="touch-crouch-btn" class="t-btn t-btn--med" type="button" aria-label="Ngồi">NGỒI</button>
          <button id="touch-reload-btn" class="t-btn t-btn--med" type="button" aria-label="Nạp đạn">NẠP</button>
        </div>

        <button id="touch-fire-btn" class="t-btn t-btn--fire" type="button" aria-label="Bắn vũ khí">
          <span class="fire-cross">⌖</span>
          <small>BẮN</small>
        </button>
      </div>
    `;

    this._bindTouchEvents();
    window.addEventListener('resize', () => this._syncPortraitHint());
  }

  _bindTouchEvents() {
    const joyEl = document.getElementById('touch-joystick');
    const knobEl = document.getElementById('touch-joy-knob');
    const lookEl = document.getElementById('touch-look-zone');
    const fireBtn = document.getElementById('touch-fire-btn');
    const fireLeft = document.getElementById('touch-fire-left');

    const safeCapture = (el, pid) => {
      try {
        el.setPointerCapture?.(pid);
      } catch {
        // Ignore when browser disallows pointer capture for synthetic/WebKit touch events
      }
    };

    // 1. Virtual Analog Joystick (Pointer Events handle multi-touch cleanly across iOS & Android)
    const updateJoy = (clientX, clientY) => {
      const vec = computeJoystickVector(clientX - this._joyOrigin.x, clientY - this._joyOrigin.y, this._maxRadius);
      knobEl.style.transform = `translate3d(${vec.knobX}px, ${vec.knobY}px, 0)`;
      joyEl.classList.toggle('sprinting', vec.sprint);
      this.engine.player.setTouchMove(vec.x, vec.y, vec.sprint);
    };

    joyEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.engine.audio.unlock();
      if (this._joyPointerId !== null) return;
      this._joyPointerId = e.pointerId;
      safeCapture(joyEl, e.pointerId);
      const rect = joyEl.getBoundingClientRect();
      this._joyOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      joyEl.classList.add('active');
      updateJoy(e.clientX, e.clientY);
    });

    joyEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._joyPointerId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });

    const endJoy = (e) => {
      if (e.pointerId !== this._joyPointerId) return;
      this._joyPointerId = null;
      knobEl.style.transform = 'translate3d(0, 0, 0)';
      joyEl.classList.remove('active', 'sprinting');
      this.engine.player.setTouchMove(0, 0, false);
    };
    joyEl.addEventListener('pointerup', endJoy);
    joyEl.addEventListener('pointercancel', endJoy);

    // 2. Right-Half Swipe-to-Look Camera Pad
    lookEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.engine.audio.unlock();
      if (this._lookPointerId !== null) return;
      this._lookPointerId = e.pointerId;
      this._lookLast = { x: e.clientX, y: e.clientY };
      safeCapture(lookEl, e.pointerId);
    });

    lookEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._lookPointerId) return;
      e.preventDefault();
      const dx = e.clientX - this._lookLast.x;
      const dy = e.clientY - this._lookLast.y;
      this._lookLast = { x: e.clientX, y: e.clientY };
      this._applyTouchLook(dx, dy);
    });

    const endLook = (e) => {
      if (e.pointerId !== this._lookPointerId) return;
      this._lookPointerId = null;
    };
    lookEl.addEventListener('pointerup', endLook);
    lookEl.addEventListener('pointercancel', endLook);

    // 3. Primary FIRE Button (Hold to fire + drag thumb while firing to track moving enemies!)
    fireBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.engine.audio.unlock();
      this._firePointerId = e.pointerId;
      this._fireLast = { x: e.clientX, y: e.clientY };
      fireBtn.classList.add('pressed');
      this.engine.player.setTouchFire(true);
      safeCapture(fireBtn, e.pointerId);
    });

    fireBtn.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._firePointerId) return;
      e.preventDefault();
      const dx = e.clientX - this._fireLast.x;
      const dy = e.clientY - this._fireLast.y;
      this._fireLast = { x: e.clientX, y: e.clientY };
      this._applyTouchLook(dx, dy);
    });

    const endFire = (e) => {
      if (e.pointerId !== this._firePointerId) return;
      this._firePointerId = null;
      fireBtn.classList.remove('pressed');
      this.engine.player.setTouchFire(false);
    };
    fireBtn.addEventListener('pointerup', endFire);
    fireBtn.addEventListener('pointercancel', endFire);

    // Secondary Left-Thumb Fire Button
    fireLeft.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.engine.audio.unlock();
      fireLeft.classList.add('pressed');
      this.engine.player.setTouchFire(true);
    });
    const endLeftFire = () => {
      fireLeft.classList.remove('pressed');
      this.engine.player.setTouchFire(false);
    };
    fireLeft.addEventListener('pointerup', endLeftFire);
    fireLeft.addEventListener('pointercancel', endLeftFire);

    // 4. Tactical Action Buttons
    const bindTap = (id, fn) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.engine.audio.unlock();
        fn(btn);
      });
    };

    bindTap('touch-ads-btn', () => {
      this.engine.player.toggleTouchAds();
      this.updateStates();
    });
    bindTap('touch-jump-btn', () => this.engine.player.triggerJump());
    bindTap('touch-crouch-btn', () => {
      this.engine.player.toggleTouchCrouch();
      this.updateStates();
    });
    bindTap('touch-reload-btn', () => this.engine.weaponSystem.startReload());
    bindTap('touch-skill-btn', () => this.engine.triggerOperativeSkill());
    bindTap('touch-grenade-btn', () => this.engine.player.onThrowGrenade?.());
    bindTap('touch-medkit-btn', () => this.engine.player.onUseMedkit?.());
    bindTap('touch-interact-btn', () => this.engine.handleWorldInteract(this.engine.player.nearbyInteractable));

    document.getElementById('touch-portrait-close')?.addEventListener('click', () => {
      this.portraitDismissed = true;
      this._syncPortraitHint();
    });
  }

  _applyTouchLook(dx, dy) {
    const sens = (this.engine.saveManager.data.settings.touchSensitivity || 1.15) * 1.45;
    this.engine.player.applyLookDelta(dx * sens, dy * sens);
  }

  _syncPortraitHint() {
    const tip = document.getElementById('touch-portrait-tip');
    if (!tip) return;
    const isNarrowPortrait = window.innerWidth < 680 && window.innerHeight > window.innerWidth;
    tip.classList.toggle('hidden', !isNarrowPortrait || this.portraitDismissed);
  }

  _resetPointers() {
    this._joyPointerId = null;
    this._lookPointerId = null;
    this._firePointerId = null;
    this.engine.player.setTouchMove(0, 0, false);
    this.engine.player.setTouchFire(false);
    const knob = document.getElementById('touch-joy-knob');
    if (knob) knob.style.transform = 'translate3d(0, 0, 0)';
  }

  updateStates() {
    if (!this.mounted || !this.active) return;
    const p = this.engine.player;
    const inv = this.engine.inventory;
    const cs = this.engine.characterSystem;
    const char = cs.getActiveCharacter();

    document.getElementById('touch-ads-btn')?.classList.toggle('active', p.isAds);
    document.getElementById('touch-crouch-btn')?.classList.toggle('active', p.isCrouching);

    const medQty = document.getElementById('t-med-qty');
    const grenQty = document.getElementById('t-gren-qty');
    if (medQty) medQty.textContent = String(inv.getItemCount('medkit'));
    if (grenQty) grenQty.textContent = String(inv.getItemCount('grenade'));

    const skillCdEl = document.getElementById('t-skill-cd');
    const skillBtn = document.getElementById('touch-skill-btn');
    if (skillCdEl && skillBtn) {
      const ready = cs.canActivateSkill(p.energy);
      skillBtn.classList.toggle('ready', ready);
      if (cs.activeSkillTimer > 0) skillCdEl.textContent = `${cs.activeSkillTimer.toFixed(0)}s`;
      else if (cs.cooldownTimer > 0) skillCdEl.textContent = `${cs.cooldownTimer.toFixed(0)}s`;
      else if (p.energy < char.active.energyCost) skillCdEl.textContent = 'EN';
      else skillCdEl.textContent = 'OK';
    }

    const interactBtn = document.getElementById('touch-interact-btn');
    const interactText = document.getElementById('touch-interact-text');
    if (interactBtn && interactText) {
      if (p.nearbyInteractable) {
        interactBtn.classList.remove('hidden');
        interactText.textContent = p.nearbyInteractable.label.replace(/^\[E\]\s*/i, '');
      } else {
        interactBtn.classList.add('hidden');
      }
    }
  }
}
