// Bootstrap: canvas sizing with 4:3 letterbox, input, lazy audio, the fixed
// 120 Hz world loop with hitstop and screen shake, and the ?shot= screenshot
// mode that renders a staged scene for 30 frames then idles.

import { FIELD } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, updateWorld } from './world.js';
import { drawGame } from './render.js';
import { applyShot } from './shots.js';

const STEP = 1 / 120;
const SHOT_FRAMES = 30;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// Letterboxed 4:3 viewport in CSS pixels; everything is drawn in virtual
// 960x720 coordinates through the base transform set in draw().
let dpr = 1;
let viewW = 0;
let viewH = 0;
let scale = 1;
let offX = 0;
let offY = 0;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  scale = Math.min(viewW / FIELD.width, viewH / FIELD.height);
  offX = (viewW - FIELD.width * scale) / 2;
  offY = (viewH - FIELD.height * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

function toVirtual(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left - offX) / scale,
    y: (clientY - rect.top - offY) / scale,
  };
}

const input = createInput(canvas, toVirtual);
const audio = createAudio();
window.addEventListener('pointerdown', () => audio.unlock());
window.addEventListener('keydown', () => audio.unlock());

const world = createWorld(7);
let best = 0;

function draw() {
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
  ctx.save();
  if (world.shake > 0) {
    const m = world.shake;
    const sx = (Math.sin(world.time * 47.3) + Math.sin(world.time * 13.7)) * 0.5 * m;
    const sy = (Math.cos(world.time * 39.1) + Math.cos(world.time * 17.9)) * 0.5 * m;
    ctx.translate(sx, sy);
  }
  drawGame(ctx, world);
  ctx.restore();
}

const shot = new URLSearchParams(window.location.search).get('shot');

if (shot) {
  // Screenshot mode: stage the scene, render a fixed number of frames, idle.
  applyShot(world, shot);
  let frames = 0;
  const renderShot = () => {
    draw();
    input.endFrame();
    if (++frames < SHOT_FRAMES) requestAnimationFrame(renderShot);
  };
  requestAnimationFrame(renderShot);
} else {
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;

    if (world.hitstop > 0) {
      // Hitstop freezes the simulation; it decays in real time here.
      world.hitstop = Math.max(0, world.hitstop - dt);
    } else {
      acc += dt;
      if (acc > 0.25) acc = 0.25;
      while (acc >= STEP) {
        updateWorld(world, input, audio, STEP);
        acc -= STEP;
      }
    }

    if (world.best > best) best = world.best;
    world.best = best;

    input.endFrame();
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
