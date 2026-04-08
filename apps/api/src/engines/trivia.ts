/**
 * Spec 44 — Trivia / Quiz Engine
 * Used when gdd.meta.genre includes "trivia", "quiz", or "educational".
 */

export const TRIVIA_SYSTEM_PROMPT = `You are designing a trivia quiz game.
Generate exactly 30 multiple-choice questions for the given theme.
Mix: 10 easy, 14 medium, 6 hard.
Each question has exactly 4 answer options; correctIndex is 0–3.
Return JSON: { questions: [{ id, question, answers: [string×4], correctIndex, difficulty, explanation }] }`;

export const TRIVIA_SCAFFOLD = `
// ── TRIVIA ENGINE SCAFFOLD (Spec 44) ─────────────────────────────────────────
// Multiple-choice quiz with timer, streaks, and speed bonus scoring.

const TRIVIA_CONFIG = window.FORGE_TRIVIA_CONFIG || {
  timeLimit:  20,   // seconds per question
  questions:  [],   // loaded from GDD
};

const TriviaEngine = {
  questions: [], idx: 0,
  selected: null, answered: false,
  score: 0, streak: 0,
  timeLimit: 0, timeLeft: 0, timerActive: false,
  isComplete: false,

  init(config) {
    const qs = [...(config?.questions ?? TRIVIA_CONFIG.questions)];
    // Fisher-Yates shuffle
    for (let i = qs.length-1; i > 0; i--) {
      const j = Math.floor(Math.random()*(i+1)); [qs[i],qs[j]]=[qs[j],qs[i]];
    }
    this.questions = qs;
    this.idx = 0; this.selected = null; this.answered = false;
    this.score = 0; this.streak = 0; this.isComplete = false;
    this.timeLimit = config?.timeLimit ?? TRIVIA_CONFIG.timeLimit;
    this.timeLeft = this.timeLimit; this.timerActive = false;
  },

  start() { this.timerActive = true; },

  update(dt) {
    if (!this.timerActive || this.answered) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft === 0) { this.answered = true; this.streak = 0; }
  },

  selectAnswer(i) {
    if (this.answered) return;
    this.selected = i; this.answered = true; this.timerActive = false;
    const correct = i === this.current.correctIndex;
    if (correct) {
      this.streak++;
      const speedBonus = Math.floor((this.timeLeft / this.timeLimit) * 50);
      this.score += 100 + speedBonus + (this.streak > 2 ? this.streak * 10 : 0);
    } else { this.streak = 0; }
  },

  next() {
    if (this.idx >= this.questions.length - 1) { this.isComplete = true; return; }
    this.idx++; this.selected = null; this.answered = false;
    this.timeLeft = this.timeLimit; this.timerActive = true;
  },

  render(scene, W, H) {
    const q = this.current;
    if (!q) return;

    // Timer bar
    const barW = (this.timeLeft / this.timeLimit) * (W - 40);
    const barColor = this.timeLeft > 10 ? 0x22c55e : this.timeLeft > 5 ? 0xf59e0b : 0xef4444;
    // (drawn by the scene's graphics object externally)

    // Question progress
    // Scene text updated externally via TriviaEngine.current + .progress + .score
  },

  get current()  { return this.questions[this.idx]; },
  get progress() { return (this.idx + 1) / Math.max(1, this.questions.length); },
  get isCorrect(){ return this.selected === this.current?.correctIndex; },
  get timerPct() { return this.timeLeft / this.timeLimit; },
};

// ── TRIVIA SCENE ─────────────────────────────────────────────────────────────
class TriviaScene extends Phaser.Scene {
  constructor() { super('TriviaGame'); }

  create() {
    const W = this.scale.width, H = this.scale.height;
    TriviaEngine.init(window.FORGE_TRIVIA_CONFIG);
    TriviaEngine.start();
    this._gfx = this.add.graphics();
    this._redraw();

    this.input.on('pointerdown', p => {
      if (TriviaEngine.answered) { TriviaEngine.next(); if (!TriviaEngine.isComplete) this._redraw(); else this.scene.start('Win'); }
      else { this._handleTap(p.x, p.y); }
    });
  }

  update(_, dt) { TriviaEngine.update(dt / 1000); this._drawTimer(); }

  _handleTap(x, y) {
    const W = this.scale.width;
    const btnH = 64, gap = 12, startY = 440;
    for (let i = 0; i < 4; i++) {
      const by = startY + i*(btnH+gap);
      if (y >= by && y <= by+btnH) { TriviaEngine.selectAnswer(i); this._redraw(); break; }
    }
  }

  _redraw() {
    const W = this.scale.width, H = this.scale.height;
    this._gfx.clear();
    this.children.list.filter(c => c !== this._gfx).forEach(c => c.destroy());

    const q = TriviaEngine.current;
    if (!q) return;

    // Background
    this._gfx.fillStyle(0x0f0f11, 1); this._gfx.fillRect(0, 0, W, H);

    // Progress & score
    this.add.text(20, 20, \`Q \${TriviaEngine.idx+1}/\${TriviaEngine.questions.length}\`, { fontSize:'13px', color:'#9ca3af' });
    this.add.text(W-20, 20, \`Score: \${TriviaEngine.score}\`, { fontSize:'13px', color:'#9ca3af' }).setOrigin(1,0);
    if (TriviaEngine.streak > 1) this.add.text(W/2, 20, \`🔥 x\${TriviaEngine.streak}\`, { fontSize:'13px', color:'#f97316' }).setOrigin(0.5,0);

    // Question
    this.add.text(W/2, 120, q.question, { fontSize:'18px', color:'#f3f4f6', wordWrap:{width:W-40}, align:'center' }).setOrigin(0.5,0);

    // Answers
    const btnH = 64, gap = 12, startY = 440;
    q.answers.forEach((ans, i) => {
      let bg = 0x1a1a1d;
      if (TriviaEngine.answered) {
        if (i === q.correctIndex) bg = 0x065f46;
        else if (i === TriviaEngine.selected) bg = 0x7f1d1d;
      }
      this._gfx.fillStyle(bg, 1); this._gfx.fillRoundedRect(20, startY+i*(btnH+gap), W-40, btnH, 10);
      this.add.text(W/2, startY+i*(btnH+gap)+btnH/2, ans, { fontSize:'15px', color:'#f3f4f6', wordWrap:{width:W-60} }).setOrigin(0.5);
    });

    if (TriviaEngine.answered) {
      const msg = TriviaEngine.isCorrect ? '✓ Correct!' : '✗ ' + (q.explanation || 'Wrong!');
      this.add.text(W/2, 720, msg, { fontSize:'14px', color: TriviaEngine.isCorrect ? '#4ade80' : '#f87171', wordWrap:{width:W-40}, align:'center' }).setOrigin(0.5);
      this.add.text(W/2, 760, 'Tap to continue', { fontSize:'12px', color:'#6b7280' }).setOrigin(0.5);
    }
  }

  _drawTimer() {
    const W = this.scale.width;
    const bw = TriviaEngine.timerPct * (W-40);
    const col = TriviaEngine.timerPct > 0.5 ? 0x22c55e : TriviaEngine.timerPct > 0.25 ? 0xf59e0b : 0xef4444;
    this._gfx.fillStyle(0x374151,1); this._gfx.fillRect(20, 55, W-40, 8);
    this._gfx.fillStyle(col,1);      this._gfx.fillRect(20, 55, bw, 8);
  }
}
`;
