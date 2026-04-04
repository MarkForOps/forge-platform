# AGENT SPEC: Platform Targeting & Export
**Agent Name:** platform-agent
**Reads:** `gdd.json` + completed game build
**Writes:** Platform-specific build configs + export scripts
**Depends On:** 03-game-engine.md complete
**Replaces:** Parts of 05-build-deploy.md — simpler path for non-technical users
**Next Agent:** 06-store-publishing.md (only if going to store)

---

## Who This Serves

A vibe game designer. They see a simple screen:

```
Where do you want players to play your game?

  [📱 Android]     ← Start here. Free to test, $25 for store
  [🌐 Web]         ← Share a link. Instant. No install.
  [🍎 iOS]         ← Requires a Mac + $99/year Apple account
```

They click one (or multiple). The platform handles everything else.

---

## Platform Decision Guide (Show This to the User)

Build `apps/web/src/components/publish/PlatformPicker.tsx`:

```tsx
const PLATFORMS = [
  {
    id: "android",
    name: "Android",
    icon: "📱",
    subtitle: "Best place to start",
    description: "Players install your game on any Android phone. You can test it yourself instantly without paying anything.",
    cost: "Free to test • $25 to publish on Google Play",
    timeToTest: "~10 minutes",
    recommended: true,
    requirements: [],
  },
  {
    id: "web",
    name: "Web",
    icon: "🌐",
    subtitle: "Instant sharing",
    description: "Your game runs in a browser. Send anyone a link and they can play immediately — no install needed.",
    cost: "Free",
    timeToTest: "~2 minutes",
    recommended: true,
    requirements: [],
  },
  {
    id: "ios",
    name: "iOS (iPhone/iPad)",
    icon: "🍎",
    subtitle: "Larger audience, more setup",
    description: "Players on iPhone and iPad can download your game from the App Store.",
    cost: "$99/year Apple Developer account",
    timeToTest: "~2 hours (TestFlight setup)",
    recommended: false,
    requirements: [
      "Mac computer",
      "$99/year Apple Developer account",
      "Xcode installed (large download)",
    ],
    warning: "We recommend getting your game working on Android first.",
  },
];

export function PlatformPicker({ onSelect }: { onSelect: (platforms: string[]) => void }) {
  const [selected, setSelected] = useState<string[]>(["android", "web"]);

  return (
    <div className="max-w-2xl mx-auto p-8">
      <h2 className="text-2xl font-bold mb-2">Where will players play?</h2>
      <p className="text-gray-400 mb-6">Pick one or more. You can add more platforms later.</p>

      <div className="space-y-4">
        {PLATFORMS.map(platform => (
          <div
            key={platform.id}
            onClick={() => setSelected(prev =>
              prev.includes(platform.id)
                ? prev.filter(p => p !== platform.id)
                : [...prev, platform.id]
            )}
            className={`p-5 rounded-2xl border-2 cursor-pointer transition-all ${
              selected.includes(platform.id)
                ? "border-purple-500 bg-purple-950"
                : "border-gray-700 bg-gray-900 hover:border-gray-600"
            }`}
          >
            <div className="flex items-start gap-4">
              <span className="text-4xl">{platform.icon}</span>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-semibold text-lg">{platform.name}</h3>
                  {platform.recommended && (
                    <span className="text-xs bg-green-900 text-green-300 px-2 py-0.5 rounded-full">
                      Recommended
                    </span>
                  )}
                </div>
                <p className="text-gray-400 text-sm mb-2">{platform.description}</p>
                <div className="flex gap-4 text-xs text-gray-500">
                  <span>💰 {platform.cost}</span>
                  <span>⚡ Ready to test in {platform.timeToTest}</span>
                </div>
                {platform.requirements?.length > 0 && (
                  <div className="mt-3 p-3 bg-yellow-950 border border-yellow-800 rounded-lg">
                    <p className="text-yellow-400 text-xs font-medium mb-1">Requirements:</p>
                    {platform.requirements.map(r => (
                      <p key={r} className="text-yellow-300 text-xs">• {r}</p>
                    ))}
                  </div>
                )}
              </div>
              <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                selected.includes(platform.id)
                  ? "border-purple-500 bg-purple-500"
                  : "border-gray-600"
              }`}>
                {selected.includes(platform.id) && <span className="text-white text-sm">✓</span>}
              </div>
            </div>
          </div>
        ))}
      </div>

      <button
        onClick={() => onSelect(selected)}
        disabled={selected.length === 0}
        className="mt-6 w-full py-4 bg-purple-600 hover:bg-purple-500 
                   disabled:opacity-50 rounded-xl font-semibold text-lg"
      >
        Build for {selected.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(" + ")} →
      </button>
    </div>
  );
}
```

---

## Web Export (Simplest — Do This First)

The game already runs in a browser (it's a canvas app).
Web export = zip the dist folder + host it.

Write `scripts/export-web.sh`:

```bash
#!/bin/bash
PROJECT_ID=$1
GAME_DIR="projects/${PROJECT_ID}/game"

