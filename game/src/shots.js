// Deterministic screenshot scenes for ?shot=start|play|surge|end. Every scene
// reseeds the shared RNG with seedRandom(7) and pins world.time so renders are
// stable frame to frame.

import { FIELD, WAVE } from './config.js';
import { seedRandom, setRandom, rand } from './random.js';
import {
  SHARD_STATS,
  makeShard,
  makeBullet,
  makeParticles,
  makePickup,
  shardXY,
} from './entities.js';
import { startRun } from './world.js';

const TAU = Math.PI * 2;
const BULLET_SPEED = 620;
const SHOT_TIME = 12.5;

/** Begin a run, then strip the wave-1 director and freeze time for the shot. */
function stageRun(world) {
  startRun(world);
  world.time = SHOT_TIME;
  world.director.wave = 0;
  world.director.queue = [];
  world.director.spawning = false;
  world.banner = { text: '', t: 0 };
}

function placeShard(world, type, ang, dist, age) {
  const s = makeShard(type, ang, dist);
  s.age = age == null ? rand(0, 3) : age;
  world.shards.push(s);
  return s;
}

function placeBullets(world, angles, dists) {
  for (let i = 0; i < angles.length; i++) {
    const d = dists[i % dists.length];
    const x = FIELD.cx + Math.cos(angles[i]) * d;
    const y = FIELD.cy + Math.sin(angles[i]) * d;
    world.bullets.push(makeBullet(x, y, Math.cos(angles[i]) * BULLET_SPEED, Math.sin(angles[i]) * BULLET_SPEED));
  }
}

export function applyShot(world, name) {
  setRandom(seedRandom(7));

  if (name === 'start') {
    // Freshly created world left on the title screen.
    world.time = SHOT_TIME;
    return;
  }

  if (name === 'play') {
    stageRun(world);
    world.wave = 3;
    world.score = 12450;
    world.lives = 3;
    world.integrity = 82;
    world.player.angle = -0.6;
    world.player.spreadT = 8;
    world.combo = { chain: 9, timer: 1.6 };
    world.director.wave = 3;

    const layout = [
      ['drifter', 0.4, 330],
      ['weaver', 1.3, 410],
      ['mini', 2.4, 250],
      ['splitter', 3.4, 300],
      ['bulwark', 4.4, 460],
      ['drifter', 5.2, 95],    // inside the Well
      ['weaver', 0.9, 130],    // inside the Well
      ['mini', 3.9, 120],      // inside the Well
      ['splitter', 1.9, 380],
      ['drifter', 5.8, 210],
    ];
    for (const [type, ang, dist] of layout) placeShard(world, type, ang, dist);

    const base = world.player.angle;
    placeBullets(world, [base - 0.2, base - 0.07, base, base + 0.07, base + 0.2, base + 0.35], [180, 250, 320, 390, 460, 240]);

    const blast = world.shards[3];
    const bp = shardXY(blast);
    world.particles.push(...makeParticles(bp.x, bp.y, SHARD_STATS[blast.type].color, 20, 220));

    world.pickups.push(makePickup('spread', 2.2, 235));
    return;
  }

  if (name === 'surge') {
    stageRun(world);
    world.wave = 6;
    world.score = 30120;
    world.integrity = 64;
    world.player.angle = 0.9;
    world.pulse.charges = 1;
    world.director.wave = 6;
    world.banner = { text: 'SURGE', t: WAVE.betweenWaves - 0.3 };

    // Ring of drifters closing in.
    for (let i = 0; i < 12; i++) {
      placeShard(world, 'drifter', (i / 12) * TAU + 0.3 + rand(-0.05, 0.05), 330 + rand(-12, 12));
    }
    placeShard(world, 'bulwark', 1.1, 300);
    placeShard(world, 'bulwark', 4.2, 315);
    placeShard(world, 'splitter', 2.6, 185);
    placeShard(world, 'weaver', 5.4, 270);

    placeBullets(world, [0.7, 0.85, 1.0, 1.15, 2.0, 2.2], [200, 280, 360, 430, 320, 250]);
    return;
  }

  if (name === 'end') {
    stageRun(world);
    world.screen = 'over';
    world.score = 47680;
    world.wave = 9;
    world.best = 47680;
    world.integrity = 0;
    world.director.wave = 9;

    // A sparse field of survivors for the backdrop.
    const layout = [
      ['drifter', 0.8, 300],
      ['weaver', 2.1, 350],
      ['bulwark', 3.6, 380],
      ['mini', 4.8, 240],
      ['splitter', 5.6, 320],
      ['drifter', 1.7, 120],
    ];
    for (const [type, ang, dist] of layout) placeShard(world, type, ang, dist);
    return;
  }

  // Unknown shot name: leave the freshly created title world untouched.
  world.time = SHOT_TIME;
}
