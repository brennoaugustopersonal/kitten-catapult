import { POWER_NAMES } from '../gameplay/kittenPowers';
import type { Outpost } from '../gameplay/outposts';
import type { KittenId } from '../gameplay/types';

type HudActions = {
  focus(index: number): void;
  select(id: KittenId): void;
  action(): void;
  togglePov(): boolean;
  toggleMusic(): boolean;
  toggleSfx(): boolean;
  reset(): void;
  resetTutorial(): void;
};

const OUTPOST_ICONS = ['▧', '◇', '❄', '♛'];

export function createHud(root: HTMLElement, status: HTMLElement) {
  const points = root.querySelector<HTMLElement>('#hud-score')!;
  const yarn = root.querySelector<HTMLElement>('#hud-yarn')!;
  const totals = root.querySelector<HTMLElement>('#hud-totals')!;
  const controls = root.querySelector<HTMLElement>('#camp-controls')!;
  const settings = root.querySelector<HTMLElement>('#view-controls')!;
  const outposts = root.querySelector<HTMLElement>('#outpost-buttons')!;
  const kitten = root.querySelector<HTMLElement>('#kitten-selection')!;
  const kittenTemplate = root.querySelector<HTMLTemplateElement>('#kitten-chip')!;
  const launch = root.querySelector<HTMLButtonElement>('#launch-button')!;
  const chroma = root.querySelector<HTMLElement>('#chroma')!;
  const meter = root.querySelector<HTMLElement>('#chroma-value')!;
  const tip = root.querySelector<HTMLElement>('#camp-help')!;
  const celebration = root.querySelector<HTMLElement>('#celebration')!;
  const progress = root.querySelector<HTMLButtonElement>('#progress-button')!;
  const anchorRing = root.querySelector<HTMLElement>('#touch-anchor')!;
  const touchHint = window.matchMedia('(any-pointer: coarse)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const buttons: HTMLButtonElement[] = [], counts: HTMLElement[] = [], kittenChips: HTMLButtonElement[] = [];
  const pops = new WeakMap<HTMLElement, Animation>();
  let celebrationTimer = 0;
  let nextPost: number | undefined;
  let phase: 'ready' | 'aim' | 'flying' = 'ready';
  let campaignWon = false;
  let charged = false;
  let lastScore = 0;

  function pop(element: HTMLElement, stretch: number) {
    if (reducedMotion.matches) return;
    pops.get(element)?.cancel();
    pops.set(element, element.animate([
      { transform: 'scale(.94, .90)' },
      { transform: `scale(${1 + stretch}, ${1 + stretch * .7})`, offset: .48 },
      { transform: 'scale(.98)', offset: .76 },
      { transform: 'scale(1)' },
    ], { duration: 290, easing: 'ease-out' }));
  }

  return {
    setStatus(message: string) { status.textContent = message; },
    totals(score: number, collectibles: number) {
      points.textContent = score.toLocaleString('pt-BR');
      yarn.textContent = String(collectibles);
      if (score > lastScore) pop(totals, .07);
      lastScore = score;
    },
    bind(spots: readonly Outpost[], kittens: readonly { id: KittenId; name: string }[], remaining: number[], actions: HudActions) {
      for (const [index, spot] of spots.entries()) {
        const button = document.createElement('button');
        const icon = document.createElement('span');
        const count = document.createElement('small');
        button.type = 'button';
        icon.className = 'outpost-icon';
        icon.textContent = OUTPOST_ICONS[index];
        icon.setAttribute('aria-hidden', 'true');
        button.title = spot.name;
        count.textContent = String(remaining[index]);
        button.setAttribute('aria-label', `${spot.name}: ${remaining[index]} ratos`);
        button.append(icon, spot.shortName, count);
        button.setAttribute('aria-pressed', String(index === 0));
        button.addEventListener('click', () => actions.focus(index));
        outposts.append(button);
        buttons.push(button);
        counts.push(count);
      }
      for (const [index, { id, name }] of kittens.entries()) {
        const chip = kittenTemplate.content.querySelector('button')!.cloneNode(true) as HTMLButtonElement;
        chip.dataset.kitten = id;
        chip.setAttribute('aria-pressed', String(index === 0));
        chip.setAttribute('aria-keyshortcuts', String(index + 1));
        chip.querySelector('kbd')!.textContent = String(index + 1);
        chip.querySelector('strong')!.textContent = name;
        chip.querySelector('small')!.textContent = id === 'shadow' ? 'Explosão de Lã' : POWER_NAMES[id];
        chip.addEventListener('click', () => {
          for (const entry of kittenChips) entry.setAttribute('aria-pressed', String(entry === chip));
          actions.select(id);
        });
        kitten.append(chip);
        kittenChips.push(chip);
      }
      launch.addEventListener('click', actions.action);
      progress.addEventListener('click', () => {
        if (campaignWon) actions.reset();
        else if (nextPost !== undefined && phase !== 'aim') actions.focus(nextPost);
      });
      const pov = root.querySelector<HTMLButtonElement>('#pov-button')!;
      pov.addEventListener('click', () => {
        const enabled = actions.togglePov();
        pov.setAttribute('aria-pressed', String(enabled));
        pov.title = enabled ? 'Câmera POV' : 'Câmera Livre';
        pov.setAttribute('aria-label', pov.title);
      });
      for (const [selector, label, toggle] of [
        ['#music-button', 'música', actions.toggleMusic], ['#mute-button', 'efeitos', actions.toggleSfx],
      ] as const) {
        const button = root.querySelector<HTMLButtonElement>(selector)!;
        button.addEventListener('click', () => {
          const muted = toggle();
          button.setAttribute('aria-pressed', String(muted));
          button.title = `${muted ? 'Ativar' : 'Silenciar'} ${label}`;
          button.setAttribute('aria-label', button.title);
        });
      }
      root.querySelector('#reset-button')!.addEventListener('click', actions.reset);
      root.querySelector('#tutorial-button')!.addEventListener('click', actions.resetTutorial);
      root.addEventListener('click', (event) => {
        const button = (event.target as Element).closest('button');
        if (button) pop(button, .08);
      });
      controls.hidden = totals.hidden = settings.hidden = outposts.hidden = false;
      if (touchHint.matches) tip.textContent = 'Puxe na parte de baixo para mirar';
      status.classList.add('sr-only');
    },
    selectShortcut(index: number) { kittenChips[index]?.click(); },
    keyboardAim() { tip.textContent = 'Espaço para lançar'; },
    touchPull(anchor?: { x: number; y: number; pull: number }) {
      anchorRing.hidden = !anchor;
      if (!anchor) return;
      anchorRing.style.left = `${anchor.x}px`;
      anchorRing.style.top = `${anchor.y}px`;
      anchorRing.style.setProperty('--pull', `${Math.round(anchor.pull * 100)}%`);
    },
    remaining(index: number, count: number) {
      counts[index].textContent = count === 0 ? '✓' : String(count);
      buttons[index].classList.toggle('cleared', count === 0);
      const name = buttons[index].title;
      buttons[index].setAttribute('aria-label', `${name}: ${count === 0 ? 'posto limpo' : count === 1 ? '1 rato' : `${count} ratos`}`);
    },
    charge(value: boolean) {
      const justCharged = value && !charged;
      charged = value;
      meter.textContent = charged ? '100%' : '0%';
      chroma.setAttribute('aria-valuenow', charged ? '100' : '0');
      chroma.classList.toggle('charged', charged);
      launch.textContent = charged ? 'MEGA!' : 'Ativar poder!';
      launch.classList.toggle('charged', charged);
      if (justCharged) pop(chroma, .065);
    },
    focus(index: number) {
      for (const [i, entry] of buttons.entries()) entry.setAttribute('aria-pressed', String(i === index));
    },
    progress(message: string, next: number | undefined, all: boolean) {
      window.clearTimeout(celebrationTimer);
      nextPost = next;
      campaignWon = all;
      for (const [i, button] of buttons.entries()) button.classList.toggle('next-post', i === next);
      progress.textContent = all ? 'Jogar novamente' : next !== undefined ? `Próximo posto: ${buttons[next].title} →` : '';
      progress.hidden = !all && (next === undefined || phase === 'aim');
      celebration.textContent = message;
      celebration.hidden = !message;
      if (message && !all && next === undefined) celebrationTimer = window.setTimeout(() => { celebration.hidden = true; }, 2350);
    },
    showPower(id: KittenId, mega: boolean) {
      tip.textContent = `${mega ? 'MEGA · ' : ''}${id === 'shadow' ? 'Explosão de Lã' : POWER_NAMES[id]}!`;
      launch.hidden = true;
    },
    impact() {
      if (!launch.hidden) tip.textContent = 'Impacto!';
      launch.hidden = true;
    },
    offerReplay() { tip.textContent = touchHint.matches ? 'Toque para preparar o próximo' : 'Clique ou pressione espaço para continuar'; },
    phase(next: typeof phase) {
      phase = next;
      progress.hidden = !campaignWon && (nextPost === undefined || phase === 'aim');
      launch.hidden = phase !== 'flying';
      launch.textContent = charged ? 'MEGA!' : 'Ativar poder!';
      for (const chip of kittenChips) chip.disabled = phase !== 'ready';
      for (const button of buttons) button.disabled = phase !== 'ready';
      tip.textContent = phase === 'aim' ? 'Solte para lançar'
        : phase === 'flying' ? 'Toque no ar para ativar'
          : touchHint.matches ? 'Puxe na parte de baixo para mirar' : 'Puxe para mirar em POV';
    },
  };
}
