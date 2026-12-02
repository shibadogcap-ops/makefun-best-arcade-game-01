// Shards, bullets, particles and pickups. Shards live in polar coordinates around
// the core (ang, dist); shardXY converts to the cartesian playfield. All movement
// integrates in updateShard. Randomness goes through random.js for determinism.

import { FIELD, CORE, SHARD } from './config.js';
import { rand, randi } from './random.js';

/**
 * Per-type shard stats. speed is the outward-table inward drift in units/s,
 * spin the angular drift in rad/s (a fraction of SHARD.spiral sign per type).
 */
export const SHARD_STATS = {
  drifter: { hp: 1, radius: 11, speed: 26, spin: 0.35, score: 50, coreDamage: 8, color: '#7dff6e' },
  weaver:  { hp: 1, radius: 9,  speed: 40, spin: -0.55, score: 80, coreDamage: 8, color: '#b78bff' },
  mini:    { hp: 1, radius: 6,  speed: 55, spin: 0.7, score: 30, coreDamage: 4, color: '#ffd166' },
  splitter:{ hp: 2, radius: 15, speed: 22, spin: 0.25, score: 120, coreDamage: 10, color: '#ff7ad9' },
  bulwark: { hp: 6, radius: 20, speed: 14, spin: 0.15, score: 300, coreDamage: 16, color: '#ff5d5d' },
};

export function makeShard(type, ang, dist) {
  const st = SHARD_STATS[type];
  return {
    type,
    ang,
    dist,
    hp: st.hp,
    maxHp: st.hp,
    wob: rand(0, Math.PI * 2), // weaver wobble phase
    age: 0,
    flash: 0,                  // hit flash timer
  };
}

/** Cartesian position of a polar entity (shard or pickup) around the core centre. */
function polarXY(ang, dist) {
  return {
    x: FIELD.cx + Math.cos(ang) * dist,
    y: FIELD.cy + Math.sin(ang) * dist,
  };
}

/** Display angle: weavers get a sine wobble on top of their base angle. */
function displayAng(s) {
  if (s.type === 'weaver') {
    return s.ang + Math.sin(s.age * 3 + s.wob) * 0.12;
  }
  return s.ang;
}

export function shardXY(s) {
  return polarXY(displayAng(s), s.dist);
}

export function updateShard(s, dt) {
  const st = SHARD_STATS[s.type];
  s.age += dt;
  if (s.flash > 0) s.flash -= dt;
  s.ang += st.spin * dt;
  const speed = s.dist < CORE.ringRadius ? st.speed * SHARD.wellFactor : st.speed;
  s.dist -= speed * dt;
}

export function makeBullet(x, y, vx, vy) {
  return { x, y, vx, vy, life: 1.2 };
}

export function makeParticles(x, y, color, n, speed) {
  const parts = [];
  const count = randi(1, n);
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const v = rand(speed * 0.3, speed);
    const life = rand(0.3, 0.9);
    parts.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life,
      maxLife: life,
      size: rand(1.5, 4),
      color,
    });
  }
  return parts;
}

const PICKUP_KINDS = ['spread', 'rapid', 'shield', 'pulse', 'repair'];

export function makePickup(kind, ang, dist) {
  if (!PICKUP_KINDS.includes(kind)) kind = 'repair';
  return { kind, ang, dist, age: 0 };
}

export function pickupXY(p) {
  return polarXY(p.ang, p.dist);
}
