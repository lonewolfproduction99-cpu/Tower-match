// Logical portrait resolution: 720 wide, 1280 tall or taller on long phones
// (set once at start by configure). Phaser scales it to fit the screen.
export const W = 720;
export const CELL = 94;
export const BOARD_X = Math.round((W - CELL * 7) / 2);
export let H = 1280;
export let BOARD_Y = 606; // board is pinned to the bottom
export let BATTLE_H = 560; // battle view gets everything above it

export const BAR = { top: 70, bottom: 530, w: 22, leftX: 12, rightX: W - 12 - 22 };
export const TOWER = { x: 182, groundY: 500 };
export const ENEMY = { x: 520, groundY: 500 };

export function configure(screenW, screenH) {
  const ratio = screenH / Math.max(1, screenW);
  H = Math.max(1280, Math.min(1600, Math.round(W * ratio)));
  BOARD_Y = H - CELL * 7 - 16;
  BATTLE_H = BOARD_Y - 46;
  BAR.bottom = BATTLE_H - 30;
  TOWER.groundY = ENEMY.groundY = BATTLE_H - 60;
  return H;
}

export const FONT = '"Russo One", Arial, sans-serif';
export const TITLE_FONT = '"Black Ops One", "Russo One", Arial, sans-serif';
export const INK = '#07090d'; // text outline
export const INK_HEX = 0x07090d;
export const STEEL = 0x161b24; // panel fill
export const STEEL_EDGE = 0x3a4252;

export const hex = (s) => parseInt(s.replace('#', ''), 16);

// Text with a dark outline. Sizes of 34 and up use the stencil title font.
export function text(scene, x, y, str, size = 24, color = '#ffffff', opts = {}) {
  return scene.add
    .text(x, y, str, {
      fontFamily: size >= 34 ? TITLE_FONT : FONT, fontSize: `${size}px`, color, align: 'center',
      stroke: INK, strokeThickness: Math.max(3, Math.round(size / 6)), ...opts,
    })
    .setOrigin(0.5);
}

export function tweenP(scene, cfg) {
  return new Promise((resolve) => scene.tweens.add({ ...cfg, onComplete: () => resolve() }));
}

export const wait = (scene, ms) => new Promise((r) => scene.time.delayedCall(ms, r));

// A dark steel panel (drawn, no texture). edge: outline colour.
export function panel(scene, x, y, w, h, edge = STEEL_EDGE, alpha = 0.94) {
  return scene.add.rectangle(x, y, w, h, STEEL, alpha).setStrokeStyle(3, edge);
}

const BTN = { blue: 0x0369a1, green: 0x3f6212, red: 0x991b1b, yellow: 0xa16207, grey: 0x374151 };
const BTN_EDGE = { blue: 0x38bdf8, green: 0xa3e635, red: 0xf87171, yellow: 0xfacc15, grey: 0x6b7280 };

// A chunky military button. color: blue | green | red | yellow | grey.
export function button(scene, x, y, w, h, label, onTap, color = 'green') {
  const c = scene.add.container(x, y);
  const shade = scene.add.rectangle(0, 6, w, h, 0x000000, 0.55);
  const bg = scene.add.rectangle(0, 0, w, h, BTN[color]).setStrokeStyle(4, BTN_EDGE[color]);
  const stripe = scene.add.rectangle(0, -h / 2 + 7, w - 12, 6, 0xffffff, 0.12);
  const t = text(scene, 0, 0, label, Math.round(h * 0.36));
  c.add([shade, bg, stripe, t]);
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c.enabled = true;
  c.setEnabled = (on) => {
    c.enabled = on;
    const k = on ? color : 'grey';
    bg.setFillStyle(BTN[k]).setStrokeStyle(4, BTN_EDGE[k]);
    t.setAlpha(on ? 1 : 0.55);
  };
  c.on('pointerdown', () => c.enabled && scene.tweens.add({ targets: c, scale: 0.94, duration: 60 }));
  c.on('pointerout', () => c.setScale(1));
  c.on('pointerup', () => {
    c.setScale(1);
    if (!c.enabled) return;
    onTap();
  });
  return c;
}
