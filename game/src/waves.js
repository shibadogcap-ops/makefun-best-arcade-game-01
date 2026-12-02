// Wave director: builds each wave's spawn queue (flights of shards sharing a
// sector angle, plus an all-around ring on SURGE waves) and pushes shards into
// world.shards as their spawn times come due.

import { SHARD, WAVE } from './config.js';
import { rand, randi, pick } from './random.js';
import { makeShard } from './entities.js';

const TAU = Math.PI * 2;

function waveBudget(n) {
  return Math.max(WAVE.flightMin, Math.round(WAVE.budgetBase + WAVE.budgetPerWave * n));
}

/** Pick a shard type unlocked by wave n. Bulwarks stay rare. */
function pickType(n) {
  const roll = rand(0, 1);
  const bulwarkChance = n >= 4 ? Math.min(0.08 + (n - 4) * 0.02, 0.18) : 0;
  if (roll < bulwarkChance) return 'bulwark';
  const rest = rand(0, 1);
  if (n >= 3 && rest < 0.2) return 'splitter';
  if (n >= 2 && rest < 0.45) return 'weaver';
  return 'drifter';
}

/**
 * Build the spawn queue for wave n.
 * Each entry: { type, ang, t } where t is seconds after the wave started.
 * Flights are groups of WAVE.flightMin..flightMax shards launched from one
 * sector; entries inside a flight are spaced 0.4-1.1 s apart and flights are
 * separated by 1.6-3 s. On a SURGE wave a ring of drifters goes up at once,
 * followed by flights at half size.
 */
function buildQueue(n) {
  const queue = [];
  let t = 0;

  const addFlights = (count) => {
    let remaining = count;
    while (remaining > 0) {
      const size = Math.min(remaining, randi(WAVE.flightMin, WAVE.flightMax));
      const sector = rand(0, TAU);
      const spread = rand(0.5, 1.4); // sector arc the flight covers, radians
      const baseT = t;
      for (let i = 0; i < size; i++) {
        queue.push({
          type: pickType(n),
          ang: sector + (size === 1 ? 0 : (i / (size - 1) - 0.5) * spread + rand(-0.08, 0.08)),
          t: baseT + i * rand(0.4, 1.1),
        });
      }
      t = baseT + size * rand(0.4, 1.1) + rand(1.6, 3);
      remaining -= size;
    }
  };

  const surge = n % WAVE.surgeEvery === 0;
  if (surge) {
    const ringCount = WAVE.surgeCount + n;
    for (let i = 0; i < ringCount; i++) {
      queue.push({ type: 'drifter', ang: (i / ringCount) * TAU, t: rand(0, 0.5) });
    }
    t = 1.2; // let the ring get going before the escort flights
    addFlights(Math.max(WAVE.flightMin, Math.floor(waveBudget(n) / 2)));
  } else {
    addFlights(waveBudget(n));
  }

  queue.sort((a, b) => a.t - b.t);
  return queue;
}

export function createDirector() {
  return {
    wave: 0,
    queue: [],
    timer: 0,
    spawning: false,

    startWave(n) {
      this.wave = n;
      this.queue = buildQueue(n);
      this.timer = 0;
      this.spawning = this.queue.length > 0;
    },

    update(dt, world) {
      if (!this.spawning) return;
      this.timer += dt;
      while (this.queue.length && this.queue[0].t <= this.timer) {
        const e = this.queue.shift();
        const dist = SHARD.spawnDist + rand(-SHARD.spawnJitter, SHARD.spawnJitter);
        world.shards.push(makeShard(e.type, e.ang, dist));
      }
      if (!this.queue.length) this.spawning = false;
    },

    isClear(world) {
      return this.queue.length === 0 && world.shards.length === 0;
    },
  };
}
