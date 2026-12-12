// Deterministic randomness: every maze, speckle and firefly in the
// Hollow comes from a seeded generator, so a seed in the URL always
// rebuilds the same garden (and screenshots are reproducible).

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// mulberry32: tiny, fast, good enough for hedges.
export function makeRng(seed) {
  let a = (typeof seed === "number" ? seed : hashSeed(seed)) >>> 0;
  if (a === 0) a = 0x9e3779b9;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngRange(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

export function rngInt(rng, lo, hiInclusive) {
  return lo + Math.floor(rng() * (hiInclusive - lo + 1));
}

export function shuffle(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function pickWeightedFar(rng, candidates, count, minGap) {
  // Greedily take far-apart candidates (each carries a BFS distance),
  // so keys and fireflies spread into different corners of the hedge.
  const sorted = candidates.slice().sort((a, b) => b.dist - a.dist);
  const chosen = [];
  for (const cand of sorted) {
    if (chosen.length >= count) break;
    const tooClose = chosen.some(
      (c) => Math.abs(c.col - cand.col) + Math.abs(c.row - cand.row) < minGap,
    );
    if (!tooClose) chosen.push(cand);
  }
  // If the gap rule starved us, top up with whatever is left.
  if (chosen.length < count) {
    for (const cand of shuffle(rng, sorted)) {
      if (chosen.length >= count) break;
      if (!chosen.includes(cand)) chosen.push(cand);
    }
  }
  return chosen;
}
