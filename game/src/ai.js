// The driver every rival uses — and the autopilot that stages the
// screenshots and the balance simulations. It steers at a point ahead on
// the racing line and brakes for the corner coming up, so a rival that
// brakes late loses time and one that brakes early keeps it.
import { CAR } from './config.js';
import { cornerSpeed, pointAt } from './track.js';

/** Wrap an angle to [-PI, PI]. */
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Drive one car for a step. `car` is the car, `track` the circuit,
 * `lateral` its offset from the centreline in pixels, `skill` its pace
 * (1.0 is par), `ahead` how far the field's leader is in front of it (for
 * rubber-banding), and `behind` how far the last car is behind it.
 * Returns { throttle, steer, handbrake }.
 *
 * A car that cannot move while trying to (pinned on a tyre stack, beached
 * on the grass) reverses out for a second instead of pushing forever:
 * without this a rival can sit against a barrier for a whole lap.
 */
export function driveCar(car, track, lateral, skill, ahead, behind) {
  const fwd = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  // Stuck recovery: reversing out of a barrier.
  if (car.recoverMs > 0) {
    car.recoverMs -= 1000 / 60;
    return { throttle: -1, steer: car.recoverSteer || 0, handbrake: false };
  }
  if (Math.abs(fwd) < 40) {
    car.stuckMs = (car.stuckMs || 0) + 1000 / 60;
    if (car.stuckMs > 1200) {
      car.stuckMs = 0;
      car.recoverMs = 900;
      // Alternate the reverse direction each time, so a car pinned
      // against a barrier does not keep backing into the same one.
      car.stuckCount = (car.stuckCount || 0) + 1;
      car.recoverSteer = car.stuckCount % 2 === 0 ? 0.6 : -0.6;
      return { throttle: -1, steer: car.recoverSteer, handbrake: false };
    }
  } else {
    car.stuckMs = 0;
  }
  // Look ahead further the faster the car goes.
  const look = 120 + Math.abs(fwd) * 0.35;
  const target = pointAt(track, car.along + look);
  // The racing line: centreline shifted sideways by this car's offset.
  const nx = -target.ty;
  const ny = target.tx;
  const tx = target.x + nx * lateral;
  const ty = target.y + ny * lateral;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  let steer = wrapAngle(wantAngle - car.angle) / 0.6;
  steer = Math.max(-1, Math.min(1, steer));

  // Target speed from the corner ahead, scaled by skill and the field:
  // a leader eases off a touch, a straggler gets a little back, so the
  // pack stays close for a whole race.
  let targetSpeed = cornerSpeed(track, car.along + 60, CAR.topSpeed) * skill;
  if (ahead > 500) targetSpeed *= 0.98;
  if (behind > 500) targetSpeed *= 1.02;
  if (car.offTrack) targetSpeed = Math.min(targetSpeed, 320);

  let throttle = 0;
  if (fwd < targetSpeed - 12) throttle = 1;
  else if (fwd > targetSpeed + 25) throttle = -1;
  return { throttle, steer, handbrake: false };
}

/**
 * A driver for the player's car that a screenshot or a simulation steers
 * with: same line, full pace, no rubber-banding.
 */
export function autopilot(car, track, lateral) {
  return driveCar(car, track, lateral, 1.0, 0, 0);
}
