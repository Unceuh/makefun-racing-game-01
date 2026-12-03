// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between title, countdown,
// race, finish and results, with pause on top of the race.
//
// ?seed=N fixes the race. ?shot=start|race|battle|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, playerCar, resetRace, startRace, stepWorld, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE, EVENT_FINISH } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, bindInput, createInput, driveIdle, readDrive } from './input.js';
import { countdownBeeps, initAudio, lapChime, toggleMute, updateAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput();
bindInput(input, canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts one visit.
  }
}

world.bestLapMs = readBest();

function runShot(name) {
  stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot) {
  runShot(shot);
} else {
  let last = performance.now();
  let paused = false;
  let lastLap = 1;
  let beeped = 0;

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    // One-shot actions first.
    for (const action of input.pressed) {
      if (action === ACTION_PAUSE && (world.screen === SCREEN_RACE || paused)) {
        paused = !paused;
      } else if (action === ACTION_MUTE) {
        input.muted = toggleMute();
      } else if (action === ACTION_CONFIRM) {
        initAudio();
        if (world.screen === SCREEN_TITLE) {
          startRace(world);
          countdownBeeps();
          beeped = 0;
        } else if (world.screen === SCREEN_RESULTS) {
          resetRace(world, createRandom(Math.floor(Math.random() * 4294967296)));
          world.bestLapMs = readBest();
        }
      }
    }
    input.pressed.length = 0;
    // Mouse clicks on the screen's buttons.
    for (const click of input.clicks) {
      const buttons = renderer.buttons;
      if (world.screen === SCREEN_TITLE && buttons.start &&
        click.x >= buttons.start.x && click.x <= buttons.start.x + buttons.start.w &&
        click.y >= buttons.start.y && click.y <= buttons.start.y + buttons.start.h) {
        initAudio();
        startRace(world);
        countdownBeeps();
        beeped = 0;
      } else if (world.screen === SCREEN_RESULTS && buttons.restart &&
        click.x >= buttons.restart.x && click.x <= buttons.restart.x + buttons.restart.w &&
        click.y >= buttons.restart.y && click.y <= buttons.restart.y + buttons.restart.h) {
        resetRace(world, createRandom(Math.floor(Math.random() * 4294967296)));
        world.bestLapMs = readBest();
      }
    }
    input.clicks.length = 0;

    if (!paused) {
      const drive = readDrive(input);
      let acc = elapsed;
      while (acc > 0) {
        const dt = Math.min(STEP, acc);
        const events = stepWorld(world, drive, dt * 1000);
        if (events & EVENT_FINISH) lapChime();
        acc -= dt;
      }
      const player = playerCar(world);
      if (player.lap !== lastLap) {
        lastLap = player.lap;
        if (player.lastLapMs > 0) {
          lapChime();
          if (world.bestLapMs === 0 || player.lastLapMs < world.bestLapMs) {
            world.bestLapMs = player.lastLapMs;
            saveBest(player.lastLapMs);
          }
        }
      }
      // Countdown beeps as the lights go out, one per second.
      if (world.screen === SCREEN_COUNTDOWN) {
        const left = Math.ceil(world.countdownMs / 1000);
        if (left < 3 - beeped && left > 0) beeped += 1;
      }
      updateAudio(Math.abs(player.vx * Math.cos(player.angle) + player.vy * Math.sin(player.angle)) * 0.34,
        player.drifting, world.screen === SCREEN_RACE);
    }
    renderer.draw(world, paused);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

status.textContent = 'Mandalika Rush — 3 lap, 8 pembalap';
