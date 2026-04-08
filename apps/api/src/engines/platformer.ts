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
- Do NOT remove or modify ColdOpenScene, SaveManager, DailyReward, or LevelCompleteScene — they are pre-built retention systems.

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

// ── SAVE MANAGER ──────────────────────────────────────────────────────────────
const SaveManager = {
  KEY: 'forge_save',
  get() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}'); } catch { return {}; } },
  set(data) { try { const s = this.get(); localStorage.setItem(this.KEY, JSON.stringify({...s,...data})); } catch {} },
  getLevelStars(idx) { return ((this.get().levelStars) || [])[idx] || 0; },
  setLevelStars(idx, stars) {
    const s = this.get(); const ls = s.levelStars || [];
    if (stars > (ls[idx] || 0)) { ls[idx] = stars; this.set({ levelStars: ls }); }
  },
  getTotalStars() { return ((this.get().levelStars) || []).reduce((a,b) => a+b, 0); },
};

// ── AUTOSAVE MANAGER (Spec 29) ────────────────────────────────────────────────
// Saves mid-level progress every 15 s + on checkpoint + on app background.
// On next boot the Menu scene checks for a resumable save and prompts the player.
const AutosaveManager = {
  KEY:      'forge_autosave',
  CKPT_KEY: 'forge_checkpoint',
  INTERVAL: 15000,
  _state:   {},
  _timer:   null,
  _projectId: (window.FORGE_GAME_ID || 'forge'),

  startLevel(levelId) {
    this._state = { projectId: this._projectId, levelId, score: 0,
      collectiblesGathered: [], enemiesDefeated: [],
      checkpointReached: null, elapsedMs: 0, savedAt: Date.now() };
    if (this._timer) clearInterval(this._timer);
    this._timer = setInterval(() => this.save(), this.INTERVAL);
    // Save when tab is hidden (phone locked, app switched)
    document.addEventListener('visibilitychange', this._onVisibility);
    window.addEventListener('beforeunload', () => this.save());
  },

  update(partial) { Object.assign(this._state, partial, { savedAt: Date.now() }); },

  checkpoint(col) { this._state.checkpointReached = col; this.save(); },

  clearLevel() {
    localStorage.removeItem(this.KEY);
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    document.removeEventListener('visibilitychange', this._onVisibility);
    this._state = {};
  },

  save() {
    if (!this._state.levelId) return;
    try { localStorage.setItem(this.KEY, JSON.stringify(this._state)); }
    catch { localStorage.removeItem(this.KEY); } // storage full — drop gracefully
  },

  getResumable() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (s.projectId !== this._projectId) return null;
      if (Date.now() - s.savedAt > 86400000) { localStorage.removeItem(this.KEY); return null; }
      return s;
    } catch { return null; }
  },

  _onVisibility() { if (document.hidden) AutosaveManager.save(); },
};

// ── REQUEST QUEUE (Spec 34) ───────────────────────────────────────────────────
// Persists score / save submissions and retries on reconnect with exponential
// back-off. Survives page refreshes via localStorage. TTL = 24 h, max 5 tries.
const RequestQueue = {
  KEY: 'forge_rq',
  _q: [],
  _busy: false,
  init() {
    try { this._q = JSON.parse(localStorage.getItem(this.KEY) || '[]'); } catch { this._q = []; }
    window.addEventListener('online', () => this.flush());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.flush(); });
  },
  enqueue(url, method, body, headers) {
    this._q.push({
      id: (Math.random() * 1e9 | 0).toString(36), url, method,
      body: JSON.stringify(body),
      headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}),
      at: Date.now(), attempts: 0,
    });
    this._save(); this.flush();
  },
  flush() {
    if (this._busy || !navigator.onLine || !this._q.length) return;
    this._busy = true;
    const r = this._q.shift();
    if (!r || Date.now() - r.at > 86400000 || r.attempts >= 5) {
      this._busy = false; this._save(); this.flush(); return;
    }
    const backoff = r.attempts > 0 ? Math.min(30000, 1000 * Math.pow(2, r.attempts)) : 0;
    setTimeout(() => {
      fetch(r.url, { method: r.method, headers: r.headers, body: r.body })
        .then(res => { if (!res.ok) throw new Error('http ' + res.status); })
        .catch(() => { r.attempts++; this._q.push(r); })
        .finally(() => { this._busy = false; this._save(); this.flush(); });
    }, backoff);
  },
  _save() { try { localStorage.setItem(this.KEY, JSON.stringify(this._q.slice(0, 50))); } catch { this._q = []; } },
  get pending() { return this._q.length; },
};
RequestQueue.init();

// ── ACCESSIBILITY (Spec 27) ───────────────────────────────────────────────────
// Colorblind CSS-filter modes, reduced-motion flag, haptics toggle, large text.
const A11y = {
  KEY: 'forge_a11y',
  _s: null,
  DEF: { colorBlind: 'none', reducedMotion: false, haptics: true, largeText: false },
  get() {
    if (!this._s) {
      try { this._s = Object.assign({}, this.DEF, JSON.parse(localStorage.getItem(this.KEY) || '{}')); }
      catch { this._s = Object.assign({}, this.DEF); }
    }
    return this._s;
  },
  set(patch) {
    this._s = Object.assign(this.get(), patch);
    try { localStorage.setItem(this.KEY, JSON.stringify(this._s)); } catch {}
    this._apply();
  },
  _injectSvg() {
    if (document.getElementById('forge-a11y-svg')) return;
    const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    sv.id = 'forge-a11y-svg';
    sv.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
    sv.innerHTML = '<defs>' +
      '<filter id="fa-p"><feColorMatrix type="matrix" values="0.567 0.433 0 0 0 0.558 0.442 0 0 0 0 0.242 0.758 0 0 0 0 0 1 0"/></filter>' +
      '<filter id="fa-d"><feColorMatrix type="matrix" values="0.625 0.375 0 0 0 0.7 0.3 0 0 0 0 0.3 0.7 0 0 0 0 0 1 0"/></filter>' +
      '<filter id="fa-t"><feColorMatrix type="matrix" values="0.95 0.05 0 0 0 0 0.433 0.567 0 0 0 0 0.475 0.525 0 0 0 0 1 0"/></filter>' +
      '</defs>';
    document.body.appendChild(sv);
  },
  _apply() {
    const s = this.get();
    const cv = document.getElementById('game-canvas') || document.querySelector('canvas');
    const map = { none: 'none', protanopia: 'url(#fa-p)', deuteranopia: 'url(#fa-d)', tritanopia: 'url(#fa-t)' };
    if (cv) cv.style.filter = map[s.colorBlind] || 'none';
    document.documentElement.style.setProperty('--rm', s.reducedMotion ? '1' : '0');
    document.documentElement.classList.toggle('a11y-large', !!s.largeText);
  },
  init() { this._injectSvg(); this._apply(); },
};
A11y.init();

// ── HAPTICS (Spec 27) ─────────────────────────────────────────────────────────
const Haptics = {
  _ok() { return A11y.get().haptics && !!navigator.vibrate; },
  collect() { if (this._ok()) navigator.vibrate(15); },
  combo()   { if (this._ok()) navigator.vibrate([15, 30, 25]); },
  land()    { if (this._ok()) navigator.vibrate(30); },
  hurt()    { if (this._ok()) navigator.vibrate([50, 20, 30]); },
  win()     { if (this._ok()) navigator.vibrate([30, 50, 30, 50, 60]); },
  fail()    { if (this._ok()) navigator.vibrate([80, 30, 40]); },
};

