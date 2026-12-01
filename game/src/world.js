// The world: where things grow, what the player carries, and the clock.
// A fresh world is built from the seeded stream; nothing here draws.
import { CYCLE_SECONDS, DAYS_TO_WIN, DAY_SECONDS, PLAYER, RECIPES, RESOURCES, WORLD } from './config.js';
import { rangeFloat, rangeInt } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_FIBER = 'fiber';
export const EVENT_NONE = 0;
export const EVENT_GATHERED = 1;
export const EVENT_CRAFTED = 2;
export const EVENT_WIN = 4;
export const EVENT_LOSE = 8;

const POND = { x: 1760, y: 1240, radius: 190 };

/** Scatter `count` nodes of one kind, kept apart from each other and the pond. */
function scatter(random, nodes, kind, count, minX, maxX, minY, maxY, minGap) {
  let placed = 0;
  let tries = 0;
  while (placed < count && tries < count * 40) {
    tries += 1;
    const x = rangeFloat(random, minX, maxX);
    const y = rangeFloat(random, minY, maxY);
    const dx = x - POND.x;
    const dy = y - POND.y;
    if (dx * dx + dy * dy < (POND.radius + 70) * (POND.radius + 70)) continue;
    if (nodes.some((n) => (n.x - x) ** 2 + (n.y - y) ** 2 < minGap * minGap)) continue;
    nodes.push({ kind, x, y, hitsLeft: RESOURCES[kind].hits, regrow: 0, sway: random() * Math.PI * 2 });
    placed += 1;
  }
}

export function createWorld(random) {
  const nodes = [];
  scatter(random, nodes, KIND_TREE, 46, 80, WORLD.width - 80, 80, WORLD.height - 80, 90);
  scatter(random, nodes, KIND_ROCK, 26, 80, WORLD.width - 80, 80, WORLD.height - 80, 110);
  scatter(random, nodes, KIND_BUSH, 30, 80, WORLD.width - 80, 80, WORLD.height - 80, 100);
  scatter(random, nodes, KIND_FIBER, 34, 80, WORLD.width - 80, 80, WORLD.height - 80, 80);

  const state = {
    random,
    nodes,
    pond: POND,
    time: 0, // seconds since the first dawn
    day: 1,
    player: {
      x: WORLD.width / 2,
      y: WORLD.height / 2,
      facing: 0,
      health: PLAYER.maxHealth,
      hunger: PLAYER.maxHunger,
      axeTimer: 0,
      gatherTimer: 0,
      gatherTarget: null,
      swing: 0, // swing animation timer, >0 while the axe is mid-swing
      moving: false,
    },
    inventory: { wood: 0, stone: 0, berry: 0, fiber: 0 },
    gathered: { wood: 0, stone: 0, berry: 0, fiber: 0 },
    structures: [], // { kind: 'campfire'|'wall'|'torch', x, y, fuel }
    wolves: [],
    wolvesSpawnedTonight: 0,
    wasNight: false,
    berriesEaten: 0,
    wolvesDrivenOff: 0,
    message: '',
    messageTimer: 0,
    flash: 0, // red hurt flash timer
    over: false,
    won: false,
  };
  return state;
}

/** Seconds into the current day/night cycle, 0..CYCLE_SECONDS. */
export function cycleTime(state) {
  return state.time % CYCLE_SECONDS;
}

/** True while the sun is down. */
export function isNight(state) {
  return cycleTime(state) > DAY_SECONDS;
}

/** 0 at dawn, 1 at the next dawn; the dial the HUD draws. */
export function dayFraction(state) {
  return cycleTime(state) / CYCLE_SECONDS;
}

/** The nearest lit campfire, or null. */
export function nearestFire(state, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const s of state.structures) {
    if (s.kind !== 'campfire' || s.fuel <= 0) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best === null ? null : { fire: best, dist: bestDist };
}

/** Nearest gatherable node within range, or null. */
export function nearestNode(state, x, y, range) {
  let best = null;
  let bestDist = Infinity;
  for (const n of state.nodes) {
    if (n.hitsLeft <= 0) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < range && d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

/** Apply one gather hit to a node; returns the yield gained ({} when spent). */
export function gatherHit(state, node) {
  if (node.hitsLeft <= 0) return {};
  node.hitsLeft -= 1;
  const got = {};
  // Every hit pays out (a chop drops a log); the node is spent at 0 hits.
  for (const [key, value] of Object.entries(RESOURCES[node.kind].perHit)) {
    state.inventory[key] += value;
    state.gathered[key] += value;
    got[key] = value;
  }
  if (node.hitsLeft === 0) node.regrow = RESOURCES[node.kind].regrowSeconds;
  return got;
}

/** Can the player afford this recipe? */
export function canAfford(state, recipe) {
  return Object.entries(recipe.cost).every(([key, value]) => state.inventory[key] >= value);
}

/** Spend the recipe's cost; caller checks canAfford first. */
export function payCost(state, recipe) {
  for (const [key, value] of Object.entries(recipe.cost)) state.inventory[key] -= value;
}

/** Place a structure at (x, y); returns it. */
export function placeStructure(state, kind, x, y) {
  const s = { kind, x, y, fuel: kind === 'campfire' ? RECIPES.campfire.fuelSeconds : 0 };
  state.structures.push(s);
  return s;
}

/** Has the player met every win condition? */
export function checkWin(state) {
  const hasFire = state.structures.some((s) => s.kind === 'campfire' && s.fuel > 0);
  const walls = state.structures.filter((s) => s.kind === 'wall').length;
  return state.day > DAYS_TO_WIN && hasFire && walls >= 1;
}

export function setMessage(state, text, seconds = 2.4) {
  state.message = text;
  state.messageTimer = seconds;
}
