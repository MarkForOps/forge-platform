/**
 * Endless Runner engine template for GPT-4.1.
 * Provides the system prompt and Phaser.js scaffold.
 */

export const RUNNER_SYSTEM_PROMPT = `You are an expert Phaser 3 game developer.
Complete the endless runner scaffold below by filling in every TODO section.
Adapt all colours, names, theme text, and character/obstacle descriptions from the GDD.
RULES:
- Output ONLY raw JavaScript — no markdown fences, no explanation.
- Keep every line of the scaffold. Add code where marked TODO.
- Canvas 480x800, Phaser.AUTO renderer.
- Use coloured shapes for all entities. The preload() method already handles custom sprites — do NOT remove it.
- The game must be fully playable: main menu → running → game over → restart.

CUSTOM SPRITES — window.FORGE_SPRITES is pre-populated with uploaded art URLs:
  { player: { idle, walk }, background: { layer1 } }
The scaffold's preload() already loads these. drawPlayer() and drawBackground() check for sprites first
and fall back to shapes when none are uploaded — keep this logic intact.`;

export const RUNNER_SCAFFOLD = `
// ── CONFIG ──────────────────────────────────────────────────────────────────
const W = 480, H = 800;
const GROUND_Y = 650;
const START_SPEED = 280;   // px/s
const MAX_SPEED   = 700;
const SPEED_INC   = 6;     // px/s per second
const JUMP_VEL    = -780;
const GRAVITY     = 1800;
const TILE_W      = 40;

// TODO: set these from GDD (artStyle colours)
const CLR_BG      = '#1a1a2e';   // background
const CLR_GROUND  = '#16213e';   // ground strip
const CLR_PLAYER  = '#e94560';   // player rect
const CLR_OBS     = '#0f3460';   // obstacle
const CLR_COIN    = '#f5a623';   // collectible

// ── MAIN MENU SCENE ──────────────────────────────────────────────────────────
class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  create() {
    this.cameras.main.setBackgroundColor(CLR_BG);
    // TODO: draw theme-appropriate title text and a brief description
    this.add.text(W/2, 280, 'GAME TITLE', { fontSize:'42px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 370, 'Tap or SPACE to start', { fontSize:'22px', color:'#aaa' }).setOrigin(0.5);
    // TODO: add a small animated logo shape that reflects the theme
    this.input.on('pointerdown', () => this.scene.start('Game'));
    this.input.keyboard.on('keydown-SPACE', () => this.scene.start('Game'));
  }
}

// ── GAME SCENE ────────────────────────────────────────────────────────────────
class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  preload() {
    // Load custom sprites uploaded in the Forge Studio (URLs injected by build pipeline).
    const S = window.FORGE_SPRITES || {};
    if (S.player) {
      if (S.player.idle) this.load.image('spr_player',      S.player.idle);
      if (S.player.walk) this.load.image('spr_player_walk', S.player.walk);
    }
    if (S.background && S.background.layer1) this.load.image('spr_bg', S.background.layer1);
    else if (window.FORGE_BG_URL)             this.load.image('spr_bg', window.FORGE_BG_URL);
  }

  create() {
    this.speed     = START_SPEED;
    this.elapsed   = 0;
    this.score     = 0;
    this.alive     = true;
    this.worldX    = 0;

    // Player
    this.playerX   = 90;
    this.playerY   = GROUND_Y - 60;
    this.playerVY  = 0;
    this.onGround  = true;
    this.playerW   = 44;
    this.playerH   = 60;

    // Obstacles & coins
    this.obstacles   = [];
    this.coins       = [];
    this.nextObsX    = W + 300;
    this.nextCoinX   = W + 150;

    // Parallax layers: array of { x, speed, drawFn }
    // TODO: add 2-3 parallax layers that match the theme (distant hills, clouds, etc.)
    this.parallax = [];

    // Graphics object
    this.gfx = this.add.graphics();
    // Start background music
    window.ForgeAudio && window.ForgeAudio.startMusic();

    // ── Sprite objects (used when custom art is uploaded) ───────────────────
    if (this.textures.exists('spr_bg'))
      this.add.image(W/2, H/2, 'spr_bg').setDisplaySize(W, H).setDepth(-10);
    this._playerSpr = this.textures.exists('spr_player')
      ? this.add.image(this.playerX + this.playerW / 2, this.playerY + this.playerH / 2, 'spr_player')
          .setDisplaySize(this.playerW * 2.0, this.playerH * 2.0).setDepth(5)
      : null;
    // ────────────────────────────────────────────────────────────────────────

    // HUD
    this.scoreTxt = this.add.text(W/2, 30, '0', { fontSize:'34px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5, 0);
    this.hiTxt    = this.add.text(W/2, 68, 'BEST: 0', { fontSize:'16px', color:'#aaa' }).setOrigin(0.5, 0);
    this.hiScore  = parseInt(localStorage.getItem('runnerHi') || '0');
    this.hiTxt.setText('BEST: ' + this.hiScore);

    // Input
    this.input.on('pointerdown', () => this.jump());
    this.input.keyboard.on('keydown-SPACE', () => this.jump());
    this.input.keyboard.on('keydown-UP',    () => this.jump());
  }

  jump() {
    if (!this.alive) { this.scene.start('Game'); return; }
    if (this.onGround) { this.playerVY = JUMP_VEL; this.onGround = false; }
  }

  spawnObstacle() {
    // TODO: choose from 2-3 obstacle types that match the GDD theme
    // Each obstacle: { x, y, w, h, color }
    const types = [
      { w: 32, h: 64, color: CLR_OBS },   // tall
      { w: 56, h: 36, color: CLR_OBS },   // wide
    ];
    const t = Phaser.Utils.Array.GetRandom(types);
    this.obstacles.push({ x: this.nextObsX, y: GROUND_Y - t.h, w: t.w, h: t.h, color: t.color });
    this.nextObsX += Phaser.Math.Between(380, 700);
  }

  spawnCoin() {
    const y = GROUND_Y - Phaser.Math.Between(80, 200);
    this.coins.push({ x: this.nextCoinX, y, r: 10, color: CLR_COIN, collected: false });
    this.nextCoinX += Phaser.Math.Between(300, 550);
  }

  update(time, delta) {
    const dt = delta / 1000;
    if (!this.alive) return;

    this.elapsed  += dt;
    this.speed     = Math.min(MAX_SPEED, START_SPEED + SPEED_INC * this.elapsed);
    const dx       = this.speed * dt;
    this.worldX   += dx;
    this.score     = Math.floor(this.worldX / 10);

    // Gravity
    this.playerVY += GRAVITY * dt;
    this.playerY  += this.playerVY * dt;
    if (this.playerY >= GROUND_Y - this.playerH) {
      this.playerY = GROUND_Y - this.playerH;
      this.playerVY = 0;
      this.onGround = true;
    }

    // Scroll obstacles & coins
    for (const o of this.obstacles) o.x -= dx;
    for (const c of this.coins)     c.x -= dx;
    this.obstacles = this.obstacles.filter(o => o.x + o.w > -50);
    this.coins     = this.coins.filter(c => !c.collected && c.x + c.r > -50);

    // Spawn
    if (this.worldX + W >= this.nextObsX) this.spawnObstacle();
    if (this.worldX + W >= this.nextCoinX) this.spawnCoin();

    // Collision — obstacle
    for (const o of this.obstacles) {
      if (this.playerX + this.playerW - 8 > o.x &&
          this.playerX + 8 < o.x + o.w &&
          this.playerY + this.playerH - 4 > o.y &&
          this.playerY < o.y + o.h) {
        this.gameOver();
        return;
      }
    }

    // Collision — coins
    for (const c of this.coins) {
      if (!c.collected && Phaser.Math.Distance.Between(
            this.playerX + this.playerW/2, this.playerY + this.playerH/2, c.x, c.y) < c.r + 22) {
        c.collected = true;
        this.score += 15;
        window.ForgeAudio && window.ForgeAudio.sfx('coin');
      }
    }

    // HUD
    this.scoreTxt.setText(this.score.toString());

    // DRAW
    this.gfx.clear();
    this.drawBackground();
    this.drawGround();
    // TODO: draw parallax layers
    this.drawObstacles();
    this.drawCoins();
    this.drawPlayer();
  }

  drawBackground() {
    // Skip gfx fill if a background sprite is placed as a Phaser image (depth -10).
    if (!this.textures.exists('spr_bg')) {
      this.gfx.fillStyle(parseInt(CLR_BG.replace('#',''), 16));
      this.gfx.fillRect(0, 0, W, H);
      // TODO: draw theme-appropriate background elements (stars, clouds, hills, etc.)
    }
  }

  drawGround() {
    this.gfx.fillStyle(parseInt(CLR_GROUND.replace('#',''), 16));
    this.gfx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    // TODO: add a contrasting ground line and theme-appropriate ground texture
  }

  drawPlayer() {
    if (this._playerSpr) {
      // ── Sprite path ────────────────────────────────────────────────────────
      // Swap to walk texture when running (and it's available)
      const walkKey = 'spr_player_walk';
      const useKey  = (this.onGround && this.textures.exists(walkKey)) ? walkKey : 'spr_player';
      if (this._playerSpr.texture && this._playerSpr.texture.key !== useKey)
        this._playerSpr.setTexture(useKey);
      this._playerSpr.setPosition(this.playerX + this.playerW / 2, this.playerY + this.playerH / 2);
    } else {
      // ── Shape fallback ────────────────────────────────────────────────────
      // TODO: draw the player character as coloured shapes matching the theme
      this.gfx.fillStyle(parseInt(CLR_PLAYER.replace('#',''), 16));
      this.gfx.fillRect(this.playerX, this.playerY, this.playerW, this.playerH);
    }
  }

  drawObstacles() {
    for (const o of this.obstacles) {
      // TODO: draw each obstacle as themed shapes
      this.gfx.fillStyle(parseInt(o.color.replace('#',''), 16));
      this.gfx.fillRect(o.x, o.y, o.w, o.h);
    }
  }

  drawCoins() {
    for (const c of this.coins) {
      if (c.collected) continue;
      this.gfx.fillStyle(parseInt(c.color.replace('#',''), 16));
      this.gfx.fillCircle(c.x, c.y, c.r);
    }
  }

  gameOver() {
    this.alive = false;
    window.ForgeAudio && window.ForgeAudio.stopMusic();
    window.ForgeAudio && window.ForgeAudio.sfx('hurt');
    setTimeout(function() { window.ForgeAudio && window.ForgeAudio.sfx('gameover'); }, 400);
    if (this.score > this.hiScore) {
      this.hiScore = this.score;
      localStorage.setItem('runnerHi', this.hiScore);
    }
    this.scene.launch('GameOver', { score: this.score, best: this.hiScore });
  }
}

// ── GAME OVER SCENE ───────────────────────────────────────────────────────────
class GameOverScene extends Phaser.Scene {
  constructor() { super('GameOver'); }
  init(d) { this.finalScore = d.score; this.best = d.best; }
  create() {
    this.add.rectangle(W/2, H/2, W, H, 0x000000, 0.7);
    // TODO: draw themed game-over message
    this.add.text(W/2, 280, 'GAME OVER', { fontSize:'40px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 350, 'Score: ' + this.finalScore, { fontSize:'28px', color:'#f5a623' }).setOrigin(0.5);
    this.add.text(W/2, 400, 'Best:  ' + this.best,       { fontSize:'22px', color:'#aaa'    }).setOrigin(0.5);
    this.add.text(W/2, 490, 'Tap to Restart',            { fontSize:'22px', color:'#fff'    }).setOrigin(0.5);
    this.input.on('pointerdown', () => { this.scene.stop(); this.scene.start('Game'); });
    this.input.keyboard.on('keydown-SPACE', () => { this.scene.stop(); this.scene.start('Game'); });
  }
}

// ── BOOT ─────────────────────────────────────────────────────────────────────
new Phaser.Game({
  type: Phaser.AUTO,
  width: W, height: H,
  backgroundColor: CLR_BG,
  scene: [MenuScene, GameScene, GameOverScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  parent: document.body,
});
`.trim();
