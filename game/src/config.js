// Ridge Rush Racing — tuning, track shape and palette in one place.
// The playfield is a fixed 1280x480 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A race is this many laps of the ridge loop. */
export const TOTAL_LAPS = 3;

/**
 * The ridge loop's control points, in playfield coordinates. A closed
 * Catmull-Rom spline through them is the track centreline: a fast top
 * straight, a tight hairpin on the right, an S through the middle and a
 * long sweeper back to the start/finish straight on the left.
 */
export const TRACK_POINTS = [
  [180, 118], [420, 66], [680, 78], [920, 92], [1100, 168],
  [1132, 300], [980, 402], [760, 382], [648, 300], [560, 420],
  [340, 420], [178, 330],
];

/** Half the asphalt width, in pixels. */
export const TRACK_HALF_WIDTH = 42;

/** How many samples the spline is cut into for distance and progress checks. */
export const TRACK_SAMPLES = 480;

export const CAR = {
  length: 34,
  width: 18,
  /** Top speed on asphalt, px/s. */
  topSpeed: 470,
  /** Forward acceleration on asphalt, px/s^2. */
  accel: 420,
  /** Braking / reversing force, px/s^2. */
  brake: 620,
  /** Steering rate at full lock, rad/s at full speed. */
  steerRate: 2.9,
  /** Lateral grip: how fast sideways slide dies out (1/s). Lower while drifting. */
  grip: 9,
  driftGrip: 2.6,
  /** Extra drag off the asphalt, and the accel factor there. */
  offTrackDrag: 1.6,
  offTrackAccel: 0.45,
};

/** The four cars on the grid: the player first, then three rivals. */
export const DRIVERS = [
  { name: 'YOU', color: '#ffcf3f', dark: '#c78d00', number: 7, skill: 1.0, aggression: 0.5 },
  { name: 'MIRA', color: '#e5534b', dark: '#8f1f19', number: 12, skill: 0.97, aggression: 0.7 },
  { name: 'BAYU', color: '#4fc3f7', dark: '#1565a8', number: 23, skill: 0.94, aggression: 0.6 },
  { name: 'SARI', color: '#7ee081', dark: '#2e7d32', number: 41, skill: 0.91, aggression: 0.8 },
];

export const PALETTE = {
  backdrop: '#10160f',
  grass: '#3f7a34',
  grassDark: '#356b2c',
  grassLight: '#4c8a3e',
  dirt: '#8a6b45',
  asphalt: '#3a3f46',
  asphaltEdge: '#e8e8e8',
  curbRed: '#d43d2f',
  curbWhite: '#f2f2f2',
  centreLine: '#f5d76e',
  panel: '#141a16',
  panelEdge: '#2c3a30',
  text: '#f2f5ef',
  muted: '#a9b8a4',
  accent: '#ffcf3f',
  smoke: 'rgba(220,220,220,0.55)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'ridge-rush.best-lap-ms';
