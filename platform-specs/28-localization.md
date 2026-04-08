# AGENT SPEC: Localization (i18n)
**Agent Name:** localization-agent
**Reads:** `gdd.json` + existing game source + platform UI source
**Writes:** i18n framework, translation files, language picker, RTL support
**Depends On:** 22-live-content-updates.md complete (strings system)

---

## What This Builds

- Language detection and picker in game and platform
- Translation file structure for all game strings
- AI-assisted translation via Claude API for initial translations
- RTL (right-to-left) layout support for Arabic, Hebrew
- Regional number/currency/date formatting
- Language-specific font loading

---

## Step 1: Translation File Structure

Write `projects/{project-id}/game/src/i18n/translations/en.json`:

```json
{
  "meta": {
    "locale": "en",
    "name": "English",
    "dir": "ltr",
    "flag": "🇺🇸"
  },
  "ui": {
    "play": "Play",
    "settings": "Settings",
    "back": "Back",
    "retry": "Try Again",
    "next": "Next Level",
    "menu": "Menu",
    "pause": "Pause",
    "resume": "Resume",
    "loading": "Loading...",
    "levelComplete": "Level Complete!",
    "levelFailed": "So close!",
    "newHighScore": "New Best!",
    "tapToStart": "Tap to Start",
    "score": "Score",
    "best": "Best",
    "stars": "Stars",
    "level": "Level {{n}}",
    "freeToDownload": "Free to Download"
  },
  "tutorial": {
    "hint_jump": "Tap right side to jump",
    "hint_collect": "Collect acorns for points",
    "hint_avoid": "Avoid the owls"
  },
  "settings": {
    "title": "Settings",
    "music": "Music",
    "sfx": "Sound Effects",
    "language": "Language",
    "accessibility": "Accessibility",
    "privacy": "Privacy Policy",
    "restore": "Restore Purchases",
    "version": "Version {{v}}"
  },
  "store": {
    "shopTitle": "Shop",
    "removeAds": "Remove Ads",
    "removeAdsDesc": "Play without any advertisements",
    "restore": "Restore previous purchases",
    "buyButton": "{{price}}"
  },
  "notifications": {
    "comeback_24h": "Level {{level}} is waiting for you.",
    "comeback_3d": "Your adventure is only half complete.",
    "comeback_7d": "The forest misses you. Come back!"
  },
  "daily": {
    "title": "Daily Reward",
    "claim": "Claim",
    "streakDay": "Day {{n}}",
    "reward_coins": "{{amount}} Coins",
    "reward_hint": "Level Hint",
    "reward_life": "Extra Life"
  }
}
```

Mirror this structure for each supported language. Create stubs at minimum:
`es.json` (Spanish), `pt.json` (Portuguese/Brazil), `fr.json` (French),
`de.json` (German), `ja.json` (Japanese), `ko.json` (Korean),
`zh.json` (Simplified Chinese), `ar.json` (Arabic — RTL),
`ru.json` (Russian), `hi.json` (Hindi)

---

## Step 2: i18n Engine

Write `projects/{project-id}/game/src/i18n/i18n.ts`:

