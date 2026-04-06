/** Generic arcade fallback for genres that don't have a dedicated engine. */

export const ARCADE_SYSTEM_PROMPT = `You are an expert Phaser 3 game developer.
Complete the arcade scaffold below by filling in every TODO section.
Adapt all colours, names, and mechanics entirely from the GDD.
RULES:
- Output ONLY raw JavaScript — no markdown fences, no explanation.
- Keep every line of the scaffold. Add code where marked TODO.
- Canvas 480x800, Phaser.AUTO renderer.
- Use coloured shapes/rects/circles for all entities. The preload() method handles custom sprites — do NOT remove it.
- Must include: main menu, game loop, score, lives/timer, game over with restart.

CUSTOM SPRITES — window.FORGE_SPRITES may contain { player: { idle }, background: { layer1 } }.
The scaffold's preload() loads these; use this.textures.exists() to swap sprites for shapes in draw().`;

export const ARCADE_SCAFFOLD = `
const W = 480, H = 800;

// TODO: set all colours from GDD artStyle
const CLR_BG     = '#0f0e17';
const CLR_PLAYER = '#ff8906';
const CLR_ENEMY  = '#e53170';
const CLR_PICKUP = '#f2e9e4';

function hexN(h) { return parseInt(h.replace('#',''), 16); }

// ── MENU ──────────────────────────────────────────────────────────────────────
class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  create() {
    this.cameras.main.setBackgroundColor(CLR_BG);
    // TODO: draw title from GDD, short tagline, and instructions
    this.add.text(W/2, 260, 'GAME TITLE', { fontSize:'44px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 360, 'Tap or SPACE to start', { fontSize:'22px', color:'#aaa' }).setOrigin(0.5);
    this.input.on('pointerdown', () => this.scene.start('Game'));
    this.input.keyboard.on('keydown-SPACE', () => this.scene.start('Game'));
  }
}

// ── GAME SCENE ────────────────────────────────────────────────────────────────
class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  preload() {
    const S = window.FORGE_SPRITES || {};
    if (S.player && S.player.idle)            this.load.image('spr_player', S.player.idle);
    if (S.background && S.background.layer1)  this.load.image('spr_bg', S.background.layer1);
    else if (window.FORGE_BG_URL)             this.load.image('spr_bg', window.FORGE_BG_URL);
  }

  create() {
    this.score    = 0;
    this.lives    = 3;
    this.elapsed  = 0;
    this.entities = [];   // all active game objects
    this.pickups  = [];

    this.gfx = this.add.graphics();

    // Sprite objects (used when custom art is uploaded)
    if (this.textures.exists('spr_bg'))
      this.add.image(W/2, H/2, 'spr_bg').setDisplaySize(W, H).setDepth(-10);
    this._playerSpr = this.textures.exists('spr_player')
      ? this.add.image(W/2, H - 80, 'spr_player').setDisplaySize(44 * 2, 44 * 2).setDepth(5)
      : null;

    this.scoreTxt = this.add.text(W/2, 20, 'Score: 0', { fontSize:'26px', color:'#fff' }).setOrigin(0.5, 0);
    this.livesTxt = this.add.text(W-10, 20, '❤❤❤', { fontSize:'22px', color:'#f00' }).setOrigin(1, 0);

    // TODO: implement the core game loop driven by the GDD coreLoop field.
    // Examples:
    //   - Shoot-em-up: player at bottom fires bullets upward at descending enemies
    //   - Avoid game:  player dodges falling obstacles
    //   - Collection:  player moves to grab pickups before timer runs out
    //   - Breakout:    ball + paddle + bricks

    // Player setup
    this.pX = W/2; this.pY = H - 80; this.pW = 44; this.pH = 44;
    this.pVX = 0;  this.pVY = 0;

    this.cursors = this.input.keyboard.createCursorKeys();
    this.input.on('pointermove', (p) => { this.pX = Phaser.Math.Clamp(p.x, this.pW/2, W - this.pW/2); });

    this.spawnTimer = 0;
  }

  update(time, delta) {
    const dt = delta / 1000;
    this.elapsed += dt;

    // Player movement (keyboard)
    if (this.cursors.left.isDown)  this.pX = Math.max(this.pW/2, this.pX - 300 * dt);
    if (this.cursors.right.isDown) this.pX = Math.min(W - this.pW/2, this.pX + 300 * dt);

    // TODO: implement spawning logic matching the GDD coreLoop
    this.spawnTimer += dt;
    if (this.spawnTimer > Math.max(0.6, 1.8 - this.elapsed * 0.02)) {
      this.spawnTimer = 0;
      this.spawnEntity();
    }

    // TODO: move entities, detect collisions, update score / lives
    for (const e of this.entities) {
      e.y += e.speed * dt;
      // Check hit with player
      if (Math.abs(e.x - this.pX) < (this.pW/2 + e.r) && Math.abs(e.y - this.pY) < (this.pH/2 + e.r)) {
        e.hit = true;
        if (e.friendly) { this.score += 10; }
        else { this.lives--; this.livesTxt.setText('❤'.repeat(Math.max(0, this.lives))); }
        if (this.lives <= 0) { this.scene.start('GameOver', { score: this.score }); return; }
      }
    }
    this.entities = this.entities.filter(e => !e.hit && e.y < H + 60);

    this.scoreTxt.setText('Score: ' + this.score + ' · ' + Math.floor(this.elapsed) + 's');
    this.draw();
  }

  spawnEntity() {
    // TODO: replace with GDD-specific entity types (enemies, obstacles, collectibles)
    const friendly = Math.random() < 0.3;
    this.entities.push({
      x: Phaser.Math.Between(30, W - 30),
      y: -30,
      r: friendly ? 14 : 20,
      speed: Phaser.Math.Between(140, 280 + this.elapsed * 3),
      friendly,
      color: friendly ? CLR_PICKUP : CLR_ENEMY,
    });
  }

  draw() {
    this.gfx.clear();

    // Background (skip gfx fill if background sprite is in use)
    if (!this.textures.exists('spr_bg')) {
      // TODO: draw a themed background (stars, waves, patterns, etc.)
      this.gfx.fillStyle(hexN(CLR_BG));
      this.gfx.fillRect(0, 0, W, H);
    }

    // Entities
    for (const e of this.entities) {
      this.gfx.fillStyle(hexN(e.color));
      this.gfx.fillCircle(e.x, e.y, e.r);
    }

    // Player — sprite or shape fallback
    if (this._playerSpr) {
      this._playerSpr.setPosition(this.pX, this.pY);
    } else {
      // TODO: draw themed player character
      this.gfx.fillStyle(hexN(CLR_PLAYER));
      this.gfx.fillRect(this.pX - this.pW/2, this.pY - this.pH/2, this.pW, this.pH);
    }
  }
}

// ── GAME OVER ─────────────────────────────────────────────────────────────────
class GameOverScene extends Phaser.Scene {
  constructor() { super('GameOver'); }
  init(d) { this.score = d.score; }
  create() {
    this.cameras.main.setBackgroundColor(CLR_BG);
    this.add.text(W/2, 280, 'GAME OVER', { fontSize:'42px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 360, 'Score: ' + this.score, { fontSize:'28px', color:CLR_PICKUP }).setOrigin(0.5);
    this.add.text(W/2, 460, 'Tap to Retry', { fontSize:'22px', color:'#aaa' }).setOrigin(0.5);
    this.input.on('pointerdown', () => this.scene.start('Game'));
  }
}

new Phaser.Game({
  type: Phaser.AUTO, width: W, height: H,
  backgroundColor: CLR_BG,
  scene: [MenuScene, GameScene, GameOverScene],
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
});
`.trim();
