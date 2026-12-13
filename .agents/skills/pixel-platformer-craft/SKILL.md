---
name: pixel-platformer-craft
description: "Practical craft rules for 2D HTML5 Canvas pixel-art platformers and 16-bit retro RPG DOM UI/UX: offscreen integer sprite-sheet baking, multi-frame walk/idle/jump/squash animation without subpixel blur, stepped CSS keyframes, 16-bit pixel framing with full Unicode/Vietnamese readability, and non-occluding arcade HUDs."
---

# Pixel Platformer Craft (HTML5 Canvas + 16-bit DOM UI)

Use this skill alongside `pixel-art-sprites`, `game-ui-design`, and `game-ui-frontend` when building or polishing 2D HTML5 Canvas pixel-art games and retro 16-bit RPG interfaces.

## 1. Crisp Integer Pixel Rendering Pipeline

- **Canvas Context Discipline**: Always set `ctx.imageSmoothingEnabled = false` on BOTH the main gameplay canvas and every offscreen buffer canvas (note: resizing a canvas resets context state, so re-apply `imageSmoothingEnabled = false` after any width/height assignment).
- **Integer Coordinate Snapping**: Track physics in floating-point (`x`, `y`, `vx`, `vy`) for smooth frame-rate-independent simulation, but snap all `drawImage` / tile / particle draw calls to integers (`Math.round(x)` or `Math.floor(x)`) and align camera offsets to integer pixels so tiles never shimmer or tear.
- **No Subpixel Canvas Rotation**: Never call `ctx.rotate(smallAngle)` on low-res pixel sprites for walk lean or hit recoil—subpixel rotation mangles pixel grids into jagged stair-stepping. Create lean/recoil by shifting upper-body slices by `±1px` horizontally on an offscreen integer grid.
- **CSS Scaling**: Apply `image-rendering: pixelated; image-rendering: crisp-edges;` on `<canvas>` and all `<img>` pixel sprites. Prefer integer display multiples (`1x`, `2x`, `3x`, `4x`) where viewport layout permits.

## 2. Multi-Frame Sprite Animation & Game Feel

- **Frame Budget & Rhythm**:
  - **Idle (2–4 frames, ~220–300ms/frame)**: Planted feet on ground line; `1px` vertical chest/head breathing bob + subtle weapon/accessory shift.
  - **Walk / Run (6 frames, ~80–120ms/frame)**: Alternating Contact → Passing → High-Point per leg stride, opposite arm/prop swing, and a `1–2px` double-bounce torso/head curve (lowest on wide contact, highest on passing).
  - **Jump / Apex / Fall / Landing Squash**: Distinct tucked jump-rise pose (`vy < -threshold`), hovering apex transition, extended fall pose (`vy > threshold`), `60–90ms` landing squash (`+1–2px` wider / `-1–2px` shorter anchored to feet, or integer-sliced crouch) + 2–3 pixel dust puffs, and turnaround skid frame when horizontal input opposes velocity.
- **Procedural Slice Baking from Static Bitmaps**: When source assets are single-frame PNGs, slice once at load time into head/upper, torso/prop, and left/right lower-leg bands (detecting opaque alpha columns in the bottom ~20–25% foot zone) onto offscreen canvases (`imageSmoothingEnabled = false`) and cache pre-baked animation frames by state and facing direction.
- **World Liveness**: Pair character motion with integer-stepped environment cycles—4-frame spinning coins (full → 3/4 → edge glint → 3/4), squash-and-stretch slimes/NPCs, top-left directional tile shading (never uniform pillow shading), and pixel grass/dirt tile caps.

## 3. 16-Bit Retro RPG DOM UI & Typography

- **Canvas World + DOM HUD Split**: Render the game world, tiles, actors, and particles on `<canvas>`; render text-heavy HUD bars, dialogue scrolls, stage maps, and menus in DOM so localization, screen readers, and responsive reflow remain sharp.
- **Stepped Pixel Borders (No Blurry SaaS Pills)**: Replace large `border-radius: 9999px` and heavy `backdrop-filter: blur(...)` glassmorphism with crisp 16-bit stepped borders—multi-ring `2px–4px` pixel `box-shadow` steps, notched corner `clip-path` polygons, top-left highlight bevels, and bottom-right shadow bevels that match the canvas top-left light source.
- **Stepped CSS Keyframes**: Animate DOM badges, selected hero tokens, quest arrows, and coin glints with `animation-timing-function: steps(2, end)` or `steps(4, end)` (never floaty cubic-bezier subpixel bobbing on pixel art), and tactile arcade buttons with instant `translateY(2px)` press depression reducing bottom bevel shadow.
- **Unicode & Vietnamese Diacritic Safety**: Strict bitmap fonts often clip stacked Vietnamese diacritics (`ấ, ệ, ử, ỗ, ặ`). Pair retro display framing with clean, high-x-height Unicode-complete sans/pixel-hybrid typography (`>= 14–16px` secondary, `18–22px+` prompts), generous `line-height` (`>= 1.35`), and high-contrast dark ink on parchment or bright parchment on deep navy/slate panels.

## 4. Playfield Protection & Dual Desktop/Mobile Input

- **Protect the Action Zone**: Keep persistent HUD coverage `<= 20%` of the viewport. Anchor a compact status bar and prompt banner to the top safe zone so the center and lower-middle jump/platforming corridor is 100% unobstructed.
- **Answer / Interact Blocks & Prompts**: Give in-world interactive blocks distinct 16-bit bevel borders, corner rivets, and clear interior padding so glyphs (`?`, `A/B/C/D`) never collide with top highlight bars; show hit-bump (`-4px` to `-6px` snap + sparkle) immediately on contact.
- **Thumb-Zone Touch Controls**: Place virtual left/right D-pad and jump button in bottom corner thumb zones (`>= 48x48px` touch targets, `touch-action: none`, `user-select: none`, pointer capture for slide-between-left/right) without covering main platforms.
