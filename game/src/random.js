// Seeded randomness (mulberry32): the same seed gives the same game, which is what makes
// the screenshot scenes repeatable. All randomness in the game goes through this module.

export function seedRandom(seed) {
  let a = seed >>> 0;
  const next = function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  return next;
}

let rng = seedRandom(1);

/** Rebind the shared stream used by rand/randi/pick/chance. */
export function setRandom(next) {
  rng = next;
}

export function rand(a, b) {
  return a + (b - a) * rng();
}

export function randi(a, b) {
  return a + Math.floor(rng() * (b - a + 1));
}

export function pick(arr) {
  return arr[Math.floor(rng() * arr.length)];
}

export function chance(p) {
  return rng() < p;
}
