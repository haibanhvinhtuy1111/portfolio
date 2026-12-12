/**
 * AudioManager — Procedural Web Audio API Sound Engine & Adaptive Combat Synth.
 * Synthesizes distinct weapon fire per class, surface footsteps, reloads, hitmarkers,
 * headshots, explosions, enemy growls, alerts, zone ambiance, and boss battle pulse.
 */

export class AudioManager {
  constructor(saveManager) {
    this.saveManager = saveManager;
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.noiseBuffer = null;
    this.ambientNodes = null;
    this.bossMusicInterval = null;
    this.muted = false;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this._createNoiseBuffer();
      this.syncVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = sr * 1.5;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  syncVolumes() {
    if (!this.ctx || !this.masterGain) return;
    const s = this.saveManager.data.settings;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : s.masterVolume, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(s.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(s.musicVolume, now, 0.04);
  }

  playUiClick(pitch = 680) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.55, now + 0.055);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playWeaponFire(profile = 'rifle_tactical') {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Noise burst for transient crack
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const nGain = this.ctx.createGain();

    // Tonal body oscillator
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();

    let dur = 0.14;
    let freqStart = 180;
    let freqEnd = 42;
    let filterFreq = 1800;
    let oscType = 'sawtooth';
    let gainLevel = 0.32;

    switch (profile) {
      case 'rifle_suppressed':
        dur = 0.09;
        freqStart = 280;
        freqEnd = 90;
        filterFreq = 1100;
        gainLevel = 0.18;
        break;
      case 'smg_rapid':
      case 'smg_plasma':
        dur = 0.08;
        freqStart = profile === 'smg_plasma' ? 620 : 250;
        freqEnd = 95;
        filterFreq = 2400;
        gainLevel = 0.22;
        break;
      case 'sniper_heavy':
        dur = 0.32;
        freqStart = 150;
        freqEnd = 28;
        filterFreq = 1400;
        gainLevel = 0.5;
        break;
      case 'railgun':
        dur = 0.38;
        oscType = 'square';
        freqStart = 1450;
        freqEnd = 110;
        filterFreq = 4200;
        gainLevel = 0.45;
        break;
      case 'shotgun_pump':
      case 'shotgun_heavy':
        dur = 0.28;
        freqStart = 120;
        freqEnd = 30;
        filterFreq = 950;
        gainLevel = 0.52;
        break;
      case 'mg_heavy':
      case 'minigun':
        dur = 0.11;
        freqStart = 160;
        freqEnd = 52;
        filterFreq = 1650;
        gainLevel = 0.28;
        break;
      case 'plasma_rifle':
      case 'helix_burst':
      case 'energy_pulse':
        dur = 0.16;
        oscType = 'sine';
        freqStart = 920;
        freqEnd = 160;
        filterFreq = 3200;
        gainLevel = 0.3;
        break;
      case 'arc_zap':
        dur = 0.2;
        oscType = 'sawtooth';
        freqStart = 1680;
        freqEnd = 240;
        filterFreq = 4800;
        gainLevel = 0.34;
        break;
      case 'laser_beam':
      case 'laser_heavy':
        dur = 0.14;
        oscType = 'triangle';
        freqStart = 1250;
        freqEnd = 580;
        filterFreq = 5000;
        gainLevel = 0.28;
        break;
      case 'cryo_stream':
        dur = 0.12;
        oscType = 'sine';
        freqStart = 1800;
        freqEnd = 900;
        filterFreq = 6000;
        gainLevel = 0.16;
        break;
      case 'rocket_launch':
      case 'grenade_thump':
        dur = 0.34;
        oscType = 'triangle';
        freqStart = 130;
        freqEnd = 36;
        filterFreq = 700;
        gainLevel = 0.48;
        break;
      case 'gravity_pulse':
      case 'eternity_pulse':
        dur = 0.28;
        oscType = 'sine';
        freqStart = 520;
        freqEnd = 58;
        filterFreq = 2600;
        gainLevel = 0.42;
        break;
      default:
        break;
    }

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = 0.8;

    nGain.gain.setValueAtTime(gainLevel, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + dur + 0.02);

    osc.type = oscType;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);
    oGain.gain.setValueAtTime(gainLevel * 0.85, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(oGain);
    oGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playReload() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const times = [0, 0.28, 0.52];
    const freqs = [420, 620, 880];
    times.forEach((offset, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freqs[i], now + offset);
      g.gain.setValueAtTime(0.09, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    });
  }

  playFootstep(surface = 'concrete') {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    const freqMap = {
      tile: 1100,
      concrete: 520,
      metal: 1850,
      snow: 380,
      organic: 440,
    };
    filter.type = 'bandpass';
    filter.frequency.value = (freqMap[surface] || 600) * (0.9 + Math.random() * 0.2);
    filter.Q.value = surface === 'metal' ? 3.5 : 1.2;

    g.gain.setValueAtTime(0.085, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.085);
  }

  playHitMarker(isHeadshot = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isHeadshot ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(isHeadshot ? 1650 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 2400 : 480, now + 0.08);
    g.gain.setValueAtTime(isHeadshot ? 0.22 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playExplosion() {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(60, now + 0.65);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.6, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    noise.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.72);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    sg.gain.setValueAtTime(0.55, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.6);
  }

  playSkillActivate() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.28);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  playEnemyAlert(isMechanical = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isMechanical ? 'square' : 'sawtooth';
    osc.frequency.setValueAtTime(isMechanical ? 740 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(isMechanical ? 420 : 95, now + 0.22);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playPlayerDamage() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.16);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playAlertSiren() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.linearRampToValueAtTime(840, now + 0.25);
    osc.frequency.linearRampToValueAtTime(520, now + 0.5);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  startAmbient(baseFreq = 56) {
    this.stopAmbient();
    if (!this.ctx) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.value = baseFreq;
    osc2.frequency.value = baseFreq * 1.498;
    lp.type = 'lowpass';
    lp.frequency.value = 190;
    g.gain.value = 0.08;

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    osc1.start();
    osc2.start();
    this.ambientNodes = { osc1, osc2, g };
  }

  stopAmbient() {
    if (!this.ambientNodes) return;
    try {
      this.ambientNodes.osc1.stop();
      this.ambientNodes.osc2.stop();
    } catch {
      // Ignore already stopped oscillators
    }
    this.ambientNodes = null;
  }

  startBossMusic(bpm = 132) {
    this.stopBossMusic();
    if (!this.ctx) return;
    const notes = [55, 55, 65.4, 55, 73.4, 55, 82.4, 65.4];
    let step = 0;
    const stepMs = Math.round((60000 / bpm) / 2);

    this.bossMusicInterval = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = notes[step % notes.length];
      step++;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(step % 4 === 0 ? 520 : 280, now);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + stepMs / 1000);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + stepMs / 1000 + 0.02);
    }, stepMs);
  }

  stopBossMusic() {
    if (this.bossMusicInterval) {
      window.clearInterval(this.bossMusicInterval);
      this.bossMusicInterval = null;
    }
  }
}
