/**
 * Spec 44 — Sliding Puzzle / Sokoban Engine
 * Used when gdd.meta.genre includes "puzzle", "sokoban", or "sliding".
 */

export const PUZZLE_SYSTEM_PROMPT = `You are designing a grid-based puzzle game.
Design a series of 10 levels using one of: sliding-15, sokoban (push boxes to targets), or ice-push.
For sokoban: place boxes, targets, walls, and a player start position in a 8×10 grid.
Levels should get progressively harder. Include par move counts.
Always return valid JSON with a "levels" array.`;

export const PUZZLE_SCAFFOLD = `
// ── PUZZLE ENGINE SCAFFOLD (Spec 44) ─────────────────────────────────────────
// Grid-based puzzle: sokoban box-pushing, 15-tile sliding, ice-push variants.

const PUZZLE_CONFIG = window.FORGE_PUZZLE_CONFIG || {
  type: 'sokoban',   // "sliding" | "sokoban" | "ice-push"
  cols: 8, rows: 10,
  tileSize: 60,
};

const PuzzleEngine = {
  grid: [], playerX: 0, playerY: 0,
  moveCount: 0, history: [],
  type: PUZZLE_CONFIG.type,

  init(levelData) {
    this.type = levelData.type || PUZZLE_CONFIG.type;
    this.moveCount = 0;
    this.history = [];
    // Deep-clone grid
    this.grid = levelData.grid.map(row => row.map(c => ({...c})));
    const p = this.grid.flat().find(c => c.type === 'player');
    this.playerX = p?.x ?? 0;
    this.playerY = p?.y ?? 0;
  },

  move(dx, dy) {
    const nx = this.playerX + dx, ny = this.playerY + dy;
    if (nx < 0 || ny < 0 || ny >= this.grid.length || nx >= (this.grid[0]?.length ?? 0)) return false;
    const target = this.grid[ny][nx];
    if (target.type === 'wall') return false;
    this._saveHistory();

    if (this.type === 'sokoban' && (target.type === 'box' || target.type === 'box-on-target')) {
      const bx = nx+dx, by = ny+dy;
      if (bx<0||by<0||by>=this.grid.length||bx>=(this.grid[0]?.length??0)) return false;
      const bt = this.grid[by][bx];
      if (bt.type==='wall'||bt.type==='box'||bt.type==='box-on-target') return false;
      this.grid[ny][nx].type = this.grid[ny][nx].type==='box-on-target' ? 'target' : 'floor';
      this.grid[by][bx].type = bt.type==='target' ? 'box-on-target' : 'box';
    }

    this.grid[this.playerY][this.playerX].type = 'floor';
    this.grid[ny][nx].type = 'player';
    this.playerX = nx; this.playerY = ny;
    this.moveCount++;
    return true;
  },

  undo() {
    const p = this.history.pop(); if (!p) return;
    this.playerX = p.px; this.playerY = p.py;
    this.grid = p.grid.map(row => row.map(c=>({...c})));
  },

  get isSolved() {
    if (this.type==='sokoban') return this.grid.flat().every(c=>c.type!=='box');
    return false;
  },

  _saveHistory() {
    if (this.history.length > 50) this.history.shift();
    this.history.push({ px:this.playerX, py:this.playerY, grid:this.grid.map(r=>r.map(c=>({...c}))) });
  },

  render(gfx, W, H) {
    const ts = PUZZLE_CONFIG.tileSize;
    const offX = (W - (this.grid[0]?.length??8)*ts) / 2;
    const offY = (H - this.grid.length*ts) / 2 + 60;
    const COLORS = { wall:'#374151', floor:'#1f2937', target:'#064e3b', box:'#92400e', 'box-on-target':'#065f46', player:'#7b5cf0' };

    gfx.lineStyle(1, 0x374151, 0.3);
    this.grid.forEach((row, r) => row.forEach((cell, c) => {
      const x = offX + c*ts, y = offY + r*ts;
      gfx.fillStyle(parseInt((COLORS[cell.type]||'#1f2937').slice(1),16),1);
      gfx.fillRect(x+1, y+1, ts-2, ts-2);
    }));

    // HUD
    gfx.fillStyle(0xffffff, 0);
    // (Score text drawn by scene)
  },
};
`;