```typescript
type TranslationData = Record<string, any>;

const SUPPORTED_LOCALES = [
  { code: "en", name: "English",    dir: "ltr", flag: "🇺🇸" },
  { code: "es", name: "Español",    dir: "ltr", flag: "🇪🇸" },
  { code: "pt", name: "Português",  dir: "ltr", flag: "🇧🇷" },
  { code: "fr", name: "Français",   dir: "ltr", flag: "🇫🇷" },
  { code: "de", name: "Deutsch",    dir: "ltr", flag: "🇩🇪" },
  { code: "ja", name: "日本語",     dir: "ltr", flag: "🇯🇵" },
  { code: "ko", name: "한국어",     dir: "ltr", flag: "🇰🇷" },
  { code: "zh", name: "中文",       dir: "ltr", flag: "🇨🇳" },
  { code: "ar", name: "العربية",   dir: "rtl", flag: "🇸🇦" },
  { code: "ru", name: "Русский",    dir: "ltr", flag: "🇷🇺" },
] as const;

export type LocaleCode = typeof SUPPORTED_LOCALES[number]["code"];

class I18n {
  private locale: LocaleCode = "en";
  private translations: TranslationData = {};
  private fallback: TranslationData = {};

  /** Detect locale from device, fall back to English */
  async init(): Promise<void> {
    const deviceLocale = navigator.language.split("-")[0] as LocaleCode;
    const supported = SUPPORTED_LOCALES.find(l => l.code === deviceLocale);
    const saved = localStorage.getItem("forge_locale") as LocaleCode | null;

    this.locale = saved ?? (supported?.code ?? "en");
    await this.loadLocale(this.locale);
    await this.loadLocale("en"); // Always load English as fallback
    this.fallback = this.translations;

    // Apply RTL if needed
    const localeConfig = SUPPORTED_LOCALES.find(l => l.code === this.locale);
    document.documentElement.dir = localeConfig?.dir ?? "ltr";
  }

  async setLocale(code: LocaleCode): Promise<void> {
    this.locale = code;
    localStorage.setItem("forge_locale", code);
    await this.loadLocale(code);

    const localeConfig = SUPPORTED_LOCALES.find(l => l.code === code);
    document.documentElement.dir = localeConfig?.dir ?? "ltr";

    // Reload the current scene to apply new language
    window.dispatchEvent(new CustomEvent("locale-changed", { detail: code }));
  }

  private async loadLocale(code: string): Promise<void> {
    try {
      const module = await import(`./translations/${code}.json`);
      this.translations = module.default;
    } catch {
      console.warn(`Translation not found for locale: ${code}`);
    }
  }

  /**
   * Translate a key. Supports template variables: t("level", { n: 5 }) → "Level 5"
   * Falls back to English if key missing in current locale.
   */
  t(key: string, vars?: Record<string, string | number>): string {
    const value = this.getNestedKey(this.translations, key)
      ?? this.getNestedKey(this.fallback, key)
      ?? key; // Last resort: return the key itself

    if (!vars) return value;
    return value.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? k));
  }

  private getNestedKey(obj: TranslationData, key: string): string | null {
    return key.split(".").reduce((acc, part) =>
      acc && typeof acc === "object" ? acc[part] : null, obj) as string | null;
  }

  /** Format a number for the current locale */
  formatNumber(n: number): string {
    return new Intl.NumberFormat(this.locale).format(n);
  }

  /** Format currency for the current locale */
  formatCurrency(amount: number, currency = "USD"): string {
    return new Intl.NumberFormat(this.locale, {
      style: "currency", currency
    }).format(amount);
  }

  get currentLocale(): LocaleCode { return this.locale; }
  get supportedLocales() { return SUPPORTED_LOCALES; }
  get isRTL(): boolean {
    return SUPPORTED_LOCALES.find(l => l.code === this.locale)?.dir === "rtl";
  }
}

// Singleton
export const i18n = new I18n();
```

---

## Step 3: AI-Assisted Translation Generator

Write `scripts/generate-translations.ts`:

```typescript
/**
 * Generates initial translations for all supported locales using Claude.
 * Run once to bootstrap translations, then refine manually.
 * Usage: npx ts-node scripts/generate-translations.ts {project-id}
 */
import Anthropic from "@anthropic-ai/sdk";
import fs from "fs/promises";

const client = new Anthropic();
const LOCALES = ["es","pt","fr","de","ja","ko","zh","ar","ru"];

async function generateTranslation(
  sourceJson: object,
  targetLocale: string,
  targetLanguageName: string
): Promise<object> {
  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4000,
    system: `You are a professional game localization expert.
