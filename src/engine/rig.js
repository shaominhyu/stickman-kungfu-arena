// Anatomical Stickman Combat Rig: Curved Bézier Spine, Soft-IK Limbs, Verlet Cloth, Props & Smear Trails

import { TAU, clamp, lerp, arcLerpPoint, solveTwoBoneIK } from './math.js';

// Draw a smooth tapered capsule segment between (x1, y1) and (x2, y2)
export function drawCapsule(ctx, x1, y1, x2, y2, r1, r2, fill) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) {
    ctx.beginPath();
    ctx.arc(x1, y1, Math.max(r1, r2), 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
    return;
  }
  const angle = Math.atan2(dy, dx);
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);

  ctx.beginPath();
  ctx.moveTo(x1 + sin * r1, y1 - cos * r1);
  ctx.lineTo(x2 + sin * r2, y2 - cos * r2);
  ctx.arc(x2, y2, r2, angle - Math.PI / 2, angle + Math.PI / 2);
  ctx.lineTo(x1 - sin * r1, y1 + cos * r1);
  ctx.arc(x1, y1, r1, angle + Math.PI / 2, angle - Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// Deterministic Verlet ribbon for headbands, waist sashes & weapon streamers
export class VerletRibbon {
  constructor(nodeCount = 6, segLen = 13, gravity = 0.42, drag = 0.91) {
    this.nodeCount = nodeCount;
    this.segLen = segLen;
    this.gravity = gravity;
    this.drag = drag;
    this.nodes = Array.from({ length: nodeCount }, () => ({ x: 0, y: 0, ox: 0, oy: 0 }));
    this.initialized = false;
  }

  reset(x, y) {
    for (let i = 0; i < this.nodeCount; i++) {
      const n = this.nodes[i];
      n.x = n.ox = x - i * this.segLen * 0.4;
      n.y = n.oy = y + i * this.segLen * 0.8;
    }
    this.initialized = true;
  }

  step(anchorX, anchorY, windX = 0, windY = 0) {
    if (!this.initialized) this.reset(anchorX, anchorY);
    const n0 = this.nodes[0];
    n0.x = n0.ox = anchorX;
    n0.y = n0.oy = anchorY;

    for (let i = 1; i < this.nodeCount; i++) {
      const n = this.nodes[i];
      const vx = (n.x - n.ox) * this.drag;
      const vy = (n.y - n.oy) * this.drag;
      n.ox = n.x;
      n.oy = n.y;
      n.x += vx + windX;
      n.y += vy + this.gravity + windY;
    }

    for (let iter = 0; iter < 4; iter++) {
      this.nodes[0].x = anchorX;
      this.nodes[0].y = anchorY;
      for (let i = 0; i < this.nodeCount - 1; i++) {
        const a = this.nodes[i];
        const b = this.nodes[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const diff = (d - this.segLen) / d;
        if (i === 0) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          b.x -= dx * diff * 0.5;
          b.y -= dy * diff * 0.5;
        }
      }
    }
  }

  draw(ctx, color, widthStart = 7, widthEnd = 2) {
    if (!this.initialized) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < this.nodeCount - 1; i++) {
      const a = this.nodes[i];
      const b = this.nodes[i + 1];
      const t = i / (this.nodeCount - 1);
      ctx.strokeStyle = color;
      ctx.lineWidth = lerp(widthStart, widthEnd, t);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// Default neutral martial arts pose template (local space, facing = +1 right)
export function createBasePose(overrides = {}) {
  return {
    x: 340,
    y: 0, // vertical offset from standing ground (negative = air jump, positive = crouch drop)
    facing: 1,
    bodyRot: 0, // full-body aerial pitch (radians)
    spineLean: 0.12, // forward torso lean (radians)
    spineCurve: 8, // C-curve waist bend (px)
    chestIndent: 0, // impact compression (-1..+1)
    headTilt: 0.04,
    // Hand targets relative to shoulder hub (local space before facing flip)
    lHand: { x: 48, y: -12, bend: 1, smear: 0 },
    rHand: { x: 78, y: -22, bend: 1, smear: 0 },
    // Foot targets relative to standing hip/ground:
    // x is local offset from pelvisX, y is offset from groundY (0 = planted on floor, negative = lifted kick!)
    lFoot: { x: -36, y: 0, bend: 1, smear: 0 },
    rFoot: { x: 42, y: 0, bend: 1, smear: 0 },
    weapon: 'none', // 'none' | 'nunchaku' | 'bench' | 'gourd' | 'drunken' | 'dual_clubs'
    weaponAngle: 0,
    weaponSpin: 0,
    aura: 0,
    expression: 'focus', // 'focus' | 'fierce' | 'pain' | 'drunk' | 'salute'
    ghost: 0,
    ...overrides
  };
}

// Interpolate cleanly between two poses with polar-arc blending on limbs
export function interpolatePoses(p0, p1, rawT, easingFn = (t) => t, arcBias = 0.62) {
  const t = easingFn(clamp(rawT, 0, 1));
  const facing = t < 0.5 ? p0.facing : p1.facing;

  const lh = arcLerpPoint(p0.lHand, p1.lHand, t, arcBias);
  const rh = arcLerpPoint(p0.rHand, p1.rHand, t, arcBias);

  // Feet: use arc blend when kicking in the air, linear ground stride when both near floor
  const lFootAir = p0.lFoot.y < -18 || p1.lFoot.y < -18 ? arcBias * 0.75 : 0.12;
  const rFootAir = p0.rFoot.y < -18 || p1.rFoot.y < -18 ? arcBias * 0.75 : 0.12;
  // Convert foot coordinates relative to hip (~ -128y) for polar arc when kicking high
  const lf0 = { x: p0.lFoot.x, y: p0.lFoot.y + 128 };
  const lf1 = { x: p1.lFoot.x, y: p1.lFoot.y + 128 };
  const rf0 = { x: p0.rFoot.x, y: p0.rFoot.y + 128 };
  const rf1 = { x: p1.rFoot.x, y: p1.rFoot.y + 128 };
  const lfArc = arcLerpPoint(lf0, lf1, t, lFootAir);
  const rfArc = arcLerpPoint(rf0, rf1, t, rFootAir);

  return {
    x: lerp(p0.x, p1.x, t),
    y: lerp(p0.y, p1.y, t),
    facing,
    bodyRot: lerp(p0.bodyRot || 0, p1.bodyRot || 0, t),
    spineLean: lerp(p0.spineLean, p1.spineLean, t),
    spineCurve: lerp(p0.spineCurve, p1.spineCurve, t),
    chestIndent: lerp(p0.chestIndent || 0, p1.chestIndent || 0, t),
    headTilt: lerp(p0.headTilt || 0, p1.headTilt || 0, t),
    lHand: {
      x: lh.x,
      y: lh.y,
      bend: t < 0.5 ? (p0.lHand.bend ?? 1) : (p1.lHand.bend ?? 1),
      smear: Math.max(p0.lHand.smear || 0, p1.lHand.smear || 0) * Math.sin(clamp(rawT, 0, 1) * Math.PI)
    },
    rHand: {
      x: rh.x,
      y: rh.y,
      bend: t < 0.5 ? (p0.rHand.bend ?? 1) : (p1.rHand.bend ?? 1),
      smear: Math.max(p0.rHand.smear || 0, p1.rHand.smear || 0) * Math.sin(clamp(rawT, 0, 1) * Math.PI)
    },
    lFoot: {
      x: lfArc.x,
      y: Math.min(0, lfArc.y - 128),
      bend: t < 0.5 ? (p0.lFoot.bend ?? 1) : (p1.lFoot.bend ?? 1),
      smear: Math.max(p0.lFoot.smear || 0, p1.lFoot.smear || 0) * Math.sin(clamp(rawT, 0, 1) * Math.PI)
    },
    rFoot: {
      x: rfArc.x,
      y: Math.min(0, rfArc.y - 128),
      bend: t < 0.5 ? (p0.rFoot.bend ?? 1) : (p1.rFoot.bend ?? 1),
      smear: Math.max(p0.rFoot.smear || 0, p1.rFoot.smear || 0) * Math.sin(clamp(rawT, 0, 1) * Math.PI)
    },
    weapon: t < 0.85 ? p1.weapon : p1.weapon,
    weaponAngle: lerp(p0.weaponAngle || 0, p1.weaponAngle || 0, t),
    weaponSpin: lerp(p0.weaponSpin || 0, p1.weaponSpin || 0, t),
    aura: lerp(p0.aura || 0, p1.aura || 0, t),
    expression: t < 0.35 ? (p0.expression || 'focus') : (p1.expression || 'focus'),
    ghost: lerp(p0.ghost || 0, p1.ghost || 0, t)
  };
}

export class StickFighter {
  constructor(config) {
    this.id = config.id; // 'bruce' | 'jackie'
    this.name = config.name;
    this.primaryColor = config.primaryColor; // core silhouette color
    this.accentColor = config.accentColor; // yellow for Bruce, crimson for Jackie
    this.glowColor = config.glowColor;
    this.groundY = config.groundY || 1320;

    // Proportions tuned for 1080x1920 vertical cinema
    this.hipHeight = 128;
    this.spineLen = 88;
    this.neckLen = 15;
    this.headRadius = 23;
    this.upperArm = 56;
    this.foreArm = 54;
    this.thigh = 72;
    this.shin = 72;

    this.sashA = new VerletRibbon(7, 13, 0.45, 0.9);
    this.sashB = new VerletRibbon(5, 10, 0.38, 0.88);

    this.trails = {
      lHand: [],
      rHand: [],
      lFoot: [],
      rFoot: [],
      weaponTip: []
    };
    this.ghosts = [];
    this.lastJoints = null;
    this.prevPoseX = null;
  }

  reset() {
    this.sashA.initialized = false;
    this.sashB.initialized = false;
    for (const k of Object.keys(this.trails)) this.trails[k] = [];
    this.ghosts = [];
    this.lastJoints = null;
    this.prevPoseX = null;
  }

  computeJoints(pose, timeSec, shudderOffset = { x: 0, y: 0 }) {
    const f = pose.facing || 1;
    // Subtle organic breathing & martial stance micro-bounce
    const breath = Math.sin(timeSec * 5.2 + (this.id === 'bruce' ? 0 : 1.7)) * 2.2;

    const pelvisX = pose.x + shudderOffset.x;
    const pelvisY = this.groundY - this.hipHeight + pose.y + breath + shudderOffset.y;

    // Transform local rotated point around pelvis when airborne flipping
    const cosR = Math.cos((pose.bodyRot || 0) * f);
    const sinR = Math.sin((pose.bodyRot || 0) * f);
    const rotAroundPelvis = (lx, ly) => ({
      x: pelvisX + lx * cosR - ly * sinR,
      y: pelvisY + lx * sinR + ly * cosR
    });

    // Spine & chest hub
    const lean = pose.spineLean * f;
    const indent = (pose.chestIndent || 0) * -14 * f;
    const chestLocalX = Math.sin(lean) * this.spineLen + indent * 0.45;
    const chestLocalY = -Math.cos(lean) * this.spineLen;
    const waistLocalX = chestLocalX * 0.48 - pose.spineCurve * f + indent;
    const waistLocalY = chestLocalY * 0.5;

    const chest = rotAroundPelvis(chestLocalX, chestLocalY);
    const waist = rotAroundPelvis(waistLocalX, waistLocalY);

    const headAngle = lean * 0.65 + (pose.headTilt || 0) * f;
    const neckLocalX = chestLocalX + Math.sin(headAngle) * this.neckLen;
    const neckLocalY = chestLocalY - Math.cos(headAngle) * this.neckLen;
    const headLocalX = chestLocalX + Math.sin(headAngle) * (this.neckLen + this.headRadius * 0.88);
    const headLocalY = chestLocalY - Math.cos(headAngle) * (this.neckLen + this.headRadius * 0.88);
    const neck = rotAroundPelvis(neckLocalX, neckLocalY);
    const head = rotAroundPelvis(headLocalX, headLocalY);

    // Arms IK (targets are relative to chest hub in local facing space)
    const lhTarget = rotAroundPelvis(
      chestLocalX + pose.lHand.x * f,
      chestLocalY + pose.lHand.y
    );
    const rhTarget = rotAroundPelvis(
      chestLocalX + pose.rHand.x * f,
      chestLocalY + pose.rHand.y
    );
    // Elbows naturally bend downward/backward relative to forward punch
    const lArmIK = solveTwoBoneIK(
      chest.x,
      chest.y,
      lhTarget.x,
      lhTarget.y,
      this.upperArm,
      this.foreArm,
      f * (pose.lHand.bend ?? 1)
    );
    const rArmIK = solveTwoBoneIK(
      chest.x,
      chest.y,
      rhTarget.x,
      rhTarget.y,
      this.upperArm,
      this.foreArm,
      f * (pose.rHand.bend ?? 1)
    );

    // Legs IK
    // When grounded (pose.y >= -8 and foot.y >= -4), pin planted foot cleanly to groundY;
    // When jumping airborne (pose.y < -8) or kicking, carry legs naturally with aerial elevation (pose.y)!
    const lAirOffset = pose.y < -8 ? pose.y : 0;
    const rAirOffset = pose.y < -8 ? pose.y : 0;
    const lfRaw = {
      x: pelvisX + pose.lFoot.x * f,
      y: Math.min(this.groundY, this.groundY + lAirOffset + pose.lFoot.y) + shudderOffset.y * 0.25
    };
    const rfRaw = {
      x: pelvisX + pose.rFoot.x * f,
      y: Math.min(this.groundY, this.groundY + rAirOffset + pose.rFoot.y) + shudderOffset.y * 0.25
    };
    const lfTarget =
      Math.abs(pose.bodyRot || 0) > 0.15
        ? rotAroundPelvis(pose.lFoot.x * f, this.hipHeight + pose.lFoot.y)
        : lfRaw;
    const rfTarget =
      Math.abs(pose.bodyRot || 0) > 0.15
        ? rotAroundPelvis(pose.rFoot.x * f, this.hipHeight + pose.rFoot.y)
        : rfRaw;

    // Knees naturally bend forward (-f in our perpendicular convention for downward legs)
    const lLegIK = solveTwoBoneIK(
      pelvisX,
      pelvisY,
      lfTarget.x,
      lfTarget.y,
      this.thigh,
      this.shin,
      -f * (pose.lFoot.bend ?? 1)
    );
    const rLegIK = solveTwoBoneIK(
      pelvisX,
      pelvisY,
      rfTarget.x,
      rfTarget.y,
      this.thigh,
      this.shin,
      -f * (pose.rFoot.bend ?? 1)
    );

    return {
      facing: f,
      pelvis: { x: pelvisX, y: pelvisY },
      waist,
      chest,
      neck,
      head,
      headAngle,
      lElbow: { x: lArmIK.midX, y: lArmIK.midY },
      lHand: { x: lArmIK.endX, y: lArmIK.endY },
      rElbow: { x: rArmIK.midX, y: rArmIK.midY },
      rHand: { x: rArmIK.endX, y: rArmIK.endY },
      lKnee: { x: lLegIK.midX, y: lLegIK.midY },
      lFoot: { x: lLegIK.endX, y: lLegIK.endY, airborne: pose.lFoot.y < -12 },
      rKnee: { x: rLegIK.midX, y: rLegIK.midY },
      rFoot: { x: rLegIK.endX, y: rLegIK.endY, airborne: pose.rFoot.y < -12 }
    };
  }

  stepPhysics(pose, joints, timeSec) {
    const vx = this.prevPoseX === null ? 0 : pose.x - this.prevPoseX;
    this.prevPoseX = pose.x;

    // Step Verlet sashes
    const windX = clamp(-vx * 0.42 - pose.facing * 0.8, -12, 12);
    this.sashA.step(joints.pelvis.x - pose.facing * 6, joints.pelvis.y + 3, windX, -0.05);
    this.sashB.step(
      joints.head.x - pose.facing * 16,
      joints.head.y - 4,
      windX * 0.85,
      -0.12
    );

    // Record limb smear trails
    const pushTrail = (arr, pt, smearWeight, color) => {
      arr.push({ x: pt.x, y: pt.y, smear: smearWeight, color });
      if (arr.length > 6) arr.shift();
    };
    pushTrail(this.trails.lHand, joints.lHand, pose.lHand.smear || 0, this.accentColor);
    pushTrail(this.trails.rHand, joints.rHand, pose.rHand.smear || 0, this.accentColor);
    pushTrail(this.trails.lFoot, joints.lFoot, pose.lFoot.smear || 0, this.glowColor);
    pushTrail(this.trails.rFoot, joints.rFoot, pose.rFoot.smear || 0, this.glowColor);

    // Nunchaku tip trail when active
    if (pose.weapon === 'nunchaku') {
      const tip = this.getNunchakuPoints(pose, joints, timeSec).tipB;
      pushTrail(this.trails.weaponTip, tip, 1.0, '#ffd60a');
    } else if (pose.weapon === 'dual_clubs') {
      const tip = this.getClubTip(pose, joints.rHand, joints.rElbow, 1);
      pushTrail(this.trails.weaponTip, tip, 0.85, '#ff6b35');
    } else {
      this.trails.weaponTip = [];
    }

    // Ghost afterimages on high-speed dashes / flips
    if ((pose.ghost || 0) > 0.15 || Math.abs(vx) > 17) {
      this.ghosts.push({
        joints: JSON.parse(JSON.stringify(joints)),
        alpha: clamp(Math.max(pose.ghost || 0, Math.abs(vx) / 36) * 0.42, 0.12, 0.45)
      });
      if (this.ghosts.length > 4) this.ghosts.shift();
    } else if (this.ghosts.length > 0) {
      for (const g of this.ghosts) g.alpha *= 0.72;
      this.ghosts = this.ghosts.filter((g) => g.alpha > 0.04);
    }

    this.lastJoints = joints;
  }

  getNunchakuPoints(pose, joints, timeSec) {
    const hand = joints.rHand;
    const forearmAngle = Math.atan2(hand.y - joints.rElbow.y, hand.x - joints.rElbow.x);
    const stickAAngle = forearmAngle + (pose.weaponAngle || 0.3) * joints.facing;
    const stickLen = 54;
    const endA = {
      x: hand.x + Math.cos(stickAAngle) * stickLen,
      y: hand.y + Math.sin(stickAAngle) * stickLen
    };
    const chainEnd = {
      x: endA.x + Math.cos(stickAAngle + 0.5) * 14,
      y: endA.y + Math.sin(stickAAngle + 0.5) * 14
    };
    const spinSpeed = pose.weaponSpin || 0;
    const stickBAngle =
      spinSpeed !== 0
        ? timeSec * spinSpeed * 22 * joints.facing + stickAAngle
        : stickAAngle + 2.35 * joints.facing;
    const tipB = {
      x: chainEnd.x + Math.cos(stickBAngle) * stickLen,
      y: chainEnd.y + Math.sin(stickBAngle) * stickLen
    };
    return { hand, endA, chainEnd, tipB };
  }

  getClubTip(pose, hand, elbow, side = 1) {
    const baseAngle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
    const angle = baseAngle + ((pose.weaponAngle || 0) * 0.6 - 0.35 * side) * (pose.facing || 1);
    return {
      x: hand.x + Math.cos(angle) * 64,
      y: hand.y + Math.sin(angle) * 64
    };
  }

  drawSmearRibbon(ctx, trail, baseWidth = 18) {
    if (trail.length < 3) return;
    const latest = trail[trail.length - 1];
    const prev = trail[trail.length - 2];
    const speed = Math.hypot(latest.x - prev.x, latest.y - prev.y);
    if (latest.smear < 0.08 && speed < 22) return;

    const intensity = clamp(Math.max(latest.smear, (speed - 18) / 34), 0, 1.15);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      const segFrac = i / (trail.length - 1);
      const w = baseWidth * segFrac * intensity;
      if (w < 1.2) continue;

      ctx.strokeStyle = b.color;
      ctx.globalAlpha = 0.24 * segFrac * intensity;
      ctx.lineWidth = w * 1.65;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.48 * segFrac * intensity;
      ctx.lineWidth = w * 0.52;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawSilhouette(ctx, joints, pose, isGhost = false, monochromeMode = null) {
    const bodyFill = monochromeMode
      ? monochromeMode.fg
      : isGhost
        ? this.glowColor
        : this.primaryColor;
    const accent = monochromeMode ? monochromeMode.fg : this.accentColor;

    // Ground contact shadow (skip for ghosts & monochrome)
    if (!isGhost && !monochromeMode) {
      const shadowScale = clamp(1 - Math.abs(pose.y) / 260, 0.35, 1.1);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(
        joints.pelvis.x,
        this.groundY + 7,
        58 * shadowScale,
        11 * shadowScale,
        0,
        0,
        TAU
      );
      ctx.fill();
      ctx.restore();
    }

    // Fighter Qi / Dragon / Drunken Aura
    if (!isGhost && !monochromeMode && (pose.aura || 0) > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createRadialGradient(
        joints.waist.x,
        joints.waist.y,
        15,
        joints.waist.x,
        joints.waist.y,
        155
      );
      grad.addColorStop(0, this.glowColor + '66');
      grad.addColorStop(0.55, this.accentColor + '26');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.globalAlpha = clamp(pose.aura, 0, 1);
      ctx.beginPath();
      ctx.arc(joints.waist.x, joints.waist.y, 155, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Back Sash / Headband ribbons
    if (!isGhost && !monochromeMode) {
      this.sashA.draw(ctx, this.accentColor, 8.5, 2.5);
      if (this.id === 'jackie') {
        this.sashB.draw(ctx, '#e63946', 5.5, 1.8);
      }
    }

    // Back Arm & Back Leg (Left side) — with crisp rim glow for dark silhouettes
    ctx.save();
    if (!isGhost && !monochromeMode && this.id === 'bruce') {
      ctx.shadowColor = 'rgba(255, 214, 10, 0.55)';
      ctx.shadowBlur = 8;
    } else if (!isGhost && !monochromeMode && this.id === 'jackie') {
      ctx.shadowColor = 'rgba(230, 57, 70, 0.35)';
      ctx.shadowBlur = 7;
    }
    drawCapsule(ctx, joints.pelvis.x, joints.pelvis.y, joints.lKnee.x, joints.lKnee.y, 10.5, 8.5, bodyFill);
    drawCapsule(ctx, joints.lKnee.x, joints.lKnee.y, joints.lFoot.x, joints.lFoot.y, 8.5, 6.2, bodyFill);
    this.drawFootBlade(ctx, joints.lKnee, joints.lFoot, joints.facing, bodyFill, accent, isGhost || !!monochromeMode);

    drawCapsule(ctx, joints.chest.x, joints.chest.y, joints.lElbow.x, joints.lElbow.y, 8.8, 7.2, bodyFill);
    drawCapsule(ctx, joints.lElbow.x, joints.lElbow.y, joints.lHand.x, joints.lHand.y, 7.2, 5.8, bodyFill);
    this.drawFist(ctx, joints.lHand, accent, bodyFill, isGhost || !!monochromeMode);
    ctx.restore();

    // Sculpted Curved Spine / Torso
    ctx.save();
    ctx.strokeStyle = bodyFill;
    ctx.lineCap = 'round';
    ctx.lineWidth = 21;
    ctx.beginPath();
    ctx.moveTo(joints.pelvis.x, joints.pelvis.y);
    ctx.quadraticCurveTo(joints.waist.x, joints.waist.y, joints.chest.x, joints.chest.y);
    ctx.stroke();

    // Signature Costume Accent on Torso
    if (!isGhost && !monochromeMode) {
      if (this.id === 'bruce') {
        // Bruce Lee iconic Game of Death yellow side-stripe along spine & legs
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(joints.pelvis.x + joints.facing * 4, joints.pelvis.y);
        ctx.quadraticCurveTo(
          joints.waist.x + joints.facing * 5,
          joints.waist.y,
          joints.chest.x + joints.facing * 5,
          joints.chest.y
        );
        ctx.stroke();
      } else {
        // Jackie Chan crimson kung-fu vest trim & waist belt
        ctx.strokeStyle = '#e63946';
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(joints.pelvis.x - 9, joints.pelvis.y);
        ctx.lineTo(joints.pelvis.x + 9, joints.pelvis.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Neck & Head
    drawCapsule(ctx, joints.chest.x, joints.chest.y, joints.neck.x, joints.neck.y, 6.5, 5.5, bodyFill);
    ctx.beginPath();
    ctx.arc(joints.head.x, joints.head.y, this.headRadius, 0, TAU);
    ctx.fillStyle = bodyFill;
    ctx.fill();

    // Character Hair Silhouette & Expressive Eyes
    if (!isGhost && !monochromeMode) {
      this.drawHeadCharacterDetails(ctx, joints, pose);
    }

    // Front Leg (Right side) + Stripe
    drawCapsule(ctx, joints.pelvis.x, joints.pelvis.y, joints.rKnee.x, joints.rKnee.y, 11, 8.8, bodyFill);
    drawCapsule(ctx, joints.rKnee.x, joints.rKnee.y, joints.rFoot.x, joints.rFoot.y, 8.8, 6.5, bodyFill);
    if (!isGhost && !monochromeMode && this.id === 'bruce') {
      ctx.save();
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(joints.pelvis.x, joints.pelvis.y);
      ctx.lineTo(joints.rKnee.x, joints.rKnee.y);
      ctx.lineTo(joints.rFoot.x, joints.rFoot.y);
      ctx.stroke();
      ctx.restore();
    }
    this.drawFootBlade(ctx, joints.rKnee, joints.rFoot, joints.facing, bodyFill, accent, isGhost || !!monochromeMode);

    // Front Arm (Right side)
    drawCapsule(ctx, joints.chest.x, joints.chest.y, joints.rElbow.x, joints.rElbow.y, 9.2, 7.5, bodyFill);
    drawCapsule(ctx, joints.rElbow.x, joints.rElbow.y, joints.rHand.x, joints.rHand.y, 7.5, 6.0, bodyFill);
    if (!isGhost && !monochromeMode && this.id === 'bruce') {
      ctx.save();
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(joints.chest.x, joints.chest.y);
      ctx.lineTo(joints.rElbow.x, joints.rElbow.y);
      ctx.lineTo(joints.rHand.x, joints.rHand.y);
      ctx.stroke();
      ctx.restore();
    }
    this.drawFist(ctx, joints.rHand, accent, bodyFill, isGhost || !!monochromeMode);
  }

  drawFist(ctx, hand, accent, bodyFill, simple) {
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 7.6, 0, TAU);
    ctx.fillStyle = simple ? bodyFill : accent;
    ctx.fill();
  }

  drawFootBlade(ctx, knee, foot, facing, bodyFill, accent, simple) {
    const shinAngle = Math.atan2(foot.y - knee.y, foot.x - knee.x);
    const footAngle = foot.airborne ? shinAngle + 0.35 * facing : (facing > 0 ? 0 : Math.PI);
    const toeX = foot.x + Math.cos(footAngle) * 18;
    const toeY = foot.y + Math.sin(footAngle) * (foot.airborne ? 18 : 3);
    drawCapsule(ctx, foot.x, foot.y, toeX, toeY, 6.5, 4.8, simple ? bodyFill : accent);
  }

  drawHeadCharacterDetails(ctx, joints, pose) {
    const f = joints.facing;
    const hx = joints.head.x;
    const hy = joints.head.y;

    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(joints.headAngle * 0.45);

    // Rim outline for crisp visibility against dark dojo
    ctx.strokeStyle = this.accentColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, this.headRadius, 0, TAU);
    ctx.stroke();

    // Hair silhouette tufts
    ctx.fillStyle = this.primaryColor;
    if (this.id === 'bruce') {
      // Bruce Lee classic thick martial arts bowl/side-sweep spikes
      ctx.beginPath();
      ctx.moveTo(-18 * f, -14);
      ctx.lineTo(-27 * f, -22);
      ctx.lineTo(-10 * f, -25);
      ctx.lineTo(8 * f, -27);
      ctx.lineTo(22 * f, -17);
      ctx.closePath();
      ctx.fill();
    } else {
      // Jackie Chan action hair + crimson headband ribbon band
      ctx.beginPath();
      ctx.moveTo(-20 * f, -12);
      ctx.lineTo(-26 * f, -20);
      ctx.lineTo(-5 * f, -27);
      ctx.lineTo(17 * f, -22);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#e63946';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-21, -7);
      ctx.lineTo(21, -7);
      ctx.stroke();
    }

    // Eyes / Expression
    const eyeX = 10 * f;
    const eyeY = -2;
    if (pose.expression === 'pain') {
      // Jackie's iconic '> <' wincing comic expression!
      ctx.strokeStyle = this.id === 'jackie' ? '#111420' : '#ffffff';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(eyeX - 5 * f, eyeY - 5);
      ctx.lineTo(eyeX + 3 * f, eyeY);
      ctx.lineTo(eyeX - 5 * f, eyeY + 5);
      ctx.stroke();
    } else if (pose.expression === 'drunk' || pose.weapon === 'drunken') {
      // Rosy drunken cheek glow + mischievous curved eye
      ctx.fillStyle = 'rgba(230, 57, 70, 0.55)';
      ctx.beginPath();
      ctx.arc(eyeX - 2 * f, eyeY + 7, 7.5, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = this.id === 'jackie' ? '#111420' : '#ffd166';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(eyeX, eyeY + 1, 5.5, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else {
      // Fierce martial-arts eye streak
      ctx.shadowColor = this.glowColor;
      ctx.shadowBlur = 10;
      ctx.fillStyle = this.id === 'jackie' ? '#e63946' : (pose.expression === 'fierce' ? '#ffffff' : this.accentColor);
      ctx.beginPath();
      ctx.moveTo(eyeX - 5 * f, eyeY - 2);
      ctx.lineTo(eyeX + 7 * f, eyeY - 4);
      ctx.lineTo(eyeX + 5 * f, eyeY + 2);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  drawWeaponOrProp(ctx, pose, joints, timeSec, monochromeMode = null) {
    if (!pose.weapon || pose.weapon === 'none' || pose.weapon === 'drunken') return;

    ctx.save();
    if (pose.weapon === 'nunchaku') {
      const pts = this.getNunchakuPoints(pose, joints, timeSec);
      const stickColor = monochromeMode ? monochromeMode.fg : '#ffd60a';
      const stripeColor = monochromeMode ? monochromeMode.bg : '#111111';

      // Spinning blur disc when spinning rapidly
      if (!monochromeMode && Math.abs(pose.weaponSpin || 0) > 0.6) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255, 214, 10, 0.34)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(pts.chainEnd.x, pts.chainEnd.y, 50, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      // Chain
      ctx.strokeStyle = monochromeMode ? monochromeMode.fg : '#e0e6ed';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(pts.endA.x, pts.endA.y);
      ctx.lineTo(pts.chainEnd.x, pts.chainEnd.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Two hardwood yellow nunchaku sticks with black bands
      drawCapsule(ctx, pts.hand.x, pts.hand.y, pts.endA.x, pts.endA.y, 5.5, 6.5, stickColor);
      drawCapsule(ctx, pts.chainEnd.x, pts.chainEnd.y, pts.tipB.x, pts.tipB.y, 5.5, 6.8, stickColor);

      const midB = {
        x: lerp(pts.chainEnd.x, pts.tipB.x, 0.72),
        y: lerp(pts.chainEnd.y, pts.tipB.y, 0.72)
      };
      ctx.beginPath();
      ctx.arc(midB.x, midB.y, 5.5, 0, TAU);
      ctx.fillStyle = stripeColor;
      ctx.fill();
    } else if (pose.weapon === 'bench') {
      // Jackie Chan's iconic Hardwood Long Bench (长板凳)!
      const cx = (joints.lHand.x + joints.rHand.x) * 0.5;
      const cy = (joints.lHand.y + joints.rHand.y) * 0.5;
      const handAngle = Math.atan2(
        joints.rHand.y - joints.lHand.y,
        joints.rHand.x - joints.lHand.x
      );
      const angle = handAngle + (pose.weaponAngle || 0);

      ctx.translate(cx, cy);
      ctx.rotate(angle);

      const woodMain = monochromeMode ? monochromeMode.fg : '#c98a4b';
      const woodDark = monochromeMode ? monochromeMode.fg : '#8c5828';
      const woodRim = monochromeMode ? monochromeMode.bg : '#f4c089';

      // Bench legs & stretcher bar
      ctx.strokeStyle = woodDark;
      ctx.lineCap = 'round';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(-64, 6);
      ctx.lineTo(-76, 52);
      ctx.moveTo(64, 6);
      ctx.lineTo(76, 52);
      // Crossbar
      ctx.lineWidth = 6;
      ctx.moveTo(-70, 30);
      ctx.lineTo(70, 30);
      ctx.stroke();

      // Bench seat plank (176px long)
      ctx.fillStyle = woodMain;
      ctx.strokeStyle = woodRim;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-88, -9, 176, 18, 5);
      ctx.fill();
      ctx.stroke();
    } else if (pose.weapon === 'gourd') {
      // Ceramic Drunken Master Wine Gourd (酒葫芦)
      const gh = joints.rHand;
      ctx.translate(gh.x, gh.y);
      ctx.rotate((pose.weaponAngle || -0.5) * joints.facing);
      const gourdFill = monochromeMode ? monochromeMode.fg : '#d97724';
      ctx.fillStyle = gourdFill;
      ctx.beginPath();
      ctx.arc(0, 12, 17, 0, TAU);
      ctx.arc(0, -10, 11, 0, TAU);
      ctx.fill();
      if (!monochromeMode) {
        ctx.strokeStyle = '#e63946';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
      }
    } else if (pose.weapon === 'dual_clubs') {
      // Two broken hardwood bench-leg clubs wielded escrima-style!
      const woodColor = monochromeMode ? monochromeMode.fg : '#d49452';
      const tipL = this.getClubTip(pose, joints.lHand, joints.lElbow, -1);
      const tipR = this.getClubTip(pose, joints.rHand, joints.rElbow, 1);
      drawCapsule(ctx, joints.lHand.x, joints.lHand.y, tipL.x, tipL.y, 5.8, 4.5, woodColor);
      drawCapsule(ctx, joints.rHand.x, joints.rHand.y, tipR.x, tipR.y, 5.8, 4.5, woodColor);
    }
    ctx.restore();
  }

  render(ctx, pose, joints, timeSec, monochromeMode = null) {
    // 1. Afterimage ghosts
    if (!monochromeMode) {
      for (const g of this.ghosts) {
        ctx.save();
        ctx.globalAlpha = g.alpha;
        this.drawSilhouette(ctx, g.joints, pose, true, null);
        ctx.restore();
      }
    }

    // 2. Smear motion arcs behind limbs
    if (!monochromeMode) {
      this.drawSmearRibbon(ctx, this.trails.lHand, 17);
      this.drawSmearRibbon(ctx, this.trails.rHand, 19);
      this.drawSmearRibbon(ctx, this.trails.lFoot, 23);
      this.drawSmearRibbon(ctx, this.trails.rFoot, 25);
      this.drawSmearRibbon(ctx, this.trails.weaponTip, 22);
    }

    // 3. Main anatomical rig
    this.drawSilhouette(ctx, joints, pose, false, monochromeMode);

    // 4. Active weapon / prop
    this.drawWeaponOrProp(ctx, pose, joints, timeSec, monochromeMode);
  }
}
