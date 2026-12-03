# KPF Visual Presets (Phase 1)

Optional art-direction kits for `.play-area`. Presets provide scene framing only — no physics, input, or gameplay logic.

## Choose a preset

Set before the game bootstrap in `index.html`:

```html
<script>
  window.KPF_VISUAL_PRESET = "none";        <!-- default -->
  // window.KPF_VISUAL_PRESET = "soft-3d-v1";
</script>
```

Browse presets in **`assets/KPF/visual-preset-preview.html`** (serve the workspace root over HTTP).

## Available presets

| ID | Tier | Description |
|---|---|---|
| `none` | none | No visual preset (default) |
| `soft-3d-v1` | 3d | Soft plastic materials, warm lighting, shadow rig |

See **`catalog.json`** for machine-readable metadata. Script paths in the catalog are workspace-root literals (e.g. `assets/KPF/visual-presets/soft-3d-v1.js`).

## Contract

Each preset registers with `KPFVisualBridge` and returns:

- `mount()` — attach visuals to the container
- `step(dt)` — per-frame render (called from `updateGame(dt)`)
- `resize()` — respond to layout changes
- `dispose()` — tear down when quitting to home
- `scene` — Three.js scene (3D presets only)
- `contentGroup` — group for gameplay meshes (3D presets only)
- `tokens` — CSS/design tokens (2D presets, future)

Add gameplay content to `contentGroup` (3D) or style using `tokens` (2D). Delete starter props when no longer needed.

## Adding a preset

1. Add an entry to `catalog.json` with a full literal `script` path under `assets/KPF/visual-presets/`
2. Create `assets/KPF/visual-presets/your-preset.js` and call `KPFVisualBridge.register(id, factory)`
3. Add a `<script src="assets/KPF/visual-presets/your-preset.js">` tag in `index.html` if it should load with the game
4. Add a preview card in `assets/KPF/visual-preset-preview.html` if needed
