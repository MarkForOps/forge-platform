# AGENT SPEC: Store Publishing Agent
**Agent Name:** store-publishing-agent
**Reads:** `gdd.json` + `assets/manifest.json` + `builds/`
**Writes:** `/projects/{project-id}/store/`
**Depends On:** 05-build-deploy.md complete
**Next Agent:** Pipeline complete — notify human for review

---

## Your Job

Generate all App Store and Google Play metadata, prepare screenshots, and submit the game for review. You handle the content side of publication — the words, images, and compliance forms that the stores require. The build was uploaded in step 05; you now complete the listing.

---

## Step 1: Generate Store Metadata

Read `gdd.storePresence` and `gdd.meta`. Write `/projects/{project-id}/store/metadata.json`:

```json
{
  "ios": {
    "name": "<gdd.meta.title> — max 30 chars",
    "subtitle": "<catchy tagline> — max 30 chars",
    "description": "<170–4000 chars, see rules below>",
    "keywords": "<gdd.storePresence.keywords joined by comma, max 100 chars total>",
    "supportUrl": "https://yoursite.com/support",
    "privacyPolicyUrl": "https://yoursite.com/privacy",
    "category": "<gdd.storePresence.category>",
    "secondaryCategory": "<complementary category>",
    "contentRating": "<gdd.storePresence.contentRating>",
    "price": "free",
    "releaseNotes": "Initial release"
  },
  "android": {
    "title": "<gdd.meta.title> — max 50 chars",
    "shortDescription": "<gdd.storePresence.shortDescription> — max 80 chars",
    "fullDescription": "<500–4000 chars, see rules below>",
    "category": "<mapped from iOS category>",
    "contentRating": "<PEGI/ESRB equivalent>",
    "price": "free"
  }
}
```

### Description Writing Rules

Write the full description using this structure:

**Opening hook (1–2 sentences):** What the game feels like, not what it is. Lead with emotion, not features.

**Core loop (2–3 sentences):** What the player does. Simple, active language. "Match colorful runes." "Build your garden."

**Features list (3–5 bullet points):** • Beautiful hand-crafted levels • Daily challenges • No time pressure — play at your pace

**Call to action (1 sentence):** "Download free and start your adventure today."

**Never include:**
- Pricing claims ("Free forever", "No ads")
- Competitor mentions
- Promised future features
- Superlatives without substance ("Best game ever")
- Excessive capitalization or exclamation marks

---

## Step 2: Generate Screenshot Compositions

Screenshots are the #1 conversion driver in app stores. Generate marketing screenshots (not raw gameplay). Each screenshot = gameplay image + headline text overlay + device frame.

Using Sharp and Canvas, compose screenshots programmatically:

```typescript
import sharp from "sharp";
import { createCanvas, loadImage } from "canvas";

interface ScreenshotSpec {
  deviceSize: { width: number; height: number };
  headline: string;
  subheadline: string;
  gameplayImagePath: string;
  backgroundColor: string; // from gdd.artStyle.palette.background
}

async function composeScreenshot(spec: ScreenshotSpec, outputPath: string): Promise<void> {
  const canvas = createCanvas(spec.deviceSize.width, spec.deviceSize.height);
  const ctx = canvas.getContext("2d");

  // Background gradient
  const gradient = ctx.createLinearGradient(0, 0, 0, spec.deviceSize.height * 0.4);
  gradient.addColorStop(0, spec.backgroundColor);
  gradient.addColorStop(1, "#ffffff00");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, spec.deviceSize.width, spec.deviceSize.height);

  // Headline text
  ctx.font = `bold ${spec.deviceSize.width * 0.07}px Arial`;
  ctx.fillStyle = "#2C1810"; // Dark from palette
  ctx.textAlign = "center";
  ctx.fillText(spec.headline, spec.deviceSize.width / 2, spec.deviceSize.height * 0.12);

  // Subheadline
  ctx.font = `${spec.deviceSize.width * 0.04}px Arial`;
  ctx.fillStyle = "#5C4033";
  ctx.fillText(spec.subheadline, spec.deviceSize.width / 2, spec.deviceSize.height * 0.19);

  // Gameplay image (centered, takes up bottom 70%)
  const gameImg = await loadImage(spec.gameplayImagePath);
  const imgY = spec.deviceSize.height * 0.25;
  const imgH = spec.deviceSize.height * 0.72;
  const imgW = (gameImg.width / gameImg.height) * imgH;
  ctx.drawImage(gameImg, (spec.deviceSize.width - imgW) / 2, imgY, imgW, imgH);

  // Save
  const buffer = canvas.toBuffer("image/png");
  await sharp(buffer).toFile(outputPath);
}
```

