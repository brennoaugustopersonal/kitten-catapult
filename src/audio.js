export class GameAudio {
  constructor() {
    this.context = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) this.context = new AudioContext();
    }
    if (this.context?.state === 'suspended') this.context.resume();
  }

  tone(freq = 440, duration = 0.1, type = 'sine', gain = 0.04, slide = 0) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const amp = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + duration);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp).connect(this.context.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noise(duration = 0.16, gain = 0.04, lowpass = 1200) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const amp = this.context.createGain();
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(this.context.destination);
    source.start(now);
  }

  launch() { this.tone(180, 0.18, 'triangle', 0.05, 240); this.noise(0.12, 0.025, 900); }
  meow(mega = false) { this.tone(mega ? 420 : 520, 0.2, 'sine', 0.05, mega ? 420 : 260); this.tone(mega ? 210 : 260, 0.24, 'triangle', 0.025, 180); }
  turbo() { this.noise(0.24, 0.045, 2400); this.tone(260, 0.18, 'sawtooth', 0.025, 380); }
  explosion() { this.noise(0.35, 0.09, 700); this.tone(85, 0.22, 'triangle', 0.05, -30); }
  impact(strength = 1) { this.noise(Math.min(0.24, 0.08 + strength * 0.03), Math.min(0.07, 0.025 + strength * 0.012), 900); }
  pickup() { this.tone(760, 0.08, 'sine', 0.035, 300); this.tone(1140, 0.12, 'sine', 0.025, 220); }
  defeatMouse() { this.tone(700, 0.08, 'square', 0.018, -350); }
  win() { [420, 530, 660, 840].forEach((f, i) => setTimeout(() => this.tone(f, 0.18, 'sine', 0.04), i * 90)); }
  lose() { [330, 250, 180].forEach((f, i) => setTimeout(() => this.tone(f, 0.18, 'triangle', 0.035), i * 120)); }
}
