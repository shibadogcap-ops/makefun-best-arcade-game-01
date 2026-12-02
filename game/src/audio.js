// WebAudio synth: every sound is oscillators and filtered noise, no samples.
// The AudioContext is created lazily in unlock() on the first user gesture; every
// effect is a tiny enveloped blip and all of them no-op safely before unlock.
// A single master gain (0.5) feeds the destination; the muted flag silences
// every effect.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let muted = false;
  let lastShootAt = -1;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }

  function getNoise() {
    if (noiseBuf) return noiseBuf;
    const len = Math.floor(ctx.sampleRate);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function tone({ type = 'sine', f0 = 440, f1 = null, dur = 0.15, vol = 0.2, when = 0 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise({ dur = 0.3, vol = 0.3, f0 = 1000, f1 = null, type = 'lowpass', q = 0.8, when = 0 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = getNoise();
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = type;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t0);
    if (f1) flt.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  return {
    unlock,

    shoot() {
      if (!ctx) return;
      const now = ctx.currentTime;
      if (now - lastShootAt < 0.045) return; // at most one shot blip per 45 ms
      lastShootAt = now;
      tone({ type: 'square', f0: 780, f1: 540, dur: 0.04, vol: 0.07 });
    },

    explosion(big) {
      noise({ dur: big ? 0.5 : 0.25, vol: big ? 0.5 : 0.34, f0: big ? 900 : 1400, f1: 70 });
      tone({ type: 'sine', f0: 130, f1: 38, dur: big ? 0.45 : 0.22, vol: big ? 0.4 : 0.22 });
    },

    hit() {
      tone({ type: 'sawtooth', f0: 170, f1: 55, dur: 0.16, vol: 0.22 });
      noise({ dur: 0.12, vol: 0.16, f0: 500, f1: 120 });
    },

    pickup() {
      tone({ type: 'triangle', f0: 660, dur: 0.09, vol: 0.16 });
      tone({ type: 'triangle', f0: 990, dur: 0.14, vol: 0.16, when: 0.09 });
    },

    pulse() {
      tone({ type: 'sine', f0: 75, f1: 28, dur: 0.55, vol: 0.5 });
      noise({ dur: 0.45, vol: 0.3, f0: 2600, f1: 180, type: 'bandpass', q: 0.6 });
    },

    wave() {
      tone({ type: 'triangle', f0: 440, dur: 0.16, vol: 0.15 });
      tone({ type: 'triangle', f0: 554, dur: 0.16, vol: 0.15, when: 0.09 });
      tone({ type: 'triangle', f0: 659, dur: 0.22, vol: 0.16, when: 0.18 });
    },

    over() {
      tone({ type: 'triangle', f0: 523, dur: 0.3, vol: 0.16 });
      tone({ type: 'triangle', f0: 392, dur: 0.3, vol: 0.16, when: 0.18 });
      tone({ type: 'triangle', f0: 311, dur: 0.5, vol: 0.17, when: 0.36 });
    },

    death() {
      noise({ dur: 0.6, vol: 0.42, f0: 2200, f1: 90 });
      tone({ type: 'sine', f0: 240, f1: 38, dur: 0.6, vol: 0.3 });
    },

    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