echo "Building web export for ${PROJECT_ID}..."

cd "${GAME_DIR}"
npm run build

# Create a self-contained web export
mkdir -p "../../exports/${PROJECT_ID}/web"
cp -r dist/* "../../exports/${PROJECT_ID}/web/"

# Generate a simple index that works when opened directly
cat > "../../exports/${PROJECT_ID}/web/play.html" << 'HTML'
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
  <title>Play Game</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #000; display: flex; justify-content: center; align-items: center; height: 100vh; }
    iframe { width: 100%; height: 100%; border: none; }
  </style>
</head>
<body>
  <iframe src="index.html" allowfullscreen></iframe>
</body>
</html>
HTML

echo "Web export complete: exports/${PROJECT_ID}/web/"
echo "To host: drag the 'web' folder to any static host (Netlify, Vercel, GitHub Pages)"
```

**Instant hosting option:** The platform auto-deploys to a subdomain:
`play.yourgameplatform.com/{project-id}`

The user gets a shareable link immediately. No setup.

---

## Android Export — APK for Direct Install (No Store Needed)

For testing, users want to install on their own phone without the Play Store.
This is called "sideloading" — it's how every Android developer tests.

Write `scripts/export-android-apk.sh`:

```bash
#!/bin/bash
PROJECT_ID=$1
GAME_DIR="projects/${PROJECT_ID}/game"

echo "Building Android APK for ${PROJECT_ID}..."

cd "${GAME_DIR}"

# 1. Build web app
npm run build

# 2. Sync to Android
npx cap sync android

# 3. Build debug APK (no signing required for personal testing)
cd android
./gradlew assembleDebug

# 4. Copy to exports
mkdir -p "../../exports/${PROJECT_ID}/android"
cp app/build/outputs/apk/debug/app-debug.apk \
   "../../exports/${PROJECT_ID}/android/game-debug.apk"

echo ""
echo "APK built: exports/${PROJECT_ID}/android/game-debug.apk"
echo ""
echo "To install on your Android phone:"
echo "1. Enable 'Install from unknown sources' in Android Settings → Security"
echo "2. Connect phone via USB, or share the APK file"
echo "3. Open the APK file on your phone and tap Install"
```

**What the platform shows the user:**

```
Your Android game is ready to test!

[📥 Download APK]

To install:
1. Send this file to your phone (AirDrop, email, or USB)
2. Open it on your phone
3. Tap "Install" (you may need to allow unknown sources in Settings)

[📹 Watch how to do this (30 second video)]

Ready to publish to the Play Store instead?  →
```

---

## Android Store Build (AAB — When They're Ready)

Only when the user explicitly wants Play Store distribution.
This requires the keystore — the platform manages it for them.

Write `src/services/AndroidBuildService.ts`:

```typescript
/**
 * Manages Android keystores for users.
 * Platform generates and stores the keystore so users never touch it.
 * This is the "publishing label" model — we handle signing, user owns the game.
 */
export class AndroidBuildService {

  /**
   * Get or create a keystore for a user's game.
   * Stored encrypted in the database — user never sees or manages it.
   */
  async getOrCreateKeystore(userId: string, packageName: string): Promise<KeystoreInfo> {
    const existing = await prisma.keystore.findFirst({
      where: { userId, packageName }
    });
    if (existing) return existing;

    // Generate a new keystore
    const { execSync } = require("child_process");
    const keystorePath = `/tmp/keystores/${userId}-${Date.now()}.jks`;
    const password = generateSecurePassword();

    execSync([
      `keytool -genkey -v`,
      `-keystore "${keystorePath}"`,
      `-alias game`,
      `-keyalg RSA -keysize 2048`,
      `-validity 10000`,
      `-storepass "${password}"`,
      `-keypass "${password}"`,
      `-dname "CN=${packageName}, O=GamePlatform, C=US"`,
    ].join(" "));

    // Store encrypted in DB
    const keystoreData = await readFile(keystorePath);
    const encrypted = encryptKeystore(keystoreData, process.env.KEYSTORE_ENCRYPTION_KEY!);

    return await prisma.keystore.create({
      data: {
        userId,
        packageName,
        keystoreData: encrypted,
        keystorePassword: encrypt(password),
        keyAlias: "game",
        keyPassword: encrypt(password),
      }
    });
  }

