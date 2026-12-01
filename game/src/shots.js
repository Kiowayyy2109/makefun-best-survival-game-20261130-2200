// The screenshot scenes behind ?shot=cover|day|build|dawn. Each one plays the
// real rules forward from a fresh world with a simple autopilot — walk to the
// nearest useful node, gather it, build when affordable, stand by the fire at
// night and swing at anything close — so the frame is what a short game
// really looks like, and the same seed always gives the same frame.
import { PLAYER, RECIPES, STEP } from './config.js';
import { canAfford, isNight, nearestNode } from './world.js';
import { buildAtPlayer, feedFire } from './craft.js';
import { eatBerry, startGather, swingAxe } from './player.js';
import { axeHitWolves, spawnWolf } from './wolf.js';
import { EVENT_LOSE, EVENT_WIN, stepWorld } from './sim.js';
import { SCREEN_PLAY } from './render.js';

/** Steer toward (tx, ty); gather when a node is in reach. */
function autopilot(state, preferKind) {
  const p = state.player;
  // Eat before starving.
  if (state.hunger < 45 && state.inventory.berry > 0) eatBerry(state);
  // A wolf in axe range gets swung at.
  let nearWolf = null;
  for (const wolf of state.wolves) {
    const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
    if (d < PLAYER.axeRange + 6 && (!nearWolf || d < nearWolf.d)) nearWolf = { wolf, d };
  }
  if (nearWolf) {
    const w = nearWolf.wolf;
    const d = Math.hypot(w.x - p.x, w.y - p.y) || 1;
    if (swingAxe(state)) axeHitWolves(state);
    return { dx: (w.x - p.x) / d, dy: (w.y - p.y) / d };
  }
  // Build a campfire as soon as it can be afforded, then one wall.
  const hasFire = state.structures.some((s) => s.kind === 'campfire');
  const walls = state.structures.filter((s) => s.kind === 'wall').length;
  if (!hasFire && canAfford(state, RECIPES.campfire)) {
    buildAtPlayer(state, 'campfire');
    return { dx: 0, dy: 0 };
  }
  if (hasFire && walls === 0 && canAfford(state, RECIPES.wall)) {
    buildAtPlayer(state, 'wall');
    return { dx: 0, dy: 0 };
  }
  // Stand by the fire at night.
  if (isNight(state) && hasFire) {
    const fire = state.structures.find((s) => s.kind === 'campfire');
    const d = Math.hypot(fire.x - p.x, fire.y - p.y);
    if (d > 90) return { dx: (fire.x - p.x) / d, dy: (fire.y - p.y) / d };
    if (fire.fuel < 60) feedFire(state);
    return { dx: 0, dy: 0 };
  }
  // Gather: prefer the named kind, else the nearest node of any kind.
  let node = null;
  if (preferKind) node = nearestNodeOfKind(state, preferKind);
  if (!node) node = nearestNode(state, p.x, p.y, 100000);
  if (!node) return { dx: 0, dy: 0 };
  const d = Math.hypot(node.x - p.x, node.y - p.y);
  if (d < PLAYER.gatherRange - 6) {
    if (!p.gatherTarget) startGather(state);
    return { dx: 0, dy: 0 };
  }
  return { dx: (node.x - p.x) / d, dy: (node.y - p.y) / d };
}

function nearestNodeOfKind(state, kind) {
  const p = state.player;
  let best = null;
  let bestDist = Infinity;
  for (const n of state.nodes) {
    if (n.kind !== kind || n.hitsLeft <= 0) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

/** Run the autopilot for `seconds` of game time, or until the game ends. */
function playFor(state, seconds, preferKind) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = stepWorld(state, STEP, autopilot(state, preferKind));
    if (events & (EVENT_LOSE | EVENT_WIN)) break;
  }
}

/** Make sure a shelter wall stands beside the fire (granting wood if the
 * autopilot spent it elsewhere); the wall is part of the story. */
function ensureWallNearFire(state, fire) {
  // A wall built right on top of the fire hides it — slide it clear.
  const overlapping = state.structures.find((s) => s.kind === 'wall' && Math.hypot(s.x - fire.x, s.y - fire.y) < 60);
  if (overlapping) {
    overlapping.x = fire.x - 70;
    overlapping.y = fire.y + 25;
    return;
  }
  const near = state.structures.some((s) => s.kind === 'wall' && Math.hypot(s.x - fire.x, s.y - fire.y) < 170);
  if (near) return;
  if (state.inventory.wood < 4) state.inventory.wood += 4;
  // Stand west of the fire, facing east: the wall lands just left of it.
  state.player.x = fire.x - 112;
  state.player.y = fire.y + 20;
  state.player.facing = 0;
  buildAtPlayer(state, 'wall');
}