// ── QUALITY MANAGER (Spec 50) ─────────────────────────────────────────────────
// Benchmarks canvas render speed on first launch → picks low / medium / high.
// Cached in localStorage; user can override from Settings.
const QualityMgr = {
  KEY: 'forge_qtier',
  _t: null,
  CFGS: {
    low:    { parallax: false, particles: false, maxP: 0,  animFPS: 8,  shake: false },
    medium: { parallax: true,  particles: true,  maxP: 20, animFPS: 12, shake: true  },
    high:   { parallax: true,  particles: true,  maxP: 80, animFPS: 24, shake: true  },
  },
  tier() { return this._t || (this._t = localStorage.getItem(this.KEY) || 'medium'); },
  cfg()  { return this.CFGS[this.tier()]; },
  set(t) { this._t = t; localStorage.setItem(this.KEY, t); },
  bench() {
    if (localStorage.getItem(this.KEY)) return;
    const cv = document.createElement('canvas'); cv.width = 540; cv.height = 960;
    const ctx = cv.getContext('2d'); const t0 = performance.now(); let fr = 0;
    const draw = () => {
      ctx.clearRect(0, 0, 540, 960);
      for (let i = 0; i < 50; i++) {
        ctx.fillStyle = 'hsl(' + (i * 7) + ',70%,50%)';
        ctx.fillRect(Math.random() * 500, Math.random() * 900, 40, 40);
      }
      fr++;
      if (performance.now() - t0 < 500) requestAnimationFrame(draw);
      else {
        const fps = fr / 0.5;
        const mem = navigator.deviceMemory || 4;
        this.set(fps >= 50 && mem >= 4 ? 'high' : fps >= 30 && mem >= 2 ? 'medium' : 'low');
      }
    };
    requestAnimationFrame(draw);
  },
};
QualityMgr.bench();

// ── ACHIEVEMENTS MANAGER (Spec 43) ───────────────────────────────────────────
// Loads achievement definitions at boot, checks conditions each frame,
// shows an unlock toast, and fires a RequestQueue submission.
const AchievementsManager = {
  _defs: [],
  _earned: {},
  _playerId: null,
  init(playerId) {
    this._playerId = playerId || ('anon_' + Math.random().toString(36).slice(2));
    const api = window.FORGE_API_BASE || '';
    const gid = window.FORGE_GAME_ID  || '';
    if (!api || !gid) return;
    fetch(api + '/achievements/' + gid)
      .then(r => r.json())
      .then(d => { this._defs = d.achievements || []; })
      .catch(() => {});
    try {
      const saved = JSON.parse(localStorage.getItem('forge_earned_' + gid) || '{}');
      this._earned = saved;
    } catch { this._earned = {}; }
  },
  check(stats) {
    for (const def of this._defs) {
      if (this._earned[def.id]) continue;
      const v = stats[def.condition] || 0;
      if (v >= def.threshold) { this._unlock(def); }
    }
  },
  _unlock(def) {
    this._earned[def.id] = true;
    try { localStorage.setItem('forge_earned_' + (window.FORGE_GAME_ID || ''), JSON.stringify(this._earned)); } catch {}
    this._toast(def.icon + ' ' + def.name + ' unlocked!');
    const api = window.FORGE_API_BASE || '';
    const gid = window.FORGE_GAME_ID  || '';
    if (api && gid) {
      RequestQueue.enqueue(api + '/achievements/' + gid + '/unlock', 'POST', { achievementId: def.id, playerId: this._playerId });
    }
  },
  _toast(msg) {
    const div = document.createElement('div');
    div.textContent = msg;
    div.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);background:#7b5cf0;color:#fff;padding:8px 18px;border-radius:24px;font-size:14px;font-weight:600;z-index:9999;pointer-events:none;transition:opacity 0.4s';
    document.body.appendChild(div);
    setTimeout(() => { div.style.opacity = '0'; setTimeout(() => div.remove(), 400); }, 2800);
  },
};

// ── FEEDBACK REPORTER (Spec 40) ───────────────────────────────────────────────
// Provides submitFeedback(type, message, levelId) — called from pause UI.
// Fire-and-forget via RequestQueue; fails silently if offline.
const FeedbackReporter = {
  submit(type, message, levelId) {
    const api = window.FORGE_API_BASE || '';
    const gid = window.FORGE_GAME_ID  || '';
    if (!api || !gid || !message) return;
    const deviceInfo = {
      userAgent: navigator.userAgent,
      screen: window.screen.width + 'x' + window.screen.height,
      memory: String(navigator.deviceMemory || 'unknown'),
      connection: (navigator.connection && navigator.connection.effectiveType) || 'unknown',
    };
    RequestQueue.enqueue(api + '/support/feedback', 'POST', { projectId: gid, type: type || 'other', message: String(message).slice(0, 2000), levelId: levelId || null, deviceInfo });
  },
};

// ── SUBSCRIPTION & AD MEDIATION (Spec 43) ────────────────────────────────────
// SubscriptionManager: wraps RevenueCat (native) or Stripe (web).
// AdMediation: provides a unified interface over any ad network SDK.
// Both degrade gracefully — no crashes if SDKs are absent.
const SubscriptionManager = {
  _offers:    window.FORGE_STORE_OFFERS   || [],
  _purchases: [],
  _initialized: false,

  async init() {
    // Try RevenueCat (Capacitor plugin)
    if (window.Capacitor?.Plugins?.Purchases) {
      try {
        window.Capacitor.Plugins.Purchases.configure({ apiKey: window.FORGE_RC_KEY || '' });
        const info = await window.Capacitor.Plugins.Purchases.getCustomerInfo();
        this._purchases = Object.keys(info.customerInfo?.entitlements?.active ?? {});
        this._initialized = true;
      } catch (e) { console.warn('[Sub] RevenueCat init failed:', e); }
    }
    // Web fallback: check API
    if (!this._initialized) {
      try {
        const api = window.FORGE_API_BASE || '';
        const r = await fetch(api + '/store/entitlements', { credentials:'include' });
        if (r.ok) { const d = await r.json(); this._purchases = d.entitlements ?? []; }
      } catch {}
      this._initialized = true;
    }
  },

  hasPurchased(entitlement) {
    return this._purchases.includes(entitlement);
  },

  isAdFree() { return this.hasPurchased('remove_ads'); },

  async purchase(productId) {
    if (window.Capacitor?.Plugins?.Purchases) {
      try {
        const pkg = this._offers.find(o => o.productId === productId);
        if (pkg) {
          const result = await window.Capacitor.Plugins.Purchases.purchasePackage({ aPackage: pkg });
          this._purchases = Object.keys(result.customerInfo?.entitlements?.active ?? {});
          return { success: true };
        }
      } catch (e) {
        if (e.code === '1') return { success: false, cancelled: true };
        return { success: false, error: String(e) };
      }
    }
    // Web: redirect to Stripe Checkout stub
    const api = window.FORGE_API_BASE || '';
    const gid = window.FORGE_GAME_ID   || '';
    const r = await fetch(api+'/store/'+gid+'/checkout', {
      method:'POST', headers:{'Content-Type':'application/json'},
      credentials:'include', body: JSON.stringify({ productId }),
    }).then(function(res){return res.json();}).catch(function(){return { error:'network' };});
    if (r.url) window.location.href = r.url;
    return r;
  },

  async restore() {
    if (window.Capacitor?.Plugins?.Purchases) {
      try {
        const info = await window.Capacitor.Plugins.Purchases.restorePurchases();
        this._purchases = Object.keys(info.customerInfo?.entitlements?.active ?? {});
        return { restored: this._purchases.length };
      } catch {}
    }
    return { restored: 0 };
  },
};

const AdMediation = {
  _sdk: null,
  _ready: false,

  init(config = {}) {
    // Priority: Google AdMob (Capacitor) → AppLovin → stub
    if (window.Capacitor?.Plugins?.AdMob) {
      this._sdk = window.Capacitor.Plugins.AdMob;
      this._sdk.initialize({ requestTrackingAuthorization: true });
      this._ready = true;
    } else {
      // Stub for web dev / unsupported networks
      this._sdk = {
        showInterstitial: async () => console.log('[Ad] interstitial shown (stub)'),
        showRewardedVideo: async () => ({ rewarded: true }),
        showBanner: async () => {},
        hideBanner: async () => {},
      };
      this._ready = true;
    }
  },

  async showInterstitial() {
    if (SubscriptionManager.isAdFree()) return;
    await this._sdk?.showInterstitial?.().catch(() => {});
  },

  async showRewarded(onRewarded) {
    if (!this._ready) return;
    const result = await this._sdk?.showRewardedVideo?.().catch(() => ({ rewarded:false }));
    if (result?.rewarded) onRewarded?.();
  },

  async showBanner()  { if (!SubscriptionManager.isAdFree()) await this._sdk?.showBanner?.().catch(()=>{}); },
  async hideBanner()  { await this._sdk?.hideBanner?.().catch(()=>{}); },
};

