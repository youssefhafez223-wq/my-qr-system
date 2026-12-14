# QROMA flower QR – progress notes (for continuing after a pause)

## Goal (from the owner)
The QR code ITSELF must be made of clearly visible, realistic flowers, like the
reference collage (10 styles: red/white/pink roses, sunflowers, purple orchids,
peach peonies, white jasmine, blue hydrangeas, orange tulips, rainbow bouquet),
similar to scanflok.com. Must stay scannable. More families (animals, etc.)
will be added later, so styles must be config-driven.
Flower styles must NOT show "QR pattern" / "Finder shape" / color controls
(those may come back for other families).

## Done (branch feature/qroma-flower-styles, based on feature/qroma-red-rose-engine)
- public/floral-engine.js: Canvas vector flowers per dark module, 10 style
  configs, ZXing (zxing-wasm 2.2.4) scan check with calmer retry attempts.
- public/index.html: designer gallery built from QromaFloral.STYLES; removed
  pattern/finder/color rows; removed cropped collage asset.
- All 10 styles verified scannable (ZXing, sizes 250–1400px, with blur).

## Owner feedback (2026-11-29)
Vector result rejected: flowers too small/abstract, reads as "dots behind a QR".
Wants photo-realistic flowers where each module is an obvious flower.

## Next step options
1. Realistic flower PNG sprites (transparent, top view, 3–5 per style) stamped
   per module, bigger and overlapping; keep scan verification. Needs images.
2. AI image API (ControlNet QR, e.g. Replicate) – paid, needs key, less reliable.
Also: fewer modules = bigger flowers (shorter redirect URL / lower EC level).

## Test harness
Playwright + local node_modules (qrcode-generator, jsqr, zxing-wasm); render each
style, decode with zxingcpp at several sizes.

## Decision (2026-11-30)
Owner chose the "succulent QR" look (reference: real plant photos per dark module,
big flowers merged over 2x2/3x3 all-dark blocks, big flower in finder centres,
everything clipped to the dark-module squares, soft drop shadow).
- Owner will generate flower sprite sheets in ChatGPT (3x3 grid of top-view
  flowers on pure white, 1024px) and send them; Claude cuts them into
  transparent PNGs in public/flowers/<style-id>/1..9.png.
