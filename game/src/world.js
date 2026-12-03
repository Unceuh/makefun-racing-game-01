// The race itself: the grid, the countdown, the laps, the positions and
// the finish. The world owns the cars and the scenery; the renderer only
// paints what is here, and the input only tells it what the player wants.
import { CARS, CAR_COUNT, COUNTDOWN_SECONDS, FINISH_HOLD_SECONDS, LAPS, STEP, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createTrack, nearestSample, pointAt } from './track.js';
import { collideCars, collideWorld, createCar, forwardSpeed, stepCar, updateTrackPosition } from './car.js';
import { autopilot, driveCar } from './ai.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISH = 'finish';
export const SCREEN_RESULTS = 'results';

export const EVENT_FINISH = 1;

/** Grid slots: two columns behind the line, 70 px apart. */
function gridSpot(track, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 40 + row * 70;
  const side = col === 0 ? -34 : 34;
  const p = pointAt(track, track.length - back);
  const nx = -p.ty;
  const ny = p.tx;
  return { x: p.x + nx * side, y: p.y + ny * side, angle: Math.atan2(p.ty, p.tx) };
}

/** Scatter the palms and tyre stacks, keeping them off the asphalt. */
function buildScenery(track, random) {
  const palms = [];
  let tries = 0;
  while (palms.length < 90 && tries < 3000) {
    tries += 1;
    const x = 80 + random() * (WORLD.width - 160);
    const y = 80 + random() * (WORLD.height - 160);
    const near = nearestSample(track, x, y, 0);
    if (near.distance > 150) palms.push({ x, y, r: 10 + random() * 8, lean: random() * Math.PI * 2 });
  }
  // Tyre stacks guard the outside of the sharpest corners.
  const stacks = [];
  for (let i = 0; i < track.count; i += 80) {
    if (Math.abs(track.curvature[i]) < 0.012) continue;
    const p = track.samples[i];
    const turn = track.curvature[i] > 0 ? 1 : -1;
    const nx = -track.tangents[i].y * turn;
    const ny = track.tangents[i].x * turn;
    for (let k = 0; k < 2; k += 1) {
      stacks.push({ x: p.x + nx * (100 + k * 30), y: p.y + ny * (100 + k * 30), r: 16 });
    }
  }
  return { palms, stacks };
}

/** A fresh race from a seed. */
export function createWorld(seed) {
  const random = createRandom(seed);
  const track = createTrack();
  const scenery = buildScenery(track, random);
  const world = {
    seed,
    track,
    scenery,
    cars: [],
    screen: SCREEN_TITLE,
    countdownMs: 0,
    raceMs: 0,
    finishMs: 0,
    message: '',
    messageMs: 0,
    particles: [],
    bestLapMs: 0,
    results: null,
    autopilotPlayer: false,
  };
  resetRace(world, random);
  return world;
}

/** Put every car back on the grid and clear the race state. */
export function resetRace(world, random) {
  // Shuffle the seven rivals; the player always starts last, P8, so the
  // race is about fighting through the field.
  const rivals = CARS.slice(1).map((def) => ({ def }));
  for (let i = rivals.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = rivals[i];
    rivals[i] = rivals[j];
    rivals[j] = tmp;
  }
  const order = [...rivals, { def: CARS[0] }];
  world.cars = order.map(({ def }, slot) => {
    const spot = gridSpot(world.track, slot);
    const car = createCar(def, spot.x, spot.y, spot.angle);
    const found = nearestSample(world.track, car.x, car.y, 0);
    car.sample = found.index;
    car.along = found.along;
    /** Progress accumulates from the grid, so crossing the start line
     * never drops it: the delta along the lap is wrapped each step. */
    car.prevAlong = car.along;
    car.progress = 0;
    car.lateral = slot % 2 === 0 ? -22 : 22;
    car.skill = def.skill * (0.985 + random() * 0.03);
    return car;
  });
  world.cars[world.cars.length - 1].lateral = 0;
  world.playerIndex = world.cars.length - 1;
  // Positions from the grid order, so the HUD never shows 0/8.
  rankCars(world);
  world.screen = SCREEN_TITLE;
  world.countdownMs = 0;
  world.raceMs = 0;
  world.finishMs = 0;
  world.message = '';
  world.messageMs = 0;
  world.particles = [];
  world.results = null;
}

/** Begin the countdown from the title screen. */
export function startRace(world) {
  world.screen = SCREEN_COUNTDOWN;
  world.countdownMs = COUNTDOWN_SECONDS * 1000;
  world.raceMs = 0;
  for (const car of world.cars) {
    car.lap = 1;
    car.gates = 0;
    car.lapStart = 0;
    car.lastLapMs = 0;
    car.bestLapMs = 0;
    car.totalMs = 0;
    car.finished = false;
    car.finishMs = 0;
  }
}

