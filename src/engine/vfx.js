// Stage Renderer, Deterministic VFX System (Sparks, Crescent Slashes, Wood Debris, Shockwaves, Manga Impact Frames) & Virtual Camera

import { TAU, clamp, lerp, createRng } from './math.js';

export class Camera2D {
  constructor(width = 1080, height = 1920) {
    this.width = width;
    this.height = height;
    this.reset();
  }

  reset() {
    this.x = this.width * 0.5;
    this.y = 1140;
    this.zoom = 1.0;
    this.targetX = this.x;
    this.targetY = this.y;
    this.targetZoom = 1.0;
    this.shakeAmp = 0;
    this.shakeDirX = 1;
    this.shakeDirY = 0.5;
    this.shakePhase = 0;
  }

  triggerShake(amplitude = 24, dirX = 1, dirY = 0.6) {
    this.shakeAmp = Math.max(this.shakeAmp, amplitude);
    const len = Math.hypot(dirX, dirY) || 1;
    this.shakeDirX = dirX / len;
    this.shakeDirY = dirY / len;
  }

  step(midX, midY, distBetween, overrideCam = null) {
    // Keep camera framed comfortably within Douyin 9:16 vertical action zone
    const autoZoom = clamp(1.16 - Math.max(0, distBetween - 250) * 0.00055, 0.92, 1.24);
    this.targetX = overrideCam?.x ?? clamp(midX, 340, 740);
    this.targetY = overrideCam?.y ?? clamp(midY, 960, 1210);
    this.targetZoom = overrideCam?.zoom ?? autoZoom;

    this.x = lerp(this.x, this.targetX, 0.16);
    this.y = lerp(this.y, this.targetY, 0.16);
    this.zoom = lerp(this.zoom, this.targetZoom, 0.14);

    this.shakePhase += 1.85;
    this.shakeAmp *= 0.80;
    if (this.shakeAmp < 0.3) this.shakeAmp = 0;
  }

  apply(ctx) {
    const sx =
      Math.sin(this.shakePhase * 2.3) * this.shakeAmp * this.shakeDirX +
      Math.cos(this.shakePhase * 3.7) * this.shakeAmp * 0.45;
    const sy =
      Math.cos(this.shakePhase * 2.9) * this.shakeAmp * this.shakeDirY +
      Math.sin(this.shakePhase * 4.1) * this.shakeAmp * 0.45;
    const rot = Math.sin(this.shakePhase * 2.1) * (this.shakeAmp * 0.00055);

    ctx.translate(this.width * 0.5 + sx, this.height * 0.58 + sy);
    ctx.rotate(rot);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }
}

export class VfxSystem {
  constructor(groundY = 1320) {
    this.groundY = groundY;
    this.rng = createRng(20261210);
    this.reset();
  }

  reset() {
    this.rng = createRng(20261210);
    this.sparks = [];
    this.shockwaves = [];
    this.debris = [];
    this.dust = [];
    this.slashArcs = [];
    this.floorCracks = [];
    this.floatingTexts = [];
    this.impactFlashFrames = 0;
    this.impactFlashOrigin = { x: 540, y: 1150 };
    this.impactFlashInvert = false;
    this.activeBanner = null;
  }

  rand(min = 0, max = 1) {
    return min + (max - min) * this.rng();
  }

