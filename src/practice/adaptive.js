/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Random numbers and adaptive weighting: weak items come up more often.

/** A small seeded generator (mulberry32), so tests are repeatable. @param {number} seed @returns {() => number} */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @template T @param {T[]} list @param {() => number} rng @returns {T} */
export function pick(list, rng) {
  return list[Math.floor(rng() * list.length) % list.length];
}

/** @template T @param {T[]} list @param {() => number} rng @returns {T[]} */
export function shuffle(list, rng) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** @typedef {{ asked: number, correct: number }} Tally */

export const ADAPTIVE = {
  /** Every item keeps at least this weight, so nothing disappears. */
  floor: 0.5,
  /** How strongly the estimated error rate adds weight. */
  gain: 3,
  /** Extra weight for an item missed in the last few answers. */
  recentMiss: 1.5,
};

/**
 * Weight for one item. The error rate is smoothed (one right and one wrong
 * answer assumed up front), so an unseen item counts as half-learned and a
 * single lucky answer doesn't push an item out of rotation.
 * @param {Tally | undefined} tally @param {boolean} [missedRecently]
 */
export function itemWeight(tally, missedRecently = false) {
  const asked = tally?.asked ?? 0;
  const correct = tally?.correct ?? 0;
  const errorRate = 1 - (correct + 1) / (asked + 2);
  return ADAPTIVE.floor + ADAPTIVE.gain * errorRate + (missedRecently ? ADAPTIVE.recentMiss : 0);
}

/**
 * @param {string[]} ids @param {Record<string, Tally>} tallies @param {Set<string>} [recentMisses]
 * @returns {number[]}
 */
export function itemWeights(ids, tallies, recentMisses = new Set()) {
  return ids.map((id) => itemWeight(tallies[id], recentMisses.has(id)));
}

/** @param {string[]} ids @param {number[]} weights @param {() => number} rng */
export function weightedPick(ids, weights, rng) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < ids.length; i++) {
    r -= weights[i];
    if (r < 0) return ids[i];
  }
  return ids[ids.length - 1];
}

/**
 * Choose the next item: weighted by weakness when adaptive, uniform
 * otherwise. Avoids asking the same item three times running.
 * @param {string[]} ids
 * @param {{ adaptive: boolean, tallies: Record<string, Tally>, recentMisses?: Set<string>, history?: string[], rng: () => number }} o
 */
export function chooseItem(ids, { adaptive, tallies, recentMisses, history = [], rng }) {
  if (ids.length === 0) throw new Error("Nothing to practice");
  let pool = ids;
  const [a, b] = history.slice(-2);
  if (ids.length > 1 && a && a === b) pool = ids.filter((id) => id !== a);
  if (!adaptive) return pick(pool, rng);
  return weightedPick(pool, itemWeights(pool, tallies, recentMisses), rng);
}
