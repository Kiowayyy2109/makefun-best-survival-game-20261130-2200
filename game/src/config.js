// Emberfall — Survive the Long Night: tuning constants. One place for every number
// the rules use, so balance changes never touch the logic files.
export const WORLD = { width: 2400, height: 1800 };

export const DAY_SECONDS = 60; // daylight per day
export const NIGHT_SECONDS = 30; // darkness per day
export const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
export const DAYS_TO_WIN = 3;

export const PLAYER = {
  radius: 16,
  speed: 175,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains this much per second; faster after dark.
  hungerDrainDay: 0.42,
  hungerDrainNight: 0.68,
  starveDamage: 3, // health lost per second while hunger is empty
  regenPerSecond: 2.2, // only while fed and warmed by a fire
  regenHungerNeeded: 40,
  regenFireRadius: 220,
  axeRange: 78,
  axeArc: 1.9, // radians of swing in front of the player
  axeCooldown: 0.38,
  gatherRange: 74,
  gatherSeconds: 0.55, // hold-free: one press starts a short channel
};

export const FOOD = { berryHunger: 30 };

export const RESOURCES = {
  tree: { yield: { wood: 3 }, perHit: { wood: 1 }, regrowSeconds: 90, hits: 3 },
  rock: { yield: { stone: 3 }, perHit: { stone: 1 }, regrowSeconds: 120, hits: 3 },
  bush: { yield: { berry: 2 }, perHit: { berry: 2 }, regrowSeconds: 45, hits: 1 },
  fiber: { yield: { fiber: 2 }, perHit: { fiber: 2 }, regrowSeconds: 40, hits: 1 },
};

// What each build costs, and what it gives back.
export const RECIPES = {
  campfire: { cost: { wood: 5, stone: 3 }, fuelSeconds: 180, lightRadius: 230, warmRadius: 200 },
  wall: { cost: { wood: 4 }, radius: 26 },
  torch: { cost: { wood: 2, fiber: 1 }, lightRadius: 120 },
};
export const WIN_WALLS = 1; // a shelter is at least one wall beside the fire

export const WOLF = {
  radius: 15,
  stalkSpeed: 92,
  lungeSpeed: 165,
  approachSeconds: 1.15, // two-uptick approach: move, then pause and watch
  pauseSeconds: 0.8,
  lungeRange: 110,
  biteRange: 30,
  biteDamage: 10,
  biteCooldown: 1.4,
  health: 2,
  fearRadius: 200, // wolves will not enter a lit campfire's glow
  fleeSeconds: 3.2,
};

export const STEP = 1 / 60;
export const BEST_KEY = 'emberfall.best.days';
