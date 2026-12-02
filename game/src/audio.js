// All sound is synthesised with WebAudio — no audio files, no network.
// The engine is a sawtooth whose pitch follows speed, the skid is filtered
// noise, and the countdown, checkpoint and finish cues are short beeps.
// Nothing is created until the first user gesture, so a quiet page load
// stays quiet and the screenshot scenes stay silent.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;

  function ensure() {
    if (context) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
    } catch {
      return false;
    }
    engineOsc = context.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(context.destination);
    engineOsc.start();

    const length = context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    skidSource = context.createBufferSource();
    skidSource.buffer = buffer;
    skidSource.loop = true;
    const skidFilter = context.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 700;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(context.destination);
    skidSource.start();
    return true;
  }

  function beep(frequency, seconds, when = 0, volume = 0.12) {
    if (!ensure()) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    osc.type = 'square';
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    /** Call on any user gesture: unlocks the context. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Engine hum follows the player's speed (0 to 1) and drift state. */
    engine(speed01, drifting) {
      if (!context || !engineGain) return;
      const now = context.currentTime;
      engineOsc.frequency.setTargetAtTime(55 + speed01 * 165, now, 0.08);
      engineGain.gain.setTargetAtTime(drifting ? 0.05 : 0.028 + speed01 * 0.035, now, 0.1);
      if (skidGain) skidGain.gain.setTargetAtTime(drifting && speed01 > 0.25 ? 0.06 : 0, now, 0.05);
    },
    engineOff() {
      if (!context || !engineGain) return;
      const now = context.currentTime;
      engineGain.gain.setTargetAtTime(0, now, 0.1);
      if (skidGain) skidGain.gain.setTargetAtTime(0, now, 0.05);
    },
    countBeep(final) {
      beep(final ? 880 : 440, final ? 0.35 : 0.16);
    },
    lapBeep() {
      beep(660, 0.12);
      beep(990, 0.18, 0.12);
    },
    finishFanfare() {
      [523, 659, 784, 1047].forEach((freq, i) => beep(freq, 0.22, i * 0.14, 0.14));
    },
  };
}
