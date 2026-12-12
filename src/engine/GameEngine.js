/**
 * GameEngine — Central Three.js WebGL2 Runtime & Module Orchestrator for PROJECT APOCALYPSE: LAST HUMAN.
 * Integrates EffectComposer (UnrealBloomPass + Custom GLSL TacticalVisor ShaderPass),
 * dynamic FPS monitor & automatic graphics quality scaler, slow-motion timeScale,
 * live 3D Main Menu backdrop diorama, and wiring between all 14 game modules.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

import postfxVert from '../shaders/postfx.vert.glsl?raw';
import postfxFrag from '../shaders/postfx.frag.glsl?raw';
import { MISSION_MAP } from '../data/chapters.js';

import { SaveManager } from './SaveManager.js';
import { InventorySystem } from './InventorySystem.js';
import { CharacterSystem } from './CharacterSystem.js';
import { QuestSystem } from './QuestSystem.js';
import { AudioManager } from './AudioManager.js';
import { EffectsManager } from './EffectsManager.js';
import { LevelManager } from './LevelManager.js';
import { PlayerController } from './PlayerController.js';
import { WeaponSystem } from './WeaponSystem.js';
import { EnemyAI } from './EnemyAI.js';
import { BossController } from './BossController.js';
import { MissionManager } from './MissionManager.js';
import { UIManager } from './UIManager.js';
import { TouchControls, detectTouchCapability } from './TouchControls.js';

export class GameEngine {
  constructor() {
    this.state = 'MENU'; // MENU | LOADING | CINEMATIC | PLAYING | PAUSED | INVENTORY | DEBRIEF
    this.timeScale = 1.0;
    this.slowMoTimer = 0;
    this.elapsed = 0;
    this.lastFrameTime = performance.now();

    // Performance Governor & FPS Telemetry
    this.fps = 60;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._lowFpsStreak = 0;
    this.hudSyncAccum = 0;

    this.viewportEl = document.getElementById('game-viewport');
    this.floatLayerEl = document.getElementById('combat-float-layer');
    this.damageVigEl = document.getElementById('damage-vignette');
    this.lowHpEl = document.getElementById('low-hp-pulse');
    this.empEl = document.getElementById('emp-glitch');
    this.slowmoBannerEl = document.getElementById('slowmo-banner');

    // Instantiate core modules
    this.saveManager = new SaveManager();
    this.inventory = new InventorySystem(this.saveManager);
    this.characterSystem = new CharacterSystem(this.saveManager, this.inventory);
    this.questSystem = new QuestSystem(this.saveManager);
    this.audio = new AudioManager(this.saveManager);
  }

  async init() {
    await this.saveManager.init();
    this._initRenderer();

    this.effects = new EffectsManager(
      this.scene,
      this.camera,
      this.floatLayerEl,
      this.saveManager.data.settings.maxParticles || 240,
    );
    this.levelManager = new LevelManager(this.scene, this.effects);
    this.player = new PlayerController(
      this.camera,
      this.renderer.domElement,
      this.levelManager,
      this.characterSystem,
      this.audio,
    );
    this.weaponSystem = new WeaponSystem(
      this.scene,
      this.camera,
      this.player,
      this.inventory,
      this.characterSystem,
      this.audio,
      this.effects,
    );
    this.enemyAI = new EnemyAI(this.scene, this.levelManager, this.weaponSystem, this.audio, this.effects);
    this.bossController = new BossController(
      this.scene,
      this.levelManager,
      this.enemyAI,
      this.weaponSystem,
      this.audio,
      this.effects,
    );
    this.missionManager = new MissionManager(this);
    this.ui = new UIManager(this);
    this.touchControls = new TouchControls(this);
    this.isMobileDevice = detectTouchCapability() && Math.min(window.innerWidth, window.innerHeight) <= 900;

    // First-time mobile visit defaults to battery-friendly resolution cap if untouched
    if (this.isMobileDevice && !this.saveManager.data.hasStarted && this.saveManager.data.settings.preset === 'MEDIUM') {
      this.saveManager.updateSettings({ resolutionScale: 0.85, shadows: false });
    }

    this._wireCallbacks();
    this._loadMenuBackdrop();
    this.applyGraphicsSettings();
    this.ui.renderMainMenu();

    // Expose read-only diagnostics handle for automated testing & inspection
    window.__APOCALYPSE__ = this;

    window.addEventListener('resize', () => this._onResize());
    requestAnimationFrame((t) => this._loop(t));
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.saveManager.data.settings.fov || 75,
      window.innerWidth / window.innerHeight,
      0.1,
      240,
    );
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const gl = this.renderer.getContext();
    const dbgInfo = gl?.getExtension?.('WEBGL_debug_renderer_info');
    const gpuStr = dbgInfo ? String(gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
    this.isSoftwareRenderer = /swiftshader|llvmpipe|software/i.test(gpuStr);

    // Subtle tactical visor headlamp illuminates weapon metallic details & close-quarters architecture on hardware GPUs
    if (!this.isSoftwareRenderer) {
      const visorLight = new THREE.PointLight(0xbcefff, 4.2, 18, 1.3);
      visorLight.position.set(0.18, 0.12, 0.15);
      this.camera.add(visorLight);
    }

    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;
    this.renderer.shadowMap.enabled = !this.isSoftwareRenderer;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.viewportEl.appendChild(this.renderer.domElement);

    // Post-processing pipeline (RenderPass -> UnrealBloomPass -> Custom GLSL Tactical Visor ShaderPass)
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.38,
      0.45,
      0.78,
    );
    this.composer.addPass(this.bloomPass);

    this.visorPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uDamage: { value: 0 },
        uSlowMo: { value: 0 },
        uEmp: { value: 0 },
        uVignette: { value: 0.75 },
      },
      vertexShader: postfxVert,
      fragmentShader: postfxFrag,
    });
    this.composer.addPass(this.visorPass);
  }

  _loadMenuBackdrop() {
    // Load Sector 1 (Abandoned Hospital) as live orbiting 3D menu scenery
    const demoMission = MISSION_MAP.m1_1;
    this.levelManager.loadMissionLevel(demoMission, this.saveManager.data.settings);
    this.camera.position.set(16, 7.5, 22);
    this.camera.lookAt(0, 2.5, -10);
  }

  _wireCallbacks() {
    this.player.onReload = () => this.weaponSystem.startReload();
    this.player.onSwitchSlot = (slot) => {
      this.weaponSystem.switchSlot(slot);
      this.ui.updateHud();
    };
    this.player.onThrowGrenade = () => {
      if (this.weaponSystem.throwGrenade()) {
        this.ui.toast('Đã ném Lựu Đạn M-47!', 'accent');
      } else {
        this.ui.toast('Hết Lựu Đạn — mua hoặc nhặt thêm trong túi đồ.', 'warning');
      }
    };
    this.player.onUseMedkit = () => this.useInventoryItem('medkit');
    this.player.onUseSkill = () => this.triggerOperativeSkill();
    this.player.onInteract = (item) => this.handleWorldInteract(item);
    this.player.onToggleInventory = () => this.toggleInGameInventory();
    this.player.onTogglePause = () => {
      if (this.state === 'PLAYING') this.pauseGame();
      else if (this.state === 'PAUSED' || this.state === 'INVENTORY') this.resumeGame();
    };
    this.player.onPlayerDeath = () => this.missionManager.onPlayerDeath();

    this.bossController.onBanner = (title, quote) => {
      this.ui.showBossAnnouncement(title, quote);
    };
    this.bossController.onBossDefeated = (bossDef, pos) => {
      this.missionManager.onBossDefeated(bossDef, pos);
    };
  }

  applyGraphicsSettings() {
    const s = this.saveManager.data.settings;
    const maxDpr = this.isMobileDevice ? 1.25 : 1.75;
    const baseDpr = this.isSoftwareRenderer ? 0.65 : Math.min(window.devicePixelRatio || 1, maxDpr);
    const dpr = baseDpr * (s.resolutionScale || 1);
    this.renderer.setPixelRatio(Math.max(0.5, dpr));
    this.renderer.shadowMap.enabled = Boolean(s.shadows) && !this.isSoftwareRenderer;
    this.bloomPass.enabled = Boolean(s.bloom) && !this.isSoftwareRenderer;
    this.visorPass.enabled = Boolean(s.postFx) && !this.isSoftwareRenderer;
    this.useComposer = (this.bloomPass.enabled || this.visorPass.enabled) && !this.isSoftwareRenderer;
    this.camera.fov = s.fov || 75;
    this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(Math.max(0.5, dpr));
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.audio.syncVolumes();
    this.touchControls?.syncVisibility(this.state);
  }

  setState(nextState) {
    this.state = nextState;
    const isPlaying = nextState === 'PLAYING';
    this.player.setEnabled(isPlaying);
    this.weaponSystem.viewmodelAnchor.visible = isPlaying || nextState === 'PAUSED' || nextState === 'INVENTORY';
    this.ui.onStateChange(nextState);
    this.touchControls?.syncVisibility(nextState);
  }

  pauseGame() {
    if (this.state !== 'PLAYING') return;
    this.player.exitPointerLock();
    this.setState('PAUSED');
    this.ui.showPauseMenu();
  }

  resumeGame() {
    if (this.state !== 'PAUSED' && this.state !== 'INVENTORY') return;
    this.ui.clearOverlay();
    this.setState('PLAYING');
    if (!this.touchControls?.shouldShow()) {
      this.player.requestPointerLock();
    }
  }

  toggleInGameInventory() {
    if (this.state === 'PLAYING') {
      this.player.exitPointerLock();
      this.setState('INVENTORY');
      this.ui.showInGameInventoryModal();
    } else if (this.state === 'INVENTORY') {
      this.resumeGame();
    }
  }

  returnToMainMenu() {
    this.audio.stopBossMusic();
    this.audio.stopAmbient();
    this.enemyAI.clear();
    this.bossController.clear();
    this.weaponSystem.clearProjectiles();
    this.player.exitPointerLock();
    this.ui.clearOverlay();
    this._loadMenuBackdrop();
    this.setState('MENU');
    this.ui.renderMainMenu();
  }

  triggerSlowMotion(durationSec = 2.0, scale = 0.28) {
    this.slowMoTimer = Math.max(this.slowMoTimer, durationSec);
    this.timeScale = scale;
    if (this.slowmoBannerEl) this.slowmoBannerEl.classList.add('active');
  }

  /**
   * Execute active operative skill (Q key) with real 3D combat impact across all 12 characters.
   */
  triggerOperativeSkill() {
    const res = this.characterSystem.activateSkill(this.player.energy);
    if (!res) {
      this.ui.toast('Kỹ năng đang hồi chiêu hoặc thiếu năng lượng!', 'warning');
      return;
    }

    this.player.energy = Math.max(0, this.player.energy - res.energyCost);
    this.audio.playSkillActivate();
    const { skill, character } = res;
    this.ui.toast(`${character.name}: ${skill.name} — "${character.quotes.skill}"`, 'accent');

    const pPos = this.player.position;
    if (skill.id === 'napalm_barrage') {
      this.effects.spawnExplosion(pPos, 12, 0xff6b35);
      this.audio.playExplosion();
      this._applyAoE(pPos, 15, 190, { emp: false });
    } else if (skill.id === 'system_hack') {
      this.effects.spawnExplosion(pPos, 14, 0x38bdf8);
      this._applyAoE(pPos, 18, 95, { emp: true });
    } else if (skill.id === 'nanite_heal') {
      this.player.heal(65, 45);
      this.effects.spawnBurst(pPos, 0x34d399, 18, 5, 1.2);
    } else if (skill.id === 'aegis_bastion') {
      this.player.heal(0, 60);
      this.effects.spawnBurst(pPos, 0xf59e0b, 18, 5, 1.3);
    } else if (skill.id === 'shadow_dash') {
      this.player.stamina = this.player.maxStamina;
      const fwd = new THREE.Vector3();
      this.player.getForwardDirection(fwd);
      fwd.y = 0;
      fwd.normalize();
      this.player.position.addScaledVector(fwd, 7.5);
      this.levelManager.resolveCollision(this.player.position, 0.58);
      this.effects.spawnBurst(this.player.position, 0x22d3ee, 14, 7, 1.0);
    } else if (skill.id === 'rail_pierce') {
      this.triggerSlowMotion(5.5, 0.62);
    } else if (skill.id === 'combat_drone') {
      // Strike up to 5 nearest enemies with aerial plasma beams
      const targets = this.enemyAI.enemies.filter((e) => e.alive).slice(0, 5);
      for (const t of targets) {
        const skyOrigin = t.position.clone().add(new THREE.Vector3(0, 12, 0));
        this.effects.spawnTracer(skyOrigin, t.position, 0x60a5fa, 2.4, 0.25);
        const dmgRes = this.enemyAI.applyDamage(t, 150, { empStun: 1.5 });
        this.effects.spawnDamageNumber(t.position, dmgRes.dealt, { isCrit: true });
        if (dmgRes.killed) this.missionManager.onEnemyKilled(t, false);
      }
      if (this.bossController.boss?.alive) {
        const b = this.bossController.boss;
        this.effects.spawnTracer(b.position.clone().add(new THREE.Vector3(0, 14, 0)), b.position, 0x60a5fa, 3.0, 0.28);
        const bRes = this.bossController.applyDamage(240, true);
        this.effects.spawnDamageNumber(b.position, bRes.dealt, { isCrit: true });
      }
    } else if (skill.id === 'quantum_field') {
      const fwd = new THREE.Vector3();
      this.player.getForwardDirection(fwd);
      const center = pPos.clone().addScaledVector(fwd, 12);
      center.y = 1.2;
      this.effects.spawnExplosion(center, 11, 0xfacc15);
      this._applyAoE(center, 13, 180, { emp: true, gravityPull: true });
    } else if (skill.id === 'nemesis_override') {
      this.triggerSlowMotion(4.0, 0.5);
      this.player.heal(25, 40);
      this.weaponSystem.refillAllAmmo();
      this.effects.spawnExplosion(pPos, 16, 0xff3b5c);
      this._applyAoE(pPos, 22, 260, { emp: true });
    }
  }

  useInventoryItem(itemId) {
    const res = this.inventory.useConsumable(itemId);
    if (!res.ok) {
      this.ui.toast(res.reason, 'warning');
      return false;
    }
    const ef = res.effect;
    if (ef.heal || ef.armor) this.player.heal(ef.heal || 0, ef.armor || 0);
    if (ef.refillAmmo) this.weaponSystem.refillAllAmmo();
    if (ef.energy) {
      this.player.energy = this.player.maxEnergy;
      this.characterSystem.cooldownTimer *= 0.5;
    }
    if (ef.grenadeAdd) this.inventory.addItem('grenade', ef.grenadeAdd);
    if (ef.empBlast) {
      this.effects.spawnExplosion(this.player.position, 16, 0x38bdf8);
      this._applyAoE(this.player.position, 18, 80, { emp: true });
    }
    this.audio.playSkillActivate();
    this.ui.toast(`Đã sử dụng ${res.item.name}`, 'accent');
    return true;
  }

  handleWorldInteract(item) {
    if (!item || item.used) return;
    if (item.type === 'terminal') {
      item.used = true;
      const beacon = item.mesh.getObjectByName('beacon');
      if (beacon) beacon.visible = false;
      this.effects.spawnBurst(item.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), 0x2ee6d6, 16, 6, 1.1);
      this.missionManager.onTerminalActivated();
    } else if (item.type === 'door') {
      const stats = this.characterSystem.getTotalStats();
      this.levelManager.openDoor(item);
      this.audio.playSkillActivate();
      this.ui.toast(
        stats.canHackDoors
          ? 'Đã hack nhanh cửa an ninh bằng kỹ năng TECH!'
          : 'Đã phá khóa cửa an ninh kho bí mật!',
        'accent',
      );
    } else if (item.type === 'cache') {
      item.used = true;
      item.mesh.visible = false;
      this.missionManager.onSecretCacheOpened();
    } else if (item.type === 'loot_drop') {
      item.used = true;
      item.mesh.visible = false;
      if (item.itemId === 'ammo_box') {
        this.weaponSystem.refillAllAmmo();
        this.ui.toast('Nhặt Hộp Đạn — Nạp đầy băng đạn!', 'accent');
      } else {
        this.inventory.addItem(item.itemId, 1);
        this.ui.toast(`Đã nhặt: ${item.label.replace('[E] Nhặt ', '')}`, 'accent');
      }
      this.audio.playUiClick(880);
    }
  }

  _applyAoE(origin, radius, damage, opts = {}) {
    this.enemyAI.applyAreaEffect(origin, radius, damage, opts, (killedEnemy) => {
      this.missionManager.onEnemyKilled(killedEnemy, false);
    });
    if (this.bossController.boss?.alive) {
      const dist = this.bossController.boss.position.distanceTo(origin);
      if (dist <= radius + 2.5) {
        const res = this.bossController.applyDamage(Math.round(damage * 0.85), opts.emp);
        this.effects.spawnDamageNumber(this.bossController.boss.position, res.dealt, { isCrit: opts.emp });
      }
    }
  }

  _handleWeaponHit({ entity, damage, point, isHeadshot, isCrit, weapon }) {
    this.audio.playHitMarker(isHeadshot);
    this.ui.flashHitMarker(isHeadshot);

    if (entity.isBoss) {
      const res = this.bossController.applyDamage(damage, isHeadshot);
      this.effects.spawnDamageNumber(point, res.dealt, { isHeadshot, isCrit });
    } else {
      const res = this.enemyAI.applyDamage(entity, damage, {
        empStun: weapon.empStun || 0,
        slowFactor: weapon.slowFactor || 0,
        burnDps: weapon.burnDps || 0,
        hitPoint: point,
      });
      this.effects.spawnDamageNumber(point, res.dealt, { isHeadshot, isCrit });

      // Seraph Bio-Surge lifesteal
      if (this.characterSystem.getTotalStats().activeBuff === 'bio_surge') {
        this.player.heal(Math.ceil(res.dealt * 0.12));
      }

      if (res.killed) {
        this.missionManager.onEnemyKilled(entity, isHeadshot);
      }

      // Arc Cannon / Eternity chain lightning jump
      if (weapon.chainTargets && weapon.chainTargets > 0) {
        let chained = 0;
        for (const other of this.enemyAI.enemies) {
          if (!other.alive || other.uid === entity.uid) continue;
          if (other.position.distanceTo(entity.position) <= 10.5 && chained < weapon.chainTargets) {
            chained++;
            this.effects.spawnTracer(entity.position, other.position, weapon.bulletColor, 1.5, 0.14);
            const cRes = this.enemyAI.applyDamage(other, Math.round(damage * 0.65), { empStun: weapon.empStun || 0 });
            this.effects.spawnDamageNumber(other.position, cRes.dealt, { isCrit: true });
            if (cRes.killed) this.missionManager.onEnemyKilled(other, false);
          }
        }
      }

      // Splash damage on hitscan explosive/Eternity weapons
      if (weapon.splashRadius) {
        this._applyAoE(point, weapon.splashRadius, Math.round(damage * 0.6));
      }
    }
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const rawDt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    // Performance FPS tracking & Auto-Quality Governor
    this._fpsFrames += 1;
    this._fpsAccum += rawDt;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;

      if (this.state === 'PLAYING' && this.saveManager.data.settings.autoQuality) {
        if (this.fps < 36) {
          this._lowFpsStreak += 1;
          if (this._lowFpsStreak >= 8) {
            this._lowFpsStreak = 0;
            this._stepDownQualityAutomatically();
          }
        } else {
          this._lowFpsStreak = 0;
        }
      }
    }

    // Slow-motion decay
    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      if (this.slowMoTimer <= 0) {
        this.timeScale = 1.0;
        if (this.slowmoBannerEl) this.slowmoBannerEl.classList.remove('active');
      }
    }

    const dt = rawDt * this.timeScale;
    this.elapsed += dt;

    if (this.state === 'MENU' || this.state === 'CINEMATIC' || this.state === 'LOADING') {
      // Smooth atmospheric 3D orbit behind Main Menu
      const angle = this.elapsed * 0.12;
      this.camera.position.set(Math.sin(angle) * 20, 6.8 + Math.sin(angle * 2) * 0.8, Math.cos(angle) * 20);
      this.camera.lookAt(0, 2.2, -6);
      this.levelManager.update(dt, this.elapsed);
      this.effects.update(dt, this.camera.position);
    } else if (this.state === 'PLAYING') {
      this.player.update(dt);

      const combatEntities = [
        ...this.enemyAI.enemies,
        ...(this.bossController.boss ? [this.bossController.boss] : []),
      ];

      if (this.touchControls?.active && this.saveManager.data.settings.aimAssist) {
        this.player.applyMobileAimAssist(combatEntities, dt);
      }

      const combatTargets = [...this.enemyAI.getActiveMeshes(), ...this.bossController.getActiveMeshes()];
      if ((this.player.mouseDownLeft || this.player.touchFire || this.player.fireBuffered) && !this.player.isDead) {
        this.player.fireBuffered = false;
        const fired = this.weaponSystem.tryFire(combatTargets, this.levelManager.levelGroup.children, (hit) =>
          this._handleWeaponHit(hit),
        );
        if (fired) this.ui.updateHud();
      }

      this.weaponSystem.update(
        dt,
        combatEntities,
        this.levelManager,
        (pos, radius, dmg, opts) => this._applyAoE(pos, radius, dmg, opts),
        (dmg, isEmp) => this.player.takeDamage(dmg, isEmp),
      );

      this.enemyAI.update(
        dt,
        this.elapsed,
        this.player,
        this.characterSystem.getTotalStats(),
        (msg) => this.ui.toast(msg, 'warning'),
        (e) => this.missionManager.onEnemyKilled(e, false),
      );

      this.bossController.update(dt, this.elapsed, this.player);
      this.levelManager.update(dt, this.elapsed);
      this.effects.update(dt, this.player.position);

      // Update screen visor FX
      this._updateVisorFx();

      // Throttle HUD updates cleanly to ~20Hz for crisp 60 FPS WebGL
      this.hudSyncAccum += rawDt;
      if (this.hudSyncAccum >= 0.05) {
        this.hudSyncAccum = 0;
        this.ui.updateHud();
        this.touchControls?.updateStates();
      }
    }

    // Render 3D scene (throttle non-gameplay backdrop on software WebGL for snappy UI & loading transitions)
    if (this.isSoftwareRenderer && this.state !== 'PLAYING') {
      this._menuFrameSkip = ((this._menuFrameSkip || 0) + 1) % 4;
      if (this._menuFrameSkip !== 0) return;
    }

    if (this.useComposer && this.state === 'PLAYING') {
      this.visorPass.uniforms.uTime.value = this.elapsed;
      this.visorPass.uniforms.uDamage.value = this.player.damageFlash;
      this.visorPass.uniforms.uSlowMo.value = this.slowMoTimer > 0 ? 1.0 : 0.0;
      this.visorPass.uniforms.uEmp.value = this.player.empFlash;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _updateVisorFx() {
    if (this.damageVigEl) {
      this.damageVigEl.style.opacity = String(this.player.damageFlash.toFixed(2));
    }
    if (this.lowHpEl) {
      const low = this.player.health / this.player.maxHealth < 0.3 && !this.player.isDead;
      this.lowHpEl.classList.toggle('active', low);
    }
    if (this.empEl) {
      this.empEl.style.opacity = String(this.player.empFlash.toFixed(2));
    }
  }

  _stepDownQualityAutomatically() {
    const cur = this.saveManager.data.settings.preset;
    const next = cur === 'HIGH' ? 'MEDIUM' : cur === 'MEDIUM' ? 'LOW' : null;
    if (!next) return;
    this.saveManager.applyGraphicsPreset(next);
    this.applyGraphicsSettings();
    this.ui.toast(`Auto-Performance: Đã tự hạ đồ họa xuống ${next} để giữ FPS mượt.`, 'info');
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }
}
