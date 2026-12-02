// Canvas 2D renderer. main.js sets a transform so drawGame always works in the
// fixed 960x720 virtual space; everything here is positioned from world state.
// Neon-on-navy look: parallax starfield, cyan defence ring around an amber
// star-core, glowing shard polygons, capsule bullets and a compact HUD.

import {
  FIELD,
  CORE,
  PLAYER,
  SHARD,
  PULSE,
  RUN,
  SCORE,
  WAVE,
  COLORS,
  FONT,
} from './config.js';
import { seedRandom } from './random.js';
import { SHARD_STATS, shardXY, pickupXY } from './entities.js';

const TAU = Math.PI * 2;
const MONO = 'ui-monospace, "Cascadia Mono", "Courier New", monospace';

// ~110 stars in two parallax layers, generated once from a fixed seed so the
// backdrop is identical every run.
const STARS = (() => {
  const next = seedRandom(99);
  const stars = [];
  for (let i = 0; i < 110; i++) {
    const near = i % 2 === 1;
    stars.push({
      x: next() * FIELD.width,
      y: next() * FIELD.height,
      r: near ? 0.9 + next() * 1.3 : 0.4 + next() * 0.9,
      phase: next() * TAU,
      tw: 0.5 + next() * 2.2,
      depth: near ? 1 : 0.35,
    });
  }
  return stars;
})();

