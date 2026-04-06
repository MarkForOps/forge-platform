# App Preview Video — Galaxy Jump
Total duration: ~23 seconds

## Shot List

### Shot 1 (3s) — Title card
Show the game logo / title on the main background. Character idle animation.
Overlay: "Galaxy Jump"

### Shot 2 (5s) — Core mechanic
Player performing primary action (running, jumping, collecting).
No text overlay — let gameplay speak.

### Shot 3 (4s) — Reward moment
Collecting items, score incrementing, particle effect burst.

### Shot 4 (4s) — Tension / near-miss
Close call with an obstacle. Player survives.

### Shot 5 (4s) — Level complete
Stars animation, score total screen.
Overlay: "⭐⭐⭐"

### Shot 6 (3s) — Call to action
Theme background, minimal text.
Overlay: "Free to Download"

## Recording Instructions
1. Run the game: `cd game-builds/projects/_smoke_screenshots/game && npm run dev`
2. Open `localhost:5173` in Chrome DevTools → Device mode → iPhone 14 Pro (390×844)
3. Record each shot and name them shot-1.mp4 … shot-6.mp4
4. Place in: `game-builds/store/_smoke_screenshots/video/`

## FFmpeg Assembly
```bash
ffmpeg -f concat -safe 0 -i filelist.txt \
  -c:v libx264 -preset slow -crf 18 -movflags +faststart \
  -vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2" \
  app-preview.mp4
```
Apple: H.264, 15–30s, 1080×1920 portrait
Google Play: MP4, 1080×1920, 30s minimum
