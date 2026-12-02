// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, countdown, race, paused and finished.
//
// ?seed=N fixes the trackside scatter and the rivals' lanes.
// ?shot=start|play|finish|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

// Surface page errors for the screenshot/play-test harness.
window.__errors = [];
window.addEventListener('error', (event) => { window.__errors.push(String(event.message)); });

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, createRandom(seed + 1));
const audio = createAudio();
// The renderer asks the world for positions; give it the handle.
world.state.world = world;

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
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.reset();
    world.startCountdown();
    screen = SCREEN_COUNTDOWN;
    announce('Ridge Rush Racing. Lights out in a moment.');
  }

  function finishRace() {
    screen = SCREEN_FINISHED;
    const playerBest = world.state.player.bestLap;
    if (playerBest !== null) {
      const ms = Math.round(playerBest * 1000);
      if (best === 0 || ms < best) {
        best = ms;
        saveBest(best);
      }
    }
    audio.engineOff();
    const place = world.positionOf(world.state.player);
    announce(`Race over. You finished ${place} of 4. Total ${world.state.player.finishTime.toFixed(1)} seconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_FINISHED) startRace();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_RACE;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_RACE) {
        screen = SCREEN_PAUSED;
        audio.engineOff();
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_RACE;
        announce('Racing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE || screen === SCREEN_FINISHED) return;
    const controls = {
      throttle: input.throttle(),
      steer: input.steer(),
      drift: input.drifting(),
    };
    const before = world.state.countdownStep;
    const events = world.step(STEP, controls);
    if (screen === SCREEN_COUNTDOWN) {
      if (world.state.countdownStep !== before) {
        audio.countBeep(world.state.countdownStep >= 3);
        if (world.state.countdownStep >= 3) {
          screen = SCREEN_RACE;
          announce('Go!');
        }
      }
      return;
    }
    if (events & EVENT_LAP) {
      audio.lapBeep();
      announce(`Lap ${world.state.player.lap} of 3.`);
    }
    if (events & EVENT_FINISH) {
      audio.finishFanfare();
      announce('Finished! Waiting for the rest of the field.');
    }
    // The results panel only opens once every car has a time.
    if (world.state.results !== null && world.state.player.finished && screen === SCREEN_RACE) finishRace();
    audio.engine(world.state.player.speed / 470, world.state.player.drifting);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      audio.engineOff();
      announce('Paused.');
    }
  });

  announce('Ridge Rush Racing. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