  /**
   * Build a signed AAB ready for Play Store submission.
   * User never needs to configure signing — platform does it all.
   */
  async buildSignedAAB(projectId: string, userId: string): Promise<string> {
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    const packageName = `com.gameplatform.${projectId.replace(/-/g, "")}`;

    const keystore = await this.getOrCreateKeystore(userId, packageName);
    const decrypted = decryptKeystore(keystore.keystoreData);

    // Write keystore temporarily for build
    const tmpPath = `/tmp/build-${projectId}.jks`;
    await writeFile(tmpPath, decrypted);

    // Run Gradle build with signing
    const { execSync } = require("child_process");
    execSync(`
      cd projects/${projectId}/game/android
      ./gradlew bundleRelease \
        -Pandroid.injected.signing.store.file="${tmpPath}" \
        -Pandroid.injected.signing.store.password="${decrypt(keystore.keystorePassword)}" \
        -Pandroid.injected.signing.key.alias="${keystore.keyAlias}" \
        -Pandroid.injected.signing.key.password="${decrypt(keystore.keyPassword)}"
    `);

    // Clean up temp keystore
    await unlink(tmpPath);

    const aabPath = `projects/${projectId}/builds/android/game.aab`;
    return aabPath;
  }
}
```

---

## Platform Targeting Config

Write `projects/{project-id}/platform-config.json`:

```json
{
  "targets": ["android", "web"],
  "android": {
    "packageName": "com.gameplatform.{projectId}",
    "versionCode": 1,
    "versionName": "1.0.0",
    "minSdkVersion": 24,
    "targetSdkVersion": 34,
    "buildType": "apk",
    "storeReady": false
  },
  "web": {
    "subdomain": "{projectId}",
    "customDomain": null,
    "deployedAt": null,
    "shareUrl": "https://play.gameplatform.com/{projectId}"
  },
  "ios": {
    "enabled": false,
    "bundleId": null,
    "reason": "Not selected by user — can be added later"
  }
}
```

---

## What the User Sees After Building

Build `apps/web/src/pages/GameReady.tsx`:

```tsx
export function GameReady({ project }: { project: Project }) {
  return (
    <div className="max-w-lg mx-auto p-8 text-center">
      <div className="text-6xl mb-4">🎮</div>
      <h1 className="text-3xl font-bold mb-2">Your game is ready!</h1>
      <p className="text-gray-400 mb-8">{project.title}</p>

      <div className="space-y-4">
        {/* Web share link */}
        {project.platforms.includes("web") && (
          <div className="p-4 bg-gray-900 rounded-2xl text-left">
            <div className="flex items-center gap-3 mb-3">
              <span className="text-2xl">🌐</span>
              <div>
                <p className="font-semibold">Play in Browser</p>
                <p className="text-xs text-gray-400">Share this link with anyone</p>
              </div>
            </div>
            <div className="flex gap-2">
              <input
                readOnly
                value={`https://play.gameplatform.com/${project.id}`}
                className="flex-1 bg-gray-800 rounded-lg px-3 py-2 text-sm font-mono"
              />
              <CopyButton value={`https://play.gameplatform.com/${project.id}`} />
            </div>
          </div>
        )}

        {/* Android APK download */}
        {project.platforms.includes("android") && (
          <div className="p-4 bg-gray-900 rounded-2xl text-left">
            <div className="flex items-center gap-3 mb-3">
              <span className="text-2xl">📱</span>
              <div>
                <p className="font-semibold">Install on Android</p>
                <p className="text-xs text-gray-400">Test on your own phone</p>
              </div>
            </div>
            <button className="w-full py-3 bg-green-700 hover:bg-green-600 rounded-xl font-semibold">
              📥 Download APK
            </button>
            <p className="text-xs text-gray-500 mt-2 text-center">
              <a href="/help/install-apk" className="underline">How to install on my phone</a>
            </p>
          </div>
        )}

        {/* Upgrade to store */}
        <div className="p-4 bg-gray-800 rounded-2xl border border-dashed border-gray-600">
          <p className="text-sm text-gray-400 mb-2">Ready for the Play Store?</p>
          <button className="text-purple-400 hover:text-purple-300 text-sm underline">
            Publish to Google Play →
          </button>
        </div>
      </div>
    </div>
  );
}
```

---

## Step 6: Write Completion Status

Write `/projects/{project-id}/platform-agent-complete.json`:

```json
{
  "agent": "platform-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "targetsBuilt": ["android", "web"],
  "webUrl": "https://play.gameplatform.com/{project-id}",
  "apkPath": "exports/{project-id}/android/game-debug.apk",
  "storeReady": false,
  "nextStep": "Share the web link or install the APK to test. When ready, upgrade to store publishing."
}
```
