// Deterministic 60 FPS Combat Scene Runner with Beat-Locked Hitstop (卡点顿帧/卡肉), Pose Evaluation & Event Dispatch

import { clamp, lerp, invLerp, Easing } from './math.js';
import { StickFighter, createBasePose, interpolatePoses } from './rig.js';
import { Camera2D, VfxSystem } from './vfx.js';

export class CombatScene {
  constructor(episode) {
    this.width = 1080;
    this.height = 1920;
    this.groundY = 1320;
    this.setEpisode(episode);
  }

  setEpisode(episode) {
    this.episode = episode;
    this.fps = episode.fps || 60;
    this.totalFrames = Math.ceil(episode.duration * this.fps);

    this.bruce = new StickFighter({
      id: 'bruce',
      name: '李小龙',
      primaryColor: '#141824',
      accentColor: '#ffd60a',
      glowColor: '#ffb703',
      groundY: this.groundY
    });

    this.jackie = new StickFighter({
      id: 'jackie',
      name: '成龙',
      primaryColor: '#dfe6f2',
      accentColor: '#e63946',
      glowColor: '#ff4d5a',
      groundY: this.groundY
    });

    this.camera = new Camera2D(this.width, this.height);
    this.vfx = new VfxSystem(this.groundY);
    this.reset();
  }

  reset() {
    this.currentFrame = -1;
    this.bruce.reset();
    this.jackie.reset();
    this.camera.reset();
    this.vfx.reset();

    this.eventCursor = 0;
    this.hitstopFrames = 0;
    this.hitstopFreezeTime = 0;
    this.poseLagTime = 0;
    this.shudderTarget = null; // 'bruce' | 'jackie' | 'both'
    this.shudderDir = 1;

    this.bruceHP = 1.0;
    this.jackieHP = 1.0;
    this.comboCount = 0;
    this.comboOwner = 'bruce';
    this.comboResetTimer = 0;
    this.cameraOverride = null;
    this.cameraOverrideTimer = 0;
  }

  // Evaluate interpolated fighter pose along sorted keyframe track at time t
  evaluateTrack(track, t) {
    if (!track || track.length === 0) return createBasePose();
    if (t <= track[0].t) return track[0].pose;
    const last = track[track.length - 1];
    if (t >= last.t) return last.pose;

    // Binary search keyframe interval
    let lo = 0;
    let hi = track.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (track[mid].t <= t) lo = mid;
      else hi = mid;
    }

