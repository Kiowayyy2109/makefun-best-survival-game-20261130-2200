// Wolves: they stalk at night in a two-uptick rhythm — approach, pause and
// watch, approach again — and lunge when close. Firelight drives them off;
// an axe swing drives them off harder. Pure rules, no drawing.
import { PLAYER, WOLF, WORLD } from './config.js';
import { nearestFire } from './world.js';
import { rangeFloat } from './random.js';

const MODE_STALK = 'stalk';
const MODE_PAUSE = 'pause';
const MODE_LUNGE = 'lunge';
const MODE_FLEE = 'flee';

/** Spawn one wolf in a ring around the player, away from any firelight. */
export function spawnWolf(state, random) {
  const p = state.player;
  let x = 0;
  let y = 0;
  for (let tries = 0; tries < 20; tries += 1) {
    const angle = random() * Math.PI * 2;
    const dist = rangeFloat(random, 520, 680);
    x = Math.max(60, Math.min(WORLD.width - 60, p.x + Math.cos(angle) * dist));
    y = Math.max(60, Math.min(WORLD.height - 60, p.y + Math.sin(angle) * dist));
    const fire = nearestFire(state, x, y);
    if (!fire || fire.dist > WOLF.fearRadius + 60) break;
  }
  state.wolves.push({
    x, y, health: WOLF.health, mode: MODE_STALK, timer: WOLF.approachSeconds,
    biteTimer: 0, fleeTimer: 0, phase: random() * Math.PI * 2,
  });
}

/** How many wolves should be out on this night. */
export function wolvesTonight(state) {
  return Math.min(2 + state.day, 4);
}

/**
 * Advance every wolf by `dt`. Returns the total damage dealt to the player
 * this step (0 when untouched).
 */
export function stepWolves(state, dt) {
  const p = state.player;
  let damage = 0;
  for (const wolf of state.wolves) {
    wolf.biteTimer = Math.max(0, wolf.biteTimer - dt);
    const dx = p.x - wolf.x;
    const dy = p.y - wolf.y;
    const dist = Math.hypot(dx, dy) || 0.01;
    const ux = dx / dist;
    const uy = dy / dist;
    const fire = nearestFire(state, wolf.x, wolf.y);
    const scared = fire && fire.dist < WOLF.fearRadius;

    if (wolf.mode === MODE_FLEE) {
      wolf.fleeTimer -= dt;
      wolf.x -= ux * WOLF.lungeSpeed * dt;
      wolf.y -= uy * WOLF.lungeSpeed * dt;
      if (wolf.fleeTimer <= 0) wolf.mode = MODE_STALK;
    } else if (scared) {
      // Firelight: back away, never enter the glow.
      wolf.x -= ux * WOLF.stalkSpeed * dt;
      wolf.y -= uy * WOLF.stalkSpeed * dt;
    } else if (wolf.mode === MODE_STALK) {
      wolf.timer -= dt;
      wolf.x += ux * WOLF.stalkSpeed * dt;
      wolf.y += uy * WOLF.stalkSpeed * dt;
      if (dist < WOLF.lungeRange) {
        wolf.mode = MODE_LUNGE;
        wolf.timer = 0.45;
      } else if (wolf.timer <= 0) {
        wolf.mode = MODE_PAUSE;
        wolf.timer = WOLF.pauseSeconds;
      }
    } else if (wolf.mode === MODE_PAUSE) {
      wolf.timer -= dt;
      if (wolf.timer <= 0) {
        wolf.mode = MODE_STALK;
        wolf.timer = WOLF.approachSeconds;
      }
    } else if (wolf.mode === MODE_LUNGE) {
      wolf.timer -= dt;
      wolf.x += ux * WOLF.lungeSpeed * dt;
      wolf.y += uy * WOLF.lungeSpeed * dt;
      if (wolf.timer <= 0) wolf.mode = MODE_STALK;
    }

    // Walls are solid for wolves too.
    for (const s of state.structures) {
      if (s.kind !== 'wall') continue;
      const wx = wolf.x - s.x;
      const wy = wolf.y - s.y;
      const wd = Math.hypot(wx, wy);
      const min = WOLF.radius + 26;
      if (wd < min && wd > 0.01) {
        wolf.x = s.x + (wx / wd) * min;
        wolf.y = s.y + (wy / wd) * min;
      }
    }
    wolf.x = Math.max(20, Math.min(WORLD.width - 20, wolf.x));
    wolf.y = Math.max(20, Math.min(WORLD.height - 20, wolf.y));

    // Bite when close enough and the cooldown allows.
    const after = Math.hypot(p.x - wolf.x, p.y - wolf.y);
    if (after < WOLF.biteRange + 14 && wolf.biteTimer <= 0 && wolf.mode !== MODE_FLEE) {
      damage += WOLF.biteDamage;
      wolf.biteTimer = WOLF.biteCooldown;
      wolf.mode = MODE_PAUSE;
      wolf.timer = WOLF.pauseSeconds;
    }
  }
  return damage;
}

/**
 * Resolve an axe swing: wolves inside the arc take a hit. Returns how many
 * wolves were hit (and removes the slain).
 */
export function axeHitWolves(state) {
  const p = state.player;
  let hits = 0;
  for (const wolf of state.wolves) {
    const dx = wolf.x - p.x;
    const dy = wolf.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > PLAYER.axeRange) continue;
    const angle = Math.atan2(dy, dx);
    let diff = Math.abs(angle - p.facing);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > PLAYER.axeArc / 2 + 0.35) continue;
    wolf.health -= 1;
    hits += 1;
    if (wolf.health <= 0) {
      wolf.dead = true;
      state.wolvesDrivenOff += 1;
    } else {
      wolf.mode = MODE_FLEE;
      wolf.fleeTimer = WOLF.fleeSeconds;
      state.wolvesDrivenOff += 1;
    }
  }
  state.wolves = state.wolves.filter((w) => !w.dead);
  return hits;
}

/** Remove wolves that fled far away; returns how many were removed. */
export function cullWolves(state) {
  const p = state.player;
  const before = state.wolves.length;
  state.wolves = state.wolves.filter((w) => Math.hypot(w.x - p.x, w.y - p.y) < 900);
  return before - state.wolves.length;
}
