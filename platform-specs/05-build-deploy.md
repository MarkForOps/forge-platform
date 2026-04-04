# AGENT SPEC: Build & Deploy Agent
**Agent Name:** build-deploy-agent
**Reads:** `/projects/{project-id}/game/` + `qa/report.json`
**Writes:** `/projects/{project-id}/builds/`
**Depends On:** 04-qa-testing.md with status "pass"
**Next Agent:** 06-store-publishing.md

---

## Your Job

Take the QA-approved game and produce signed, store-ready build artifacts for both iOS (.ipa) and Android (.aab). Automate the entire signing, building, and artifact packaging process using Fastlane. The output of this agent is two files ready for store submission.

---

## Step 1: Verify QA Passed

Read `/projects/{project-id}/qa/report.json`.

If `overallStatus` is not `"pass"`, write a blocked status and stop:

```json
{
  "agent": "build-deploy-agent",
  "status": "blocked",
  "reason": "QA has not passed. Fix all P0/P1 issues first.",
  "timestamp": "<ISO timestamp>"
}
```

---

## Step 2: Prepare the Web Build

```bash
cd /projects/{project-id}/game
npm install
npm run build
# Output: /projects/{project-id}/game/dist/
```

Verify `dist/` contains:
- `index.html`
- `assets/` folder with all bundled resources
- JS bundle under 5MB (warn if larger)

---

## Step 3: Sync with Capacitor

```bash
cd /projects/{project-id}/game

# Add platforms if not already added
npx cap add ios
npx cap add android

# Copy web build into native projects
npx cap sync

# Verify sync completed
# iOS: /projects/{project-id}/game/ios/App/App/public/
# Android: /projects/{project-id}/game/android/app/src/main/assets/public/
```

---

## Step 4: Configure Fastlane

Create `/projects/{project-id}/game/fastlane/Fastfile`:

```ruby
# Fastfile — automated build and submission pipeline

default_platform(:ios)

# ─────────────────────────────────────────────
# iOS LANES
# ─────────────────────────────────────────────

platform :ios do

  desc "Build and upload to TestFlight"
  lane :beta do
    # Ensure clean keychain
    create_keychain(
      name: "build_keychain",
      password: ENV["KEYCHAIN_PASSWORD"],
      default_keychain: true,
      unlock: true,
      timeout: 3600,
      lock_when_sleeps: false
    )

    # Code signing via match (uses git-stored certs)
    match(
      type: "appstore",
      app_identifier: ENV["APPLE_BUNDLE_ID"],
      keychain_name: "build_keychain",
      keychain_password: ENV["KEYCHAIN_PASSWORD"],
      readonly: true
    )

    # Increment build number
    increment_build_number(
      xcodeproj: "ios/App/App.xcodeproj",
      build_number: ENV["BUILD_NUMBER"] || "1"
    )

    # Set version from gdd
    increment_version_number(
      xcodeproj: "ios/App/App.xcodeproj",
      version_number: "1.0.0"
    )

    # Build
    build_app(
      workspace: "ios/App/App.xcworkspace",
      scheme: "App",
      configuration: "Release",
      export_method: "app-store",
      output_directory: "builds/ios/",
      output_name: "game.ipa",
      export_options: {
        provisioningProfiles: {
          ENV["APPLE_BUNDLE_ID"] => "match AppStore #{ENV["APPLE_BUNDLE_ID"]}"
        }
      }
    )

    # Get App Store Connect API key
    api_key = app_store_connect_api_key(
      key_id: ENV["ASC_KEY_ID"],
      issuer_id: ENV["ASC_ISSUER_ID"],
      key_filepath: ENV["ASC_KEY_PATH"],
      duration: 1200,
      in_house: false
    )

    # Upload to TestFlight
    pilot(
      api_key: api_key,
      ipa: "builds/ios/game.ipa",
      skip_waiting_for_build_processing: true,
      skip_submission: true,
      changelog: "Initial build"
    )
  end

  desc "Submit to App Store review"
  lane :release do
    api_key = app_store_connect_api_key(
      key_id: ENV["ASC_KEY_ID"],
      issuer_id: ENV["ASC_ISSUER_ID"],
      key_filepath: ENV["ASC_KEY_PATH"]
    )

    deliver(
      api_key: api_key,
      ipa: "builds/ios/game.ipa",
      submit_for_review: true,
      automatic_release: false,
      force: true,
      skip_screenshots: false,
      skip_metadata: false
    )
  end
end

# ─────────────────────────────────────────────
# ANDROID LANES
# ─────────────────────────────────────────────

platform :android do

  desc "Build and upload to Play Internal Testing"
  lane :beta do
    # Increment version code
    android_set_version_code(
      gradle_file: "android/app/build.gradle",
      version_code: ENV["BUILD_NUMBER"]&.to_i || 1
    )

    # Build signed AAB
    gradle(
      project_dir: "android/",
      task: "bundle",
      build_type: "Release",
      print_command: false,
      properties: {
        "android.injected.signing.store.file" => ENV["ANDROID_KEYSTORE_PATH"],
        "android.injected.signing.store.password" => ENV["ANDROID_KEYSTORE_PASSWORD"],
        "android.injected.signing.key.alias" => ENV["ANDROID_KEY_ALIAS"],
        "android.injected.signing.key.password" => ENV["ANDROID_KEY_PASSWORD"],
      }
    )

    # Copy to builds folder
    sh("cp ../android/app/build/outputs/bundle/release/app-release.aab ../builds/android/game.aab")

    # Upload to Play Internal Testing
    upload_to_play_store(
      track: "internal",
      aab: "builds/android/game.aab",
      package_name: ENV["GOOGLE_PLAY_PACKAGE_NAME"],
      json_key: ENV["GOOGLE_PLAY_JSON_KEY_PATH"],
      skip_upload_screenshots: false,
      skip_upload_metadata: false
    )
  end

  desc "Promote to production"
  lane :release do
    upload_to_play_store(
      track: "production",
      track_promote_to: "production",
      package_name: ENV["GOOGLE_PLAY_PACKAGE_NAME"],
      json_key: ENV["GOOGLE_PLAY_JSON_KEY_PATH"]
    )
  end
end
```

