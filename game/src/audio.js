// Synthesised sound, no audio files: an engine hum that follows speed,
// a skid hiss, countdown beeps and a finish fanfare. Starts on the first
// user gesture, so it never fights the browser's autoplay rules.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let started = false;

  function ensure() {
    if (started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      // Engine: two detuned saws through a low-pass, pitch follows speed.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const osc2 = ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.value = 90;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      osc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      osc2.start();
      // Skid: looped white noise, gain follows slip.
      const len = ctx.sampleRate * 0.5;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      started = true;
    } catch {
      // No audio: the game plays silent.
    }
  }

  function beep(freq, when, dur, vol) {
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime + when);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(ctx.currentTime + when);
    o.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Call every frame while racing: speed 0..1, slipping true on grass/slides. */
    engine(speed01, slipping) {
      if (!ctx) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(0.05 + speed01 * 0.05, t, 0.1);
      engineOsc.frequency.setTargetAtTime(55 + speed01 * 165, t, 0.08);
      skidGain.gain.setTargetAtTime(slipping ? 0.05 : 0, t, 0.08);
    },
    count(final) {
      ensure();
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.18, 0.18);
    },
    checkpoint() {
      ensure();
      beep(660, 0, 0.12, 0.12);
      beep(990, 0.09, 0.16, 0.12);
    },
    finish() {
      ensure();
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.13, 0.3, 0.16));
    },
    stop() {
      if (!ctx) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(0, t, 0.05);
      skidGain.gain.setTargetAtTime(0, t, 0.05);
    },
  };
}
