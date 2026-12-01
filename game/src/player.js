// The survivor: movement, hunger and health, eating, the axe swing, and the
// short gather channel. Pure rules — no drawing, no input polling.
import { FOOD, PLAYER, WORLD } from './config.js';
import { gatherHit, isNight, nearestFire, nearestNode, setMessage } from './world.js';

/** Clamp the player inside the world and out of the pond's deep water. */
function collide(state) {
  const p = state.player;
  p.x = Math.max(PLAYER.radius, Math.min(WORLD.width - PLAYER.radius, p.x));
  p.y = Math.max(PLAYER.radius, Math.min(WORLD.height - PLAYER.radius, p.y));
  const dx = p.x - state.pond.x;
  const dy = p.y - state.pond.y;
  const d = Math.hypot(dx, dy);
  const edge = state.pond.radius - 6;
  if (d < edge && d > 0.01) {
    p.x = state.pond.x + (dx / d) * edge;
    p.y = state.pond.y + (dy / d) * edge;
  }
  // Walls are solid.
  for (const s of state.structures) {
    if (s.kind !== 'wall') continue;
    const wx = p.x - s.x;
    const wy = p.y - s.y;
    const wd = Math.hypot(wx, wy);
    const min = PLAYER.radius + 26;
    if (wd < min && wd > 0.01) {
      p.x = s.x + (wx / wd) * min;
      p.y = s.y + (wy / wd) * min;
    }
  }
}

/** Move the player by a direction vector for one step; returns true if moving. */
export function movePlayer(state, dx, dy, dt) {
  const p = state.player;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) {
    p.moving = false;
    return false;
  }
  p.x += (dx / len) * PLAYER.speed * dt;
  p.y += (dy / len) * PLAYER.speed * dt;
  p.facing = Math.atan2(dy, dx);
  p.moving = true;
  collide(state);
  return true;
}

/** Eat one berry, if any are carried. Returns true when one was eaten. */
export function eatBerry(state) {
  if (state.inventory.berry <= 0) {
    setMessage(state, 'No berries — pick some from the red bushes.', 2);
    return false;
  }
  state.inventory.berry -= 1;
  state.player.hunger = Math.min(PLAYER.maxHunger, state.player.hunger + FOOD.berryHunger);
  state.berriesEaten += 1;
  return true;
}

/** Swing the axe. Returns true when a swing actually started. */
export function swingAxe(state) {
  if (state.player.axeTimer > 0) return false;
  state.player.axeTimer = PLAYER.axeCooldown;
  state.player.swing = 0.28;
  return true;
}

/** Start gathering the nearest node, if one is in reach. */
export function startGather(state) {
  const node = nearestNode(state, state.player.x, state.player.y, PLAYER.gatherRange);
  if (!node) {
    setMessage(state, 'Nothing to gather here — walk up to a tree, rock, bush or grass tuft.', 2);
    return false;
  }
  state.player.gatherTarget = node;
  state.player.gatherTimer = PLAYER.gatherSeconds;
  return true;
}

/**
 * Advance hunger, health, timers and the gather channel by `dt` seconds.
 * Returns true when health just hit zero.
 */
export function stepPlayer(state, dt) {
  const p = state.player;
  const night = isNight(state);

  p.axeTimer = Math.max(0, p.axeTimer - dt);
  p.swing = Math.max(0, p.swing - dt);
  if (state.flash > 0) state.flash -= dt;
  if (state.messageTimer > 0) state.messageTimer -= dt;

  // Hunger always falls; faster after dark.
  state.player.hunger = Math.max(0, state.player.hunger - (night ? PLAYER.hungerDrainNight : PLAYER.hungerDrainDay) * dt);

  // Health: starve when empty, mend when fed and warmed by a fire.
  const fire = nearestFire(state, p.x, p.y);
  if (state.player.hunger <= 0) {
    state.player.health -= PLAYER.starveDamage * dt;
  } else if (state.player.hunger >= PLAYER.regenHungerNeeded && fire && fire.dist <= PLAYER.regenFireRadius) {
    state.player.health = Math.min(PLAYER.maxHealth, state.player.health + PLAYER.regenPerSecond * dt);
  }

  // Gather channel: standing still beside a node finishes the harvest.
  if (p.gatherTarget) {
    const node = p.gatherTarget;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (node.hitsLeft <= 0 || d > PLAYER.gatherRange + 12) {
      p.gatherTarget = null;
      p.gatherTimer = 0;
    } else {
      p.gatherTimer -= dt;
      if (p.gatherTimer <= 0) {
        p.gatherTarget = null;
        p.gatherTimer = 0;
        const got = gatherHit(state, node);
        if (Object.keys(got).length > 0) return { gathered: got };
      }
    }
  }
  if (state.player.health <= 0) {
    state.player.health = 0;
    return { died: true };
  }
  return {};
}