/** Sort the cars by progress and number their positions. */
function rankCars(world) {
  const sorted = [...world.cars].sort((a, b) => b.progress - a.progress);
  sorted.forEach((car, i) => {
    car.position = i + 1;
  });
  return sorted;
}

/** A puff of smoke or a spray of sparks at (x, y). */
function addParticles(world, x, y, kind, n) {
  for (let i = 0; i < n; i += 1) {
    world.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 120,
      vy: (Math.random() - 0.5) * 120,
      life: 0.4 + Math.random() * 0.4,
      max: 0.8,
      kind,
    });
  }
  if (world.particles.length > 240) world.particles.splice(0, world.particles.length - 240);
}

/**
 * Advance the world one fixed step. `drive` is the player's input; when
 * `autopilotPlayer` is set the player drives itself. Returns event flags.
 */
export function stepWorld(world, drive, dtMs) {
  const dt = dtMs / 1000;
  let events = 0;
  if (world.screen === SCREEN_COUNTDOWN) {
    world.countdownMs -= dtMs;
    if (world.countdownMs <= 0) {
      world.screen = SCREEN_RACE;
      world.raceMs = 0;
      for (const car of world.cars) car.lapStart = 0;
    }
    return events;
  }
  if (world.screen !== SCREEN_RACE && world.screen !== SCREEN_FINISH) return events;
  world.raceMs += dtMs;

  const ranked = rankCars(world);
  const leader = ranked[0];
  const last = ranked[ranked.length - 1];
  const playerIndex = world.playerIndex;
  for (let i = 0; i < world.cars.length; i += 1) {
    const car = world.cars[i];
    if (car.finished) continue;
    const isPlayer = i === playerIndex;
    let input;
    if (isPlayer && !world.autopilotPlayer) input = drive;
    else {
      const ahead = leader.progress - car.progress;
      const behind = car.progress - last.progress;
      input = driveCar(car, world.track, car.lateral, car.skill, ahead, behind);
    }
    stepCar(car, input, dt, { onTrack: !car.offTrack });
    collideWorld(car, world.scenery.stacks, WORLD);
    const lapped = updateTrackPosition(car, world.track, dtMs);
    const delta = car.along - car.prevAlong;
    const wrapped = delta > world.track.length / 2 ? delta - world.track.length
      : delta < -world.track.length / 2 ? delta + world.track.length : delta;
    car.progress += wrapped;
    car.prevAlong = car.along;
    if (lapped) {
      const lapMs = world.raceMs - car.lapStart;
      car.lastLapMs = lapMs;
      if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      car.lapStart = world.raceMs;
      car.gates = 0;
      if (car.lap >= LAPS) {
        car.finished = true;
        car.finishMs = world.raceMs;
        car.totalMs = world.raceMs;
        if (isPlayer) {
          world.screen = SCREEN_FINISH;
          world.finishMs = 0;
          events |= EVENT_FINISH;
        }
      } else {
        car.lap += 1;
        if (isPlayer) {
          world.message = car.lap === LAPS ? 'FINAL LAP' : `LAP ${car.lap}`;
          world.messageMs = 2000;
        }
      }
    }
    // Wrong way: heading against the track for a while.
    const p = pointAt(world.track, car.along);
    const dot = Math.cos(car.angle) * p.tx + Math.sin(car.angle) * p.ty;
    car.wrongWay = forwardSpeed(car) > 60 && dot < -0.4;
    if (car.drifting) addParticles(world, car.x, car.y, 'smoke', 1);
    if (car.scrape) addParticles(world, car.x, car.y, 'spark', 2);
  }
  for (let i = 0; i < world.cars.length; i += 1) {
    for (let j = i + 1; j < world.cars.length; j += 1) {
      collideCars(world.cars[i], world.cars[j]);
    }
  }
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  if (world.messageMs > 0) world.messageMs -= dtMs;
  rankCars(world);

  if (world.screen === SCREEN_FINISH) {
    world.finishMs += dtMs;
    const done = world.cars.every((car) => car.finished);
    if (done || world.finishMs > 15000) {
      // Cars still running get an estimated finish from their progress.
      for (const car of world.cars) {
        if (!car.finished) {
          car.finished = true;
          const remaining = (LAPS * world.track.length - car.progress) / 400;
          car.finishMs = world.raceMs + remaining * 1000;
          car.totalMs = car.finishMs;
        }
      }
      rankCars(world);
      world.results = [...world.cars].sort((a, b) => a.finishMs - b.finishMs);
      world.screen = SCREEN_RESULTS;
    }
  }
  return events;
}

/** The player car, always the last one on the grid. */
export function playerCar(world) {
  return world.cars[world.playerIndex];
}
