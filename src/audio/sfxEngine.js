// Multi-Layered Procedural Martial Arts SFX Synthesizer & BGM Sidechain Mixer
// Works identically in real-time AudioContext AND deterministic 48kHz OfflineAudioContext (MP4 export)!

import { clamp, createRng } from '../engine/math.js';

function makeSaturationCurve(drive = 2.6, samples = 1024) {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

const SAT_CURVE_MEDIUM = makeSaturationCurve(2.5);
const SAT_CURVE_HEAVY = makeSaturationCurve(4.2);

export class SfxEngine {
  constructor() {
    this.liveCtx = null;
    this.bgmArrayBuffer = null;
    this.decodedLiveBgm = null;
    this.bgmSource = null;
    this.bgmGain = null;
    this.sfxBus = null;
    this.masterGain = null;
    this.bgmVolume = 0.74;
    this.sfxVolume = 1.15;
    this.noiseCache = new WeakMap();
    this.reverbCache = new WeakMap();
  }

  async loadBgm(url) {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Failed to load BGM: ${url}`);
    this.bgmArrayBuffer = await resp.arrayBuffer();
    if (this.liveCtx) {
      this.decodedLiveBgm = await this.liveCtx.decodeAudioData(this.bgmArrayBuffer.slice(0));
    }
    return this.bgmArrayBuffer;
  }

  ensureLiveContext() {
    if (!this.liveCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.liveCtx = new AC({ sampleRate: 48000 });
      this.setupMasterGraph(this.liveCtx, true);
    }
    if (this.liveCtx.state === 'suspended') {
      this.liveCtx.resume();
    }
    return this.liveCtx;
  }

  // Deterministic white & pink noise buffer per BaseAudioContext
  getNoiseBuffers(ctx) {
    if (this.noiseCache.has(ctx)) return this.noiseCache.get(ctx);
    const sr = ctx.sampleRate;
    const len = sr * 2;
    const white = ctx.createBuffer(1, len, sr);
    const pink = ctx.createBuffer(1, len, sr);
    const wData = white.getChannelData(0);
    const pData = pink.getChannelData(0);

    const rng = createRng(90902026);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const v = rng() * 2 - 1;
      wData[i] = v;
      b0 = 0.99886 * b0 + v * 0.0555179;
      b1 = 0.99332 * b1 + v * 0.0750759;
      b2 = 0.96900 * b2 + v * 0.1538520;
      b3 = 0.86650 * b3 + v * 0.3104856;
      b4 = 0.55000 * b4 + v * 0.5329522;
      b5 = -0.7616 * b5 - v * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + v * 0.5362) * 0.11;
      b6 = v * 0.115926;
    }

    const pair = { white, pink };
    this.noiseCache.set(ctx, pair);
    return pair;
  }

  // Tight wooden Hong Kong Kung-Fu Dojo early-reflection impulse response (0.24s)
  getDojoReverbBuffer(ctx) {
    if (this.reverbCache.has(ctx)) return this.reverbCache.get(ctx);
    const sr = ctx.sampleRate;
    const dur = 0.24;
    const len = Math.floor(sr * dur);
    const ir = ctx.createBuffer(2, len, sr);
    const rng = createRng(774411);

    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        // Distinct wooden wall early slapbacks at 11ms, 23ms, 39ms + tight exponential tail
        const early =
          (Math.abs(t - 0.011) < 0.0008 ? 0.55 : 0) +
          (Math.abs(t - 0.023) < 0.0008 ? 0.38 : 0) +
          (Math.abs(t - 0.039) < 0.0008 ? 0.25 : 0);
        const decay = Math.exp(-t * 19.5);
        data[i] = (rng() * 2 - 1) * decay * 0.38 + early * (ch === 0 ? 1 : -0.85);
      }
    }
    this.reverbCache.set(ctx, ir);
    return ir;
  }

  setupMasterGraph(ctx, isLive = false) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3.2;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.09;

    const master = ctx.createGain();
    master.gain.value = 0.86;

    const bgmGain = ctx.createGain();
    bgmGain.gain.value = this.bgmVolume;

    const sfxDry = ctx.createGain();
    sfxDry.gain.value = this.sfxVolume;

    const convolver = ctx.createConvolver();
    convolver.buffer = this.getDojoReverbBuffer(ctx);
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = 0.18 * this.sfxVolume;

    const sfxInput = ctx.createGain();
    sfxInput.gain.value = 1.0;

    sfxInput.connect(sfxDry);
    sfxInput.connect(convolver);
    convolver.connect(reverbWet);

    bgmGain.connect(limiter);
    sfxDry.connect(limiter);
    reverbWet.connect(limiter);
    limiter.connect(master);
    master.connect(ctx.destination);

    if (isLive) {
      this.bgmGain = bgmGain;
      this.sfxBus = sfxInput;
      this.sfxDry = sfxDry;
      this.reverbWet = reverbWet;
      this.masterGain = master;
    }

    return { bgmGain, sfxBus: sfxInput, limiter, master };
  }

  setVolumes({ bgm, sfx }) {
    if (typeof bgm === 'number') {
      this.bgmVolume = clamp(bgm, 0, 1.5);
      if (this.bgmGain && this.liveCtx) {
        this.bgmGain.gain.setTargetAtTime(this.bgmVolume, this.liveCtx.currentTime, 0.02);
      }
    }
    if (typeof sfx === 'number') {
      this.sfxVolume = clamp(sfx, 0, 1.8);
      if (this.sfxDry && this.liveCtx) {
        this.sfxDry.gain.setTargetAtTime(this.sfxVolume, this.liveCtx.currentTime, 0.02);
        this.reverbWet.gain.setTargetAtTime(0.18 * this.sfxVolume, this.liveCtx.currentTime, 0.02);
      }
    }
  }

  async startLiveBgm(offsetSec = 0, playbackRate = 1.0) {
    const ctx = this.ensureLiveContext();
    this.stopLiveBgm();
    if (!this.bgmArrayBuffer) return;
    if (!this.decodedLiveBgm) {
      this.decodedLiveBgm = await ctx.decodeAudioData(this.bgmArrayBuffer.slice(0));
    }
    const src = ctx.createBufferSource();
    src.buffer = this.decodedLiveBgm;
    src.playbackRate.value = playbackRate;
    src.connect(this.bgmGain);
    src.start(0, clamp(offsetSec, 0, Math.max(0, this.decodedLiveBgm.duration - 0.05)));
    this.bgmSource = src;
  }

  stopLiveBgm() {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch (_) {}
      this.bgmSource = null;
    }
  }

  // Convert X coordinate (0..1080) into natural stereo pan (-0.68..+0.68)
  createPanner(ctx, dest, x = 540) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp((x - 540) / 480, -0.68, 0.68);
    panner.connect(dest);
    return panner;
  }

  // --- LAYERED MARTIAL ARTS SOUND SYNTHESIS PRIMITIVES ---

  // 1. Air-cutting Whoosh (Filtered Pink Noise Doppler Sweep)
  scheduleWhoosh(ctx, dest, t, { x = 540, pitch = 1.0, dur = 0.11, gain = 0.42 } = {}) {
    if (t < 0) return;
    const { pink } = this.getNoiseBuffers(ctx);
    const out = this.createPanner(ctx, dest, x);

    const src = ctx.createBufferSource();
    src.buffer = pink;
    const offset = ((t * 0.73) % 1.4);

    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.Q.value = 2.8;
    bpf.frequency.setValueAtTime(340 * pitch, t);
    bpf.frequency.exponentialRampToValueAtTime(1950 * pitch, t + dur * 0.58);
    bpf.frequency.exponentialRampToValueAtTime(460 * pitch, t + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + dur * 0.48);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(bpf);
    bpf.connect(env);
    env.connect(out);
    src.start(t, offset, dur + 0.02);
  }

  // 2. Crisp Kung-Fu Punch / Kick (4-Layer: High Skin/Cloth Crack + Saturated Mid Body + Phase-Aligned Sub + FM Snap)
  scheduleStrike(ctx, dest, t, {
    x = 540,
    power = 1.0,
    heavy = false,
    subFreq = 50
  } = {}) {
    if (t < 0) return;
    const { white } = this.getNoiseBuffers(ctx);
    const out = this.createPanner(ctx, dest, x);

    // Layer A: Ultra-fast High-Frequency Crack/Snap (2.4kHz - 6.5kHz)
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = white;
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'bandpass';
    hpf.frequency.setValueAtTime(heavy ? 2800 : 3800, t);
    hpf.Q.value = 1.6;

    const snapEnv = ctx.createGain();
    const snapDur = heavy ? 0.045 : 0.028;
    snapEnv.gain.setValueAtTime(0.001, t);
    snapEnv.gain.linearRampToValueAtTime(0.78 * power, t + 0.0018);
    snapEnv.gain.exponentialRampToValueAtTime(0.0001, t + snapDur);

    nSrc.connect(hpf);
    hpf.connect(snapEnv);
    snapEnv.connect(out);
    nSrc.start(t, (t * 0.37) % 1.5, snapDur + 0.01);

    // Layer B: Saturated Upper-Mid Body Bark (cuts cleanly through phone speakers!)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    const startF = heavy ? 360 : 430;
    const endF = heavy ? 72 : 108;
    const bodyDur = heavy ? 0.13 : 0.085;
    bodyOsc.frequency.setValueAtTime(startF, t);
    bodyOsc.frequency.exponentialRampToValueAtTime(endF, t + 0.036);
    bodyOsc.frequency.exponentialRampToValueAtTime(endF * 0.78, t + bodyDur);

    const shaper = ctx.createWaveShaper();
    shaper.curve = heavy ? SAT_CURVE_HEAVY : SAT_CURVE_MEDIUM;

    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(0.001, t);
    bodyEnv.gain.linearRampToValueAtTime(0.68 * power, t + 0.002);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, t + bodyDur);

    bodyOsc.connect(shaper);
    shaper.connect(bodyEnv);
    bodyEnv.connect(out);
    bodyOsc.start(t);
    bodyOsc.stop(t + bodyDur + 0.01);

    // Layer C: Sub-Bass Shockwave (42-60 Hz)
    if (heavy || power >= 0.9) {
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      const subDur = clamp(0.16 * power, 0.12, 0.32);
      subOsc.frequency.setValueAtTime(subFreq * 1.9, t);
      subOsc.frequency.exponentialRampToValueAtTime(subFreq, t + 0.04);
      subOsc.frequency.exponentialRampToValueAtTime(34, t + subDur);

      const subEnv = ctx.createGain();
      subEnv.gain.setValueAtTime(0.001, t);
      subEnv.gain.linearRampToValueAtTime(0.75 * clamp(power, 0.6, 1.4), t + 0.004);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, t + subDur);

      // Keep sub centered mono for maximum punch
      subOsc.connect(subEnv);
      subEnv.connect(dest);
      subOsc.start(t);
      subOsc.stop(t + subDur + 0.015);
    }

    // Layer D: FM Leather/Bone Click Transient (first 14ms)
    const fmOsc = ctx.createOscillator();
    fmOsc.type = 'sine';
    fmOsc.frequency.setValueAtTime(1650, t);
    fmOsc.frequency.exponentialRampToValueAtTime(240, t + 0.014);
    const fmEnv = ctx.createGain();
    fmEnv.gain.setValueAtTime(0.45 * power, t);
    fmEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
    fmOsc.connect(fmEnv);
    fmEnv.connect(out);
    fmOsc.start(t);
    fmOsc.stop(t + 0.018);
  }

  // 3. Bruce Lee's Legendary ONE-INCH PUNCH (寸拳: Pre-vacuum suck -> Tectonic Sub Boom + Rib Crunch)
  scheduleOneInchPunch(ctx, dest, t, x = 540) {
    // 50ms reverse vacuum air compression before fist snaps!
    if (t >= 0.06) {
      const { pink } = this.getNoiseBuffers(ctx);
      const vac = ctx.createBufferSource();
      vac.buffer = pink;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.Q.value = 4.5;
      bpf.frequency.setValueAtTime(420, t - 0.055);
      bpf.frequency.exponentialRampToValueAtTime(2800, t);
      const vEnv = ctx.createGain();
      vEnv.gain.setValueAtTime(0.001, t - 0.055);
      vEnv.gain.exponentialRampToValueAtTime(0.55, t - 0.003);
      vEnv.gain.linearRampToValueAtTime(0.0001, t + 0.004);
      vac.connect(bpf);
      bpf.connect(vEnv);
      vEnv.connect(dest);
      vac.start(t - 0.055, 0.2, 0.065);
    }

    // Core heavy strike + deep 38Hz shockwave drop
    this.scheduleStrike(ctx, dest, t, { x, power: 1.48, heavy: true, subFreq: 42 });
  }

  // 4. Jackie Chan's Hardwood Long Bench Block (板凳格挡: 4 Modal Hardwood Resonators + Knock)
  scheduleWoodBlock(ctx, dest, t, { x = 580, power = 1.0 } = {}) {
    if (t < 0) return;
    const out = this.createPanner(ctx, dest, x);
    const modes = [
      { f: 392, decay: 0.085, amp: 0.46 },
      { f: 835, decay: 0.062, amp: 0.42 },
      { f: 1510, decay: 0.042, amp: 0.34 },
      { f: 2740, decay: 0.025, amp: 0.28 }
    ];

    for (const m of modes) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(m.f * 1.06, t);
      osc.frequency.exponentialRampToValueAtTime(m.f, t + 0.012);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(m.amp * power, t + 0.0015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + m.decay);

      osc.connect(env);
      env.connect(out);
      osc.start(t);
      osc.stop(t + m.decay + 0.01);
    }

    // Add punch thud underneath wood resonance
    this.scheduleStrike(ctx, dest, t, { x, power: power * 0.72, heavy: power > 1.05 });
  }

  // 5. Hardwood Bench Shatter (李三脚碎凳: Heavy Kick Boom + 14 Staggered Splinter Cracks!)
  scheduleWoodShatter(ctx, dest, t, x = 600) {
    if (t < 0) return;
    this.scheduleStrike(ctx, dest, t, { x, power: 1.42, heavy: true, subFreq: 45 });
    this.scheduleWoodBlock(ctx, dest, t, { x, power: 1.25 });

    const { white } = this.getNoiseBuffers(ctx);
    const rng = createRng(551199);

    for (let i = 0; i < 14; i++) {
      const dt = 0.006 + i * 0.017 + rng() * 0.012;
      const st = t + dt;
      const panX = clamp(x + (rng() - 0.5) * 260, 120, 960);
      const out = this.createPanner(ctx, dest, panX);

      const src = ctx.createBufferSource();
      src.buffer = white;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = 950 + rng() * 2600;
      bpf.Q.value = 3.8;

      const dur = 0.022 + rng() * 0.028;
      const env = ctx.createGain();
      const amp = (0.58 - i * 0.028) * (0.75 + rng() * 0.4);
      env.gain.setValueAtTime(Math.max(0.05, amp), st);
      env.gain.exponentialRampToValueAtTime(0.0001, st + dur);

      src.connect(bpf);
      bpf.connect(env);
      env.connect(out);
      src.start(st, (i * 0.13) % 1.4, dur + 0.01);
    }
  }

  // 6. Nunchaku Whip & Metallic Chain Rattle (双节棍舞花 + 铁链声)
  scheduleNunchakuWhip(ctx, dest, t, { x = 480, spins = 2 } = {}) {
    if (t < 0) return;
    for (let i = 0; i < spins; i++) {
      const st = t + i * 0.095;
      this.scheduleWhoosh(ctx, dest, st, {
        x,
        pitch: 1.45 + (i % 2) * 0.22,
        dur: 0.082,
        gain: 0.46
      });

      // High metallic chain link clink (6.8kHz & 9.2kHz)
      const out = this.createPanner(ctx, dest, x);
      for (const freq of [6850, 9180]) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, st + 0.03);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.11, st + 0.03);
        env.gain.exponentialRampToValueAtTime(0.0001, st + 0.062);
        osc.connect(env);
        env.connect(out);
        osc.start(st + 0.03);
        osc.stop(st + 0.066);
      }
    }
  }

  // 7. High-Speed Hardwood Weapon Clash (双节棍 vs 双板凳腿硬碰硬火花四溅!)
  scheduleWeaponClash(ctx, dest, t, { x = 540, power = 1.0, pitchShift = 1.0 } = {}) {
    if (t < 0) return;
    const out = this.createPanner(ctx, dest, x);
    // High-velocity dense hardwood clack + metallic chain ring
    const freqs = [1080 * pitchShift, 2240 * pitchShift, 3690 * pitchShift, 7450];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 3 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f * 1.04, t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.01);
      const dur = idx === 3 ? 0.045 : 0.055 - idx * 0.01;
      const env = ctx.createGain();
      env.gain.setValueAtTime((idx === 3 ? 0.16 : 0.38) * power, t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(env);
      env.connect(out);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    });

    this.scheduleStrike(ctx, dest, t, { x, power: power * 0.68, heavy: false });
  }

  // 8. Drunken Master Wine Gulp (成龙仰头喝酒音效)
  scheduleWineGulp(ctx, dest, t, x = 700) {
    if (t < 0) return;
    const out = this.createPanner(ctx, dest, x);
    for (let i = 0; i < 3; i++) {
      const st = t + i * 0.17;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, st);
      osc.frequency.exponentialRampToValueAtTime(540, st + 0.075);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, st);
      env.gain.linearRampToValueAtTime(0.36, st + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, st + 0.09);
      osc.connect(env);
      env.connect(out);
      osc.start(st);
      osc.stop(st + 0.1);
    }
  }

  // 9. Bruce Lee Stylized Dragon Battle Cry ("WATAAA!" Formant Synth)
  scheduleBruceBattleCry(ctx, dest, t, { x = 380, dur = 0.52, pitch = 560 } = {}) {
    if (t < 0) return;
    const out = this.createPanner(ctx, dest, x);

    const carrier = ctx.createOscillator();
    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(pitch * 0.62, t);
    carrier.frequency.exponentialRampToValueAtTime(pitch * 1.08, t + 0.09);
    carrier.frequency.exponentialRampToValueAtTime(pitch * 0.96, t + dur * 0.78);
    carrier.frequency.exponentialRampToValueAtTime(pitch * 0.76, t + dur);

    // Subtle vocal vibrato (6.8 Hz)
    const vib = ctx.createOscillator();
    vib.frequency.value = 6.8;
    const vibGain = ctx.createGain();
    vibGain.gain.value = 14;
    vib.connect(vibGain);
    vibGain.connect(carrier.frequency);

    // Three parallel vocal formants for fierce /a:/ shout
    const formants = [
      { f: 820, q: 5.5, g: 0.42 },
      { f: 1360, q: 6.5, g: 0.34 },
      { f: 2820, q: 7.5, g: 0.24 }
    ];

    const masterEnv = ctx.createGain();
    masterEnv.gain.setValueAtTime(0.0001, t);
    masterEnv.gain.linearRampToValueAtTime(0.42, t + 0.045);
    masterEnv.gain.setValueAtTime(0.38, t + dur * 0.65);
    masterEnv.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    for (const fm of formants) {
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = fm.f;
      bpf.Q.value = fm.q;
      const fg = ctx.createGain();
      fg.gain.value = fm.g;
      carrier.connect(bpf);
      bpf.connect(fg);
      fg.connect(masterEnv);
    }

    masterEnv.connect(out);
    carrier.start(t);
    vib.start(t);
    carrier.stop(t + dur + 0.02);
    vib.stop(t + dur + 0.02);
  }

  // 10. Floor Slide Friction Scrape
  scheduleFloorSlide(ctx, dest, t, { x = 640, dur = 0.26 } = {}) {
    if (t < 0) return;
    const { pink } = this.getNoiseBuffers(ctx);
    const out = this.createPanner(ctx, dest, x);
    const src = ctx.createBufferSource();
    src.buffer = pink;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(720, t);
    bpf.frequency.exponentialRampToValueAtTime(380, t + dur);
    bpf.Q.value = 2.0;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.28, t + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(bpf);
    bpf.connect(env);
    env.connect(out);
    src.start(t, 0.35, dur + 0.02);
  }

  // Dispatch a choreography event to its exact sound synthesis recipe (+ sidechain ducking!)
  scheduleEventAudio(ctx, sfxBus, bgmGainNode, baseBgmVol, ev, atTime) {
    const sfxType = ev.sfx;
    if (!sfxType) return;

    const power = ev.power || 1.0;
    const x = ev.x ?? 540;

    // Automatic pre-strike air whoosh for punches/kicks
    if (ev.preWhoosh !== false && (sfxType === 'punch' || sfxType === 'kick' || sfxType === 'wood_block')) {
      const lead = sfxType === 'kick' ? 0.072 : 0.048;
      if (atTime - lead >= 0) {
        this.scheduleWhoosh(ctx, sfxBus, atTime - lead, {
          x,
          pitch: sfxType === 'kick' ? 0.85 : 1.28,
          dur: lead * 1.35,
          gain: 0.36 * clamp(power, 0.7, 1.3)
        });
      }
    }

    switch (sfxType) {
      case 'whoosh':
        this.scheduleWhoosh(ctx, sfxBus, atTime, {
          x,
          pitch: ev.pitch || 1.1,
          dur: ev.dur || 0.11,
          gain: ev.gain || 0.44
        });
        break;
      case 'punch':
        this.scheduleStrike(ctx, sfxBus, atTime, { x, power, heavy: power >= 1.15 });
        break;
      case 'kick':
        this.scheduleStrike(ctx, sfxBus, atTime, { x, power: power * 1.12, heavy: true, subFreq: 48 });
        break;
      case 'one_inch_punch':
        this.scheduleOneInchPunch(ctx, sfxBus, atTime, x);
        break;
      case 'wood_block':
        this.scheduleWoodBlock(ctx, sfxBus, atTime, { x, power });
        break;
      case 'wood_shatter':
        this.scheduleWoodShatter(ctx, sfxBus, atTime, x);
        break;
      case 'nunchaku_whip':
        this.scheduleNunchakuWhip(ctx, sfxBus, atTime, { x, spins: ev.spins || 2 });
        break;
      case 'weapon_clash':
        this.scheduleWeaponClash(ctx, sfxBus, atTime, {
          x,
          power,
          pitchShift: ev.pitchShift || 1.0
        });
        break;
      case 'wine_gulp':
        this.scheduleWineGulp(ctx, sfxBus, atTime, x);
        break;
      case 'bruce_cry':
        this.scheduleBruceBattleCry(ctx, sfxBus, atTime, {
          x,
          dur: ev.dur || 0.48,
          pitch: ev.pitch || 565
        });
        break;
      case 'floor_slide':
        this.scheduleFloorSlide(ctx, sfxBus, atTime, { x, dur: ev.dur || 0.28 });
        break;
      case 'ultimate_boom':
        this.scheduleOneInchPunch(ctx, sfxBus, atTime, x);
        this.scheduleWeaponClash(ctx, sfxBus, atTime, { x, power: 1.4, pitchShift: 0.88 });
        this.scheduleWoodShatter(ctx, sfxBus, atTime + 0.015, x);
        break;
    }

    // Sidechain ducking on heavy blows so martial arts impacts slice right through the BGM!
    if (bgmGainNode && power >= 0.78 && (ev.type === 'impact' || sfxType === 'ultimate_boom')) {
      const duckRatio = clamp(1 - 0.34 * clamp(power, 0.7, 1.45), 0.42, 0.75);
      bgmGainNode.gain.setValueAtTime(baseBgmVol, atTime);
      bgmGainNode.gain.linearRampToValueAtTime(baseBgmVol * duckRatio, atTime + 0.008);
      bgmGainNode.gain.exponentialRampToValueAtTime(Math.max(0.01, baseBgmVol), atTime + 0.16);
    }
  }

  // Trigger live SFX immediately during real-time browser preview
  triggerLiveEvent(ev) {
    if (!ev.sfx) return;
    const ctx = this.ensureLiveContext();
    this.scheduleEventAudio(ctx, this.sfxBus, this.bgmGain, this.bgmVolume, ev, ctx.currentTime + 0.005);
  }

  // Deterministic faster-than-realtime 48kHz stereo offline render for MP4 export!
  async renderOfflineAudio(episode) {
    const sampleRate = 48000;
    const totalSamples = Math.ceil(episode.duration * sampleRate);
    const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
    const { bgmGain, sfxBus } = this.setupMasterGraph(offline, false);

    if (this.bgmArrayBuffer) {
      const decodedBgm = await offline.decodeAudioData(this.bgmArrayBuffer.slice(0));
      const bgmSrc = offline.createBufferSource();
      bgmSrc.buffer = decodedBgm;
      bgmSrc.connect(bgmGain);
      bgmSrc.start(0);
    }

    for (const ev of episode.events || []) {
      if (ev.sfx && ev.t >= 0 && ev.t <= episode.duration) {
        this.scheduleEventAudio(offline, sfxBus, bgmGain, this.bgmVolume, ev, ev.t);
      }
    }

    return await offline.startRendering();
  }
}
