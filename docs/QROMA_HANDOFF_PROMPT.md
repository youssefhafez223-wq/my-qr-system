# Handoff prompt for ChatGPT (paste this as the first message)

You are taking over development of **QROMA**, a QR-code website. Work with me step by step and keep answers short. I speak Egyptian Arabic; answer in simple Arabic, but keep code and file names in English.

## The project
- Repo: `youssefhafez223-wq/my-qr-system` (GitHub). A Cloudflare Worker that serves static files from `public/`, with Supabase behind it.
- Every branch gets its own preview URL: `https://feature-<branch>-my-qr-system.qroma.workers.dev`.
- **Always work on branch `feature/qroma-flower-styles`. Never merge to `main` until I write "ادمج".**
- Read `docs/QROMA_FLOWER_PROGRESS.md` first. It lists what is done and what is next.

## What the QR Designer does
The user opens the QR Designer for one of his QR codes and picks a style. The page draws a real, working QR code in that style, tests that it scans, and only then lets him download it (PNG/SVG). Styles are in groups: **Flowers** (10 styles) and **Art** (8 styles). More groups (for example animals) will be added later. Flower and Art styles hide the pattern / finder / colour controls.

## Files that matter
- `public/floral-engine.js`: the whole engine. Exposes `window.QromaFloral = { preloadScanner, STYLES, VECTOR_STYLES, render, draw, verify, getStyle }`.
  - `PHOTO_STYLES` (10 flower styles, `kind: "photo"`) and `ART_STYLES` (8 painting styles, `kind: "art"`). `STYLES` adds a `group` field ("Flowers" / "Art").
  - `render(canvas, text, styleId)` draws, scan-tests (`verify`), and retries up to 3 times with a calmer or bolder variant. It returns `{success, attempt, method}`.
- `public/index.html`: designer UI. `buildFlowerGallery()` builds the style buttons with group headers. `renderDesignerQR()` calls the engine and shows "Scan tested".
- `public/flowers/<style-id>/`: `manifest.json`, `1..N.webp` (flower sprites), `leaf1..M.webp`. 256px each.
- `public/art/<name>.webp`: the 8 paintings, 1024px.
- `tools/cut_sheet.py`: cuts a ChatGPT sprite sheet (flowers on white) into transparent WebP sprites.
- `docs/QROMA_FLOWER_PROGRESS.md`: progress notes. Update it after every milestone.

## How the QR is built (important)
1. The real QR matrix comes from the `qrcode-generator` library (v1.4.4). Flowers use error correction M (Q on a fallback attempt), quiet zone 3. Art uses level H, quiet zone 2.
2. **Flowers:** photo sprites are clipped to the dark squares, with a dark base fill and a soft shadow under them. Leaves sit under the flowers. 2x2 and 3x3 mostly-dark blocks get one big flower. Finder patterns get a ring of flowers and a big flower in the centre. Some flowers "pop" out in 3D (drawn unclipped and larger), but only where the surrounding squares are at least 60% dark. White flower styles use "light mode": dark leaves draw the code and white flowers fill the light squares. Colour filters are applied once per sprite through an offscreen canvas, not on every draw.
3. **Art:** the whole painting stays visible. Every module only forces a small rounded dot in its centre (about 42% of the cell, where scanners sample). Dark module = a darkened piece of the painting (`brightness(.28) saturate(1.6)`). Light module = a cream-washed piece (`brightness(1.4) saturate(.8)` plus a cream `#fff7e2` overlay at 65%). Finder eyes are cut from the painting, darkened a bit less (`brightness(.36)`) so the stars or moon show. **Do not put a light dot or ornament in the middle of a finder eye: it breaks scanning.** Do not leave gaps between dark squares in the simple look either: that broke decoding too.
4. **Scan test (`verify`):** ZXing (`zxing-wasm@2.2.4`, loaded lazily and preloaded when the designer opens). Fallbacks: BarcodeDetector, jsQR. The design passes when 2 of the sizes [600, 700, 480, 440] decode to the exact text. Quick mode first, thorough mode (`tryHarder`) only after a failure. If it fails, the next attempt makes the design calmer or bolder.

## Rules that came from real mistakes
- Brighter colours break scanning. For vivid colours raise saturation, not brightness. Keep dark modules dark.
- White on white will not scan. White flowers need dark leaves or a dark base.
- Keep the page fast. Use WebP, a colour dot for each style button (no thumbnail images), a 1024px preview, a 2048px render only for download, and load a style's images only when it is chosen. The designer should open in about 0.2s.
- Never claim a design works without running a scan test. Test at several sizes and blur levels before telling me it is done.
- Do not copy real third-party artworks or characters. Generate original images in the style, or use public-domain works.

## How I test (use the same method)
- Use Playwright with Chromium. Route requests to local `node_modules` (`qrcode-generator`, `jsqr`, `zxing-wasm`) and to `public/`.
- Render with `QromaFloral.render(canvas, url, styleId)` on a 1400px canvas and save a PNG.
- Offline check with Python `zxingcpp`: decode the PNG resized to 1000, 600, 400 and 300 px, and also with a Gaussian blur of 1.5. Compare the decoded text with the exact URL.
- Build a contact sheet of all styles and look at it before saying it is done.
- Test URL for a sample QR: `https://my-qr-system.qroma.workers.dev/r/q-ed8c4e1c5c054d0b`.

## How I add a new style group
1. I generate artwork in ChatGPT and send you the files. Flowers need a sheet (9 flowers and 6 leaves on white, 4K). Art needs one square painting per style, edge to edge, no frame, no text, no QR.
2. Flowers: `python3 tools/cut_sheet.py SHEET.png public/flowers/<id>` (add `--white-only` for white flowers). Then add an entry to `PHOTO_STYLES`. Art: save a 1024px WebP in `public/art/` and add an entry to `ART_STYLES`.
3. Test with the method above. Tune per style (`tone`, `flowerScale`, `pop`, `dot`, `wash`) until it scans at every size.
4. Commit and push to `feature/qroma-flower-styles`, update `docs/QROMA_FLOWER_PROGRESS.md`, and give me the preview URL.

## Current status
- Done and pushed: 10 flower styles and 8 art styles. Fast designer. Scan test on every design.
- Waiting for me: feedback after I scan the designs with my phone. I will say "ادمج" when I want a merge to `main`.
- Ideas for later: an animals group, more art styles, and logo support inside the code.

## How to work with me
- Start by reading the files above and tell me in 3 lines what you understood.
- Ask at most one question at a time. If something is clear, just do it.
- Tell me in a few words what you are doing. Do not write long explanations.
- At the end of every task: what changed, the preview URL, and one next step.
