/**
 * Spec 28 — AI-assisted translation generator.
 * Generates initial translations for all supported locales using Claude.
 * Run once to bootstrap, then refine manually.
 * Usage: npx ts-node scripts/generate-translations.ts [project-id]
 *   project-id: optional — defaults to apps/api/src/i18n/en.json (platform strings)
 *
 * Requires: ANTHROPIC_API_KEY in environment
 */
import Anthropic from "@anthropic-ai/sdk";
import fs from "fs/promises";
import path from "path";

const client = new Anthropic();

const LOCALES: Record<string, string> = {
  es: "Spanish",
  pt: "Brazilian Portuguese",
  fr: "French",
  de: "German",
  ja: "Japanese",
  ko: "Korean",
  zh: "Simplified Chinese",
  ar: "Arabic",
  ru: "Russian",
  hi: "Hindi",
};

const LOCALE_META: Record<string, { name: string; dir: string; flag: string }> = {
  es: { name: "Español",   dir: "ltr", flag: "🇪🇸" },
  pt: { name: "Português", dir: "ltr", flag: "🇧🇷" },
  fr: { name: "Français",  dir: "ltr", flag: "🇫🇷" },
  de: { name: "Deutsch",   dir: "ltr", flag: "🇩🇪" },
  ja: { name: "日本語",     dir: "ltr", flag: "🇯🇵" },
  ko: { name: "한국어",     dir: "ltr", flag: "🇰🇷" },
  zh: { name: "中文",       dir: "ltr", flag: "🇨🇳" },
  ar: { name: "العربية",   dir: "rtl", flag: "🇸🇦" },
  ru: { name: "Русский",   dir: "ltr", flag: "🇷🇺" },
  hi: { name: "हिन्दी",     dir: "ltr", flag: "🇮🇳" },
};

async function translateJson(source: object, targetLocale: string, langName: string): Promise<object> {
  const res = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4000,
    system: `You are a professional game localization expert.
Translate the provided JSON from English to ${langName}.
Rules:
- Keep all {{variable}} placeholders exactly as-is
- Keep all JSON keys exactly as-is — only translate string values
- Use casual gaming tone, not formal
- Return ONLY valid JSON — no commentary, no markdown fences`,
    messages: [{
      role: "user",
      content: `Translate this English game UI JSON to ${langName}:\n\n${JSON.stringify(source, null, 2)}`,
    }],
  });

  const text = res.content[0].type === "text" ? res.content[0].text : "{}";
  return JSON.parse(text.replace(/```json\n?|```/g, "").trim());
}

async function main() {
  const projectId = process.argv[2];
  const enPath = projectId
    ? `projects/${projectId}/game/src/i18n/en.json`
    : "apps/api/src/i18n/en.json";

  const outDir = projectId
    ? `projects/${projectId}/game/src/i18n/translations`
    : "apps/api/src/i18n/translations";

  await fs.mkdir(outDir, { recursive: true });

  const source = JSON.parse(await fs.readFile(enPath, "utf-8"));
  console.log(`Source: ${enPath}`);
  console.log(`Output: ${outDir}/\n`);

  for (const [locale, langName] of Object.entries(LOCALES)) {
    const outPath = path.join(outDir, `${locale}.json`);
    try {
      await fs.access(outPath);
      console.log(`${locale}: already exists — skipping`);
      continue;
    } catch { /* file doesn't exist, proceed */ }

    console.log(`Generating ${locale} (${langName})...`);
    try {
      const translated = await translateJson(source, locale, langName);
      // Inject correct meta block
      (translated as any).meta = { locale, ...LOCALE_META[locale] };
      await fs.writeFile(outPath, JSON.stringify(translated, null, 2));
      console.log(`✓ ${locale} written to ${outPath}`);
    } catch (e) {
      console.error(`✗ ${locale} failed:`, e);
    }

    // Rate-limit between calls
    await new Promise(r => setTimeout(r, 1200));
  }

  console.log("\nDone! Have a native speaker review AI translations before shipping.");
}

main().catch(console.error);