SubscriptionManager.init();
AdMediation.init();

// ── DEEP LINK HANDLER (Spec 36) ──────────────────────────────────────────────
// Handles incoming URLs when the game is opened from a share link.
// URL format: https://play.yourplatform.com/{projectId}/level/{N}
// Also exposes ShareLink.generate() for share-sheet integration.
const DeepLinkHandler = {
  _handlers: [],
  _targetOnLoad: null,
  init() {
    // Web: parse hash or search params on page load
    const url = new URL(window.location.href);
    const hash = url.hash.replace('#','');
    const params = new URLSearchParams(hash || url.search);
    const level = params.get('level');
    const scene = params.get('scene');
    if (level) this._targetOnLoad = { type: 'level', levelId: parseInt(level) };
    else if (scene) this._targetOnLoad = { type: scene };
    // Capacitor App plugin hook (native apps)
    if (typeof window !== 'undefined' && window.Capacitor?.Plugins?.App) {
      window.Capacitor.Plugins.App.addListener('appUrlOpen', (ev) => {
        const t = this._parseURL(ev.url); if (t) this._dispatch(t);
      });
    }
  },
  _parseURL(url) {
    try {
      const p = new URL(url);
      const parts = p.pathname.split('/').filter(Boolean);
      if (parts[1]==='level' && parts[2]) return { type:'level', levelId:parseInt(parts[2]) };
      if (parts[1]==='leaderboard') return { type:'leaderboard' };
      if (parts[1]==='shop')        return { type:'shop' };
    } catch {}
    return { type:'home' };
  },
  onLink(fn) { this._handlers.push(fn); },
  _dispatch(target) { this._handlers.forEach(fn => fn(target)); },
  // Call after game is ready to handle a link that came in at startup
  dispatchLaunchTarget() {
    if (this._targetOnLoad) { this._dispatch(this._targetOnLoad); this._targetOnLoad = null; }
  },
};

const ShareLink = {
  // Generate a share URL for the current level or leaderboard position
  generate(type, payload = {}) {
    const base = window.FORGE_SHARE_BASE || window.location.origin;
    const gid  = window.FORGE_GAME_ID   || '';
    if (type === 'level')       return base+'/'+gid+'?level='+(payload.levelId ?? 1);
    if (type === 'leaderboard') return base+'/'+gid+'?scene=leaderboard';
    if (type === 'achievement') return base+'/'+gid+'?scene=achievements&id='+(payload.id ?? '');
    return base+'/'+gid;
  },
  // Web Share API wrapper — falls back to clipboard copy
  async share(title, text, url) {
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); return true; }
      catch { /* user cancelled */ }
    }
    // Fallback: copy to clipboard
    try { await navigator.clipboard.writeText(url); return 'copied'; }
    catch { return false; }
  },
};
DeepLinkHandler.init();

// ── SHARE CARD GENERATOR (Spec 48) ───────────────────────────────────────────
// Renders an OG-style share card onto a canvas and converts it to a Blob for sharing.
const ShareCardGenerator = {
  async generate(opts = {}) {
    const { width=1200, height=630, title=document.title, score=0, level=1,
      bgColor='#0f0f11', accentColor='#7b5cf0', textColor='#f3f4f6' } = opts;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Background
    ctx.fillStyle = bgColor; ctx.fillRect(0,0,width,height);

    // Accent strip
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, height-12, width, 12);

    // Title
    ctx.fillStyle = textColor;
    ctx.font = 'bold '+Math.floor(height*0.12)+'px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(title, width/2, height*0.35);

    // Score / level line
    ctx.font = Math.floor(height*0.07)+'px Arial, sans-serif';
    ctx.fillStyle = accentColor;
    ctx.fillText('Level '+level+'  \u2022  Score '+score.toLocaleString(), width/2, height*0.55);

    // Branding
    ctx.fillStyle = '#6b7280';
    ctx.font = Math.floor(height*0.04)+'px Arial, sans-serif';
    ctx.fillText('Play free at Forge Platform', width/2, height*0.75);

    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  },

  async shareWithCard(opts = {}) {
    const blob = await this.generate(opts);
    const url  = ShareLink.generate('level', { levelId: opts.level ?? 1 });
    if (blob && navigator.share && navigator.canShare?.({ files:[new File([blob],'share.png',{type:'image/png'})] })) {
      try {
        await navigator.share({ title: opts.title, url, files:[new File([blob],'share.png',{type:'image/png'})] });
        return true;
      } catch {}
    }
    return ShareLink.share(opts.title ?? document.title, 'My score: '+(opts.score ?? 0), url);
  },
};

// ── CONTROLLER & KEYBOARD SUPPORT (Spec 30) ──────────────────────────────────
// GamepadManager: polls Gamepad API each frame (Xbox / PS / generic).
// KeyboardManager: tracks held / just-pressed / just-released keys, rebindable.
// InputRouter: merges all three input sources (touch, keyboard, gamepad).
const GamepadMgr = {
  _gpIdx: null, _prev: {}, _device: 'touch', _onDeviceChange: null,
  init(onDeviceChange) {
    this._onDeviceChange = onDeviceChange;
    window.addEventListener('gamepadconnected', e => {
      this._gpIdx = e.gamepad.index; this._setDevice('gamepad');
    });
    window.addEventListener('gamepaddisconnected', () => {
      this._gpIdx = null; this._setDevice('touch');
    });
    window.addEventListener('keydown', () => {
      if (this._device !== 'keyboard') this._setDevice('keyboard');
    });
  },
  _setDevice(d) { if (this._device === d) return; this._device = d; this._onDeviceChange?.(d); },
  poll() {
    if (this._gpIdx === null) return { connected:false,id:'',jump:false,slide:false,pause:false,confirm:false,cancel:false,moveX:0,moveY:0 };
    const gp = navigator.getGamepads()[this._gpIdx];
    if (!gp) return { connected:false,id:'',jump:false,slide:false,pause:false,confirm:false,cancel:false,moveX:0,moveY:0 };
    const DZ = 0.15;
    const ax = Math.abs(gp.axes[0]) > DZ ? gp.axes[0] : 0;
    const ay = Math.abs(gp.axes[1]) > DZ ? gp.axes[1] : 0;
    const s = { connected:true, id:gp.id,
      jump:    gp.buttons[0]?.pressed ?? false,
      slide:   gp.buttons[1]?.pressed ?? false,
      pause:   gp.buttons[9]?.pressed ?? false,
      confirm: gp.buttons[0]?.pressed ?? false,
      cancel:  gp.buttons[1]?.pressed ?? false,
      moveX: ax, moveY: ay };
    if (gp.buttons[14]?.pressed) s.moveX = -1;
    if (gp.buttons[15]?.pressed) s.moveX = 1;
    const prev = this._prev; this._prev = s;
    s._justPressed = k => !!s[k] && !prev[k];
    return s;
  },
  get device() { return this._device; },
};

const KeyboardMgr = {
  _held: new Set(), _jp: new Set(), _jr: new Set(),
  _map: {
    'move-left':  ['ArrowLeft','KeyA'],
    'move-right': ['ArrowRight','KeyD'],
    'jump':       ['ArrowUp','KeyW','Space'],
    'slide':      ['ArrowDown','KeyS'],
    'pause':      ['Escape','KeyP'],
    'confirm':    ['Space','Enter'],
    'cancel':     ['Escape'],
  },
  init() {
    try { const s = localStorage.getItem('forge_keymap'); if (s) this._map = {...this._map,...JSON.parse(s)}; } catch {}
    window.addEventListener('keydown', e => { if (!this._held.has(e.code)) this._jp.add(e.code); this._held.add(e.code); e.stopPropagation?.(); });
    window.addEventListener('keyup',   e => { this._held.delete(e.code); this._jr.add(e.code); });
  },
  flush() { this._jp.clear(); this._jr.clear(); },
  isHeld(a)        { return (this._map[a]||[]).some(k=>this._held.has(k)); },
  isJustPressed(a) { return (this._map[a]||[]).some(k=>this._jp.has(k)); },
  rebind(action, key) { this._map[action] = [key,...(this._map[action]||[]).slice(1)]; try { localStorage.setItem('forge_keymap',JSON.stringify(this._map)); } catch {} },
  getBinding(a)    { return this._map[a]?.[0] ?? '—'; },
  resetDefaults()  { this._map = { 'move-left':['ArrowLeft','KeyA'],'move-right':['ArrowRight','KeyD'],'jump':['ArrowUp','KeyW','Space'],'slide':['ArrowDown','KeyS'],'pause':['Escape','KeyP'],'confirm':['Space','Enter'],'cancel':['Escape'] }; try { localStorage.removeItem('forge_keymap'); } catch {} },
};

