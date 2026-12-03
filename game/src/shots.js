// The screenshot scenes behind ?shot=start|race|battle|finish. Each one
// plays the real rules forward from a fresh race for a fixed number of
// steps, steered by the autopilot, so the frame is what a real race looks
// like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RACE, SCREEN_RESULTS, resetRace, startRace, stepWorld } from './world.js';

const RACE_SECONDS = 38;
const BATTLE_SECONDS = 75;
const FINISH_LIMIT_SECONDS = 600;

/** Run the world forward `seconds` with every car on autopilot. */
function runRace(world, seconds) {
  world.autopilotPlayer = true;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, { throttle: 0, steer: 0, handbrake: false }, STEP * 1000);
    if (world.screen === SCREEN_RESULTS) break;
  }
  world.autopilotPlayer = false;
}

/**
 * Set `world` to the named scene: start (the grid under the countdown
 * lights), race (mid-race, lap 2), battle (late race, the pack bunched),
 * finish (the results table). Unknown names stage the start.
 */
export function stageShot(name, world) {
  resetRace(world, createRandom(world.seed));
  if (name === 'race') {
    startRace(world);
    runRace(world, RACE_SECONDS);
    return;
  }
  if (name === 'battle') {
    startRace(world);
    runRace(world, BATTLE_SECONDS);
    return;
  }
  if (name === 'finish') {
    startRace(world);
    runRace(world, FINISH_LIMIT_SECONDS);
    return;
  }
  // Start: the grid under the countdown lights, half a second in.
  startRace(world);
  for (let i = 0; i < 30; i += 1) {
    stepWorld(world, { throttle: 0, steer: 0, handbrake: false }, STEP * 1000);
  }
  world.screen = SCREEN_COUNTDOWN;
  world.countdownMs = 2500;
}
