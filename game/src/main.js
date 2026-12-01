// Emberfall — Survive the Long Night. Boot and the one loop: input is read
// every frame, the world advances in fixed 1/60 s steps, and the renderer
// paints what is there. Screens: title, play, paused, win, game over, and
// the craft menu over play.
//
// ?seed=N fixes the world. ?shot=cover|day|build|dawn (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { buildAtPlayer, feedFire } from './craft.js';
import { BUILD_ORDER } from './craft.js';
import { eatBerry, startGather, swingAxe } from './player.js';
import { axeHitWolves } from './wolf.js';
import { EVENT_DAWN, EVENT_HURT, EVENT_LOSE, EVENT_NIGHT, EVENT_WIN, stepWorld } from './sim.js';
import { createAudio } from './audio.js';
import {
  ACTION_CONFIRM,
  ACTION_CRAFT_MENU,
  ACTION_EAT,
  ACTION_FEED,
  ACTION_GATHER,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RESTART,
  ACTION_SWING,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);

function freshState() {
  return createWorld(createRandom(seed));
}
let state = freshState();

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
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, state);
  const view = { best: 0, muted: false, craftOpen: scene.craftOpen, craftRects: [] };
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, view);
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
  let craftOpen = false;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    state = freshState();
    accumulator = 0;
    craftOpen = false;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Gather by day, build a fire before dark.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const days = state.day - 1;
    if (days > best) {
      best = days;
      saveBest(best);
    }
    if (won) audio.win();
    else audio.lose();
    announce(won ? `You survived ${days} nights. You win.` : `The night took you on day ${state.day}.`);
  }

  /** Click handling for the craft menu and the title screen. */
  function handleClick() {
    if (!input.takeClick()) return;
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      startGame();
      return;
    }
    if (screen === SCREEN_PLAY && craftOpen) {
      const mouse = input.mousePos();
      // Match the renderer's craft-menu layout directly.
      const pw = 460;
      const px = (canvas.width - pw) / 2;
      const py = (canvas.height - 300) / 2;
      BUILD_ORDER.forEach((kind, i) => {
        const y = py + 88 + i * 56;
        if (mouse.x >= px + 20 && mouse.x <= px + pw - 20 && mouse.y >= y && mouse.y <= y + 46) {
          if (buildAtPlayer(state, kind)) {
            audio.craft();
            if (kind === 'campfire') audio.fire();
          } else {
            audio.hurt();
          }
          craftOpen = false;
        }
      });
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        craftOpen = false;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_CRAFT_MENU) {
      craftOpen = !craftOpen;
      return;
    }
    if (craftOpen) {
      const buildIndex = input.takeBuildKey();
      if (buildIndex >= 0 && buildIndex < BUILD_ORDER.length) {
        const kind = BUILD_ORDER[buildIndex];
        if (buildAtPlayer(state, kind)) {
          audio.craft();
          if (kind === 'campfire') audio.fire();
        }
        craftOpen = false;
      }
      return;
    }
    if (actions & ACTION_GATHER) {
      if (startGather(state)) audio.chop();
    }
    if (actions & ACTION_EAT) {
      if (eatBerry(state)) audio.eat();
    }
    if (actions & ACTION_FEED) {
      if (feedFire(state)) audio.craft();
    }
    if (actions & ACTION_SWING) {
      if (swingAxe(state)) {
        audio.swing();
        if (axeHitWolves(state) > 0) audio.hit();
      }
    }
  }

  function step() {
    const move = input.direction();
    const events = stepWorld(state, STEP, move);
    if (events & EVENT_NIGHT) {
      audio.setWind(true);
      audio.growl();
      announce('Night falls. The wolves are out — stay by the fire.');
    }
    if (events & EVENT_DAWN) {
      audio.setWind(false);
      audio.dawn();
      announce(`Dawn of day ${state.day}. You survived the night.`);
    }
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_LOSE) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleClick();
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title idles over a living world: time drifts, nothing hunts.
      state.time += STEP;
    } else if (screen === SCREEN_PLAY && !craftOpen) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) {
          accumulator = 0;
          break;
        }
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(state, screen, { best, muted: audio.muted, craftOpen, craftRects: [] });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      craftOpen = false;
      announce('Paused.');
    }
  });

  announce('Emberfall. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
