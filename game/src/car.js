// One racing car: position, heading, velocity, and the arcade physics that
// move it. The model is a velocity vector split into forward and sideways:
// the engine pushes forward, steering turns the nose, and grip kills the
// sideways slide — loose grip while handbraking is what makes a drift.
import { CAR, STEP } from './config.js';
import { nearestSample } from './track.js';

/** A fresh car on the grid. `def` is its entry in CARS. */
export function createCar(def, x, y, angle) {
  return {
    def,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    /** Centreline sample nearest the car, and distance along the lap. */
    sample: 0,
    along: 0,
    offTrack: false,
    /** Race state, owned by the world. */
    lap: 1,
    gates: 0,
    progress: 0,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    totalMs: 0,
    finished: false,
    finishMs: 0,
    position: 0,
    drifting: false,
    scrape: false,
    wrongWay: false,
  };
}

/** Forward speed of the car, in px/s (negative when reversing). */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

/** Sideways speed of the car, in px/s. */
export function lateralSpeed(car) {
  return -car.vx * Math.sin(car.angle) + car.vy * Math.cos(car.angle);
}

/**
 * Advance one car by `dt` seconds. `drive` is { throttle: -1..1, steer:
 * -1..1, handbrake: bool } where throttle 1 is full power and -1 is full
 * brake (or reverse when nearly stopped). `surface` says if it is on asphalt.
 */
export function stepCar(car, drive, dt, surface) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const fwd = forwardSpeed(car);
  const lat = lateralSpeed(car);

  // Steering: full lock at a crawl, a gentle touch at top speed.
  const speed01 = Math.min(1, Math.abs(fwd) / CAR.topSpeed);
  const steerRate = CAR.steerLow + (CAR.steerHigh - CAR.steerLow) * speed01;
  const turning = drive.steer * steerRate * (fwd >= 0 ? 1 : -1);
  car.angle += turning * dt * Math.min(1, Math.abs(fwd) / 60 + 0.25);

  // Engine, brake and reverse along the nose.
  const accel = CAR.accel * (surface.onTrack ? 1 : CAR.offTrackAccel);
  let push = 0;
  if (drive.throttle > 0) push = drive.throttle * accel;
  else if (drive.throttle < 0) {
    push = fwd > 30 ? drive.throttle * CAR.brake : drive.throttle * CAR.reverseAccel;
  }
  const top = surface.onTrack ? CAR.topSpeed : CAR.offTrackTop;
  if (fwd < top || push < 0) {
    car.vx += fx * push * dt;
    car.vy += fy * push * dt;
  }

  // Drag: rolling resistance plus air at speed, heavier off the asphalt.
  const drag = CAR.drag + CAR.dragQuad * Math.abs(fwd) + (surface.onTrack ? 0 : CAR.offTrackDrag);
  const keep = Math.exp(-drag * dt);
  car.vx *= keep;
  car.vy *= keep;

  // Grip: sideways velocity dies fast on asphalt, slowly while drifting.
  const grip = drive.handbrake ? CAR.gripHandbrake : CAR.grip;
  const gripKeep = Math.exp(-grip * dt);
  const fwd2 = car.vx * fx + car.vy * fy;
  const lat2 = -car.vx * fy + car.vy * fx;
  car.vx = fx * fwd2 - fy * lat2 * gripKeep;
  car.vy = fy * fwd2 + fx * lat2 * gripKeep;
  car.drifting = drive.handbrake && Math.abs(lat2) > 120;

  car.x += car.vx * dt;
  car.y += car.vy * dt;
}

/** Keep a car inside the world and out of the round obstacles. */
export function collideWorld(car, obstacles, world) {
  car.scrape = false;
  if (car.x < 40) {
    car.x = 40;
    car.vx = Math.abs(car.vx) * 0.4;
    car.scrape = true;
  } else if (car.x > world.width - 40) {
    car.x = world.width - 40;
    car.vx = -Math.abs(car.vx) * 0.4;
    car.scrape = true;
  }
  if (car.y < 40) {
    car.y = 40;
    car.vy = Math.abs(car.vy) * 0.4;
    car.scrape = true;
  } else if (car.y > world.height - 40) {
    car.y = world.height - 40;
    car.vy = -Math.abs(car.vy) * 0.4;
    car.scrape = true;
  }
  for (let i = 0; i < obstacles.length; i += 1) {
    const o = obstacles[i];
    const dx = car.x - o.x;
    const dy = car.y - o.y;
    const d = Math.hypot(dx, dy);
    const min = o.r + CAR.radius;
    if (d < min && d > 0.01) {
      const push = (min - d) / d;
      car.x += dx * push;
      car.y += dy * push;
      const vn = (car.vx * dx + car.vy * dy) / d;
      if (vn < 0) {
        car.vx -= 1.6 * vn * (dx / d);
        car.vy -= 1.6 * vn * (dy / d);
      }
      car.scrape = true;
    }
  }
}

/** Push two cars apart when their circles overlap. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR.radius * 2;
  if (d >= min || d < 0.01) return;
  const push = (min - d) / 2 / d;
  a.x -= dx * push;
  a.y -= dy * push;
  b.x += dx * push;
  b.y += dy * push;
  const nx = dx / d;
  const ny = dy / d;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const impulse = -rel * 0.5;
    a.vx -= impulse * nx;
    a.vy -= impulse * ny;
    b.vx += impulse * nx;
    b.vy += impulse * ny;
  }
}

/**
 * Refresh a car's track position after it moved. Returns true when the car
 * crossed the start line having passed every gate: a lap is complete.
 */
export function updateTrackPosition(car, track, dtMs) {
  const found = nearestSample(track, car.x, car.y, car.sample);
  const before = car.along;
  car.sample = found.index;
  car.along = found.along;
  car.offTrack = found.distance > track.halfWidth;
  const crossed = before > track.length * 0.85 && car.along < track.length * 0.15;
  if (crossed && car.gates >= track.gates.length) {
    return true;
  }
  // Gates, in order, at quarters of the lap.
  for (let g = 0; g < track.gates.length; g += 1) {
    if (car.gates === g) {
      const gateAt = track.gates[g] * track.length;
      const passed = before < gateAt && car.along >= gateAt;
      if (passed) car.gates += 1;
    }
  }
  return false;
}

/** Step constant, re-exported so the world imports it from one place. */
export { STEP };
