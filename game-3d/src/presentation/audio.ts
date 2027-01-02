import type { WorldFeedback } from '../gameplay/worldBuilder';
import type { KittenId } from '../gameplay/types';

type Cue = Parameters<WorldFeedback>[0] | KittenId | 'stretch' | 'snap' | 'launch' | 'victory';

const SLICES = {
  woodM: [0.333, 0.330], woodH: [0.732, 0.310], glassL: [1.113, 0.231], glassM: [1.413, 0.540],
  glassH: [2.024, 0.238], metal: [2.332, 0.269], plank: [2.856, 0.779],
  pluck: [4.342, 0.100], pizzi: [4.512, 0.797], winj: [5.379, 0.933],
  meow: [6.736, 0.511], squeak: [7.317, 0.550], boom: [7.937, 1.250], coins: [9.257, 0.338],
} as const;
type Voice = [keyof typeof SLICES, volume: number, rate: number, delay?: number];
const CUES: Record<Cue, Voice[]> = {
  stretch: [['plank', 0.31, 1.18]],
  snap: [['pluck', 0.78, 0.96], ['woodH', 0.32, 1.42]],
  launch: [['meow', 0.5, 1.17, 0.065]],
  ginger: [['meow', 0.82, 0.92], ['pizzi', 0.35, 0.82, 0.1]],
  snowy: [['pluck', 0.67, 1.47], ['pizzi', 0.66, 1.66, 0.05]],
  shadow: [['boom', 0.74, 0.82]],
  wood: [['woodM', 0.56, 1.02]],
  stone: [['woodH', 0.55, 0.73], ['metal', 0.30, 0.78]],
  glass: [['glassM', 0.52, 1.05]],
  ice: [['glassL', 0.55, 0.84], ['glassH', 0.28, 0.93, 0.035]],
  barrel: [['boom', 0.64, 1.07]],
  mouse: [['squeak', 0.64, 1.13]],
  wave: [['pizzi', 0.47, 0.67]],
  yarn: [['coins', 0.65, 1.05]],
  victory: [['winj', 0.69, 1]],
};

const MOODS = ['bgm', 'adventure', 'boss'] as const;

function fetchTrack(name: typeof MOODS[number] | 'sfx') {
  return fetch(`${import.meta.env.BASE_URL}assets/audio/${name}.mp3`)
    .then((response) => response.ok ? response.arrayBuffer() : undefined)
    .catch(() => undefined);
}

