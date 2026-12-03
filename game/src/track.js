// The circuit: a smooth closed loop through the control points, sampled
// finely so every car can ask "where am I on the track, and how far along".
import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLE_STEP, START_POINT } from './config.js';

/** Catmull-Rom point at t in [0,1] between p1 and p2. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  };
}

/** Build the sampled centreline: points, tangents, length and gates. */
export function createTrack() {
  const points = TRACK_POINTS;
  const n = points.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(2, Math.ceil(segLen / TRACK_SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  // Cumulative distance along the loop, then the tangent at each sample.
  const count = samples.length;
  const dist = new Array(count);
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const next = samples[(i + 1) % count];
    dist[i] = length;
    length += Math.hypot(next.x - samples[i].x, next.y - samples[i].y);
  }
  const tangents = samples.map((p, i) => {
    const next = samples[(i + 1) % count];
    const prev = samples[(i - 1 + count) % count];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  });
  // Curvature at each sample, from the turn of the tangent: 0 on a straight.
  const curvature = samples.map((p, i) => {
    const a = tangents[(i - 4 + count) % count];
    const b = tangents[(i + 4) % count];
    const cross = a.x * b.y - a.y * b.x;
    const dot = a.x * b.x + a.y * b.y;
    return Math.atan2(cross, dot);
  });
  // Rotate the samples so index 0 is the start/finish line.
  let startIndex = 0;
  let best = Infinity;
  for (let i = 0; i < count; i += 1) {
    const d = Math.hypot(samples[i].x - START_POINT.x, samples[i].y - START_POINT.y);
    if (d < best) {
      best = d;
      startIndex = i;
    }
  }
  const rotate = (arr) => arr.slice(startIndex).concat(arr.slice(0, startIndex));
  const rotated = rotate(samples);
  const rotatedDist = new Array(count);
  let run = 0;
  for (let i = 0; i < count; i += 1) {
    rotatedDist[i] = run;
    const next = rotated[(i + 1) % count];
    run += Math.hypot(next.x - rotated[i].x, next.y - rotated[i].y);
  }
  const track = {
    samples: rotated,
    tangents: rotate(tangents),
    curvature: rotate(curvature),
    dist: rotatedDist,
    length: run,
    count,
    halfWidth: TRACK_HALF_WIDTH,
    /** Gates at quarters of the lap; a lap counts only after passing them. */
    gates: [0.25, 0.5, 0.75],
  };
  return track;
}

/**
 * Nearest centreline sample to (x, y), searching a window around `hint`
 * (the last known index). Returns { index, distance, along } where `along`
 * is the distance along the lap in [0, length).
 */
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  const window = 60;
  let bestIndex = hint;
  let bestD2 = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIndex = i;
    }
  }
  // The hint may have drifted after a spin: fall back to a full scan.
  if (bestD2 > 400 * 400) {
    for (let i = 0; i < count; i += 1) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIndex = i;
      }
    }
  }
  return { index: bestIndex, distance: Math.sqrt(bestD2), along: track.dist[bestIndex] };
}

/** True when (x, y) is on the asphalt ribbon. */
export function onTrack(track, x, y, hint) {
  return nearestSample(track, x, y, hint).distance <= track.halfWidth;
}

/**
 * The target speed, in px/s, for a car at `along` with `topSpeed`: slow
 * for the corner ahead, flat out on the straight. Looks this far ahead.
 */
export function cornerSpeed(track, along, topSpeed) {
  const look = 260;
  let worst = 0;
  const steps = 24;
  for (let s = 0; s < steps; s += 1) {
    const d = along + (look * s) / steps;
    const i = Math.floor((d / track.length) * track.count) % track.count;
    const c = Math.abs(track.curvature[i]);
    if (c > worst) worst = c;
  }
  // Curvature is the turn per ~40 px; convert to a radius and a safe speed.
  const radius = worst < 0.004 ? Infinity : 40 / worst;
  if (!Number.isFinite(radius)) return topSpeed;
  const safe = Math.sqrt(2.6 * radius * 60);
  return Math.min(topSpeed, Math.max(240, safe));
}

/** A point on the centreline at distance `along`, plus its tangent. */
export function pointAt(track, along) {
  const a = ((along % track.length) + track.length) % track.length;
  const i = Math.floor((a / track.length) * track.count) % track.count;
  return { x: track.samples[i].x, y: track.samples[i].y, tx: track.tangents[i].x, ty: track.tangents[i].y };
}
