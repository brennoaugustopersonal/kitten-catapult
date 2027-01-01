import '@babylonjs/loaders/glTF';
import { KittenCatapultGame } from './game.js';

const canvas = document.getElementById('renderCanvas');
const game = new KittenCatapultGame(canvas);

game.start().catch((error) => {
  console.error(error);
  const loadingText = document.getElementById('loadingText');
  if (loadingText) loadingText.textContent = 'Erro ao carregar o jogo. Veja o console.';
});

window.kittenGame = game;
