const KEY = 'kitten3d_tutorial_v1';
const LESSONS = ['pull', 'power', 'chroma', 'next_outpost'] as const;
type Lesson = typeof LESSONS[number];
type Phase = 'ready' | 'aim' | 'flying';

function blank() {
  return { pull: false, power: false, chroma: false, next_outpost: false };
}

function restore() {
  const learned = blank();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<typeof learned> | null;
    for (const lesson of LESSONS) learned[lesson] = saved?.[lesson] === true;
  } catch {
    return learned;
  }
  return learned;
}

export function createTutorial(root: HTMLElement) {
  const pull = root.querySelector<HTMLElement>('#pull-guide')!;
  const pullText = root.querySelector<HTMLElement>('#pull-guide-text')!;
  const power = root.querySelector<HTMLButtonElement>('#launch-button')!;
  const powerHint = root.querySelector<HTMLElement>('#power-guide')!;
  const chroma = root.querySelector<HTMLElement>('#chroma')!;
  const chromaHint = root.querySelector<HTMLElement>('#chroma-guide')!;
  const touch = window.matchMedia('(any-pointer: coarse)');
  let learned = restore();
  let phase: Phase = 'ready';
  let started = false, finishedShot = learned.pull, powerAvailable = false, collected = false;

  function setCopy() {
    pullText.textContent = touch.matches ? 'Puxe aqui' : 'Arraste ou WASD';
    powerHint.textContent = touch.matches ? 'Toque no ar!' : 'Clique ou Espaço!';
  }
  setCopy();
  touch.addEventListener('change', setCopy);

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(learned)); } catch { /* In-memory guides still work. */ }
  }

  function learn(lesson: Lesson) {
    if (learned[lesson]) return;
    learned[lesson] = true;
    save();
  }

  function render() {
    pull.classList.toggle('guide-visible', started && phase === 'ready' && !learned.pull);
    const showPower = started && powerAvailable && !learned.power;
    power.classList.toggle('guide-halo', showPower);
    powerHint.hidden = !showPower;
    if (showPower) power.setAttribute('aria-describedby', powerHint.id);
    else power.removeAttribute('aria-describedby');
    const showChroma = started && phase === 'ready' && finishedShot && !collected && !learned.chroma;
    chroma.classList.toggle('guide-halo', showChroma);
    chromaHint.hidden = !showChroma;
    if (showChroma) chroma.setAttribute('aria-describedby', chromaHint.id);
    else chroma.removeAttribute('aria-describedby');
  }

  return {
    start() {
      started = true;
      render();
    },
    phase(next: Phase) {
      if (next === 'flying') learn('pull');
      if (phase === 'flying' && next === 'ready') finishedShot = true;
      phase = next;
      powerAvailable = next === 'flying';
      render();
    },
    power() {
      learn('power');
      powerAvailable = false;
      render();
    },
    impact() {
      powerAvailable = false;
      render();
    },
    yarn() {
      collected = true;
      learn('chroma');
      render();
    },
    advance() { learn('next_outpost'); },
    reset() {
      learned = blank();
      collected = false;
      save();
      render();
    },
  };
}
