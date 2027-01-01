import { CATS } from './config.js';

export class GameUI {
  constructor() {
    this.el = Object.fromEntries([
      'loading', 'loadingBar', 'loadingText', 'hud', 'menu', 'playButton', 'howButton', 'howPanel',
      'score', 'mice', 'kittens', 'powerLabel', 'chromaFill', 'chromaText', 'catPicker', 'crosshair',
      'powerButton', 'restartButton', 'message', 'endPanel', 'endTitle', 'endText', 'againButton', 'fps'
    ].map((id) => [id, document.getElementById(id)]));
    this.onPlay = () => {};
    this.onRestart = () => {};
    this.onPower = () => {};
    this.onSelectCat = () => {};
    this.el.playButton.addEventListener('click', () => this.onPlay());
    this.el.restartButton.addEventListener('click', () => this.onRestart());
    this.el.againButton.addEventListener('click', () => this.onRestart());
    this.el.powerButton.addEventListener('click', () => this.onPower());
    this.el.howButton.addEventListener('click', () => this.el.howPanel.classList.toggle('open'));
    this.buildCatPicker();
  }

  buildCatPicker() {
    this.el.catPicker.innerHTML = '';
    for (const cat of CATS) {
      const button = document.createElement('button');
      button.className = 'cat-choice';
      button.dataset.cat = cat.id;
      button.innerHTML = `<span class="cat-dot" style="--cat:${cat.color};--accent:${cat.accent}"></span><b>${cat.name}</b><small>${cat.label}</small>`;
      button.addEventListener('click', () => this.onSelectCat(cat.id));
      this.el.catPicker.appendChild(button);
    }
  }

  loading(progress, label) {
    this.el.loadingBar.style.transform = `scaleX(${Math.max(0.03, progress)})`;
    this.el.loadingText.textContent = label;
    if (progress >= 1) {
      this.el.loading.classList.add('hidden');
      this.el.menu.classList.add('open');
    }
  }

  startGame() {
    this.el.menu.classList.remove('open');
    this.el.endPanel.classList.remove('open');
    this.el.hud.classList.add('visible');
  }

  update({ score, miceLeft, kittensLeft, power, chroma, mega, selectedCat, fps }) {
    this.el.score.textContent = String(score);
    this.el.mice.textContent = String(miceLeft);
    this.el.kittens.textContent = String(kittensLeft);
    this.el.powerLabel.textContent = mega ? `MEGA ${power}` : power;
    this.el.chromaFill.style.transform = `scaleX(${Math.min(1, chroma / 100)})`;
    this.el.chromaText.textContent = `${Math.floor(chroma)}%`;
    this.el.powerButton.dataset.power = power;
    this.el.fps.textContent = fps ? `${Math.round(fps)} FPS` : '';
    for (const button of this.el.catPicker.querySelectorAll('.cat-choice')) {
      button.classList.toggle('selected', button.dataset.cat === selectedCat);
    }
  }

  setKittensAvailable(ids) {
    for (const button of this.el.catPicker.querySelectorAll('.cat-choice')) {
      button.disabled = !ids.includes(button.dataset.cat);
    }
  }

  aiming(active) {
    this.el.crosshair.classList.toggle('visible', active);
    document.body.classList.toggle('aiming', active);
  }

  powerAvailable(active, mega = false) {
    this.el.powerButton.classList.toggle('visible', active);
    this.el.powerButton.classList.toggle('mega', mega);
    this.el.powerButton.textContent = mega ? 'MEGA PODER' : 'USAR PODER';
  }

  message(text, ms = 1600) {
    this.el.message.textContent = text;
    this.el.message.classList.add('visible');
    clearTimeout(this.messageTimer);
    this.messageTimer = setTimeout(() => this.el.message.classList.remove('visible'), ms);
  }

  end(won, text) {
    this.el.endTitle.textContent = won ? 'Chroma Yarn recuperado!' : 'Os ratos escaparam…';
    this.el.endText.textContent = text;
    this.el.endPanel.classList.add('open');
  }
}
