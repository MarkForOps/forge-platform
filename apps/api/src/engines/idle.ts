export const IDLE_SYSTEM_PROMPT = `You are an expert Phaser 3 game developer.
Complete the idle/clicker scaffold below by filling in every TODO section.
Adapt all colours, resource names, producer names, and theme text from the GDD.
RULES:
- Output ONLY raw JavaScript — no markdown fences, no explanation.
- Keep every line of the scaffold. Add code where marked TODO.
- Canvas 480x800, Phaser.AUTO renderer.
- Use ONLY coloured shapes/rects/circles — no image files.
- Must include: tap to earn, 5 producers with increasing cost, prestige button unlocked at milestone.`;

export const IDLE_SCAFFOLD = `
const W = 480, H = 800;

// TODO: rename all of these to match the GDD theme
const RESOURCE_NAME = 'Coins';
const TAP_LABEL     = 'Tap to Earn';
// Producer definitions: [name, baseCost, baseRPS, color]
const PRODUCERS = [
  ['Gatherer',   10,   0.1, '#4cc9f0'],
  ['Worker',     80,   0.5, '#7209b7'],
  ['Factory',    600,  3,   '#f72585'],
  ['Machine',   4500, 18,   '#4361ee'],
  ['Portal',   33000,100,   '#f8961e'],
];

// TODO: set colours matching GDD artStyle
const CLR_BG      = '#0d1321';
const CLR_PANEL   = '#1d3557';
const CLR_BTN     = '#e63946';
const CLR_BTN_H   = '#f4a261';
const CLR_TEXT    = '#f1faee';
const CLR_GOLD    = '#ffd60a';

function hexN(h) { return parseInt(h.replace('#',''), 16); }
function fmtNum(n) {
  if (n >= 1e12) return (n/1e12).toFixed(2) + 'T';
  if (n >= 1e9)  return (n/1e9).toFixed(2)  + 'B';
  if (n >= 1e6)  return (n/1e6).toFixed(2)  + 'M';
  if (n >= 1e3)  return (n/1e3).toFixed(1)  + 'K';
  return Math.floor(n).toString();
}

class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  create() {
    this.resources = parseFloat(localStorage.getItem('idleRes') || '0');
    this.totalEarned = 0;
    this.tapValue  = 1;
    this.counts    = PRODUCERS.map(() => 0);
    this.rps       = 0; // resources per second
    this.prestige  = parseInt(localStorage.getItem('idlePres') || '0');
    this.tapValue += this.prestige * 2;

    this.gfx = this.add.graphics();

    // Layout constants
    this.TAP_BTN   = { x: W/2, y: 280, r: 90 };
    this.PROD_Y0   = 430;
    this.PROD_H    = 62;

    // HUD texts
    this.resTxt    = this.add.text(W/2, 50, '', { fontSize:'32px', color: CLR_GOLD, fontStyle:'bold' }).setOrigin(0.5, 0);
    this.rpsTxt    = this.add.text(W/2, 94, '', { fontSize:'18px', color: CLR_TEXT }).setOrigin(0.5, 0);
    this.presTxt   = this.add.text(W/2, 122, '', { fontSize:'14px', color:'#aaa' }).setOrigin(0.5, 0);

    this.prodTexts = PRODUCERS.map((p, i) => ({
      name:  this.add.text(70, this.PROD_Y0 + i * this.PROD_H + 8,  '', { fontSize:'15px', color: CLR_TEXT }),
      count: this.add.text(W - 70, this.PROD_Y0 + i * this.PROD_H + 8,  '', { fontSize:'15px', color: CLR_GOLD }).setOrigin(1,0),
      cost:  this.add.text(70, this.PROD_Y0 + i * this.PROD_H + 30, '', { fontSize:'13px', color:'#aaa' }),
    }));

    // TODO: add an animated resource icon above the tap button that matches the theme
    // e.g. a spinning coin, glowing gem, or pulsing orb

    this.input.on('pointerdown', (p) => this.handleTap(p.x, p.y));
    this.refreshRPS();
    this.updateHUD();
  }

  handleTap(px, py) {
    const b = this.TAP_BTN;
    // Main tap button
    if (Phaser.Math.Distance.Between(px, py, b.x, b.y) < b.r) {
      this.resources  += this.tapValue;
      this.totalEarned += this.tapValue;
      // TODO: spawn a small floating "+N" particle text
      this.updateHUD();
      return;
    }
    // Producer buttons
    for (let i = 0; i < PRODUCERS.length; i++) {
      const y = this.PROD_Y0 + i * this.PROD_H;
      if (px > 10 && px < W - 10 && py > y && py < y + this.PROD_H - 4) {
        const cost = this.getCost(i);
        if (this.resources >= cost) {
          this.resources -= cost;
          this.counts[i]++;
          this.refreshRPS();
          this.updateHUD();
        }
        return;
      }
    }
    // Prestige button (visible when totalEarned > 1M)
    if (this.totalEarned >= 1e6 && px > W/2 - 80 && px < W/2 + 80 && py > H - 70 && py < H - 20) {
      this.doPrestige();
    }
  }

  getCost(i) { return Math.floor(PRODUCERS[i][1] * Math.pow(1.15, this.counts[i])); }

  refreshRPS() {
    this.rps = 0;
    for (let i = 0; i < PRODUCERS.length; i++)
      this.rps += PRODUCERS[i][2] * this.counts[i];
  }

  doPrestige() {
    this.prestige++;
    this.resources = 0; this.totalEarned = 0;
    this.counts = PRODUCERS.map(() => 0);
    this.tapValue = 1 + this.prestige * 2;
    this.rps = 0;
    localStorage.setItem('idlePres', this.prestige);
    localStorage.removeItem('idleRes');
    this.updateHUD();
  }

  update(time, delta) {
    const dt = delta / 1000;
    this.resources   += this.rps * dt;
    this.totalEarned += this.rps * dt;
    if (Date.now() % 2000 < 50) localStorage.setItem('idleRes', this.resources.toFixed(2));
    this.updateHUD();
    this.draw();
  }

  updateHUD() {
    this.resTxt.setText(fmtNum(this.resources) + ' ' + RESOURCE_NAME);
    this.rpsTxt.setText('Per second: ' + fmtNum(this.rps));
    this.presTxt.setText(this.prestige > 0 ? 'Prestige x' + this.prestige + '  (+' + (this.prestige*2) + ' tap bonus)' : '');
    for (let i = 0; i < PRODUCERS.length; i++) {
      const [name] = PRODUCERS[i];
      const canAfford = this.resources >= this.getCost(i);
      this.prodTexts[i].name.setText(name).setColor(canAfford ? CLR_TEXT : '#666');
      this.prodTexts[i].count.setText('×' + this.counts[i]);
      this.prodTexts[i].cost.setText('Cost: ' + fmtNum(this.getCost(i)));
    }
  }

  draw() {
    this.gfx.clear();
    // Background
    this.gfx.fillStyle(hexN(CLR_BG));
    this.gfx.fillRect(0, 0, W, H);

    // TODO: draw a themed decorative header banner above the tap button

    // Tap button
    const b = this.TAP_BTN;
    this.gfx.fillStyle(hexN(CLR_BTN));
    this.gfx.fillCircle(b.x, b.y, b.r);
    this.gfx.fillStyle(0xffffff, 0.08);
    this.gfx.fillCircle(b.x, b.y - 20, b.r * 0.5);

    // Producer rows
    for (let i = 0; i < PRODUCERS.length; i++) {
      const y = this.PROD_Y0 + i * this.PROD_H;
      const canAfford = this.resources >= this.getCost(i);
      this.gfx.fillStyle(canAfford ? hexN(CLR_PANEL) : 0x111111);
      this.gfx.fillRoundedRect(10, y, W - 20, this.PROD_H - 4, 8);
      // Colour swatch
      this.gfx.fillStyle(hexN(PRODUCERS[i][3]));
      this.gfx.fillRect(10, y, 14, this.PROD_H - 4);
      // TODO: draw a small themed icon for each producer type
    }

    // Prestige button
    if (this.totalEarned >= 1e6) {
      this.gfx.fillStyle(0xffd700);
      this.gfx.fillRoundedRect(W/2 - 80, H - 70, 160, 46, 10);
      if (!this._presTxt) {
        this._presTxt = this.add.text(W/2, H - 47, 'PRESTIGE!', { fontSize:'18px', color:'#000', fontStyle:'bold' }).setOrigin(0.5);
      }
    }
  }
}

new Phaser.Game({
  type: Phaser.AUTO, width: W, height: H,
  backgroundColor: CLR_BG,
  scene: [GameScene],
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
});
`.trim();
