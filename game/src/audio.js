// Sound, synthesised live with WebAudio: an engine hum that follows the
// speed, a skid hiss, countdown beeps and a lap chime. No audio files.
// The context is created on the first user gesture, so it never blocks
// a screenshot run; every call is safe before that.
let ctx = null;
let engineOsc = null;
let engineGain = null;
let skidGain = null;
let muted = false;

/** Start the audio engine. Call from a click or key press. */
export function initAudio() {
  if (ctx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    const skid = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    skid.buffer = buffer;
    skid.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skid.connect(skidFilter).connect(skidGain).connect(ctx.destination);
    skid.start();
  } catch {
    ctx = null;
  }
}

/** Engine note and skid level for this frame, from the player car. */
export function updateAudio(speedKmh, drifting, racing) {
  if (!ctx || muted) {
    if (engineGain) engineGain.gain.value = 0;
    if (skidGain) skidGain.gain.value = 0;
    return;
  }
  const rpm = 50 + (speedKmh / 250) * 140;
  engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.05);
  engineGain.gain.setTargetAtTime(racing ? 0.05 : 0, ctx.currentTime, 0.1);
  skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, ctx.currentTime, 0.05);
}

/** A short beep at `freq` Hz for `seconds`. */
export function beep(freq, seconds, when = 0) {
  if (!ctx || muted) return;
  try {
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

/** The countdown: two low beeps, then a high green-light beep. */
export function countdownBeeps() {
  beep(440, 0.12, 0);
  beep(440, 0.12, 1);
  beep(440, 0.12, 2);
  beep(880, 0.3, 3);
}

/** A two-note chime when a lap is completed. */
export function lapChime() {
  beep(660, 0.12, 0);
  beep(990, 0.2, 0.12);
}

/** Mute or unmute everything. Returns the new state. */
export function toggleMute() {
  muted = !muted;
  return muted;
}
