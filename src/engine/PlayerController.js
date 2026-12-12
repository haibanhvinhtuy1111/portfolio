/**
 * PlayerController — Pointer Lock FPS controls, movement physics, sliding wall collisions,
 * crouch/sprint/jump, stamina, health/armor/energy, recoil & camera shake,
 * surface-aware footsteps, grenade throwing, active skill trigger, and world interaction.
 */

import * as THREE from 'three';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();

export class PlayerController {
  constructor(camera, domElement, levelManager, characterSystem, audioManager) {
    this.camera = camera;
    this.domElement = domElement;
    this.levelManager = levelManager;
    this.characterSystem = characterSystem;
    this.audioManager = audioManager;

    this.camera.rotation.order = 'YXZ';
    this.position = new THREE.Vector3(0, 1.75, 29);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;

    // Core survival stats
    this.health = 120;
    this.maxHealth = 120;
    this.armor = 80;
    this.maxArmor = 80;
    this.stamina = 100;
    this.maxStamina = 100;
    this.energy = 100;
    this.maxEnergy = 100;

    // Movement & camera state
    this.isGrounded = true;
    this.isCrouching = false;
    this.isSprinting = false;
    this.isAds = false;
    this.eyeHeight = 1.72;
    this.bobTimer = 0;
    this.stepTimer = 0;
    this.timeSinceDamage = 10;
    this.damageFlash = 0;
    this.empFlash = 0;
    this.shakeAmount = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.isDead = false;

    // Killstreak / Combo tracking
    this.comboCount = 0;
    this.comboTimer = 0;
    this.killStreak = 0;

    // Input state
    this.keys = new Set();
    this.mouseDownLeft = false;
    this.fireBuffered = false;
    this.touchMove = { x: 0, y: 0, sprint: false };
    this.touchFire = false;
    this.touchCrouchToggle = false;
    this.touchAdsToggle = false;
    this.isPointerLocked = false;
    this.enabled = false;
    this.nearbyInteractable = null;

    // Callbacks wired by GameEngine
    this.onReload = null;
    this.onInteract = null;
    this.onUseSkill = null;
    this.onThrowGrenade = null;
    this.onUseMedkit = null;
    this.onSwitchSlot = null;
    this.onToggleInventory = null;
    this.onTogglePause = null;
    this.onPlayerDeath = null;

    this._bindEvents();
  }

