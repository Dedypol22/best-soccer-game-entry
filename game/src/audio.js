// KICKOFF KINGS — audio.js
// Synthesised WebAudio sounds only: no audio files are shipped. A kick is
// a short filtered thump, the whistle is two detuned square tones, the
// crowd cheer is filtered noise that swells, and clicks are tiny blips.
// AudioContext is created lazily on first user gesture; M toggles mute.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0, slideTo = null) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(c.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, gain, filterFreq, when = 0) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + when;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const filt = c.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = filterFreq; filt.Q.value = 0.7;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(c.destination);
    src.start(t0); src.stop(t0 + dur);
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (muted) this.stopCheer(); return muted; },
    kick(power = 1) { tone(140, 0.09, 'sine', 0.5 * power, 0, 55); noise(0.06, 0.25 * power, 900); },
    pass() { tone(190, 0.06, 'sine', 0.3, 0, 90); },
    click() { tone(660, 0.05, 'square', 0.12); },
    bounce() { tone(110, 0.05, 'sine', 0.18, 0, 70); },
    whistle(long = false) {
      tone(2350, long ? 0.55 : 0.22, 'square', 0.14);
      tone(2380, long ? 0.55 : 0.22, 'square', 0.1);
      if (long) { tone(2350, 0.5, 'square', 0.14, 0.65); tone(2380, 0.5, 'square', 0.1, 0.65); }
    },
    cheer() {
      noise(2.4, 0.5, 1100);
      tone(520, 0.4, 'sine', 0.06, 0, 760);
    },
    startCheerLoop() {
      const c = ensure();
      if (!c || muted || cheerNodes) return;
      const len = Math.floor(c.sampleRate * 1.2);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const filt = c.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 900; filt.Q.value = 0.5;
      const g = c.createGain(); g.gain.value = 0.05;
      src.connect(filt); filt.connect(g); g.connect(c.destination);
      src.start();
      cheerNodes = { src, g };
    },
    stopCheer() {
      if (!cheerNodes) return;
      try { cheerNodes.src.stop(); } catch { /* already stopped */ }
      cheerNodes = null;
    },
  };
}