### Required Screenshots

Generate for each of these device sizes:

**iOS (required sizes):**
- 6.9" Display: 1320×2868 (iPhone 16 Pro Max)
- 6.5" Display: 1284×2778 (iPhone 11 Pro Max)
- 5.5" Display: 1242×2208 (iPhone 8 Plus)
- iPad Pro 12.9": 2048×2732

**Android (required):**
- Phone: 1080×1920 minimum
- Tablet 7": 1200×1920
- Feature Graphic: 1024×500

**Screenshot set (create 5 per size):**
1. "Headline: [primary appeal]" — show main gameplay
2. "Headline: [secondary feature]" — show level select or progression
3. "Headline: [monetization value]" — show cosmetics or rewards
4. "Headline: [social proof or stat]" — e.g. "100 handcrafted levels"
5. "Headline: [emotional promise]" — e.g. "Play anywhere, anytime"

---

## Step 3: Generate Privacy Policy

Write `/projects/{project-id}/store/privacy-policy.md`:

```markdown
# Privacy Policy for [Game Title]

**Last updated:** [ISO date]

## Data We Collect

**We collect minimal data to provide and improve the game:**

- **Game progress:** Stored locally on your device only. We do not upload your save data.
- **Advertising data:** If you choose to watch rewarded ads, our ad partner (AppLovin/ironSource) may collect device advertising identifiers to serve relevant ads. You can opt out in your device settings.
- **Analytics:** We collect anonymous gameplay analytics (level attempts, completion rates) to improve game balance. This data cannot identify you personally.

## Advertising

This game shows optional rewarded ads and occasional interstitial ads.
Our ad partners may use cookies and similar technologies.
See AppLovin's privacy policy: https://www.applovin.com/privacy/

## In-App Purchases

Purchases are processed by Apple/Google. We do not store payment information.

## Children's Privacy

This game is rated [rating]. We do not knowingly collect data from children under 13.
If you believe we have collected data from a child, contact us immediately.

## Contact

privacy@[yourdomain].com
```

---

## Step 4: Complete the Age Rating Questionnaire

Based on `gdd.storePresence.contentRating`, answer the questionnaire for both stores:

For **4+ / Everyone:**
```json
{
  "cartoon_violence": false,
  "realistic_violence": false,
  "sexual_content": false,
  "nudity": false,
  "profanity": false,
  "drugs_alcohol": false,
  "horror": false,
  "gambling": false,
  "user_generated_content": false,
  "unrestricted_web_access": false,
  "location_sharing": false
}
```

Adjust based on actual game content. Document any `true` answers — these affect rating.

---

## Step 5: Submit via Fastlane Deliver

Update the Fastfile's `release` lane metadata and run:

```bash
cd /projects/{project-id}/game
bundle exec fastlane ios release
bundle exec fastlane android release
```

This uploads all metadata, screenshots, and submits for review.

---

## Step 6: Write Completion Status

Write `/projects/{project-id}/store-publishing-agent-complete.json`:

```json
{
  "agent": "store-publishing-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "submittedTo": ["app-store", "google-play"],
  "expectedReviewTime": {
    "ios": "24-48 hours",
    "android": "3-7 days"
  },
  "storeLinks": {
    "ios": "https://apps.apple.com/app/<app-id>",
    "android": "https://play.google.com/store/apps/details?id=<package>"
  },
  "reviewStatus": "pending",
  "pipelineComplete": true
}
```

---

## Human Review Required

After this agent completes, notify the human that:

1. The game has been submitted to both stores for review
2. iOS review typically takes 24–48 hours
3. Google Play review typically takes 3–7 days
4. Any rejection reasons will arrive via email to the Apple/Google developer accounts
5. If rejected: read the rejection reason, fix in source, re-run agents 04 → 05 → 06
