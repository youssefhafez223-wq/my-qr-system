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
