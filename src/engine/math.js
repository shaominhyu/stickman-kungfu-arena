// Deterministic Math, Martial Arts Easing, Polar-Arc Interpolation & Soft-Reach 2-Bone IK

export const TAU = Math.PI * 2;

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  if (Math.abs(b - a) < 1e-9) return 0;
  return clamp((v - a) / (b - a), 0, 1);
}

// Deterministic PRNG (Mulberry32) so replays and frame-by-frame MP4 exports match bit-for-bit
export function createRng(seed = 1337) {
  let a = seed >>> 0;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Martial arts specialized easing functions
export const Easing = {
  linear: (t) => t,
  smooth: (t) => t * t * (3 - 2 * t),
  smoother: (t) => t * t * t * (t * (t * 6 - 15) + 10),
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeInCubic: (t) => t * t * t,
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  easeOutExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  easeInExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  // Martial arts whip strike: brief coil -> explosive acceleration -> crisp lock
  whipStrike: (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return 1 - Math.pow(1 - t, 4.2);
  },
  // Slight muscular overshoot & settle for heavy landings/blocks
  overshoot: (t, s = 1.35) => {
    const u = t - 1;
    return u * u * ((s + 1) * u + s) + 1;
  },
  // Heavy coil anticipation before release
  coilIn: (t) => t * t * (2.2 * t - 1.2)
};

// Polar-blended interpolation around a pivot (shoulder/hip) so kicks & hooks trace circular arcs
// instead of cutting linearly through the torso.
export function arcLerpPoint(p0, p1, t, arcBias = 0.65) {
  const lx = lerp(p0.x, p1.x, t);
  const ly = lerp(p0.y, p1.y, t);
  const r0 = Math.hypot(p0.x, p0.y);
  const r1 = Math.hypot(p1.x, p1.y);
  if (r0 < 6 || r1 < 6 || arcBias <= 0.001) {
    return { x: lx, y: ly };
  }
  const a0 = Math.atan2(p0.y, p0.x);
  let da = Math.atan2(p1.y, p1.x) - a0;
  while (da > Math.PI) da -= TAU;
  while (da < -Math.PI) da += TAU;

  const r = lerp(r0, r1, t);
  const a = a0 + da * t;
  const px = Math.cos(a) * r;
  const py = Math.sin(a) * r;
  return {
    x: lerp(lx, px, arcBias),
    y: lerp(ly, py, arcBias)
  };
}

// Soft-Reach 2-Bone Analytic Inverse Kinematics
// Eliminates the classic "IK knee/elbow velocity pop" as a limb approaches full extension.
export function solveTwoBoneIK(x0, y0, tx, ty, L1, L2, bendDir = 1) {
  const dx = tx - x0;
  const dy = ty - y0;
  const rawDist = Math.hypot(dx, dy);
  const maxReach = L1 + L2;
  const minReach = Math.abs(L1 - L2) + 4;

  if (rawDist < 1e-4) {
    return {
      midX: x0 + L1 * 0.5 * bendDir,
      midY: y0 + L1 * 0.5,
      endX: x0,
      endY: y0 + minReach
    };
  }

  // Smooth C1 compression near maxReach (92% -> 99.6% of maxReach) to avoid infinite angular derivative
  const softStart = maxReach * 0.92;
  let d = rawDist;
  if (d > softStart) {
    const span = maxReach * 0.996 - softStart;
    const excess = d - softStart;
    d = softStart + span * Math.tanh(excess / Math.max(1, span));
  }
  d = Math.max(minReach, d);

  const ux = dx / rawDist;
  const uy = dy / rawDist;

  const cosAngle = clamp((d * d + L1 * L1 - L2 * L2) / (2 * d * L1), -1, 1);
  const l = L1 * cosAngle;
  const h = Math.sqrt(Math.max(0, L1 * L1 - l * l));

  const px = -uy * bendDir;
  const py = ux * bendDir;

  return {
    midX: x0 + ux * l + px * h,
    midY: y0 + uy * l + py * h,
    endX: x0 + ux * d,
    endY: y0 + uy * d
  };
}