export function createAudio() {
  const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const context = Audio ? new Audio() : undefined;
  const sfx = context?.createGain();
  const music = context?.createGain();
  const musicLevel = context?.createGain();
  const tracks = MOODS.map(() => ({ buffer: undefined as AudioBuffer | undefined, gain: undefined as GainNode | undefined }));
  let effects: AudioBuffer | undefined;
  let mood = 0, musicMuted = false, sfxMuted = false, unlocked = false, priming = false, voices = 0;
  const lastPlayed: Partial<Record<Cue, number>> = {};
  const pending: { cue: Cue; mega: boolean; time: number }[] = [];
  const musicVolume = 0.19;
  if (context && sfx && music && musicLevel) {
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -12;
    sfx.gain.value = .72;
    musicLevel.gain.value = musicVolume;
    musicLevel.connect(music);
    music.connect(limiter);
    sfx.connect(limiter);
    limiter.connect(context.destination);
    const decode = async (name: typeof MOODS[number] | 'sfx') => {
      const bytes = await fetchTrack(name);
      return bytes && context.decodeAudioData(bytes);
    };
    void decode('sfx').then((buffer) => { effects = buffer; flush(); }).catch(() => {});
  }
  // Music is heavy (~735 KB): only fetch/decode after the first user gesture unlocks audio.
  function primeMusic() {
    if (!context) return;
    const decode = async (name: typeof MOODS[number]) => {
      const bytes = await fetchTrack(name);
      return bytes && context.decodeAudioData(bytes);
    };
    MOODS.forEach((name, index) => {
      void decode(name).then((buffer) => { tracks[index].buffer = buffer; mix(); }).catch(() => {});
    });
  }

  function play(cue: Cue, mega = false) {
    if (sfxMuted || !context || !sfx) return;
    if (!effects || context.state !== 'running' || !unlocked) {
      if (pending.length < 8) pending.push({ cue, mega, time: performance.now() });
      return;
    }
    const now = context.currentTime;
    if (now - (lastPlayed[cue] ?? -1) < 0.09) return;
    lastPlayed[cue] = now;
    if (musicLevel && (cue === 'victory' || cue === 'shadow' || mega)) {
      musicLevel.gain.cancelScheduledValues(now);
      musicLevel.gain.setTargetAtTime(musicVolume * 0.53, now, 0.055);
      musicLevel.gain.setTargetAtTime(musicVolume, now + 0.48, 0.24);
    }
    for (const [slice, volume, rate, delay = 0] of CUES[cue]) {
      if (voices >= 12) break;
      const [offset, length] = SLICES[slice];
      const source = context.createBufferSource();
      const gain = context.createGain();
      const start = now + delay;
      const pitch = rate * (mega ? 0.89 : 1);
      const end = start + length / pitch;
      source.buffer = effects;
      source.playbackRate.value = pitch;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.006);
      gain.gain.setValueAtTime(volume, end - 0.012);
      gain.gain.linearRampToValueAtTime(0, end);
      source.connect(gain);
      gain.connect(sfx);
      voices++;
      source.onended = () => { voices--; source.disconnect(); gain.disconnect(); };
      source.start(start, offset, length);
    }
  }

  function flush() {
    if (!effects || context?.state !== 'running' || !unlocked) return;
    const now = performance.now();
    for (const { cue, mega, time } of pending.splice(0)) {
      if (now - time < 450) play(cue, mega);
    }
  }

  function mix() {
    if (!context || !musicLevel || !unlocked || context.state !== 'running') return;
    const selected = tracks[mood];
    if (!selected.buffer) return;
    if (!selected.gain) {
      const loop = context.createBufferSource();
      selected.gain = context.createGain();
      selected.gain.gain.value = 0;
      loop.buffer = selected.buffer;
      loop.loop = true;
      loop.connect(selected.gain).connect(musicLevel);
      loop.start();
    }
    const now = context.currentTime;
    tracks.forEach(({ gain }, index) => {
      if (!gain) return;
      gain.gain.setTargetAtTime(index === mood ? 1 : 0, now, .26);
    });
  }

  let musicPrimed = false;
  function unlock(event: Event) {
    if (!event.isTrusted || !context || (unlocked && context.state === 'running')) return;
    if (navigator.userActivation?.hasBeenActive === false) return;
    if (!musicPrimed) {
      musicPrimed = true;
      primeMusic();
    }
    const resume = context.resume();
    if (!priming) {
      priming = true;
      const silence = context.createBufferSource();
      silence.buffer = context.createBuffer(1, 1, context.sampleRate);
      silence.connect(context.destination);
      silence.onended = () => { silence.disconnect(); priming = false; };
      silence.start();
    }
    void resume.then(() => {
      if (context.state !== 'running') return;
      unlocked = true;
      mix();
      flush();
    }).catch(() => {});
  }
  for (const type of ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click', 'keydown']) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }

  return {
    focus(index: number) {
      const next = index === 0 ? 0 : index === 3 ? 2 : 1;
      if (mood === next) return;
      mood = next;
      mix();
    },
    toggleMusic() {
      musicMuted = !musicMuted;
      if (music && context) music.gain.setTargetAtTime(musicMuted ? 0 : 1, context.currentTime, .045);
      return musicMuted;
    },
    toggleSfx() {
      sfxMuted = !sfxMuted;
      if (sfxMuted) pending.length = 0;
      if (sfx && context) sfx.gain.setTargetAtTime(sfxMuted ? 0 : .72, context.currentTime, .035);
      return sfxMuted;
    },
    play,
  };
}