const InputRouter = {
  _touchMoveX: 0, _touchJump: false, _touchJumpPrev: false, _touchSlide: false,
  init() {
    GamepadMgr.init(d => { console.log('Input device:', d); });
    KeyboardMgr.init();
  },
  setTouchMove(x) { this._touchMoveX = x; },
  setTouchJump(h) { this._touchJumpPrev = this._touchJump; this._touchJump = h; },
  setTouchSlide(h) { this._touchSlide = h; },
  read() {
    const gp = GamepadMgr.poll();
    const moveX =
      gp.connected ? gp.moveX :
      KeyboardMgr.isHeld('move-left')  ? -1 :
      KeyboardMgr.isHeld('move-right') ?  1 :
      this._touchMoveX;
    const jumpHeld    = (gp.connected && gp.jump)    || KeyboardMgr.isHeld('jump')        || this._touchJump;
    const jumpPressed = (gp.connected && gp._justPressed?.('jump')) || KeyboardMgr.isJustPressed('jump') || (this._touchJump && !this._touchJumpPrev);
    return {
      moveX, jumpPressed, jumpHeld,
      slideHeld:         (gp.connected && gp.slide)   || KeyboardMgr.isHeld('slide')   || this._touchSlide,
      pauseJustPressed:  (gp.connected && gp._justPressed?.('pause'))   || KeyboardMgr.isJustPressed('pause'),
      confirmJustPressed:(gp.connected && gp._justPressed?.('confirm')) || KeyboardMgr.isJustPressed('confirm'),
      cancelJustPressed: (gp.connected && gp._justPressed?.('cancel'))  || KeyboardMgr.isJustPressed('cancel'),
      device: GamepadMgr.device,
    };
  },
  flush() { KeyboardMgr.flush(); },
  getPrompt(action) {
    const d = GamepadMgr.device;
    if (action==='jump')  return d==='touch'?'TAP':d==='keyboard'?'SPACE':'Ⓐ';
    if (action==='move')  return d==='touch'?'D-PAD':d==='keyboard'?'← →':'L-STICK';
    if (action==='pause') return d==='touch'?'II':d==='keyboard'?'ESC':'START';
    return KeyboardMgr.getBinding(action);
  },
};
InputRouter.init();

// ── i18n ENGINE (Spec 28) ────────────────────────────────────────────────────
// Locale detection → localStorage → navigator.language → "en" fallback.
// i18n.t("ui.play") → "Play", i18n.t("ui.level", {n:3}) → "Level 3"
// RTL: sets document.documentElement.dir automatically.
const i18n = {
  _locale: 'en',
  _data: {},
  _LOCALES: [
    { code:'en',dir:'ltr' },{ code:'es',dir:'ltr' },{ code:'pt',dir:'ltr' },
    { code:'fr',dir:'ltr' },{ code:'de',dir:'ltr' },{ code:'ja',dir:'ltr' },
    { code:'ko',dir:'ltr' },{ code:'zh',dir:'ltr' },{ code:'ar',dir:'rtl' },
    { code:'ru',dir:'ltr' },{ code:'hi',dir:'ltr' },
  ],
  async init() {
    const saved = localStorage.getItem('forge_locale');
    const device = (navigator.language || 'en').split('-')[0];
    const supported = this._LOCALES.find(l => l.code === device);
    this._locale = saved || (supported ? device : 'en');
    await this._load(this._locale);
    const lc = this._LOCALES.find(l => l.code === this._locale);
    document.documentElement.dir = lc ? lc.dir : 'ltr';
    window.dispatchEvent(new CustomEvent('locale-ready', { detail: this._locale }));
  },
  async setLocale(code) {
    this._locale = code;
    localStorage.setItem('forge_locale', code);
    await this._load(code);
    const lc = this._LOCALES.find(l => l.code === code);
    document.documentElement.dir = lc ? lc.dir : 'ltr';
    window.dispatchEvent(new CustomEvent('locale-changed', { detail: code }));
  },
  async _load(code) {
    try {
      const api = window.FORGE_API_BASE || '';
      const r = await fetch(api + '/content/i18n/' + code + '.json');
      if (r.ok) { this._data = await r.json(); return; }
    } catch {}
    // Fallback: try inline en strings
    this._data = { ui:{ play:'Play', settings:'Settings', back:'Back', retry:'Try Again',
      next:'Next Level', menu:'Menu', pause:'Pause', resume:'Resume', loading:'Loading...',
      levelComplete:'Level Complete!', levelFailed:'So close!', newHighScore:'New Best!',
      tapToStart:'Tap to Start', score:'Score', best:'Best', level:'Level {{n}}' } };
  },
  t(key, vars) {
    const val = key.split('.').reduce((o,k) => o && o[k], this._data) ?? key;
    if (!vars || typeof val !== 'string') return val;
    return val.replace(/\{\{(\w+)\}\}/g, (_,k) => String(vars[k] ?? k));
  },
  get isRTL() { const lc = this._LOCALES.find(l=>l.code===this._locale); return lc?.dir==='rtl'; },
  get currentLocale() { return this._locale; },
  get supportedLocales() { return this._LOCALES; },
  formatNumber(n) { try { return new Intl.NumberFormat(this._locale).format(n); } catch { return String(n); } },
};
i18n.init();

// ── RETIREMENT NOTICE (Spec 41) ───────────────────────────────────────────────
// Polls the API once at boot; if the game is retiring, shows a dismissible banner.
const RetirementNotice = {
  init() {
    const api = window.FORGE_API_BASE || '';
    const gid = window.FORGE_GAME_ID  || '';
    if (!api || !gid) return;
    fetch(api + '/content/' + gid + '/retirement-status')
      .then(r => r.json())
      .then(d => { if (d.retiring) this._show(d.notice, d.retireDate); })
      .catch(() => {});
  },
  _show(notice, retireDate) {
    const bar = document.createElement('div');
    const dateStr = retireDate ? ' on ' + new Date(retireDate).toLocaleDateString() : '';
    bar.innerHTML = '<span style="flex:1">' + (notice || 'This game is retiring' + dateStr + '.') + '</span>' +
                    '<button style="background:none;border:none;color:#fff;cursor:pointer;font-size:18px;line-height:1;padding:0 4px" aria-label="Dismiss">×</button>';
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;background:#92400e;color:#fef3c7;font-size:13px;font-weight:500;padding:8px 14px;display:flex;align-items:center;gap:12px;z-index:9997';
    bar.querySelector('button').addEventListener('click', () => bar.remove());
    document.body.appendChild(bar);
  },
};
RetirementNotice.init();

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
    if (r.coins) { const sv = SaveManager.get(); SaveManager.set({ coins: (sv.coins||0)+r.coins }); }
    return r;
  },
  _s() { try { return JSON.parse(localStorage.getItem(this.KEY)||'{}'); } catch { return {}; } },
};

