/**
 * Spec 44 — Card / Memory Engine
 * Used when gdd.meta.genre includes "card", "deck-builder", or "memory".
 */

export const CARD_SYSTEM_PROMPT = `You are designing a card-based memory matching game.
Create a set of 16 unique card pairs (8 pairs total for 4×4 grid, or 12 pairs for 4×6).
Each card has a face emoji or short label (2 chars max) and a numeric value (0–11).
Design a theme (animals, space, food, etc.) and name each pair.
Return JSON: { pairCount: 8, theme: "...", cards: [{value, emoji, name}] }`;

export const CARD_SCAFFOLD = `
// ── CARD ENGINE SCAFFOLD (Spec 44) ────────────────────────────────────────────
// Memory card-match game. Tap to reveal, find matching pairs to win.

const CARD_CONFIG = window.FORGE_CARD_CONFIG || {
  pairCount: 8,
  cols: 4,
  cardW: 110, cardH: 140,
};

const CardEngine = {
  deck: [], selected: [], matchCount: 0, moveCount: 0,
  locked: false,   // true while flip-back delay is active
  isComplete: false,

  init(config) {
    const pc = (config?.pairCount ?? CARD_CONFIG.pairCount);
    const cards = config?.cards ?? [];
    this.matchCount = 0; this.moveCount = 0; this.locked = false; this.isComplete = false;
    this.selected = [];

    // Build paired deck
    const deck = [];
    for (let i = 0; i < pc; i++) {
      const card = cards[i] ?? { value: i, emoji: String.fromCodePoint(0x1F600 + i), name: 'Card ' + (i+1) };
      for (let j = 0; j < 2; j++) {
        deck.push({ id: i+'-'+j, value: card.value, emoji: card.emoji,
          isFaceUp: false, isMatched: false, x: 0, y: 0 });
      }
    }
    // Fisher-Yates shuffle
    for (let i = deck.length-1; i > 0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    // Layout
    const cols = CARD_CONFIG.cols;
    const cw = CARD_CONFIG.cardW, ch = CARD_CONFIG.cardH, gap = 10;
    const startX = (540 - cols*(cw+gap) + gap) / 2 + cw/2;
    const startY = 160;
    deck.forEach((c,i) => {
      c.x = startX + (i%cols)*(cw+gap);
      c.y = startY + Math.floor(i/cols)*(ch+gap);
    });
    this.deck = deck;
  },

  handleTap(x, y) {
    if (this.locked) return;
    const cw = CARD_CONFIG.cardW, ch = CARD_CONFIG.cardH;
    const card = this.deck.find(c =>
      !c.isFaceUp && !c.isMatched &&
      Math.abs(c.x-x) < cw/2 && Math.abs(c.y-y) < ch/2
    );
    if (!card) return;

    card.isFaceUp = true;
    this.selected.push(card);

    if (this.selected.length === 2) {
      this.moveCount++;
      if (this.selected[0].value === this.selected[1].value) {
        this.selected.forEach(c => c.isMatched = true);
        this.matchCount++;
        this.selected = [];
        if (this.matchCount === this.deck.length/2) this.isComplete = true;
      } else {
        this.locked = true;
        setTimeout(() => {
          this.selected.forEach(c => c.isFaceUp = false);
          this.selected = []; this.locked = false;
        }, 900);
      }
    }
  },

  render(gfx, scene, W, H) {
    const cw = CARD_CONFIG.cardW, ch = CARD_CONFIG.cardH;
    for (const card of this.deck) {
      const x = card.x - cw/2, y = card.y - ch/2;
      if (card.isMatched) {
        gfx.fillStyle(0x064e3b, 1); gfx.fillRoundedRect(x, y, cw, ch, 10);
      } else if (card.isFaceUp) {
        gfx.fillStyle(0xffffff, 1); gfx.fillRoundedRect(x, y, cw, ch, 10);
        scene.add.text(card.x, card.y, card.emoji || String(card.value+1),
          { fontSize:'36px' }).setOrigin(0.5).setDepth(10);
      } else {
        gfx.fillStyle(0x3730a3, 1); gfx.fillRoundedRect(x, y, cw, ch, 10);
        gfx.lineStyle(2, 0x7b5cf0, 1); gfx.strokeRoundedRect(x, y, cw, ch, 10);
      }
    }
  },
};
`;