Translate the provided JSON translation file from English to ${targetLanguageName}.
Rules:
- Keep all {{variable}} placeholders exactly as-is
- Keep all JSON keys exactly as-is — only translate values
- Translate game-appropriate casual tone (not formal)
- For Japanese/Korean/Chinese: use appropriate gaming conventions
- For Arabic: right-to-left appropriate phrasing
- Return ONLY valid JSON, no commentary`,
    messages: [{
      role: "user",
      content: `Translate this English game UI to ${targetLanguageName}:\n\n${JSON.stringify(sourceJson, null, 2)}`
    }]
  });

  const text = response.content[0].type === "text" ? response.content[0].text : "{}";
  return JSON.parse(text.replace(/```json\n?|```/g, "").trim());
}

async function main() {
  const projectId = process.argv[2];
  const enPath = `projects/${projectId}/game/src/i18n/translations/en.json`;
  const source = JSON.parse(await fs.readFile(enPath, "utf-8"));

  const languageNames: Record<string, string> = {
    es: "Spanish", pt: "Brazilian Portuguese", fr: "French",
    de: "German", ja: "Japanese", ko: "Korean",
    zh: "Simplified Chinese", ar: "Arabic", ru: "Russian",
  };

  for (const locale of LOCALES) {
    const outPath = `projects/${projectId}/game/src/i18n/translations/${locale}.json`;
    try {
      await fs.access(outPath);
      console.log(`${locale}: already exists — skipping`);
      continue;
    } catch {}

    console.log(`Generating ${locale} (${languageNames[locale]})...`);
    const translated = await generateTranslation(source, locale, languageNames[locale]);
    await fs.writeFile(outPath, JSON.stringify(translated, null, 2));
    console.log(`✓ ${locale} written`);

    // Rate limit between calls
    await new Promise(r => setTimeout(r, 1000));
  }
}

main().catch(console.error);
```

---

## Step 4: Language Picker UI (In-Game)

Add to `SettingsScene.ts`:

```typescript
renderLanguagePicker(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const locales = i18n.supportedLocales;
  const cols = 3;
  const btnW = 150, btnH = 44, gap = 12;
  const startX = (W - (cols * btnW + (cols - 1) * gap)) / 2;
  const startY = 200;

  locales.forEach((locale, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * (btnW + gap);
    const y = startY + row * (btnH + gap);
    const isActive = i18n.currentLocale === locale.code;

    ctx.fillStyle = isActive ? "#ff5c35" : "rgba(255,255,255,0.1)";
    ctx.beginPath();
    ctx.roundRect(x, y, btnW, btnH, 8);
    ctx.fill();

    ctx.fillStyle = isActive ? "#fff" : "rgba(255,255,255,0.7)";
    ctx.font = "14px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${locale.flag} ${locale.name}`, x + btnW / 2, y + btnH / 2);
  });
}
```

---

## Step 5: RTL Canvas Rendering

For RTL locales (Arabic, Hebrew), the canvas needs mirrored layout.

Add to `GameEngine.ts` render loop:

```typescript
if (i18n.isRTL) {
  ctx.save();
  ctx.translate(this.canvasWidth, 0);
  ctx.scale(-1, 1);
  this.currentScene?.render(ctx);
  ctx.restore();
} else {
  this.currentScene?.render(ctx);
}
```

For HUD text in RTL mode, reverse the anchor points:
```typescript
// Instead of: ctx.textAlign = "left"; ctx.fillText(text, margin, y)
// Use:
ctx.textAlign = i18n.isRTL ? "right" : "left";
const textX = i18n.isRTL ? canvasW - margin : margin;
ctx.fillText(text, textX, y);
```

---

## Completion Status

Write `localization-agent-complete.json`:

```json
{
  "agent": "localization-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "localesSupported": ["en","es","pt","fr","de","ja","ko","zh","ar","ru"],
  "translationsGenerated": "AI-generated initial translations — review before shipping",
  "rtlSupported": true,
  "rtlLocales": ["ar"],
  "numberFormatting": "Intl.NumberFormat — locale-aware",
  "currencyFormatting": "Intl.NumberFormat with currency style",
  "nextStep": "Have a native speaker review AI translations before publishing to those markets"
}
```
