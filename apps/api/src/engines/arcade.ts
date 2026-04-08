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
- Do NOT remove or modify ColdOpenScene, DailyReward, or ForgeAudio calls — they are pre-built systems.
- CRITICAL — Phaser 3 Graphics API ONLY. These Canvas 2D methods DO NOT EXIST on Phaser Graphics objects and will crash the game:
  save(), restore(), translate(), scale(), rotate(), createLinearGradient(), createRadialGradient(),
  setTransform(), resetTransform(), drawImage(), clip(), getContext().
- Always use ABSOLUTE canvas coordinates. Never use translate() to offset drawing.
- For gradients use fillGradientStyle(topLeft, topRight, bottomLeft, bottomRight, alpha) then fillRect().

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

// ── DAILY REWARD ──────────────────────────────────────────────────────────────
const DailyReward = {
  KEY: 'forge_daily',
  REWARDS: [
    { day:1, label:'50 coins',      coins:50  },
    { day:2, label:'100 coins',     coins:100 },
    { day:3, label:'Extra life',    coins:0   },
    { day:4, label:'150 coins',     coins:150 },
    { day:5, label:'200 coins',     coins:200 },
    { day:6, label:'2 extra lives', coins:0   },
    { day:7, label:'Score boost! 🎉',coins:0  },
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

    this._titleTxt = this.add.text(W/2, H*0.35, 'A new challenge awaits...', {
      fontSize:'24px', color:'#fff', fontStyle:'italic'
    }).setOrigin(0.5).setAlpha(0).setDepth(10);

    this._startTxt = this.add.text(W/2, H*0.62, 'TAP TO START', {
      fontSize:'24px', color:CLR_PICKUP, fontStyle:'bold'
    }).setOrigin(0.5).setAlpha(0).setDepth(20);
    this._skipTxt = this.add.text(W-20, H-20, 'Skip →', {
      fontSize:'13px', color:'rgba(255,255,255,0.4)'
    }).setOrigin(1,1).setAlpha(0).setDepth(20);

    this.input.on('pointerdown', () => this._end());
    this.input.keyboard.on('keydown-SPACE', () => this._end());
  }
  preload() {
    const S = window.FORGE_SPRITES || {};
    if (S.background && S.background.layer1 && !this.textures.exists('spr_bg'))
      this.load.image('spr_bg', S.background.layer1);
  }
  _end() { this.scene.start('Menu'); }
  update(_, delta) {
    this._t += delta / 1000;
    if (this._phase === 'fade-in' && this._t > 1.5) this._phase = 'reveal';
    if (this._phase === 'reveal'   && this._t > 3.5) this._phase = 'prompt';
    if (this._phase === 'prompt'   && this._t > 9.0) this._end();
    if (!this._hasSkip && this._t > 2.5) { this._hasSkip = true; this._skipTxt.setAlpha(1); }
    const showTitle = this._phase !== 'fade-in';
    this._titleTxt.setAlpha(showTitle ? Math.min(1, (this._t-1.5)/0.6) : 0);
    this._startTxt.setAlpha(this._phase === 'prompt' ? 0.7+0.3*Math.sin(this._t*3) : 0);
    this.overlay.clear();
    if (this._phase === 'fade-in') {
      this.overlay.fillStyle(0x000000, Math.max(0, 1-this._t/1.5));
      this.overlay.fillRect(0, 0, W, H);
    }
  }
}

// ── MENU ──────────────────────────────────────────────────────────────────────
class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  create() {
    this.cameras.main.setBackgroundColor(CLR_BG);
    window.ForgeAudio && window.ForgeAudio.startMusic();
    // TODO: draw title from GDD, short tagline, and instructions
    this.add.text(W/2, 260, 'GAME TITLE', { fontSize:'44px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 360, 'Tap or SPACE to start', { fontSize:'22px', color:'#aaa' }).setOrigin(0.5);

    // ── Daily Reward popup ───────────────────────────────────────────────────
    const reward = DailyReward.check();
    this._rewardOpen = !!reward;
    if (reward) {
      const popY = H - 190;
      const popBg = this.add.graphics();
      popBg.fillStyle(0x0a0a1a, 0.95); popBg.fillRoundedRect(36, popY, W-72, 150, 12);
      popBg.lineStyle(2, hexN(CLR_PICKUP), 1); popBg.strokeRoundedRect(36, popY, W-72, 150, 12);
      this.add.text(W/2, popY+20, '🎁  Daily Reward — Day '+(DailyReward.REWARDS.indexOf(reward)+1), { fontSize:'15px', color:CLR_PICKUP, fontStyle:'bold' }).setOrigin(0.5);
      this.add.text(W/2, popY+52, reward.label, { fontSize:'22px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
      const claimBtn = this.add.text(W/2-52, popY+100, '✓ Claim', { fontSize:'15px', color:'#fff', backgroundColor:'#22c55e', padding:{x:16,y:8} }).setOrigin(0.5).setInteractive({ useHandCursor:true });
      const laterBtn = this.add.text(W/2+52, popY+100, 'Later',   { fontSize:'15px', color:'#aaa', backgroundColor:'rgba(255,255,255,0.1)', padding:{x:14,y:8} }).setOrigin(0.5).setInteractive({ useHandCursor:true });
      const close = () => { this._rewardOpen = false; popBg.destroy(); claimBtn.destroy(); laterBtn.destroy(); };
      claimBtn.on('pointerdown', () => { DailyReward.claim(); close(); });
      laterBtn.on('pointerdown', close);
    }

    this.input.on('pointerdown', () => { if (!this._rewardOpen) this.scene.start('Game'); });
    this.input.keyboard.on('keydown-SPACE', () => { if (!this._rewardOpen) this.scene.start('Game'); });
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
        if (e.friendly) {
          this.score += 10;
          window.ForgeAudio && window.ForgeAudio.sfx('coin');
        } else {
          this.lives--;
          window.ForgeAudio && window.ForgeAudio.sfx('hurt');
          this.livesTxt.setText('❤'.repeat(Math.max(0, this.lives)));
        }
        if (this.lives <= 0) {
          window.ForgeAudio && window.ForgeAudio.sfx('gameover');
          this.scene.start('GameOver', { score: this.score }); return;
        }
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
  scene: [ColdOpenScene, MenuScene, GameScene, GameOverScene],
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
});
`.trim();
