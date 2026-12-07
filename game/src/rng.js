// KICKOFF KINGS — rng.js
// Seeded RNG (mulberry32) so the deterministic ?shot= scenes and the
// free-kick wall placement reproduce exactly from a seed. Gameplay uses a
// separate unseeded instance so real matches stay unpredictable.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Small helper bag built on one rng function.
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    range(min, max) { return min + next() * (max - min); },
    int(min, max) { return Math.floor(min + next() * (max - min + 1)); },
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    chance(p) { return next() < p; },
  };
}

// A fast unseeded rng for live matches (crowd shimmer, AI jitter).
export const liveRng = makeRng((Date.now() ^ 0x9e3779b9) >>> 0);