Create `/projects/{project-id}/game/fastlane/Appfile`:

```ruby
app_identifier(ENV["APPLE_BUNDLE_ID"])
apple_id(ENV["APPLE_ID"])
itc_team_id(ENV["APPLE_ITC_TEAM_ID"])
team_id(ENV["APPLE_TEAM_ID"])
```

---

## Step 5: GitHub Actions Workflow

Write `/.github/workflows/build-game-{project-id}.yml`:

```yaml
name: Build Game {project-id}

on:
  workflow_dispatch:
    inputs:
      platform:
        description: 'Platform to build'
        required: true
        default: 'both'
        type: choice
        options: [ios, android, both]
      lane:
        description: 'Lane to run'
        required: true
        default: 'beta'
        type: choice
        options: [beta, release]

jobs:
  build-ios:
    if: ${{ inputs.platform == 'ios' || inputs.platform == 'both' }}
    runs-on: macos-14
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
          cache-dependency-path: projects/{project-id}/game/package-lock.json

      - name: Install dependencies
        working-directory: projects/{project-id}/game
        run: npm ci

      - name: Build web app
        working-directory: projects/{project-id}/game
        run: npm run build

      - name: Sync Capacitor
        working-directory: projects/{project-id}/game
        run: npx cap sync ios

      - name: Setup Ruby
        uses: ruby/setup-ruby@v1
        with:
          ruby-version: '3.2'
          bundler-cache: true
          working-directory: projects/{project-id}/game

      - name: Run Fastlane iOS
        working-directory: projects/{project-id}/game
        env:
          APPLE_BUNDLE_ID: ${{ secrets.APPLE_BUNDLE_ID }}
          APPLE_TEAM_ID: ${{ secrets.APPLE_TEAM_ID }}
          ASC_KEY_ID: ${{ secrets.ASC_KEY_ID }}
          ASC_ISSUER_ID: ${{ secrets.ASC_ISSUER_ID }}
          ASC_KEY_PATH: ${{ secrets.ASC_KEY_PATH }}
          MATCH_GIT_URL: ${{ secrets.MATCH_GIT_URL }}
          MATCH_PASSWORD: ${{ secrets.MATCH_PASSWORD }}
          KEYCHAIN_PASSWORD: ${{ secrets.KEYCHAIN_PASSWORD }}
          BUILD_NUMBER: ${{ github.run_number }}
        run: bundle exec fastlane ios ${{ inputs.lane }}

      - name: Upload IPA artifact
        uses: actions/upload-artifact@v4
        with:
          name: game-ios-${{ github.run_number }}
          path: projects/{project-id}/game/builds/ios/game.ipa

  build-android:
    if: ${{ inputs.platform == 'android' || inputs.platform == 'both' }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Setup Java
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'

      - name: Install dependencies
        working-directory: projects/{project-id}/game
        run: npm ci

      - name: Build web app
        working-directory: projects/{project-id}/game
        run: npm run build

      - name: Sync Capacitor
        working-directory: projects/{project-id}/game
        run: npx cap sync android

      - name: Setup Ruby
        uses: ruby/setup-ruby@v1
        with:
          ruby-version: '3.2'
          bundler-cache: true
          working-directory: projects/{project-id}/game

      - name: Run Fastlane Android
        working-directory: projects/{project-id}/game
        env:
          GOOGLE_PLAY_PACKAGE_NAME: ${{ secrets.GOOGLE_PLAY_PACKAGE_NAME }}
          GOOGLE_PLAY_JSON_KEY_PATH: ${{ secrets.GOOGLE_PLAY_JSON_KEY_PATH }}
          ANDROID_KEYSTORE_PATH: ${{ secrets.ANDROID_KEYSTORE_PATH }}
          ANDROID_KEYSTORE_PASSWORD: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_ALIAS: ${{ secrets.ANDROID_KEY_ALIAS }}
          ANDROID_KEY_PASSWORD: ${{ secrets.ANDROID_KEY_PASSWORD }}
          BUILD_NUMBER: ${{ github.run_number }}
        run: bundle exec fastlane android ${{ inputs.lane }}

      - name: Upload AAB artifact
        uses: actions/upload-artifact@v4
        with:
          name: game-android-${{ github.run_number }}
          path: projects/{project-id}/game/builds/android/game.aab
```

---

## Step 6: Run the Build

Execute locally first to verify:

```bash
cd /projects/{project-id}/game

# Create builds directory
mkdir -p builds/ios builds/android

# iOS beta build
bundle exec fastlane ios beta

# Android beta build
bundle exec fastlane android beta
```

---

## Step 7: Write Completion Status

Write `/projects/{project-id}/build-deploy-agent-complete.json`:

```json
{
  "agent": "build-deploy-agent",
  "status": "complete",
  "timestamp": "<ISO timestamp>",
  "builds": {
    "ios": {
      "path": "builds/ios/game.ipa",
      "uploadedToTestFlight": true,
      "buildNumber": "1"
    },
    "android": {
      "path": "builds/android/game.aab",
      "uploadedToPlayInternal": true,
      "versionCode": 1
    }
  },
  "nextAgent": "06-store-publishing.md"
}
```
