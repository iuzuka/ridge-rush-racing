// The race rules and state, with no drawing and no browser in it: four cars
// with arcade physics (acceleration, steering, drift, off-track slowdown),
// lap counting off the track's centreline, race positions, lap times and
// the countdown. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react (sounds, announcements) without the
// world knowing about screens or sound.
import { CAR, DRIVERS, STEP, TOTAL_LAPS } from './config.js';
import { createTrack } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_OFFTRACK = 4;

const TWO_PI = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}

function makeCar(driver, index) {
  return {
    driver,
    index,
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    progress: 0,
    lastProgress: 0,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    offTrack: false,
    drifting: false,
    smoke: 0,
    /** Lateral offset from the racing line the AI aims for. */
    lane: 0,
    passedHalf: false,
  };
}

export function createWorld(random) {
  const track = createTrack();
  const cars = DRIVERS.map((driver, index) => makeCar(driver, index));
  const particles = [];
  const state = {
    cars,
    particles,
    track,
    phase: 'title',
    countdown: 0,
    countdownStep: -1,
    raceTime: 0,
    player: cars[0],
    results: null,
  };

  /** Grid slots behind the start line, two abreast, player on pole. */
  function gridSlot(index) {
    const start = track.start();
    const back = 26 + Math.floor(index / 2) * 44;
    const side = index % 2 === 0 ? -20 : 20;
    const dx = Math.cos(start.angle);
    const dy = Math.sin(start.angle);
    return {
      x: start.x - dx * back - dy * side,
      y: start.y - dy * back + dx * side,
      angle: start.angle,
    };
  }

  function reset() {
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const slot = gridSlot(i);
      car.x = slot.x;
      car.y = slot.y;
      car.angle = slot.angle;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.progress = track.nearestIndex(car.x, car.y);
      car.lastProgress = car.progress;
      car.lap = 1;
      car.lapStart = 0;
      car.lapTimes = [];
      car.bestLap = null;
      car.finished = false;
      car.finishTime = null;
      car.offTrack = false;
      car.drifting = false;
      car.smoke = 0;
      car.lane = (random() - 0.5) * 36;
      car.passedHalf = false;
    }
    particles.length = 0;
    state.phase = 'title';
    state.countdown = 0;
    state.countdownStep = -1;
    state.raceTime = 0;
    state.results = null;
  }

  function startCountdown() {
    state.phase = 'countdown';
    state.countdown = 0;
    state.countdownStep = -1;
    state.raceTime = 0;
  }

  /** Position of every car, best first, by laps completed then progress. */
  function positions() {
    return [...cars]
      .sort((a, b) => {
        if (a.finished !== b.finished) return a.finished ? -1 : 1;
        if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
        if (a.lap !== b.lap) return b.lap - a.lap;
        return b.progress - a.progress;
      })
      .map((car) => car.index);
  }

  function positionOf(car) {
    return positions().indexOf(car.index) + 1;
  }

  function crossLap(car, events) {
    const n = track.count;
    const prev = car.lastProgress;
    const now = car.progress;
    if (prev > n * 0.75 && now < n * 0.25 && car.passedHalf) {
      car.passedHalf = false;
      if (car.lap < TOTAL_LAPS) {
        const lapTime = state.raceTime - car.lapStart;
        car.lapTimes.push(lapTime);
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lap += 1;
        car.lapStart = state.raceTime;
        if (car.index === 0) return events | EVENT_LAP;
      } else {
        car.finished = true;
        car.finishTime = state.raceTime;
        const lapTime = state.raceTime - car.lapStart;
        car.lapTimes.push(lapTime);
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        if (car.index === 0) return events | EVENT_FINISH;
      }
    } else if (prev < n * 0.25 && now > n * 0.75) {
      // Crossed the line backwards: undo the lap, so nobody farms laps.
      if (car.lap > 1) {
        car.lap -= 1;
        car.lapStart = state.raceTime;
      }
    }
    if (now > n * 0.5 && now < n * 0.75) car.passedHalf = true;
    return events;
  }

  /** Drive one car one step. throttle -1..1, steer -1..1, drift true/false. */
  function drive(car, dt, throttle, steer, drift) {
    const dist = track.distanceToCentre(car.x, car.y);
    car.offTrack = dist > track.halfWidth + 6;
    const forwardX = Math.cos(car.angle);
    const forwardY = Math.sin(car.angle);
    const forwardSpeed = car.vx * forwardX + car.vy * forwardY;
    // Steering bites harder the faster the car goes, and reverses in reverse.
    const steerAuthority = Math.min(1, Math.abs(forwardSpeed) / 140);
    const turn = steer * CAR.steerRate * steerAuthority * (forwardSpeed < 0 ? -1 : 1) * (drift ? 1.45 : 1);
    car.angle += turn * dt;
    const nx = Math.cos(car.angle);
    const ny = Math.sin(car.angle);
    const accel = car.offTrack ? CAR.accel * CAR.offTrackAccel : CAR.accel;
    if (throttle > 0) {
      car.vx += nx * accel * throttle * dt;
      car.vy += ny * accel * throttle * dt;
    } else if (throttle < 0) {
      if (forwardSpeed > 12) {
        car.vx += nx * CAR.brake * throttle * dt;
        car.vy += ny * CAR.brake * throttle * dt;
      } else {
        car.vx += nx * accel * 0.5 * throttle * dt;
        car.vy += ny * accel * 0.5 * throttle * dt;
      }
    }
    // Split velocity into forward and sideways; grip kills the sideways part.
    const fwdX = Math.cos(car.angle);
    const fwdY = Math.sin(car.angle);
    const fSpeed = car.vx * fwdX + car.vy * fwdY;
    const latX = car.vx - fSpeed * fwdX;
    const latY = car.vy - fSpeed * fwdY;
    const grip = drift ? CAR.driftGrip : CAR.grip;
    const latDecay = Math.exp(-grip * dt);
    car.vx = fSpeed * fwdX + latX * latDecay;
    car.vy = fSpeed * fwdY + latY * latDecay;
    // Drag: rolling drag always, heavy drag in the grass.
    const drag = car.offTrack ? CAR.offTrackDrag : 0.25;
    const dragDecay = Math.exp(-drag * dt);
    car.vx *= dragDecay;
    car.vy *= dragDecay;
    // Cap the speed.
    const top = car.offTrack ? CAR.topSpeed * 0.55 : CAR.topSpeed;
    const speed = Math.hypot(car.vx, car.vy);
    if (speed > top) {
      car.vx = (car.vx / speed) * top;
      car.vy = (car.vy / speed) * top;
    }
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed = Math.hypot(car.vx, car.vy);
    car.drifting = drift && Math.abs(latX) + Math.abs(latY) > 60 && car.speed > 150;
    if (car.drifting && random() < 0.6) {
      particles.push({
        x: car.x - fwdX * 16,
        y: car.y - fwdY * 16,
        life: 0.7,
        size: 5 + random() * 7,
      });
    }
    // Keep the car inside the world.
    car.x = Math.max(20, Math.min(1260, car.x));
    car.y = Math.max(20, Math.min(460, car.y));
  }

  /** The rivals chase a point ahead on the racing line, braking for corners. */
  function driveAi(car, dt) {
    if (car.finished) {
      drive(car, dt, 0.4, 0, false);
      return;
    }
    const lookAhead = 26 + car.speed * 0.09;
    const targetIndex = Math.floor(car.progress + lookAhead) % track.count;
    const target = track.pointAt(targetIndex);
    // The racing line cuts the corner: aim inside the bend ahead.
    const bend = track.curvatureAt(targetIndex);
    const tx = target[0] + Math.cos(track.headingAt(targetIndex) + Math.PI / 2) * car.lane * (1 - bend * 0.5);
    const ty = target[1] + Math.sin(track.headingAt(targetIndex) + Math.PI / 2) * car.lane * (1 - bend * 0.5);
    const want = Math.atan2(ty - car.y, tx - car.x);
    const diff = wrapAngle(want - car.angle);
    const steer = Math.max(-1, Math.min(1, diff * 2.2));
    // Brake early for a tight corner; rivals differ in how late they brake.
    const cornerSpeed = CAR.topSpeed * (1 - Math.min(0.62, bend * 0.62)) * car.driver.skill;
    let throttle = car.speed < cornerSpeed ? 1 : 0.15;
    if (Math.abs(diff) > 1.1) throttle = 0.1;
    // Rubber-banding: a rival far behind the player finds a little extra pace.
    const player = cars[0];
    if (!player.finished && !car.finished) {
      const gap = (player.lap - car.lap) * track.count + (player.progress - car.progress);
      if (gap > 60) throttle = 1;
      if (gap < -120) throttle = Math.min(throttle, 0.6);
    }
    drive(car, dt, throttle, steer, false);
  }

  /** Push two overlapping cars apart so they cannot drive through each other. */
  function separateCars() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 30;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
      }
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      particles[i].life -= dt;
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
  }

  /**
   * One fixed step. `controls` is the player's { throttle, steer, drift }.
   * During the title screen the cars sit on the grid; during the countdown
   * they hold still until the lights go green.
   */
  function step(dt, controls) {
    let events = 0;
    updateParticles(dt);
    if (state.phase === 'countdown') {
      state.countdown += dt;
      const stepNow = Math.floor(state.countdown / 0.8);
      if (stepNow !== state.countdownStep) {
        state.countdownStep = stepNow;
        if (stepNow >= 3) state.phase = 'race';
      }
      return events;
    }
    if (state.phase === 'finished') {
      // The player crossed the line: the field keeps racing until the results
      // are ready, and the caller keeps stepping while the screen is RACE.
      if (state.results === null) cooldownStep(dt);
      return events;
    }
    if (state.phase !== 'race') return events;
    state.raceTime += dt;
    const player = cars[0];
    drive(player, dt, controls.throttle, controls.steer, controls.drift);
    for (let i = 1; i < cars.length; i += 1) driveAi(cars[i], dt);
    separateCars();
    for (const car of cars) {
      car.lastProgress = car.progress;
      car.progress = track.nearestIndex(car.x, car.y);
      events = crossLap(car, events);
    }
    if (player.offTrack) events |= EVENT_OFFTRACK;
    if (player.finished && state.phase === 'race') {
      // The player crossed the line: keep the field racing until every car
      // finishes (or the wait runs out), then publish the full results.
      state.phase = 'finished';
    }
    return events;
  }

  /** Step the field after the player finished, until the results are ready. */
  function cooldownStep(dt) {
    state.raceTime += dt;
    const player = cars[0];
    drive(player, dt, 0, 0, false);
    for (let i = 1; i < cars.length; i += 1) driveAi(cars[i], dt);
    separateCars();
    for (const car of cars) {
      car.lastProgress = car.progress;
      car.progress = track.nearestIndex(car.x, car.y);
      crossLap(car, 0);
    }
    const allDone = cars.every((car) => car.finished);
    if (allDone || state.raceTime - player.finishTime > 25) {
      const order = positions();
      state.results = order.map((index, place) => ({
        place: place + 1,
        name: DRIVERS[index].name,
        color: DRIVERS[index].color,
        time: cars[index].finishTime ?? state.raceTime,
        bestLap: cars[index].bestLap,
        isPlayer: index === 0,
      }));
    }
  }

  reset();
  return { state, track, reset, startCountdown, step, positions, positionOf, countdownStep: () => state.countdownStep };
}