// ── COLD OPEN ─────────────────────────────────────────────────────────────────
class ColdOpenScene extends Phaser.Scene {
  constructor() { super('ColdOpen'); }
  create() {
    // Skip immediately if already seen
    if (localStorage.getItem('forge_cold_open_seen')) { this.scene.start('Menu'); return; }
    localStorage.setItem('forge_cold_open_seen', '1');

    this.cameras.main.setBackgroundColor(CLR_BG);
    this._phase = 'fade-in';
    this._t = 0;
    this._hasSkip = false;

    // World + character graphics
    this.gfx = this.add.graphics();
    this.overlay = this.add.graphics().setDepth(15);

    // Background sprite (same as GameScene)
    if (this.textures.exists('spr_bg'))
      this.add.image(W/2, H/2, 'spr_bg').setDisplaySize(W, H).setDepth(-10);

    // Player sprite (idle pose)
    this._plrSpr = this.textures.exists('spr_player')
      ? this.add.image(W*0.3, H*0.75-40, 'spr_player').setDepth(5).setDisplaySize(40,58)
      : null;

    // Enemy for story beat
    this._storyEnemySpr = this.textures.exists('spr_enemy')
      ? this.add.image(W+100, H*0.35, 'spr_enemy').setDepth(6).setDisplaySize(60,60).setFlipX(true).setVisible(false)
      : null;

    // "TAP TO START" prompt
    this._startTxt = this.add.text(W/2, H*0.58, 'TAP TO START', { fontSize:'22px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5).setAlpha(0).setDepth(20);
    this._chevron  = this.add.text(W/2, H*0.58+36, '▼', { fontSize:'24px', color:'#fff' }).setOrigin(0.5).setAlpha(0).setDepth(20);

    // Skip button (subtle, appears after 3s)
    this._skipTxt = this.add.text(W-20, H-20, 'Skip →', { fontSize:'13px', color:'rgba(255,255,255,0.4)' }).setOrigin(1,1).setAlpha(0).setDepth(20);

    this._worldX = 200; // parallax scroll offset

    this.input.on('pointerdown', () => this._handleTap());
    this.input.keyboard.on('keydown-SPACE', () => this._handleTap());
    this.input.keyboard.on('keydown-ENTER', () => this._handleTap());
  }

  _handleTap() {
    if (this._phase === 'input-prompt' || this._hasSkip) this._end();
  }

  _transition(next) { this._phase = next; this._t = 0; }

  _end() {
    window.ForgeAudio && window.ForgeAudio.stopMusic();
    this.scene.start('Game', { levelIndex:0, lives:3, score:0 });
  }

  preload() {
    // Re-use sprites that were loaded in GameScene's preload — they share the texture cache.
    // We declare them here so the ColdOpen can reference them.
    const S = window.FORGE_SPRITES || {};
    if (S.player && S.player.idle && !this.textures.exists('spr_player'))
      this.load.image('spr_player', S.player.idle);
    if (S.enemy && S.enemy.idle && !this.textures.exists('spr_enemy'))
      this.load.image('spr_enemy', S.enemy.idle);
    if (S.background && S.background.layer1 && !this.textures.exists('spr_bg'))
      this.load.image('spr_bg', S.background.layer1);
  }

  update(_, delta) {
    const dt = delta / 1000;
    this._t += dt;

    switch (this._phase) {
      case 'fade-in':
        if (this._t > 1.5) this._transition('world-reveal');
        break;
      case 'world-reveal':
        this._worldX = Math.max(0, this._worldX - 30 * dt);
        if (this._t > 2.0) this._transition('story-beat');
        break;
      case 'story-beat':
        if (this._t > 3.0) this._transition('input-prompt');
        break;
      case 'input-prompt':
        if (this._t > 8.0) this._end();
        break;
    }

    if (!this._hasSkip && this._t > 3.0) { this._hasSkip = true; this._skipTxt.setAlpha(1); }

    this._draw();
  }

  _draw() {
    const G = this.gfx;
    G.clear();

    // Sky
    G.fillStyle(0x0f2a4a); G.fillRect(0, 0, W, H*0.6);
    G.fillStyle(0x1a4a7a); G.fillRect(0, H*0.4, W, H*0.2);
    // Ground
    G.fillStyle(0x3a7a35); G.fillRect(0, H*0.75, W, H*0.25);
    G.fillStyle(0x6a8a55); G.fillRect(0, H*0.75, W, 4);

    // Player bob
    const bob = Math.sin(this._t * 2) * 4;
    const startle = this._phase === 'story-beat' ? -Math.abs(Math.sin(this._t * 8)) * 20 : 0;
    const py = H*0.75 - 40 + bob + startle;
    if (this._plrSpr) {
      this._plrSpr.setPosition(W*0.3 + 20, py + 29);
    } else {
      G.fillStyle(hexN(CLR_PLAYER)); G.fillRect(W*0.3, py, 36, 58);
    }

    // Story beat: enemy sweeps across
    if (this._phase === 'story-beat') {
      const sx = W + 100 - this._t * 300;
      const sy = H*0.35 + Math.sin(this._t * 4) * 30;
      if (this._storyEnemySpr) {
        this._storyEnemySpr.setVisible(true).setPosition(sx, sy);
      } else {
        G.fillStyle(hexN(CLR_ENEMY)); G.fillRect(sx, sy, 60, 60);
      }
    } else if (this._storyEnemySpr) {
      this._storyEnemySpr.setVisible(false);
    }

    // Fade-in overlay
    this.overlay.clear();
    if (this._phase === 'fade-in') {
      this.overlay.fillStyle(0x000000, Math.max(0, 1 - this._t / 1.5));
      this.overlay.fillRect(0, 0, W, H);
    }

    // Pulsing prompt
    const pulse = 0.7 + 0.3 * Math.sin(this._t * 3);
    if (this._phase === 'input-prompt') {
      this._startTxt.setAlpha(pulse);
      this._chevron.setAlpha(pulse).setY(H*0.58 + 36 + Math.sin(this._t * 3) * 5);
    } else {
      this._startTxt.setAlpha(0); this._chevron.setAlpha(0);
    }
  }
}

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

    // ── Daily Reward popup ───────────────────────────────────────────────────
    const reward = DailyReward.check();
    this._rewardOpen = !!reward;
    if (reward) {
      const popY = H - 190;
      const popBg = this.add.graphics();
      popBg.fillStyle(0x0a2010, 0.95); popBg.fillRoundedRect(36, popY, W-72, 150, 12);
      popBg.lineStyle(2, 0xffd700, 1); popBg.strokeRoundedRect(36, popY, W-72, 150, 12);
      this.add.text(W/2, popY+20, '🎁  Daily Reward — Day ' + reward.day, { fontSize:'15px', color:'#ffd700', fontStyle:'bold' }).setOrigin(0.5);
      this.add.text(W/2, popY+52, reward.label, { fontSize:'22px', color:'#fff', fontStyle:'bold' }).setOrigin(0.5);
      const claimBtn = this.add.text(W/2-55, popY+100, '✓ Claim', { fontSize:'15px', color:'#fff', backgroundColor:'#22c55e', padding:{x:18,y:8} }).setOrigin(0.5).setInteractive({ useHandCursor:true });
      const laterBtn = this.add.text(W/2+55, popY+100, 'Later', { fontSize:'15px', color:'#aaa', backgroundColor:'rgba(255,255,255,0.1)', padding:{x:14,y:8} }).setOrigin(0.5).setInteractive({ useHandCursor:true });
      const closeAll = () => {
        this._rewardOpen = false;
        popBg.setAlpha(0); claimBtn.setAlpha(0); laterBtn.setAlpha(0);
        [popBg, claimBtn, laterBtn].forEach(o => o.destroy && o.destroy());
      };
      claimBtn.on('pointerdown', () => {
        DailyReward.claim();
        closeAll();
        this.add.text(W/2, H-120, '+' + reward.label + '  ✓', { fontSize:'16px', color:'#ffd700' }).setOrigin(0.5);
      });
      laterBtn.on('pointerdown', closeAll);
    }

    // ── Autosave resume banner (Spec 29) ─────────────────────────────────
    const resumable = AutosaveManager.getResumable();
    this._resumable = null;
    if (resumable) {
      this._resumable = resumable;
      const bannerBg = this.add.graphics();
      bannerBg.fillStyle(0x1a2030, 0.95);
      bannerBg.fillRoundedRect(40, H - 130, W - 80, 90, 10);
      this.add.text(W/2, H - 107, 'Resume level ' + resumable.levelId + ' - score ' + resumable.score, { fontSize: '14px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
      this.add.text(W/2, H - 84, 'Tap to RESUME  |  hold 2 s to start fresh', { fontSize: '12px', color: '#aaa' }).setOrigin(0.5);
      let holdTimer = null;
      this.input.on('pointerdown', function() {
        holdTimer = setTimeout(function() {
          AutosaveManager.clearLevel();
          this.scene.start('Game');
        }.bind(this), 2000);
      }, this);
      this.input.on('pointerup', function() {
        clearTimeout(holdTimer);
        this.scene.start('Game', { resumeFromSave: resumable });
      }, this);
    } else {
      // No save — normal tap/space starts game
      this.input.on('pointerdown', function() { if (!this._rewardOpen) this.scene.start('Game'); }, this);
      this.input.keyboard.on('keydown-SPACE', function() { if (!this._rewardOpen) this.scene.start('Game'); }, this);
    }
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
    // Spec 29 — resume from autosave if launched via resume prompt
    const resume = d.resumeFromSave || null;
    this._levelIndex = d.levelIndex || (resume ? resume.levelId - 1 : 0);
    this.lives  = d.lives  ?? 3;
    this.score  = d.score  ?? (resume ? resume.score : 0);
    this.coins  = [];
    this.enemies = [];
    this.platforms = [];
    this.goal   = null;
    this.bossCount = 0;        // number of boss entities at level start
    this._bossDefeated = false; // true once all bosses are dead → prevent re-trigger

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
    if (this.textures.exists('spr_bg'))
      this.add.image(W/2, H/2, 'spr_bg').setDisplaySize(W, H).setDepth(-10);
    this._playerSpr = this.textures.exists('spr_player')
      ? this.add.image(0, 0, 'spr_player').setDepth(5)
      : null;
    // Squash/stretch state — used to simulate animation from a single uploaded frame
    this._wasAirborne = false;   // previous frame airborne state (for land-squash)
    this._landTimer   = 0;       // counts down after landing (0 = no squash)
    this._idleT       = 0;       // running time used for idle breathing
    // ────────────────────────────────────────────────────────────────────────

    const totalLevels = (window.FORGE_LEVEL_DATA && window.FORGE_LEVEL_DATA.length) || 1;
    const levelLabel  = totalLevels > 1 ? (' Lv ' + (this._levelIndex + 1) + '/' + totalLevels) : '';
    this.scoreTxt = this.add.text(10, 10, 'Score: ' + this.score + levelLabel, { fontSize:'22px', color:'#fff' }).setScrollFactor(0);
    this.livesTxt = this.add.text(W - 10, 10, 'Lives: ' + this.lives, { fontSize:'22px', color:'#f00' }).setOrigin(1,0).setScrollFactor(0);

    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd    = this.input.keyboard.addKeys({ up: 'W', left: 'A', right: 'D' });

    // Spec 29 — start autosave session for this level
    AutosaveManager.startLevel(this._levelIndex + 1);
    this._elapsedMs = 0;
  }

  nextLevel() {
    AutosaveManager.clearLevel(); // Spec 29 — level beaten; wipe mid-level save
    Haptics.win();
    const nextIdx = this._levelIndex + 1;
    const hasMore = window.FORGE_LEVEL_DATA && nextIdx < window.FORGE_LEVEL_DATA.length;

    // ── Cinematic check ───────────────────────────────────────────────────────
    // 1. Per-level URL set in the Studio Levels tab
    const currentLevelData = window.FORGE_LEVEL_DATA?.[this._levelIndex];
    let cinematicUrl = currentLevelData?.cinematicUrl || null;
    // 2. Interval-based fallback from pacing config
    if (!cinematicUrl && window.FORGE_PACING_CONFIG) {
      const { cinematicInterval, defaultCinematicUrl } = window.FORGE_PACING_CONFIG;
      if (cinematicInterval > 0 && defaultCinematicUrl &&
          (this._levelIndex + 1) % cinematicInterval === 0) {
        cinematicUrl = defaultCinematicUrl;
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    if (cinematicUrl) {
      this.scene.start('Cinematic', {
        videoUrl: cinematicUrl, levelIndex: this._levelIndex,
        nextIdx: hasMore ? nextIdx : -1, score: this.score, lives: this.lives,
      });
    } else if (hasMore) {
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
      if (ent.type === 'enemy') {
        this.enemies.push({ x: ex, y: ey, vx: 60, dir: 1, w: 36, h: 40,
          px: Math.max(0, ex - 20), pw: 180, isBoss: false, hp: 1, maxHp: 1 });
      }
      if (ent.type === 'boss') {
        // Boss: bigger, slower, needs 3 stomps to kill
        this.enemies.push({ x: ex, y: ey, vx: 40, dir: 1, w: 64, h: 72,
          px: Math.max(0, ex - 60), pw: 280, isBoss: true, hp: 3, maxHp: 3 });
      }
      if (ent.type === 'acorn' || ent.type === 'gem') this.coins.push({ x: ex, y: ey, r: 8 });
      if (ent.type === 'checkpoint') { /* handled via tiles */ }
      if (ent.type === 'player') { this.pX = ex; this.pY = ey; playerSet = true; }
    }
    // Track how many bosses are in this level (for win condition)
    this.bossCount = this.enemies.filter(e => e.isBoss).length;
    if (!playerSet) { this.pX = 60; this.pY = H - 120; }
    // Ensure a goal exists (used for non-boss levels)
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
    const prevAirborne = this._airborne;
    this._airborne = !this.onGround;
    // Detect landing this frame — trigger a brief squash
    if (prevAirborne && !this._airborne) this._landTimer = 120; // ms
    if (this._landTimer > 0) this._landTimer -= delta;
    this._idleT += delta;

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
        c.collected = true; this.score += 10; this._coinsCollected = (this._coinsCollected || 0) + 1;
        window.ForgeAudio && window.ForgeAudio.sfx('coin'); Haptics.collect();
        AchievementsManager.check({ score_gte: this.score, coins_gte: this._coinsCollected });
      }

    // Enemies patrol + stomp detection
    for (const e of this.enemies) {
      e.x += e.vx * dt;
      if (e.x < e.px || e.x + e.w > e.px + e.pw) e.vx *= -1;
      const ew = e.w || 36, eh = e.h || 40;
      const stomped = this.pX + this.pW > e.x && this.pX < e.x + ew &&
                      this.pY + this.pH > e.y && this.pY + this.pH < e.y + eh / 2 && this.pVY > 0;
      if (stomped) {
        if (e.isBoss) {
          // Boss takes multiple stomps
          e.hp = (e.hp || 1) - 1;
          this.pVY = -500;
          if (e.hp <= 0) { e.dead = true; this.score += 500; window.ForgeAudio && window.ForgeAudio.sfx('coin'); }
          else { this.score += 100; } // partial hit bonus
        } else {
          e.dead = true; this.score += 50; this.pVY = -500;
        }
      } else if (!e.dead && this.pX + this.pW - 6 > e.x && this.pX + 6 < e.x + ew &&
                 this.pY + this.pH - 4 > e.y && this.pY < e.y + eh) {
        this.loseLife(); return;
      }
    }
    this.enemies = this.enemies.filter(e => !e.dead);

    // Boss-level completion: all bosses defeated
    if (this.bossCount > 0 && !this._bossDefeated && !this.enemies.some(e => e.isBoss)) {
      this._bossDefeated = true;
      this.nextLevel();
      return;
    }

    // Goal — advance to next level (only in non-boss levels)
    const g = this.goal;
    if (this.bossCount === 0 && g &&
        this.pX + this.pW > g.x && this.pX < g.x + g.w &&
        this.pY + this.pH > g.y && this.pY < g.y + g.h)
      this.nextLevel();

    // Camera follows player
    this.camX = Phaser.Math.Clamp(this.pX - W/2 + this.pW/2, 0, this.WORLD_W - W);

    const total = (window.FORGE_LEVEL_DATA && window.FORGE_LEVEL_DATA.length) || 1;
    const lvlSuffix = total > 1 ? ('  Lv ' + (this._levelIndex + 1) + '/' + total) : '';
    this.scoreTxt.setText('Score: ' + this.score + lvlSuffix);
    this.livesTxt.setText('Lives: ' + this.lives);

    // Spec 29 — keep autosave state current (called every frame, very cheap)
    this._elapsedMs = (this._elapsedMs || 0) + delta;
    AutosaveManager.update({ score: this.score, playerX: this.pX, playerY: this.pY, elapsedMs: this._elapsedMs });

    this.draw();
  }

  loseLife() {
    window.ForgeAudio && window.ForgeAudio.sfx('hurt'); Haptics.hurt();
    this.lives--;
    if (this.lives <= 0) {
      AutosaveManager.clearLevel(); // Spec 29 — game over: wipe autosave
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
    const hasSprBoss  = this.textures.exists('spr_boss');
    for (const e of this.enemies) {
      const ew = e.w || 36, eh = e.h || 40;
      if (e.isBoss) {
        // ── Boss ──────────────────────────────────────────────────────────────
        if (hasSprBoss) {
          if (!e._img) { e._img = this.add.image(0, 0, 'spr_boss').setDepth(4); e._img.setDisplaySize(ew * 2.0, eh * 2.0); }
          e._img.setPosition(e.x - cx + ew / 2, e.y + eh / 2);
          e._img.setFlipX(e.vx < 0);
        } else if (hasSprEnemy) {
          if (!e._img) { e._img = this.add.image(0, 0, 'spr_enemy').setDepth(4); e._img.setDisplaySize(ew * 2.0, eh * 2.0); }
          e._img.setPosition(e.x - cx + ew / 2, e.y + eh / 2);
          e._img.setFlipX(e.vx < 0);
        } else {
          // Shape: dark-red body with skull circle
          this.gfx.fillStyle(0x8b0000);
          this.gfx.fillRect(e.x - cx, e.y, ew, eh);
          this.gfx.fillStyle(0xff4444);
          this.gfx.fillCircle(e.x - cx + ew / 2, e.y + eh * 0.3, ew * 0.22);
          this.gfx.fillStyle(0x111111);
          // Eyes
          this.gfx.fillCircle(e.x - cx + ew * 0.35, e.y + eh * 0.28, ew * 0.07);
          this.gfx.fillCircle(e.x - cx + ew * 0.65, e.y + eh * 0.28, ew * 0.07);
        }
        // Boss HP bar (above the boss, in world space)
        const barW = ew, barH = 7, bx = e.x - cx, by = e.y - 14;
        this.gfx.fillStyle(0x550000); this.gfx.fillRect(bx, by, barW, barH);
        this.gfx.fillStyle(0xff3333);
        this.gfx.fillRect(bx, by, barW * Math.max(0, (e.hp || 0) / (e.maxHp || 1)), barH);
      } else {
        // ── Regular enemy ─────────────────────────────────────────────────────
        if (hasSprEnemy) {
          if (!e._img) { e._img = this.add.image(0, 0, 'spr_enemy').setDepth(4); e._img.setDisplaySize(ew * 2.0, eh * 2.0); }
          e._img.setPosition(e.x - cx + ew / 2, e.y + eh / 2);
          e._img.setFlipX(e.vx < 0);
        } else {
          this.gfx.fillStyle(hexN(CLR_ENEMY));
          this.gfx.fillRect(e.x - cx, e.y, ew, eh);
        }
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
      // ── Sprite path: position + squash/stretch the Phaser image ──────────
      const jumpKey = 'spr_player_jump';
      const walkKey = 'spr_player_walk';
      const useKey  = (airborne && this.textures.exists(jumpKey)) ? jumpKey
                    : (step === 1 && this.textures.exists(walkKey)) ? walkKey
                    : 'spr_player';
      if (this._playerSpr.texture && this._playerSpr.texture.key !== useKey)
        this._playerSpr.setTexture(useKey);

      // Base display dimensions
      const baseW = this.pW * 2.2;
      const baseH = this.pH * 2.0;

      // Compute squash/stretch scale and lean angle from current state.
      // This simulates animation feel from a SINGLE uploaded frame.
      let sx = 1, sy = 1, angle = 0;

      if (this._landTimer > 0) {
        // Landing squash: wide + short, then bounce back (eases out over 120 ms)
        const t = this._landTimer / 120;
        sx = 1 + t * 0.25;   // up to 25% wider
        sy = 1 - t * 0.20;   // up to 20% shorter
      } else if (airborne) {
        // In the air: stretch tall + slight forward lean
        const rise = Math.max(0, -this.pVY / 700); // 0 at apex, 1 at full jump
        sy = 1 + rise * 0.18;
        sx = 1 - rise * 0.08;
        angle = fr ? 7 : -7;
      } else if (step === 1) {
        // Walk cycle: alternating squash at stride rhythm using _walkFrame
        const phase = Math.abs(Math.sin(this._walkFrame * Math.PI));
        sx = 1 - phase * 0.06;
        sy = 1 + phase * 0.07;
        angle = fr ? 4 : -4; // slight forward lean
      } else {
        // Idle breathing: gentle scale pulse (~1.5 Hz)
        const breathe = Math.sin(this._idleT * 0.0094) * 0.018;
        sy = 1 + breathe;
        sx = 1 - breathe * 0.5;
      }

      this._playerSpr.setDisplaySize(baseW * sx, baseH * sy);
      this._playerSpr.setAngle(angle);
      this._playerSpr.setPosition(px + this.pW / 2, py + this.pH / 2);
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

// ── LEVEL COMPLETE INTERSTITIAL — with stars + next-level teaser ──────────────
class LevelCompleteScene extends Phaser.Scene {
  constructor() { super('LevelComplete'); }

  init(d) {
    this.levelIndex = d.levelIndex; this.nextIdx = d.nextIdx;
    this.score = d.score;          this.lives  = d.lives;
    // Stars: 1★ for any finish, 2★ for decent score, 3★ for great score
    const s = this.score;
    this.stars = s >= 350 ? 3 : s >= 150 ? 2 : 1;
    SaveManager.setLevelStars(this.levelIndex, this.stars);
  }

  create() {
    this.cameras.main.setBackgroundColor('#001220');
    this._t = 0; this._phase = 'stars';

    this.add.text(W/2, 110, 'LEVEL COMPLETE!', { fontSize:'34px', color:CLR_COIN, fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 165, 'Score: ' + this.score, { fontSize:'22px', color:'#fff' }).setOrigin(0.5);

    // ── Animated stars ───────────────────────────────────────────────────────
    const total = SaveManager.getTotalStars();
    this._starTxts = [];
    const starX = [-72, 0, 72];
    for (let i = 0; i < 3; i++) {
      const filled = i < this.stars;
      const t = this.add.text(W/2 + starX[i], 240, '★', {
        fontSize:'52px', color: filled ? '#FFD700' : 'rgba(255,255,255,0.18)'
      }).setOrigin(0.5).setScale(0.3);
      this._starTxts.push(t);
    }
    this.add.text(W/2, 296, 'Total: ' + total + '★', { fontSize:'13px', color:'rgba(255,255,255,0.4)' }).setOrigin(0.5);

    // ── Next-level teaser (hidden until phase='teaser') ──────────────────────
    this._nextLbl    = this.add.text(W/2, 344, 'NEXT LEVEL', { fontSize:'13px', color:'#fbbf24', fontStyle:'bold' }).setOrigin(0.5).setAlpha(0);
    this._teaserGfx  = this.add.graphics().setAlpha(0);
    this._teaserLbl  = this.add.text(W/2, 514, '', { fontSize:'13px', color:'rgba(255,255,255,0.55)' }).setOrigin(0.5).setAlpha(0);

    // ── Buttons (hidden until phase='buttons') ───────────────────────────────
    this._btn1 = this.add.text(W/2, 648, 'Next Level →', {
      fontSize:'19px', color:'#fff', backgroundColor:'#ff5c35', padding:{x:28,y:14}
    }).setOrigin(0.5).setAlpha(0).setInteractive({ useHandCursor:true });
    this._btn2 = this.add.text(W/2, 718, 'Menu', {
      fontSize:'16px', color:'rgba(255,255,255,0.7)', backgroundColor:'rgba(255,255,255,0.1)', padding:{x:22,y:10}
    }).setOrigin(0.5).setAlpha(0).setInteractive({ useHandCursor:true });

    const self = this;
    this._btn1.on('pointerdown', () => self.scene.start('Game', { levelIndex:self.nextIdx, score:self.score, lives:self.lives }));
    this._btn2.on('pointerdown', () => self.scene.start('Menu'));
    this.input.on('pointerdown', () => {
      if (self._phase === 'buttons')
        self.scene.start('Game', { levelIndex:self.nextIdx, score:self.score, lives:self.lives });
    });

    // Auto-advance after 14 s
    this.time.delayedCall(14000, () => {
      if (self.scene.isActive('LevelComplete'))
        self.scene.start('Game', { levelIndex:self.nextIdx, score:self.score, lives:self.lives });
    });
  }

  update(_, delta) {
    this._t += delta / 1000;
    const starDelays = [0, 0.35, 0.7];
    for (let i = 0; i < 3; i++) {
      const elapsed = this._t - starDelays[i];
      if (elapsed > 0) {
        const bounce = 1 + 0.18 * Math.max(0, Math.sin(elapsed * 8));
        const scale = Math.min(1.0, elapsed * 2.5);
        this._starTxts[i].setScale(scale * bounce);
      }
    }
    if (this._t > 1.4 && this._phase === 'stars') {
      this._phase = 'teaser';
      this._nextLbl.setAlpha(1);
      this._drawTeaser();
    }
    if (this._t > 1.4) {
      const a = Math.min(1, (this._t - 1.4) / 0.5);
      this._teaserGfx.setAlpha(a); this._teaserLbl.setAlpha(a);
    }
    if (this._t > 3.8 && this._phase === 'teaser') {
      this._phase = 'buttons';
      this._btn1.setAlpha(1); this._btn2.setAlpha(1);
    }
  }

  _drawTeaser() {
    const nd = window.FORGE_LEVEL_DATA && window.FORGE_LEVEL_DATA[this.nextIdx];
    const G = this._teaserGfx;
    const tx = W/2-138, ty = 362, tw = 276, th = 130;
    G.fillStyle(0x1a3a5c); G.fillRoundedRect(tx, ty, tw, th, 8);
    if (nd && nd.tiles) {
      const rows = nd.tiles.length, cols = (nd.tiles[0]||[]).length || 20;
      const tW = tw/cols, tH = th/rows;
      const clrs = [0x1a3a5c, 0x4a6340, 0x8B5E3C, 0xcc3333, 0xfbbf24];
      for (let r=0; r<rows; r++) for (let c=0; c<cols; c++) {
        const t = nd.tiles[r][c];
        if (!t) continue;
        G.fillStyle(clrs[t]||0x888888);
        G.fillRect(tx+c*tW, ty+r*tH, tW, tH);
      }
    }
    G.lineStyle(1, 0xffffff, 0.25); G.strokeRoundedRect(tx, ty, tw, th, 8);

    let msg = 'A new challenge awaits';
    if (nd) {
      const ents = nd.entities || [];
      const gems  = ents.filter(e => e.type==='gem').length;
      const enems = ents.filter(e => e.type==='enemy').length;
      if (gems > 0) msg = gems + ' gem' + (gems>1?'s':'') + ' hidden inside';
      else if (enems > 1) msg = enems + ' enemies patrol this level';
    }
    this._teaserLbl.setText(msg);
  }
}

// ── WIN SCENE ─────────────────────────────────────────────────────────────────
class WinScene extends Phaser.Scene {
  constructor() { super('Win'); }
  init(d) { this.score = d.score; }
  create() {
    this.cameras.main.setBackgroundColor('#0d1b2a');
    // Spec 34 — submit final score via retry queue (survives network drops)
    const _api = window.FORGE_API_BASE || '';
    const _gid = window.FORGE_GAME_ID  || '';
    if (_api && _gid) {
      RequestQueue.enqueue(
        _api + '/leaderboard/' + _gid + '/score', 'POST',
        { score: this.score, metadata: { source: 'win' } }
      );
    }
    // TODO: themed victory celebration
    this.add.text(W/2, 260, 'YOU WIN!!!', { fontSize:'42px', color:CLR_COIN, fontStyle:'bold' }).setOrigin(0.5);
    this.add.text(W/2, 340, 'Score: ' + this.score, { fontSize:'28px', color:'#fff' }).setOrigin(0.5);
    // Share button (Spec 48 — Social Sharing)
    const shareBtn = this.add.text(W/2, 410, '📤 Share Score', {
      fontSize: '18px', color: '#7b5cf0', fontStyle: 'bold',
      backgroundColor: '#1a1a1d', padding: { x: 16, y: 8 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    shareBtn.on('pointerover',  () => shareBtn.setStyle({ color: '#a78bfa' }));
    shareBtn.on('pointerout',   () => shareBtn.setStyle({ color: '#7b5cf0' }));
    shareBtn.on('pointerdown',  () => {
      const text = 'I scored ' + this.score + ' on ' + (window.FORGE_GAME_TITLE || 'Forge Game') + '! Can you beat it?';
      const url  = window.location.href;
      if (navigator.share) {
        navigator.share({ title: window.FORGE_GAME_TITLE || 'Forge Game', text, url }).catch(() => {});
      } else {
        navigator.clipboard && navigator.clipboard.writeText(text + ' ' + url).then(() => {
          shareBtn.setText('✅ Link Copied!');
          this.time.delayedCall(2000, () => shareBtn.setText('📤 Share Score'));
        });
      }
    });

    this.add.text(W/2, 470, 'Tap anywhere to Play Again', { fontSize:'18px', color:'#aaa' }).setOrigin(0.5);
    this.input.on('pointerdown', (_p: any, _go: any, _ge: any, evt: any) => {
      if (evt && evt.gameObject === shareBtn) return; // don't restart if share was tapped
      this.scene.start('Game');
    });
  }
}

// ── CINEMATIC SCENE — plays a video URL between levels ────────────────────────
class CinematicScene extends Phaser.Scene {
  constructor() { super('Cinematic'); }

  init(d) {
    this._url     = d.videoUrl;
    this._nextIdx = d.nextIdx ?? -1; // -1 → go to Win after cinematic
    this._score   = d.score   ?? 0;
    this._lives   = d.lives   ?? 3;
    this._lvIdx   = d.levelIndex ?? 0;
    this._done    = false;
  }

  create() {
    this.cameras.main.setBackgroundColor(0x000000);

    // Create an HTML5 <video> element layered over the canvas
    this._vid = document.createElement('video');
    this._vid.src  = this._url;
    this._vid.autoplay   = true;
    this._vid.playsInline = true;
    this._vid.controls   = false;
    Object.assign(this._vid.style, {
      position: 'fixed', top: '0', left: '0',
      width: '100%', height: '100%',
      zIndex: '9998', background: '#000',
      objectFit: 'contain',
    });
    document.body.appendChild(this._vid);
    this._vid.play().catch(() => this._end()); // auto-play blocked → skip
    this._vid.addEventListener('ended', () => this._end());
    this._vid.addEventListener('error', () => this._end());

    // Skip prompt (shown immediately)
    this.add.text(W - 16, H - 36, '▶ Skip', {
      fontSize: '18px', color: '#ffffff',
      backgroundColor: '#00000099', padding: { x: 10, y: 6 },
    }).setOrigin(1, 1).setScrollFactor(0).setDepth(100)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this._end());

    this.input.keyboard.on('keydown-ESC',   () => this._end());
    this.input.keyboard.on('keydown-SPACE', () => this._end());
  }

  _end() {
    if (this._done) return;
    this._done = true;
    this._cleanupVideo();
    if (this._nextIdx < 0) {
      this.scene.start('Win', { score: this._score });
    } else {
      this.scene.start('LevelComplete', {
        levelIndex: this._lvIdx, nextIdx: this._nextIdx,
        score: this._score, lives: this._lives,
      });
    }
  }

  _cleanupVideo() {
    if (this._vid) {
      try { this._vid.pause(); document.body.removeChild(this._vid); } catch {}
      this._vid = null;
    }
  }

  shutdown() { this._cleanupVideo(); }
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
  scene: [ColdOpenScene, MenuScene, GameScene, CinematicScene, LevelCompleteScene, WinScene, GameOverScene],
  scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.CENTER_BOTH },
});
`.trim();