/**
 * Set `state` to the named scene and return the screen and view overrides to
 * draw over it. Any other name stages the title scene.
 */
export function stageShot(name, state) {
  if (name === 'day') {
    // Mid-morning, mid-chop: the axe is on a tree and the pack is filling.
    playFor(state, 24, 'tree');
    const p = state.player;
    // Pick an open-ground tree so the player, the tree and the gather ring
    // all read clearly, away from the pond and other growth.
    let tree = null;
    let treeScore = Infinity;
    for (const n of state.nodes) {
      if (n.kind !== 'tree' || n.hitsLeft <= 0) continue;
      const pondD = Math.hypot(n.x - state.pond.x, n.y - state.pond.y);
      if (pondD < state.pond.radius + 140) continue;
      const crowded = state.nodes.some((m) => m !== n && Math.hypot(m.x - n.x, m.y - n.y) < 130);
      if (crowded) continue;
      const score = Math.hypot(n.x - 1200, n.y - 900);
      if (score < treeScore) {
        treeScore = score;
        tree = n;
      }
    }
    if (!tree) tree = nearestNodeOfKind(state, 'tree');
    if (tree) {
      p.x = tree.x - 55;
      p.y = tree.y + 5;
      p.facing = Math.atan2(tree.y - p.y, tree.x - p.x);
      startGather(state);
      state.player.gatherTimer = 0.3;
    }
    return { screen: SCREEN_PLAY, craftOpen: false };
  }
  if (name === 'build') {
    // Daylight, campfire lit and one wall up, craft menu open — building time.
    playFor(state, 50);
    const fire = state.structures.find((s) => s.kind === 'campfire');
    if (!fire) {
      state.inventory.wood += 6;
      state.inventory.stone += 4;
      buildAtPlayer(state, 'campfire');
    }
    const camp = state.structures.find((s) => s.kind === 'campfire');
    if (camp && !state.structures.some((s) => s.kind === 'wall')) {
      state.inventory.wood += 4;
      state.player.x = camp.x - 52;
      state.player.y = camp.y;
      state.player.facing = Math.PI;
      buildAtPlayer(state, 'wall');
    }
    if (camp) {
      ensureWallNearFire(state, camp);
      // Stand off so the fire and the wall stay visible beside the menu.
      state.player.x = camp.x + 280;
      state.player.y = camp.y + 170;
      state.player.facing = Math.atan2(camp.y - state.player.y, camp.x - state.player.x);
    }
    return { screen: SCREEN_PLAY, craftOpen: true };
  }
  if (name === 'dawn') {
    // Dawn of day 2, alive but hungry: the night cost something. Stand by
    // the fire so the shelter built overnight is in frame.
    playFor(state, 95);
    state.player.hunger = Math.min(state.player.hunger, 28);
    const fire = state.structures.find((s) => s.kind === 'campfire');
    if (fire) {
      ensureWallNearFire(state, fire);
      state.player.x = fire.x + 95;
      state.player.y = fire.y + 65;
      state.player.facing = Math.atan2(fire.y - state.player.y, fire.x - state.player.x);
    }
    return { screen: SCREEN_PLAY, craftOpen: false };
  }
  // cover: first night, fire lit, a wolf stalking at the firelight's edge.
  playFor(state, 62);
  if (!state.structures.some((s) => s.kind === 'campfire')) {
    state.inventory.wood += 6;
    state.inventory.stone += 4;
    buildAtPlayer(state, 'campfire');
  }
  // Step into the night if the autopilot has not reached it yet.
  let guard = 0;
  while (!isNight(state) && guard < 60 / STEP) {
    stepWorld(state, STEP, autopilot(state, null));
    guard += 1;
  }
  const fire = state.structures.find((s) => s.kind === 'campfire');
  if (fire) {
    const p = state.player;
    p.x = fire.x - 80;
    p.y = fire.y + 55;
    p.facing = Math.atan2(fire.y - p.y, fire.x - p.x) + 0.4;
    // One wolf, placed at the edge of the glow, mid-pause between approaches.
    if (state.wolves.length === 0) spawnWolf(state, state.random);
    const wolf = state.wolves[0];
    wolf.x = fire.x + 185;
    wolf.y = fire.y - 45;
    wolf.mode = 'pause';
    wolf.timer = 0.8;
  }
  return { screen: SCREEN_PLAY, craftOpen: false };
}
