// Game world: owns all run state and advances it one fixed step at a time.
// createWorld() seeds the shared RNG so a given seed replays identically;
// startRun() resets everything for a fresh run; updateWorld() is the whole
// simulation: player aim/fire, pulse, shards, bullets, pickups, combo, waves,
// particles and floating texts. Screens are 'title' | 'play' | 'over'.

import {
  FIELD,
  CORE,
  PLAYER,
  FIRE,
  SHARD,
  PULSE,
  RUN,
  SCORE,
  WAVE,
  FEEL,
  COLORS,
} from './config.js';
import { seedRandom, setRandom, rand, pick, chance } from './random.js';
import {
  SHARD_STATS,
  makeShard,
  shardXY,
  updateShard,
  makeBullet,
  makeParticles,
  makePickup,
  pickupXY,
} from './entities.js';
import { createDirector } from './waves.js';

const TAU = Math.PI * 2;
const BULLET_SPEED = 620;
const PULSE_COOLDOWN = 0.5;
const SPREAD_OFFSETS = [-0.14, 0, 0.14];
const PICKUP_KINDS = ['spread', 'rapid', 'shield', 'pulse', 'repair'];
const PICKUP_LABELS = {
  spread: 'SPREAD!',
  rapid: 'RAPID!',
  shield: 'SHIELD!',
  pulse: 'PULSE +1',
  repair: '+12 REPAIR',
};

function shipXY(world) {
  const a = world.player.angle;
  return {
    x: FIELD.cx + Math.cos(a) * PLAYER.ringRadius,
    y: FIELD.cy + Math.sin(a) * PLAYER.ringRadius,
  };
}

function comboMult(world) {
  return Math.min(SCORE.comboCap, 1 + SCORE.comboStep * world.combo.chain);
}

