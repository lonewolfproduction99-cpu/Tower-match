import models from '../art/models.json';
import { W, H, FONT, text, button, panel } from './layout.js';

// Everything players see is human-made; CC-BY works must be credited in game.
const USED = ['grimhound', 'turtle', 'insectoid', 'wrecker', 'scourger', 'autocannon', 'emitter', 'flamedrone', 'dish', 'shieldgen', 'supportdrone', 'apartment', 'skyline', 'ruins'];

export const CREDIT_LINES = [
  '3D MODELS (Sketchfab, CC BY 4.0, rendered for this game)',
  ...USED.map((k) => `"${models.sources[k].title}" by ${models.sources[k].author}`),
  '',
  'ICONS (game-icons.net, CC BY 3.0): Lorc, Delapouite',
  'SPRITES & EFFECTS: Kenney.nl (CC0)',
  'FONTS (SIL OFL): Russo One by Jovanny Lemonad;',
  'Black Ops One by James Grieshaber',
  '',
  'No generative AI was used for any art in this game.',
];

export function showCredits(scene) {
  const box = scene.add.container(0, 0).setDepth(100);
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.8).setOrigin(0).setInteractive();
  const h = Math.min(H - 80, 1060);
  box.add([shade, panel(scene, W / 2, H / 2, W - 40, h)]);
  box.add(text(scene, W / 2, H / 2 - h / 2 + 46, 'CREDITS', 40, '#fdba74'));
  const body = scene.add.text(W / 2, H / 2 - h / 2 + 96, CREDIT_LINES.join('\n'), {
    fontFamily: FONT, fontSize: '19px', color: '#d1d5db', align: 'center', lineSpacing: 9, wordWrap: { width: W - 90 },
  }).setOrigin(0.5, 0);
  box.add(body);
  const close = button(scene, W / 2, H / 2 + h / 2 - 66, 300, 84, 'CLOSE', () => box.destroy(), 'grey');
  close.setData('tag', 'credits_close');
  box.add(close);
  return box;
}
