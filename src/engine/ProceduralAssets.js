/**
 * ProceduralAssets — Generates cached PBR CanvasTextures (albedo + bump),
 * multi-part sci-fi architectural props, detailed 3D first-person weapon rigs,
 * and articulated enemy / boss meshes with glowing weakpoints.
 */

import * as THREE from 'three';
import shieldVert from '../shaders/shield.vert.glsl?raw';
import shieldFrag from '../shaders/shield.frag.glsl?raw';

const textureCache = new Map();
const materialCache = new Map();
const sharedGeo = {};

export function getSharedGeometry(key, factory) {
  if (!sharedGeo[key]) sharedGeo[key] = factory();
  return sharedGeo[key];
}

function makeCanvasTexture(key, drawFn, repeatX = 1, repeatY = 1, size = 256) {
  const cacheKey = `${key}_${repeatX}_${repeatY}_${size}`;
  if (textureCache.has(cacheKey)) return textureCache.get(cacheKey);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(cacheKey, tex);
  return tex;
}

export function getSurfaceMaterial(style, repeatX = 4, repeatY = 4) {
  const key = `mat_${style}_${repeatX}_${repeatY}`;
  if (materialCache.has(key)) return materialCache.get(key);

  const palettes = {
    hospital_tile: { bg: '#212d33', line: '#152026', accent: '#2ee6d6', rough: 0.55, metal: 0.18, grid: 64 },
    hospital_concrete: { bg: '#273138', line: '#1b2329', accent: '#ff5a36', rough: 0.82, metal: 0.12, panel: true },
    asphalt: { bg: '#1b2028', line: '#293240', accent: '#38bdf8', rough: 0.9, metal: 0.08, speck: true },
    cyber_facade: { bg: '#182232', line: '#0e1624', accent: '#2ee6d6', rough: 0.45, metal: 0.55, tech: true },
    metal_grate: { bg: '#23262b', line: '#14161a', accent: '#f59e0b', rough: 0.42, metal: 0.72, grid: 32 },
    tunnel_concrete: { bg: '#2b2521', line: '#1b1714', accent: '#f59e0b', rough: 0.88, metal: 0.15, panel: true },
    industrial_steel: { bg: '#2b2421', line: '#1a1412', accent: '#ff6b35', rough: 0.5, metal: 0.65, hazard: true },
    tactical_steel: { bg: '#1d2732', line: '#111820', accent: '#38bdf8', rough: 0.48, metal: 0.6, panel: true },
    military_bulkhead: { bg: '#24303c', line: '#141d26', accent: '#2ee6d6', rough: 0.52, metal: 0.55, hazard: true },
    bio_soil: { bg: '#182b20', line: '#0e1c14', accent: '#10b981', rough: 0.94, metal: 0.05, speck: true },
    bio_wall: { bg: '#1d3627', line: '#122419', accent: '#34d399', rough: 0.78, metal: 0.14, tech: true },
    lab_clean: { bg: '#253342', line: '#192532', accent: '#facc15', rough: 0.35, metal: 0.3, grid: 64 },
    helix_panel: { bg: '#1d293a', line: '#0f1724', accent: '#facc15', rough: 0.38, metal: 0.65, tech: true },
    desert_sand: { bg: '#4b3b26', line: '#382b1b', accent: '#f59e0b', rough: 0.95, metal: 0.04, speck: true },
    rust_concrete: { bg: '#3e2d23', line: '#291c15', accent: '#f97316', rough: 0.88, metal: 0.25, panel: true },
    arctic_ice: { bg: '#456882', line: '#2c4a63', accent: '#7dd3fc', rough: 0.3, metal: 0.2, grid: 64 },
    lunar_regolith: { bg: '#323842', line: '#222730', accent: '#60a5fa', rough: 0.92, metal: 0.12, speck: true },
    nemesis_obsidian: { bg: '#141016', line: '#26131c', accent: '#ff3b5c', rough: 0.32, metal: 0.75, tech: true },
    nemesis_core: { bg: '#1c0f15', line: '#361522', accent: '#ff3b5c', rough: 0.3, metal: 0.8, tech: true },
  };

  const p = palettes[style] || palettes.tactical_steel;
  const map = makeCanvasTexture(
    style,
    (ctx, s) => {
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, s, s);

      // Subtle weathering noise
      for (let i = 0; i < 420; i++) {
        const x = (i * 73) % s;
        const y = (i * 137) % s;
        const w = 2 + (i % 6);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(x, y, w, w);
      }

      if (p.grid) {
        ctx.strokeStyle = p.line;
        ctx.lineWidth = 3;
        for (let i = 0; i <= s; i += p.grid) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, s);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(s, i);
          ctx.stroke();
        }
        ctx.fillStyle = p.accent;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(6, 6, 8, 8);
        ctx.globalAlpha = 1;
      }

      if (p.panel) {
        ctx.strokeStyle = p.line;
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, s - 8, s - 8);
        ctx.strokeRect(4, s * 0.5, s - 8, s * 0.5 - 4);
        ctx.fillStyle = p.accent;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(14, s * 0.5 - 12, s - 28, 4);
        ctx.globalAlpha = 1;
      }

      if (p.hazard) {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, s - 34, s, 34);
        ctx.fillStyle = p.accent;
        ctx.globalAlpha = 0.72;
        for (let x = -s; x < s * 2; x += 28) {
          ctx.beginPath();
          ctx.moveTo(x, s);
          ctx.lineTo(x + 14, s);
          ctx.lineTo(x + 28, s - 34);
          ctx.lineTo(x + 14, s - 34);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = p.line;
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, s - 4, s - 38);
      }

      if (p.tech) {
        ctx.strokeStyle = p.line;
        ctx.lineWidth = 3;
        ctx.strokeRect(8, 8, s - 16, s - 16);
        ctx.strokeStyle = p.accent;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(16, 48);
        ctx.lineTo(96, 48);
        ctx.lineTo(128, 80);
        ctx.lineTo(s - 20, 80);
        ctx.moveTo(20, s - 56);
        ctx.lineTo(s - 60, s - 56);
        ctx.lineTo(s - 32, s - 28);
        ctx.stroke();
        ctx.fillStyle = p.accent;
        ctx.fillRect(s - 28, 74, 12, 12);
        ctx.fillRect(16, 42, 10, 10);
        ctx.globalAlpha = 1;
      }

      if (p.speck) {
        ctx.fillStyle = p.accent;
        ctx.globalAlpha = 0.14;
        for (let i = 0; i < 24; i++) {
          ctx.fillRect((i * 53) % s, (i * 97) % s, 5, 3);
        }
        ctx.globalAlpha = 1;
      }
    },
    repeatX,
    repeatY,
  );

  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: p.rough,
    metalness: p.metal,
  });
  materialCache.set(key, mat);
  return mat;
}