    const k0 = track[lo];
    const k1 = track[hi];
    const localT = invLerp(k0.t, k1.t, t);
    const easeFn =
      typeof k1.easing === 'function'
        ? k1.easing
        : Easing[k1.easing || 'smooth'] || Easing.smooth;
    const arcBias = k1.arcBias ?? 0.62;
    return interpolatePoses(k0.pose, k1.pose, localT, easeFn, arcBias);
  }

  processEvent(ev, onLiveEvent) {
    if (onLiveEvent) onLiveEvent(ev);

    switch (ev.type) {
      case 'impact': {
        this.vfx.spawnImpact({
          x: ev.x,
          y: ev.y,
          color: ev.color || '#ffd60a',
          power: ev.power || 1.0,
          dirX: ev.dirX ?? 1,
          dirY: ev.dirY ?? -0.25,
          mangaFlash: ev.mangaFlash || 0,
          callText: ev.callText || null,
          crackFloor: !!ev.crackFloor
        });

        this.camera.triggerShake(
          ev.shake ?? 18 * (ev.power || 1),
          ev.dirX ?? 1,
          ev.dirY ?? 0.4
        );

        if (ev.hitstop && ev.hitstop > 0) {
          this.hitstopFrames = Math.max(this.hitstopFrames, ev.hitstop);
          this.hitstopFreezeTime = ev.t;
          this.shudderTarget = ev.victim || 'jackie';
          this.shudderDir = ev.dirX ?? 1;
        }

        if (ev.damage) {
          if (ev.victim === 'bruce') {
            this.bruceHP = Math.max(0.12, this.bruceHP - ev.damage);
          } else if (ev.victim === 'jackie') {
            this.jackieHP = Math.max(0.12, this.jackieHP - ev.damage);
          } else if (ev.victim === 'both') {
            this.bruceHP = Math.max(0.14, this.bruceHP - ev.damage);
            this.jackieHP = Math.max(0.14, this.jackieHP - ev.damage);
          }
        }

        if (ev.attacker) {
          if (this.comboOwner === ev.attacker && this.comboResetTimer > 0) {
            this.comboCount++;
          } else {
            this.comboOwner = ev.attacker;
            this.comboCount = 1;
          }
          this.comboResetTimer = 75;
        }
        break;
      }

      case 'slash': {
        this.vfx.spawnSlashArc(ev);
        break;
      }

      case 'wood_shatter': {
        this.vfx.spawnWoodShatter(ev.x, ev.y, ev.dirX ?? 1);
        break;
      }

      case 'wine_splash': {
        this.vfx.spawnWineSplash(ev.x, ev.y, ev.facing ?? -1);
        break;
      }

      case 'dust': {
        this.vfx.spawnDust(ev.x, ev.y ?? this.groundY, ev.count ?? 7);
        break;
      }

      case 'banner': {
        this.vfx.showBanner(
          ev.title,
          ev.subtitle || '',
          ev.accent || '#ffd60a',
          ev.durationFrames || 78
        );
        break;
      }

      case 'camera': {
        this.cameraOverride = {
          x: ev.x,
          y: ev.y,
          zoom: ev.zoom
        };
        this.cameraOverrideTimer = ev.durationFrames || 45;
        break;
      }
    }
  }

  // Advance exactly one deterministic 1/60s tick
  stepOneFrame(frameIdx, onLiveEvent = null) {
    const t = frameIdx / this.fps;

    // Trigger all events up to current frame timestamp
    const events = this.episode.events || [];
    while (this.eventCursor < events.length && events[this.eventCursor].t <= t + 0.0001) {
      this.processEvent(events[this.eventCursor], onLiveEvent);
      this.eventCursor++;
    }

    // Beat-locked Hitstop & spring catch-up so impact freezes feel heavy while never drifting off BPM!
    let evalTime = t;
    let bruceShudder = { x: 0, y: 0 };
    let jackieShudder = { x: 0, y: 0 };

    if (this.hitstopFrames > 0) {
      evalTime = this.hitstopFreezeTime;
      this.poseLagTime = t - this.hitstopFreezeTime;
      const sign = this.hitstopFrames % 2 === 0 ? 1 : -1;
      const mag = 5.5 * sign;
      if (this.shudderTarget === 'bruce' || this.shudderTarget === 'both') {
        bruceShudder = { x: mag * this.shudderDir, y: -Math.abs(mag) * 0.3 };
      }
      if (this.shudderTarget === 'jackie' || this.shudderTarget === 'both') {
        jackieShudder = { x: mag * this.shudderDir, y: -Math.abs(mag) * 0.3 };
      }
      this.hitstopFrames--;
    } else if (this.poseLagTime > 0.0005) {
      this.poseLagTime *= 0.56;
      evalTime = t - this.poseLagTime;
    }

    if (this.comboResetTimer > 0) {
      this.comboResetTimer--;
      if (this.comboResetTimer === 0) this.comboCount = 0;
    }

    if (this.cameraOverrideTimer > 0) {
      this.cameraOverrideTimer--;
      if (this.cameraOverrideTimer === 0) this.cameraOverride = null;
    }

    const brucePose = this.evaluateTrack(this.episode.tracks.bruce, evalTime);
    const jackiePose = this.evaluateTrack(this.episode.tracks.jackie, evalTime);

    const bruceJoints = this.bruce.computeJoints(brucePose, evalTime, bruceShudder);
    const jackieJoints = this.jackie.computeJoints(jackiePose, evalTime, jackieShudder);

    this.bruce.stepPhysics(brucePose, bruceJoints, evalTime);
    this.jackie.stepPhysics(jackiePose, jackieJoints, evalTime);

    const midX = (bruceJoints.waist.x + jackieJoints.waist.x) * 0.5;
    const midY = Math.min(bruceJoints.waist.y, jackieJoints.waist.y) * 0.55 + 520;
    const distBetween = Math.abs(bruceJoints.pelvis.x - jackieJoints.pelvis.x);

    this.camera.step(midX, midY, distBetween, this.cameraOverride);
    this.vfx.step();

    this.currentFrame = frameIdx;
    this.stateSnapshot = {
      t,
      evalTime,
      brucePose,
      jackiePose,
      bruceJoints,
      jackieJoints
    };
  }

  // Deterministic render of any target frameIndex (supports sequential playback, export, or instant timeline scrubbing!)
  renderFrame(ctx, targetFrame, onLiveEvent = null) {
    const clampedFrame = clamp(Math.floor(targetFrame), 0, this.totalFrames - 1);

    if (clampedFrame < this.currentFrame) {
      this.reset();
    }

    // If scrubbing forward many frames at once, fast-forward silently without firing past live audio
    const jumping = clampedFrame - this.currentFrame > 4;
    while (this.currentFrame < clampedFrame) {
      const nextF = this.currentFrame + 1;
      const cb = !jumping && nextF === clampedFrame ? onLiveEvent : (jumping ? null : onLiveEvent);
      this.stepOneFrame(nextF, cb);
    }

    const { t, evalTime, brucePose, jackiePose, bruceJoints, jackieJoints } = this.stateSnapshot;
    const mono = this.vfx.getMonochromeMode();

    ctx.save();
    ctx.clearRect(0, 0, this.width, this.height);

    // Camera-transformed world layer
    ctx.save();
    this.camera.apply(ctx);

    this.vfx.drawStageBackground(ctx, this.width, this.height, t, mono);
    this.bruce.render(ctx, brucePose, bruceJoints, evalTime, mono);
    this.jackie.render(ctx, jackiePose, jackieJoints, evalTime, mono);
    this.vfx.drawWorldEffects(ctx, mono);

    ctx.restore();

    // Screen-space HUD (hidden during 2-frame monochrome impact flashes for pure manga punch!)
    if (!mono) {
      const outroStart = this.episode.duration - 1.45;
      const outroCard = t > outroStart ? clamp((t - outroStart) / 0.35, 0, 1) : 0;
      this.vfx.drawScreenHUD(ctx, {
        episodeTag: this.episode.hudTag || '火柴人功夫宇宙 · 第一集',
        bruceHP: this.bruceHP,
        jackieHP: this.jackieHP,
        comboCount: this.comboCount,
        comboOwner: this.comboOwner,
        timeSec: t,
        outroCard
      });
    }

    ctx.restore();
  }
}
