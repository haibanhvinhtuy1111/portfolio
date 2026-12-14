/**
 * TrackRenderer — High-DPI 60 FPS Canvas 2D Street-Circuit Motorcycle Race Renderer.
 * Renders midnight parallax skyline, dynamic multi-lane racing tarmac, detailed multi-part
 * sportbikes with spinning wheels, exhaust Nitro flames, wheelies, headlight beams,
 * TikTok viewer avatar badges, track status callouts, start lights, and victory fireworks.
 */

export class TrackRenderer {
  constructor(canvas, raceEngine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = raceEngine;

    this.width = 960;
    this.height = 540;
    this.dpr = 1;
    this.scrollOffset = 0;
    this.time = 0;

    // Pooled particle array (exhaust smoke, nitro flames, podium fireworks)
    this.particles = [];
    this.fireworkCooldown = 0;

    // Static skyline building geometry seeded once
    this.buildings = Array.from({ length: 26 }, (_, i) => ({
      x: i * 68,
      w: 36 + ((i * 23) % 34),
      h: 28 + ((i * 41) % 68),
      litColor: i % 3 === 0 ? '#00F0FF' : i % 3 === 1 ? '#FFB703' : '#FF2A54',
    }));

    this.resize();
  }

  resize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(300, Math.floor(rect.width));
    this.height = Math.max(260, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  spawnFireworksBurst() {
    const colors = ['#FF2A54', '#00F0FF', '#FFB703', '#10B981', '#FACC15', '#FFFFFF'];
    const cx = this.width * (0.2 + Math.random() * 0.6);
    const cy = this.height * (0.14 + Math.random() * 0.36);
    const color = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 70 + Math.random() * 160;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.9 + Math.random() * 0.5,
        maxLife: 1.4,
        size: 2.2 + Math.random() * 2.8,
        color,
        gravity: 130,
      });
    }
  }

  _spawnExhaustParticle(x, y, isNitro) {
    if (this.particles.length > 260) return;
    this.particles.push({
      x,
      y: y + (Math.random() - 0.5) * 4,
      vx: -(110 + Math.random() * (isNitro ? 190 : 80)),
      vy: (Math.random() - 0.5) * (isNitro ? 36 : 22),
      life: isNitro ? 0.24 : 0.34,
      maxLife: isNitro ? 0.24 : 0.34,
      size: isNitro ? 4.5 + Math.random() * 3.5 : 3 + Math.random() * 3.5,
      color: isNitro ? (Math.random() < 0.5 ? '#00F0FF' : '#FF6B2B') : 'rgba(180,196,214,0.45)',
      gravity: isNitro ? 0 : -15,
    });
  }

  render(dt) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const eng = this.engine;
    this.time += dt;

    // Road motion speed depends on phase
    const roadSpeed =
      eng.phase === 'RACING' ? 460 : eng.phase === 'COUNTDOWN' ? 65 : eng.phase === 'PODIUM' ? 110 : 28;
    this.scrollOffset = (this.scrollOffset + roadSpeed * dt) % 10000;

    // Track geometry metrics (adapts smoothly to both 9:16 portrait & 16:9 desktop!)
    const skyHeight = Math.max(92, Math.min(132, h * 0.21));
    const kerbH = 10;
    const trackTop = skyHeight + kerbH;
    const trackBottom = h - 18 - kerbH;
    const trackHeight = Math.max(140, trackBottom - trackTop);

    const startX = Math.max(46, w * 0.11);
    const finishX = w - Math.max(52, w * 0.1);
    const trackSpan = Math.max(130, finishX - startX);

    // 1. Midnight Sky Gradient & City Skyline Parallax
    this._drawSkyline(ctx, w, skyHeight);

    // 2. Asphalt Highway Surface & Distance Markers
    this._drawTrackSurface(ctx, w, h, trackTop, trackBottom, trackHeight, kerbH, startX, finishX, trackSpan);

    // 3. Draw Racers (sorted top-to-bottom by Y lane with generous top/bottom curb clearance)
    const racers = eng.racers;
    const count = Math.max(1, racers.length);
    const ranked = eng.getRankedRacers();
    const rankMap = new Map(ranked.map((r, idx) => [r.id, idx + 1]));

    const topPad = 48;
    const bottomPad = 28;
    const usableH = Math.max(60, trackHeight - topPad - bottomPad);
    const laneH = usableH / Math.max(4, Math.min(count, 12));
    const bikeScale = Math.max(0.56, Math.min(1.02, laneH / 48));

    if (racers.length === 0) {
      this._drawEmptyLobbyPrompt(ctx, w, trackTop + trackHeight * 0.5);
    } else {
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        const slotY =
          count === 1
            ? trackTop + trackHeight * 0.52
            : trackTop + topPad + (usableH * i) / Math.max(1, count - 1);
        const bikeX = startX + r.progress * trackSpan;
        const rank = rankMap.get(r.id) || i + 1;

        // Emit exhaust smoke & Nitro flames while racing or revving in countdown
        if (eng.phase === 'RACING' && !r.finished) {
          const isNitro = r.boostTimer > 0 || r.wheelieTimer > 0;
          if (Math.random() < (isNitro ? 0.85 : 0.35)) {
            this._spawnExhaustParticle(bikeX - 24 * bikeScale, slotY + 4 * bikeScale, isNitro);
          }
        } else if (eng.phase === 'COUNTDOWN' && Math.random() < 0.2) {
          this._spawnExhaustParticle(bikeX - 24 * bikeScale, slotY + 4 * bikeScale, false);
        }

        this._drawMotorcycle(ctx, r, bikeX, slotY, bikeScale, rank, eng.phase === 'RACING', w);
      }
    }

    // 4. Particles (Smoke, Nitro Sparks, Fireworks)
    if (eng.phase === 'PODIUM') {
      this.fireworkCooldown -= dt;
      if (this.fireworkCooldown <= 0) {
        this.fireworkCooldown = 0.55 + Math.random() * 0.45;
        this.spawnFireworksBurst();
      }
    }
    this._updateAndDrawParticles(ctx, dt);

    // 5. Countdown Traffic Gate Lights Overlay on Canvas
    if (eng.phase === 'COUNTDOWN') {
      this._drawCountdownGate(ctx, w, trackTop + trackHeight * 0.48, eng.phaseTimer);
    }
  }

  _drawSkyline(ctx, w, skyHeight) {
    const grad = ctx.createLinearGradient(0, 0, 0, skyHeight);
    grad.addColorStop(0, '#070A10');
    grad.addColorStop(1, '#121A2A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, skyHeight);

    // Stadium floodlight cones sweeping sky
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const sx = (w * (i + 0.5)) / 4;
      const sway = Math.sin(this.time * 0.7 + i * 1.4) * 34;
      const beam = ctx.createLinearGradient(sx, skyHeight, sx + sway, 0);
      beam.addColorStop(0, 'rgba(0, 240, 255, 0.14)');
      beam.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(sx - 12, skyHeight);
      ctx.lineTo(sx + 12, skyHeight);
      ctx.lineTo(sx + sway + 48, 0);
      ctx.lineTo(sx + sway - 48, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Parallax buildings
    const shift = (this.scrollOffset * 0.16) % (this.buildings.length * 68);
    ctx.fillStyle = '#0B101C';
    for (let pass = 0; pass < 2; pass++) {
      for (const b of this.buildings) {
        const bx = b.x - shift + pass * this.buildings.length * 68;
        if (bx + b.w < -10 || bx > w + 10) continue;
        const bh = Math.min(skyHeight - 10, b.h);
        const by = skyHeight - bh;
        ctx.fillStyle = '#0D1422';
        ctx.fillRect(bx, by, b.w, bh);
        // Roof accent strip
        ctx.fillStyle = b.litColor;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(bx + 3, by + 2, b.w - 6, 2.5);
        ctx.globalAlpha = 1;
      }
    }

    // Horizon highway fence glow
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, skyHeight - 4, w, 4);
  }

  _drawTrackSurface(ctx, w, h, trackTop, trackBottom, trackHeight, kerbH, startX, finishX, trackSpan) {
    // Bottom spectator dark apron
    ctx.fillStyle = '#090C12';
    ctx.fillRect(0, trackBottom + kerbH, w, h - (trackBottom + kerbH));

    // Asphalt gradient
    const roadGrad = ctx.createLinearGradient(0, trackTop, 0, trackBottom);
    roadGrad.addColorStop(0, '#141923');
    roadGrad.addColorStop(0.5, '#191F2C');
    roadGrad.addColorStop(1, '#121620');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, trackTop, w, trackHeight);

    // Top & bottom MotoGP red-and-white curbs scrolling cleanly
    const kerbW = 28;
    const kerbShift = this.scrollOffset % (kerbW * 2);
    for (let x = -kerbW * 2; x < w + kerbW * 2; x += kerbW) {
      const idx = Math.floor((x + kerbShift) / kerbW);
      ctx.fillStyle = idx % 2 === 0 ? '#FF2A54' : '#F1F5F9';
      ctx.fillRect(x - (kerbShift % kerbW), trackTop - kerbH, kerbW, kerbH);
      ctx.fillRect(x - (kerbShift % kerbW), trackBottom, kerbW, kerbH);
    }

    // Dashed racing lane lines scrolling smoothly
    const lanes = Math.max(4, Math.min(10, this.engine.racers.length || 5));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([22, 26]);
    ctx.lineDashOffset = this.scrollOffset;
    for (let i = 1; i < lanes; i++) {
      const y = trackTop + (trackHeight * i) / lanes;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Distance markers (25%, 50%, 75%) placed neatly in bottom apron below curb
    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const apronY = trackBottom + kerbH + 9;
    for (const mark of [0.25, 0.5, 0.75]) {
      const mx = startX + trackSpan * mark;
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mx, trackTop);
      ctx.lineTo(mx, trackBottom);
      ctx.stroke();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.fillText(`${Math.round(mark * 100)}%`, mx, apronY);
    }

    // Start Gate Line & Sky-Clear Label
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(startX - 2, trackTop, 4, trackHeight);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText('START', startX, trackTop - kerbH - 9);

    // Checkered Finish Line & Sky-Clear Label
    const sq = 8;
    const cols = 2;
    const rows = Math.ceil(trackHeight / sq);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#FFFFFF' : '#0B0E14';
        ctx.fillRect(finishX + c * sq, trackTop + r * sq, sq, Math.min(sq, trackBottom - (trackTop + r * sq)));
      }
    }
    ctx.fillStyle = '#FFB703';
    ctx.fillText('ĐÍCH', finishX + 8, trackTop - kerbH - 9);
  }

  _drawMotorcycle(ctx, r, x, y, scale, rank, isRacing, canvasWidth) {
    ctx.save();
    ctx.translate(x, y);

    const isNitro = r.boostTimer > 0 || r.wheelieTimer > 0;
    const vibrateY = isRacing && !r.finished ? Math.sin(this.time * 42 + r.wavePhase) * 1.1 : 0;
    ctx.translate(0, vibrateY);

    // Ground contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0, 12 * scale, 26 * scale, 6 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rotate around rear wheel axle for authentic wheelie pitch!
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-16, 4);
    ctx.rotate(r.wheelieAngle);
    ctx.translate(16, -4);

    // Headlight beam sweeping forward
    const hl = ctx.createLinearGradient(22, -4, 92, -4);
    hl.addColorStop(0, 'rgba(255, 245, 200, 0.42)');
    hl.addColorStop(1, 'rgba(255, 245, 200, 0)');
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.moveTo(22, -7);
    ctx.lineTo(94, -18);
    ctx.lineTo(94, 10);
    ctx.lineTo(22, 0);
    ctx.closePath();
    ctx.fill();

    // Nitro exhaust flame jet
    if (isNitro) {
      const flameLen = 22 + Math.sin(this.time * 60) * 8;
      const fg = ctx.createLinearGradient(-24, 3, -24 - flameLen, 3);
      fg.addColorStop(0, '#FFFFFF');
      fg.addColorStop(0.35, '#00F0FF');
      fg.addColorStop(1, 'rgba(255, 90, 54, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-24 - flameLen, 4);
      ctx.lineTo(-22, 8);
      ctx.closePath();
      ctx.fill();
    }

    // Rear & Front Tires with rotating spokes
    for (const wx of [-17, 18]) {
      ctx.fillStyle = '#090B10';
      ctx.beginPath();
      ctx.arc(wx, 5, 9.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = r.livery.wheel;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wx, 5, 6, 0, Math.PI * 2);
      ctx.stroke();

      // Spinning alloy spokes
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.2;
      for (let sp = 0; sp < 3; sp++) {
        const a = r.wheelAngle + (sp * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(wx - Math.cos(a) * 5.2, 5 - Math.sin(a) * 5.2);
        ctx.lineTo(wx + Math.cos(a) * 5.2, 5 + Math.sin(a) * 5.2);
        ctx.stroke();
      }
    }

    // Exhaust muffler pipe
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-6, 5);
    ctx.lineTo(-24, 2);
    ctx.stroke();

    // Sportbike Chassis / Fairing
    ctx.fillStyle = r.livery.body;
    ctx.beginPath();
    ctx.moveTo(-21, -2);
    ctx.lineTo(-4, -9);
    ctx.lineTo(14, -10);
    ctx.lineTo(26, -2);
    ctx.lineTo(15, 4);
    ctx.lineTo(-12, 4);
    ctx.closePath();
    ctx.fill();

    // Racing livery highlight stripe
    ctx.fillStyle = r.livery.stripe;
    ctx.beginPath();
    ctx.moveTo(-12, -3);
    ctx.lineTo(12, -7);
    ctx.lineTo(22, -2);
    ctx.lineTo(10, -1);
    ctx.closePath();
    ctx.fill();

    // Front forks & tinted windshield
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(11, -9);
    ctx.lineTo(18, 5);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0, 240, 255, 0.55)';
    ctx.beginPath();
    ctx.moveTo(12, -10);
    ctx.lineTo(19, -15);
    ctx.lineTo(24, -7);
    ctx.closePath();
    ctx.fill();

    // Rider crouched in MotoGP racing tuck
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.ellipse(-2, -12, 10, 5.2, -0.22, 0, Math.PI * 2);
    ctx.fill();

    // Helmet + aerodynamic visor
    ctx.fillStyle = r.livery.helmet;
    ctx.beginPath();
    ctx.arc(8, -17, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(10.5, -17, 3.2, -0.7, 0.7);
    ctx.fill();

    ctx.restore(); // End bike wheelie transform

    // Floating Viewer Nameplate & Avatar Pill cleanly clamped inside canvas bounds
    const badgeY = -27 * scale;
    const isLeader = rank === 1 && isRacing;
    const label = `${isLeader ? '★ #1 ' : `#${rank} `}${r.nickname.slice(0, 14)}`;

    ctx.font = '700 11px "Be Vietnam Pro", sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = textW + 30;
    const pillH = 22;
    const minPillX = 6 - x;
    const maxPillX = canvasWidth - pillW - 6 - x;
    const pillX = Math.max(minPillX, Math.min(maxPillX, -pillW * 0.5));
    const pillY = badgeY - pillH * 0.5;

    ctx.fillStyle = isLeader ? 'rgba(22, 20, 12, 0.94)' : 'rgba(11, 16, 26, 0.92)';
    ctx.strokeStyle = isNitro ? '#00F0FF' : isLeader ? '#FFB703' : r.livery.body;
    ctx.lineWidth = isLeader || isNitro ? 1.8 : 1.25;
    this._roundRect(ctx, pillX, pillY, pillW, pillH, 11);
    ctx.fill();
    ctx.stroke();

    // High-Contrast Viewer Avatar Circle inside pill
    const avX = pillX + 11;
    const avY = badgeY;
    ctx.save();
    ctx.beginPath();
    ctx.arc(avX, avY, 8.5, 0, Math.PI * 2);
    ctx.clip();
    if (r.avatarImg && r.avatarImg.complete && r.avatarImg.naturalWidth > 0) {
      ctx.drawImage(r.avatarImg, avX - 8.5, avY - 8.5, 17, 17);
    } else {
      ctx.fillStyle = r.livery.body;
      ctx.fillRect(avX - 9, avY - 9, 18, 18);
      const brightBody = ['#FFB703', '#00D9FF', '#22D3EE', '#84CC16', '#FACC15'].includes(r.livery.body);
      ctx.fillStyle = brightBody ? '#0B0E14' : '#FFFFFF';
      ctx.font = '800 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(r.initials, avX, avY + 0.5);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(avX, avY, 8.5, 0, Math.PI * 2);
    ctx.stroke();

    // Viewer Name Text
    ctx.fillStyle = isLeader ? '#FFD166' : '#F8FAFC';
    ctx.font = '700 11px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + 23, badgeY + 0.5);

    // Floating live Event / Gift Status Callout (clamped cleanly with pill center)
    if (r.statusTimer > 0 && r.statusText) {
      const centerX = pillX + pillW * 0.5;
      ctx.font = '800 10px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isNitro ? '#00F0FF' : '#FFB703';
      ctx.fillText(r.statusText, centerX, badgeY - 16);
    }

    ctx.restore();
  }

  _drawEmptyLobbyPrompt(ctx, w, cy) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const title = '🏍️ TẶNG QUÀ ĐỂ LÊN XE VÀO ĐƯỜNG ĐUA!';
    const sub = 'Mỗi quà tặng đưa bạn vào vạch xuất phát — Random người thắng!';

    const small = w < 520;
    ctx.font = small ? '800 13px "Be Vietnam Pro", sans-serif' : '800 15.5px "Be Vietnam Pro", sans-serif';
    const titleW = ctx.measureText(title).width;
    ctx.font = small ? '500 11px "Be Vietnam Pro", sans-serif' : '500 12px "Be Vietnam Pro", sans-serif';
    const subW = ctx.measureText(sub).width;

    const boxW = Math.min(w - 24, Math.max(titleW, subW) + 36);
    ctx.fillStyle = 'rgba(11, 16, 26, 0.86)';
    ctx.strokeStyle = 'rgba(255, 42, 84, 0.65)';
    ctx.lineWidth = 1.6;
    this._roundRect(ctx, (w - boxW) / 2, cy - 36, boxW, 72, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = small ? '800 13px "Be Vietnam Pro", sans-serif' : '800 15.5px "Be Vietnam Pro", sans-serif';
    ctx.fillText(title, w / 2, cy - 10, boxW - 22);
    ctx.fillStyle = '#94A3B8';
    ctx.font = small ? '500 11px "Be Vietnam Pro", sans-serif' : '500 12px "Be Vietnam Pro", sans-serif';
    ctx.fillText(sub, w / 2, cy + 14, boxW - 22);
    ctx.restore();
  }

  _drawCountdownGate(ctx, w, cy, timer) {
    const sec = Math.max(1, Math.ceil(timer));
    const text = `XUẤT PHÁT SAU ${sec}s`;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 30px "Barlow Condensed", sans-serif';
    const textW = ctx.measureText(text).width;
    const boxW = Math.min(w - 28, Math.max(225, textW + 48));
    const boxH = 104;

    ctx.fillStyle = 'rgba(10, 14, 22, 0.92)';
    ctx.strokeStyle = sec <= 3 ? '#FF2A54' : '#00F0FF';
    ctx.lineWidth = 2.2;
    this._roundRect(ctx, (w - boxW) / 2, cy - boxH / 2, boxW, boxH, 14);
    ctx.fill();
    ctx.stroke();

    // 3 Race Start Lights
    for (let i = 0; i < 3; i++) {
      const lx = w / 2 + (i - 1) * 38;
      const ly = cy - 24;
      const lit = sec <= 3 - i;
      ctx.fillStyle = lit ? '#FF2A54' : '#1E293B';
      ctx.beginPath();
      ctx.arc(lx, ly, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(text, w / 2, cy + 24, boxW - 24);
    ctx.restore();
  }

  _updateAndDrawParticles(ctx, dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
