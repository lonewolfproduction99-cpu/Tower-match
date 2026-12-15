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

export const FONT = 'Arial, Helvetica, sans-serif';

export const hex = (s) => parseInt(s.replace('#', ''), 16);

export function text(scene, x, y, str, size = 24, color = '#e5e7eb', opts = {}) {
  return scene.add
    .text(x, y, str, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold', align: 'center', ...opts })
    .setOrigin(0.5);
}

export function tweenP(scene, cfg) {
  return new Promise((resolve) => scene.tweens.add({ ...cfg, onComplete: () => resolve() }));
}

export const wait = (scene, ms) => new Promise((r) => scene.time.delayedCall(ms, r));

// A simple rounded button. Returns the container; set .enabled to grey it out.
export function button(scene, x, y, w, h, label, onTap, color = 0x2563eb) {
  const c = scene.add.container(x, y);
  const bg = scene.add.graphics();
  const draw = (fill) => {
    bg.clear();
    bg.fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    bg.lineStyle(3, 0xffffff, 0.25).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
  };
  draw(color);
  const t = text(scene, 0, 0, label, 30);
  c.add([bg, t]);
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c.enabled = true;
  c.setEnabled = (on) => {
    c.enabled = on;
    draw(on ? color : 0x374151);
    t.setAlpha(on ? 1 : 0.5);
  };
  c.on('pointerup', () => {
    if (!c.enabled) return;
    scene.tweens.add({ targets: c, scale: 0.94, yoyo: true, duration: 70 });
    onTap();
  });
  return c;
}
