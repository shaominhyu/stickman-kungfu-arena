// Episode 01: 李小龙 VS 成龙 (Bruce Lee vs Jackie Chan)
// Frame-locked to 132.0 BPM BGM (Drop at t = 2.7273s = beat(0), total duration = 33.18s @ 60fps)

import { createBasePose } from '../engine/rig.js';

const BPM = 132.0;
const BEAT = 60.0 / BPM; // 0.45454545s
const DROP_T = 6 * BEAT; // 2.7272727s (exact sample onset of Beat 201 kick!)

// Musical beat helper: beat(-6) = 0.000s, beat(0) = 2.727s (DROP!), beat(63) = 31.364s (Final Clash)
const beat = (b) => Number((DROP_T + b * BEAT).toFixed(4));

// Reusable Martial Arts Pose Archetypes (local coordinates, automatically mirrored by facing = 1 or -1)
const Poses = {
  // Bruce Lee iconic Jeet Kune Do Bai-Jong Guard
  jkdGuard: (x, extra = {}) =>
    createBasePose({
      x,
      y: 6,
      facing: 1,
      spineLean: 0.14,
      spineCurve: 8,
      lHand: { x: 42, y: -14, bend: 1, smear: 0 },
      rHand: { x: 82, y: -26, bend: 1, smear: 0 },
      lFoot: { x: -46, y: 0, bend: 1, smear: 0 },
      rFoot: { x: 48, y: 0, bend: 1, smear: 0 },
      ...extra
    }),

  // Bruce Lee signature thumb nose-flick!
  bruceNoseFlick: (x, phase = 'touch') =>
    createBasePose({
      x,
      y: 4,
      facing: 1,
      spineLean: phase === 'touch' ? 0.06 : 0.16,
      spineCurve: 6,
      headTilt: phase === 'touch' ? 0.12 : -0.04,
      lHand: { x: 36, y: -8, bend: 1, smear: 0 },
      rHand:
        phase === 'touch'
          ? { x: 22, y: -44, bend: 1, smear: 0.4 }
          : { x: 92, y: -28, bend: 1, smear: 0.9 },
      lFoot: { x: -44, y: 0, bend: 1 },
      rFoot: { x: 46, y: 0, bend: 1 },
      expression: 'fierce'
    }),

  // Deep coiled anticipation before explosive strike
  coilBack: (x, facing = 1, weapon = 'none', extra = {}) =>
    createBasePose({
      x,
      y: 26,
      facing,
      spineLean: -0.20,
      spineCurve: -10,
      lHand: { x: -18, y: -12, bend: 1, smear: 0 },
      rHand: { x: 24, y: -22, bend: 1, smear: 0 },
      lFoot: { x: -54, y: 0, bend: 1 },
      rFoot: { x: 34, y: 0, bend: 1 },
      weapon,
      ...extra
    }),

  // Blinding Straight Lead / Cross Punch
  punchLead: (x, facing = 1, hand = 'r', extra = {}) =>
    createBasePose({
      x,
      y: 10,
      facing,
      spineLean: 0.30,
      spineCurve: 14,
      lHand:
        hand === 'l'
          ? { x: 112, y: -22, bend: 1, smear: 1.0 }
          : { x: 22, y: -14, bend: 1, smear: 0 },
      rHand:
        hand === 'r'
          ? { x: 114, y: -26, bend: 1, smear: 1.0 }
          : { x: 26, y: -16, bend: 1, smear: 0 },
      lFoot: { x: -58, y: 0, bend: 1 },
      rFoot: { x: 56, y: 0, bend: 1 },
      expression: 'fierce',
      ...extra
    }),

  // Aerial Flying Side Kick (凌空飞踹)
  flyingSideKick: (x, facing = 1, extra = {}) =>
    createBasePose({
      x,
      y: -96,
      facing,
      bodyRot: -0.18,
      spineLean: -0.34,
      spineCurve: -8,
      lHand: { x: -34, y: -18, bend: 1, smear: 0.5 },
      rHand: { x: 54, y: -16, bend: 1, smear: 0.6 },
      lFoot: { x: -32, y: -74, bend: 1, smear: 0.5 },
      rFoot: { x: 136, y: -136, bend: 1, smear: 1.0 },
      expression: 'fierce',
      ghost: 0.9,
      ...extra
    }),

  // High / Mid / Low Kick generator (for 李三脚 & High Roundhouse)
  kickPose: (x, facing = 1, level = 'high', foot = 'r', extra = {}) => {
    const kickTargets = {
      low: { x: 112, y: -36 },
      mid: { x: 132, y: -96 },
      high: { x: 126, y: -156 }
    };
    const kt = kickTargets[level] || kickTargets.mid;
    return createBasePose({
      x,
      y: level === 'high' ? -18 : 6,
      facing,
      spineLean: level === 'high' ? -0.32 : -0.18,
      spineCurve: -10,
      lHand: { x: -24, y: -20, bend: 1, smear: 0.4 },
      rHand: { x: 56, y: -26, bend: 1, smear: 0.5 },
      lFoot:
        foot === 'l'
          ? { x: kt.x, y: kt.y, bend: 1, smear: 1.0 }
          : { x: -12, y: 0, bend: 1, smear: 0 },
      rFoot:
        foot === 'r'
          ? { x: kt.x, y: kt.y, bend: 1, smear: 1.0 }
          : { x: -10, y: 0, bend: 1, smear: 0 },
      expression: 'fierce',
      ...extra
    });
  },

  // Struck / Recoil pose with chest indentation
  hitRecoil: (x, facing = -1, severity = 1.0, weapon = 'none', extra = {}) =>
    createBasePose({
      x,
      y: 12 * severity,
      facing,
      spineLean: -0.34 * severity,
      spineCurve: -18 * severity,
      chestIndent: 0.85 * severity,
      headTilt: -0.32 * severity,
      lHand: { x: 26, y: -34, bend: 1, smear: 0 },
      rHand: { x: 42, y: -12, bend: 1, smear: 0 },
      lFoot: { x: -46, y: 0, bend: 1 },
      rFoot: { x: 38, y: 0, bend: 1 },
      weapon,
      expression: 'pain',
      ...extra
    }),

  // Jackie Chan Hardwood Bench Guard / Spin Block
  benchGuard: (x, angle = -0.25, crouch = 14, extra = {}) =>
    createBasePose({
      x,
      y: crouch,
      facing: -1,
      spineLean: 0.16,
      spineCurve: 10,
      lHand: { x: 52, y: -32, bend: 1, smear: 0.5 },
      rHand: { x: 78, y: 12, bend: 1, smear: 0.5 },
      lFoot: { x: -48, y: 0, bend: 1 },
      rFoot: { x: 48, y: 0, bend: 1 },
      weapon: 'bench',
      weaponAngle: angle,
      ...extra
    }),

  // Martial Arts Fist-and-Palm Salute (抱拳礼)
  salute: (x, facing = 1, auraColor = 0.35) =>
    createBasePose({
      x,
      y: 4,
      facing,
      spineLean: 0.08,
      spineCurve: 4,
      headTilt: 0.08,
      lHand: { x: 54, y: -22, bend: 1, smear: 0 },
      rHand: { x: 58, y: -20, bend: 1, smear: 0 },
      lFoot: { x: -26, y: 0, bend: 1 },
      rFoot: { x: 28, y: 0, bend: 1 },
      weapon: 'none',
      aura: auraColor,
      expression: 'focus'
    })
};

