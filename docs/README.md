# FORGE — Design References

These HTML files are interactive prototypes for the platform UI.
Open them in a browser to see the target design.
Tell agents to reference them when building the corresponding React components.

## Files

**ui-prototype.html** — The main game studio interface
- Shows the 3-panel layout (game list sidebar, canvas preview, properties panel)
- Character tab: sprite frames, animation states, physics sliders
- Scoring tab: point rules, star thresholds
- Platforms tab: Android/Web/iOS selection
- Build tab: pipeline progress steps
- AI chat bar at bottom
- Reference when running: `08-platform-ui.md`, `16-platform-ui-screens.md`

**level-editor-prototype.html** — The in-browser level editor
- Left panel: tool picker (paint/fill/erase/select), tile palette, entity palette
- Center: canvas with tile grid, entity icons, zoom controls
- Right panel: level properties, live stats, AI suggestions, orientation preview
- Bottom: coordinate status bar
- Reference when running: `15-level-editor.md`

## How to Use with Agents

```
Read platform-specs/00-MASTER.md, then execute platform-specs/08-platform-ui.md.
For visual reference, the target design is in docs/ui-prototype.html —
reproduce this exact layout and aesthetic as a React component.
```