export function createShieldMaterial(hexColor = 0x2ee6d6, opacity = 0.55) {
  return new THREE.ShaderMaterial({
    vertexShader: shieldVert,
    fragmentShader: shieldFrag,
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uHitFlash: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Build a detailed multi-part 3D first-person viewmodel tailored to any of the 25 weapons.
 */
export function buildWeaponViewModel(weaponDef) {
  const group = new THREE.Group();
  const style = weaponDef.modelStyle || { body: 0x24303b, accent: 0x2ee6d6, barrelLen: 0.55, scope: 'holo' };

  const bodyMat = new THREE.MeshStandardMaterial({
    color: style.body,
    roughness: 0.35,
    metalness: 0.72,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x11161c,
    roughness: 0.3,
    metalness: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: style.accent,
    emissive: style.accent,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.4,
  });

  // Main upper & lower receiver
  const receiverW = style.heavy ? 0.11 : 0.08;
  const receiverH = style.heavy ? 0.12 : 0.095;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(receiverW, receiverH, 0.46), bodyMat);
  receiver.position.set(0, 0, -0.15);
  group.add(receiver);

  // Shroud / handguard
  const shroud = new THREE.Mesh(
    new THREE.BoxGeometry(receiverW * 0.92, receiverH * 0.84, style.barrelLen * 0.72),
    darkMetal,
  );
  shroud.position.set(0, 0.008, -0.35 - style.barrelLen * 0.3);
  group.add(shroud);

  // Barrel assembly (rotary 6-barrel for Vulcan Heavy, dual rail for energy/rail, standard cylindrical otherwise)
  if (style.rotary) {
    const barrelGroup = new THREE.Group();
    barrelGroup.name = 'rotaryBarrels';
    barrelGroup.position.set(0, 0, -0.45);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, style.barrelLen, 8), darkMetal);
      b.rotation.x = Math.PI / 2;
      b.position.set(Math.cos(ang) * 0.032, Math.sin(ang) * 0.032, -style.barrelLen * 0.45);
      barrelGroup.add(b);
    }
    group.add(barrelGroup);
  } else {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(style.heavy ? 0.024 : 0.016, style.heavy ? 0.028 : 0.018, style.barrelLen, 10),
      darkMetal,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.38 - style.barrelLen * 0.5);
    group.add(barrel);
  }

  // Emissive energy rails / tactical accent strips
  const railL = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.012, style.barrelLen * 0.65), accentMat);
  railL.position.set(-receiverW * 0.51, 0.018, -0.32 - style.barrelLen * 0.25);
  const railR = railL.clone();
  railR.position.x = receiverW * 0.51;
  group.add(railL, railR);

  // Magazine or Drum
  if (style.drum) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.11, 14), darkMetal);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(0, -0.075, -0.22);
    group.add(drum);
  } else {
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.16, 0.085), darkMetal);
    mag.position.set(0, -0.11, -0.24);
    mag.rotation.x = 0.2;
    group.add(mag);
  }

  // Grip + tactical stock
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.13, 0.06), darkMetal);
  grip.position.set(0, -0.095, 0.02);
  grip.rotation.x = -0.24;
  group.add(grip);

  // Optic / Scope
  if (style.scope === 'sniper' || style.scope === 'acog') {
    const scopeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.022, style.scope === 'sniper' ? 0.3 : 0.18, 12),
      darkMetal,
    );
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.085, -0.15);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.021, 12), accentMat);
    lens.position.set(0, 0.085, style.scope === 'sniper' ? -0.302 : -0.242);
    lens.rotation.y = Math.PI;
    group.add(scopeTube, lens);
  } else if (style.scope === 'holo' || style.scope === 'reflex') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.048, 0.075), darkMetal);
    frame.position.set(0, 0.072, -0.14);
    const reticle = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.024), accentMat);
    reticle.position.set(0, 0.074, -0.14);
    group.add(frame, reticle);
  }

  // Core crystal glow for Mythic Eternity Weapon
  if (style.coreGlow) {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), accentMat);
    core.name = 'energyCore';
    core.position.set(0, 0.03, -0.34);
    group.add(core);
  }

  // Muzzle anchor + dynamic flash cone
  const muzzlePos = new THREE.Vector3(0, 0.018, -0.4 - style.barrelLen);
  const flashMat = new THREE.MeshBasicMaterial({
    color: weaponDef.bulletColor || 0xffd27a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 6), flashMat);
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.copy(muzzlePos).add(new THREE.Vector3(0, 0, -0.12));
  muzzleFlash.name = 'muzzleFlash';
  group.add(muzzleFlash);

  group.userData.muzzleOffset = muzzlePos;
  return group;
}

