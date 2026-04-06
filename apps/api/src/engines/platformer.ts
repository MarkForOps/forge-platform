export const PLATFORMER_SYSTEM_PROMPT = `You are an expert Phaser 3 game developer.
Complete the platformer scaffold below by filling in every TODO section.
Adapt all colours, names, character descriptions, and level theme from the GDD.

STRICT RULES — violating any of these will break the game:
- Output ONLY raw JavaScript — no markdown fences, no explanation.
- Keep every line of the scaffold. Add code ONLY where marked TODO.
- Canvas 480×800, Phaser.AUTO renderer.
- Use: width: window.FORGE_VIRTUAL_W||480, height: window.FORGE_VIRTUAL_H||800, scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.CENTER_BOTH }
- Use coloured shapes for all entities. The preload() method already handles custom sprites — do NOT remove it.
- Must include: player movement + variable jump, enemies, coins, 3 lives, level win condition.
- Keep buildLevelFromTiles() and the FORGE_LEVEL_DATA check in buildLevel() intact.

CUSTOM SPRITES — window.FORGE_SPRITES is pre-populated with uploaded art URLs:
  { player: { idle, walk, jump }, enemy: { idle }, background: { layer1 } }
The scaffold's preload() already loads these. In draw() the scaffold checks this.textures.exists()
to use sprites instead of shapes — keep the sprite fallback logic intact.

PHASER GRAPHICS API — use ONLY these methods on this.gfx / any graphics object:
  graphics.fillStyle(0xRRGGBB, alpha)      ← colour as hex NUMBER, not string
  graphics.fillRect(x, y, width, height)
  graphics.fillCircle(x, y, radius)
  graphics.fillTriangle(x1,y1, x2,y2, x3,y3)
  graphics.strokeRect(x, y, width, height)
  graphics.lineStyle(lineWidth, 0xRRGGBB, alpha)
  graphics.clear()
  graphics.destroy()

NEVER USE any of these — they are Canvas 2D API and will throw at runtime:
  quadraticCurveTo, bezierCurveTo, moveTo, lineTo, arc, arcTo,
  beginPath, closePath, stroke, fill (as methods), strokeStyle, fillStyle (as property),
  getContext, createLinearGradient, createRadialGradient

COLOURS: always pass hex as number e.g. hexN('#f72585') → use the hexN() helper already in the scaffold.
In draw loops use: this.gfx.fillStyle(hexN(CLR_PLAYER), 1); this.gfx.fillRect(...)
NEVER pass a string like fillStyle('#ff0000').`;

