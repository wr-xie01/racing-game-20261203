// Audio: everything is synthesised with WebAudio — no audio files, no
// network. The engine is two detuned saws through a low-pass whose cutoff
// follows speed; skids are looped band-passed noise; the rest are beeps.
export function createAudio() {
  let ctx = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSrc = null;
  let skidGain = null;
  let skidFilter = null;
  let enabled = false;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      // Engine: two detuned saws into a low-pass.
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 400;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.value = 60;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'sawtooth';
      engineOsc2.frequency.value = 61;
      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc1.start();
      engineOsc2.start();
      // Skid: looped noise through a band-pass.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidFilter.Q.value = 1.2;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      enabled = true;
    } catch {
      enabled = false;
    }
  }

  function beep(freq, at, dur, vol = 0.16) {
    if (!enabled || !ctx) return;
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      o.connect(g);
      g.connect(ctx.destination);
      const t0 = ctx.currentTime + at;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    } catch {
      // A failed beep is never worth breaking the game over.
    }
  }

  return {
    unlock,
    get ready() {
      return enabled;
    },
    setEngine(speed01, racing) {
      if (!enabled || !ctx) return;
      try {
        const f = 55 + speed01 * 165;
        engineOsc1.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
        engineOsc2.frequency.setTargetAtTime(f * 1.01, ctx.currentTime, 0.05);
        engineFilter.frequency.setTargetAtTime(300 + speed01 * 1400, ctx.currentTime, 0.1);
        engineGain.gain.setTargetAtTime(racing ? 0.05 + speed01 * 0.05 : 0, ctx.currentTime, 0.1);
      } catch {
        // Ignore audio glitches.
      }
    },
    setSkid(amount) {
      if (!enabled || !ctx) return;
      try {
        skidGain.gain.setTargetAtTime(Math.max(0, Math.min(1, amount)) * 0.09, ctx.currentTime, 0.05);
      } catch {
        // Ignore audio glitches.
      }
    },
    countdownBeep(final) {
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.16, final ? 0.22 : 0.16);
    },
    checkpointBeep() {
      beep(660, 0, 0.1);
      beep(990, 0.09, 0.14);
    },
    finishFanfare() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.12, 0.35, 0.2));
    },
  };
}
