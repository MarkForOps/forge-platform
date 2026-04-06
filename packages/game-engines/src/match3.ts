export const MATCH3_SYSTEM_PROMPT = `You are an expert Phaser 3 game developer.
Complete the match-3 scaffold below by filling in every TODO section.
Adapt all colours, names, and theme text from the GDD.
RULES:
- Output ONLY raw JavaScript — no markdown fences, no explanation.
- Keep every line of the scaffold. Add code where marked TODO.
- Canvas 480x800, Phaser.AUTO renderer.
- Use ONLY coloured shapes/rects/circles — no image files.
- Must include: swap mechanic, match detection, gravity/refill, cascades, score, moves counter, game over.`;

export const MATCH3_SCAFFOLD = `
const W = 480, H = 800;
const COLS = 7, ROWS = 8, TS = 52; // tile size
const GRID_X = (W - COLS * TS) / 2;
const GRID_Y = 130;

// TODO: choose 5 colours that match the GDD artStyle
const COLORS = ['#e74c3c','#3498db','#f39c12','#2ecc71','#9b59b6'];
const COLOR_NUMS = COLORS.map(c => parseInt(c.replace('#',''), 16));
const EMPTY = -1;

// ── MENU ──────────────────────────────────────────────────────────────────────
class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  create() {
    this.cameras.main.setBackgroundColor('#1a1a2e');
    // TODO: draw title and theme description
    this.add.text(W/2, 280, 'GAME TITLE', { fontSize:'42px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 360, 'Tap tiles to match 3+', { fontSize:'20px', color:'#aaa' }).setOrigin(0.5);
    this.add.text(W/2, 460, 'Tap to Play', { fontSize:'24px', color:'#f39c12' }).setOrigin(0.5);
    this.input.on('pointerdown', () => this.scene.start('Game'));
  }
}

// ── GAME SCENE ────────────────────────────────────────────────────────────────
class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  create() {
    this.cameras.main.setBackgroundColor('#0f0f1a');
    this.grid = this.createGrid();
    this.selected = null;
    this.animating = false;
    this.score = 0;
    this.moves = 30;

    this.gfx = this.add.graphics();
    this.scoreTxt = this.add.text(W/2, 20, 'Score: 0', { fontSize:'26px', color:'#fff' }).setOrigin(0.5, 0);
    this.movesTxt = this.add.text(W/2, 55, 'Moves: 30', { fontSize:'20px', color:'#aaa' }).setOrigin(0.5, 0);

    // TODO: add a themed HUD bar or decorations above the grid

    this.input.on('pointerdown', (p) => this.handleTap(p.x, p.y));
    this.drawGrid();
  }

  createGrid() {
    let grid;
    do {
      grid = Array.from({ length: ROWS }, () =>
        Array.from({ length: COLS }, () => Math.floor(Math.random() * COLORS.length))
      );
    } while (this.findMatches(grid).length > 0);
    return grid;
  }

  handleTap(px, py) {
    if (this.animating) return;
    const col = Math.floor((px - GRID_X) / TS);
    const row = Math.floor((py - GRID_Y) / TS);
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) { this.selected = null; this.drawGrid(); return; }

    if (!this.selected) {
      this.selected = { row, col };
    } else {
      const s = this.selected;
      this.selected = null;
      if (Math.abs(s.row - row) + Math.abs(s.col - col) === 1) {
        this.swap(s.row, s.col, row, col);
        const matches = this.findMatches(this.grid);
        if (matches.length === 0) { this.swap(s.row, s.col, row, col); }
        else { this.moves--; this.resolveMatches(matches); }
      }
    }
    this.drawGrid();
  }

  swap(r1, c1, r2, c2) {
    const tmp = this.grid[r1][c1];
    this.grid[r1][c1] = this.grid[r2][c2];
    this.grid[r2][c2] = tmp;
  }

  findMatches(grid) {
    const matched = new Set();
    // Horizontal
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS - 2; c++)
        if (grid[r][c] !== EMPTY && grid[r][c] === grid[r][c+1] && grid[r][c] === grid[r][c+2]) {
          let e = c + 2;
          while (e + 1 < COLS && grid[r][e+1] === grid[r][c]) e++;
          for (let i = c; i <= e; i++) matched.add(r + ',' + i);
        }
    // Vertical
    for (let c = 0; c < COLS; c++)
      for (let r = 0; r < ROWS - 2; r++)
        if (grid[r][c] !== EMPTY && grid[r][c] === grid[r+1][c] && grid[r][c] === grid[r+2][c]) {
          let e = r + 2;
          while (e + 1 < ROWS && grid[e+1][c] === grid[r][c]) e++;
          for (let i = r; i <= e; i++) matched.add(i + ',' + c);
        }
    return [...matched].map(k => { const [r,c] = k.split(',').map(Number); return {r,c}; });
  }

  resolveMatches(matches) {
    this.animating = true;
    this.score += matches.length * 10;
    for (const {r,c} of matches) this.grid[r][c] = EMPTY;
    this.applyGravity();
    this.scoreTxt.setText('Score: ' + this.score);
    this.movesTxt.setText('Moves: ' + this.moves);
    this.drawGrid();

    this.time.delayedCall(350, () => {
      const cascade = this.findMatches(this.grid);
      if (cascade.length > 0) this.resolveMatches(cascade);
      else {
        this.animating = false;
        if (this.moves <= 0) this.scene.start('GameOver', { score: this.score });
      }
    });
  }

  applyGravity() {
    for (let c = 0; c < COLS; c++) {
      let empty = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--)
        if (this.grid[r][c] !== EMPTY) { this.grid[empty][c] = this.grid[r][c]; if (r !== empty) this.grid[r][c] = EMPTY; empty--; }
      for (let r = empty; r >= 0; r--) this.grid[r][c] = Math.floor(Math.random() * COLORS.length);
    }
  }

  drawGrid() {
    this.gfx.clear();
    // TODO: draw a themed background panel behind the grid
    this.gfx.fillStyle(0x111122);
    this.gfx.fillRect(GRID_X - 4, GRID_Y - 4, COLS * TS + 8, ROWS * TS + 8);

    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = GRID_X + c * TS, y = GRID_Y + r * TS;
      const color = this.grid[r][c];
      const isSel = this.selected && this.selected.row === r && this.selected.col === c;

      this.gfx.fillStyle(0x222233);
      this.gfx.fillRect(x + 2, y + 2, TS - 4, TS - 4);

      if (color !== EMPTY) {
        this.gfx.fillStyle(COLOR_NUMS[color]);
        this.gfx.fillRoundedRect(x + 4, y + 4, TS - 8, TS - 8, 8);
        // TODO: draw a small themed icon or shape on each tile to distinguish it
      }
      if (isSel) {
        this.gfx.lineStyle(3, 0xffffff, 1);
        this.gfx.strokeRect(x + 2, y + 2, TS - 4, TS - 4);
      }
    }
  }
}

// ── GAME OVER ─────────────────────────────────────────────────────────────────
class GameOverScene extends Phaser.Scene {
  constructor() { super('GameOver'); }
  init(d) { this.finalScore = d.score; }
  create() {
    this.cameras.main.setBackgroundColor('#0f0f1a');
    // TODO: themed game-over display
    this.add.text(W/2, 280, 'No Moves Left!', { fontSize:'36px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 350, 'Score: ' + this.finalScore, { fontSize:'28px', color:'#f39c12' }).setOrigin(0.5);
    this.add.text(W/2, 460, 'Tap to Play Again', { fontSize:'22px', color:'#aaa' }).setOrigin(0.5);
    this.input.on('pointerdown', () => this.scene.start('Game'));
  }
}

new Phaser.Game({
  type: Phaser.AUTO, width: W, height: H,
  backgroundColor: '#0f0f1a',
  scene: [MenuScene, GameScene, GameOverScene],
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
});
`.trim();
