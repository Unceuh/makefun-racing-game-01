// Mandalika Rush — one place for every number that tunes the game.
// The track is a closed loop around a tropical coastal circuit on Lombok:
// a long main straight, a tight hairpin, S-curves up the east side, a fast
// north-coast straight by the sea, and a chicane down the west side.

/** World size, in pixels. The camera follows the player inside it. */
export const WORLD = { width: 3600, height: 2400 };

/** Centreline control points of the circuit, in order around the loop. */
export const TRACK_POINTS = [
  [520, 1960], [1300, 1960], [2100, 1960], [2750, 1920],
  [3150, 1780], [3300, 1500], [3180, 1240], [2900, 1080],
  [2980, 820], [2760, 600], [2350, 470], [1700, 430],
  [1050, 450], [600, 560], [380, 820], [520, 1080],
  [380, 1340], [560, 1580], [480, 1780],
];

/** Half the asphalt width, in pixels. */
export const TRACK_HALF_WIDTH = 58;
/** How far apart, in pixels, the centreline samples sit. */
export const TRACK_SAMPLE_STEP = 5;
/** Start/finish sits on the main straight, at this world point. */
export const START_POINT = { x: 1300, y: 1960 };

/** Race: laps to win, cars on the grid. */
export const LAPS = 3;
export const CAR_COUNT = 8;

/** Pixel speed shown as this many km/h. */
export const KMH_PER_PX = 0.34;

/** Player physics, tuned so a lap takes about 30 s flat out. */
export const CAR = {
  length: 46,
  width: 24,
  radius: 17,
  accel: 480,
  brake: 950,
  reverseAccel: 320,
  maxReverse: 210,
  topSpeed: 730,
  /** Steering rate (rad/s) at standstill and at top speed. */
  steerLow: 2.7,
  steerHigh: 1.05,
  /** Lateral grip (1/s): how fast sideways slide dies. */
  grip: 7.0,
  gripHandbrake: 2.1,
  /** Rolling drag (1/s) and quadratic drag at speed. */
  drag: 0.10,
  dragQuad: 0.00012,
  /** Off the asphalt: weaker engine, heavier drag, lower top speed. */
  offTrackAccel: 0.42,
  offTrackDrag: 0.85,
  offTrackTop: 300,
};

/** The eight cars: name, colour, number and skill (1.0 is par). */
export const CARS = [
  { name: 'Kamu', color: '#ffd23f', number: 1, skill: 1.0 },
  { name: 'Raka', color: '#e63946', number: 7, skill: 1.02 },
  { name: 'Sinta', color: '#4361ee', number: 12, skill: 1.0 },
  { name: 'Bimo', color: '#2a9d8f', number: 23, skill: 0.98 },
  { name: 'Dewi', color: '#8338ec', number: 34, skill: 1.01 },
  { name: 'Agus', color: '#fb8500', number: 45, skill: 0.97 },
  { name: 'Maya', color: '#ff5d8f', number: 56, skill: 1.0 },
  { name: 'Joko', color: '#f1faee', number: 69, skill: 0.96 },
];

/** Countdown lights, in seconds, before the green light. */
export const COUNTDOWN_SECONDS = 3;
/** How long, in seconds, the finish banner stays before results. */
export const FINISH_HOLD_SECONDS = 2.5;

/** Fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** localStorage key for the best lap time. */
export const BEST_KEY = 'mandalika-rush-best-lap-ms';