- public/flowers/red-roses/*.png = low-res placeholder (200px Canva thumbnail;
  shell cannot download full-res from Canva). Replace with owner's images.
- DONE: photo-sprite renderer in floral-engine.js (PHOTO_STYLES; EC M, quiet 3, big flowers over mostly-dark 2x2/3x3 blocks, clip to dark squares, shadow). Red Roses live with owner images. Next: add the other 9 styles as owner sends sheets (cut with connected components, 256px PNGs).
  keep ZXing verification, wire into designer.
- 3D pop layer added (2026-11-30): some flowers drawn unclipped 20% larger with shadow; attempt 1 = 10%, attempt 2 = none. Base colour dark green.

## Status 2026-11-30 10:22 (paused for owner's daily limit) — RESUME HERE
- All 10 sheets received and cut into public/flowers/<id>/ (manifest.json + 1..N.png + leafN.png).
  Re-cut any sheet: python3 tools/cut_sheet.py SHEET.png public/flowers/<id>
- Owner's sheets (this session's uploads): red be64911e, white-roses 8380e94e, pink da7db98e,
  sunflowers 4fbe2b16, orchids/peonies d98b5166 + c78df77b (folders were swapped by mistake and then
  swapped back with mv — CHECK visually that purple-orchids/ holds purple orchids), jasmine 0a88450b,
  hydrangeas 89d29bb6, tulips 3a8e314a, rainbow e0dfba21.
- Engine: PHOTO_STYLES in public/floral-engine.js has all 10 styles. Leaf bed under flowers,
  3D pop layer, light mode (white roses / jasmine: leaves draw the code, white flowers fill light squares).
- Verification just changed to phone-size checks [700,560,440,340 blur] needing 3 of 4 — NOT yet re-tested.
- Before that change, scanning passed nicely for red, white, pink roses. Others fell back to the plain
  "attempt 2" look. Sunflowers are hardest (yellow petals too bright): currently flowerScale 1.5, noPop,
  tone brightness(0.62).
- Next: re-run the 10-style test (Playwright harness: render + zxingcpp at several sizes), tune
  failing styles, look at the contact sheet, push, then send the owner the preview.

## Status 2026-11-30 15:00
- Fixed folder mix-ups (tulips <-> rainbow swapped back). All 10 folders verified visually.
- Jasmine re-cut with --white-only (green removed from flower sprites).
- All 10 styles pass the in-page ZXing check on the first (full-effect) attempt.
- Next: owner phone-tests on the preview; tune per style if a phone struggles.
- 2026-11-30 19:45: all 10 pass on first attempt after colour/3D pass. Pop only on flowers with >=60% dark neighbours. Sunflowers/orchids need deeper tone to scan. Open question to owner: white styles (inverted dark background option).
- 2026-12-01: speed pass. Sprites are WebP (16MB -> 3MB), gallery uses static flowers/<id>/thumb.webp (regenerate after changing a style), sprites load only for the chosen style, verify exits early. Designer opens with ~550KB of flower images.
- 2026-12-01 06:30: gallery = colour dots, preview 1024, pre-tinted sprites, lazy+preloaded ZXing, verify = 2 good reads of [600,700,480,440] (quick mode, thorough only on failure). All 10 pass attempt 0.

## Art category (done, Dec 1 2026)
- 8 art styles in `ART_STYLES` (kind "art", group "Art") in public/floral-engine.js: art-vangogh, art-monet, art-ukiyoe, art-klimt, art-egyptian, art-medieval, art-islamic, art-delft.
- Artwork files: public/art/<name>.webp (1024px, user-generated in ChatGPT; Van Gogh is the second, Starry-Night-like version).
- Look: whole painting visible; each module forces only a centre dot (darkened painting / cream-washed painting), EC level H, quiet zone 2. Finder eyes cut from the darkened painting (lighter than dots so stars/moon show). No light dot inside finder eyes: it breaks scanning.
- Retries (ART_STEPS): dot .42/.5/.6, wash .65/.74/.84. All 8 pass on attempt 0.
- Gallery now shows group headers: FLOWERS, ART (index.html buildFlowerGallery).
- Next: wait for user feedback; merge only on "ادمج".

## Neon category (done, Dec 2 2026)
- 10 neon gel styles in `GEL_STYLES` (kind "gel", group "Neon"): drawn fully in code, no images. Colours: cyan, pink, lime, orange, violet, yellow, aqua, ice, red, mint.
- Look: bright glossy blobs on dark background (inverted QR). Blob mask = rounded squares, blurred + contrast threshold so neighbours melt together. Finder eyes are crisp rounded rings (not blurred) - blurred eyes made every earlier test fail.
- Retries (GEL_STEPS): merge less each attempt. All pass on attempt 0.
- Caveat: light-on-dark code. Modern phones read it; some old scanner apps may not.
- Tuning knob: more merge = blur/contrast in GEL_STEPS[0]. User also showed a "Gilded Leather" reference with very merged blobs (not done).

## Neon hidden (Dec 2 2026)
- Owner's phone scanned only ~2 of the 10 Neon styles (light-on-dark inverted codes). Neon removed from the gallery (code kept in floral-engine.js as GEL_STYLES; re-enable by adding it back to the STYLES concat).
- If revived: use normal polarity (dark blobs on a light background) so every scanner app reads it.

## Food category (started, Dec 2 2026)
- `FOOD_STYLES` (kind "food", group "Food") in floral-engine.js. Each style = 2 square textures in public/food/: `<name>-light.webp` (background, light food) and `<name>-dark.webp` (the code, dark food). Dark on light ONLY (inverted codes failed on the owner's phone).
- Look: dark food fills the dark modules (rounded, slight overlap, soft shadow), finder eyes are rings of dark food. Retries add a cream wash / darker shade.
- Done: Burger (cheese + patty), scans 7/8 in blur tests. Wanted next (user's list): Pizza, Shawarma, Sushi, Chocolate Cake, Kunafa, Waffle, Donuts. Dark/light pairs: pizza = mozzarella / tomato+pepperoni; shawarma = tahini / grilled meat; sushi = rice / nori; cake = vanilla cream / dark chocolate; kunafa = golden / pistachio; waffle = golden waffle / chocolate sauce; donuts = pink-white icing / chocolate glaze.
- To add one: save two 1024px WebP files, add an entry to FOOD_STYLES (tune darkFilter), run the scan tests.

## Food: burger pieces (Dec 2 2026)
- Burger now places real food pieces (patty, pickle, olive, onion; sprites in public/food/burger/, 16 files + manifest, same manifest format as flowers) on each dark module, over the dark texture. Rotated randomly, shadowed. Last retry drops the pieces for a plain texture.
- Per-food files: `<name>-light.webp`, `<name>-dark.webp`, `public/food/<name>/` sprites. Add entry to FOOD_STYLES with `sprites` and `spriteScale`.
- Verified Dec 2: flowers, art and burger still pass on attempt 0 (nothing was lost; remote branch unchanged by other tools).

## Food scenes (Dec 2 2026) - replaces the texture burger in the gallery
- `SCENES` + `FOOD_STYLES` (kind "scene", group "Food") in floral-engine.js: 10 drawn-in-code foods, no images: Chocolate Cake, Tiramisu, Sushi, Donuts, Waffle, Kunafa, Pizza, Cookie, Pancakes, Berry Cheesecake. Dark food pieces on a light surface, object with visible sides, plate. All pass on attempt 0.
- Old texture burger kept as `TEXTURE_FOOD` (hidden). Burger sprites in public/food/burger/ unused for now.
- LIMIT: procedural drawing looks like stylised desserts, not photoreal like the user's reference collage. A photoreal version needs per-food photos (see chat).

## Food: real sprites (Dec 2 2026)
- User wants foods that look like REAL food (like his ChatGPT collage). Sushi now uses real roll sprites cut from his transparent sushi image (public/food/sushi/, 28 files), each dark module = one roll, darkened with `tone` so it scans (filling is bright otherwise), EC level M (fewer, bigger modules).
- Mechanism: scene config `sprites`, `tone`, `ec` in SCENES; `unit(c,x,y,cs,rnd,r,k,sprites)` draws the sprite. Same can be done for any food: needs a clean sheet of ~12 dark-edged pieces per food (white background), cut like flowers.
- Other 9 foods are still the drawn-in-code versions (look like stylised desserts).

## Food with real sprites (Dec 3 2026)
- User sent 10 ChatGPT sheets (brownies, cookies, donuts, waffle, kunafa, cake, sushi, shawarma, pizza, burger). Cut into public/food/p-<id>/ (pieces `N.webp`, heroes `hN.webp`, manifest {pieces,heroes}). Grid sheets (brownies, cookie, donuts, cake, sushi) cut by fixed grid; others by connected components.
- Food gallery = FOOD_ORDER (10 real-sprite styles). Each dark module = a sprite cover-filled over a dark base; hero sprites on the 3 finder centres. Tone per food in SPRITE_FOODS (brightness). EC M. All pass scan on attempt 0 (donuts needed attempt 2).
- Drawn-in-code scenes (tiramisu, pancakes, cheesecake) kept but not listed.
- Known: pieces are darkened so they scan, so they look like dark food close-ups more than the bright reference.

## Food – dish mode (whole dish photo + ink made of the dish's own ingredient)
- The user's base photos live in public/food/dish/<id>.webp (burger, pizza, shawarma, sushi, cake, kunafa, waffle, donuts, cookie; brownies photo is dark so brownies stays as the old scene style).
- `paintDish` draws the photo, then the QR modules as merged rounded blobs filled with a per-dish ink (tomato sauce, chocolate, nori, pistachio, ...). Eyes get a hero image (salmon rose, donut, cookie, burger, pepperoni).
- Tuning knobs per dish: area [x,y,w], ink colours, wash (lightens the photo under the code), heroSize.
- Donuts: hero removed (bright donut hole broke the eye). Sushi: area shrunk to keep a light quiet zone inside the nori border.
- Old scene styles for the other foods are hidden. Sushi Rolls (object mode) and Brownies (scene) remain.

## Food removed (Dec 6)
All Food styles and public/food assets were deleted at the user's request. Only Flowers (10) and Art (8) remain. The dish-mode code (DISHES/paintDish) and scene code are still in floral-engine.js but unused; the full food work (sprites, dish photos, prompts in docs/) is in git history up to commit 17acbf1.

## Food section: Pizza + Cake (Dec 6)
- Styles `fd-pizza`, `fd-cake` (group "Food"), engine kind `food` in `floral-engine.js` (`paintFood2`, `renderFood2`). Assets in `public/food/`.
- Dish photo kept as is. Cake stays a 3D cake (cropped/enlarged, white margin reduced). Cake code = ~70% of width (cream area limit), pizza = 80%.
- Code = dark sauce modules + one real topping piece stamped on each dark module (atlas `pieces-pizza.webp`: pepperoni, olives, jalapeno, mushroom, beef; `pieces-cake.webp`: chocolate shards, balls, cherries). Light toppings (corn, onion, chicken, cheese) are rim-only: they cannot be code lines.
- Eyes: pizza = sauce frame + pepperoni centre. Cake = ring of chocolate balls + cherry centre.
- Dark tones inside the code are flattened (keeps colour, removes texture) because jsQR's binarizer turns textured dark areas into noise. Cream wash around the code removes busy crust/rim from the quiet zone.
- Strict check order: ZXing on whole image, then jsQR at full resolution on the code + 4-module margin, then jsQR on the whole image at 400px with blur. Whole-image jsQR at 2000px is NOT required (it is flaky on photos with crust). Variants (attempt x seed x hero size) are tried until all pass; if none, download stays blocked.
- Export PNG 2000px. Warning when link makes > 41 modules.

### Pizza: reference-style look (Dec 6, evening)
- Code lines = dark grainy red sauce (inkBase [112,17,13], red-grain kept, luminance flattened to cap 50 so jsQR stays happy).
- Eyes: TL/BL sauce frame + pepperoni centre, TR sauce frame + 4 black olives. Sparse olive/jalapeno pieces and small scattered sauce drops on and around the code.
- Toppings are drawn after the flatten pass (`post`), so they never lower contrast. Darker always wins over looks: lighter sauce (rcap 62) made jsQR fail on the crop.
- Verified: ZXing+jsQR in engine at 1400 and 2000, zxingcpp reads at 2000..300 px (also blurred), real UI flow OK for pizza, cake, a flower and an art style.
- Known limits: 45-module (long) link gives a denser code; toppings are small because big light pieces break scanning; cake code is about 70% of width.

### Scan IP column (Dec 9)
- Each scan now stores the scanner's IP (`CF-Connecting-IP`) in `qr_scans.ip`; the dashboard "Recent Scan History" table has a new IP column.
- Migration `20261209000000_qroma_scan_ip.sql` is applied on the PREVIEW Supabase only. Apply it on production before/at merge. Code falls back safely if the column is missing.
- IPs are personal data: shown to the logged-in admin only.

## Smart review + private feedback + owner alert (Dec 13)
- Migration `20261213000000_qroma_smart_review.sql` (applied on PREVIEW only; apply on production at merge).
- Per shop (Edit Shop): Smart review toggle, owner alert WhatsApp number, alert email.
- `/r/<code>` shows stars page when ON: 4-5 -> Google URL, 1-3 -> private form -> `POST /feedback-submit` (rate limited 5/hour/IP).
- Dashboard: Feedback panel + unread badge + wa.me button. Optional email via `RESEND_API_KEY` secret (+ `ALERT_FROM`).
- Automatic WhatsApp/SMS needs a paid provider; not included.

## Smart review on QR codes + grouped feedback send (Dec 14)
- Migration `20261214000000_qroma_qr_smart_review.sql` (PREVIEW applied; apply on production at merge): qr_codes.smart_review/alert_phone/alert_email, feedback.sent_at.
- Edit QR now has the same Smart review + alert fields. QR-level settings win over the shop's.
- Feedback panel groups by shop/QR; one button sends all unsent complaints in a single WhatsApp message and marks them sent.
- Auto-send on arrival still needs a provider (email via RESEND_API_KEY works; WhatsApp/SMS needs Twilio/Meta).

## Shop report + single-flow polish (Dec 14)
- `GET /api/report/<shopId>?days=30`: QR count, scans, busiest hour/day (Cairo time), per-QR scans, feedback count/avg. Dashboard: "Report" button per shop with Copy and WhatsApp send.
- Rating page: preconnect to the destination, `location.replace` so Back doesn't return to the stars page.

## Feedback panel tweaks (Dec 14)
- Per-shop Resend (asks for the number, defaults to the saved one), per-shop Delete (all its feedback; reappears with a new complaint), search box by shop name.
- `POST /api/feedback/delete-many`.
