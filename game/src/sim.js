// One fixed step of the living world: the clock, dawn and dusk, wolf spawns,
// hunger and health, fire fuel, regrowing nodes, and the win/lose checks.
// Both the live game and the screenshot autopilot step through here, so a
// screenshot shows exactly what a real game looks like.
import { CYCLE_SECONDS, DAYS_TO_WIN, RESOURCES } from './config.js';
import { checkWin, isNight } from './world.js';
import { movePlayer, stepPlayer } from './player.js';
import { cullWolves, spawnWolf, stepWolves, wolvesTonight } from './wolf.js';
import { stepFires } from './craft.js';

export const EVENT_NONE = 0;
export const EVENT_NIGHT = 1;
export const EVENT_DAWN = 2;
export const EVENT_HURT = 4;
export const EVENT_WIN = 8;
export const EVENT_LOSE = 16;

/**
 * Advance the world by `dt` seconds. `move` is { dx, dy } for the player.
 * Returns a bitmask of events that happened this step.
 */
export function stepWorld(state, dt, move) {
  let events = EVENT_NONE;
  const wasNight = isNight(state);
  state.time += dt;
  state.day = Math.floor(state.time / CYCLE_SECONDS) + 1;
  const night = isNight(state);

  if (night && !wasNight) {
    // Dusk: the wolves come out.
    events |= EVENT_NIGHT;
    state.wasNight = true;
    state.wolvesSpawnedTonight = 0;
    const want = wolvesTonight(state);
    for (let i = state.wolves.length; i < want; i += 1) {
      spawnWolf(state, state.random);
      state.wolvesSpawnedTonight += 1;
    }
  }
  if (!night && wasNight) {
    // Dawn: wolves melt back into the trees.
    events |= EVENT_DAWN;
    state.wasNight = false;
    state.wolves = [];
  }

  movePlayer(state, move.dx, move.dy, dt);
  const result = stepPlayer(state, dt);
  if (result.gathered) events |= 0; // gathered is reported by the caller
  const damage = stepWolves(state, dt);
  if (damage > 0) {
    state.player.health = Math.max(0, state.player.health - damage);
    state.flash = 0.6;
    events |= EVENT_HURT;
  }
  stepFires(state, dt);
  cullWolves(state);

  // Spent nodes regrow.
  for (const node of state.nodes) {
    if (node.hitsLeft === 0 && node.regrow > 0) {
      node.regrow -= dt;
      if (node.regrow <= 0) node.hitsLeft = RESOURCES[node.kind].hits;
    }
  }

  if (state.player.health <= 0) {
    state.over = true;
    return events | EVENT_LOSE;
  }
  if (checkWin(state)) {
    state.won = true;
    return events | EVENT_WIN;
  }
  return events;
}