/**
 * Build a detailed articulated multi-part 3D mesh for any enemy archetype or Boss,
 * explicitly tagging `userData.hitZone = 'head' | 'body' | 'weakpoint'` for precise FPS raycasting.
 */
export function buildCombatantMesh(def, isBoss = false) {
  const root = new THREE.Group();
  const s = def.scale || 1;
  const primaryMat = new THREE.MeshStandardMaterial({
    color: def.colors.primary,
    roughness: 0.45,
    metalness: def.bodyType === 'humanoid_hunched' ? 0.18 : 0.68,
    transparent: Boolean(def.stealthOpacity),
    opacity: def.stealthOpacity || 1,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: def.colors.armor,
    roughness: 0.35,
    metalness: 0.78,
    transparent: Boolean(def.stealthOpacity),
    opacity: def.stealthOpacity || 1,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: def.colors.glow,
    emissive: def.colors.glow,
    emissiveIntensity: isBoss ? 2.4 : 1.8,
    roughness: 0.2,
  });

  const tag = (mesh, zone) => {
    mesh.userData.hitZone = zone;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  if (def.bodyType === 'drone') {
    // Hovering cyber-drone with central eye core and twin thruster pods
    const hull = tag(new THREE.Mesh(new THREE.OctahedronGeometry(0.55 * s, 1), armorMat), 'body');
    const ring = tag(new THREE.Mesh(new THREE.TorusGeometry(0.72 * s, 0.08 * s, 8, 16), primaryMat), 'body');
    ring.rotation.x = Math.PI / 2;
    const eye = tag(new THREE.Mesh(new THREE.SphereGeometry(0.24 * s, 10, 10), glowMat), 'head');
    eye.position.set(0, 0, 0.44 * s);
    const wingL = tag(new THREE.Mesh(new THREE.BoxGeometry(0.65 * s, 0.1 * s, 0.26 * s), primaryMat), 'body');
    wingL.position.set(-0.7 * s, 0.1 * s, 0);
    const wingR = wingL.clone();
    wingR.position.x = 0.7 * s;
    root.add(hull, ring, eye, wingL, wingR);
    root.userData.coreMesh = eye;
    root.userData.spinPart = ring;
  } else if (def.bodyType === 'spider') {
    // 6-legged mechanical spider with mounted turret & glowing abdomen core
    const chassis = tag(new THREE.Mesh(new THREE.BoxGeometry(0.95 * s, 0.42 * s, 1.15 * s), armorMat), 'body');
    chassis.position.y = 0.65 * s;
    const turret = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.36 * s, 0.32 * s, 10), primaryMat), 'head');
    turret.position.set(0, 1.02 * s, 0.1 * s);
    const eye = tag(new THREE.Mesh(new THREE.SphereGeometry(0.22 * s, 10, 10), glowMat), 'head');
    eye.position.set(0, 1.02 * s, 0.42 * s);
    root.add(chassis, turret, eye);
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const idx = i % 3;
      const leg = tag(new THREE.Mesh(new THREE.BoxGeometry(0.78 * s, 0.11 * s, 0.12 * s), primaryMat), 'body');
      leg.position.set(side * 0.72 * s, 0.42 * s, (idx - 1) * 0.44 * s);
      leg.rotation.z = side * -0.58;
      root.add(leg);
    }
    root.userData.coreMesh = eye;
  } else if (def.bodyType === 'quadruped') {
    const body = tag(new THREE.Mesh(new THREE.BoxGeometry(0.75 * s, 0.48 * s, 1.3 * s), primaryMat), 'body');
    body.position.y = 0.65 * s;
    const head = tag(new THREE.Mesh(new THREE.BoxGeometry(0.52 * s, 0.42 * s, 0.56 * s), armorMat), 'head');
    head.position.set(0, 0.85 * s, 0.78 * s);
    const eye = tag(new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.12 * s, 0.1 * s), glowMat), 'head');
    eye.position.set(0, 0.9 * s, 1.05 * s);
    root.add(body, head, eye);
    for (const lx of [-0.32, 0.32]) {
      for (const lz of [-0.46, 0.46]) {
        const leg = tag(new THREE.Mesh(new THREE.BoxGeometry(0.16 * s, 0.58 * s, 0.16 * s), armorMat), 'body');
        leg.position.set(lx * s, 0.3 * s, lz * s);
        root.add(leg);
      }
    }
    root.userData.coreMesh = eye;
  } else {
    // Articulated humanoid / juggernaut / phantom / boss mech
    const isHeavy = def.bodyType === 'juggernaut' || isBoss;
    const torsoW = (isHeavy ? 0.92 : 0.64) * s;
    const torsoH = (isHeavy ? 0.95 : 0.78) * s;

    const legL = tag(new THREE.Mesh(new THREE.BoxGeometry(0.22 * s, 0.82 * s, 0.24 * s), primaryMat), 'body');
    legL.position.set(-0.2 * s, 0.42 * s, 0);
    legL.name = 'legL';
    const legR = legL.clone();
    legR.position.x = 0.2 * s;
    legR.name = 'legR';

    const torso = tag(new THREE.Mesh(new THREE.BoxGeometry(torsoW, torsoH, 0.46 * s), armorMat), 'body');
    torso.position.y = 1.24 * s;

    // Shoulder pauldrons for tactical silhouette
    const pauldronL = tag(new THREE.Mesh(new THREE.BoxGeometry(0.28 * s, 0.32 * s, 0.44 * s), primaryMat), 'body');
    pauldronL.position.set(-(torsoW * 0.5 + 0.14 * s), 1.54 * s, 0);
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = torsoW * 0.5 + 0.14 * s;

    const armL = tag(new THREE.Mesh(new THREE.BoxGeometry(0.2 * s, 0.72 * s, 0.22 * s), primaryMat), 'body');
    armL.position.set(-(torsoW * 0.5 + 0.14 * s), 1.12 * s, 0.15 * s);
    armL.rotation.x = -0.5;
    const armR = armL.clone();
    armR.position.x = torsoW * 0.5 + 0.14 * s;

    // Weapon held in right hand
    const gun = tag(new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.14 * s, 0.72 * s), armorMat), 'body');
    gun.position.set(torsoW * 0.5 + 0.14 * s, 1.05 * s, 0.55 * s);

    // Head + glowing visor weakpoint
    const head = tag(new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.42 * s, 0.42 * s), armorMat), 'head');
    head.position.set(0, 1.88 * s, 0.04 * s);
    const visor = tag(new THREE.Mesh(new THREE.BoxGeometry(0.36 * s, 0.12 * s, 0.08 * s), glowMat), 'head');
    visor.position.set(0, 1.9 * s, 0.25 * s);

    // Chest reactor weakpoint (prominent on Bosses & Heavy units)
    const core = tag(
      new THREE.Mesh(new THREE.OctahedronGeometry((isBoss ? 0.28 : 0.14) * s, 0), glowMat),
      isBoss ? 'weakpoint' : 'body',
    );
    core.position.set(0, 1.32 * s, 0.26 * s);

    root.add(legL, legR, torso, pauldronL, pauldronR, armL, armR, gun, head, visor, core);
    root.userData.legL = legL;
    root.userData.legR = legR;
    root.userData.coreMesh = core;

    if (isBoss) {
      // Halo energy ring / twin shoulder cannons for unmistakable boss presence
      const halo = tag(new THREE.Mesh(new THREE.TorusGeometry(0.88 * s, 0.07 * s, 10, 24), glowMat), 'weakpoint');
      halo.position.set(0, 1.65 * s, -0.25 * s);
      const cannonL = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.14 * s, 0.9 * s, 10), armorMat), 'body');
      cannonL.rotation.x = Math.PI / 2;
      cannonL.position.set(-(torsoW * 0.5 + 0.25 * s), 1.85 * s, 0.28 * s);
      const cannonR = cannonL.clone();
      cannonR.position.x = torsoW * 0.5 + 0.25 * s;
      root.add(halo, cannonL, cannonR);
      root.userData.spinPart = halo;
    }
  }

  // Optional Fresnel holographic energy shield mesh
  if (def.hasShield || isBoss) {
    const shieldMat = createShieldMaterial(def.colors.glow, isBoss ? 0.45 : 0.35);
    const shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.35 * s, 16, 12), shieldMat);
    shieldMesh.position.y = 1.2 * s;
    shieldMesh.visible = Boolean(def.hasShield);
    shieldMesh.userData.isShield = true;
    root.add(shieldMesh);
    root.userData.shieldMesh = shieldMesh;
    root.userData.shieldMat = shieldMat;
  }

  return root;
}