  spawnImpact({
    x,
    y,
    color = '#ffd60a',
    power = 1.0,
    dirX = 1,
    dirY = -0.2,
    mangaFlash = 0,
    callText = null,
    crackFloor = false
  }) {
    // 1. Shockwave rings
    this.shockwaves.push({
      x,
      y,
      r: 14,
      maxR: 95 + 115 * power,
      alpha: 0.95,
      color,
      width: 6 + 6 * power
    });
    if (power > 1.15) {
      this.shockwaves.push({
        x,
        y,
        r: 6,
        maxR: 165 + 135 * power,
        alpha: 0.8,
        color: '#ffffff',
        width: 3.5 + 3 * power
      });
    }

    // 2. Directional hit sparks
    const count = Math.round(12 + 18 * power);
    const baseAngle = Math.atan2(dirY, dirX);
    for (let i = 0; i < count; i++) {
      const spread = this.rand(-1.15, 1.15);
      const ang = baseAngle + spread;
      const spd = this.rand(9, 28) * (0.7 + 0.55 * power);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - this.rand(1, 5),
        life: 1.0,
        decay: this.rand(0.045, 0.095),
        len: this.rand(14, 34) * Math.sqrt(power),
        color: i % 3 === 0 ? '#ffffff' : color
      });
    }

    // 3. Manga monochrome flash frames
    if (mangaFlash > 0) {
      this.impactFlashFrames = Math.max(this.impactFlashFrames, mangaFlash);
      this.impactFlashOrigin = { x, y };
      this.impactFlashInvert = true;
    }

    // 4. Optional comic sound effect text
    if (callText) {
      this.floatingTexts.push({
        x: x + this.rand(-28, 28),
        y: y - 42,
        vy: -2.4,
        text: callText,
        color,
        scale: 0.65,
        targetScale: 1.0 + 0.25 * power,
        life: 1.0
      });
    }

    // 5. Floor fracture
    if (crackFloor) {
      this.spawnFloorCrack(x, power);
    }
  }

  spawnSlashArc({ x, y, radius = 115, startAngle = -0.8, endAngle = 0.9, color = '#ffd60a', width = 26 }) {
    this.slashArcs.push({
      x,
      y,
      radius,
      startAngle,
      endAngle,
      color,
      width,
      life: 1.0
    });
  }

  spawnWoodShatter(x, y, dirX = 1) {
    // 22 rigid-body tumbling hardwood bench splinters & legs!
    const colors = ['#d49452', '#b07235', '#f3c288', '#8c5828'];
    for (let i = 0; i < 22; i++) {
      const ang = this.rand(-2.4, 0.45);
      const spd = this.rand(8, 26);
      this.debris.push({
        x: x + this.rand(-35, 35),
        y: y + this.rand(-25, 25),
        vx: Math.cos(ang) * spd * 0.6 + dirX * this.rand(5, 19),
        vy: Math.sin(ang) * spd - this.rand(4, 13),
        rot: this.rand(0, TAU),
        vrot: this.rand(-0.34, 0.34),
        w: this.rand(18, 54),
        h: this.rand(5, 11),
        color: colors[i % colors.length],
        life: 1.0,
        bounces: 0
      });
    }
    this.spawnDust(x, y, 10, '#deb887');
  }

  spawnWineSplash(x, y, facing = -1) {
    for (let i = 0; i < 14; i++) {
      this.sparks.push({
        x,
        y,
        vx: this.rand(-5, 5) + facing * this.rand(1, 5),
        vy: this.rand(-10, -2),
        life: 1.0,
        decay: 0.04,
        len: 7,
        color: i % 2 === 0 ? '#ffd166' : '#fff3b0'
      });
    }
  }

  spawnDust(x, y = this.groundY, count = 6, color = 'rgba(210, 215, 230, 0.45)') {
    for (let i = 0; i < count; i++) {
      this.dust.push({
        x: x + this.rand(-22, 22),
        y: y - this.rand(0, 12),
        vx: this.rand(-4.5, 4.5),
        vy: this.rand(-2.8, -0.5),
        r: this.rand(10, 24),
        color,
        life: 1.0
      });
    }
  }

  spawnFloorCrack(x, power = 1.2) {
    const branches = [];
    const count = Math.round(5 + power * 3);
    for (let i = 0; i < count; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const len = this.rand(36, 98) * power;
      branches.push({
        dx1: dir * len * 0.45,
        dy1: this.rand(3, 12),
        dx2: dir * len,
        dy2: this.rand(5, 20)
      });
    }
    this.floorCracks.push({ x, alpha: 0.9, branches });
    if (this.floorCracks.length > 6) this.floorCracks.shift();
  }

  showBanner(title, subtitle, accent = '#ffd60a', durationFrames = 78) {
    this.activeBanner = {
      title,
      subtitle,
      accent,
      age: 0,
      duration: durationFrames
    };
  }

  step() {
    if (this.impactFlashFrames > 0) {
      this.impactFlashFrames--;
      this.impactFlashInvert = !this.impactFlashInvert;
    }

    // Shockwaves
    for (const s of this.shockwaves) {
      s.r = lerp(s.r, s.maxR, 0.24);
      s.alpha *= 0.84;
      s.width *= 0.92;
    }
    this.shockwaves = this.shockwaves.filter((s) => s.alpha > 0.04);

    // Sparks
    for (const p of this.sparks) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.91;
      p.vy = p.vy * 0.91 + 0.55;
      p.life -= p.decay;
    }
    this.sparks = this.sparks.filter((p) => p.life > 0);

    // Hardwood bench debris with floor bounce
    for (const d of this.debris) {
      d.x += d.vx;
      d.y += d.vy;
      d.vy += 0.78;
      d.vx *= 0.985;
      d.rot += d.vrot;
      if (d.y >= this.groundY - 3) {
        d.y = this.groundY - 3;
        d.vy = -Math.abs(d.vy) * 0.44;
        d.vx *= 0.76;
        d.vrot *= 0.7;
        d.bounces++;
      }
      if (d.bounces >= 2) d.life -= 0.022;
      else d.life -= 0.006;
    }
    this.debris = this.debris.filter((d) => d.life > 0);

    // Dust
    for (const u of this.dust) {
      u.x += u.vx;
      u.y += u.vy;
      u.vx *= 0.92;
      u.r += 0.95;
      u.life -= 0.042;
    }
    this.dust = this.dust.filter((u) => u.life > 0);

    // Slash crescent arcs
    for (const a of this.slashArcs) {
      a.radius += 5.5;
      a.life -= 0.14;
    }
    this.slashArcs = this.slashArcs.filter((a) => a.life > 0);

    // Floating callout texts
    for (const ft of this.floatingTexts) {
      ft.y += ft.vy;
      ft.vy *= 0.92;
      ft.scale = lerp(ft.scale, ft.targetScale, 0.32);
      ft.life -= 0.032;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);

    // Floor cracks slow fade
    for (const c of this.floorCracks) {
      c.alpha = Math.max(0.28, c.alpha * 0.996);
    }

    if (this.activeBanner) {
      this.activeBanner.age++;
      if (this.activeBanner.age >= this.activeBanner.duration) {
        this.activeBanner = null;
      }
    }
  }

  getMonochromeMode() {
    if (this.impactFlashFrames <= 0) return null;
    return this.impactFlashInvert
      ? { bg: '#f7f7f7', fg: '#09090b', line: '#09090b' }
      : { bg: '#09090b', fg: '#ffffff', line: '#ffd60a' };
  }

  drawStageBackground(ctx, width, height, timeSec, mono = null) {
    if (mono) {
      ctx.fillStyle = mono.bg;
      ctx.fillRect(-400, -400, width + 800, height + 800);

      // High-energy manga radial speed-lines from impact origin!
      const ox = this.impactFlashOrigin.x;
      const oy = this.impactFlashOrigin.y;
      ctx.save();
      ctx.strokeStyle = mono.line;
      for (let i = 0; i < 56; i++) {
        const ang = (i / 56) * TAU + (i % 3) * 0.04;
        const innerR = 95 + (i % 5) * 28;
        const outerR = 1400;
        ctx.lineWidth = i % 4 === 0 ? 7 : 3;
        ctx.beginPath();
        ctx.moveTo(ox + Math.cos(ang) * innerR, oy + Math.sin(ang) * innerR);
        ctx.lineTo(ox + Math.cos(ang) * outerR, oy + Math.sin(ang) * outerR);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // Rich Cyber-Ink Twilight Martial Arts Dojo Background
    const sky = ctx.createLinearGradient(0, 200, 0, this.groundY);
    sky.addColorStop(0, '#070913');
    sky.addColorStop(0.45, '#11162b');
    sky.addColorStop(0.85, '#1c1830');
    sky.addColorStop(1, '#261a28');
    ctx.fillStyle = sky;
    ctx.fillRect(-350, 0, width + 700, this.groundY + 5);

    // Crimson-gold full moon / dojo crest emblem behind pillars
    ctx.save();
    const moonX = 515;
    const moonY = 790;
    const moonGrad = ctx.createRadialGradient(moonX, moonY, 30, moonX, moonY, 270);
    moonGrad.addColorStop(0, 'rgba(255, 196, 61, 0.24)');
    moonGrad.addColorStop(0.55, 'rgba(230, 57, 70, 0.12)');
    moonGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 270, 0, TAU);
    ctx.fill();

    // Subtle calligraphic '武' emblem ring
    ctx.strokeStyle = 'rgba(255, 214, 10, 0.13)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 168, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 214, 10, 0.085)';
    ctx.font = '900 185px "Noto Serif CJK SC", "PingFang SC", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('武', moonX, moonY + 8);
    ctx.restore();

    // Dojo architectural timber pillars & crossbeam silhouettes
    ctx.fillStyle = '#0b0d18';
    ctx.fillRect(48, 420, 46, this.groundY - 420);
    ctx.fillRect(960, 420, 46, this.groundY - 420);
    ctx.fillRect(-40, 470, 1160, 26);

    // Glowing paper lanterns swaying gently
    const drawLantern = (lx, ly) => {
      const sway = Math.sin(timeSec * 2.1 + lx * 0.01) * 5;
      ctx.save();
      ctx.translate(lx + sway, ly);
      const lg = ctx.createRadialGradient(0, 18, 4, 0, 18, 56);
      lg.addColorStop(0, 'rgba(255, 180, 60, 0.85)');
      lg.addColorStop(0.45, 'rgba(230, 57, 70, 0.35)');
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(0, 18, 56, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.roundRect(-15, 0, 30, 38, 11);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.fillRect(-11, -4, 22, 5);
      ctx.fillRect(-9, 37, 18, 4);
      ctx.restore();
    };
    drawLantern(152, 502);
    drawLantern(888, 502);

    // Hardwood Dojo Floor with perspective planks
    const floorGrad = ctx.createLinearGradient(0, this.groundY, 0, height + 300);
    floorGrad.addColorStop(0, '#2a1f2b');
    floorGrad.addColorStop(0.18, '#1a141f');
    floorGrad.addColorStop(1, '#08070c');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(-350, this.groundY, width + 700, height - this.groundY + 350);

    // Glowing horizon floor rim
    ctx.strokeStyle = 'rgba(255, 200, 87, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-250, this.groundY);
    ctx.lineTo(width + 250, this.groundY);
    ctx.stroke();

    // Perspective plank lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.lineWidth = 1.5;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(515 + i * 115, this.groundY);
      ctx.lineTo(515 + i * 275, height + 160);
      ctx.stroke();
    }

    // Floor impact cracks
    for (const c of this.floorCracks) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 214, 100, ${c.alpha * 0.55})`;
      ctx.lineWidth = 2.6;
      for (const b of c.branches) {
        ctx.beginPath();
        ctx.moveTo(c.x, this.groundY + 2);
        ctx.lineTo(c.x + b.dx1, this.groundY + b.dy1);
        ctx.lineTo(c.x + b.dx2, this.groundY + b.dy2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawWorldEffects(ctx, mono = null) {
    if (mono) return;

    // Dust puffs
    for (const u of this.dust) {
      ctx.save();
      ctx.globalAlpha = clamp(u.life * 0.55, 0, 1);
      ctx.fillStyle = u.color;
      ctx.beginPath();
      ctx.arc(u.x, u.y, u.r, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Hardwood shattered bench debris
    for (const d of this.debris) {
      ctx.save();
      ctx.globalAlpha = clamp(d.life, 0, 1);
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.fillStyle = d.color;
      ctx.fillRect(-d.w * 0.5, -d.h * 0.5, d.w, d.h);
      ctx.restore();
    }

    // Crescent slash arcs
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const a of this.slashArcs) {
      ctx.strokeStyle = a.color;
      ctx.globalAlpha = clamp(a.life * 0.82, 0, 1);
      ctx.lineWidth = a.width * a.life;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.radius, a.startAngle, a.endAngle);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = a.width * a.life * 0.35;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.radius, a.startAngle + 0.08, a.endAngle - 0.08);
      ctx.stroke();
    }

    // Shockwave rings
    for (const s of this.shockwaves) {
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = clamp(s.alpha, 0, 1);
      ctx.lineWidth = Math.max(1.5, s.width);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.stroke();
    }

    // Directional sparks
    for (const p of this.sparks) {
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * (p.len * 0.09), p.y - p.vy * (p.len * 0.09));
      ctx.stroke();
    }
    ctx.restore();

    // Comic impact onomatopoeia
    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = clamp(ft.life * 1.2, 0, 1);
      ctx.translate(ft.x, ft.y);
      ctx.scale(ft.scale, ft.scale);
      ctx.font = '900 54px "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#090a10';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
  }

  // Screen-space HUD strictly inside Douyin 1080x1920 Safe Zone (X: 68..925, Y: 165..1510)
  drawScreenHUD(ctx, hudState) {
    const {
      episodeTag = '火柴人功夫宇宙 · 第一集',
      bruceHP = 1,
      jackieHP = 1,
      comboCount = 0,
      comboOwner = 'bruce',
      timeSec = 0,
      outroCard = 0
    } = hudState;

    ctx.save();

    // Top Duel Header inside Y: [175..295], X: [72..918] (clears Douyin top search bar & right icon strip!)
    ctx.fillStyle = 'rgba(10, 12, 22, 0.72)';
    ctx.strokeStyle = 'rgba(255, 214, 10, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(72, 174, 848, 114, 18);
    ctx.fill();
    ctx.stroke();

    // Episode tag pill
    ctx.fillStyle = '#ffd60a';
    ctx.font = '800 24px "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(episodeTag, 496, 206);

    // Fighter Names
    ctx.font = '900 34px "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText('李小龙', 96, 248);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff5964';
    ctx.fillText('成龙', 896, 248);

    // Center VS badge
    ctx.textAlign = 'center';
    ctx.font = '900 italic 34px "Impact", "Noto Sans CJK SC", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('VS', 496, 249);

    // Momentum / Vitality Bars
    const barW = 326;
    const barH = 13;
    // Bruce bar (left -> center)
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(96, 262, barW, barH, 6);
    ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.roundRect(96, 262, barW * clamp(bruceHP, 0.08, 1), barH, 6);
    ctx.fill();

    // Jackie bar (right -> center)
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(896 - barW, 262, barW, barH, 6);
    ctx.fill();
    const jw = barW * clamp(jackieHP, 0.08, 1);
    ctx.fillStyle = '#ff4d5a';
    ctx.beginPath();
    ctx.roundRect(896 - jw, 262, jw, barH, 6);
    ctx.fill();

    // Combo Counter (Left side X=92, Y=355)
    if (comboCount >= 2) {
      const pulse = 1 + Math.sin(timeSec * 26) * 0.06;
      ctx.save();
      ctx.translate(150, 355);
      ctx.scale(pulse, pulse);
      ctx.font = '900 italic 54px "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.strokeStyle = '#07080f';
      ctx.lineWidth = 8;
      const label = `${comboCount} 连击!`;
      ctx.strokeText(label, -58, 0);
      ctx.fillStyle = comboOwner === 'bruce' ? '#ffd60a' : '#ff5964';
      ctx.fillText(label, -58, 0);
      ctx.restore();
    }

    // Active Martial Arts Move Callout Banner (Y = 1435 — comfortably above Douyin 360px bottom caption zone!)
    if (this.activeBanner) {
      const b = this.activeBanner;
      const enter = clamp(b.age / 9, 0, 1);
      const exit = clamp((b.duration - b.age) / 11, 0, 1);
      const vis = Math.min(enter, exit);

      ctx.save();
      ctx.globalAlpha = vis;
      ctx.translate(496, 1445 + (1 - enter) * 26);

      ctx.fillStyle = 'rgba(8, 10, 18, 0.84)';
      ctx.strokeStyle = b.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-340, -54, 680, 102, 16);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = b.accent;
      ctx.font = '900 42px "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(b.title, 0, -4);

      ctx.fillStyle = '#e5e9f0';
      ctx.font = '600 24px "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(b.subtitle, 0, 32);
      ctx.restore();
    }

    // Douyin Engagement Cliffhanger Card in final ~1.4s
    if (outroCard > 0.02) {
      ctx.save();
      ctx.globalAlpha = clamp(outroCard, 0, 1);
      ctx.fillStyle = 'rgba(6, 8, 16, 0.78)';
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(86, 660, 820, 310, 26);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd60a';
      ctx.font = '900 54px "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('胜负未分 · 宗师致敬', 496, 748);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 36px "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('你觉得谁能赢？评论区投票！', 496, 824);

      ctx.fillStyle = '#ff6b6b';
      ctx.font = '700 30px "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('第二集想看谁对决？关注追更 →', 496, 898);
      ctx.restore();
    }

    ctx.restore();
  }
}
