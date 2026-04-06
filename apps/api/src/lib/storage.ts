/**
 * Central file-storage helper.
 *
 * In development:  files go to  <repo-root>/game-builds/
 * In production:   files go to  $GAME_BUILDS_DIR  (Railway persistent volume,
 *                               e.g. /data/game-builds mounted at the volume path)
 *
 * On Railway:
 *   1. Add a Volume in the Railway service dashboard, mounted at /data
 *   2. Set env var  GAME_BUILDS_DIR=/data/game-builds
 *   3. The directory is created automatically on first use.
 */
import * as fs   from "fs";
import * as path from "path";

/** Returns the absolute path to the game-builds directory, creating it if needed. */
export function getBuildsDir(): string {
  const dir = process.env.GAME_BUILDS_DIR
    // Default: two levels up from apps/api  →  <repo-root>/game-builds
    ?? path.resolve(__dirname, "..", "..", "..", "..", "game-builds");

  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Full path for a project's game HTML file. */
export function gameHtmlPath(projectId: string): string {
  return path.join(getBuildsDir(), `${projectId}.html`);
}

/** Full path for a project's DALL-E thumbnail. */
export function thumbPath(projectId: string): string {
  return path.join(getBuildsDir(), `${projectId}-thumb.png`);
}

/** Full path for a project's DALL-E background image. */
export function bgPath(projectId: string): string {
  return path.join(getBuildsDir(), `${projectId}-bg.png`);
}