function addText(world, x, y, text, color) {
  world.texts.push({ x, y, text, t: 0, life: 0.9, color: color || COLORS.text });
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function gameOver(world, audio) {
  world.screen = 'over';
  if (world.score > world.best) world.best = world.score;
  audio.over();
}

/** Score a shard kill: combo multiplier, danger bonus, particles, text, drops. */
function awardKill(world, s, audio, { danger = true, sound = true } = {}) {
  const st = SHARD_STATS[s.type];
  const pos = shardXY(s);
  const isDanger = danger && s.dist < SCORE.dangerDist;
  const pts = Math.round(st.score * comboMult(world) * (isDanger ? SCORE.dangerMult : 1));

  world.score += pts;
  world.stats.kills++;
  world.combo.chain++;
  world.combo.timer = SCORE.comboWindow;

  const big = s.type === 'bulwark';
  world.particles.push(...makeParticles(pos.x, pos.y, st.color, big ? 26 : 12, big ? 260 : 170));
  addText(world, pos.x, pos.y - st.radius - 4, `+${pts}${isDanger ? ' CLOSE x2' : ''}`);
  if (sound) audio.explosion(big);
  world.hitstop = Math.max(world.hitstop, FEEL.hitstopKill);

  if (s.type === 'splitter') {
    world.shards.push(makeShard('mini', s.ang + 0.35, s.dist));
    world.shards.push(makeShard('mini', s.ang - 0.35, s.dist));
  }
  if (s.type !== 'mini' && chance(SHARD.pickupDrop)) {
    world.pickups.push(makePickup(pick(PICKUP_KINDS), s.ang, s.dist));
  }
}

function applyPickup(world, audio, p) {
  const pos = pickupXY(p);
  switch (p.kind) {
    case 'spread':
      world.player.spreadT = FIRE.spreadT;
      break;
    case 'rapid':
      world.player.rapidT = FIRE.rapidT;
      break;
    case 'shield':
      world.player.shield = true;
      break;
    case 'pulse':
      world.pulse.charges = Math.min(PULSE.maxCharges, world.pulse.charges + 1);
      break;
    case 'repair':
      world.integrity = Math.min(RUN.integrity, world.integrity + 12);
      break;
  }
  addText(world, pos.x, pos.y - 14, PICKUP_LABELS[p.kind] || p.kind.toUpperCase(), COLORS.pickup);
  audio.pickup();
}

export function createWorld(seed = 1) {
  setRandom(seedRandom(seed));
  return {
    screen: 'title',
    paused: false,
    time: 0,
    score: 0,
    best: 0,
    lives: 0,
    integrity: 0,
    wave: 0,
    player: { angle: 0, cool: 0, invulnT: 0, spreadT: 0, rapidT: 0, shield: false },
    pulse: { charges: PULSE.charges, cool: 0 },
    combo: { chain: 0, timer: 0 },
    shards: [],
    bullets: [],
    particles: [],
    pickups: [],
    texts: [],
    director: createDirector(),
    shake: 0,
    hitstop: 0,
    banner: { text: '', t: 0 },
    stats: { kills: 0, shots: 0 },
    seed,
    mouseX: null,
    mouseY: null,
  };
}

export function startRun(world) {
  world.screen = 'play';
  world.paused = false;
  world.time = 0;
  world.score = 0;
  world.lives = RUN.lives;
  world.integrity = RUN.integrity;
  world.wave = 0;
  world.player = {
    angle: rand(0, TAU),
    cool: 0,
    invulnT: 0,
    spreadT: 0,
    rapidT: 0,
    shield: false,
  };
  world.pulse = { charges: PULSE.charges, cool: 0 };
  world.combo = { chain: 0, timer: 0 };
  world.shards = [];
  world.bullets = [];
  world.particles = [];
  world.pickups = [];
  world.texts = [];
  world.shake = 0;
  world.hitstop = 0;
  world.stats = { kills: 0, shots: 0 };
  world.mouseX = null;
  world.mouseY = null;
  world.director.startWave(1);
  world.wave = world.director.wave;
  world.banner = { text: 'WAVE 1', t: WAVE.betweenWaves };
}

export function updateWorld(world, input, audio, dt) {
  if (input.pressed.has('KeyM')) audio.toggleMute();

  if (world.screen === 'title' || world.screen === 'over') {
    if (input.pressed.has('Enter') || input.pressed.has('MouseLeft')) {
      startRun(world);
    }
    return;
  }

  if (input.pressed.has('KeyP') || input.pressed.has('Escape')) {
    world.paused = !world.paused;
  }
  if (world.paused) return;

  world.time += dt;
  const player = world.player;

  if (world.hitstop > 0) world.hitstop = Math.max(0, world.hitstop - dt);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - FEEL.shakeDecay * dt);

  // Aim: follow the pointer around the core; arrows / A,D rotate by hand.
  if (world.mouseX === null || input.mouse.x !== world.mouseX || input.mouse.y !== world.mouseY) {
    world.mouseX = input.mouse.x;
    world.mouseY = input.mouse.y;
    player.angle = Math.atan2(input.mouse.y - FIELD.cy, input.mouse.x - FIELD.cx);
  }
  if (input.keys.has('ArrowLeft') || input.keys.has('KeyA')) player.angle -= PLAYER.rotateSpeed * dt;
  if (input.keys.has('ArrowRight') || input.keys.has('KeyD')) player.angle += PLAYER.rotateSpeed * dt;

  // Fire: hold mouse or Space; RAPID raises the rate, SPREAD fans the shot.
  const wantFire = input.mouse.down || input.keys.has('Space');
  const rate = player.rapidT > 0 ? FIRE.rapidRate : FIRE.rate;
  player.cool -= dt;
  if (wantFire && player.cool <= 0) {
    player.cool = 1 / rate;
    const ship = shipXY(world);
    const offsets = player.spreadT > 0 ? SPREAD_OFFSETS : [0];
    for (const off of offsets) {
      const a = player.angle + off;
      world.bullets.push(makeBullet(ship.x, ship.y, Math.cos(a) * BULLET_SPEED, Math.sin(a) * BULLET_SPEED));
    }
    world.stats.shots++;
    audio.shoot();
  }

  // Pulse: E or right mouse button, edge-triggered.
  if ((input.pressed.has('KeyE') || input.mouse.rdown) && world.pulse.charges > 0 && world.pulse.cool <= 0) {
    world.pulse.charges--;
    world.pulse.cool = PULSE_COOLDOWN;
    audio.pulse();
    world.particles.push(...makeParticles(FIELD.cx, FIELD.cy, COLORS.ring, 80, 420));
    const dead = new Set();
    for (const s of world.shards) {
      if (s.dist < PULSE.radius) {
        awardKill(world, s, audio, { danger: false, sound: false });
        dead.add(s);
      }
    }
    world.shards = world.shards.filter((s) => !dead.has(s));
  }

  // Shards drift inward; reaching the core breaches it.
  const deadShards = new Set();
  for (const s of world.shards) {
    if (deadShards.has(s)) continue;
    updateShard(s, dt);
    if (s.dist <= CORE.breachDist) {
      const st = SHARD_STATS[s.type];
      world.integrity -= st.coreDamage;
      world.shake = Math.max(world.shake, FEEL.shakeCore);
      world.hitstop = Math.max(world.hitstop, FEEL.hitstopKill);
      world.particles.push(...makeParticles(FIELD.cx, FIELD.cy, COLORS.core, 14, 150));
      addText(world, FIELD.cx, FIELD.cy - CORE.radius - 10, `-${st.coreDamage} CORE`, COLORS.core);
      audio.hit();
      deadShards.add(s);
      if (world.integrity <= 0) {
        world.integrity = 0;
        gameOver(world, audio);
        return;
      }
    }
  }

  // Bullets vs shards.
  const deadBullets = new Set();
  const ship = shipXY(world);
  for (const b of world.bullets) {
    if (deadBullets.has(b)) continue;
    for (const s of world.shards) {
      if (deadShards.has(s)) continue;
      const st = SHARD_STATS[s.type];
      const pos = shardXY(s);
      const hitR = st.radius + 3;
      if (dist2(b.x, b.y, pos.x, pos.y) < hitR * hitR) {
        s.hp--;
        s.flash = 0.08;
        deadBullets.add(b);
        if (s.hp <= 0) {
          awardKill(world, s, audio);
          deadShards.add(s);
        }
        break;
      }
    }
  }
  world.shards = world.shards.filter((s) => !deadShards.has(s));
  world.bullets = world.bullets.filter((b) => !deadBullets.has(b) && (b.life -= dt) > 0);
  for (const b of world.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }

  // Shards vs ship.
  if (player.invulnT <= 0) {
    for (const s of world.shards) {
      const pos = shardXY(s);
      if (dist2(pos.x, pos.y, ship.x, ship.y) < PLAYER.hitDist * PLAYER.hitDist) {
        if (player.shield) {
          player.shield = false;
          deadShards.add(s);
          world.particles.push(...makeParticles(ship.x, ship.y, COLORS.ring, 16, 200));
          audio.hit();
        } else {
          world.lives--;
          world.particles.push(...makeParticles(ship.x, ship.y, COLORS.player, 30, 260));
          world.hitstop = Math.max(world.hitstop, FEEL.hitstopDeath);
          world.shake = Math.max(world.shake, FEEL.shakeDeath);
          player.invulnT = PLAYER.invulnerable;
          audio.death();
          if (world.lives <= 0) {
            world.lives = 0;
            gameOver(world, audio);
            return;
          }
        }
        break;
      }
    }
    world.shards = world.shards.filter((s) => !deadShards.has(s));
  }

  // Pickups drift inward and expire at the ring; the ship collects them.
  world.pickups = world.pickups.filter((p) => {
    p.dist -= 14 * dt;
    if (p.dist < CORE.ringRadius) return false;
    const pos = pickupXY(p);
    if (dist2(pos.x, pos.y, ship.x, ship.y) < PLAYER.collectDist * PLAYER.collectDist) {
      applyPickup(world, audio, p);
      return false;
    }
    return true;
  });

  // Combo chain and timers.
  if (world.combo.timer > 0) {
    world.combo.timer -= dt;
    if (world.combo.timer <= 0) world.combo.chain = 0;
  } else {
    world.combo.chain = 0;
  }
  if (player.spreadT > 0) player.spreadT -= dt;
  if (player.rapidT > 0) player.rapidT -= dt;
  if (player.invulnT > 0) player.invulnT -= dt;
  if (world.pulse.cool > 0) world.pulse.cool -= dt;
  if (world.banner.t > 0) world.banner.t -= dt;

  // Waves.
  world.director.update(dt, world);
  if (world.director.isClear(world)) {
    world.score += SCORE.waveBonus * world.wave;
    world.director.startWave(world.wave + 1);
    world.wave = world.director.wave;
    world.banner = { text: `WAVE ${world.wave}`, t: WAVE.betweenWaves };
    audio.wave();
  }

  // Particles and floating texts.
  world.particles = world.particles.filter((pt) => {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    return pt.life > 0;
  });
  world.texts = world.texts.filter((tx) => {
    tx.t += dt;
    return tx.t < tx.life;
  });
}
