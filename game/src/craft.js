// Crafting and building: recipes, placement, and the campfire's fuel.
// The player spends one resource to save another — wood for warmth, stone
// for a fire that keeps the wolves out.
import { PLAYER, RECIPES, WIN_WALLS } from './config.js';
import { canAfford, checkWin, payCost, placeStructure, setMessage } from './world.js';

export const BUILD_CAMPFIRE = 'campfire';
export const BUILD_WALL = 'wall';
export const BUILD_TORCH = 'torch';
export const BUILD_ORDER = [BUILD_CAMPFIRE, BUILD_WALL, BUILD_TORCH];

const LABELS = {
  campfire: 'Campfire',
  wall: 'Wooden Wall',
  torch: 'Torch',
};

export function recipeLabel(kind) {
  const recipe = RECIPES[kind];
  const cost = Object.entries(recipe.cost).map(([key, value]) => `${value} ${key}`).join(' + ');
  return `${LABELS[kind]} — ${cost}`;
}

/** Try to build `kind` at the player's feet (offset toward where they face). */
export function buildAtPlayer(state, kind) {
  const recipe = RECIPES[kind];
  if (!canAfford(state, recipe)) {
    setMessage(state, `Not enough for a ${LABELS[kind].toLowerCase()} — ${recipeLabel(kind)}.`, 2.4);
    return false;
  }
  const p = state.player;
  const ox = Math.cos(p.facing) * 52;
  const oy = Math.sin(p.facing) * 52;
  payCost(state, recipe);
  placeStructure(state, kind, p.x + ox, p.y + oy);
  setMessage(state, kind === 'campfire' ? 'Campfire lit — its glow keeps the wolves back.' : `${LABELS[kind]} built.`, 2.4);
  return true;
}

/** Add one wood to the nearest lit campfire to feed it. Returns true if fed. */
export function feedFire(state) {
  let best = null;
  let bestDist = Infinity;
  for (const s of state.structures) {
    if (s.kind !== 'campfire') continue;
    const d = Math.hypot(s.x - state.player.x, s.y - state.player.y);
    if (d < 110 && d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  if (!best) return false;
  if (state.inventory.wood <= 0) {
    setMessage(state, 'No wood to feed the fire.', 2);
    return false;
  }
  state.inventory.wood -= 1;
  best.fuel += 60;
  setMessage(state, 'Fed the fire (+60s of light).', 1.6);
  return true;
}

/** Burn campfire fuel by dt; unlit fires go dark. */
export function stepFires(state, dt) {
  for (const s of state.structures) {
    if (s.kind === 'campfire' && s.fuel > 0) s.fuel = Math.max(0, s.fuel - dt);
  }
}

/** The current objective line for the HUD. */
export function objectiveLine(state) {
  const hasFire = state.structures.some((s) => s.kind === 'campfire' && s.fuel > 0);
  const walls = state.structures.filter((s) => s.kind === 'wall').length;
  if (!hasFire) return 'Objective: gather 5 wood + 3 stone, press C, build a Campfire before nightfall';
  if (walls < WIN_WALLS) return 'Objective: build a Wooden Wall beside your fire — a shelter keeps the wolves out';
  if (state.day <= 3) return `Objective: survive until dawn of Day 4 — ${3 - state.day + 1} night(s) left`;
  return 'Objective: you made it — hold on until dawn';
}

export { checkWin };
