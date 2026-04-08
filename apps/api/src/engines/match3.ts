export const MATCH3_SYSTEM_PROMPT = `You are an expert Phaser 3 game developer.
Complete the match-3 scaffold below by filling in every TODO section.
Adapt all colours, names, and theme text from the GDD.
RULES:
- Output ONLY raw JavaScript — no markdown fences, no explanation.
- Keep every line of the scaffold. Add code where marked TODO.
- Canvas 480x800, Phaser.AUTO renderer.
- Use ONLY coloured shapes/rects/circles — no image files.
- Must include: swap mechanic, match detection, gravity/refill, cascades, score, moves counter, game over.
- Do NOT remove or modify ColdOpenScene, DailyReward, ForgeAudio calls, or the preload() method — they are pre-built systems.
- CRITICAL — Phaser 3 Graphics API ONLY. These Canvas 2D methods DO NOT EXIST on Phaser Graphics objects and will crash the game:
  save(), restore(), translate(), scale(), rotate(), createLinearGradient(), createRadialGradient(),
  setTransform(), resetTransform(), drawImage(), clip(), getContext().
- Always use ABSOLUTE canvas coordinates. Never rely on translate() to offset drawing.
- To draw shapes at a tile center, compute cx = x + TS/2 and cy = y + TS/2 and pass them directly.
- For gradients use fillGradientStyle(topLeft, topRight, bottomLeft, bottomRight, alpha) then fillRect().`;

