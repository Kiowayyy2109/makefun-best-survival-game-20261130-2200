// Deterministic seeded random numbers (mulberry32). Every world, spawn and
// wolf decision draws from one stream, so the same seed always builds the
// same night.
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from the stream. */
export function rangeInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** Float in [min, max) from the stream. */
export function rangeFloat(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one element of an array from the stream. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}
