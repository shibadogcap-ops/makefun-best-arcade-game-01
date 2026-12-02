// Every tuning number and colour in one place. The playfield is a fixed 960x720 virtual area
// with the star-core at its centre; the renderer scales it to the window keeping 4:3.

export const FIELD = { width: 960, height: 720, cx: 480, cy: 360 };

/** Core geometry: the breach circle and the defence ring the ship rides on. */
export const CORE = { radius: 24, breachDist: 30, ringRadius: 150 };

/** Ship: sits on the ring, its angle following the mouse or arrow keys. */
export const PLAYER = {
  ringRadius: 150,
  rotateSpeed: 2.6,          // rad/s for ArrowLeft/ArrowRight / A / D
  hitDist: 20,              // shard closer than this to the ship costs a life
  invulnerable: 2,          // seconds of invulnerability after a ship hit
  collectDist: 26,          // pickups collect when the ship passes within this distance
};

/** Firing: bullets travel radially outward from the ship. */
export const FIRE = {
  rate: 7,                  // shots per second, base
  rapidRate: 13,            // shots per second while the RAPID pickup is active
  bulletSpeed: 520,
  bulletLife: 1.4,          // seconds before a bullet expires
  rapidT: 12,               // RAPID pickup duration, seconds
  spreadT: 12,              // SPREAD pickup duration, seconds
  spreadCount: 3,           // bullets per shot while SPREAD is active
  spreadArc: 0.35,          // total fan angle of the triple shot, radians
};

/** Shards spiral in from beyond the playfield. */
export const SHARD = {
  spawnDist: 560,           // shards appear at this distance from the core
  spawnJitter: 24,
  spiral: 0.35,             // rad/s of angular drift while spiralling
  speed: 26,                // inward speed in the outer field
  speedPerLevel: 4,         // added inward speed per wave
  maxSpeed: 120,
  wellDist: 150,            // inside the ring they slow...
  wellFactor: 0.4,          // ...to this fraction of their speed ("the Well")
  wobbleSpeed: 2.2,         // weaver angle wobble base frequency
  wobbleAmp: 0.55,          // weaver angle wobble amplitude, radians
  pickupDrop: 0.12,         // chance a killed shard drops a pickup (not minis)
};

/** Pulse: radial shockwave that destroys every shard inside `pulseRadius`. */
export const PULSE = { radius: 200, charges: 2, maxCharges: 3, cooldown: 0.6 };

/** Starting resources. */
export const RUN = { lives: 3, integrity: 100, bestKey: 'ringwarden.best' };

/** Scoring. */
export const SCORE = {
  comboWindow: 2.5,         // seconds to refresh the kill chain
  comboCap: 4,              // multiplier caps at x4: 1 + 0.1 * chain
  comboStep: 0.1,
  dangerDist: 220,          // kills closer than this earn the x2 danger bonus
  dangerMult: 2,
  waveBonus: 100,           // wave clear bonus = waveBonus * wave number
};

/** Waves. */
export const WAVE = {
  budgetBase: 6,            // wave n budget = budgetBase + budgetPerWave * n
  budgetPerWave: 2.5,
  flightMin: 3,
  flightMax: 6,
  surgeEvery: 3,            // every 3rd wave is a SURGE
  surgeCount: 10,           // minimum shards in a surge ring
  surgeExtra: 4,            // + up to this many extra
  betweenWaves: 2,          // banner seconds between waves
};

/** Feel: hitstop and shake, in seconds / pixels. */
export const FEEL = {
  hitstopKill: 0.045,
  hitstopDeath: 0.12,
  shakeCore: 6,
  shakeDeath: 14,
  shakeDecay: 30,           // px/s decay rate of the shake magnitude
};

export const COLORS = {
  background: '#050914',
  starfield: '#0d1226',
  core: '#ffb347',          // amber
  coreHot: '#ffe9b0',
  ring: '#35e0ff',          // cyan
  player: '#c8f4ff',        // cyan-white
  playerAccent: '#35e0ff',
  bullet: '#fff3d6',        // warm white
  bulletGlow: '#ffd98a',
  text: '#eef1f5',
  muted: '#8b93a3',
  panel: '#10182e',
  pickup: '#9dff6e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