const PICKUP_STYLE = {
  spread: { glyph: 'W', color: '#35e0ff' },
  rapid: { glyph: 'R', color: '#ffd166' },
  shield: { glyph: 'O', color: '#6ee7ff' },
  pulse: { glyph: 'P', color: '#c77dff' },
  repair: { glyph: '+', color: COLORS.pickup },
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerpColor(a, b, k) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------- background

function drawBackground(ctx, world, t) {
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  // Parallax: stars drift slightly opposite the pointer, nearer layers more.
  const mx = world.mouseX == null ? FIELD.cx : world.mouseX;
  const my = world.mouseY == null ? FIELD.cy : world.mouseY;
  const pox = (FIELD.cx - mx) * 0.03;
  const poy = (FIELD.cy - my) * 0.03;

  for (const s of STARS) {
    const tw = 0.55 + 0.45 * Math.sin(t * s.tw + s.phase);
    const x = s.x + pox * s.depth;
    const y = s.y + poy * s.depth;
    ctx.globalAlpha = clamp(tw * (0.35 + 0.5 * s.depth), 0.08, 0.95);
    ctx.fillStyle = '#cdd8ff';
    ctx.beginPath();
    ctx.arc(x, y, s.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------- playfield

function drawPlayfield(ctx, world, t) {
  const cx = FIELD.cx;
  const cy = FIELD.cy;

  // Faint outer spawn ring where shards appear.
  ctx.save();
  ctx.strokeStyle = 'rgba(140,160,220,0.10)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, SHARD.spawnDist, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // The Well: darker water inside the defence ring.
  const well = ctx.createRadialGradient(cx, cy, CORE.radius, cx, cy, CORE.ringRadius);
  well.addColorStop(0, 'rgba(8,16,34,0.55)');
  well.addColorStop(0.75, 'rgba(10,22,44,0.35)');
  well.addColorStop(1, 'rgba(53,224,255,0.05)');
  ctx.fillStyle = well;
  ctx.beginPath();
  ctx.arc(cx, cy, CORE.ringRadius, 0, TAU);
  ctx.fill();

  // Defence ring: dashed cyan glow, with a brighter solid arc under the ship.
  ctx.save();
  ctx.strokeStyle = COLORS.ring;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.shadowColor = COLORS.ring;
  ctx.shadowBlur = 14;
  ctx.setLineDash([10, 14]);
  ctx.beginPath();
  ctx.arc(cx, cy, CORE.ringRadius, 0, TAU);
  ctx.stroke();
  ctx.restore();

  if (world.screen === 'play' || world.screen === 'over') {
    const a = world.player.angle;
    ctx.save();
    ctx.strokeStyle = '#d9fbff';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3;
    ctx.shadowColor = COLORS.ring;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(cx, cy, CORE.ringRadius, a - 0.55, a + 0.55);
    ctx.stroke();
    ctx.restore();
  }

  drawCore(ctx, world, t);
}

function drawCore(ctx, world, t) {
  const cx = FIELD.cx;
  const cy = FIELD.cy;
  const R = CORE.radius;
  const k = world.screen === 'title' ? 0.9 : clamp(world.integrity / RUN.integrity, 0, 1);
  const pulse = 0.82 + 0.18 * Math.sin(t * 2.6);
  const bright = Math.max(0.12, k) * pulse;

  // Outer glow.
  const glow = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * 4.2);
  glow.addColorStop(0, `rgba(255,179,71,${0.5 * bright})`);
  glow.addColorStop(0.5, `rgba(255,140,60,${0.16 * bright})`);
  glow.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 4.2, 0, TAU);
  ctx.fill();

  // Layered amber body.
  ctx.save();
  ctx.globalAlpha = bright;
  ctx.fillStyle = COLORS.core;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 1.85, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,220,150,0.85)';
  ctx.beginPath();
  ctx.arc(cx, cy, R * 1.15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = COLORS.coreHot;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.6, 0, TAU);
  ctx.fill();

  // Rotating facets: spokes plus a slowly turning dashed inner ring.
  ctx.strokeStyle = 'rgba(120,60,10,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = t * 0.9 + (i * TAU) / 6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R * 0.25, cy + Math.sin(a) * R * 0.25);
    ctx.lineTo(cx + Math.cos(a) * R * 1.15, cy + Math.sin(a) * R * 1.15);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,233,176,0.6)';
  ctx.setLineDash([5, 7]);
  ctx.lineDashOffset = -t * 22;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.85, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- entities

function drawShard(ctx, s) {
  const st = SHARD_STATS[s.type];
  const pos = shardXY(s);
  const r = st.radius;
  const rot = s.age * 1.25 * (st.spin < 0 ? -1 : 1);

  let pts;
  if (s.type === 'weaver') {
    // Elongated dart.
    pts = [
      [Math.cos(rot) * r * 1.55, Math.sin(rot) * r * 1.55],
      [Math.cos(rot + 2.5) * r * 0.85, Math.sin(rot + 2.5) * r * 0.85],
      [Math.cos(rot - 2.5) * r * 0.85, Math.sin(rot - 2.5) * r * 0.85],
    ];
  } else {
    const n = s.type === 'drifter' ? 4 : s.type === 'mini' ? 3 : s.type === 'splitter' ? 5 : 6;
    const off = s.type === 'drifter' ? Math.PI / 4 : 0;
    pts = [];
    for (let i = 0; i < n; i++) {
      const a = rot + off + (i * TAU) / n;
      const squash = s.type === 'splitter' ? 1 : 0.92;
      pts.push([Math.cos(a) * r * 1.1, Math.sin(a) * r * squash]);
    }
  }

  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.shadowColor = st.color;
  ctx.shadowBlur = 10;

  const flashing = s.flash > 0;
  poly(ctx, pts);
  ctx.fillStyle = flashing ? '#ffffff' : st.color;
  ctx.globalAlpha = flashing ? clamp(s.flash / 0.08, 0.4, 1) : 0.92;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = flashing ? '#ffffff' : 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 1;
  ctx.stroke();

  // Bulwark: inner ring arcs showing remaining hp.
  if (s.type === 'bulwark') {
    const frac = clamp(s.hp / s.maxHp, 0, 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#ffd9d9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, -Math.PI / 2, -Math.PI / 2 + frac * TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBullet(ctx, b) {
  const a = Math.atan2(b.vy, b.vx);
  const len = 9;
  const x1 = b.x - Math.cos(a) * len;
  const y1 = b.y - Math.sin(a) * len;
  ctx.save();
  ctx.strokeStyle = COLORS.bullet;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.shadowColor = COLORS.bulletGlow;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    const s = p.size * (0.5 + 0.5 * a);
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
}

function drawPickup(ctx, world, p, t) {
  const pos = pickupXY(p);
  const style = PICKUP_STYLE[p.kind] || PICKUP_STYLE.repair;
  const bob = Math.sin(t * 3 + p.ang * 5) * 3;
  const x = pos.x;
  const y = pos.y + bob;
  const s = 9;

  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = style.color;
  ctx.shadowBlur = 14;
  roundRect(ctx, -s, -s, s * 2, s * 2, 5);
  ctx.fillStyle = 'rgba(10,16,32,0.9)';
  ctx.fill();
  ctx.strokeStyle = style.color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = style.color;
  ctx.font = `700 13px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(style.glyph, 0, 1);
  ctx.restore();
}

function drawTexts(ctx, world) {
  for (const tx of world.texts) {
    const a = 1 - tx.t / tx.life;
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.fillStyle = tx.color;
    ctx.font = `700 14px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(tx.text, tx.x, tx.y - tx.t * 34);
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ player

function drawPlayer(ctx, world, t) {
  if (world.screen === 'title') return;
  const a = world.player.angle;
  const x = FIELD.cx + Math.cos(a) * PLAYER.ringRadius;
  const y = FIELD.cy + Math.sin(a) * PLAYER.ringRadius;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);

  // Invulnerability blink.
  if (world.player.invulnT > 0) {
    ctx.globalAlpha = Math.sin(t * 30) > 0 ? 0.95 : 0.3;
  }

  // Engine flame flicker at the tail.
  const flick = 7 + Math.sin(t * 41) * 2.5 + Math.sin(t * 23) * 1.8;
  ctx.fillStyle = 'rgba(255,190,110,0.9)';
  ctx.beginPath();
  ctx.moveTo(-9, -3.5);
  ctx.lineTo(-9 - flick, 0);
  ctx.lineTo(-9, 3.5);
  ctx.closePath();
  ctx.fill();

  // Sleek arrow hull pointing outward (+x).
  ctx.shadowColor = COLORS.playerAccent;
  ctx.shadowBlur = 12;
  poly(ctx, [
    [17, 0],
    [-9, 8],
    [-4, 0],
    [-9, -8],
  ]);
  ctx.fillStyle = COLORS.player;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = COLORS.playerAccent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = COLORS.playerAccent;
  ctx.beginPath();
  ctx.arc(2, 0, 2.4, 0, TAU);
  ctx.fill();

  ctx.restore();

  // Shield bubble.
  if (world.player.shield) {
    ctx.save();
    ctx.strokeStyle = 'rgba(110,231,255,0.75)';
    ctx.fillStyle = 'rgba(110,231,255,0.10)';
    ctx.lineWidth = 2;
    ctx.shadowColor = COLORS.ring;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(x, y, 24, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

// --------------------------------------------------------------------- HUD

function drawHUD(ctx, world) {
  ctx.textBaseline = 'alphabetic';

  // Score, top centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 36px ${MONO}`;
  ctx.fillText(String(world.score), FIELD.cx, 48);
  if (world.best > 0) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = `600 13px ${MONO}`;
    ctx.fillText(`BEST ${world.best}`, FIELD.cx, 70);
  }

  // Combo under the score when the chain is alive.
  if (world.combo.chain > 1) {
    const mult = Math.min(SCORE.comboCap, 1 + SCORE.comboStep * world.combo.chain);
    ctx.fillStyle = '#ffd166';
    ctx.font = `700 15px ${MONO}`;
    ctx.fillText(`x${mult.toFixed(1)} CHAIN ${world.combo.chain}`, FIELD.cx, 96);
    const bw = 130;
    const frac = clamp(world.combo.timer / SCORE.comboWindow, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    roundRect(ctx, FIELD.cx - bw / 2, 102, bw, 4, 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    roundRect(ctx, FIELD.cx - bw / 2, 102, bw * frac, 4, 2);
    ctx.fill();
  }

  // Lives, top left: small ship triangles + count.
  ctx.textAlign = 'left';
  for (let i = 0; i < world.lives; i++) {
    const x = 36 + i * 24;
    const y = 30;
    poly(ctx, [
      [x + 6, y],
      [x - 4, y + 6],
      [x - 1, y],
      [x - 4, y - 6],
    ]);
    ctx.fillStyle = COLORS.player;
    ctx.fill();
  }
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 16px ${MONO}`;
  ctx.fillText(`x ${world.lives}`, 36 + Math.max(world.lives, 1) * 24 + 6, 36);

  // Wave, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 18px ${MONO}`;
  ctx.fillText(`WAVE ${world.wave || 1}`, FIELD.width - 24, 44);

  // Pulse pips, bottom left.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.muted;
  ctx.font = `600 11px ${MONO}`;
  ctx.fillText('PULSE', 30, 672);
  for (let i = 0; i < PULSE.maxCharges; i++) {
    const x = 36 + i * 20;
    const y = 690;
    const filled = i < world.pulse.charges;
    poly(ctx, [
      [x, y - 6],
      [x + 6, y],
      [x, y + 6],
      [x - 6, y],
    ]);
    if (filled) {
      ctx.fillStyle = COLORS.ring;
      ctx.shadowColor = COLORS.ring;
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.strokeStyle = 'rgba(139,147,163,0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // Core integrity bar, bottom centre: amber shifting to red.
  const bw = 260;
  const bx = FIELD.cx - bw / 2;
  const by = 686;
  const frac = clamp(world.integrity / RUN.integrity, 0, 1);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.muted;
  ctx.font = `600 11px ${MONO}`;
  ctx.fillText('CORE', FIELD.cx, 678);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(ctx, bx, by, bw, 10, 5);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = lerpColor('#ff5d5d', '#ffb347', frac);
    roundRect(ctx, bx, by, bw * frac, 10, 5);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  roundRect(ctx, bx, by, bw, 10, 5);
  ctx.stroke();
}

function drawBanner(ctx, world) {
  const t = world.banner.t;
  if (t <= 0) return;
  const inA = clamp((WAVE.betweenWaves - t) / 0.25, 0, 1);
  const outA = clamp(t / 0.35, 0, 1);
  const alpha = inA * outA;
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d9fbff';
  ctx.font = `700 46px ${FONT}`;
  ctx.shadowColor = COLORS.ring;
  ctx.shadowBlur = 26;
  ctx.fillText(world.banner.text, FIELD.cx, FIELD.cy - 120);
  ctx.restore();
}

// ------------------------------------------------------------ screen text

function drawTitle(ctx, world, t) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.save();
  ctx.shadowColor = COLORS.ring;
  ctx.shadowBlur = 34;
  ctx.fillStyle = '#eafcff';
  ctx.font = `800 68px ${FONT}`;
  ctx.fillText('RINGWARDEN', FIELD.cx, 250);
  ctx.restore();

  ctx.fillStyle = COLORS.ring;
  ctx.font = `600 20px ${MONO}`;
  ctx.fillText('O R B I T A L   D E F E N C E', FIELD.cx, 292);

  ctx.fillStyle = COLORS.muted;
  ctx.font = `500 15px ${FONT}`;
  ctx.fillText('Shards spiral toward the star-core. Ride the ring, burn them down, hold the line.', FIELD.cx, 336);

  ctx.fillStyle = '#c6cede';
  ctx.font = `500 14px ${MONO}`;
  const lines = [
    'MOUSE ............ aim around the core',
    'HOLD CLICK / SPACE  fire',
    'E / RIGHT-CLICK ... pulse shockwave',
    'P / ESC ........... pause',
  ];
  lines.forEach((line, i) => ctx.fillText(line, FIELD.cx, 392 + i * 24));

  if (world.best > 0) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = `600 14px ${MONO}`;
    ctx.fillText(`BEST ${world.best}`, FIELD.cx, 512);
  }

  const blink = Math.sin(t * 5) > -0.2 ? 1 : 0.25;
  ctx.globalAlpha = blink;
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 18px ${MONO}`;
  ctx.fillText('CLICK OR PRESS ENTER', FIELD.cx, 590);
  ctx.globalAlpha = 1;
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(5,9,20,0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText('PAUSED', FIELD.cx, FIELD.cy);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `500 15px ${MONO}`;
  ctx.fillText('P / ESC to resume', FIELD.cx, FIELD.cy + 40);
}

function drawGameOver(ctx, world, t) {
  ctx.fillStyle = 'rgba(64,8,14,0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  ctx.textAlign = 'center';
  ctx.shadowColor = '#ff5d5d';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#ffb0a8';
  ctx.font = `800 58px ${FONT}`;
  ctx.fillText('GAME OVER', FIELD.cx, 268);
  ctx.shadowBlur = 0;

  ctx.fillStyle = COLORS.text;
  ctx.font = `700 26px ${MONO}`;
  ctx.fillText(`SCORE ${world.score}`, FIELD.cx, 336);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `600 16px ${MONO}`;
  ctx.fillText(`WAVE ${world.wave || 1}`, FIELD.cx, 372);
  if (world.best > 0) {
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`BEST ${world.best}`, FIELD.cx, 404);
  }

  const blink = Math.sin(t * 5) > -0.2 ? 1 : 0.25;
  ctx.globalAlpha = blink;
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 17px ${MONO}`;
  ctx.fillText('CLICK OR PRESS ENTER', FIELD.cx, 500);
  ctx.globalAlpha = 1;
}

// A few decorative shards orbiting behind the title screen.
function drawTitleDecor(ctx, world, t) {
  const types = ['drifter', 'weaver', 'mini', 'splitter', 'bulwark'];
  for (let i = 0; i < 6; i++) {
    const type = types[i % types.length];
    const dir = i % 2 === 0 ? 1 : -1;
    const ang = t * 0.18 * dir + i * 1.15;
    const dist = 265 + (i % 3) * 62;
    drawShard(ctx, {
      type,
      ang,
      dist,
      hp: SHARD_STATS[type].hp,
      maxHp: SHARD_STATS[type].hp,
      wob: i,
      age: t + i * 0.7,
      flash: 0,
    });
  }
}

// -------------------------------------------------------------------- main

export function drawGame(ctx, world) {
  const t = world.time || 0;
  drawBackground(ctx, world, t);
  drawPlayfield(ctx, world, t);
  if (world.screen === 'title') drawTitleDecor(ctx, world, t);

  for (const p of world.pickups) drawPickup(ctx, world, p, t);
  for (const s of world.shards) drawShard(ctx, s);
  for (const b of world.bullets) drawBullet(ctx, b);
  drawParticles(ctx, world.particles);
  drawPlayer(ctx, world, t);
  drawTexts(ctx, world);

  if (world.screen === 'play') drawHUD(ctx, world);
  if (world.banner && world.banner.t > 0) drawBanner(ctx, world);

  if (world.screen === 'title') drawTitle(ctx, world, t);
  if (world.paused) drawPause(ctx);
  if (world.screen === 'over') drawGameOver(ctx, world, t);
}
