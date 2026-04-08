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
- Do NOT remove or modify ColdOpenScene or the DailyReward popup — they are pre-built retention systems.
- CRITICAL — Phaser 3 Graphics API ONLY. These Canvas 2D methods DO NOT EXIST on Phaser Graphics objects and will crash the game:
  save(), restore(), translate(), scale(), rotate(), createLinearGradient(), createRadialGradient(),
  setTransform(), resetTransform(), drawImage(), clip(), getContext().
- Always use ABSOLUTE canvas coordinates. Never use translate() to offset drawing.
- For gradients use fillGradientStyle(topLeft, topRight, bottomLeft, bottomRight, alpha) then fillRect().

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

// ── DAILY REWARD ──────────────────────────────────────────────────────────────
const DailyReward = {
  KEY: 'forge_daily',
  REWARDS: [
    { day:1, label:'50 coins',      coins:50  },
    { day:2, label:'100 coins',     coins:100 },
    { day:3, label:'Level hint',    coins:0   },
    { day:4, label:'150 coins',     coins:150 },
    { day:5, label:'200 coins',     coins:200 },
    { day:6, label:'2 level hints', coins:0   },
    { day:7, label:'Extra life! 🎉', coins:0  },
  ],
  check() {
    const s = this._s(); const now = Date.now();
    if (!s.lastClaim) return this.REWARDS[0];
    const daysSince = Math.floor((now - s.lastClaim) / 86400000);
    if (daysSince < 1) return null;
    const day = daysSince === 1 ? (s.streakDay % 7) + 1 : 1;
    return this.REWARDS[day - 1];
  },
  claim() {
    const r = this.check(); if (!r) return null;
    localStorage.setItem(this.KEY, JSON.stringify({ lastClaim: Date.now(), streakDay: r.day }));
    return r;
  },
  _s() { try { return JSON.parse(localStorage.getItem(this.KEY)||'{}'); } catch { return {}; } },
};

