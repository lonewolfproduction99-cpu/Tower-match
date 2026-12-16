// Logical portrait resolution: 720 wide, 1280 tall or taller on long phones
// (set once at start by configure). Phaser scales it to fit the screen.
export const W = 720;
export const CELL = 94;
export const BOARD_X = Math.round((W - CELL * 7) / 2);
export let H = 1280;
export let BOARD_Y = 606; // board is pinned to the bottom
export let BATTLE_H = 560; // battle view gets everything above it

export const BAR = { top: 70, bottom: 530, w: 22, leftX: 12, rightX: W - 12 - 22 };
export const TOWER = { x: 190, groundY: 500 };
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

export const FONT = '"Lilita One", Arial, sans-serif';
export const INK = '#353541'; // the art's outline colour
export const INK_HEX = 0x353541;

export const hex = (s) => parseInt(s.replace('#', ''), 16);

// Cartoon text: Lilita One with the art's dark outline.
export function text(scene, x, y, str, size = 24, color = '#ffffff', opts = {}) {
  return scene.add
    .text(x, y, str, {
      fontFamily: FONT, fontSize: `${size}px`, color, align: 'center',
      stroke: INK, strokeThickness: Math.max(3, Math.round(size / 5)), ...opts,
    })
    .setOrigin(0.5);
}

export function tweenP(scene, cfg) {
  return new Promise((resolve) => scene.tweens.add({ ...cfg, onComplete: () => resolve() }));
}

export const wait = (scene, ms) => new Promise((r) => scene.time.delayedCall(ms, r));

// A 9-slice panel from the UI pack.
export function panel(scene, x, y, w, h, key = 'panel', tint) {
  const p = scene.add.nineslice(x, y, key, null, w, h, 24, 24, 24, 24);
  if (tint !== undefined) p.setTint(tint);
  return p;
}

// A chunky button from the UI pack. color: blue | green | red | yellow | grey.
export function button(scene, x, y, w, h, label, onTap, color = 'blue') {
  const c = scene.add.container(x, y);
  const bg = scene.add.nineslice(0, 0, `btn_${color}`, null, w, h, 28, 28, 28, 36);
  const t = text(scene, 0, -4, label, Math.round(h * 0.38));
  c.add([bg, t]);
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c.enabled = true;
  c.setEnabled = (on) => {
    c.enabled = on;
    bg.setTexture(on ? `btn_${color}` : 'btn_grey');
    t.setAlpha(on ? 1 : 0.6);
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