export const PLATFORMER_SCAFFOLD = `
const W = 480, H = 800;

// TODO: set colours from GDD artStyle
const CLR_BG      = '#0d1b2a';
const CLR_PLATFORM= '#1b4332';
const CLR_PLAYER  = '#f72585';
const CLR_ENEMY   = '#d62828';
const CLR_COIN    = '#ffd60a';
const CLR_GOAL    = '#4cc9f0';

function hexN(h) { return parseInt(h.replace('#',''), 16); }

// ── MENU ──────────────────────────────────────────────────────────────────────
class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  create() {
    this.cameras.main.setBackgroundColor(CLR_BG);
    // TODO: draw title and brief theme blurb
    this.add.text(W/2, 260, 'GAME TITLE', { fontSize:'44px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 355, 'Touch D-pad or Arrow keys to move', { fontSize:'16px', color:'#aaa' }).setOrigin(0.5);
    this.add.text(W/2, 390, 'Touch ▲ or Space / Up to jump', { fontSize:'16px', color:'#aaa' }).setOrigin(0.5);
    this.add.text(W/2, 490, 'Tap or SPACE to Start', { fontSize:'24px', color:CLR_COIN }).setOrigin(0.5);
    this.input.on('pointerdown', () => this.scene.start('Game'));
    this.input.keyboard.on('keydown-SPACE', () => this.scene.start('Game'));
  }
}

// ── GAME SCENE ────────────────────────────────────────────────────────────────
class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  preload() {
    // Load custom sprites uploaded in the Forge Studio (URLs injected by build pipeline).
    // Falls back gracefully to coloured shapes when no sprites are uploaded.
    const S = window.FORGE_SPRITES || {};
    if (S.player) {
      if (S.player.idle)   this.load.image('spr_player',      S.player.idle);
      if (S.player.jump)   this.load.image('spr_player_jump', S.player.jump);
      if (S.player.walk)   this.load.image('spr_player_walk', S.player.walk);
    }
    if (S.enemy  && S.enemy.idle)             this.load.image('spr_enemy', S.enemy.idle);
    if (S.enemy2 && S.enemy2.idle)            this.load.image('spr_enemy2', S.enemy2.idle);
    if (S.background && S.background.layer1)  this.load.image('spr_bg', S.background.layer1);
    else if (window.FORGE_BG_URL)             this.load.image('spr_bg', window.FORGE_BG_URL);
  }

  create(data) {
    // Carry over level index, score, lives from previous level (or start fresh)
    const d = data || {};
    this._levelIndex = d.levelIndex || 0;
    this.lives  = d.lives  ?? 3;
    this.score  = d.score  ?? 0;
    this.coins  = [];
    this.enemies = [];
    this.platforms = [];
    this.goal   = null;

    // Physics constants
    this.GRAV    = 1600;
    this.WALK_V  = 220;
    this.JUMP_V  = -700;
    this.pVX = 0; this.pVY = 0;
    this.pW = 36; this.pH = 52;
    this.onGround = false;

    // Camera / world
    this.camX = 0;
    this.WORLD_W = W * 3;

    this.buildLevel();

    this.gfx = this.add.graphics();

    // ── Sprite objects (used when custom art is uploaded) ───────────────────
    // Background sprite (placed at depth -10, below all game objects)
    if (this.textures.exists('spr_bg'))
      this.add.image(W/2, H/2, 'spr_bg').setDisplaySize(W, H).setDepth(-10);
    // Player sprite (positioned each frame in draw(); null = use gfx fallback)
    this._playerSpr = this.textures.exists('spr_player')
      ? this.add.image(0, 0, 'spr_player').setDepth(5)
      : null;
    // ────────────────────────────────────────────────────────────────────────

    const totalLevels = (window.FORGE_LEVEL_DATA && window.FORGE_LEVEL_DATA.length) || 1;
    const levelLabel  = totalLevels > 1 ? (' Lv ' + (this._levelIndex + 1) + '/' + totalLevels) : '';
    this.scoreTxt = this.add.text(10, 10, 'Score: ' + this.score + levelLabel, { fontSize:'22px', color:'#fff' }).setScrollFactor(0);
    this.livesTxt = this.add.text(W - 10, 10, 'Lives: ' + this.lives, { fontSize:'22px', color:'#f00' }).setOrigin(1,0).setScrollFactor(0);

    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd    = this.input.keyboard.addKeys({ up: 'W', left: 'A', right: 'D' });
  }

  nextLevel() {
    const nextIdx = this._levelIndex + 1;
    const hasMore = window.FORGE_LEVEL_DATA && nextIdx < window.FORGE_LEVEL_DATA.length;
    if (hasMore) {
      // Brief interstitial showing "Level X complete!"
      this.scene.start('LevelComplete', { levelIndex: this._levelIndex, nextIdx, score: this.score, lives: this.lives });
    } else {
      this.scene.start('Win', { score: this.score });
    }
  }

  buildLevelFromTiles(levelData) {
    const tiles    = levelData.tiles    || [];
    const entities = levelData.entities || [];
    const tileSize = levelData.tileSize || 32;
    const rows = tiles.length;
    const cols = tiles[0]?.length || 20;
    // Scale tile grid to fill game world (width = WORLD_W, height = H)
    const scaleX = this.WORLD_W / (cols * tileSize);
    const scaleY = H           / (rows * tileSize);
    let playerSet = false;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile = tiles[r][c];
        const px = c * tileSize * scaleX;
        const py = r * tileSize * scaleY;
        const pw = Math.ceil(tileSize * scaleX);
        const ph = Math.ceil(tileSize * scaleY);
        if (tile === 1) this.platforms.push({ x: px, y: py, w: pw, h: ph });
        if (tile === 2) this.platforms.push({ x: px, y: py, w: pw, h: ph, oneWay: true });
        if (tile === 3) this.hazards  = (this.hazards||[]).concat([{ x: px, y: py, w: pw, h: ph }]);
        if (tile === 4) this.goal = { x: px + pw / 2, y: py + ph / 2, w: pw, h: ph };
      }
    }
    // Place entities
    for (const ent of entities) {
      const ex = ent.col * tileSize * scaleX;
      const ey = ent.row * tileSize * scaleY;
      if (ent.type === 'enemy')  this.enemies.push({ x: ex, y: ey, vx: 60, dir: 1 });
      if (ent.type === 'acorn' || ent.type === 'gem') this.coins.push({ x: ex, y: ey, r: 8 });
      if (ent.type === 'checkpoint') { /* handled via tiles */ }
      if (ent.type === 'player') { this.pX = ex; this.pY = ey; playerSet = true; }
    }
    if (!playerSet) { this.pX = 60; this.pY = H - 120; }
    // Ensure a goal exists
    if (!this.goal) this.goal = { x: this.WORLD_W - 60, y: H - 100, w: 40, h: 60 };
  }

  buildLevel() {
    // ── Use level-editor tile data if available ──────────────────────────────
    if (window.FORGE_LEVEL_DATA && window.FORGE_LEVEL_DATA.length > 0) {
      const idx = (this._levelIndex || 0) % window.FORGE_LEVEL_DATA.length;
      this.buildLevelFromTiles(window.FORGE_LEVEL_DATA[idx]);
      return;
    }

    // ── Fallback: hardcoded layout ────────────────────────────────────────────
    // Ground
    this.platforms.push({ x: 0, y: H - 60, w: this.WORLD_W, h: 60 });

    // TODO: design 12-18 platforms at varied heights that create an interesting level
    // Add: gaps, rising sections, tricky jumps matching the theme
    const plats = [
      { x: 180, y: 620, w: 120, h: 20 },
      { x: 380, y: 520, w: 150, h: 20 },
      { x: 600, y: 440, w: 130, h: 20 },
      { x: 800, y: 550, w: 110, h: 20 },
      { x: 950, y: 450, w: 180, h: 20 },
      { x: 1150, y: 370, w: 140, h: 20 },
      { x: 1350, y: 460, w: 160, h: 20 },
      { x: 1560, y: 360, w: 120, h: 20 },
      { x: 1750, y: 440, w: 200, h: 20 },
      { x: 1980, y: 330, w: 130, h: 20 },
      { x: 2200, y: 430, w: 170, h: 20 },
      { x: 2430, y: 320, w: 150, h: 20 },
    ];
    this.platforms.push(...plats);

    // Coins above platforms
    for (const p of plats)
      for (let i = 0; i < 3; i++)
        this.coins.push({ x: p.x + 20 + i * 36, y: p.y - 36, r: 10, collected: false });

    // Enemies: patrol on platforms
    // TODO: add enemies that match the GDD obstacles (e.g. patrolling guards, creatures)
    for (const p of plats.filter((_, i) => i % 3 === 1))
      this.enemies.push({ x: p.x + 20, y: p.y - 36, vx: 60, w: 32, h: 36, px: p.x, pw: p.w });

    // Start position
    this.pX = 60; this.pY = H - 120;

    // Goal (flag at end)
    const lastP = plats[plats.length - 1];
    this.goal = { x: this.WORLD_W - 80, y: H - 130, w: 30, h: 70 };
  }

  update(time, delta) {
    const dt = delta / 1000;
    const _pad = window.__FORGE_PAD || {};
    const left  = this.cursors.left.isDown  || this.wasd.left.isDown  || !!_pad.left;
    const right = this.cursors.right.isDown || this.wasd.right.isDown || !!_pad.right;
    const _padJump = !!_pad.jump && !this._padJumpPrev;
    this._padJumpPrev = !!_pad.jump;
    const jump  = Phaser.Input.Keyboard.JustDown(this.cursors.up)    ||
                  Phaser.Input.Keyboard.JustDown(this.cursors.space)  ||
                  Phaser.Input.Keyboard.JustDown(this.wasd.up)        || _padJump;

    // Track facing direction and walk frame for sprite animation
    if (left)  { this._facingRight = false; this._walkFrame = (this._walkFrame + delta * 0.008) % 2; }
    if (right) { this._facingRight = true;  this._walkFrame = (this._walkFrame + delta * 0.008) % 2; }
    if (!left && !right) this._walkFrame = 0;
    this._airborne = !this.onGround;

    // Move
    this.pVX = left ? -this.WALK_V : right ? this.WALK_V : 0;
    if (jump && this.onGround) { this.pVY = this.JUMP_V; this.onGround = false; window.ForgeAudio && window.ForgeAudio.sfx('jump'); }
    this.pVY += this.GRAV * dt;
    this.pX  += this.pVX * dt;
    this.pY  += this.pVY * dt;

    // Clamp to world
    if (this.pX < 0) this.pX = 0;
    if (this.pX + this.pW > this.WORLD_W) this.pX = this.WORLD_W - this.pW;

    // Platform collision
    this.onGround = false;
    for (const p of this.platforms) {
      if (this.pX + this.pW > p.x && this.pX < p.x + p.w &&
          this.pY + this.pH > p.y && this.pY + this.pH - this.pVY * dt <= p.y + 2 && this.pVY >= 0) {
        this.pY = p.y - this.pH;
        this.pVY = 0;
        this.onGround = true;
      }
    }

    // Fall death
    if (this.pY > H + 100) { this.loseLife(); return; }

    // Coins
    for (const c of this.coins)
      if (!c.collected && Math.abs(this.pX + this.pW/2 - c.x) < c.r + 18 && Math.abs(this.pY + this.pH/2 - c.y) < c.r + 26) {
        c.collected = true; this.score += 10; window.ForgeAudio && window.ForgeAudio.sfx('coin');
      }

    // Enemies patrol
    for (const e of this.enemies) {
      e.x += e.vx * dt;
      if (e.x < e.px || e.x + e.w > e.px + e.pw) e.vx *= -1;
      // Stomp detection
      const stomped = this.pX + this.pW > e.x && this.pX < e.x + e.w &&
                      this.pY + this.pH > e.y && this.pY + this.pH < e.y + e.h / 2 && this.pVY > 0;
      if (stomped) { e.dead = true; this.score += 50; this.pVY = -500; }
      else if (!e.dead && this.pX + this.pW - 6 > e.x && this.pX + 6 < e.x + e.w &&
               this.pY + this.pH - 4 > e.y && this.pY < e.y + e.h) {
        this.loseLife(); return;
      }
    }
    this.enemies = this.enemies.filter(e => !e.dead);

    // Goal — advance to next level or show Win screen
    const g = this.goal;
    if (g && this.pX + this.pW > g.x && this.pX < g.x + g.w && this.pY + this.pH > g.y && this.pY < g.y + g.h)
      this.nextLevel();

    // Camera follows player
    this.camX = Phaser.Math.Clamp(this.pX - W/2 + this.pW/2, 0, this.WORLD_W - W);

    const total = (window.FORGE_LEVEL_DATA && window.FORGE_LEVEL_DATA.length) || 1;
    const lvlSuffix = total > 1 ? ('  Lv ' + (this._levelIndex + 1) + '/' + total) : '';
    this.scoreTxt.setText('Score: ' + this.score + lvlSuffix);
    this.livesTxt.setText('Lives: ' + this.lives);

    this.draw();
  }

  loseLife() {
    window.ForgeAudio && window.ForgeAudio.sfx('hurt');
    this.lives--;
    if (this.lives <= 0) {
      window.ForgeAudio && window.ForgeAudio.stopMusic();
      window.ForgeAudio && window.ForgeAudio.sfx('gameover');
      this.scene.start('GameOver', { score: this.score });
      return;
    }
    // Respawn at level start position
    this.pX = 60; this.pY = H - 120; this.pVX = 0; this.pVY = 0;
  }

  draw() {
    this.gfx.clear();
    const cx = this.camX;

    // ── Background ──────────────────────────────────────────────────────────
    // Skip gfx fill if a background sprite is already placed as a Phaser image.
    if (!this.textures.exists('spr_bg')) {
      // TODO: draw a parallax sky/theme background
      this.gfx.fillStyle(hexN(CLR_BG));
      this.gfx.fillRect(0, 0, W, H);
    }

    // Platforms
    this.gfx.fillStyle(hexN(CLR_PLATFORM));
    for (const p of this.platforms) this.gfx.fillRect(p.x - cx, p.y, p.w, p.h);

    // Coins
    this.gfx.fillStyle(hexN(CLR_COIN));
    for (const c of this.coins) if (!c.collected) this.gfx.fillCircle(c.x - cx, c.y, c.r);

    // Enemies — use uploaded sprite when available, otherwise coloured rect
    const hasSprEnemy = this.textures.exists('spr_enemy');
    for (const e of this.enemies) {
      if (hasSprEnemy) {
        // Lazy-create per-enemy image objects; cache them on the enemy object
        if (!e._img) {
          e._img = this.add.image(0, 0, 'spr_enemy').setDepth(4);
          e._img.setDisplaySize(e.w * 2.0, e.h * 2.0);
        }
        e._img.setPosition(e.x - cx + e.w / 2, e.y + e.h / 2);
        e._img.setFlipX(e.vx < 0);
      } else {
        this.gfx.fillStyle(hexN(CLR_ENEMY));
        this.gfx.fillRect(e.x - cx, e.y, e.w, e.h);
      }
    }

    // Goal flag
    if (this.goal) {
      this.gfx.fillStyle(hexN(CLR_GOAL));
      this.gfx.fillRect(this.goal.x - cx, this.goal.y, this.goal.w, this.goal.h);
    }

    // ── Player ──────────────────────────────────────────────────────────────
    const px = this.pX - cx;
    const py = this.pY;
    const fr = !!this._facingRight;
    const step = Math.floor(this._walkFrame || 0); // 0 or 1
    const airborne = this._airborne;

    if (this._playerSpr) {
      // ── Sprite path: position the Phaser image over the player hitbox ────
      const jumpKey = 'spr_player_jump';
      const walkKey = 'spr_player_walk';
      const useKey  = (airborne && this.textures.exists(jumpKey))              ? jumpKey
                    : (step === 1 && this.textures.exists(walkKey))            ? walkKey
                    : 'spr_player';
      if (this._playerSpr.texture && this._playerSpr.texture.key !== useKey)
        this._playerSpr.setTexture(useKey);
      this._playerSpr.setPosition(px + this.pW / 2, py + this.pH / 2);
      this._playerSpr.setDisplaySize(this.pW * 2.2, this.pH * 2.0);
      this._playerSpr.setFlipX(!fr);
    } else {
      // ── Shape fallback: direction-aware multi-frame character ─────────────
      // Body
      this.gfx.fillStyle(hexN(CLR_PLAYER));
      this.gfx.fillRect(px + 4, py + 16, 28, 32);
      // Head
      this.gfx.fillStyle(hexN(CLR_PLAYER));
      this.gfx.fillCircle(px + this.pW / 2, py + 10, 12);
      // Eye (direction-dependent)
      this.gfx.fillStyle(0xffffff);
      const eyeOffX = fr ? 6 : -6;
      this.gfx.fillCircle(px + this.pW / 2 + eyeOffX, py + 8, 4);
      this.gfx.fillStyle(0x111111);
      this.gfx.fillCircle(px + this.pW / 2 + eyeOffX + (fr ? 1 : -1), py + 8, 2);
      // Legs (walk animation)
      this.gfx.fillStyle(hexN(CLR_PLAYER));
      if (airborne) {
        this.gfx.fillRect(px + 6,  py + 48, 10, 14);
        this.gfx.fillRect(px + 20, py + 48, 10, 14);
      } else if (step === 1) {
        this.gfx.fillRect(fr ? px + 4  : px + 20, py + 48, 10, 16);
        this.gfx.fillRect(fr ? px + 18 : px + 6,  py + 46, 10, 12);
      } else {
        this.gfx.fillRect(px + 6,  py + 48, 10, 14);
        this.gfx.fillRect(px + 20, py + 48, 10, 14);
      }
    }
  }
}

// ── LEVEL COMPLETE INTERSTITIAL ───────────────────────────────────────────────
class LevelCompleteScene extends Phaser.Scene {
  constructor() { super('LevelComplete'); }
  init(d) { this.levelIndex = d.levelIndex; this.nextIdx = d.nextIdx; this.score = d.score; this.lives = d.lives; }
  create() {
    this.cameras.main.setBackgroundColor('#001220');
    this.add.text(W/2, 220, 'LEVEL COMPLETE!', { fontSize:'38px', color:CLR_COIN, fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 310, 'Score: ' + this.score, { fontSize:'26px', color:'#fff' }).setOrigin(0.5);
    const total = (window.FORGE_LEVEL_DATA && window.FORGE_LEVEL_DATA.length) || 1;
    this.add.text(W/2, 360, 'Level ' + (this.nextIdx + 1) + ' of ' + total, { fontSize:'20px', color:'#aaa' }).setOrigin(0.5);
    this.add.text(W/2, 480, 'Tap to continue', { fontSize:'22px', color:CLR_GOAL }).setOrigin(0.5);
    const self = this;
    this.input.on('pointerdown', () => self.scene.start('Game', { levelIndex: self.nextIdx, score: self.score, lives: self.lives }));
    this.time.delayedCall(5000, () => { if (self.scene.isActive('LevelComplete')) self.scene.start('Game', { levelIndex: self.nextIdx, score: self.score, lives: self.lives }); });
  }
}

// ── WIN SCENE ─────────────────────────────────────────────────────────────────
class WinScene extends Phaser.Scene {
  constructor() { super('Win'); }
  init(d) { this.score = d.score; }
  create() {
    this.cameras.main.setBackgroundColor('#0d1b2a');
    // TODO: themed victory celebration
    this.add.text(W/2, 260, 'YOU WIN!!!', { fontSize:'42px', color:CLR_COIN, fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 340, 'Score: ' + this.score, { fontSize:'28px', color:'#fff' }).setOrigin(0.5);
    this.add.text(W/2, 460, 'Tap to Play Again', { fontSize:'22px', color:'#aaa' }).setOrigin(0.5);
    this.input.on('pointerdown', () => this.scene.start('Game'));
  }
}

// ── GAME OVER ─────────────────────────────────────────────────────────────────
class GameOverScene extends Phaser.Scene {
  constructor() { super('GameOver'); }
  init(d) { this.score = d.score; }
  create() {
    this.cameras.main.setBackgroundColor('#1a0000');
    this.add.text(W/2, 280, 'GAME OVER', { fontSize:'42px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 360, 'Score: ' + this.score, { fontSize:'28px', color:CLR_COIN }).setOrigin(0.5);
    this.add.text(W/2, 460, 'Tap to Retry', { fontSize:'22px', color:'#aaa' }).setOrigin(0.5);
    this.input.on('pointerdown', () => this.scene.start('Game'));
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  width:  window.FORGE_VIRTUAL_W || W,
  height: window.FORGE_VIRTUAL_H || H,
  backgroundColor: CLR_BG,
  scene: [MenuScene, GameScene, LevelCompleteScene, WinScene, GameOverScene],
  scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.CENTER_BOTH },
});
`.trim();