// ── COLD OPEN (first launch only) ─────────────────────────────────────────────
class ColdOpenScene extends Phaser.Scene {
  constructor() { super('ColdOpen'); }
  create() {
    if (localStorage.getItem('forge_cold_open_seen')) { this.scene.start('Menu'); return; }
    localStorage.setItem('forge_cold_open_seen', '1');

    this.cameras.main.setBackgroundColor(CLR_BG);
    this._t = 0; this._phase = 'fade-in'; this._hasSkip = false;

    this.overlay = this.add.graphics().setDepth(15);
    if (this.textures.exists('spr_bg'))
      this.add.image(W/2, H/2, 'spr_bg').setDisplaySize(W, H).setDepth(-10);

    // Ground
    const G = this.add.graphics();
    G.fillStyle(0x223344); G.fillRect(0, GROUND_Y, W, H - GROUND_Y);

    // Player sprite at start position
    this._plr = this.textures.exists('spr_player')
      ? this.add.image(90, GROUND_Y - 30, 'spr_player').setDepth(5).setDisplaySize(44, 60)
      : null;

    this._startTxt = this.add.text(W/2, H*0.55, 'TAP TO START', { fontSize:'22px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5).setAlpha(0).setDepth(20);
    this._skipTxt  = this.add.text(W-20, H-20, 'Skip →', { fontSize:'13px', color:'rgba(255,255,255,0.4)' }).setOrigin(1,1).setAlpha(0).setDepth(20);

    this.input.on('pointerdown', () => this._end());
    this.input.keyboard.on('keydown-SPACE', () => this._end());
  }

  preload() {
    const S = window.FORGE_SPRITES || {};
    if (S.player && S.player.idle && !this.textures.exists('spr_player'))
      this.load.image('spr_player', S.player.idle);
    if (S.background && S.background.layer1 && !this.textures.exists('spr_bg'))
      this.load.image('spr_bg', S.background.layer1);
  }

  _end() { this.scene.start('Game'); }

  update(_, delta) {
    this._t += delta / 1000;
    if (!this._hasSkip && this._t > 2) { this._hasSkip = true; this._skipTxt.setAlpha(1); }
    if (this._phase === 'fade-in' && this._t > 1.2) this._phase = 'prompt';
    if (this._phase === 'prompt' && this._t > 8) this._end();

    this.overlay.clear();
    if (this._phase === 'fade-in') {
      this.overlay.fillStyle(0x000000, Math.max(0, 1 - this._t / 1.2));
      this.overlay.fillRect(0, 0, W, H);
    }
    // Runner character "running in place" bob
    if (this._plr) {
      const bob = Math.sin(this._t * 12) * 3;
      this._plr.setY(GROUND_Y - 30 + bob);
    }
    const pulse = 0.7 + 0.3 * Math.sin(this._t * 3);
    this._startTxt.setAlpha(this._phase === 'prompt' ? pulse : 0);
  }
}

// ── MAIN MENU SCENE ──────────────────────────────────────────────────────────
class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  create() {
    this.cameras.main.setBackgroundColor(CLR_BG);
    // TODO: draw theme-appropriate title text and a brief description
    this.add.text(W/2, 280, 'GAME TITLE', { fontSize:'42px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 370, 'Tap or SPACE to start', { fontSize:'22px', color:'#aaa' }).setOrigin(0.5);
    // TODO: add a small animated logo shape that reflects the theme

    // ── Daily Reward popup ───────────────────────────────────────────────────
    const reward = DailyReward.check();
    this._rewardOpen = !!reward;
    if (reward) {
      const popY = H - 190;
      const popBg = this.add.graphics();
      popBg.fillStyle(0x0a1a30, 0.95); popBg.fillRoundedRect(36, popY, W-72, 150, 12);
      popBg.lineStyle(2, 0xf5a623, 1);  popBg.strokeRoundedRect(36, popY, W-72, 150, 12);
      this.add.text(W/2, popY+20, '🎁  Daily Reward — Day ' + reward.day, { fontSize:'15px', color:'#f5a623', fontStyle:'bold' }).setOrigin(0.5);
      this.add.text(W/2, popY+52, reward.label, { fontSize:'22px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
      const claimBtn = this.add.text(W/2-52, popY+100, '✓ Claim', { fontSize:'15px', color:'#fff', backgroundColor:'#22c55e', padding:{x:16,y:8} }).setOrigin(0.5).setInteractive({ useHandCursor:true });
      const laterBtn = this.add.text(W/2+52, popY+100, 'Later',   { fontSize:'15px', color:'#aaa', backgroundColor:'rgba(255,255,255,0.1)', padding:{x:14,y:8} }).setOrigin(0.5).setInteractive({ useHandCursor:true });
      const closeAll = () => { this._rewardOpen = false; popBg.destroy(); claimBtn.destroy(); laterBtn.destroy(); };
      claimBtn.on('pointerdown', () => { DailyReward.claim(); closeAll(); });
      laterBtn.on('pointerdown', closeAll);
    }

    this.input.on('pointerdown', () => { if (!this._rewardOpen) this.scene.start('Game'); });
    this.input.keyboard.on('keydown-SPACE', () => { if (!this._rewardOpen) this.scene.start('Game'); });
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
      ? this.add.image(this.playerX + this.playerW / 2, this.playerY + this.playerH / 2, 'spr_player').setDepth(5)
      : null;
    // Squash/stretch state for single-frame sprite animation
    this._strideT   = 0;   // accumulates time for stride rhythm
    this._landTimer = 0;   // counts down after landing (ms)
    this._wasOnGround = true;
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
      if (!this.onGround) this._landTimer = 110; // just landed — trigger squash
      this.onGround = true;
    }
    if (this._landTimer > 0) this._landTimer -= delta;
    if (this.onGround) this._strideT += delta;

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
      // ── Sprite path: squash/stretch to simulate animation from one frame ───
      const walkKey = 'spr_player_walk';
      const useKey  = (this.onGround && this.textures.exists(walkKey)) ? walkKey : 'spr_player';
      if (this._playerSpr.texture && this._playerSpr.texture.key !== useKey)
        this._playerSpr.setTexture(useKey);

      const baseW = this.playerW * 2.0;
      const baseH = this.playerH * 2.0;
      let sx = 1, sy = 1, angle = 0;

      if (this._landTimer > 0) {
        // Brief squash on landing
        const t = this._landTimer / 110;
        sx = 1 + t * 0.22; sy = 1 - t * 0.18;
      } else if (!this.onGround) {
        // Airborne: stretch upward + backward lean (player jumping)
        const rise = Math.max(0, -this.playerVY / Math.abs(JUMP_VEL));
        sy = 1 + rise * 0.20; sx = 1 - rise * 0.10;
        angle = -8; // lean back against the jump direction
      } else {
        // Running stride: subtle bounce squash at each footfall (~2 strides/s)
        const phase = Math.abs(Math.sin(this._strideT * 0.007));
        sx = 1 + phase * 0.04; sy = 1 - phase * 0.06;
        angle = 5; // constant forward lean while running
      }

      this._playerSpr.setDisplaySize(baseW * sx, baseH * sy);
      this._playerSpr.setAngle(angle);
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
  scene: [ColdOpenScene, MenuScene, GameScene, GameOverScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  parent: document.body,
});
`.trim();