/**
 * Create detailed interactive 3D world props (terminals, secret loot caches, blast doors, med bays).
 */
export function buildInteractiveProp(type, accentHex = 0x2ee6d6) {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.72 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });

  if (type === 'terminal') {
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.25, 0.55), baseMat);
    pedestal.position.y = 0.625;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.08), glowMat);
    screen.position.set(0, 1.48, 0.1);
    screen.rotation.x = -0.35;
    const holoRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 8, 20), glowMat);
    holoRing.rotation.x = Math.PI / 2;
    holoRing.position.y = 2.05;
    holoRing.name = 'beacon';
    g.add(pedestal, screen, holoRing);
  } else if (type === 'cache') {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 0.75), baseMat);
    crate.position.y = 0.31;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.12, 0.78), glowMat);
    lid.position.y = 0.66;
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glowMat);
    beacon.position.y = 1.28;
    beacon.name = 'beacon';
    g.add(crate, lid, beacon);
  } else if (type === 'door') {
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 0.8), baseMat);
    frameL.position.set(-2.35, 2.2, 0);
    const frameR = frameL.clone();
    frameR.position.x = 2.35;
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.5, 0.85), baseMat);
    topBeam.position.set(0, 4.35, 0);
    const shieldMat = createShieldMaterial(0xff5a36, 0.72);
    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.0), shieldMat);
    barrier.position.set(0, 2.05, 0);
    barrier.name = 'doorBarrier';
    g.add(frameL, frameR, topBeam, barrier);
    g.userData.barrierMat = shieldMat;
  } else if (type === 'loot_drop') {
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), glowMat);
    orb.position.y = 0.55;
    orb.name = 'beacon';
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 6, 16), glowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.12;
    g.add(orb, ring);
  }

  return g;
}
