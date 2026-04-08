/**
 * Spec 44 — Top-Down Engine (Adventure / RPG Overworld)
 * Used when gdd.meta.genre includes "top-down", "adventure", or "rpg".
 */

export const TOPDOWN_SYSTEM_PROMPT = `You are designing a top-down adventure game.
The player moves in 4 directions on a tile map. Include:
- Multiple interconnected areas (rooms or an open world section)
- Interactable objects (chests, NPCs, signs, doors)
- Enemies that patrol set paths and chase on sight
- Collectibles (keys, coins, power-ups)
- A clear goal (reach an exit, collect all items, defeat a boss)
Keep the tile map compact — 15×20 tiles fits nicely on mobile.
Always return valid JSON.`;

export const TOPDOWN_SCAFFOLD = `
// ── TOP-DOWN ENGINE SCAFFOLD (Spec 44) ──────────────────────────────────────
// 4-directional tile-map movement with camera follow, collision, and interaction.

const TOPDOWN_CONFIG = window.FORGE_TOPDOWN_CONFIG || {
  moveSpeed: 160,        // px/s
  tileSize:  48,
  mapCols:   15,
  mapRows:   20,
  solidTiles: [1, 2, 3], // tile IDs that block movement
};

const TopDownEngine = {
  pX: 0, pY: 0, pVX: 0, pVY: 0,
  facing: 'down', isMoving: false,
  camX: 0, camY: 0,
  interactables: [],
  nearby: null,
  tiles: [],

  init(levelData) {
    this.tiles   = levelData.tiles  || this._defaultMap();
    this.pX      = (levelData.playerStart?.x ?? 7)  * TOPDOWN_CONFIG.tileSize + TOPDOWN_CONFIG.tileSize / 2;
    this.pY      = (levelData.playerStart?.y ?? 10) * TOPDOWN_CONFIG.tileSize + TOPDOWN_CONFIG.tileSize / 2;
    this.interactables = levelData.interactables || [];
  },

  update(dt, input) {
    const spd = TOPDOWN_CONFIG.moveSpeed;
    this.pVX = input.moveX * spd;
    this.pVY = (input.moveY ?? 0) * spd;
    this.isMoving = Math.abs(this.pVX) + Math.abs(this.pVY) > 0;

    // Facing
    if (Math.abs(input.moveX) >= Math.abs(input.moveY ?? 0)) {
      if (input.moveX > 0.1) this.facing = 'right';
      else if (input.moveX < -0.1) this.facing = 'left';
    } else {
      this.facing = (input.moveY ?? 0) > 0.1 ? 'down' : 'up';
    }

    // Tile collision
    const nx = this.pX + this.pVX * dt;
    const ny = this.pY + this.pVY * dt;
    if (!this._solid(nx, this.pY)) this.pX = nx;
    if (!this._solid(this.pX, ny)) this.pY = ny;

    // Camera
    const ts = TOPDOWN_CONFIG.tileSize;
    const mapW = (this.tiles[0]?.length ?? TOPDOWN_CONFIG.mapCols) * ts;
    const mapH = this.tiles.length * ts;
    this.camX += ((this.pX - 270) - this.camX) * 8 * dt;
    this.camY += ((this.pY - 480) - this.camY) * 8 * dt;
    this.camX  = Math.max(0, Math.min(mapW - 540, this.camX));
    this.camY  = Math.max(0, Math.min(mapH - 960, this.camY));

    // Nearby interactable
    this.nearby = this.interactables.find(i => {
      const dx = i.x - this.pX, dy = i.y - this.pY;
      return Math.sqrt(dx*dx + dy*dy) < 64;
    }) ?? null;
    if (input.interactPressed && this.nearby) this.nearby.onInteract?.();
  },

  _solid(x, y) {
    const ts = TOPDOWN_CONFIG.tileSize;
    const solid = new Set(TOPDOWN_CONFIG.solidTiles);
    return [[-12,-12],[12,-12],[-12,12],[12,12]].some(([dx,dy]) => {
      const col = Math.floor((x+dx) / ts);
      const row = Math.floor((y+dy) / ts);
      if (row < 0 || row >= this.tiles.length) return true;
      if (col < 0 || col >= (this.tiles[0]?.length ?? 0)) return true;
      return solid.has(this.tiles[row][col]);
    });
  },

  render(gfx, cx, cy, W, H) {
    const ts = TOPDOWN_CONFIG.tileSize;
    const sx = Math.floor(this.camX / ts), sy = Math.floor(this.camY / ts);
    const ex = sx + Math.ceil(W / ts) + 1, ey = sy + Math.ceil(H / ts) + 1;
    const COLORS = ['','#4a6340','#8B5E3C','#2a3a5c','#7c5c28','#999'];

    // Tiles
    gfx.lineStyle(0);
    for (let r = sy; r < Math.min(ey, this.tiles.length); r++) {
      for (let c = sx; c < Math.min(ex, (this.tiles[0]?.length ?? 0)); c++) {
        const tid = this.tiles[r][c];
        if (!tid) continue;
        gfx.fillStyle(parseInt((COLORS[tid] ?? '#888').slice(1), 16), 1);
        gfx.fillRect(c*ts - this.camX, r*ts - this.camY, ts, ts);
      }
    }

    // Interactables
    for (const i of this.interactables) {
      const ix = i.x - this.camX, iy = i.y - this.camY;
      gfx.fillStyle(0xffd700, 1); gfx.fillRect(ix-12, iy-12, 24, 24);
      if (i === this.nearby) { gfx.fillStyle(0xffffff,1); gfx.fillRect(ix-3, iy-28, 6, 14); }
    }

    // Player
    const px = this.pX - this.camX, py = this.pY - this.camY;
    gfx.fillStyle(0x7b5cf0, 1); gfx.fillRect(px-14, py-20, 28, 40);
    gfx.fillStyle(0xf8d070, 1); gfx.fillEllipse(px, py-22, 22, 22);
  },

  _defaultMap() {
    const r = [], cols = TOPDOWN_CONFIG.mapCols, rows = TOPDOWN_CONFIG.mapRows;
    for (let i = 0; i < rows; i++) {
      r.push(Array.from({length:cols}, (_,c)=>
        (i===0||i===rows-1||c===0||c===cols-1) ? 1 : 0));
    }
    return r;
  },
};
`;