function buildTracksAndEvents() {
  const bruce = [];
  const jackie = [];
  const events = [];

  const kfB = (b, pose, easing = 'smooth', arcBias = 0.62) => {
    bruce.push({ t: beat(b), pose, easing, arcBias });
  };
  const kfJ = (b, pose, easing = 'smooth', arcBias = 0.62) => {
    jackie.push({ t: beat(b), pose, easing, arcBias });
  };
  const ev = (b, data) => {
    events.push({ t: beat(b), ...data });
  };

  // =========================================================================
  // ACT 0: 黄金3秒 · 宗师对峙 (beat -6 to beat 0 | 0.00s -> 2.73s)
  // =========================================================================
  ev(-5.95, {
    type: 'banner',
    title: '第一幕 · 截拳道 VS 板凳功',
    subtitle: '极速实战宗师 李小龙  对战  道具功夫之王 成龙',
    accent: '#ffd60a',
    durationFrames: 95
  });

  // 0.0s: Instant high-tension face-off
  kfB(-6.0, Poses.jkdGuard(295, { aura: 0.25 }));
  kfJ(-6.0, createBasePose({
    x: 725,
    y: 12,
    facing: -1,
    spineLean: 0.1,
    lHand: { x: 46, y: -16, bend: 1 },
    rHand: { x: 68, y: -26, bend: 1 },
    lFoot: { x: -42, y: 0, bend: 1 },
    rFoot: { x: 42, y: 0, bend: 1 }
  }));

  // Bruce signature thumb nose-flick!
  kfB(-4.7, Poses.bruceNoseFlick(302, 'touch'), 'easeOutCubic');
  kfB(-3.9, Poses.bruceNoseFlick(308, 'flick'), 'whipStrike');
  ev(-4.0, { type: 'dust', x: 305, count: 4, sfx: 'whoosh', pitch: 1.5, gain: 0.35 });

  // Jackie crouches & hoists Hardwood Long Bench off the floor!
  kfJ(-4.5, createBasePose({
    x: 720,
    y: 36,
    facing: -1,
    spineLean: 0.36,
    lHand: { x: 44, y: 38, bend: 1 },
    rHand: { x: 62, y: 42, bend: 1 },
    weapon: 'bench',
    weaponAngle: 0.1
  }), 'easeInOutCubic');
  kfJ(-3.1, Poses.benchGuard(685, -0.32, 14), 'overshoot');
  ev(-3.2, { type: 'dust', x: 690, count: 6, sfx: 'whoosh', pitch: 0.9, gain: 0.42 });

  // Coiled Riser (-1.8 -> 0.0) + Bruce Lee "WATAAA!" Dragon Battle Cry!
  kfB(-1.8, Poses.coilBack(272, 1, 'none', { aura: 0.65, expression: 'fierce' }), 'easeInOutCubic');
  kfJ(-1.2, Poses.benchGuard(660, -0.45, 22), 'easeInOutCubic');
  ev(-1.55, {
    type: 'camera',
    x: 455,
    y: 1120,
    zoom: 1.18,
    durationFrames: 42,
    sfx: 'bruce_cry',
    dur: 0.54,
    pitch: 585
  });

  // =========================================================================
  // ACT 1: BEAT 0 BASS DROP! 凌空飞踹 VS 长板凳 -> 李三脚碎凳 (beat 0 -> 16)
  // =========================================================================
  // Beat 0.0 (2.727s): FLYING DRAGON SIDE KICK SLAMS INTO WOODEN BENCH!
  kfB(-0.18, Poses.flyingSideKick(455, 1, { aura: 0.85 }), 'whipStrike');
  kfB(0.0, Poses.flyingSideKick(535, 1, { aura: 1.0 }), 'whipStrike');
  kfJ(0.0, Poses.benchGuard(652, -0.52, 26, { chestIndent: 0.45 }), 'whipStrike');

  ev(0.0, {
    type: 'impact',
    x: 598,
    y: 1142,
    color: '#ffd60a',
    power: 1.42,
    dirX: 1,
    dirY: -0.15,
    hitstop: 5,
    mangaFlash: 2,
    shake: 32,
    attacker: 'bruce',
    victim: 'jackie',
    damage: 0.08,
    callText: '轰!!',
    crackFloor: true,
    sfx: 'wood_block'
  });
  ev(0.02, {
    type: 'slash',
    x: 525,
    y: 1155,
    radius: 135,
    startAngle: -0.65,
    endAngle: 0.65,
    color: '#ffd60a',
    width: 30,
    sfx: 'floor_slide',
    dur: 0.3
  });

  // Jackie skids back sparking dust & shakes stinging hands ("哎哟手麻了!")
  kfB(0.85, Poses.jkdGuard(445), 'overshoot');
  kfJ(0.85, Poses.benchGuard(762, -0.35, 22, { expression: 'pain' }), 'easeOutExpo');
  ev(0.35, { type: 'dust', x: 735, count: 9 });

  // Beat 1.3 -> 2.3: Jackie shakes stinging right hand rapidly in comic pain!
  kfJ(1.35, createBasePose({
    x: 756,
    y: 14,
    facing: -1,
    spineLean: -0.08,
    lHand: { x: 38, y: 8, bend: 1 },
    rHand: { x: 82, y: -46, bend: 1, smear: 0.8 },
    weapon: 'bench',
    weaponAngle: 0.32,
    expression: 'pain'
  }), 'whipStrike');
  kfJ(1.85, createBasePose({
    x: 752,
    y: 16,
    facing: -1,
    spineLean: -0.05,
    lHand: { x: 38, y: 8, bend: 1 },
    rHand: { x: 64, y: -12, bend: 1, smear: 0.8 },
    weapon: 'bench',
    weaponAngle: 0.18,
    expression: 'pain'
  }), 'whipStrike');
  kfJ(2.4, Poses.benchGuard(715, -0.38, 16), 'easeOutCubic');

  // Beats 3.0, 3.5, 4.0, 4.5, 5.0, 6.0: Blistering JKD Chain Punches vs Spinning Bench Blocks!
  const chainBeats = [
    { b: 3.0, bx: 525, jx: 682, hand: 'r', bAng: -0.45, py: 1148 },
    { b: 3.5, bx: 542, jx: 690, hand: 'l', bAng: 0.38, py: 1165 },
    { b: 4.0, bx: 558, jx: 698, hand: 'r', bAng: -0.52, py: 1138 },
    { b: 4.5, bx: 572, jx: 706, hand: 'l', bAng: 0.48, py: 1170 },
    { b: 5.0, bx: 586, jx: 716, hand: 'r', bAng: -0.35, py: 1145 }
  ];
  for (const cb of chainBeats) {
    kfB(cb.b, Poses.punchLead(cb.bx, 1, cb.hand), 'whipStrike', 0.55);
    kfJ(cb.b, Poses.benchGuard(cb.jx, cb.bAng, 18), 'whipStrike', 0.55);
    ev(cb.b, {
      type: 'impact',
      x: (cb.bx + cb.jx) * 0.5 + 12,
      y: cb.py,
      color: '#ffd166',
      power: 0.82,
      dirX: 1,
      hitstop: 2,
      shake: 11,
      attacker: 'bruce',
      victim: 'jackie',
      damage: 0.02,
      sfx: 'wood_block'
    });
  }

  // Beats 6.5 -> 9.0: Jackie clamps bench over Bruce's arm & vaults into Acrobatic Double Kick!
  ev(6.4, {
    type: 'banner',
    title: '家具城战神 · 板凳锁技翻踢',
    subtitle: '借力打力 · 杂耍反击',
    accent: '#ff5964',
    durationFrames: 68
  });

  kfJ(6.5, Poses.benchGuard(675, 0.72, 26), 'whipStrike');
  kfB(6.5, Poses.punchLead(575, 1, 'r', { spineLean: 0.36 }), 'smooth');
  ev(6.5, {
    type: 'impact',
    x: 622,
    y: 1168,
    color: '#ff6b6b',
    power: 0.9,
    dirX: -1,
    hitstop: 2,
    attacker: 'jackie',
    victim: 'bruce',
    callText: '锁!',
    sfx: 'wood_block'
  });

  // Jackie vaults high off the bench & kicks Bruce back on Beat 8.0!
  kfJ(7.3, createBasePose({
    x: 625,
    y: -115,
    facing: -1,
    bodyRot: 0.32,
    spineLean: 0.25,
    lHand: { x: 35, y: 46, bend: 1 },
    rHand: { x: 55, y: 42, bend: 1 },
    lFoot: { x: 45, y: -95, bend: 1, smear: 0.7 },
    rFoot: { x: 118, y: -112, bend: 1, smear: 1.0 },
    weapon: 'bench',
    weaponAngle: 0.15,
    ghost: 0.85
  }), 'easeOutCubic');

  kfJ(8.0, createBasePose({
    x: 565,
    y: -78,
    facing: -1,
    bodyRot: 0.15,
    spineLean: -0.22,
    lHand: { x: 25, y: 12, bend: 1 },
    rHand: { x: 48, y: 20, bend: 1 },
    lFoot: { x: -24, y: -64, bend: 1 },
    rFoot: { x: 132, y: -124, bend: 1, smear: 1.0 },
    weapon: 'bench',
    weaponAngle: -0.2,
    ghost: 0.9
  }), 'whipStrike');
  kfB(8.0, Poses.hitRecoil(442, 1, 0.95), 'whipStrike');

  ev(8.0, {
    type: 'impact',
    x: 488,
    y: 1148,
    color: '#ff4d5a',
    power: 1.18,
    dirX: -1,
    hitstop: 4,
    shake: 24,
    attacker: 'jackie',
    victim: 'bruce',
    damage: 0.11,
    callText: '砰!',
    sfx: 'kick'
  });

  kfB(9.2, Poses.jkdGuard(352, { aura: 0.5, expression: 'fierce' }), 'overshoot');
  kfJ(9.2, Poses.benchGuard(648, -0.35, 14), 'overshoot');

  // Beats 10.5 -> 16.0: LEE'S THREE-KICK COMBO (李三脚: 下截膝 -> 中踹肋 -> 腾空回旋碎长凳!)
  ev(10.2, {
    type: 'banner',
    title: '截拳道绝技 · 李三脚',
    subtitle: '下盘截膝 · 中盘踹肋 · 腾空回旋碎长凳！',
    accent: '#ffd60a',
    durationFrames: 92
  });

  kfB(10.4, Poses.coilBack(385, 1, 'none', { aura: 0.7 }), 'easeInCubic');

  // Kick 1 (Beat 11.0): Low Oblique Kick
  kfB(11.0, Poses.kickPose(492, 1, 'low', 'r', { aura: 0.75 }), 'whipStrike');
  kfJ(11.0, Poses.benchGuard(645, -0.15, 22, { chestIndent: 0.3 }), 'whipStrike');
  ev(11.0, {
    type: 'impact',
    x: 585,
    y: 1265,
    color: '#ffd60a',
    power: 1.02,
    dirX: 1,
    hitstop: 3,
    shake: 18,
    attacker: 'bruce',
    victim: 'jackie',
    damage: 0.04,
    callText: '一脚!',
    sfx: 'wood_block'
  });

  // Kick 2 (Beat 13.0): Mid Piston Side Kick
  kfB(12.2, Poses.coilBack(512, 1, 'none', { y: 14 }), 'easeInQuad');
  kfB(13.0, Poses.kickPose(546, 1, 'mid', 'l', { aura: 0.88 }), 'whipStrike');
  kfJ(13.0, Poses.benchGuard(676, 0.42, 24, { chestIndent: 0.55 }), 'whipStrike');
  ev(13.0, {
    type: 'impact',
    x: 626,
    y: 1185,
    color: '#ffd60a',
    power: 1.18,
    dirX: 1,
    hitstop: 3,
    shake: 22,
    attacker: 'bruce',
    victim: 'jackie',
    damage: 0.05,
    callText: '二脚!',
    sfx: 'wood_block'
  });

  // Kick 3 (Beat 15.0 -> 16.0): Aerial Tornado Hook Kick SHATTERS THE WOODEN BENCH!
  kfB(14.3, createBasePose({
    x: 558,
    y: -95,
    facing: 1,
    bodyRot: -0.35,
    spineLean: 0.2,
    lFoot: { x: -24, y: -62, bend: 1 },
    rFoot: { x: 35, y: -110, bend: 1, smear: 0.7 },
    aura: 1.0,
    ghost: 0.9
  }), 'easeOutQuad');

  kfB(15.0, createBasePose({
    x: 598,
    y: -84,
    facing: 1,
    bodyRot: 0.12,
    spineLean: -0.36,
    lHand: { x: -36, y: -26, bend: 1 },
    rHand: { x: 64, y: -18, bend: 1 },
    lFoot: { x: -25, y: -58, bend: 1 },
    rFoot: { x: 138, y: -152, bend: 1, smear: 1.0 },
    aura: 1.0,
    ghost: 1.0,
    expression: 'fierce'
  }), 'whipStrike');

  // Bench shatters completely -> Jackie weapon becomes 'none' and flies backward!
  kfJ(15.0, Poses.hitRecoil(702, -1, 1.25, 'none'), 'whipStrike');

  ev(15.0, {
    type: 'impact',
    x: 668,
    y: 1132,
    color: '#ffd60a',
    power: 1.55,
    dirX: 1,
    dirY: -0.3,
    hitstop: 6,
    mangaFlash: 2,
    shake: 36,
    attacker: 'bruce',
    victim: 'jackie',
    damage: 0.12,
    callText: '碎凳!!',
    crackFloor: true,
    sfx: 'wood_shatter'
  });
  ev(15.0, { type: 'wood_shatter', x: 672, y: 1152, dirX: 1 });
  ev(15.02, {
    type: 'slash',
    x: 598,
    y: 1138,
    radius: 145,
    startAngle: -1.1,
    endAngle: 0.55,
    color: '#ffd60a',
    width: 34
  });

  kfB(16.2, Poses.jkdGuard(492, { aura: 0.45 }), 'overshoot');
  kfJ(16.2, Poses.hitRecoil(798, -1, 0.8, 'none'), 'easeOutExpo');

  // =========================================================================
  // ACT 2: 成龙醉拳觉醒 (丝滑闪避 + 鲤鱼打挺) VS 李小龙杀招寸拳 (beat 16 -> 32)
  // =========================================================================
  ev(16.6, {
    type: 'banner',
    title: '第二幕 · 醉八仙 · 形醉意不醉',
    subtitle: '仰头饮酒入醉境 · 毫厘闪避借力反击',
    accent: '#ff5964',
    durationFrames: 92
  });

  // Jackie pulls out Ceramic Wine Gourd & gulps 3 mouthfuls!
  kfJ(17.2, createBasePose({
    x: 785,
    y: 12,
    facing: -1,
    spineLean: -0.44,
    spineCurve: -14,
    headTilt: -0.58,
    lHand: { x: 26, y: -12, bend: 1 },
    rHand: { x: 22, y: -56, bend: 1, smear: 0.4 },
    lFoot: { x: -46, y: 0, bend: 1 },
    rFoot: { x: 42, y: 0, bend: 1 },
    weapon: 'gourd',
    weaponAngle: -0.85,
    expression: 'drunk',
    aura: 0.45
  }), 'easeInOutCubic');

  ev(17.25, { type: 'wine_splash', x: 774, y: 1068, facing: -1, sfx: 'wine_gulp' });

  // Jackie drops into swaying Drunken Eight Immortals stance!
  kfJ(19.2, createBasePose({
    x: 735,
    y: 18,
    facing: -1,
    spineLean: -0.22,
    spineCurve: 18,
    headTilt: 0.14,
    lHand: { x: 64, y: -44, bend: 1 },
    rHand: { x: 88, y: -18, bend: -1 },
    lFoot: { x: -32, y: 0, bend: 1 },
    rFoot: { x: 36, y: -14, bend: 1 },
    weapon: 'drunken',
    expression: 'drunk',
    aura: 0.8
  }), 'overshoot');

  // SILKY DODGE SHOWCASE 1 (Beat 20.5): Bruce high roundhouse kick slices millimeters over Jackie's 58° drunken limbo lean!
  kfB(19.6, Poses.coilBack(530, 1), 'easeInQuad');
  kfB(20.5, Poses.kickPose(612, 1, 'high', 'r', { ghost: 0.8 }), 'whipStrike');
  kfJ(20.5, createBasePose({
    x: 728,
    y: 44,
    facing: -1,
    spineLean: -0.92, // Deep 53-degree limbo lean backward!
    spineCurve: -22,
    headTilt: -0.35,
    lHand: { x: 52, y: -38, bend: 1, smear: 0.6 },
    rHand: { x: -24, y: -18, bend: 1, smear: 0.6 },
    lFoot: { x: -58, y: 0, bend: 1 },
    rFoot: { x: 54, y: 0, bend: 1 },
    weapon: 'drunken',
    expression: 'drunk',
    aura: 0.85,
    ghost: 0.85
  }), 'easeOutCubic');

  ev(20.42, {
    type: 'slash',
    x: 635,
    y: 1090,
    radius: 132,
    startAngle: -1.15,
    endAngle: 0.3,
    color: '#ffd60a',
    width: 24,
    sfx: 'whoosh',
    pitch: 1.35,
    dur: 0.14,
    gain: 0.55
  });

  // SILKY DODGE SHOWCASE 2 (Beat 21.8 -> 22.6): Bruce Axe Kick -> Jackie rolls & Carp Kip-Up (鲤鱼打挺)!
  kfB(21.8, Poses.kickPose(632, 1, 'mid', 'l'), 'whipStrike');
  kfJ(21.7, createBasePose({
    x: 705,
    y: 78,
    facing: -1,
    bodyRot: -0.68,
    spineLean: -0.45,
    lFoot: { x: 64, y: -68, bend: 1, smear: 0.8 },
    rFoot: { x: 88, y: -92, bend: 1, smear: 0.9 },
    weapon: 'drunken',
    ghost: 0.95
  }), 'easeOutQuad');

  // Kip-up spring launch straight into Drunken Cup-Hand 4-Hit Counter Combo!
  kfJ(22.6, createBasePose({
    x: 662,
    y: -26,
    facing: -1,
    bodyRot: 0.05,
    spineLean: 0.28,
    lHand: { x: 76, y: -24, bend: 1, smear: 0.8 },
    rHand: { x: 96, y: -32, bend: 1, smear: 0.9 },
    lFoot: { x: -38, y: 0, bend: 1 },
    rFoot: { x: 46, y: 0, bend: 1 },
    weapon: 'drunken',
    aura: 0.9,
    ghost: 0.9
  }), 'overshoot');
  ev(22.5, { type: 'dust', x: 680, count: 7, sfx: 'whoosh', pitch: 1.2, gain: 0.45 });

  // Beats 23.0, 23.5, 24.0, 25.0: Jackie lands 4 rapid Drunken Cup-Hand strikes!
  const drunkHits = [
    { b: 23.0, jx: 635, bx: 552, hand: 'r', txt: '戳!' },
    { b: 23.5, jx: 604, bx: 520, hand: 'l', txt: null },
    { b: 24.0, jx: 572, bx: 486, hand: 'r', txt: '扣!' },
    { b: 25.0, jx: 536, bx: 422, hand: 'l', txt: '醉劲!' }
  ];
  drunkHits.forEach((dh, idx) => {
    const heavy = idx === 3;
    kfJ(
      dh.b,
      Poses.punchLead(dh.jx, -1, dh.hand, {
        weapon: 'drunken',
        expression: 'drunk',
        aura: 0.95,
        spineCurve: idx % 2 === 0 ? 18 : -14
      }),
      'whipStrike'
    );
    kfB(dh.b, Poses.hitRecoil(dh.bx, 1, heavy ? 1.05 : 0.65), 'whipStrike');
    ev(dh.b, {
      type: 'impact',
      x: (dh.jx + dh.bx) * 0.5,
      y: 1150 - idx * 8,
      color: '#ff5964',
      power: heavy ? 1.24 : 0.88,
      dirX: -1,
      hitstop: heavy ? 4 : 2,
      shake: heavy ? 25 : 13,
      attacker: 'jackie',
      victim: 'bruce',
      damage: heavy ? 0.08 : 0.035,
      callText: dh.txt,
      sfx: heavy ? 'kick' : 'punch'
    });
  });

  // Beats 27.0 -> 31.5: BRUCE LEE'S LEGENDARY ONE-INCH PUNCH (截拳道杀招 · 寸拳)!
  ev(26.8, {
    type: 'banner',
    title: '截拳道杀招 · 寸拳',
    subtitle: '腰马合一 · 方寸之间雷霆爆发！',
    accent: '#ffd60a',
    durationFrames: 86
  });

  // Bruce intercepts & steps nose-to-nose inside Jackie's guard; fingertips 1 inch from chest!
  kfB(27.6, createBasePose({
    x: 476,
    y: 16,
    facing: 1,
    spineLean: 0.12,
    spineCurve: 6,
    lHand: { x: 24, y: -8, bend: 1 },
    rHand: { x: 76, y: -16, bend: 1, smear: 0.3 }, // Placed 1 inch from Jackie's chest!
    lFoot: { x: -52, y: 0, bend: 1 },
    rFoot: { x: 56, y: 0, bend: 1 },
    aura: 0.85,
    expression: 'fierce'
  }), 'easeOutCubic');

  kfJ(27.6, createBasePose({
    x: 576,
    y: 12,
    facing: -1,
    spineLean: 0.08,
    lHand: { x: 42, y: -22, bend: 1 },
    rHand: { x: 58, y: -12, bend: 1 },
    weapon: 'drunken',
    expression: 'focus'
  }), 'easeOutCubic');

  ev(27.7, {
    type: 'camera',
    x: 526,
    y: 1145,
    zoom: 1.26,
    durationFrames: 56
  });

  // Kinetic coil compression (29.2) -> ONE-INCH PUNCH DETONATION on Beat 30.0 (16.364s)!
  kfB(29.3, createBasePose({
    x: 482,
    y: 24,
    facing: 1,
    spineLean: 0.04,
    spineCurve: -8,
    lHand: { x: 14, y: -6, bend: 1 },
    rHand: { x: 79, y: -16, bend: 1 },
    lFoot: { x: -54, y: 0, bend: 1 },
    rFoot: { x: 58, y: 0, bend: 1 },
    aura: 1.0,
    expression: 'fierce'
  }), 'easeInCubic');

  kfB(30.0, Poses.punchLead(496, 1, 'r', { aura: 1.0, y: 12 }), 'whipStrike');
  kfJ(30.0, Poses.hitRecoil(602, -1, 1.35, 'none'), 'whipStrike');

  ev(30.0, {
    type: 'impact',
    x: 574,
    y: 1152,
    color: '#ffd60a',
    power: 1.65,
    dirX: 1,
    dirY: -0.18,
    hitstop: 6,
    mangaFlash: 2,
    shake: 38,
    attacker: 'bruce',
    victim: 'jackie',
    damage: 0.16,
    callText: '寸劲!!',
    crackFloor: true,
    sfx: 'one_inch_punch'
  });

  // Jackie blasts all the way across the dojo skidding dust!
  kfJ(31.6, Poses.hitRecoil(818, -1, 0.9, 'none'), 'easeOutExpo');
  kfB(31.6, Poses.jkdGuard(435, { aura: 0.6 }), 'easeOutCubic');
  ev(30.6, { type: 'dust', x: 760, count: 12, sfx: 'floor_slide', dur: 0.34 });

  // =========================================================================
  // ACT 3: 兵器白热化 · 黄色双节棍 VS 双板凳短棍 (beat 32 -> 48 | Second-Half Drop!)
  // =========================================================================
  ev(32.0, {
    type: 'banner',
    title: '第三幕 · 龙争虎斗 · 兵器交锋',
    subtitle: '李小龙黄色双节棍  VS  成龙双板凳腿短棍',
    accent: '#ffd60a',
    durationFrames: 92
  });

  // Bruce whips out Yellow Nunchaku in blazing figure-8 spin!
  kfB(32.5, createBasePose({
    x: 385,
    y: 8,
    facing: 1,
    spineLean: 0.12,
    lHand: { x: 34, y: -18, bend: 1 },
    rHand: { x: 74, y: -42, bend: 1, smear: 0.9 },
    weapon: 'nunchaku',
    weaponAngle: -0.4,
    weaponSpin: 1.65,
    aura: 0.85,
    expression: 'fierce'
  }), 'easeOutCubic');
  ev(32.5, { type: 'dust', x: 385, count: 5, sfx: 'nunchaku_whip', spins: 3 });

  // Iconic Bruce under-arm nunchaku catch pose on Beat 34.5!
  kfB(34.5, createBasePose({
    x: 412,
    y: 10,
    facing: 1,
    spineLean: 0.08,
    lHand: { x: 48, y: -22, bend: 1 },
    rHand: { x: 24, y: 6, bend: 1, smear: 0.7 },
    weapon: 'nunchaku',
    weaponAngle: 0.85,
    weaponSpin: 0,
    aura: 0.9,
    expression: 'fierce'
  }), 'whipStrike');
  ev(34.2, { type: 'dust', x: 412, count: 3, sfx: 'nunchaku_whip', spins: 2 });

  // Jackie scoops up two broken bench legs as Dual Escrima Short Clubs!
  kfJ(33.2, createBasePose({
    x: 780,
    y: 34,
    facing: -1,
    spineLean: 0.34,
    lHand: { x: 44, y: 38, bend: 1 },
    rHand: { x: 64, y: 40, bend: 1 },
    weapon: 'dual_clubs',
    weaponAngle: 0.2
  }), 'easeInOutCubic');

  kfJ(34.8, createBasePose({
    x: 702,
    y: 12,
    facing: -1,
    spineLean: 0.18,
    lHand: { x: 58, y: -28, bend: 1, smear: 0.7 },
    rHand: { x: 84, y: -14, bend: 1, smear: 0.7 },
    weapon: 'dual_clubs',
    weaponAngle: -0.4,
    aura: 0.75
  }), 'overshoot');

  // Beats 36.0 -> 40.5: Ultra-fast 132 BPM Hardwood-vs-Nunchaku Spark Clashes!
  const weaponClashes = [
    { b: 36.0, bx: 472, jx: 622, py: 1132, pitch: 0.96, txt: '锵!' },
    { b: 36.5, bx: 486, jx: 612, py: 1168, pitch: 1.04, txt: null },
    { b: 37.0, bx: 498, jx: 604, py: 1122, pitch: 1.10, txt: '啪!' },
    { b: 38.0, bx: 482, jx: 616, py: 1152, pitch: 1.02, txt: null },
    { b: 39.0, bx: 504, jx: 598, py: 1118, pitch: 1.16, txt: '锵!' },
    { b: 39.5, bx: 512, jx: 592, py: 1164, pitch: 1.22, txt: null },
    { b: 40.0, bx: 495, jx: 608, py: 1134, pitch: 1.28, txt: '火花!' }
  ];

  weaponClashes.forEach((wc, idx) => {
    const up = idx % 2 === 0;
    kfB(wc.b, createBasePose({
      x: wc.bx,
      y: 10,
      facing: 1,
      spineLean: 0.24,
      lHand: { x: 34, y: -18, bend: 1 },
      rHand: { x: 96, y: up ? -44 : 4, bend: 1, smear: 1.0 },
      lFoot: { x: -52, y: 0, bend: 1 },
      rFoot: { x: 54, y: 0, bend: 1 },
      weapon: 'nunchaku',
      weaponAngle: up ? -0.35 : 0.45,
      weaponSpin: 1.8,
      aura: 0.85,
      expression: 'fierce'
    }), 'whipStrike');

    kfJ(wc.b, createBasePose({
      x: wc.jx,
      y: 12,
      facing: -1,
      spineLean: 0.22,
      lHand: { x: up ? 88 : 42, y: up ? -38 : -10, bend: 1, smear: 1.0 },
      rHand: { x: up ? 48 : 94, y: up ? -12 : 6, bend: 1, smear: 1.0 },
      lFoot: { x: -48, y: 0, bend: 1 },
      rFoot: { x: 52, y: 0, bend: 1 },
      weapon: 'dual_clubs',
      weaponAngle: up ? -0.45 : 0.45,
      aura: 0.8
    }), 'whipStrike');

    ev(wc.b, {
      type: 'impact',
      x: (wc.bx + wc.jx) * 0.5 + 4,
      y: wc.py,
      color: idx % 2 === 0 ? '#ffd60a' : '#ff9f1c',
      power: idx === 6 ? 1.22 : 0.86,
      dirX: idx % 2 === 0 ? 1 : -1,
      hitstop: idx === 6 ? 3 : 1,
      shake: idx === 6 ? 22 : 12,
      attacker: idx % 2 === 0 ? 'bruce' : 'jackie',
      victim: idx % 2 === 0 ? 'jackie' : 'bruce',
      damage: 0.02,
      callText: wc.txt,
      sfx: 'weapon_clash',
      pitchShift: wc.pitch
    });
  });

  // Beats 41.5 -> 46.5: 9:16 VERTICAL AERIAL WEAPON CLASH (纵深高空跃击)!
  kfB(41.4, Poses.coilBack(435, 1, 'nunchaku', { weaponSpin: 1.4 }), 'easeInQuad');
  kfJ(41.4, Poses.coilBack(665, -1, 'dual_clubs'), 'easeInQuad');

  // Both leap 210px vertically into the upper dojo air!
  kfB(43.0, createBasePose({
    x: 478,
    y: -210,
    facing: 1,
    bodyRot: -0.15,
    spineLean: 0.26,
    lHand: { x: 32, y: -26, bend: 1 },
    rHand: { x: 102, y: -38, bend: 1, smear: 1.0 },
    lFoot: { x: -38, y: -88, bend: 1 },
    rFoot: { x: 52, y: -116, bend: 1 },
    weapon: 'nunchaku',
    weaponAngle: -0.2,
    weaponSpin: 2.1,
    aura: 1.0,
    ghost: 1.0
  }), 'whipStrike');

  kfJ(43.0, createBasePose({
    x: 596,
    y: -206,
    facing: -1,
    bodyRot: -0.15,
    spineLean: 0.26,
    lHand: { x: 86, y: -36, bend: 1, smear: 1.0 },
    rHand: { x: 96, y: -14, bend: 1, smear: 1.0 },
    lFoot: { x: -36, y: -85, bend: 1 },
    rFoot: { x: 48, y: -112, bend: 1 },
    weapon: 'dual_clubs',
    weaponAngle: -0.35,
    aura: 1.0,
    ghost: 1.0
  }), 'whipStrike');

  ev(43.0, {
    type: 'impact',
    x: 538,
    y: 930,
    color: '#ffd60a',
    power: 1.4,
    dirX: 1,
    dirY: -0.5,
    hitstop: 5,
    shake: 28,
    attacker: 'bruce',
    victim: 'both',
    damage: 0.05,
    callText: '空战!!',
    sfx: 'weapon_clash',
    pitchShift: 1.18
  });
  ev(43.02, {
    type: 'slash',
    x: 538,
    y: 930,
    radius: 155,
    startAngle: 0,
    endAngle: Math.PI * 2,
    color: '#ffd60a',
    width: 22
  });

  // Graceful opposite-corner landings on Beat 46.0
  kfB(46.0, Poses.coilBack(248, 1, 'nunchaku', { weaponSpin: 1.2, aura: 0.9 }), 'overshoot');
  kfJ(46.0, Poses.coilBack(804, -1, 'dual_clubs', { aura: 0.9 }), 'overshoot');
  ev(46.0, { type: 'dust', x: 248, count: 8, sfx: 'floor_slide', dur: 0.22 });
  ev(46.02, { type: 'dust', x: 804, count: 8 });

  // =========================================================================
  // ACT 4: 巅峰大招对轰 & 宗师致敬悬念收尾 (beat 48 -> 66 | 24.55s -> 33.18s)
  // =========================================================================
  ev(48.0, {
    type: 'banner',
    title: '终极高潮 · 巅峰无影快打',
    subtitle: '全功率爆发 · 拳腿兵器极限对轰！',
    accent: '#ffd60a',
    durationFrames: 90
  });

  // High-speed sprint to center + 8-hit close-quarters blitz (Beats 50.0 -> 54.0)
  const blitzBeats = [50.0, 50.5, 51.0, 51.5, 52.0, 52.5, 53.0, 54.0];
  blitzBeats.forEach((bb, idx) => {
    const isLast = idx === blitzBeats.length - 1;
    const bruceTurn = idx % 2 === 0;

    if (idx % 3 === 2) {
      kfB(bb, Poses.kickPose(468, 1, 'high', 'r', { weapon: 'nunchaku', aura: 1.0, ghost: 0.8 }), 'whipStrike');
    } else {
      kfB(bb, Poses.punchLead(465, 1, bruceTurn ? 'r' : 'l', { weapon: 'nunchaku', weaponSpin: 2.0, aura: 1.0 }), 'whipStrike');
    }

    if (idx % 3 === 1) {
      kfJ(bb, Poses.kickPose(582, -1, 'mid', 'r', { weapon: 'dual_clubs', aura: 1.0, ghost: 0.8 }), 'whipStrike');
    } else {
      kfJ(bb, Poses.punchLead(580, -1, bruceTurn ? 'l' : 'r', { weapon: 'dual_clubs', aura: 1.0 }), 'whipStrike');
    }

    ev(bb, {
      type: 'impact',
      x: 524 + (bruceTurn ? 12 : -12),
      y: 1118 + (idx % 3) * 28,
      color: bruceTurn ? '#ffd60a' : '#ff4d5a',
      power: isLast ? 1.38 : 0.92,
      dirX: bruceTurn ? 1 : -1,
      hitstop: isLast ? 4 : 1,
      shake: isLast ? 28 : 14,
      attacker: 'bruce', // Build thrilling 8-hit clash combo!
      victim: 'both',
      damage: 0.015,
      callText: isLast ? '震退!!' : null,
      sfx: idx % 2 === 0 ? 'weapon_clash' : 'kick',
      pitchShift: 1.0 + idx * 0.04
    });
  });

  // Both blast apart to opposite sides (Beat 56.0) & coil for ULTIMATE FINALE!
  kfB(56.2, Poses.coilBack(218, 1, 'nunchaku', { y: 32, aura: 1.0, weaponSpin: 2.2 }), 'easeOutExpo');
  kfJ(56.2, Poses.coilBack(818, -1, 'dual_clubs', { y: 32, aura: 1.0 }), 'easeOutExpo');
  ev(56.2, { type: 'dust', x: 218, count: 10 });
  ev(56.22, { type: 'dust', x: 818, count: 10 });

  ev(57.0, {
    type: 'banner',
    title: '终极奥义 · 双龙争霸',
    subtitle: '截拳飞龙踢  VS  醉舞双棍杀',
    accent: '#ffd60a',
    durationFrames: 84
  });

  // Bullet-time cinematic aerial wind-up (Beats 58.5 -> 62.5) + Bruce Battle Cry!
  ev(58.8, {
    type: 'camera',
    x: 518,
    y: 1020,
    zoom: 1.15,
    durationFrames: 75,
    sfx: 'bruce_cry',
    dur: 0.62,
    pitch: 610
  });

  kfB(60.5, createBasePose({
    x: 355,
    y: -185,
    facing: 1,
    bodyRot: -0.25,
    spineLean: -0.22,
    lHand: { x: -25, y: -32, bend: 1 },
    rHand: { x: 86, y: -52, bend: 1, smear: 0.9 },
    lFoot: { x: -32, y: -78, bend: 1 },
    rFoot: { x: 96, y: -124, bend: 1, smear: 0.9 },
    weapon: 'nunchaku',
    weaponSpin: 2.4,
    aura: 1.0,
    ghost: 1.0,
    expression: 'fierce'
  }), 'easeInOutCubic');

  kfJ(60.5, createBasePose({
    x: 682,
    y: -185,
    facing: -1,
    bodyRot: -0.25,
    spineLean: -0.18,
    lHand: { x: 78, y: -48, bend: 1, smear: 0.9 },
    rHand: { x: 92, y: -24, bend: 1, smear: 0.9 },
    lFoot: { x: -28, y: -76, bend: 1 },
    rFoot: { x: 94, y: -122, bend: 1, smear: 0.9 },
    weapon: 'dual_clubs',
    aura: 1.0,
    ghost: 1.0,
    expression: 'fierce'
  }), 'easeInOutCubic');

  // BEAT 63.0 (31.364s — FINAL MASSIVE BEAT OF THE 132 BPM DROP!): ULTIMATE MID-AIR COLLISION!
  kfB(63.0, Poses.flyingSideKick(456, 1, {
    y: -158,
    weapon: 'nunchaku',
    weaponSpin: 2.6,
    aura: 1.0
  }), 'whipStrike');

  kfJ(63.0, Poses.flyingSideKick(584, -1, {
    y: -158,
    weapon: 'dual_clubs',
    aura: 1.0
  }), 'whipStrike');

  ev(63.0, {
    type: 'impact',
    x: 520,
    y: 1015,
    color: '#ffd60a',
    power: 1.85,
    dirX: 1,
    dirY: -0.35,
    hitstop: 7,
    mangaFlash: 3,
    shake: 44,
    attacker: 'bruce',
    victim: 'both',
    damage: 0.04,
    callText: '龙争虎斗!!',
    crackFloor: true,
    sfx: 'ultimate_boom'
  });
  ev(63.02, {
    type: 'slash',
    x: 520,
    y: 1015,
    radius: 210,
    startAngle: 0,
    endAngle: Math.PI * 2,
    color: '#ffffff',
    width: 38
  });

  // Epic Choir Reverb Tail (31.82s -> 33.18s): Both legends land in Fist-and-Palm Salute (抱拳致敬)!
  kfB(65.0, Poses.salute(335, 1, 0.55), 'overshoot');
  kfJ(65.0, Poses.salute(668, -1, 0.55), 'overshoot');
  ev(64.8, { type: 'dust', x: 335, count: 9 });
  ev(64.82, { type: 'dust', x: 668, count: 9 });

  kfB(67.0, Poses.salute(335, 1, 0.65), 'smooth');
  kfJ(67.0, Poses.salute(668, -1, 0.65), 'smooth');

  events.sort((a, b) => a.t - b.t);
  return { tracks: { bruce, jackie }, events };
}

const built = buildTracksAndEvents();

export const episode01 = {
  id: 'ep01-bruce-vs-jackie',
  number: 1,
  title: '第一集：李小龙 VS 成龙',
  subtitle: '截拳道双节棍 对决 板凳功醉八仙',
  hudTag: '火柴人功夫宇宙 · EP.01',
  fps: 60,
  duration: 33.18,
  bpm: BPM,
  dropTime: DROP_T,
  bgmUrl: './assets/audio/bgm_ep01.mp3',
  exportFilename: 'stickman-ep01-bruce-lee-vs-jackie-chan-1080p60.mp4',
  acts: [
    { label: '黄金3秒对峙', time: 0.0 },
    { label: '飞踹 vs 板凳功', time: 2.73 },
    { label: '李三脚碎长凳', time: 7.5 },
    { label: '醉拳丝滑闪避', time: 10.4 },
    { label: '绝杀寸拳', time: 15.2 },
    { label: '双节棍白热化', time: 17.3 },
    { label: '终极对轰致敬', time: 28.2 }
  ],
  tracks: built.tracks,
  events: built.events
};