export const MATCH3_SCAFFOLD = `
const W = 480, H = 800;
const COLS = 7, ROWS = 8, TS = 52; // tile size
const GRID_X = (W - COLS * TS) / 2;
const GRID_Y = 130;

// TODO: choose 5 colours that match the GDD artStyle
const COLORS = ['#e74c3c','#3498db','#f39c12','#2ecc71','#9b59b6'];
const COLOR_NUMS = COLORS.map(c => parseInt(c.replace('#',''), 16));
const EMPTY = -1;

// ── DAILY REWARD ──────────────────────────────────────────────────────────────
const DailyReward = {
  KEY: 'forge_daily',
  REWARDS: [
    { day:1, label:'50 coins',      coins:50  },
    { day:2, label:'100 coins',     coins:100 },
    { day:3, label:'+5 moves',      coins:0   },
    { day:4, label:'150 coins',     coins:150 },
    { day:5, label:'200 coins',     coins:200 },
    { day:6, label:'+10 moves',     coins:0   },
    { day:7, label:'Bonus round! 🎉',coins:0  },
  ],
  check() {
    const s = this._s(); const now = Date.now();
    if (!s.lastClaim) return this.REWARDS[0];
    const d = Math.floor((now - s.lastClaim) / 86400000);
    if (d < 1) return null;
    return this.REWARDS[(d === 1 ? (s.streakDay % 7) + 1 : 1) - 1];
  },
  claim() {
    const r = this.check(); if (!r) return null;
    const day = this.REWARDS.indexOf(r) + 1;
    localStorage.setItem(this.KEY, JSON.stringify({ lastClaim: Date.now(), streakDay: day }));
    return r;
  },
  _s() { try { return JSON.parse(localStorage.getItem(this.KEY)||'{}'); } catch { return {}; } },
};

// ── COLD OPEN (first-launch only) ─────────────────────────────────────────────
class ColdOpenScene extends Phaser.Scene {
  constructor() { super('ColdOpen'); }
  create() {
    if (localStorage.getItem('forge_cold_open_seen')) { this.scene.start('Menu'); return; }
    localStorage.setItem('forge_cold_open_seen', '1');
    this.cameras.main.setBackgroundColor('#0f0f1a');
    this._t = 0; this._phase = 'fade-in'; this._hasSkip = false;
    this.overlay = this.add.graphics().setDepth(15);

    this.titleTxt = this.add.text(W/2, H*0.30, 'A new puzzle adventure begins...', {
      fontSize:'22px', color:'#fff', fontStyle:'italic', wordWrap:{ width:300 }, align:'center'
    }).setOrigin(0.5).setAlpha(0).setDepth(10);

    // Gem preview tiles
    this._gems = [];
    for (let i = 0; i < 7; i++) {
      const g = this.add.graphics().setDepth(5);
      this._gems.push({ gfx:g, x:42+i*60, y:-40, color:COLOR_NUMS[i%5] });
    }

    this._startTxt = this.add.text(W/2, H*0.70, 'TAP TO START', {
      fontSize:'24px', color:'#f39c12', fontStyle:'bold'
    }).setOrigin(0.5).setAlpha(0).setDepth(20);
    this._skipTxt = this.add.text(W-20, H-20, 'Skip →', {
      fontSize:'13px', color:'rgba(255,255,255,0.4)'
    }).setOrigin(1,1).setAlpha(0).setDepth(20);

    this.input.on('pointerdown', () => this._end());
    this.input.keyboard.on('keydown-SPACE', () => this._end());
  }
  _end() { this.scene.start('Menu'); }
  update(_, delta) {
    this._t += delta / 1000;
    if (this._phase === 'fade-in' && this._t > 1.5) this._phase = 'gems';
    if (this._phase === 'gems'    && this._t > 3.5) this._phase = 'prompt';
    if (this._phase === 'prompt'  && this._t > 9.0) this._end();
    if (!this._hasSkip && this._t > 2.5) { this._hasSkip = true; this._skipTxt.setAlpha(1); }

    const showGems = this._phase === 'gems' || this._phase === 'prompt';
    this.titleTxt.setAlpha(showGems ? Math.min(1, (this._t - 1.5) / 0.6) : 0);
    this._startTxt.setAlpha(this._phase === 'prompt' ? 0.7 + 0.3*Math.sin(this._t*3) : 0);

    for (const gem of this._gems) {
      gem.gfx.clear();
      if (showGems) {
        const ty = H*0.52 + 30*Math.sin(this._t*1.5 + gem.x*0.05);
        gem.gfx.fillStyle(gem.color); gem.gfx.fillRoundedRect(gem.x-20, ty-20, 40, 40, 8);
      }
    }
    this.overlay.clear();
    if (this._phase === 'fade-in') {
      this.overlay.fillStyle(0x000000, Math.max(0, 1 - this._t/1.5));
      this.overlay.fillRect(0, 0, W, H);
    }
  }
}

// ── MENU ──────────────────────────────────────────────────────────────────────
class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  create() {
    this.cameras.main.setBackgroundColor('#1a1a2e');
    window.ForgeAudio && window.ForgeAudio.startMusic();
    // TODO: draw title and theme description
    this.add.text(W/2, 280, 'GAME TITLE', { fontSize:'42px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 360, 'Tap tiles to match 3+', { fontSize:'20px', color:'#aaa' }).setOrigin(0.5);
    this.add.text(W/2, 460, 'Tap to Play', { fontSize:'24px', color:'#f39c12' }).setOrigin(0.5);

    // ── Daily Reward popup ───────────────────────────────────────────────────
    const reward = DailyReward.check();
    this._rewardOpen = !!reward;
    if (reward) {
      const popY = H - 190;
      const popBg = this.add.graphics();
      popBg.fillStyle(0x0a1020, 0.95); popBg.fillRoundedRect(36, popY, W-72, 150, 12);
      popBg.lineStyle(2, 0xf39c12, 1); popBg.strokeRoundedRect(36, popY, W-72, 150, 12);
      this.add.text(W/2, popY+20, '🎁  Daily Reward — Day ' + (DailyReward.REWARDS.indexOf(reward)+1), { fontSize:'15px', color:'#f39c12', fontStyle:'bold' }).setOrigin(0.5);
      this.add.text(W/2, popY+52, reward.label, { fontSize:'22px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
      const claimBtn = this.add.text(W/2-52, popY+100, '✓ Claim', { fontSize:'15px', color:'#fff', backgroundColor:'#22c55e', padding:{x:16,y:8} }).setOrigin(0.5).setInteractive({ useHandCursor:true });
      const laterBtn = this.add.text(W/2+52, popY+100, 'Later',   { fontSize:'15px', color:'#aaa', backgroundColor:'rgba(255,255,255,0.1)', padding:{x:14,y:8} }).setOrigin(0.5).setInteractive({ useHandCursor:true });
      const close = () => { this._rewardOpen = false; popBg.destroy(); claimBtn.destroy(); laterBtn.destroy(); };
      claimBtn.on('pointerdown', () => { DailyReward.claim(); close(); });
      laterBtn.on('pointerdown', close);
    }

    this.input.on('pointerdown', () => { if (!this._rewardOpen) this.scene.start('Game'); });
  }
}

// ── GAME SCENE ────────────────────────────────────────────────────────────────
class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  preload() {
    const S = window.FORGE_SPRITES || {};
    if (S.background && S.background.layer1 && !this.textures.exists('spr_bg'))
      this.load.image('spr_bg', S.background.layer1);
  }

  create() {
    this.cameras.main.setBackgroundColor('#0f0f1a');
    if (this.textures.exists('spr_bg'))
      this.add.image(W/2, H/2, 'spr_bg').setDisplaySize(W, H).setDepth(-10);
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
    window.ForgeAudio && window.ForgeAudio.sfx('coin');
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
    window.ForgeAudio && window.ForgeAudio.sfx('gameover');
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
  scene: [ColdOpenScene, MenuScene, GameScene, GameOverScene],
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
});
`.trim();
