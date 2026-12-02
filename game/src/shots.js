// The screenshot scenes behind ?shot=start|play|finish|end. Each one plays
// the real rules forward from a fresh world, steered by the same racing-line
// autopilot the rivals use, so the frame is what a real race looks like and
// the same seed always gives the same frame.
import { STEP, TOTAL_LAPS } from './config.js';
import { EVENT_FINISH, EVENT_LAP } from './world.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACE, SCREEN_TITLE } from './render.js';

/** Steer the player car toward a point ahead on the racing line. */
function autopilot(world, car) {
  const track = world.track;
  const lookAhead = 20 + car.speed * 0.07;
  const targetIndex = Math.floor(car.progress + lookAhead) % track.count;
  const target = track.pointAt(targetIndex);
  const want = Math.atan2(target[1] - car.y, target[0] - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));
  const bend = track.curvatureAt(targetIndex);
  const cornerSpeed = 470 * (1 - Math.min(0.5, bend * 0.5));
  const throttle = car.speed < cornerSpeed ? 1 : 0.3;
  return { throttle, steer, drift: Math.abs(diff) > 0.9 && car.speed > 200 };
}

/** Run the race forward for `seconds`, player on autopilot, rivals on AI. */
function simulate(world, seconds) {
  const steps = Math.round(seconds / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) {
    const player = world.state.player;
    events |= world.step(STEP, autopilot(world, player));
    if (world.state.phase === 'finished') break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best lap to show. Unknown names are the title scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    world.startCountdown();
    // Skip the lights: jump straight into the race, then run to lap 2.
    world.state.phase = 'race';
    world.state.countdownStep = 3;
    let guard = 0;
    while (world.state.player.lap < 2 && guard < 60 * 120) {
      world.step(STEP, autopilot(world, world.state.player));
      guard += 1;
    }
    // A few more seconds into lap 2 so the car is mid-corner at speed.
    simulate(world, 6);
    return { screen: SCREEN_RACE, best: 0 };
  }
  if (name === 'finish') {
    world.startCountdown();
    world.state.phase = 'race';
    world.state.countdownStep = 3;
    let guard = 0;
    while (world.state.player.lap < TOTAL_LAPS && guard < 60 * 240) {
      world.step(STEP, autopilot(world, world.state.player));
      guard += 1;
    }
    // Run the final lap to the line: the crossing itself is the shot.
    guard = 0;
    while (!(world.state.phase === 'finished') && guard < 60 * 120) {
      world.step(STEP, autopilot(world, world.state.player));
      guard += 1;
    }
    return { screen: SCREEN_RACE, best: 0 };
  }
  if (name === 'end') {
    world.startCountdown();
    world.state.phase = 'race';
    world.state.countdownStep = 3;
    let guard = 0;
    while (world.state.results === null && guard < 60 * 300) {
      world.step(STEP, autopilot(world, world.state.player));
      guard += 1;
    }
    return { screen: SCREEN_FINISHED, best: world.state.player.bestLap ? Math.round(world.state.player.bestLap * 1000) : 0 };
  }
  // start: cars on the grid, title panel over the whole loop.
  return { screen: SCREEN_TITLE, best: 0 };
}
