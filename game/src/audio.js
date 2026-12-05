// Sound for STARFALL CARTOGRAPHER — all WebAudio, no audio files.
// One tiny job: a gentle ambient pad that drifts through chords, plus short synth
// effects for thrust, scanning, mining, trading and discoveries. Nothing is loaded
// over the network; every sound is synthesized in this file.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    musicGain: null,
    muted: false,
    musicTimer: 0,
    chordIndex: 0,
    started: false,
  };

  function ensure() {
    if (audio.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    audio.ctx = new AC();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(audio.ctx.destination);
    audio.musicGain = audio.ctx.createGain();
    audio.musicGain.gain.value = 0.16;
    audio.musicGain.connect(audio.master);
    return true;
  }

  // Slow, warm pad chords: Am9 -> Fmaj7 -> Cmaj7 -> G6, one chord every 6 seconds.
  const CHORDS = [
    [110.0, 164.81, 196.0, 246.94],
    [87.31, 130.81, 174.61, 220.0],
    [130.81, 164.81, 196.0, 246.94],
    [98.0, 146.83, 196.0, 246.94],
  ];

  function playChord(freqs) {
    if (!audio.ctx || audio.muted) return;
    const now = audio.ctx.currentTime;
    for (const f of freqs) {
      const osc = audio.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const detune = audio.ctx.createOscillator();
      detune.type = 'triangle';
      detune.frequency.value = f * 1.003;
      const g = audio.ctx.createGain();
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.5, now + 2.2);
      g.gain.linearRampToValueAtTime(0.0001, now + 6.4);
      osc.connect(g);
      detune.connect(g);
      g.connect(audio.musicGain);
      osc.start(now);
      detune.start(now);
      osc.stop(now + 6.5);
      detune.stop(now + 6.5);
    }
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (!audio.ctx || audio.muted) return;
    const now = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    const g = audio.ctx.createGain();
    g.gain.setValueAtTime(vol || 0.2, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(audio.master);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  function noiseBurst(dur, vol, filterFreq) {
    if (!audio.ctx || audio.muted) return;
    const now = audio.ctx.currentTime;
    const len = Math.floor(audio.ctx.sampleRate * dur);
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    const g = audio.ctx.createGain();
    g.gain.value = vol || 0.15;
    src.connect(filter);
    filter.connect(g);
    g.connect(audio.master);
    src.start(now);
  }

  audio.start = function start() {
    if (!ensure()) return;
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    if (audio.started) return;
    audio.started = true;
    playChord(CHORDS[0]);
    audio.musicTimer = window.setInterval(() => {
      if (audio.muted) return;
      audio.chordIndex = (audio.chordIndex + 1) % CHORDS.length;
      playChord(CHORDS[audio.chordIndex]);
    }, 6000);
  };

  audio.toggleMute = function toggleMute() {
    audio.muted = !audio.muted;
    if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
    return audio.muted;
  };

  audio.thrust = function thrust() { noiseBurst(0.12, 0.05, 700); };
  audio.scanPing = function scanPing() { blip(880, 0.5, 'sine', 0.18, 1320); };
  audio.scanDone = function scanDone() { blip(660, 0.25, 'sine', 0.2); window.setTimeout(() => blip(990, 0.35, 'sine', 0.2), 140); };
  audio.mineClink = function mineClink() { noiseBurst(0.08, 0.2, 2600); blip(320, 0.12, 'square', 0.08, 180); };
  audio.trade = function trade() { blip(523, 0.15, 'sine', 0.2); window.setTimeout(() => blip(784, 0.3, 'sine', 0.2), 120); };
  audio.discovery = function discovery() {
    blip(392, 0.3, 'sine', 0.2);
    window.setTimeout(() => blip(523, 0.3, 'sine', 0.2), 160);
    window.setTimeout(() => blip(659, 0.5, 'sine', 0.2), 320);
  };
  audio.jump = function jump() { blip(220, 0.7, 'sawtooth', 0.1, 880); noiseBurst(0.5, 0.08, 900); };
  audio.warning = function warning() { blip(180, 0.3, 'square', 0.12, 140); };
  audio.alien = function alien() { blip(440, 0.9, 'sine', 0.15, 415); window.setTimeout(() => blip(466, 0.9, 'sine', 0.15, 494), 300); };
  audio.click = function click() { blip(700, 0.06, 'sine', 0.12); };

  return audio;
}