  _bindEvents() {
    this._onKeyDown = (e) => {
      if (!this.enabled) return;
      const code = e.code;
      this.keys.add(code);

      if (code === 'KeyR') this.onReload?.();
      else if (code === 'KeyE') this.onInteract?.(this.nearbyInteractable);
      else if (code === 'KeyQ') this.onUseSkill?.();
      else if (code === 'KeyG') this.onThrowGrenade?.();
      else if (code === 'KeyH') this.onUseMedkit?.();
      else if (code === 'Digit1') this.onSwitchSlot?.(0);
      else if (code === 'Digit2') this.onSwitchSlot?.(1);
      else if (code === 'Digit3') this.onSwitchSlot?.(2);
      else if (code === 'Tab') {
        e.preventDefault();
        this.onToggleInventory?.();
      } else if (code === 'Escape') {
        this.onTogglePause?.();
      }
    };

    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this._onMouseMove = (e) => {
      if (!this.enabled) return;
      if (!this.isPointerLocked && !this._dragLook) return;
      const sens = 0.0021 * (this.audioManager.saveManager.data.settings.mouseSensitivity || 1);
      const adsScale = this.isAds ? 0.55 : 1.0;
      this.yaw -= e.movementX * sens * adsScale;
      this.pitch -= e.movementY * sens * adsScale;
      this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch));
    };

    this._onMouseDown = (e) => {
      if (!this.enabled) return;
      if (e.target && typeof e.target.closest === 'function') {
        if (e.target.closest('button') || e.target.closest('#touch-controls-root')) return;
      }
      this.audioManager.unlock();
      if (e.button === 0) {
        this.mouseDownLeft = true;
        this.fireBuffered = true;
        if (!this.isPointerLocked && e.target === this.domElement) {
          this.requestPointerLock();
        }
      } else if (e.button === 2) {
        this.isAds = true;
        this._dragLook = !this.isPointerLocked;
      }
    };

    this._onMouseUp = (e) => {
      if (e.button === 0) this.mouseDownLeft = false;
      if (e.button === 2) {
        this.isAds = this.touchAdsToggle;
        this._dragLook = false;
      }
    };

    this._onWheel = (e) => {
      if (!this.enabled) return;
      this.onSwitchSlot?.(e.deltaY > 0 ? 'next' : 'prev');
    };

    this._onContextMenu = (e) => {
      if (this.enabled) e.preventDefault();
    };

    this._onPointerLockChange = () => {
      const wasLocked = this.isPointerLocked;
      this.isPointerLocked = document.pointerLockElement === this.domElement;
      if (wasLocked && !this.isPointerLocked && this.enabled && !this._suppressAutoPause) {
        this.onTogglePause?.();
      }
      this._suppressAutoPause = false;
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('wheel', this._onWheel, { passive: true });
    window.addEventListener('contextmenu', this._onContextMenu);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
  }

  // === TOUCH / MOBILE INPUT HELPERS ===
  setTouchMove(x, y, sprint = false) {
    this.touchMove.x = x;
    this.touchMove.y = y;
    this.touchMove.sprint = sprint;
  }

  applyLookDelta(dx, dy) {
    if (!this.enabled || this.isDead) return;
    const adsScale = this.isAds ? 0.52 : 1.0;
    this.yaw -= dx * 0.0032 * adsScale;
    this.pitch -= dy * 0.0028 * adsScale;
    this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch));
  }

  setTouchFire(active) {
    this.touchFire = Boolean(active);
    if (active) this.fireBuffered = true;
  }

  triggerJump() {
    if (!this.enabled || this.isDead || !this.isGrounded) return;
    this.velocity.y = this.levelManager.currentZone?.id === 'lunar_base' ? 7.6 : 8.2;
    this.isGrounded = false;
  }

  toggleTouchCrouch() {
    this.touchCrouchToggle = !this.touchCrouchToggle;
  }

  toggleTouchAds() {
    this.touchAdsToggle = !this.touchAdsToggle;
    this.isAds = this.touchAdsToggle;
  }

  /**
   * Subtle mobile aim-assist magnetism when an enemy/boss is inside a tight 6.5° central cone.
   */
  applyMobileAimAssist(targets, dt) {
    if (!this.enabled || this.isDead || targets.length === 0) return;
    this.camera.getWorldDirection(_forward);

    let bestDot = 0.992; // ~7.2 deg cone
    let bestYawDiff = 0;
    let bestPitchDiff = 0;

    for (const ent of targets) {
      if (!ent.alive) continue;
      const targetY = ent.position.y + (ent.isBoss ? 2.1 : 1.35);
      const dx = ent.position.x - this.position.x;
      const dy = targetY - this.position.y;
      const dz = ent.position.z - this.position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1.5 || dist > 55) continue;

      const dot = (dx * _forward.x + dy * _forward.y + dz * _forward.z) / dist;
      if (dot > bestDot) {
        bestDot = dot;
        const desiredYaw = Math.atan2(-dx, -dz);
        let yawDiff = desiredYaw - this.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        const flatDist = Math.hypot(dx, dz) || 1;
        const desiredPitch = Math.atan2(dy, flatDist);
        bestYawDiff = yawDiff;
        bestPitchDiff = desiredPitch - this.pitch;
      }
    }

    if (bestDot > 0.992) {
      const pull = Math.min(1, dt * (this.touchFire || this.isAds ? 6.5 : 3.2));
      this.yaw += bestYawDiff * pull * 0.45;
      this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch + bestPitchDiff * pull * 0.4));
    }
  }

  requestPointerLock() {
    if (this.domElement?.requestPointerLock) {
      try {
        const res = this.domElement.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // Fallback look still works
      }
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement && document.exitPointerLock) {
      this._suppressAutoPause = true;
      document.exitPointerLock();
    }
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (!flag) {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.fireBuffered = false;
      this.touchFire = false;
      this.touchMove = { x: 0, y: 0, sprint: false };
      this.touchAdsToggle = false;
      this.touchCrouchToggle = false;
      this.isAds = false;
      this._dragLook = false;
    }
  }

  resetForMission(spawnPos) {
    const stats = this.characterSystem.getTotalStats();
    this.maxHealth = stats.maxHealth;
    this.maxArmor = stats.maxArmor;
    this.maxStamina = stats.maxStamina;
    this.health = this.maxHealth;
    this.armor = this.maxArmor;
    this.stamina = this.maxStamina;
    this.energy = this.maxEnergy;
    this.position.copy(spawnPos);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.isGrounded = true;
    this.isCrouching = false;
    this.touchCrouchToggle = false;
    this.touchAdsToggle = false;
    this.isAds = false;
    this.isDead = false;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.killStreak = 0;
    this.damageFlash = 0;
    this.empFlash = 0;
    this.shakeAmount = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.characterSystem.resetCombatTimers();
    this._syncCamera(0);
  }

  refreshMaxStats() {
    const stats = this.characterSystem.getTotalStats();
    this.maxHealth = stats.maxHealth;
    this.maxArmor = stats.maxArmor;
    this.maxStamina = stats.maxStamina;
    this.health = Math.min(this.health, this.maxHealth);
    this.armor = Math.min(this.armor, this.maxArmor);
  }

  addRecoil(pitchKick, yawSpread = 0.008) {
    this.recoilPitch = Math.min(0.28, this.recoilPitch + pitchKick);
    this.recoilYaw += (Math.random() - 0.5) * yawSpread * 2;
    this.shakeAmount = Math.min(0.14, this.shakeAmount + pitchKick * 0.45);
  }

  addCameraShake(amount) {
    this.shakeAmount = Math.min(0.28, this.shakeAmount + amount);
  }

  takeDamage(rawAmount, isEmp = false) {
    if (this.isDead) return 0;
    const stats = this.characterSystem.getTotalStats();
    // Tactical dodge chance
    if (stats.dodgeChance > 0 && Math.random() < stats.dodgeChance) {
      return 0;
    }

    const finalDmg = Math.max(1, Math.round(rawAmount * (1 - stats.damageReduce)));
    let remaining = finalDmg;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, Math.ceil(remaining * 0.68));
      this.armor -= absorbed;
      remaining -= absorbed;
    }
    this.health = Math.max(0, this.health - remaining);
    this.timeSinceDamage = 0;
    this.damageFlash = Math.min(1, this.damageFlash + 0.65);
    if (isEmp) this.empFlash = 1.0;
    this.addCameraShake(0.09);
    this.audioManager.playPlayerDamage();

    if (this.health <= 0 && !this.isDead) {
      this.isDead = true;
      this.exitPointerLock();
      this.onPlayerDeath?.();
    }
    return finalDmg;
  }

  heal(hpAmount, armorAmount = 0) {
    const char = this.characterSystem.getActiveCharacter();
    const mult = char.id === 'elena_voss' ? 1.4 : 1.0;
    if (hpAmount > 0) this.health = Math.min(this.maxHealth, this.health + Math.round(hpAmount * mult));
    if (armorAmount > 0) this.armor = Math.min(this.maxArmor, this.armor + Math.round(armorAmount));
  }

  registerKill() {
    this.comboCount += 1;
    this.comboTimer = 4.5;
    this.killStreak += 1;

    const char = this.characterSystem.getActiveCharacter();
    const stats = this.characterSystem.getTotalStats();
    if (char.id === 'kai_ryder') {
      this.armor = Math.min(this.maxArmor, this.armor + 8);
    }
    if (stats.lifestealOnKill > 0) {
      this.health = Math.min(this.maxHealth, this.health + stats.lifestealOnKill);
    }
    this.energy = Math.min(this.maxEnergy, this.energy + 9);
    return { combo: this.comboCount, streak: this.killStreak };
  }

  update(dt) {
    if (!this.enabled || this.isDead) return;
    const stats = this.characterSystem.getTotalStats();
    this.characterSystem.tick(dt);

    // Keyboard turn fallback (ArrowLeft / ArrowRight / ArrowUp / ArrowDown)
    if (this.keys.has('ArrowLeft')) this.yaw += 2.1 * dt;
    if (this.keys.has('ArrowRight')) this.yaw -= 2.1 * dt;
    if (this.keys.has('ArrowUp')) this.pitch = Math.min(1.4, this.pitch + 1.4 * dt);
    if (this.keys.has('ArrowDown')) this.pitch = Math.max(-1.4, this.pitch - 1.4 * dt);

    // Crouch & Sprint (keyboard + mobile virtual controls)
    this.isCrouching =
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.keys.has('KeyC') ||
      this.touchCrouchToggle;
    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchMove.sprint) &&
      !this.isCrouching &&
      !this.isAds;

    // Movement vector relative to yaw (WASD + analog virtual joystick)
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _moveDir.set(0, 0, 0);

    if (this.keys.has('KeyW')) _moveDir.add(_forward);
    if (this.keys.has('KeyS')) _moveDir.sub(_forward);
    if (this.keys.has('KeyD')) _moveDir.add(_right);
    if (this.keys.has('KeyA')) _moveDir.sub(_right);

    if (Math.abs(this.touchMove.x) > 0.01 || Math.abs(this.touchMove.y) > 0.01) {
      _moveDir.addScaledVector(_forward, -this.touchMove.y);
      _moveDir.addScaledVector(_right, this.touchMove.x);
    }

    const moveLen = _moveDir.length();
    const moving = moveLen > 0.02;
    const analogScale = moving ? Math.min(1, moveLen) : 0;
    if (moving) _moveDir.divideScalar(moveLen);

    this.isSprinting = wantsSprint && moving && this.stamina > 6;
    if (this.isSprinting) {
      this.stamina = Math.max(0, this.stamina - 22 * dt * (stats.staminaCostMult || 1));
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + 16 * dt);
    }

    const baseSpeed = 7.2 * stats.moveSpeed;
    const speed =
      (this.isCrouching
        ? baseSpeed * 0.55
        : this.isSprinting
          ? baseSpeed * 1.48
          : this.isAds
            ? baseSpeed * 0.65
            : baseSpeed) * analogScale;

    this.position.x += _moveDir.x * speed * dt;
    this.position.z += _moveDir.z * speed * dt;

    // Jump & Zone Gravity (Lunar base has lower gravity!)
    const gravity = this.levelManager.currentZone?.id === 'lunar_base' ? 11.5 : 22.0;
    if (this.keys.has('Space') && this.isGrounded) {
      this.triggerJump();
    }

    this.velocity.y -= gravity * dt;
    this.position.y += this.velocity.y * dt;

    const targetEye = this.isCrouching ? 1.08 : 1.72;
    this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 12);

    if (this.position.y <= this.eyeHeight) {
      this.position.y = this.eyeHeight;
      this.velocity.y = 0;
      this.isGrounded = true;
    }

    // Sliding AABB collision against level architecture
    this.levelManager.resolveCollision(this.position, 0.58);

    // Footsteps & headbob
    if (moving && this.isGrounded) {
      const bobRate = this.isSprinting ? 13 : this.isCrouching ? 6 : 9.2;
      this.bobTimer += dt * bobRate;
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = this.isSprinting ? 0.31 : this.isCrouching ? 0.62 : 0.44;
        this.audioManager.playFootstep(this.levelManager.currentZone?.surface || 'concrete');
      }
    } else {
      this.stepTimer = Math.min(this.stepTimer, 0.12);
    }

    // Energy, passive health/armor regen & decay timers
    this.energy = Math.min(this.maxEnergy, this.energy + 6.5 * stats.energyRegen * dt);
    this.timeSinceDamage += dt;
    if (this.timeSinceDamage >= 4.0) {
      if (stats.armorRegen > 0 && this.armor < this.maxArmor) {
        this.armor = Math.min(this.maxArmor, this.armor + stats.armorRegen * dt);
      }
      if (this.characterSystem.getActiveCharacter().id === 'elena_voss' && this.health < this.maxHealth) {
        this.health = Math.min(this.maxHealth, this.health + 3.0 * dt);
      }
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.9);
    this.empFlash = Math.max(0, this.empFlash - dt * 0.85);
    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 0.55);
    this.recoilPitch = Math.max(0, this.recoilPitch - dt * 0.52);
    this.recoilYaw *= Math.max(0, 1 - dt * 10);

    // Check closest unused interactable within 3.6m
    this.nearbyInteractable = null;
    let bestDist = 3.6;
    for (const item of this.levelManager.interactables) {
      if (item.used) continue;
      const dx = item.pos.x - this.position.x;
      const dz = item.pos.z - this.position.z;
      const d = Math.hypot(dx, dz);
      if (d < bestDist) {
        bestDist = d;
        this.nearbyInteractable = item;
      }
    }

    this._syncCamera(moving && this.isGrounded ? 1 : 0);
  }

  _syncCamera(movingFactor) {
    const bobAmp = this.isAds ? 0.012 : this.isSprinting ? 0.068 : 0.036;
    const bobY = Math.sin(this.bobTimer) * bobAmp * movingFactor;
    const shakeX = (Math.random() - 0.5) * this.shakeAmount * 0.45;
    const shakeY = (Math.random() - 0.5) * this.shakeAmount * 0.45;

    this.camera.position.set(this.position.x + shakeX, this.position.y + bobY + shakeY, this.position.z);
    this.camera.rotation.y = this.yaw + this.recoilYaw;
    this.camera.rotation.x = Math.max(-1.45, Math.min(1.45, this.pitch + this.recoilPitch));
    this.camera.rotation.z = -this.recoilYaw * 0.6;
  }

  getForwardDirection(outVec) {
    this.camera.getWorldDirection(outVec);
    return outVec;
  }
}
