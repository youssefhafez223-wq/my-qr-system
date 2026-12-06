/*
 * QROMA Floral Engine
 * Draws real, scannable QR codes where every dark module is a flower painted
 * with Canvas shapes (no image files). Each style is a plain config object in
 * STYLES, so new families (animals, etc.) can be added the same way.
 *
 * Public API (window.QromaFloral):
 *   STYLES                       – list of style configs
 *   render(canvas, text, id, o)  – draw + verify; returns {success, decoded, attempt}
 *   verify(canvas, text)         – jsQR check at full and phone-like sizes
 */
(function (global) {
  "use strict";
  const TAU = Math.PI * 2;

  /* ---------- helpers ---------- */
  function makeRandom(seed) {
    let n = 2166136261;
    for (let i = 0; i < seed.length; i++) { n ^= seed.charCodeAt(i); n = Math.imul(n, 16777619); }
    return function () {
      n += 0x6D2B79F5;
      let t = n;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(rnd, list) { return list[Math.floor(rnd() * list.length) % list.length]; }
  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function mix(a, b, t) {
    const x = hexToRgb(a), y = hexToRgb(b);
    return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
  }
  function radial(ctx, r0, r1, stops) {
    const g = ctx.createRadialGradient(0, 0, r0, 0, 0, r1);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    return g;
  }

  /* One cupped petal pointing along +x, from radius rb to rOut, half-width angle h. */
  function petalPath(ctx, rb, rOut, h, ruffle) {
    const c = Math.cos, s = Math.sin;
    ctx.beginPath();
    ctx.moveTo(rb * c(-h * 0.5), rb * s(-h * 0.5));
    ctx.bezierCurveTo(rOut * 0.75 * c(-h * 1.15), rOut * 0.75 * s(-h * 1.15),
      rOut * c(-h * 1.0), rOut * s(-h * 1.0), rOut * 1.02 * c(-h * 0.45), rOut * 1.02 * s(-h * 0.45));
    if (ruffle) {
      ctx.quadraticCurveTo(rOut * 1.1, rOut * 0.06, rOut * 1.0, 0);
      ctx.quadraticCurveTo(rOut * 1.1, -rOut * 0.06 + rOut * 0.12, rOut * 1.02 * c(h * 0.45), rOut * 1.02 * s(h * 0.45));
    } else {
      ctx.quadraticCurveTo(rOut * 1.12, 0, rOut * 1.02 * c(h * 0.45), rOut * 1.02 * s(h * 0.45));
    }
    ctx.bezierCurveTo(rOut * c(h * 1.0), rOut * s(h * 1.0),
      rOut * 0.75 * c(h * 1.15), rOut * 0.75 * s(h * 1.15), rb * c(h * 0.5), rb * s(h * 0.5));
    ctx.closePath();
  }
  function ellipse(ctx, x, y, rx, ry, a) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), a || 0, 0, TAU);
  }

  /* ---------- flower painters: draw centred at (0,0) with radius r ---------- */
  const PAINT = {
    rose(ctx, r, rnd, p, o = {}) {
      const layers = o.hero
        ? [[7, 1.0, 1.3], [6, 0.84, 1.25], [6, 0.68, 1.2], [5, 0.52, 1.15], [4, 0.37, 1.1]]
        : [[6, 1.0, 1.3], [5, 0.8, 1.25], [5, 0.6, 1.2], [4, 0.42, 1.1]];
      ctx.fillStyle = p.d; ellipse(ctx, 0, 0, r * 0.98, r * 0.98); ctx.fill();
      let rot = rnd() * TAU;
      layers.forEach(([n, ro, w], li) => {
        const rOut = r * ro, h = (Math.PI / n) * w;
        const grad = radial(ctx, r * 0.05, rOut, [[0, p.d], [0.55, p.m], [0.9, p.l], [1, mix(p.l, "#ffffff", 0.18)]]);
        for (let i = 0; i < n; i++) {
          ctx.save(); ctx.rotate(rot + (TAU * i) / n + (rnd() - 0.5) * 0.25);
          petalPath(ctx, r * 0.04, rOut * (0.94 + rnd() * 0.08), h, o.ruffle);
          ctx.fillStyle = grad; ctx.fill();
          ctx.lineWidth = Math.max(0.4, r * 0.035); ctx.strokeStyle = mix(p.d, "#000000", 0.35); ctx.stroke();
          ctx.restore();
        }
        rot += Math.PI / n + 0.3;
      });
      // tight spiral heart
      ctx.beginPath();
      const turns = 2.2, a0 = rnd() * TAU;
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, a = a0 + t * TAU * turns, rr = r * (0.26 - 0.22 * t);
        i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.lineWidth = Math.max(0.5, r * 0.07); ctx.lineCap = "round";
      ctx.strokeStyle = mix(p.d, "#000000", 0.4); ctx.stroke();
    },

    peony(ctx, r, rnd, p, o = {}) {
      ctx.fillStyle = p.d; ellipse(ctx, 0, 0, r * 0.97, r * 0.97); ctx.fill();
      const layers = [[9, 1.0], [8, 0.82], [7, 0.64], [6, 0.47], [5, 0.32]];
      let rot = rnd() * TAU;
      layers.forEach(([n, ro]) => {
        const rOut = r * ro;
        const grad = radial(ctx, 0, rOut, [[0, p.d], [0.5, p.m], [1, p.l]]);
        for (let i = 0; i < n; i++) {
          ctx.save(); ctx.rotate(rot + (TAU * i) / n + (rnd() - 0.5) * 0.4);
          petalPath(ctx, r * 0.03, rOut * (0.9 + rnd() * 0.14), (Math.PI / n) * 1.45, true);
          ctx.fillStyle = grad; ctx.fill();
          ctx.lineWidth = Math.max(0.35, r * 0.025); ctx.strokeStyle = mix(p.d, "#000000", 0.25); ctx.stroke();
          ctx.restore();
        }
        rot += 0.5;
      });
      ctx.fillStyle = mix(p.d, "#000000", 0.25); ellipse(ctx, 0, 0, r * 0.12, r * 0.12); ctx.fill();
    },

    sunflower(ctx, r, rnd, p, o = {}) {
      const n = o.hero ? 26 : 16, a0 = rnd() * TAU;
      for (let ring = 0; ring < 2; ring++) {
        for (let i = 0; i < n; i++) {
          const a = a0 + (TAU * i) / n + (ring ? Math.PI / n : 0);
          ctx.save(); ctx.rotate(a);
          const len = r * (ring ? 0.44 : 0.5) * (0.92 + rnd() * 0.16);
          ellipse(ctx, r * 0.5 + len * 0.5 - r * 0.06, 0, len * 0.62, r * (o.hero ? 0.085 : 0.13));
          const g = ctx.createLinearGradient(r * 0.4, 0, r, 0);
          g.addColorStop(0, ring ? p.m : mix(p.m, "#000000", 0.12)); g.addColorStop(1, p.l);
          ctx.fillStyle = g; ctx.fill();
          ctx.lineWidth = Math.max(0.3, r * 0.02); ctx.strokeStyle = mix(p.m, "#000000", 0.35); ctx.stroke();
          ctx.restore();
        }
      }
      ctx.fillStyle = radial(ctx, 0, r * 0.52, [[0, "#2a1406"], [0.7, "#3d1f0b"], [1, "#5a3214"]]);
      ellipse(ctx, 0, 0, r * 0.52, r * 0.52); ctx.fill();
      // seed texture
      ctx.fillStyle = "rgba(120,72,30,.55)";
      const dots = o.hero ? 70 : 18;
      for (let i = 0; i < dots; i++) {
        const a = i * 2.39996, rr = r * 0.46 * Math.sqrt(i / dots);
        ellipse(ctx, Math.cos(a) * rr, Math.sin(a) * rr, r * 0.025, r * 0.025); ctx.fill();
      }
    },

    tulip(ctx, r, rnd, p, o = {}) {
      // seen from slightly above: three outer cupped petals + three inner
      ctx.fillStyle = p.d; ellipse(ctx, 0, 0, r * 0.82, r * 0.92); ctx.fill();
      const a0 = -Math.PI / 2 + (rnd() - 0.5) * 0.6;
      for (let ring = 0; ring < 2; ring++) {
        const ro = ring ? 0.72 : 1.0;
        for (let i = 0; i < 3; i++) {
          ctx.save(); ctx.rotate(a0 + (TAU * i) / 3 + (ring ? Math.PI / 3 : 0));
          ellipse(ctx, r * 0.42 * ro, 0, r * 0.58 * ro, r * 0.4 * ro);
          const g = ctx.createLinearGradient(0, 0, r * ro, 0);
          g.addColorStop(0, p.d); g.addColorStop(0.55, p.m); g.addColorStop(1, p.l);
          ctx.fillStyle = g; ctx.fill();
          ctx.lineWidth = Math.max(0.4, r * 0.035); ctx.strokeStyle = mix(p.d, "#000000", 0.3); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(r * 0.1 * ro, 0); ctx.lineTo(r * 0.8 * ro, 0);
          ctx.strokeStyle = "rgba(255,230,180,.25)"; ctx.lineWidth = Math.max(0.3, r * 0.03); ctx.stroke();
          ctx.restore();
        }
      }
      ctx.fillStyle = mix(p.d, "#000000", 0.35); ellipse(ctx, 0, 0, r * 0.16, r * 0.16); ctx.fill();
    },

    jasmine(ctx, r, rnd, p) {
      const a0 = rnd() * TAU;
      for (let i = 0; i < 5; i++) {
        ctx.save(); ctx.rotate(a0 + (TAU * i) / 5);
        ellipse(ctx, r * 0.5, 0, r * 0.5, r * 0.3);
        ctx.fillStyle = radial(ctx, 0, r, [[0, p.m], [0.5, p.l], [1, "#ffffff"]]); ctx.fill();
        ctx.lineWidth = Math.max(0.3, r * 0.03); ctx.strokeStyle = p.d; ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = "#e9c84a"; ellipse(ctx, 0, 0, r * 0.13, r * 0.13); ctx.fill();
    },

    hydrangea(ctx, r, rnd, p, o = {}) {
      ctx.fillStyle = p.d; ellipse(ctx, 0, 0, r * 0.95, r * 0.95); ctx.fill();
      const florets = o.hero ? 16 : 5;
      for (let k = 0; k < florets; k++) {
        const a = rnd() * TAU, dist = k === 0 ? 0 : r * (0.35 + rnd() * 0.32) * (o.hero ? 1.1 : 1);
        const fr = r * (o.hero ? 0.3 : 0.48) * (0.85 + rnd() * 0.2);
        ctx.save(); ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist); ctx.rotate(rnd() * TAU);
        for (let i = 0; i < 4; i++) {
          ctx.save(); ctx.rotate((TAU * i) / 4);
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(fr * 0.6, -fr * 0.55, fr, 0); ctx.quadraticCurveTo(fr * 0.6, fr * 0.55, 0, 0);
          ctx.fillStyle = radial(ctx, 0, fr, [[0, p.d], [0.5, p.m], [1, p.l]]); ctx.fill();
          ctx.lineWidth = Math.max(0.3, fr * 0.05); ctx.strokeStyle = mix(p.d, "#000000", 0.3); ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = mix(p.d, "#000000", 0.3); ellipse(ctx, 0, 0, fr * 0.12, fr * 0.12); ctx.fill();
        ctx.restore();
      }
    },

    orchid(ctx, r, rnd, p, o = {}) {
      ctx.fillStyle = p.d; ellipse(ctx, 0, 0, r * 0.9, r * 0.9); ctx.fill();
      ctx.rotate(rnd() * TAU);
      const petal = (a, len, wid, col) => {
        ctx.save(); ctx.rotate(a); ellipse(ctx, len * 0.5, 0, len * 0.55, wid);
        ctx.fillStyle = radial(ctx, 0, len, [[0, p.d], [0.45, col], [1, p.l]]); ctx.fill();
        ctx.lineWidth = Math.max(0.3, r * 0.03); ctx.strokeStyle = mix(p.d, "#000000", 0.35); ctx.stroke(); ctx.restore();
      };
      [-Math.PI / 2, Math.PI / 2 + 0.75, Math.PI / 2 - 0.75].forEach(a => petal(a, r * 0.98, r * 0.24, p.m)); // sepals
      [Math.PI * 0.08 - 0.15, Math.PI * 0.92 + 0.15].forEach(a => petal(a + Math.PI, r * 0.92, r * 0.42, p.m)); // wide petals
      ctx.fillStyle = radial(ctx, 0, r * 0.32, [[0, "#f6d24a"], [0.35, mix(p.d, "#000000", 0.2)], [1, p.d]]);
      ellipse(ctx, 0, r * 0.12, r * 0.28, r * 0.3); ctx.fill();
    },

    daisy(ctx, r, rnd, p) {
      const n = 14, a0 = rnd() * TAU;
      for (let i = 0; i < n; i++) {
        ctx.save(); ctx.rotate(a0 + (TAU * i) / n);
        ellipse(ctx, r * 0.55, 0, r * 0.45, r * 0.12); ctx.fillStyle = p.l; ctx.fill();
        ctx.lineWidth = Math.max(0.3, r * 0.02); ctx.strokeStyle = p.m; ctx.stroke(); ctx.restore();
      }
      ctx.fillStyle = p.d; ellipse(ctx, 0, 0, r * 0.3, r * 0.3); ctx.fill();
    },

    /* dense leaf cluster – the "dark" ink for white-flower styles */
    foliage(ctx, r, rnd, p) {
      ctx.fillStyle = p.d; ellipse(ctx, 0, 0, r * 0.98, r * 0.98); ctx.fill();
      const n = 5, a0 = rnd() * TAU;
      for (let i = 0; i < n; i++) {
        ctx.save(); ctx.rotate(a0 + (TAU * i) / n + (rnd() - 0.5) * 0.4);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(r * 0.5, -r * 0.42, r * 1.02, 0); ctx.quadraticCurveTo(r * 0.5, r * 0.42, 0, 0);
        const g = ctx.createLinearGradient(0, 0, r, 0); g.addColorStop(0, p.d); g.addColorStop(1, p.m);
        ctx.fillStyle = g; ctx.fill();
        ctx.beginPath(); ctx.moveTo(r * 0.08, 0); ctx.lineTo(r * 0.85, 0);
        ctx.strokeStyle = "rgba(190,230,170,.28)"; ctx.lineWidth = Math.max(0.3, r * 0.04); ctx.stroke();
        ctx.restore();
      }
    },

    leaf(ctx, r, rnd, p) {
      ctx.beginPath(); ctx.moveTo(-r, 0);
      ctx.quadraticCurveTo(0, -r * 0.55, r, 0); ctx.quadraticCurveTo(0, r * 0.55, -r, 0);
      const g = ctx.createLinearGradient(-r, 0, r, 0); g.addColorStop(0, p.d); g.addColorStop(1, p.m);
      ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-r * 0.9, 0); ctx.lineTo(r * 0.85, 0);
      ctx.strokeStyle = "rgba(200,240,180,.35)"; ctx.lineWidth = Math.max(0.4, r * 0.04); ctx.stroke();
    },

    loosePetal(ctx, r, rnd, p) {
      ellipse(ctx, 0, 0, r, r * 0.55);
      ctx.fillStyle = radial(ctx, 0, r, [[0, p.l], [1, p.m]]); ctx.fill();
      ctx.lineWidth = Math.max(0.3, r * 0.05); ctx.strokeStyle = mix(p.m, "#000000", 0.2); ctx.stroke();
    },

    tulipSide(ctx, r, rnd, p) {
      // full tulip with stem, drawn upright (used outside the code only)
      ctx.strokeStyle = "#3f7a35"; ctx.lineWidth = r * 0.12; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, r * 0.2); ctx.quadraticCurveTo(r * 0.1, r * 1.4, 0, r * 2.6); ctx.stroke();
      ctx.save(); ctx.translate(0, r * 1.6); PAINT.leaf(ctx, r * 0.9, rnd, { d: "#2f6a2b", m: "#6aa84f" }); ctx.restore();
      ctx.beginPath(); ctx.moveTo(-r * 0.45, -r * 0.5);
      ctx.quadraticCurveTo(-r * 0.6, r * 0.45, 0, r * 0.45); ctx.quadraticCurveTo(r * 0.6, r * 0.45, r * 0.45, -r * 0.5);
      ctx.lineTo(r * 0.22, -r * 0.2); ctx.lineTo(0, -r * 0.62); ctx.lineTo(-r * 0.22, -r * 0.2); ctx.closePath();
      const g = ctx.createLinearGradient(-r * 0.5, 0, r * 0.5, 0); g.addColorStop(0, p.d); g.addColorStop(0.5, p.l); g.addColorStop(1, p.m);
      ctx.fillStyle = g; ctx.fill();
    }
  };

  /* ---------- palettes ---------- */
  const P = {
    red: [{ d: "#4a000c", m: "#a30a22", l: "#f0526a" }, { d: "#56000f", m: "#b8122e", l: "#ff6b80" }, { d: "#3f0009", m: "#8b0000", l: "#e2324e" }],
    pink: [{ d: "#7a0d3b", m: "#c2185b", l: "#ec5c8f" }, { d: "#860f45", m: "#d6286c", l: "#f27aa3" }, { d: "#6d0a34", m: "#b5174f", l: "#e94b80" }],
    purple: [{ d: "#2e0a5c", m: "#5b1a8f", l: "#9c4dcc" }, { d: "#3a0d6e", m: "#6f22a8", l: "#b067e0" }],
    peach: [{ d: "#9b3a24", m: "#e0694e", l: "#f9a48a" }, { d: "#a8452c", m: "#ea7a5d", l: "#fbb59c" }],
    blue: [{ d: "#0f2f6b", m: "#1e4fa0", l: "#5b8fe6" }, { d: "#14387c", m: "#2a63c4", l: "#79a6ef" }],
    orange: [{ d: "#8a2408", m: "#d84315", l: "#ff8a50" }, { d: "#9c2c0b", m: "#e65120", l: "#ff9a62" }],
    sun: [{ d: "#3d1f0b", m: "#f2b707", l: "#ffd84a" }],
    green: [{ d: "#163d22", m: "#2f6b3a", l: "#5f9b5a" }],
    whiteRose: [{ d: "#b3a68a", m: "#e8dfca", l: "#fffdf6" }, { d: "#bcae90", m: "#efe7d4", l: "#ffffff" }],
    jasmine: [{ d: "#d9d6cc", m: "#f1efe8", l: "#ffffff" }],
    rainbow: [
      { d: "#5c0010", m: "#b0102a", l: "#e0344d" }, { d: "#7a0d3b", m: "#c2185b", l: "#ec5c8f" },
      { d: "#2e0a5c", m: "#6f22a8", l: "#b067e0" }, { d: "#0f2f6b", m: "#1e4fa0", l: "#5b8fe6" },
      { d: "#8a2408", m: "#d84315", l: "#ff8a50" }, { d: "#14451f", m: "#2e7d32", l: "#66bb6a" },
      { d: "#4a0b52", m: "#8e24aa", l: "#d36ee0" }
    ]
  };

  /* ---------- styles ---------- */
  // mode "dark":  dark modules are flowers on a light background (normal QR).
  // mode "light": for white flowers – dark modules are dense green foliage and the
  //               light modules + quiet zone are white flowers, so polarity stays normal.
  const STYLES = [
    { id: "red-roses", name: "Red Roses", bg: "#ffffff", mode: "dark",
      module: { painter: "rose", palettes: P.red, ink: "#5c0010" },
      hero: { painter: "rose", palette: { d: "#4f000c", m: "#a30a22", l: "#e0344d" } },
      decor: { side: "rose", sidePalette: P.red[1], leaves: true, petals: P.red } },
    { id: "white-roses", name: "White Roses", bg: "#f7f4ec", mode: "light",
      module: { painter: "foliage", palettes: P.green, ink: "#163d22" },
      lightFlower: { painter: "rose", palettes: P.whiteRose },
      decor: { side: "rose", sidePalette: P.whiteRose[0], leaves: true, petals: P.whiteRose } },
    { id: "pink-roses", name: "Pink Roses", bg: "#ffffff", mode: "dark",
      module: { painter: "rose", palettes: P.pink, ink: "#6d0a34" },
      hero: { painter: "rose", palette: { d: "#6d0a34", m: "#c2185b", l: "#f27aa3" } },
      decor: { side: "rose", sidePalette: { d: "#c76b8f", m: "#f2a7c0", l: "#ffe0ea" }, leaves: true, petals: P.pink } },
    { id: "yellow-sunflowers", name: "Yellow Sunflowers", bg: "#ffffff", mode: "dark",
      module: { painter: "sunflower", palettes: P.sun, ink: "#3d1f0b", inkScale: 0.62 },
      hero: { painter: "sunflower", palette: P.sun[0] },
      decor: { side: "sunflower", sidePalette: P.sun[0], leaves: false, petals: [{ d: "#c99200", m: "#f2b707", l: "#ffd84a" }] } },
    { id: "purple-orchids", name: "Purple Orchids", bg: "#ffffff", mode: "dark",
      module: { painter: "orchid", palettes: P.purple, ink: "#2e0a5c" },
      hero: { painter: "rose", palette: { d: "#2e0a5c", m: "#5b1a8f", l: "#9c4dcc" } },
      decor: { side: "orchid", sidePalette: { d: "#5b1a8f", m: "#a24fd4", l: "#e2b6f5" }, leaves: false, petals: P.purple } },
    { id: "peach-peonies", name: "Peach Peonies", bg: "#ffffff", mode: "dark",
      module: { painter: "peony", palettes: P.peach, ink: "#9b3a24" },
      hero: { painter: "peony", palette: { d: "#8a3020", m: "#e0694e", l: "#fbb59c" } },
      decor: { side: "peony", sidePalette: { d: "#d98a80", m: "#f6c3b8", l: "#fff0ea" }, leaves: false, petals: P.peach } },
    { id: "white-jasmine", name: "White Jasmine", bg: "#f6f8f2", mode: "light",
      module: { painter: "foliage", palettes: P.green, ink: "#163d22" },
      lightFlower: { painter: "jasmine", palettes: P.jasmine, scale: 0.95 },
      decor: { side: "jasmine", sidePalette: P.jasmine[0], leaves: true, petals: P.jasmine } },
    { id: "blue-hydrangeas", name: "Blue Hydrangeas", bg: "#ffffff", mode: "dark",
      module: { painter: "hydrangea", palettes: P.blue, ink: "#0f2f6b" },
      hero: { painter: "hydrangea", palette: { d: "#0f2f6b", m: "#1e4fa0", l: "#79a6ef" } },
      decor: { side: "hydrangea", sidePalette: { d: "#2a63c4", m: "#79a6ef", l: "#c4dafc" }, leaves: true, petals: P.blue } },
    { id: "orange-tulips", name: "Orange Tulips", bg: "#ffffff", mode: "dark",
      module: { painter: "tulip", palettes: P.orange, ink: "#8a2408" },
      hero: { painter: "tulip", palette: { d: "#7a1e06", m: "#d84315", l: "#ff9a62" } },
      decor: { side: "tulipSide", sidePalette: P.orange[0], leaves: false, petals: P.orange } },
    { id: "rainbow-bouquet", name: "Mixed Rainbow Bouquet", bg: "#ffffff", mode: "dark",
      module: { painter: ["rose", "peony", "hydrangea", "orchid"], palettes: P.rainbow, ink: "#2b1030" },
      heroes: [
        { painter: "rose", palette: P.rainbow[0] }, { painter: "hydrangea", palette: P.rainbow[3] },
        { painter: "peony", palette: P.rainbow[2] }],
      decor: { side: ["daisy", "sunflower", "peony"], sidePalette: [{ d: "#e0a800", m: "#dddddd", l: "#ffffff" }, P.sun[0], P.pink[1]], leaves: true, petals: P.rainbow } }
  ];

  /* ---------- sprite cache (pre-rendered flower variants) ---------- */
  const spriteCache = new Map();
  function sprite(painter, palette, px, variant, opts) {
    const key = painter + "|" + JSON.stringify(palette) + "|" + px + "|" + variant;
    let c = spriteCache.get(key);
    if (c) return c;
    const pad = Math.ceil(px * 0.1), size = px + pad * 2;
    c = document.createElement("canvas"); c.width = c.height = size;
    const ctx = c.getContext("2d");
    ctx.translate(size / 2, size / 2);
    PAINT[painter](ctx, px / 2, makeRandom(key), palette, opts || {});
    if (spriteCache.size > 600) spriteCache.clear();
    spriteCache.set(key, c);
    return c;
  }
  function stamp(ctx, spr, x, y, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.drawImage(spr, -spr.width / 2, -spr.height / 2); ctx.restore();
  }
  function drawDirect(ctx, painter, palette, x, y, r, rnd, opts) {
    ctx.save(); ctx.translate(x, y); PAINT[painter](ctx, r, rnd, palette, opts || {}); ctx.restore();
  }

  /* ---------- QR rendering ---------- */
  const DEFAULTS = { ec: "Q", gridFrac: 0.74 };
  function finderOrigins(count) { return [[0, 0], [count - 7, 0], [0, count - 7]]; }
  function inFinder(x, y, count) { return (x < 7 && y < 7) || (x >= count - 7 && y < 7) || (x < 7 && y >= count - 7); }

  function paint(canvas, text, style, attempt) {
    const qr = qrcode(0, style.ec || DEFAULTS.ec); qr.addData(text); qr.make();
    const count = qr.getModuleCount(), total = count + 8;
    const W = canvas.width, ctx = canvas.getContext("2d", { willReadFrequently: true });
    const cell = Math.max(2, Math.floor((W * DEFAULTS.gridFrac) / total));
    const grid = cell * total, origin = Math.floor((W - grid) / 2), q0 = origin + 4 * cell;
    const rnd = makeRandom(text + "|" + style.id + "|" + attempt);
    // attempt 0 = full style, higher attempts = calmer (smaller, less overlap)
    const sizeMin = [1.1, 1.0, 0.92][attempt] || 0.92, sizeMax = [1.24, 1.1, 0.98][attempt] || 0.98;
    const variants = attempt >= 2 ? 3 : 6;
    const sprPx = Math.round(cell * sizeMax);
    const painters = [].concat(style.module.painter);
    // calmer attempts also deepen the colours so light petal tips can't read as "white"
    const deepen = [0, 0.45, 0.75][attempt] || 0.75;
    // finder flowers are always deeper: scanners locate the code by these squares
    const finderTone = pal => ({ d: pal.d, m: mix(pal.m, pal.d, 0.45), l: mix(pal.l, pal.d, 0.5) });
    const tone = pal => deepen ? { d: pal.d, m: mix(pal.m, pal.d, deepen * 0.35), l: mix(pal.l, pal.m, deepen) } : pal;
    const cx = x => q0 + (x + 0.5) * cell;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = style.bg; ctx.fillRect(0, 0, W, W);
    const dark = (x, y) => qr.isDark(y, x);

    if (style.mode === "light") {
      // light modules and quiet zone: white flowers; dark modules: foliage
      const fol = style.module, lf = style.lightFlower;
      // foliage ink underlay keeps every dark module solid
      ctx.fillStyle = fol.ink;
      for (let y = 0; y < count; y++) for (let x = 0; x < count; x++)
        if (dark(x, y)) { ctx.beginPath(); ctx.arc(cx(x), cx(y), cell * 0.5, 0, TAU); ctx.fill(); }
      for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
        if (!dark(x, y)) continue;
        const spr = sprite(fol.painter, pick(rnd, fol.palettes), Math.round(cell * 1.08), Math.floor(rnd() * variants));
        stamp(ctx, spr, cx(x), cx(y), rnd() * TAU);
      }
      // finder rings drawn as solid rounded foliage bands for reliable detection
      for (const [fx, fy] of finderOrigins(count)) {
        ctx.fillStyle = fol.ink;
        const L = q0 + fx * cell, T = q0 + fy * cell;
        ctx.beginPath(); ctx.roundRect(L + cell * 0.08, T + cell * 0.08, cell * 6.84, cell * 6.84, cell * 1.2);
        ctx.roundRect(L + cell * 0.95, T + cell * 0.95, cell * 5.1, cell * 5.1, cell * 0.6); ctx.fill("evenodd");
        ctx.beginPath(); ctx.roundRect(L + cell * 2.05, T + cell * 2.05, cell * 2.9, cell * 2.9, cell * 0.9); ctx.fill();
        for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
          const ring = x === 0 || y === 0 || x === 6 || y === 6;
          if (ring) stamp(ctx, sprite(fol.painter, fol.palettes[0], Math.round(cell * 1.05), (x + y) % variants), cx(fx + x), cx(fy + y), rnd() * TAU);
        }
        drawDirect(ctx, "foliage", { d: fol.ink, m: "#3f8a4a", l: "#6fae64" }, cx(fx + 3), cx(fy + 3), cell * 1.45, rnd);
      }
      const lightPx = Math.round(cell * (lf.scale || 1.0) * (attempt ? 0.92 : 1.02));
      for (let y = -4; y < count + 4; y++) for (let x = -4; x < count + 4; x++) {
        const isIn = x >= 0 && y >= 0 && x < count && y < count;
        if (isIn && dark(x, y)) continue;
        // around the finder squares keep the white flowers extra pale so the
        // dark-light-dark rings stay crisp for the scanner
        const nearFinder = finderOrigins(count).some(([fx, fy]) => x >= fx - 1 && x <= fx + 7 && y >= fy - 1 && y <= fy + 7);
        let pal = pick(rnd, lf.palettes);
        if (nearFinder || attempt) pal = { d: mix(pal.d, "#ffffff", 0.55), m: mix(pal.m, "#ffffff", 0.5), l: pal.l };
        const spr = sprite(lf.painter, pal, lightPx, Math.floor(rnd() * variants));
        stamp(ctx, spr, cx(x), cx(y), rnd() * TAU);
      }
    } else {
      const m = style.module;
      // small ink core under every dark module so the module centre always reads dark
      ctx.fillStyle = m.ink;
      const core = cell * Math.max(m.inkScale || 0.5, attempt ? 0.78 : 0) * 0.5;
      for (let y = 0; y < count; y++) for (let x = 0; x < count; x++)
        if (dark(x, y) && !inFinder(x, y, count)) { ctx.beginPath(); ctx.arc(cx(x), cx(y), core, 0, TAU); ctx.fill(); }
      for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
        if (!dark(x, y) || inFinder(x, y, count)) continue;
        const scale = sizeMin + rnd() * (sizeMax - sizeMin);
        const spr = sprite(pick(rnd, painters), tone(pick(rnd, m.palettes)), sprPx, Math.floor(rnd() * variants));
        ctx.save(); ctx.translate(cx(x), cx(y)); ctx.rotate(attempt >= 2 ? 0 : rnd() * TAU);
        const s = (scale / sizeMax); ctx.scale(s, s);
        ctx.drawImage(spr, -spr.width / 2, -spr.height / 2); ctx.restore();
      }
      // finder patterns: solid ink frame + ring of flowers + hero flower
      finderOrigins(count).forEach(([fx, fy], i) => {
        const L = q0 + fx * cell, T = q0 + fy * cell;
        ctx.fillStyle = m.ink;
        ctx.beginPath(); ctx.roundRect(L, T, cell * 7, cell * 7, cell * 0.45);
        ctx.roundRect(L + cell, T + cell, cell * 5, cell * 5, cell * 0.2); ctx.fill("evenodd");
        ctx.beginPath(); ctx.roundRect(L + cell * 2, T + cell * 2, cell * 3, cell * 3, cell * 0.35); ctx.fill();
        for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
          const ring = x === 0 || y === 0 || x === 6 || y === 6;
          const centre = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          if (!ring && !centre) continue;
          const spr = sprite(pick(rnd, painters), finderTone(pick(rnd, m.palettes)), sprPx, Math.floor(rnd() * variants));
          stamp(ctx, spr, cx(fx + x), cx(fy + y), rnd() * TAU);
        }
        const hero = style.heroes ? style.heroes[i % style.heroes.length] : style.hero;
        drawDirect(ctx, hero.painter, finderTone(hero.palette), cx(fx + 3), cx(fy + 3), cell * 1.5, rnd, { hero: true, ruffle: true });
      });
    }
    return { cell, origin, grid, q0, count };
  }

  function decorate(canvas, style, geo, text) {
    const d = style.decor; if (!d) return;
    const ctx = canvas.getContext("2d"), W = canvas.width, m = geo.origin;
    if (m < 12) return;
    const rnd = makeRandom(text + "|decor|" + style.id);
    const sides = [].concat(d.side), pals = [].concat(d.sidePalette);
    ctx.save();
    for (const left of [true, false]) {
      const x = left ? m * 0.5 : W - m * 0.5;
      // big flowers at the side, kept inside the outer margin (never on the quiet zone)
      const ys = left ? [0.3, 0.72] : [0.24, 0.62];
      ys.forEach((fy, k) => {
        const r = m * 0.42, idx = Math.floor(rnd() * sides.length);
        const painter = sides[idx], pal = pals[idx % pals.length];
        if (d.leaves) {
          ctx.save(); ctx.translate(x, W * fy + r * 0.7); ctx.rotate(left ? -0.9 : 0.9 + Math.PI);
          PAINT.leaf(ctx, r * 0.8, rnd, { d: "#2f6a2b", m: "#6aa84f" }); ctx.restore();
        }
        if (painter === "tulipSide") {
          ctx.save(); ctx.translate(x, W * fy - r); ctx.rotate(left ? -0.12 : 0.12);
          PAINT.tulipSide(ctx, r * 0.75, rnd, pal); ctx.restore();
        } else {
          drawDirect(ctx, painter, pal, x, W * fy, r, rnd, { hero: true, ruffle: true });
        }
      });
      // loose petals
      for (let i = 0; i < 3; i++) {
        const pal = pick(rnd, d.petals);
        ctx.save(); ctx.translate(x + (rnd() - 0.5) * m * 0.4, W * (0.1 + rnd() * 0.8)); ctx.rotate(rnd() * TAU);
        PAINT.loosePetal(ctx, m * 0.09, rnd, { m: pal.m, l: pal.l }); ctx.restore();
      }
    }
    ctx.restore();
  }

  /* ---------- verification ----------
   * Primary: ZXing (zxing-wasm) – the same decoder family most phone scanners use.
   * Fallbacks: the browser BarcodeDetector, then jsQR. jsQR alone is too strict for
   * dot/flower modules and rejects codes that phones read fine, so it is last. */
  function scaled(canvas, size, blur) {
    const c = document.createElement("canvas"); c.width = c.height = size;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, size, size);
    if (blur) ctx.filter = "blur(" + blur + "px)";
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, size, size);
    return c;
  }
  // the scanner library is only downloaded the first time a design is checked
  let zxingPromise = null;
  function loadZXing() {
    if (global.ZXingWASM) return Promise.resolve();
    if (!zxingPromise) zxingPromise = new Promise(ok => {
      const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/zxing-wasm@2.2.4/dist/iife/reader/index.js";
      sc.onload = sc.onerror = () => ok(); document.head.appendChild(sc);
    });
    return zxingPromise;
  }
  async function decodeOne(c, text, hard) {
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, c.width, c.height);
    await loadZXing();
    if (global.ZXingWASM && global.ZXingWASM.readBarcodes) {
      try {
        const res = await global.ZXingWASM.readBarcodes(img, { formats: ["QRCode"], tryHarder: !!hard, maxNumberOfSymbols: 1 });
        return { ok: res.some(r => r.text === text), method: "ZXing" };
      } catch (e) { /* wasm unavailable – fall through */ }
    }
    if ("BarcodeDetector" in global) {
      try {
        const det = new global.BarcodeDetector({ formats: ["qr_code"] });
        const res = await det.detect(c);
        return { ok: res.some(r => r.rawValue === text), method: "BarcodeDetector" };
      } catch (e) { /* fall through */ }
    }
    if (typeof jsQR === "function") {
      const r = jsQR(img.data, img.width, img.height);
      return { ok: !!r && r.data === text, method: "jsQR" };
    }
    return { ok: false, method: "none" };
  }
  async function verify(canvas, text) {
    // fast on phones: two camera-sized reads in quick mode; only a failed read is retried in thorough mode
    // needs 2 good reads out of these camera-sized copies; stops as soon as the answer is known
    const checks = [600, 700, 480, 440];
    let method = "none", passed = 0, failed = 0;
    for (const size of checks) {
      const img = scaled(canvas, size, 0);
      let r = await decodeOne(img, text, false);
      if (!r.ok) r = await decodeOne(img, text, true);
      method = r.method; if (r.ok) passed++; else failed++;
      if (passed >= 2) return { ok: true, method };
      if (failed >= 3) break;
    }
    return { ok: false, method };
  }


  /* ---------- photo styles: real flower pictures per dark module ----------
   * Like a living plant wall: each dark module gets a flower photo; all-dark 2x2 / 3x3
   * blocks get one bigger flower; finder centres get a large flower. Everything is
   * clipped to the dark-module squares, so light modules stay clean and the code scans. */
  const PHOTO_STYLES = [
    { id: "red-roses", swatch: "#c1121f", name: "Red Roses", kind: "photo", folder: "/flowers/red-roses/", count: 9, leaves: 6,
      bg: "#ffffff", base: "#1b3513", shadow: "rgba(30,10,5,.32)" },
    { id: "pink-roses", swatch: "#d6247a", name: "Pink Roses", kind: "photo", folder: "/flowers/pink-roses/", count: 9, leaves: 6,
      bg: "#ffffff", base: "#1b3513", shadow: "rgba(40,0,20,.32)" },
    { id: "yellow-sunflowers", swatch: "radial-gradient(circle,#4a2a0a 35%,#f5b700 37%)", name: "Yellow Sunflowers", kind: "photo", folder: "/flowers/yellow-sunflowers/", count: 9, leaves: 6,
      bg: "#ffffff", base: "#1b3513", shadow: "rgba(40,25,0,.32)", flowerScale: 1.5, tone: "brightness(0.6) saturate(1.5)", pop: [0.3, 0.15, 0] },
    { id: "purple-orchids", swatch: "#7b1fa2", name: "Purple Orchids", kind: "photo", folder: "/flowers/purple-orchids/", count: 9, leaves: 6,
      bg: "#ffffff", base: "#1a2a12", shadow: "rgba(30,0,40,.4)", tone: "brightness(0.64) saturate(1.3)" },
    { id: "peach-peonies", swatch: "#f0645a", name: "Peach Peonies", kind: "photo", folder: "/flowers/peach-peonies/", count: 9, leaves: 6,
      bg: "#ffffff", base: "#1b3513", shadow: "rgba(60,15,5,.32)", tone: "saturate(1.35) brightness(0.9)" },
    { id: "white-jasmine", swatch: "linear-gradient(135deg,#ffffff 50%,#1f4d24 50%)", name: "White Jasmine", kind: "photo", folder: "/flowers/white-jasmine/", count: 9, leaves: 6,
      bg: "#ffffff", base: "#0f2410", shadow: "rgba(0,20,0,.32)", lightFlowers: true, leafDensity: 2, leafTone: "brightness(1.15) saturate(1.2)" },
    { id: "blue-hydrangeas", swatch: "#1e4fd0", name: "Blue Hydrangeas", kind: "photo", folder: "/flowers/blue-hydrangeas/", count: 9, leaves: 6,
      bg: "#ffffff", base: "#1b3513", shadow: "rgba(0,10,40,.32)" },
    { id: "orange-tulips", swatch: "#ff6a13", name: "Orange Tulips", kind: "photo", folder: "/flowers/orange-tulips/", count: 9, leaves: 6,
      bg: "#ffffff", base: "#1b3513", shadow: "rgba(60,20,0,.32)", tone: "saturate(1.3) brightness(0.76)" },
    { id: "rainbow-bouquet", swatch: "conic-gradient(#e53935,#ff9800,#d81b60,#8e24aa,#1e88e5,#e53935)", name: "Mixed Rainbow Bouquet", kind: "photo", folder: "/flowers/rainbow-bouquet/", count: 11, leaves: 8,
      bg: "#ffffff", base: "#1b3513", shadow: "rgba(20,0,30,.32)", tone: "saturate(1.35) brightness(0.8)" },
    // white flowers cannot be the "dark" ink: dark leaves draw the code, white roses fill the light squares
    { id: "white-roses", swatch: "linear-gradient(135deg,#fffaf0 50%,#1f4d24 50%)", name: "White Roses", kind: "photo", folder: "/flowers/white-roses/", count: 10, leaves: 5,
      bg: "#ffffff", base: "#0f2410", shadow: "rgba(0,20,0,.32)", lightFlowers: true, leafDensity: 2, leafTone: "brightness(1.15) saturate(1.2)" }
  ];
  const imageCache = new Map();
  // apply a colour filter once per sprite instead of on every draw
  function tinted(im, filter) {
    if (!filter) return im;
    const c = document.createElement("canvas"); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height;
    const x = c.getContext("2d"); x.filter = filter; x.drawImage(im, 0, 0); return c;
  }
  function loadSprites(style) {
    if (!imageCache.has(style.id)) {
      const one = name => new Promise((ok, bad) => {
        const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error("Missing flower image " + name));
        im.src = style.folder + name + ".webp";
      });
      const names = n => Array.from({ length: n || 0 }, (_, i) => i + 1);
      // manifest.json (written by tools/cut_sheet.py) says how many flowers / leaves the folder has
      imageCache.set(style.id, fetch(style.folder + "manifest.json").then(r => r.ok ? r.json() : { flowers: style.count, leaves: style.leaves })
        .catch(() => ({ flowers: style.count, leaves: style.leaves }))
        .then(m => Promise.all([
          Promise.all(names(m.flowers).map(i => one(String(i)))),
          Promise.all(names(m.leaves).map(i => one("leaf" + i)))
        ])).then(([flowers, leaves]) => ({
          flowers: flowers.map(im => tinted(im, style.tone)),
          leaves: leaves.map(im => tinted(im, style.leafTone))
        })));
    }
    return imageCache.get(style.id);
  }

  function paintPhoto(canvas, text, style, sprites, attempt) {
    const imgs = sprites.flowers, leaves = sprites.leaves, fsc = style.flowerScale || 1;
    // level M keeps the module count low (bigger flowers); clipping keeps every module exact
    const qr = qrcode(0, attempt >= 2 ? "Q" : "M"); qr.addData(text); qr.make();
    const quiet = 3, count = qr.getModuleCount(), total = count + quiet * 2;
    const W = canvas.width, ctx = canvas.getContext("2d", { willReadFrequently: true });
    const cell = W / total, q0 = quiet * cell;
    const rnd = makeRandom(text + "|" + style.id + "|" + attempt);
    const dark = (x, y) => x >= 0 && y >= 0 && x < count && y < count && qr.isDark(y, x);
    const X = v => q0 + v * cell;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = style.bg; ctx.fillRect(0, 0, W, W);

    // dark-module region (tiny overlap hides seams between neighbouring squares)
    const region = new Path2D(), e = 0.6;
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++)
      if (dark(x, y)) region.rect(X(x) - e, X(y) - e, cell + 2 * e, cell + 2 * e);

    // soft drop shadow + deep base colour so gaps between flowers still read dark
    ctx.save();
    ctx.shadowColor = style.shadow; ctx.shadowBlur = cell * 0.55; ctx.shadowOffsetY = cell * 0.18;
    ctx.fillStyle = style.base; ctx.fill(region);
    ctx.restore();

    ctx.save(); ctx.clip(region);
    const put = (cxp, cyp, size, set, natural) => {
      const list = set || imgs, im = list[Math.floor(rnd() * list.length)];
      if (!set && !natural) size *= fsc;
      ctx.save(); ctx.translate(cxp, cyp); ctx.rotate(rnd() * TAU);
      // brighter, livelier colours (leaves lifted to a fresh green)
      // colours are pre-applied to the sprites (see tinted)
      const s = size * (0.94 + rnd() * 0.12);
      ctx.drawImage(im, -s / 2, -s / 2, s, s); ctx.restore();
    };
    const used = Array.from({ length: count }, () => new Uint8Array(count));
    const fos = finderOrigins(count);
    fos.forEach(([fx, fy]) => { for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) used[fy + y][fx + x] = 1; });
    // alignment / finder-like areas are left as normal cells
    // with a leaf bed the flowers stay a bit smaller so green shows between them
    const spill = (leaves.length ? [1.04, 1.0, 0.96] : [1.32, 1.2, 1.08])[attempt] || 1;
    const blocks = { 1: [], 2: [], 3: [] };
    const order = [];
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) if (dark(x, y) && !used[y][x]) order.push([x, y]);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    // a big flower may cover a block that is mostly dark; the clip shows it only through dark squares
    const free = (x, y, n) => {
      let d = 0;
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
        if (x + a >= count || y + b >= count || used[y + b][x + a]) return false;
        if (dark(x + a, y + b)) d++;
      }
      return d >= (n === 3 ? 7 : 3) && dark(x + (n >> 1), y + (n >> 1));
    };
    const take = (x, y, n) => { for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) if (dark(x + a, y + b)) used[y + b][x + a] = 1; blocks[n].push([x, y]); };
    const merge = attempt < 2;
    // leaf bed under the flowers (visible in the gaps, like a real rose bush)
    if (leaves.length)
      for (let y = 0; y < count; y++) for (let x = 0; x < count; x++)
        for (let k = 0; k < (style.leafDensity || 1); k++) if (dark(x, y) && rnd() < 0.75) put(X(x + 0.2 + rnd() * 0.6), X(y + 0.2 + rnd() * 0.6), cell * 1.7, leaves);
    const lightMode = !!style.lightFlowers;
    for (const [x, y] of lightMode ? [] : order) {
      if (used[y][x]) continue;
      if (merge && rnd() < 0.7 && free(x, y, 3)) take(x, y, 3);
      else if (merge && rnd() < 0.7 && free(x, y, 2)) take(x, y, 2);
      else take(x, y, 1);
    }
    [1, 2, 3].forEach(n => blocks[n].forEach(([x, y]) => put(X(x + n / 2), X(y + n / 2), cell * n * spill)));
    const popCells = [];
    // only flowers surrounded mostly by dark squares rise out, so the spill never greys a light square
    const darkAround = (x, y, n) => {
      let d = 0, t = 0;
      for (let b = -1; b <= n; b++) for (let a = -1; a <= n; a++) {
        if (a >= 0 && a < n && b >= 0 && b < n) continue;
        t++; if (dark(x + a, y + b)) d++;
      }
      return d / t;
    };
    [1, 2].forEach(n => blocks[n].forEach(b => { if (darkAround(b[0], b[1], n) >= 0.6 && rnd() < 0.85) popCells.push([b[0], b[1], n]); }));
    // finders: ring of flowers + one large flower over the centre
    if (!lightMode) fos.forEach(([fx, fy]) => {
      for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++)
        if (x === 0 || y === 0 || x === 6 || y === 6) put(X(fx + x + 0.5), X(fy + y + 0.5), cell * spill * 1.05);
      put(X(fx + 3.5), X(fy + 3.5), cell * 3 * Math.min(spill, 1.25));
    });
    ctx.restore();

    // 3D layer: some flowers rise out of the code, spilling a little past their squares
    const pop = lightMode ? 0 : (style.pop || [0.4, 0.22, 0])[attempt] || 0;
    if (pop) {
      ctx.save();
      ctx.shadowColor = style.shadow; ctx.shadowBlur = cell * 0.4; ctx.shadowOffsetY = cell * 0.18;
      if (leaves.length) popCells.forEach(([x, y, n]) => {
        if (rnd() < 0.35) { const a = rnd() * TAU, d = cell * n * 0.38;
          put(X(x + n / 2) + Math.cos(a) * d, X(y + n / 2) + Math.sin(a) * d, cell * (0.75 + pop), leaves); }
      });
      popCells.forEach(([x, y, n]) => put(X(x + n / 2), X(y + n / 2), cell * n * (1 + pop), null, true));
      fos.forEach(([fx, fy]) => {
        for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
          const ring = x === 0 || y === 0 || x === 6 || y === 6;
          if (ring && (x + y) % 2 === 0 && rnd() < 0.8) put(X(fx + x + 0.5), X(fy + y + 0.5), cell * (1 + Math.min(pop, 0.15)), null, true);
        }
        put(X(fx + 3.5), X(fy + 3.5), cell * 3 * (1 + Math.min(pop, 0.2) * 0.5), null, true);
      });
      ctx.restore();
    }

    // light mode (white flowers): the leaves form the code, white flowers fill the light squares
    if (lightMode) {
      const lightAt = (x, y) => x >= -quiet && y >= -quiet && x < count + quiet && y < count + quiet && !dark(x, y);
      const lreg = new Path2D();
      for (let y = -quiet; y < count + quiet; y++) for (let x = -quiet; x < count + quiet; x++)
        if (lightAt(x, y)) lreg.rect(X(x) - e, X(y) - e, cell + 2 * e, cell + 2 * e);
      ctx.save();
      // white flowers are not clipped: they rise out over the leaf edges (3D), module centres stay green
      ctx.shadowColor = "rgba(20,40,10,.45)"; ctx.shadowBlur = cell * 0.4; ctx.shadowOffsetY = cell * 0.16;
      const lused = new Set(), key = (x, y) => x + "," + y;
      const lsz = [1.38, 1.22, 1.05][attempt] || 1.05;
      for (let y = -quiet; y < count + quiet; y++) for (let x = -quiet; x < count + quiet; x++) {
        if (!lightAt(x, y) || lused.has(key(x, y))) continue;
        const big = attempt < 2 && rnd() < 0.5 && lightAt(x + 1, y) && lightAt(x, y + 1) && lightAt(x + 1, y + 1)
          && !lused.has(key(x + 1, y)) && !lused.has(key(x, y + 1)) && !lused.has(key(x + 1, y + 1));
        const n = big ? 2 : 1;
        for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) lused.add(key(x + a, y + b));
        const im = imgs[Math.floor(rnd() * imgs.length)], sz = cell * n * lsz * (0.94 + rnd() * 0.12);
        ctx.save(); ctx.translate(X(x + n / 2), X(y + n / 2)); ctx.rotate(rnd() * TAU);
        ctx.drawImage(im, -sz / 2, -sz / 2, sz, sz); ctx.restore();
      }
      ctx.restore();
    }
    return { cell, count };
  }

  async function renderPhoto(canvas, text, style, opts) {
    let imgs;
    try { imgs = await loadSprites(style); } catch (e) { return { success: false, error: e.message }; }
    let method = "none";
    for (let attempt = 0; attempt < 3; attempt++) {
      paintPhoto(canvas, text, style, imgs, attempt);
      if (opts.skipValidation) return { success: true, attempt, unverified: true };
      const v = await verify(canvas, text); method = v.method;
      if (v.ok) return { success: true, attempt, method, decoded: text };
    }
    return { success: false, attempt: 2, method, error: "Could not verify this design." };
  }

  /* ---------- Art styles: the painting itself is the QR code ----------
     The whole painting stays visible. Each module only forces a small rounded dot in its centre
     (where scanners sample): a darkened piece of the painting for dark modules, a cream-washed
     piece for light modules. Finder eyes are cut from the darkened painting so they belong to it. */
  const DARK = "brightness(.28) saturate(1.6)";
  const ART_STYLES = [
    { id: "art-vangogh", group: "Art", swatch: "radial-gradient(circle at 65% 35%,#ffd84a 0 22%,#1d3f9e 40%)", name: "Starry Night", src: "/art/vangogh.webp" },
    { id: "art-monet", group: "Art", swatch: "radial-gradient(circle at 40% 45%,#f2a7c8 0 20%,#2f6f6a 45%,#203f8a)", name: "Water Lilies", src: "/art/monet.webp" },
    { id: "art-ukiyoe", group: "Art", swatch: "linear-gradient(135deg,#f1e2c0 0 40%,#1f3c6e 40%)", name: "Great Wave", src: "/art/ukiyoe.webp" },
    { id: "art-klimt", group: "Art", swatch: "radial-gradient(circle,#e6b04a 0 35%,#1c140a 60%)", name: "Golden Klimt", src: "/art/klimt.webp" },
    { id: "art-egyptian", group: "Art", swatch: "linear-gradient(135deg,#d9a632 0 50%,#1e8f86 50%)", name: "Ancient Egypt", src: "/art/egyptian.webp" },
    { id: "art-medieval", group: "Art", swatch: "radial-gradient(circle,#e7b54a 0 30%,#7a1712 60%)", name: "Illuminated Gold", src: "/art/medieval.webp" },
    { id: "art-islamic", group: "Art", swatch: "radial-gradient(circle,#e8c04a 0 25%,#13245e 55%)", name: "Islamic Arabesque", src: "/art/islamic.webp" },
    { id: "art-delft", group: "Art", swatch: "radial-gradient(circle,#2747b8 0 35%,#f4f6fb 60%)", name: "Delft Blue", src: "/art/delft.webp",
      dark: "sepia(1) hue-rotate(185deg) saturate(6) brightness(.3)", finDark: "sepia(1) hue-rotate(185deg) saturate(6) brightness(.36)" },
  ].map(s => Object.assign({ kind: "art" }, s));

  const artCache = new Map();
  function loadArt(style) {
    if (!artCache.has(style.id)) {
      artCache.set(style.id, new Promise((ok, bad) => {
        const im = new Image(); im.decoding = "async";
        im.onload = () => ok(im); im.onerror = () => { artCache.delete(style.id); bad(new Error("Artwork failed to load.")); };
        im.src = style.src;
      }));
    }
    return artCache.get(style.id);
  }

  // attempt 0 shows the most painting; later attempts make the code bolder
  const ART_STEPS = [
    { dot: .42, wash: .65, fin: 0 },
    { dot: .5, wash: .74, fin: -.06 },
    { dot: .6, wash: .84, fin: -.1 },
  ];

  function paintArt(canvas, text, style, im, attempt) {
    const step = ART_STEPS[Math.min(attempt, ART_STEPS.length - 1)];
    const q = qrcode(0, "H"); q.addData(text); q.make();
    const n = q.getModuleCount(), qz = 2, S = canvas.width, cs = S / (n + qz * 2);
    const x = canvas.getContext("2d");
    const layer = (f, wash) => {
      const l = document.createElement("canvas"); l.width = l.height = S;
      const g = l.getContext("2d"); g.filter = f; g.drawImage(im, 0, 0, S, S); g.filter = "none";
      if (wash) { g.globalAlpha = wash; g.fillStyle = "#fff7e2"; g.fillRect(0, 0, S, S); }
      return l;
    };
    const finBright = 0.36 + step.fin;
    const dark = layer(style.dark || DARK, 0);
    const fdark = layer((style.finDark || "brightness(.36) saturate(1.6)").replace(/brightness\(([\d.]+)\)/, () => "brightness(" + finBright.toFixed(2) + ")"), 0);
    const light = layer("brightness(1.4) saturate(.8)", step.wash);

    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S);
    x.drawImage(im, 0, 0, S, S);
    const fin = (r, k) => (r < 7 && k < 7) || (r < 7 && k >= n - 7) || (r >= n - 7 && k < 7);
    const dp = new Path2D(), lp = new Path2D(), o = (1 - step.dot) / 2 * cs, w = step.dot * cs;
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) {
      if (fin(r, k)) continue;
      (q.isDark(r, k) ? dp : lp).roundRect((k + qz) * cs + o, (r + qz) * cs + o, w, w, w * .3);
    }
    const paintIn = (path, src, rule) => { x.save(); x.clip(path, rule); x.drawImage(src, 0, 0); x.restore(); };
    paintIn(lp, light); paintIn(dp, dark);
    const frame = new Path2D(); frame.rect(0, 0, S, S); frame.rect(qz * cs, qz * cs, n * cs, n * cs);
    paintIn(frame, light, "evenodd");
    for (const [r, k] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const px = (k + qz) * cs, py = (r + qz) * cs, W = 7 * cs;
      const bg = new Path2D(); bg.rect(px - cs, py - cs, W + 2 * cs, W + 2 * cs); paintIn(bg, light);
      const ring = new Path2D(); ring.roundRect(px, py, W, W, cs * 1.2); ring.roundRect(px + cs, py + cs, W - 2 * cs, W - 2 * cs, cs * .7);
      paintIn(ring, fdark, "evenodd");
      const eye = new Path2D(); eye.roundRect(px + 2 * cs, py + 2 * cs, 3 * cs, 3 * cs, cs * .8); paintIn(eye, fdark);
    }
    x.restore();
  }

  async function renderArt(canvas, text, style, opts) {
    let im;
    try { im = await loadArt(style); } catch (e) { return { success: false, error: e.message }; }
    let method = "none";
    for (let attempt = 0; attempt < ART_STEPS.length; attempt++) {
      paintArt(canvas, text, style, im, attempt);
      if (opts.skipValidation) return { success: true, attempt, unverified: true };
      const v = await verify(canvas, text); method = v.method;
      if (v.ok) return { success: true, attempt, method, decoded: text };
    }
    return { success: false, attempt: ART_STEPS.length - 1, method, error: "Could not verify this design." };
  }


  /* ---------- Neon gel styles: glossy liquid blobs on a dark background ----------
     Data modules are drawn as rounded shapes, blurred and thresholded so neighbours melt together,
     then shaded with a gradient, a bevel and a glow. Finder eyes are drawn crisp afterwards so the
     scanner always finds them. Later attempts merge less and make the shapes bolder. */
  const GEL_STYLES = [
    ["cyan", "Electric Cyan", 190, 100, 55], ["pink", "Neon Pink", 322, 100, 62], ["lime", "Lime Green", 85, 100, 50],
    ["orange", "Bright Orange", 26, 100, 54], ["violet", "Violet", 270, 100, 66], ["yellow", "Golden Yellow", 46, 100, 55],
    ["aqua", "Aqua Turquoise", 172, 100, 52], ["ice", "Ice White", 214, 45, 88], ["red", "Hot Red", 356, 100, 64], ["mint", "Mint Green", 140, 100, 56],
  ].map(([id, name, h, sa, li]) => ({ kind: "gel", id: "gel-" + id, group: "Neon", name, hue: h, sat: sa, light: li,
    swatch: "linear-gradient(135deg,hsl(" + h + "," + sa + "%," + Math.min(li + 14, 92) + "%),hsl(" + h + "," + sa + "%," + (li - 18) + "%))" }));

  const GEL_STEPS = [
    { size: .9, blur: .3, contrast: 8 },
    { size: .84, blur: .22, contrast: 10 },
    { size: .76, blur: .12, contrast: 14 },
  ];

  function paintGel(canvas, text, style, attempt) {
    const st = GEL_STEPS[Math.min(attempt, GEL_STEPS.length - 1)];
    const q = qrcode(0, "Q"); q.addData(text); q.make();
    const n = q.getModuleCount(), qz = 2, S = canvas.width, cs = S / (n + qz * 2);
    const mk = () => { const c = document.createElement("canvas"); c.width = c.height = S; return c; };
    const fin = (r, k) => (r < 7 && k < 7) || (r < 7 && k >= n - 7) || (r >= n - 7 && k < 7);
    const hsl = (l, a = 1) => "hsla(" + style.hue + "," + style.sat + "%," + l + "%," + a + ")";
    const L = style.light;
    // 1. blob mask
    const m = mk(), mg = m.getContext("2d");
    mg.fillStyle = "#000"; mg.fillRect(0, 0, S, S); mg.fillStyle = "#fff";
    const off = (1 - st.size) / 2 * cs;
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) {
      if (fin(r, k) || !q.isDark(r, k)) continue;
      mg.beginPath(); mg.roundRect((k + qz) * cs + off, (r + qz) * cs + off, st.size * cs, st.size * cs, st.size * cs * .5); mg.fill();
    }
    const goo = mk(), gg = goo.getContext("2d");
    gg.filter = "blur(" + (cs * st.blur) + "px) contrast(" + st.contrast + ")"; gg.drawImage(m, 0, 0); gg.filter = "none";
    const id = gg.getImageData(0, 0, S, S), d = id.data;
    for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = d[i + 1] = d[i + 2] = 255; }
    gg.putImageData(id, 0, 0);
    // 2. finder eyes, crisp, added to the same mask
    const eyes = mk(), eg = eyes.getContext("2d"); eg.fillStyle = "#fff";
    for (const [r, k] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const px = (k + qz) * cs, py = (r + qz) * cs;
      eg.beginPath(); eg.roundRect(px, py, 7 * cs, 7 * cs, cs * 1.4); eg.roundRect(px + cs, py + cs, 5 * cs, 5 * cs, cs * .9); eg.fill("evenodd");
      eg.beginPath(); eg.roundRect(px + 2 * cs, py + 2 * cs, 3 * cs, 3 * cs, cs * .8); eg.fill();
    }
    gg.drawImage(eyes, 0, 0);
    // 3. shading
    const x = canvas.getContext("2d");
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
    const bg = x.createRadialGradient(S / 2, S / 2, S * .1, S / 2, S / 2, S * .75);
    bg.addColorStop(0, hsl(style.light > 80 ? 14 : 9)); bg.addColorStop(1, hsl(style.light > 80 ? 6 : 3));
    x.fillStyle = bg; x.fillRect(0, 0, S, S);
    const paint = (fill) => { const t = mk(), a = t.getContext("2d"); a.drawImage(goo, 0, 0); a.globalCompositeOperation = "source-in"; a.fillStyle = fill; a.fillRect(0, 0, S, S); return t; };
    x.save(); x.filter = "blur(" + (cs * .22) + "px)"; x.globalAlpha = .55; x.drawImage(paint(hsl(L - 6)), 0, 0); x.restore();
    const gr = x.createLinearGradient(0, 0, S, S);
    gr.addColorStop(0, hsl(Math.min(L + 8, 96))); gr.addColorStop(.5, hsl(L)); gr.addColorStop(1, hsl(L - 12));
    x.drawImage(paint(gr), 0, 0);
    const edge = (dx, dy, fill, blur) => {
      const t = mk(), a = t.getContext("2d"); a.drawImage(goo, 0, 0);
      a.globalCompositeOperation = "destination-out"; a.drawImage(goo, dx, dy);
      a.globalCompositeOperation = "source-in"; a.fillStyle = fill; a.fillRect(0, 0, S, S);
      x.save(); x.filter = "blur(" + blur + "px)"; x.drawImage(t, 0, 0); x.restore();
    };
    edge(cs * .14, cs * .14, "rgba(255,255,255,.9)", cs * .04);
    edge(-cs * .12, -cs * .12, hsl(Math.max(L - 30, 8), .7), cs * .04);
    x.restore();
  }

  async function renderGel(canvas, text, style, opts) {
    let method = "none";
    for (let attempt = 0; attempt < GEL_STEPS.length; attempt++) {
      paintGel(canvas, text, style, attempt);
      if (opts.skipValidation) return { success: true, attempt, unverified: true };
      const v = await verify(canvas, text); method = v.method;
      if (v.ok) return { success: true, attempt, method, decoded: text };
    }
    return { success: false, attempt: GEL_STEPS.length - 1, method, error: "Could not verify this design." };
  }


  /* ---------- Food styles: two real food textures. Light food = background, dark food = the code ---------- */
  const TEXTURE_FOOD = [
    { id: "food-burger", name: "Burger", light: "/food/burger-light.webp", dark: "/food/burger-dark.webp", darkFilter: "brightness(.62) contrast(1.15)", sprites: "/food/burger/", spriteScale: 1.18,
      swatch: "linear-gradient(135deg,#f3c13a 0 50%,#6a2f1c 50%)" },
  ].map(s => Object.assign({ kind: "food", group: "Food" }, s));

  const foodCache = new Map();
  function loadImg(src) {
    if (!foodCache.has(src)) foodCache.set(src, new Promise((ok, bad) => {
      const im = new Image(); im.decoding = "async"; im.onload = () => ok(im);
      im.onerror = () => { foodCache.delete(src); bad(new Error("Image failed to load.")); }; im.src = src;
    }));
    return foodCache.get(src);
  }
  const FOOD_STEPS = [{ pad: 0, wash: .0, shade: .0 }, { pad: 0, wash: .25, shade: .12 }, { pad: 0, wash: .45, shade: .25 }];

  function foodRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const foodSpriteCache = new Map();
  function loadFoodSprites(style) {
    if (!style.sprites) return Promise.resolve([]);
    if (!foodSpriteCache.has(style.id)) foodSpriteCache.set(style.id, fetch(style.sprites + "manifest.json").then(r => r.json())
      .then(m => Promise.all(Array.from({ length: m.flowers }, (_, i) => loadImg(style.sprites + (i + 1) + ".webp")))));
    return foodSpriteCache.get(style.id);
  }

  function paintFood(canvas, text, style, imgs, attempt, sprites) {
    const st = FOOD_STEPS[Math.min(attempt, FOOD_STEPS.length - 1)];
    const q = qrcode(0, "Q"); q.addData(text); q.make();
    const n = q.getModuleCount(), qz = 2, S = canvas.width, cs = S / (n + qz * 2);
    const x = canvas.getContext("2d");
    const mk = () => { const c = document.createElement("canvas"); c.width = c.height = S; return c; };
    const lightL = mk(), lg = lightL.getContext("2d");
    lg.drawImage(imgs[0], 0, 0, S, S);
    if (st.wash) { lg.globalAlpha = st.wash; lg.fillStyle = "#fff4cf"; lg.fillRect(0, 0, S, S); }
    const darkL = mk(), dg = darkL.getContext("2d");
    dg.filter = style.darkFilter || "none"; dg.drawImage(imgs[1], 0, 0, S, S); dg.filter = "none";
    if (st.shade) { dg.globalAlpha = st.shade; dg.fillStyle = "#1a0a04"; dg.fillRect(0, 0, S, S); }
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S);
    x.drawImage(lightL, 0, 0);
    const fin = (r, k) => (r < 7 && k < 7) || (r < 7 && k >= n - 7) || (r >= n - 7 && k < 7);
    const path = new Path2D(), ov = cs * .04, rr = cs * .32;
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) {
      if (fin(r, k) || !q.isDark(r, k)) continue;
      path.roundRect((k + qz) * cs - ov, (r + qz) * cs - ov, cs + 2 * ov, cs + 2 * ov, rr);
    }
    for (const [r, k] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const px = (k + qz) * cs, py = (r + qz) * cs;
      path.roundRect(px, py, 7 * cs, 7 * cs, cs * 1.3); path.roundRect(px + cs, py + cs, 5 * cs, 5 * cs, cs * .8);
      path.roundRect(px + 2 * cs, py + 2 * cs, 3 * cs, 3 * cs, cs * .7);
    }
    // soft shadow gives the food some height
    x.save(); x.shadowColor = "rgba(40,15,0,.55)"; x.shadowBlur = cs * .35; x.shadowOffsetY = cs * .12; x.fillStyle = "#3a1608"; x.fill(path, "nonzero"); x.restore();
    x.save(); x.clip(path); x.drawImage(darkL, 0, 0); x.restore();
    // food pieces sitting on the dark modules
    if (sprites && sprites.length && attempt < 2) {
      const rnd = foodRng(n * 977 + text.length), sc = (style.spriteScale || 1.15) * (attempt ? .9 : 1);
      const piece = (cx, cy) => {
        const im = sprites[Math.floor(rnd() * sprites.length)], sz = cs * sc * (.92 + rnd() * .2), rot = rnd() * Math.PI * 2;
        x.save(); x.translate(cx, cy); x.rotate(rot); x.shadowColor = "rgba(30,10,0,.5)"; x.shadowBlur = cs * .25; x.shadowOffsetY = cs * .08;
        x.drawImage(im, -sz / 2, -sz / 2, sz, sz); x.restore();
      };
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) {
        if (!q.isDark(r, k)) continue;
        piece((k + qz + .5) * cs, (r + qz + .5) * cs);
      }
    }
    // ring/eye geometry uses evenodd inside the nonzero path, so redraw the finder holes in light food
    for (const [r, k] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const px = (k + qz) * cs, py = (r + qz) * cs;
      const hole = new Path2D(); hole.roundRect(px + cs, py + cs, 5 * cs, 5 * cs, cs * .8);
      const eye = new Path2D(); eye.roundRect(px + 2 * cs, py + 2 * cs, 3 * cs, 3 * cs, cs * .7);
      x.save(); x.clip(hole); x.drawImage(lightL, 0, 0); x.restore();
      x.save(); x.clip(eye); x.drawImage(darkL, 0, 0); x.restore();
    }
    x.restore();
  }

  async function renderFood(canvas, text, style, opts) {
    let imgs, sprites = [];
    try { imgs = await Promise.all([loadImg(style.light), loadImg(style.dark)]); sprites = await loadFoodSprites(style).catch(() => []); } catch (e) { return { success: false, error: e.message }; }
    let method = "none";
    for (let attempt = 0; attempt < FOOD_STEPS.length; attempt++) {
      paintFood(canvas, text, style, imgs, attempt, sprites);
      if (opts.skipValidation) return { success: true, attempt, unverified: true };
      const v = await verify(canvas, text); method = v.method;
      if (v.ok) return { success: true, attempt, method, decoded: text };
    }
    return { success: false, attempt: FOOD_STEPS.length - 1, method, error: "Could not verify this design." };
  }


  /* ---------- Food scenes: the whole picture is a recognisable food, and the dark food pieces ARE the code ----------
     Dark pieces (chocolate, nori, pepperoni...) sit on a light surface (cream, rice, cheese...) inside an object with
     visible sides (cake layers, cardboard box, crust). Always dark-on-light so every scanner can read it. */
  const sceneRng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const dotsOn = (c, X, Y, W, H, n, rnd, cols, r0, r1, a) => { c.save(); c.globalAlpha = a == null ? 1 : a; for (let i = 0; i < n; i++) { c.fillStyle = cols[Math.floor(rnd() * cols.length)]; c.beginPath(); c.arc(X + rnd() * W, Y + rnd() * H, r0 + rnd() * (r1 - r0), 0, 7); c.fill(); } c.restore(); };
  const lin = (c, x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  // a glossy rounded piece: base colours + highlight
  const piece = (c, x, y, cs, cols, rad, hi) => {
    const pad = cs * .03, X = x - pad, Y = y - pad, W = cs + 2 * pad;
    c.fillStyle = lin(c, X, Y, X + W, Y + W, [[0, cols[0]], [1, cols[1]]]);
    c.beginPath(); c.roundRect(X, Y, W, W, cs * rad); c.fill();
    if (hi) { c.fillStyle = "rgba(255,255,255," + hi + ")"; c.beginPath(); c.ellipse(x + cs * .32, y + cs * .28, cs * .17, cs * .09, -.5, 0, 7); c.fill(); }
  };
  const bands = (c, X, Y, W, H, cols) => { const h = H / cols.length; cols.forEach((col, i) => { c.fillStyle = col; c.fillRect(X, Y + i * h, W, h + 1); }); };
  const woodGrain = (c, X, Y, W, H, rnd, col) => { c.strokeStyle = col; c.lineWidth = Math.max(1, H * .04); for (let i = 0; i < 18; i++) { const y = Y + rnd() * H; c.beginPath(); c.moveTo(X, y); c.bezierCurveTo(X + W * .3, y + (rnd() - .5) * H * .4, X + W * .7, y + (rnd() - .5) * H * .4, X + W, y); c.stroke(); } };

  const SCENES = {
    cake: { name: "Chocolate Cake", swatch: "linear-gradient(#fbf1dc 0 45%,#4a2412 45%)", thick: 4.6, rad: 1.2,
      side(c, X, Y, W, H) { bands(c, X, Y, W, H, ["#4a2412", "#f3e4c8", "#4a2412", "#f3e4c8", "#4a2412"]); },
      top(c, X, Y, W, H) { c.fillStyle = lin(c, X, Y, X + W, Y + H, [[0, "#fffaf0"], [1, "#f6e8cf"]]); c.fillRect(X, Y, W, H); },
      unit(c, x, y, cs) { piece(c, x, y, cs, ["#5a2e18", "#2a1209"], .3, .35); } },
    tiramisu: { name: "Tiramisu", swatch: "linear-gradient(#f6e8c9 0 40%,#4b2a16 40% 55%,#d2a56a 55%)", thick: 4, rad: .6,
      side(c, X, Y, W, H) { bands(c, X, Y, W, H, ["#f4e6c6", "#d6aa6c", "#f4e6c6", "#d6aa6c", "#f4e6c6"]); },
      top(c, X, Y, W, H) { c.fillStyle = "#f7ebcf"; c.fillRect(X, Y, W, H); },
      unit(c, x, y, cs, r) { piece(c, x, y, cs, ["#54301a", "#35190b"], .2, 0); dotsOn(c, x, y, cs, cs, 5, r, ["#6b4023", "#2a1409"], cs * .03, cs * .07, .8); } },
    sushi: { name: "Sushi", swatch: "linear-gradient(#fbfaf3 0 50%,#151f1a 50%)", thick: 2.6, plate: false, rad: 1, sprites: "/food/sushi/", tone: "brightness(.5) contrast(1.15) saturate(1.15)", ec: "M",
      side(c, X, Y, W, H, rnd) { c.fillStyle = "#b98a55"; c.fillRect(X, Y, W, H); woodGrain(c, X, Y, W, H, rnd, "rgba(90,55,25,.35)"); },
      top(c, X, Y, W, H, rnd, cs) { c.fillStyle = "#fbfaf4"; c.fillRect(X, Y, W, H); c.strokeStyle = "rgba(120,110,90,.22)"; c.lineWidth = Math.max(1, cs * .025);
        const gw = cs * .34, gh = cs * .17, cnt = Math.floor(W * H / (gw * gh) * .55);
        for (let i = 0; i < cnt; i++) { c.save(); c.translate(X + rnd() * W, Y + rnd() * H); c.rotate(rnd() * 3.14); c.fillStyle = rnd() > .5 ? "#ffffff" : "#f6f3e8"; c.beginPath(); c.ellipse(0, 0, gw / 2, gh / 2, 0, 0, 7); c.fill(); c.stroke(); c.restore(); } },
      unit(c, x, y, cs, r, rr, kk, sp) { if (sp && sp.length) { const im = sp[Math.floor(r() * sp.length)], k = 1.12, h = cs * k * im.height / im.width; c.drawImage(im, x + cs / 2 - cs * k / 2, y + cs / 2 - h / 2, cs * k, h); } else piece(c, x, y, cs, ["#1d2b23", "#0c130f"], .22, .12); } },
    donuts: { name: "Donuts", swatch: "radial-gradient(circle at 35% 40%,#f6a9c1 0 22%,#3a1a0c 24% 50%,#f6a9c1 52%)", thick: 3, plate: false, rad: .5, cell: true,
      side(c, X, Y, W, H) { bands(c, X, Y, W, H, ["#d9b98a", "#c9a574"]); },
      top(c, X, Y, W, H) { c.fillStyle = "#ecd7b2"; c.fillRect(X, Y, W, H); },
      cell(c, x, y, cs, r) { const cx = x + cs / 2, cy = y + cs / 2, col = r() > .4 ? ["#f7a8c3", "#e98aab"] : ["#fff4e8", "#f1dcc4"];
        c.fillStyle = lin(c, x, y, x + cs, y + cs, [[0, col[0]], [1, col[1]]]); c.beginPath(); c.roundRect(x - cs * .03, y - cs * .03, cs * 1.06, cs * 1.06, cs * .4); c.fill();
        c.fillStyle = "#e6d0ad"; c.beginPath(); c.arc(cx, cy, cs * .11, 0, 7); c.fill();
        for (let i = 0; i < 5; i++) { c.save(); c.translate(x + cs * (.18 + r() * .64), y + cs * (.18 + r() * .64)); c.rotate(r() * 6); c.fillStyle = ["#59a9e8", "#ffd23f", "#6cc24a", "#fff"][i % 4]; c.fillRect(-cs * .06, -cs * .015, cs * .12, cs * .03); c.restore(); } },
      unit(c, x, y, cs, r) { const cx = x + cs / 2, cy = y + cs / 2;
        c.fillStyle = lin(c, x, y, x + cs, y + cs, [[0, "#4a2512"], [1, "#24100a"]]); c.beginPath(); c.roundRect(x - cs * .03, y - cs * .03, cs * 1.06, cs * 1.06, cs * .4); c.fill();
        c.fillStyle = "#12080a"; c.beginPath(); c.arc(cx, cy, cs * .1, 0, 7); c.fill();
        c.fillStyle = "rgba(255,255,255,.22)"; c.beginPath(); c.ellipse(cx - cs * .15, cy - cs * .2, cs * .14, cs * .06, -.5, 0, 7); c.fill();
        for (let i = 0; i < 3; i++) { c.save(); c.translate(x + cs * (.2 + r() * .6), y + cs * (.2 + r() * .6)); c.rotate(r() * 6); c.fillStyle = ["#f6a9c1", "#ffd23f", "#8fd0ff"][i]; c.fillRect(-cs * .05, -cs * .014, cs * .1, cs * .028); c.restore(); } } },
    waffle: { name: "Waffle", swatch: "linear-gradient(#f2c571 0 55%,#2b1409 55%)", thick: 3.2, rad: 1,
      side(c, X, Y, W, H) { bands(c, X, Y, W, H, ["#c98f3e", "#b57a2c", "#c98f3e"]); },
      top(c, X, Y, W, H, rnd, cs) { c.fillStyle = "#f3c97a"; c.fillRect(X, Y, W, H); const st = cs * 1.4;
        c.strokeStyle = "rgba(160,95,25,.38)"; c.lineWidth = cs * .14; for (let u = 0; u <= W; u += st) { c.beginPath(); c.moveTo(X + u, Y); c.lineTo(X + u, Y + H); c.stroke(); } for (let v = 0; v <= H; v += st) { c.beginPath(); c.moveTo(X, Y + v); c.lineTo(X + W, Y + v); c.stroke(); }
        c.strokeStyle = "rgba(255,235,180,.5)"; c.lineWidth = cs * .05; for (let u = cs * .1; u <= W; u += st) { c.beginPath(); c.moveTo(X + u, Y); c.lineTo(X + u, Y + H); c.stroke(); } },
      unit(c, x, y, cs) { piece(c, x, y, cs, ["#3a1c0d", "#1d0d06"], .3, .4); } },
    kunafa: { name: "Kunafa", swatch: "linear-gradient(#f4c561 0 55%,#355f22 55%)", thick: 3, rad: .8,
      side(c, X, Y, W, H, rnd) { c.fillStyle = "#c78a2c"; c.fillRect(X, Y, W, H); c.strokeStyle = "rgba(90,50,10,.35)"; c.lineWidth = H * .03; for (let i = 0; i < 40; i++) { const xx = X + rnd() * W; c.beginPath(); c.moveTo(xx, Y); c.lineTo(xx + (rnd() - .5) * 8, Y + H); c.stroke(); } },
      top(c, X, Y, W, H, rnd, cs) { c.fillStyle = "#f5c969"; c.fillRect(X, Y, W, H); c.lineCap = "round"; const cols = ["#f9d98a", "#efb94b", "#fbe3a2", "#e6a93a"];
        for (let i = 0; i < 2200; i++) { c.strokeStyle = cols[i % 4]; c.lineWidth = cs * .09; const x0 = X + rnd() * W, y0 = Y + rnd() * H, a = rnd() * 6.28, L = cs * (.6 + rnd() * .8);
          c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + Math.cos(a) * L * .5 + (rnd() - .5) * cs * .4, y0 + Math.sin(a) * L * .5, x0 + Math.cos(a) * L, y0 + Math.sin(a) * L); c.stroke(); } },
      unit(c, x, y, cs, r) { piece(c, x, y, cs, ["#3c6a26", "#244517"], .25, 0); dotsOn(c, x, y, cs, cs, 6, r, ["#5f8f33", "#2c5018", "#86b04a"], cs * .04, cs * .09, .7); } },
    pizza: { name: "Pizza", swatch: "radial-gradient(circle,#8e2318 0 28%,#f9e7b0 30%)", thick: 2, plate: false, rad: 1, rim: .9, rimColor: "#d49a4a",
      side(c, X, Y, W, H, rnd) { c.fillStyle = "#c98a3c"; c.fillRect(X, Y, W, H); dotsOn(c, X, Y, W, H, 120, rnd, ["#e8b46a", "#a86a28"], H * .03, H * .08, .5); },
      top(c, X, Y, W, H, rnd, cs) { c.fillStyle = "#f9e8b4"; c.fillRect(X, Y, W, H); dotsOn(c, X, Y, W, H, 260, rnd, ["#f3cf82", "#fff3cf", "#efbf6a"], cs * .15, cs * .5, .35); },
      unit(c, x, y, cs, r) { if (r() < .18) { piece(c, x, y, cs, ["#222", "#080808"], .36, .2); c.fillStyle = "#3a3a3a"; c.beginPath(); c.arc(x + cs / 2, y + cs / 2, cs * .09, 0, 7); c.fill(); }
        else { piece(c, x, y, cs, ["#a52a1c", "#6f160c"], .3, .18); dotsOn(c, x, y, cs, cs, 4, r, ["#c9482a", "#5a0f08"], cs * .04, cs * .08, .7); } } },
    cookie: { name: "Choc Chip Cookie", swatch: "linear-gradient(#efd2a0 0 55%,#2d170c 55%)", thick: 2.6, rad: 2.6,
      side(c, X, Y, W, H, rnd) { c.fillStyle = "#c58a4a"; c.fillRect(X, Y, W, H); dotsOn(c, X, Y, W, H, 120, rnd, ["#a76d33", "#dba76a"], H * .03, H * .08, .6); },
      top(c, X, Y, W, H, rnd, cs) { c.fillStyle = "#f0d3a2"; c.fillRect(X, Y, W, H); dotsOn(c, X, Y, W, H, 1400, rnd, ["#e2bb82", "#f8e1b8", "#d9ad72"], cs * .03, cs * .1, .6); },
      unit(c, x, y, cs, r) { piece(c, x, y, cs, ["#3b1f10", "#1c0d06"], .3, .25); } },
    pancakes: { name: "Pancakes", swatch: "linear-gradient(#f6dfa8 0 50%,#7a3a0c 50%)", thick: 5, rad: 2.2,
      side(c, X, Y, W, H) { const h = H / 3; for (let i = 0; i < 3; i++) { c.fillStyle = lin(c, X, Y + i * h, X, Y + (i + 1) * h, [[0, "#d9a557"], [.3, "#f0cb82"], [1, "#d29a4c"]]); c.fillRect(X, Y + i * h, W, h + 1); c.fillStyle = "rgba(110,60,15,.45)"; c.fillRect(X, Y + (i + 1) * h - H * .02, W, H * .03); } },
      top(c, X, Y, W, H, rnd, cs) { c.fillStyle = "#f7e1ad"; c.fillRect(X, Y, W, H); dotsOn(c, X, Y, W, H, 90, rnd, ["#e9c27f", "#fbeac2"], cs * .2, cs * .7, .35); },
      unit(c, x, y, cs) { piece(c, x, y, cs, ["#8a4310", "#4d2206"], .32, .5); } },
    cheesecake: { name: "Berry Cheesecake", swatch: "linear-gradient(#fdf2d9 0 50%,#8a0f1c 50%)", thick: 4.2, rad: .9,
      side(c, X, Y, W, H) { c.fillStyle = "#fbecd0"; c.fillRect(X, Y, W, H); c.fillStyle = "#a9733f"; c.fillRect(X, Y + H * .68, W, H * .32); c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(X, Y, W, H * .08); },
      top(c, X, Y, W, H) { c.fillStyle = lin(c, X, Y, X + W, Y + H, [[0, "#fff6e0"], [1, "#fbeccd"]]); c.fillRect(X, Y, W, H); },
      unit(c, x, y, cs) { piece(c, x, y, cs, ["#9c1424", "#5e0a14"], .3, .45); } },
  };

  // new scenes whose pieces come from real photo sprites (public/food/p-<id>/)
  SCENES.brownies = { name: "Brownies", swatch: "linear-gradient(#fbf1dc 0 45%,#4a2412 45%)", thick: 3.6, rad: .8,
    side(c, X, Y, W, H) { bands(c, X, Y, W, H, ["#4a2412", "#3a1a0c", "#4a2412", "#3a1a0c"]); },
    top(c, X, Y, W, H) { c.fillStyle = lin(c, X, Y, X + W, Y + H, [[0, "#fffaf0"], [1, "#f6e8cf"]]); c.fillRect(X, Y, W, H); },
    unit(c, x, y, cs) { piece(c, x, y, cs, ["#4a2412", "#25100a"], .3, .3); } };
  SCENES.shawarma = { name: "Shawarma", swatch: "linear-gradient(#f4e6cf 0 50%,#6a3b1c 50%)", thick: 1.8, rad: .8,
    side(c, X, Y, W, H, rnd) { c.fillStyle = "#d9b27a"; c.fillRect(X, Y, W, H); dotsOn(c, X, Y, W, H, 160, rnd, ["#b98a52", "#e8c995", "#8a5a2a"], H * .03, H * .09, .55); },
    top(c, X, Y, W, H, rnd, cs) { c.fillStyle = "#f4e6cc"; c.fillRect(X, Y, W, H); dotsOn(c, X, Y, W, H, 900, rnd, ["#ead7b4", "#fbf2de", "#e1c898"], cs * .05, cs * .18, .5); },
    unit(c, x, y, cs) { piece(c, x, y, cs, ["#6a3b1c", "#33180a"], .3, .2); } };
  SCENES.burger = { name: "Burger", swatch: "linear-gradient(#f6d27a 0 45%,#5a2a14 45%)", thick: 3.2, rad: 1.2,
    side(c, X, Y, W, H) { bands(c, X, Y, W, H, ["#d89a4a", "#6a3417", "#5ea03a", "#f2b630", "#6a3417", "#d89a4a"]); },
    top(c, X, Y, W, H, rnd, cs) { c.fillStyle = "#fbe7b0"; c.fillRect(X, Y, W, H); dotsOn(c, X, Y, W, H, 500, rnd, ["#f6d98a", "#fff3cf", "#efc96a"], cs * .05, cs * .2, .4); },
    unit(c, x, y, cs) { piece(c, x, y, cs, ["#6a3417", "#33180a"], .3, .2); } };
  const SPRITE_FOODS = { brownies: [".69", 1.1], cookie: [".76", 1.1], donuts: [".6", 1.1], waffle: [".5", 1.1], kunafa: [".62", 1.1], cake: [".7", 1.1], sushi: [".5", 1.1], shawarma: [".66", 1.1], pizza: [".5", 1.1], burger: [".5", 1.1] };
  Object.entries(SPRITE_FOODS).forEach(([id, [b, k]]) => { const sc = SCENES[id]; sc.sprites = "/food/p-" + id + "/"; sc.tone = "brightness(" + b + ") contrast(1.12) saturate(1.1)"; sc.ec = "M"; sc.fit = 1.05; delete sc.plate; });
  SCENES.sushi.object = true; SCENES.sushi.tone = "brightness(.64) contrast(1.15) saturate(1.2)"; SCENES.sushi.ow = 1.08; SCENES.sushi.oh = 1.0; SCENES.sushi.qz = 2; SCENES.sushi.baseSteps = [1, 1, 1]; SCENES.sushi.rollScale = [.88, .8, .72]; SCENES.sushi.heroSize = 2.5; SCENES.sushi.darkIdx = [12, 13, 14, 15, 16, 17, 18, 19, 0, 1, 2, 3, 12, 13, 14, 15, 16, 17, 18, 19];
  const FOOD_ORDER = ["burger", "pizza", "shawarma", "sushi", "cake", "kunafa", "waffle", "donuts", "cookie", "brownies"];
  const FOOD_STYLES = FOOD_ORDER.map(id => { const sc = SCENES[id]; return { kind: "scene", group: "Food", id: "food-" + id, scene: id, name: id === "sushi" ? "Sushi Rolls" : sc.name, swatch: sc.swatch }; });
  const SCENE_STEPS = [{ dark: 0, wash: 0 }, { dark: .2, wash: .35 }, { dark: .38, wash: .6 }];

  /* Object mode: every dark module is a whole food item with its natural outline, set on a light surface. */
  function paintObjects(canvas, text, style, attempt, sprites) {
    const sc = SCENES[style.scene], q = qrcode(0, sc.ec || "M"); q.addData(text); q.make();
    const n = q.getModuleCount(), qz = sc.qz || 2, S = canvas.width, cs = S * .985 / (n + 2 * qz), ox = (S - cs * n) / 2, oy = ox, rnd = sceneRng(n * 131 + text.length * 7 + 1);
    const c = canvas.getContext("2d"), ow = sc.ow || 1.12, oh = sc.oh || 1.04, base = sc.baseSteps ? sc.baseSteps[Math.min(attempt, 2)] : [0, .8, 1][Math.min(attempt, 2)];
    const lum = im => { const t = document.createElement("canvas"); t.width = t.height = 8; const g = t.getContext("2d"); g.drawImage(im, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let a = 0, w = 0; for (let i = 0; i < 256; i += 4) { a += d[i + 3] * (.3 * d[i] + .6 * d[i + 1] + .1 * d[i + 2]); w += d[i + 3]; } return a / (w || 1); };
    const order = sprites.pieces.map((im, i) => [lum(im), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]), pool = order.slice(0, Math.max(4, Math.ceil(order.length * (sc.keep || .7))));
    const dark = sc.darkIdx || pool, light = sc.lightIdx;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#fff"; c.fillRect(0, 0, S, S);
    const eyeOf = (r, k) => { for (const [fr, fk] of [[0, 0], [0, n - 7], [n - 7, 0]]) if (r >= fr && r < fr + 7 && k >= fk && k < fk + 7) return [r - fr, k - fk]; return null; };
    const put = (im, cx, cy, w, h, shadow) => { c.save(); c.shadowColor = "rgba(30,15,5,.4)"; c.shadowBlur = cs * .14; c.shadowOffsetY = cs * .05; c.drawImage(im, cx - w / 2, cy - h / 2, w, h); c.restore(); };
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) {
      const px = ox + k * cs, py = oy + r * cs, cx = px + cs / 2, cy = py + cs / 2, e = eyeOf(r, k), isD = q.isDark(r, k);
      if (!isD) {
        // ring 2 of each eye is a light ring: salmon-on-rice rolls drawn smaller so the quiet margin stays white
        if (e && light && attempt < 2 && (Math.min(e[0], e[1], 6 - e[0], 6 - e[1]) === 1) && (attempt === 0 || (e[0] + e[1]) % 2 === 0)) put(sprites.pieces[light[Math.floor(rnd() * light.length)]], cx, cy, cs * .84, cs * .74);
        continue;
      }
      if (base) { c.fillStyle = "rgba(14,12,8," + base + ")"; c.beginPath(); c.roundRect(cx - cs * .5 - 1, cy - cs * .5 - 1, cs + 2, cs + 2, cs * .22); c.fill(); }
      { const rs = sc.rollScale ? sc.rollScale[Math.min(attempt, 2)] : 1; put(sprites.pieces[dark[Math.floor(rnd() * dark.length)]], cx, cy, cs * ow * rs, cs * oh * rs); }
    }
    if (sprites.heroes.length) for (const [fr, fk] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const im = sprites.heroes[Math.floor(rnd() * sprites.heroes.length)], f = (sc.heroSize || 3.2) * cs, k2 = Math.min(f / im.width, f / im.height), w = im.width * k2, h = im.height * k2;
      c.save(); c.shadowColor = "rgba(30,15,5,.45)"; c.shadowBlur = cs * .2; c.shadowOffsetY = cs * .06; c.drawImage(im, ox + (fk + 3.5) * cs - w / 2, oy + (fr + 3.5) * cs - h / 2, w, h); c.restore();
    }
    c.restore();
  }

  function paintScene(canvas, text, style, attempt, sprites) {
    const sc = SCENES[style.scene], st = SCENE_STEPS[Math.min(attempt, SCENE_STEPS.length - 1)];
    if (sc.object) return paintObjects(canvas, text, style, attempt, sprites);
    const q = qrcode(0, sc.ec || "Q"); q.addData(text); q.make();
    const n = q.getModuleCount(), qz = 2, S = canvas.width, rimC = sc.rim || 0;
    const T = S * .72, cs = T / (n + 2 * qz + 2 * rimC), thick = cs * sc.thick, rad = cs * (sc.rad || 1);
    const x0 = (S - T) / 2, y0 = (S - T - thick) / 2, rnd = sceneRng(n * 131 + text.length * 7 + 1);
    const c = canvas.getContext("2d");
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = lin(c, 0, 0, S, S, [[0, "#fbf4e6"], [1, "#f1e4cc"]]); c.fillRect(0, 0, S, S);
    if (sc.plate !== false) {
      c.save(); c.shadowColor = "rgba(60,35,10,.3)"; c.shadowBlur = S * .03; c.shadowOffsetY = S * .012; c.fillStyle = "#fdfcf8"; c.beginPath(); c.arc(S / 2, S / 2 + S * .01, S * .57, 0, 7); c.fill(); c.restore();
      c.strokeStyle = "rgba(150,140,120,.35)"; c.lineWidth = S * .004; c.beginPath(); c.arc(S / 2, S / 2 + S * .01, S * .49, 0, 7); c.stroke();
    }
    // sides
    c.save(); c.shadowColor = "rgba(60,35,10,.4)"; c.shadowBlur = cs * 1.2; c.shadowOffsetY = cs * .5; c.fillStyle = "#999"; c.beginPath(); c.roundRect(x0, y0 + thick, T, T, rad); c.fill(); c.restore();
    c.save(); c.beginPath(); c.roundRect(x0, y0 + thick, T, T, rad); c.clip();
    sc.side(c, x0, y0 + T - cs * .3, T, thick + cs * .3, rnd, cs); c.restore();
    // top face
    c.save(); c.beginPath(); c.roundRect(x0, y0, T, T, rad); c.clip();
    if (rimC) { c.fillStyle = sc.rimColor; c.fillRect(x0, y0, T, T); c.beginPath(); c.roundRect(x0 + rimC * cs, y0 + rimC * cs, T - 2 * rimC * cs, T - 2 * rimC * cs, rad * .6); c.clip(); }
    sc.top(c, x0, y0, T, T, rnd, cs);
    if (st.wash) { c.fillStyle = "rgba(255,250,235," + st.wash + ")"; c.fillRect(x0, y0, T, T); }
    const ox = x0 + (qz + rimC) * cs, oy = y0 + (qz + rimC) * cs;
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) {
      const dark = q.isDark(r, k), px = ox + k * cs, py = oy + r * cs;
      if (!dark) { if (sc.cell) sc.cell(c, px, py, cs, rnd); continue; }
      c.save(); c.shadowColor = "rgba(30,10,0,.35)"; c.shadowBlur = cs * .18; c.shadowOffsetY = cs * .07;
      if (sprites.pieces.length) {
        const im = sprites.pieces[Math.floor(rnd() * sprites.pieces.length)], ov = cs * .03, f = cs + 2 * ov, k2 = Math.max(f / im.width, f / im.height) * (sc.fit || 1.05), w = im.width * k2, h = im.height * k2;
        c.beginPath(); c.roundRect(px - ov, py - ov, f, f, cs * .26); c.fillStyle = sc.base || "#2a140a"; c.fill();
        c.save(); c.clip(); c.drawImage(im, px + cs / 2 - w / 2, py + cs / 2 - h / 2, w, h); c.restore();
      }
      else sc.unit(c, px, py, cs, rnd, r, k, sprites);
      c.restore();
      if (st.dark && !sc.sprites) { c.fillStyle = "rgba(0,0,0," + st.dark + ")"; c.beginPath(); c.roundRect(px, py, cs, cs, cs * .3); c.fill(); }
    }
    if (sprites.heroes.length && attempt < 2) for (const [fr, fk] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const im = sprites.heroes[Math.floor(rnd() * sprites.heroes.length)], f = 3.1 * cs, sc2 = Math.min(f / im.width, f / im.height), w = im.width * sc2, h = im.height * sc2;
      c.save(); c.shadowColor = "rgba(30,10,0,.4)"; c.shadowBlur = cs * .2; c.drawImage(im, ox + (fk + 3.5) * cs - w / 2, oy + (fr + 3.5) * cs - h / 2, w, h); c.restore();
    }
    c.restore(); c.restore();
  }

  const sceneSprites = new Map();
  function toned(im, f) { const t = document.createElement("canvas"); t.width = im.width; t.height = im.height; const g = t.getContext("2d"); g.filter = f; g.drawImage(im, 0, 0); return t; }
  function loadSceneSprites(sc, id) {
    if (!sc.sprites) return Promise.resolve({ pieces: [], heroes: [] });
    if (!sceneSprites.has(id)) sceneSprites.set(id, fetch(sc.sprites + "manifest.json").then(r => r.json()).then(async m => {
      const get = (pre, n) => Promise.all(Array.from({ length: n }, (_, i) => loadImg(sc.sprites + pre + (i + 1) + ".webp")));
      const [pc, hr] = await Promise.all([get("", m.pieces), get("h", m.heroes)]);
      return { sil: pc.map(im => toned(im, "brightness(0)")), pieces: pc.map(im => toned(im, sc.tone)), heroes: hr.map(im => toned(im, sc.tone.replace(/brightness\(([\d.]+)\)/, (_, v) => "brightness(" + (+v * .9).toFixed(2) + ")"))) };
    }));
    return sceneSprites.get(id);
  }
  async function renderScene(canvas, text, style, opts) {
    let method = "none", sprites = { pieces: [], heroes: [], sil: [] };
    try { sprites = await loadSceneSprites(SCENES[style.scene], style.scene); } catch (e) { return { success: false, error: "Images failed to load." }; }
    for (let attempt = 0; attempt < SCENE_STEPS.length; attempt++) {
      paintScene(canvas, text, style, attempt, sprites);
      if (opts.skipValidation) return { success: true, attempt, unverified: true };
      const v = await verify(canvas, text); method = v.method;
      if (v.ok) return { success: true, attempt, method, decoded: text };
    }
    return { success: false, attempt: SCENE_STEPS.length - 1, method, error: "Could not verify this design." };
  }

  /* Dish mode: a photo of the whole dish is the canvas; the code is made of the dish's own sauce / topping laid on it. */
  const DISHES = {
    burger: { name: "Burger", area: [.32, .31, .36], ink: ["#3a1608", "#5a2410", "#220c04"], hero: ["burger", 2], sw: "linear-gradient(#e8a24a 0 40%,#f7e08a 40% 70%,#5a2a14 70%)" },
    pizza: { name: "Pizza", start: 2, heroSize: 1.9, area: [.1, .1, .8], ink: ["#6b1a0f", "#8a2614", "#4d1209"], heroImg: "/food/dish/pepperoni.webp", sw: "linear-gradient(135deg,#f6dc9a 55%,#9a2a14)" },
    shawarma: { name: "Shawarma", area: [.12, .1, .76], ink: ["#4a2a14", "#6a3a1c", "#2e1709"], sw: "linear-gradient(135deg,#f3e6cf 55%,#5a3418)" },
    sushi: { start: 1, name: "Sushi", wash: .2, area: [.115, .115, .77], ink: ["#0f1a12", "#1c2a1f", "#080e0a"], hero: ["sushi", 1], sw: "linear-gradient(135deg,#fbfaf4 55%,#142018)" },
    cake: { name: "Chocolate Cake", area: [.14, .13, .72], ink: ["#2a1409", "#42200f", "#1d0d05"], sw: "linear-gradient(135deg,#f7ecd2 55%,#3a1c0c)" },
    kunafa: { start: 1, name: "Kunafa", wash: .25, area: [.07, .07, .86], ink: ["#1c2a0d", "#2f4514", "#121b08"], sw: "linear-gradient(135deg,#f4a53a 55%,#33471a)" },
    waffle: { start: 1, name: "Waffle", wash: .3, area: [.08, .08, .84], ink: ["#2a1206", "#3f1d0c", "#1a0a03"], sw: "linear-gradient(135deg,#f0b24a 55%,#2a1206)" },
    donuts: { name: "Donuts", wash: .55, area: [.09, .09, .82], ink: ["#2a1206", "#3f1d0c", "#1a0a03"], sw: "linear-gradient(135deg,#fbeedd 55%,#3a1a0a)" },
    cookie: { start: 1, name: "Cookie", area: [.1, .1, .8], ink: ["#2e1608", "#4a2410", "#1c0d05"], hero: ["cookie", 1], sw: "linear-gradient(135deg,#f0b24a 55%,#2e1608)" }
  };
  Object.entries(DISHES).forEach(([id, d]) => { d.base = "/food/dish/" + id + ".webp"; if (d.hero) d.heroImg = "/food/p-" + d.hero[0] + "/h" + d.hero[1] + ".webp"; });
  const dishCache = new Map();
  function loadDish(id) {
    if (!dishCache.has(id)) { const d = DISHES[id]; dishCache.set(id, Promise.all([loadImg(d.base), d.heroImg ? loadImg(d.heroImg) : null, d.top ? loadSceneSprites(SCENES[d.top.id], d.top.id) : null])); }
    return dishCache.get(id);
  }
  function paintDish(canvas, text, style, attempt, im, hero, tops) {
    const d = DISHES[style.dish], q = qrcode(0, d.ec || "M"); q.addData(text); q.make();
    const n = q.getModuleCount(), S = canvas.width, [ax, ay, aw] = d.area, T = S * aw, cs = T / n, ox = S * ax, oy = S * ay, rnd = sceneRng(n * 131 + text.length * 7 + 1);
    const c = canvas.getContext("2d"); c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#fff"; c.fillRect(0, 0, S, S); c.drawImage(im, 0, 0, S, S);
    const wash = Math.min(.85, (d.wash || 0) + [0, .22, .4][Math.min(attempt, 2)]);
    if (wash) { c.save(); for (let i = 0; i < 6; i++) { const g2 = cs * (2.0 - i * .36); c.fillStyle = "rgba(255,248,230," + (wash / 6) + ")"; c.fillRect(ox - g2, oy - g2, T + 2 * g2, T + 2 * g2); } c.restore(); }
    const eye = (r, k) => (r < 7 && k < 7) || (r < 7 && k >= n - 7) || (r >= n - 7 && k < 7);
    // merged rounded blobs = the ink
    const m = document.createElement("canvas"); m.width = m.height = S; const g = m.getContext("2d");
    g.fillStyle = "#000"; g.filter = "blur(" + (cs * .26).toFixed(1) + "px)";
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) { g.beginPath(); g.roundRect(ox + k * cs + cs * .01, oy + r * cs + cs * .01, cs * .98, cs * .98, cs * .3); g.fill(); }
    g.filter = "none";
    const cut = [128, 110, 90][Math.min(attempt, 2)], id = g.getImageData(0, 0, S, S), px = id.data; for (let i = 3; i < px.length; i += 4) px[i] = px[i] > cut ? 255 : 0; g.putImageData(id, 0, 0);
    const t = document.createElement("canvas"); t.width = t.height = S; const h = t.getContext("2d");
    h.fillStyle = d.ink[0]; h.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) { h.fillStyle = d.ink[1 + (i & 1)]; h.globalAlpha = .5; h.beginPath(); h.arc(ox + rnd() * T, oy + rnd() * T, cs * (.06 + rnd() * .16), 0, 7); h.fill(); }
    h.globalAlpha = 1; h.globalCompositeOperation = "destination-in"; h.drawImage(m, 0, 0);
    c.save(); c.shadowColor = "rgba(30,10,0,.5)"; c.shadowBlur = cs * .25; c.shadowOffsetY = cs * .1; c.drawImage(t, 0, 0); c.restore();
    // thickness: dark rim on the lower-right, soft light on the upper-left, thin glossy line on top
    const Lc = document.createElement("canvas"); Lc.width = Lc.height = S; const lg = Lc.getContext("2d"), Kc = document.createElement("canvas"); Kc.width = Kc.height = S; const kg = Kc.getContext("2d");
    const shade = (dx, dy, color) => {
      lg.globalCompositeOperation = "source-over"; lg.clearRect(0, 0, S, S); lg.drawImage(t, 0, 0);
      lg.globalCompositeOperation = "destination-out"; lg.drawImage(t, dx, dy);
      lg.globalCompositeOperation = "source-in"; lg.fillStyle = color; lg.fillRect(0, 0, S, S);
      kg.globalCompositeOperation = "source-over"; kg.clearRect(0, 0, S, S); kg.drawImage(Lc, 0, 0);
      kg.globalCompositeOperation = "destination-in"; kg.drawImage(t, 0, 0); c.drawImage(Kc, 0, 0);
    };
    shade(-cs * .16, -cs * .16, "rgba(0,0,0,.4)");
    shade(cs * .14, cs * .14, d.light || "rgba(255,170,130,.36)");
    shade(cs * .07, cs * .07, "rgba(255,255,255,.5)");
    Lc.width = Lc.height = 0; Kc.width = Kc.height = 0;
    if (tops && d.top) for (let r = 2; r < n - 2; r++) for (let k = 2; k < n - 2; k++) {
      if (!q.isDark(r, k) || ((r < 8 && k < 8) || (r < 8 && k > n - 9) || (r > n - 9 && k < 8)) || rnd() > d.top.p) continue;
      const p = tops.pieces[d.top.idx[Math.floor(rnd() * d.top.idx.length)]], f = cs * d.top.size, kk = Math.min(f / p.width, f / p.height);
      c.save(); c.shadowColor = "rgba(30,10,0,.45)"; c.shadowBlur = cs * .15; c.shadowOffsetY = cs * .05; c.drawImage(p, ox + (k + .5) * cs - p.width * kk / 2, oy + (r + .5) * cs - p.height * kk / 2, p.width * kk, p.height * kk); c.restore();
    }
    m.width = m.height = 0; t.width = t.height = 0;
    if (hero) for (const [fr, fk] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const f = (d.heroSize || 2.25) * cs, kk = Math.min(f / hero.width, f / hero.height), w = hero.width * kk, hh = hero.height * kk;
      c.save(); c.filter = "brightness(.8) contrast(1.1)"; c.drawImage(hero, ox + (fk + 3.5) * cs - w / 2, oy + (fr + 3.5) * cs - hh / 2, w, hh); c.restore();
    }
    c.restore();
  }
  async function renderDish(canvas, text, style, opts) {
    let im, hero, tops; try { [im, hero, tops] = await loadDish(style.dish); } catch (e) { return { success: false, error: "Images failed to load." }; }
    let method = "none";
    const st = DISHES[style.dish].start || 0;
    for (let i = 0; i < 3; i++) {
      const attempt = (st + i) % 3;
      paintDish(canvas, text, style, attempt, im, hero, tops);
      if (opts.skipValidation) return { success: true, attempt, unverified: true };
      const v = await verify(canvas, text); method = v.method;
      if (v.ok) return { success: true, attempt, method, decoded: text };
    }
    return { success: false, attempt: 2, method, error: "Could not verify this design." };
  }
  const DISH_STYLES = ["burger", "pizza", "shawarma", "sushi", "cake", "kunafa", "waffle", "donuts", "cookie"].map(id => ({ kind: "dish", group: "Food", id: "dish-" + id, dish: id, name: DISHES[id].name, swatch: DISHES[id].sw }));


  /* ---------- Food 2: real dish photo + QR made of the dish's own sauce (pizza, cake) ---------- */
  const FOODS2 = {
    pizza: { name: "Pizza", skip: .35, post: true, rflat: true, rcap: 50, inkBase: [112, 17, 13], texA: .3, big: [["pepp", .95, 3], ["olive", .6, 4], ["jalap", .78, 2], ["beef", .5, 1.5]], dens: .14, drops: .1, outDrops: 30, eyeHero: ["hero", "olives", "hero"], heroDark: 0, flatBand: [46, 50, 70, 150], wash: .85, start: 1, base: "/food/pizza.webp", area: [.1, .1, .8], atlas: "/food/pieces-pizza.webp", types: { pepp: [0, 4], olive: [5, 16], jalap: [17, 23], mush: [24, 29], beef: [30, 33] },  sauce: "/food/sauce-pizza.webp", hero: "/food/hero-pepperoni.webp", heroDark: .85,
      edge: ["p_olives", "p_mush", "p_pepp", "p_jalap", "p_corn", "p_onion", "p_veg", "p_beef"], edgeSize: .05, bands: [[.045, .082], [.045, .082], [.045, .082], [.045, .082]], sw: "linear-gradient(135deg,#f3d58a 55%,#7a1d0c)" },
    cake: { name: "Cake", inkBase: [72, 38, 26], dotHi: "130,80,56", texA: .3, big: [["shard", .5, 1, 1.75]], dens: .3, drops: .08, flatBand: [40, 44, 64, 150], wash: .6, base: "/food/cake.webp", area: [.131, .12, .695], atlas: "/food/pieces-cake.webp", types: { ball: [0, 1], cherry: [2, 3], shard: [4, 17] }, frame: "balls", sauce: "/food/sauce-cake.webp", hero: "/food/hero-cherry.webp", heroDark: .35,
      edge: [], edgeSize: .04, bands: [[.03, .06], [.03, .06], [.03, .06], [.03, .06]], sw: "linear-gradient(135deg,#f6ecd6 55%,#3a1e12)" }
  };
  const food2Cache = new Map();
  function loadFood2(id) {
    if (!food2Cache.has(id)) {
      const d = FOODS2[id];
      food2Cache.set(id, Promise.all([loadImg(d.base), loadImg(d.sauce), loadImg(d.hero), Promise.all(d.edge.map(n => loadImg("/food/e-" + n + ".webp"))), loadImg(d.atlas)]).then(([base, sauce, hero, edge, atlas]) => ({ base, sauce, hero, edge, atlas })));
      food2Cache.get(id).catch(() => food2Cache.delete(id));
    }
    return food2Cache.get(id);
  }
  function paintFood2(canvas, text, style, attempt, imgs, heroK) {
    const d = FOODS2[style.food], q = qrcode(0, "H"); q.addData(text); q.make();
    const n = q.getModuleCount(), S = canvas.width, [ax, ay, aw] = d.area, T = S * aw, cs = T / n, ox = S * ax, oy = S * ay, rnd = foodRng(n * 131 + text.length * 7 + 3 + (d.seed || 0) * 977);
    const c = canvas.getContext("2d"); c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#fff"; c.fillRect(0, 0, S, S); c.drawImage(imgs.base, 0, 0, S, S);
    const wash = Math.min(.8, (d.wash || 0) + [0, .2, .38][Math.min(attempt, 2)]);
    if (wash) { c.save(); for (let i = 0; i < 6; i++) { const g2 = cs * (2.0 - i * .36); c.fillStyle = "rgba(255,248,230," + (wash / 6) + ")"; c.fillRect(ox - g2, oy - g2, T + 2 * g2, T + 2 * g2); } c.restore(); }
    const eyes = [[0, 0], [0, n - 7], [n - 7, 0]];
    const isEye = (r, k) => (r < 7 && k < 7) || (r < 7 && k >= n - 7) || (r >= n - 7 && k < 7);
    // 1) data modules: rounded squares, blurred by a cheap down/up scale, then cut so neighbours merge into sauce
    const m = document.createElement("canvas"); m.width = m.height = S; const g = m.getContext("2d");
    g.fillStyle = "#000";
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (!isEye(r, k) && q.isDark(r, k)) { g.beginPath(); g.roundRect(ox + k * cs, oy + r * cs, cs, cs, cs * .22); g.fill(); }
    const f = Math.max(2, Math.round(cs * .28)), sm = document.createElement("canvas"); sm.width = sm.height = Math.ceil(S / f); const sg = sm.getContext("2d");
    sg.imageSmoothingQuality = "high"; sg.drawImage(m, 0, 0, sm.width, sm.height); g.clearRect(0, 0, S, S); g.imageSmoothingQuality = "high"; g.drawImage(sm, 0, 0, sm.width * f, sm.height * f); sm.width = 0;
    const cut = [128, 112, 96][Math.min(attempt, 2)], id = g.getImageData(0, 0, S, S), px = id.data; for (let i = 3; i < px.length; i += 4) px[i] = px[i] > cut ? 255 : 0; g.putImageData(id, 0, 0);
    // 2) the three finder eyes, sharp: 7x7 frame, light gap, 3x3 centre
    g.fillStyle = "#000";
    for (const [a, b] of eyes) {
      g.beginPath(); g.roundRect(ox + b * cs, oy + a * cs, 7 * cs, 7 * cs, cs * .16); g.rect(ox + (b + 1) * cs, oy + (a + 1) * cs, 5 * cs, 5 * cs); g.fill("evenodd");
      g.beginPath(); g.roundRect(ox + (b + 2) * cs, oy + (a + 2) * cs, 3 * cs, 3 * cs, cs * .12); g.fill();
    }
    // 3) ink = the real sauce colour and texture
    const t = document.createElement("canvas"); t.width = t.height = S; const h = t.getContext("2d");
    const av = document.createElement("canvas"); av.width = av.height = 8; const ag = av.getContext("2d"); ag.drawImage(imgs.sauce, 0, 0, 8, 8);
    const ad = ag.getImageData(0, 0, 8, 8).data; let R = 0, G = 0, B = 0, N = 0; for (let i = 0; i < ad.length; i += 4) if (ad[i + 3] > 100) { R += ad[i]; G += ad[i + 1]; B += ad[i + 2]; N++; }
    N = N || 1; h.fillStyle = d.inkBase ? "rgb(" + d.inkBase.join(",") + ")" : "rgb(" + Math.round(R / N * .8) + "," + Math.round(G / N * .8) + "," + Math.round(B / N * .8) + ")"; h.fillRect(0, 0, S, S);
    const tw = Math.max(120, T / 1.5); h.globalAlpha = d.texA || .15;
    for (let ty = 0; ty * tw < S; ty++) for (let tx = 0; tx * tw < S; tx++) { h.save(); h.translate(tx * tw + (tx & 1 ? tw : 0), ty * tw + (ty & 1 ? tw : 0)); h.scale(tx & 1 ? -1 : 1, ty & 1 ? -1 : 1); h.drawImage(imgs.sauce, 0, 0, tw, tw); h.restore(); }
    h.globalAlpha = 1; h.globalCompositeOperation = "destination-in"; h.drawImage(m, 0, 0);
    c.save(); c.shadowColor = "rgba(30,10,0,.4)"; c.shadowBlur = cs * .12; c.shadowOffsetY = cs * .05; c.drawImage(t, 0, 0); c.restore();
    // 4) raised look: dark lower-right rim, thin soft light
    const Lc = document.createElement("canvas"); Lc.width = Lc.height = S; const lg = Lc.getContext("2d"), Kc = document.createElement("canvas"); Kc.width = Kc.height = S; const kg = Kc.getContext("2d");
    const shade = (dx, dy, color) => {
      lg.globalCompositeOperation = "source-over"; lg.clearRect(0, 0, S, S); lg.drawImage(t, 0, 0);
      lg.globalCompositeOperation = "destination-out"; lg.drawImage(t, dx, dy);
      lg.globalCompositeOperation = "source-in"; lg.fillStyle = color; lg.fillRect(0, 0, S, S);
      kg.globalCompositeOperation = "source-over"; kg.clearRect(0, 0, S, S); kg.drawImage(Lc, 0, 0);
      kg.globalCompositeOperation = "destination-in"; kg.drawImage(t, 0, 0); c.drawImage(Kc, 0, 0);
    };
    shade(-cs * .1, -cs * .1, "rgba(0,0,0,.3)"); shade(cs * .06, cs * .06, "rgba(255,255,255,.14)");
    Lc.width = Lc.height = 0; Kc.width = Kc.height = 0; m.width = m.height = 0; t.width = t.height = 0;
    // 4b) the code is made of the dish's own pieces: one piece stamped on each dark module
    const pick = (ty) => { const [a0, b0] = d.types[ty]; return a0 + Math.floor(rnd() * (b0 - a0 + 1)); };
    const stamp = (idx, x, y, sz, rot) => { c.save(); c.translate(x, y); c.rotate(rot); c.shadowColor = "rgba(20,8,0,.45)"; c.shadowBlur = cs * .1; c.shadowOffsetY = cs * .04; c.drawImage(imgs.atlas, (idx % 8) * 96, Math.floor(idx / 8) * 96, 96, 96, -sz / 2, -sz / 2, sz, sz); c.restore(); };
    const lights = [];
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (!q.isDark(r, k)) lights.push([ox + (k + .5) * cs, oy + (r + .5) * cs]);
    const nearLight = (x, y, rad) => { const cr = Math.round((y - oy) / cs - .5), ck = Math.round((x - ox) / cs - .5); for (let r = cr - 3; r <= cr + 3; r++) for (let k = ck - 3; k <= ck + 3; k++) { if (r < 0 || k < 0 || r >= n || k >= n) continue; if (q.isDark(r, k)) continue; const dx = ox + (k + .5) * cs - x, dy = oy + (r + .5) * cs - y; if (dx * dx + dy * dy < rad * rad) return true; } return false; };
    // sparse toppings that sit only on dark sauce, never over the centre of a light module
    const bigTop = () => {
    const big = d.big || [], bw = big.reduce((u, v) => u + v[2], 0), placed = [];
    const cells = []; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (!isEye(r, k) && q.isDark(r, k)) cells.push([r, k]);
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    for (const [r, k] of cells) {
      if (!big.length || rnd() > (d.dens || .1)) continue;
      let w = rnd() * bw, bt = big[0]; for (const e of big) { if (w < e[2]) { bt = e; break; } w -= e[2]; }
      const R0 = bt[1] * cs, x = ox + (k + .5 + (rnd() - .5) * .2) * cs, y = oy + (r + .5 + (rnd() - .5) * .2) * cs;
      if (nearLight(x, y, R0 + cs * (d.clear || .2))) continue;
      if (placed.some(p => (p[0] - x) ** 2 + (p[1] - y) ** 2 < (p[2] + R0) ** 2 * .72)) continue;
      placed.push([x, y, R0]);
      stamp(pick(bt[0]), x, y, R0 * 2 * (bt[3] || 1.09), rnd() * 6.283);
    }
    };
    if (!d.post) bigTop();
    // tiny sauce drops on the light cheese between modules (never near a module centre)
    const dotAt = (x, y, rad) => { c.save(); const g2 = c.createRadialGradient(x - rad * .3, y - rad * .35, rad * .1, x, y, rad); g2.addColorStop(0, "rgb(" + (d.dotHi || "205,70,50") + ")"); g2.addColorStop(1, "rgb(" + (d.inkBase || [120, 20, 15]).join(",") + ")"); c.fillStyle = g2; c.shadowColor = "rgba(40,10,0,.35)"; c.shadowBlur = rad * .6; c.shadowOffsetY = rad * .25; c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill(); c.restore(); };
    const lightCell = (r, k) => r < 0 || k < 0 || r >= n || k >= n || !q.isDark(r, k);
    if (d.drops) for (let r = 0; r <= n; r++) for (let k = 0; k <= n; k++) {
      if (rnd() > d.drops) continue;
      if (!(lightCell(r - 1, k - 1) && lightCell(r - 1, k) && lightCell(r, k - 1) && lightCell(r, k))) continue;
      if (r < 2 || k < 2 || r > n - 2 || k > n - 2) continue;
      if ((r < 8 && (k < 8 || k > n - 8)) || (r > n - 8 && k < 8)) continue;
      dotAt(ox + k * cs + (rnd() - .5) * cs * .12, oy + r * cs + (rnd() - .5) * cs * .12, cs * (.09 + rnd() * .1));
    }
    if (d.frame === "balls") for (const [a, b] of eyes) for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
      if (i && i < 6 && j && j < 6) continue;
      stamp(pick("ball"), ox + (b + j + .5) * cs, oy + (a + i + .5) * cs, cs * 1.22, 0);
    }
    // 5) rim toppings only, never closer than 0.6 module to the code
    const es = d.edgeSize * S; const bc = document.createElement("canvas"); bc.width = bc.height = 140; const bg2 = bc.getContext("2d", { willReadFrequently: true }); bg2.drawImage(imgs.base, 0, 0, 140, 140);
    const bare = (x, y) => { const o = es * .4; for (const [dx, dy] of [[0, 0], [o, 0], [-o, 0], [0, o], [0, -o]]) { const u = Math.max(0, Math.min(139, Math.round((x + dx) / S * 140))), v = Math.max(0, Math.min(139, Math.round((y + dy) / S * 140))), px2 = bg2.getImageData(u, v, 1, 1).data; if (px2[0] > 225 && px2[1] > 225 && px2[2] > 225) return true; } return false; };
    const mg = cs * .6 + es * .45, step = es * 1.15;
    for (let side = 0; side < 4; side++) {
      const [lo, hi] = d.bands[side];
      for (let p = S * .1; p < S * .9; p += step) {
        if (rnd() < (d.skip || .3)) continue;
        const dist = (lo + rnd() * (hi - lo)) * S, along = p + (rnd() - .5) * step * .3;
        const x = side === 0 || side === 2 ? along : side === 1 ? S - dist : dist, y = side === 1 || side === 3 ? along : side === 0 ? dist : S - dist;
        if (x > ox - mg && x < ox + T + mg && y > oy - mg && y < oy + T + mg) continue;
        if (bare(x, y)) continue;
        if (!imgs.edge.length) continue; const e = imgs.edge[Math.floor(rnd() * imgs.edge.length)], kk = Math.min(es / e.width, es / e.height);
        c.save(); c.translate(x, y); c.rotate(rnd() * 6.283); c.shadowColor = "rgba(30,10,0,.4)"; c.shadowBlur = es * .12; c.shadowOffsetY = es * .05; c.drawImage(e, -e.width * kk / 2, -e.height * kk / 2, e.width * kk, e.height * kk); c.restore();
      }
    }
    if (d.outDrops) { const bare2 = (x, y) => { const u = Math.round(x / S * 139), v = Math.round(y / S * 139), px2 = bg2.getImageData(Math.max(0, Math.min(139, u)), Math.max(0, Math.min(139, v)), 1, 1).data; return px2[0] * .299 + px2[1] * .587 + px2[2] * .114 > 190 && px2[2] > 90; };
      for (let i = 0; i < d.outDrops; i++) { const x = S * (.07 + rnd() * .86), y = S * (.07 + rnd() * .86); if (x > ox - cs * 1.1 && x < ox + T + cs * 1.1 && y > oy - cs * 1.1 && y < oy + T + cs * 1.1) continue; if (!bare2(x, y)) continue; dotAt(x, y, cs * (.1 + rnd() * .16)); } }
    // 6) one real piece of food on each big eye (about 3.3 modules)
    const hs = (heroK || [3.3, 3.2, 3.0][Math.min(attempt, 2)]) * cs;
    const eyeTop = () => eyes.forEach(([a, b], ei) => {
      const cx = ox + (b + 3.5) * cs, cy = oy + (a + 3.5) * cs, kind = (d.eyeHero || [])[ei] || "hero";
      c.save();
      if (kind === "olives") {
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) stamp(pick("olive"), cx + sx * cs * .74, cy + sy * cs * .74, cs * 1.58, rnd() * 6.283);
      } else {
        c.shadowColor = "rgba(20,8,0,.3)"; c.shadowBlur = cs * .06; c.shadowOffsetY = cs * .03;
        if (d.post) stamp(pick("pepp"), cx, cy, hs / .9, rnd() * 6.283); else c.drawImage(imgs.hero, cx - hs / 2, cy - hs / 2, hs, hs);
        if (d.heroDark) { c.shadowColor = "transparent"; c.globalAlpha = d.heroDark; c.fillStyle = "#1a0a04"; c.beginPath(); c.arc(cx, cy, hs / 2 * .96, 0, 7); c.fill(); }
      }
      c.restore();
    });
    if (!d.post) eyeTop();
    // 7) flatten dark tones inside the code: keeps the colours but removes busy texture so every scanner reads it
    {
      const bx = Math.max(0, Math.floor(ox - cs * .3)), by = Math.max(0, Math.floor(oy - cs * .3)), bw = Math.min(S - bx, Math.ceil(T + cs * .6)), bh = Math.min(S - by, Math.ceil(T + cs * .6));
      const im = c.getImageData(bx, by, bw, bh), pd = im.data, X = [0, 45, 110, 150], Y = d.flatBand || [36, 40, d.flatY || 50, 150];
      for (let i = 0; i < pd.length; i += 4) {
        const L = pd[i] * .2126 + pd[i + 1] * .7152 + pd[i + 2] * .0722; if (L >= 150) continue;
        if (d.rflat) { // keep the red grain of the sauce (red barely counts in luminance), squash everything else
          const g3 = 22 + (pd[i + 1] - 22) * .2, b3 = 18 + (pd[i + 2] - 18) * .25, cap = d.rcap || 62;
          let r3 = pd[i]; const L3 = .2126 * r3 + .7152 * g3 + .0722 * b3; if (L3 > cap) r3 = Math.max(60, (cap - .7152 * g3 - .0722 * b3) / .2126);
          pd[i] = Math.max(0, Math.min(255, r3)); pd[i + 1] = Math.max(0, g3); pd[i + 2] = Math.max(0, b3); continue;
        }
        let j = 0; while (L > X[j + 1]) j++; const L2 = Y[j] + (Y[j + 1] - Y[j]) * (L - X[j]) / (X[j + 1] - X[j]), kc = d.kc || 1.8;
        const r2 = L2 + (pd[i] - L) * kc, b2 = L2 + (pd[i + 2] - L) * kc, g2 = (L2 - .2126 * r2 - .0722 * b2) / .7152;
        pd[i] = Math.max(0, Math.min(255, r2)); pd[i + 1] = Math.max(0, Math.min(255, g2)); pd[i + 2] = Math.max(0, Math.min(255, b2));
      }
      c.putImageData(im, bx, by);
    }
    if (d.post) { bigTop(); eyeTop(); }
    c.restore();
    const bm = Math.round(cs * 4), bx0 = Math.max(0, Math.round(ox - bm)), by0 = Math.max(0, Math.round(oy - bm));
    return { modules: n, box: [bx0, by0, Math.min(S - bx0, S - by0, Math.round(T + 2 * bm))] };
  }
  /* Extra strict check for food codes: jsQR at full size and at 400px with a light blur. */
  async function jsqrStrict(canvas, text, box) {
    if (typeof jsQR !== "function") return true;
    const one = (cv, x, y, w, hh) => { const dd = cv.getContext("2d").getImageData(x, y, w, hh), r = jsQR(dd.data, w, hh, { inversionAttempts: "dontInvert" }); return !!r && r.data === text; };
    // 1) full resolution, on the code with a 4-module margin (jsQR's locator gets lost on the busy crust/rim of a photo)
    const [bx, by, bw] = box || [0, 0, Math.min(canvas.width, canvas.height)];
    if (!one(canvas, bx, by, bw, bw)) return false;
    // 2) the whole picture shrunk to 400px with a light blur
    const tc = document.createElement("canvas"); tc.width = tc.height = 400; const tg = tc.getContext("2d", { willReadFrequently: true });
    try { tg.filter = "blur(1px)"; } catch (e) { }
    tg.drawImage(canvas, 0, 0, 400, 400); const ok = one(tc, 0, 0, 400, 400); tc.width = 0; return ok;
  }
  async function renderFood2(canvas, text, style, opts) {
    let imgs; try { imgs = await loadFood2(style.food); } catch (e) { return { success: false, error: "Images failed to load." }; }
    let method = "none", info = { modules: 0 };
    const D = FOODS2[style.food], st = D.start || 0, sizes = [3.3, 3.1, 3.0];
    try {
      for (let i = 0; i < 3; i++) {
        const attempt = (st + i) % 3;
        for (const sd of [0, 1, 2, 3]) {
          for (const hk of sizes) {
            D.seed = sd;
            info = paintFood2(canvas, text, style, attempt, imgs, hk);
            const warning = info.modules > 41 ? "Long link: the code is dense (" + info.modules + " modules). A shorter link makes bigger, more reliable lines." : "";
            if (opts.skipValidation) return { success: true, attempt, unverified: true, warning };
            const v = await verify(canvas, text); method = v.method;
            if (!v.ok) continue;
            if (await jsqrStrict(canvas, text, info.box)) return { success: true, attempt, method: v.method + "+jsQR", decoded: text, warning, modules: info.modules };
          }
        }
      }
    } finally { D.seed = 0; }
    return { success: false, attempt: 2, method, error: "Could not verify this design.", modules: info.modules };
  }
  const FOOD2_STYLES = ["pizza", "cake"].map(id => ({ kind: "food", group: "Food", id: "fd-" + id, food: id, name: FOODS2[id].name, swatch: FOODS2[id].sw }));

  function getStyle(id) { return PHOTO_STYLES.find(s => s.id === id) || ART_STYLES.find(s => s.id === id) || GEL_STYLES.find(s => s.id === id) || FOOD2_STYLES.find(s => s.id === id) || FOOD_STYLES.find(s => s.id === id) || DISH_STYLES.find(s => s.id === id) || TEXTURE_FOOD.find(s => s.id === id) || STYLES.find(s => s.id === id) || PHOTO_STYLES[0]; }

  /* Draws the style, verifies it, and falls back to calmer variants if needed. */
  async function render(canvas, text, styleId, opts = {}) {
    if (typeof qrcode !== "function") return { success: false, error: "QR library did not load." };
    const style = getStyle(styleId);
    if (style.kind === "photo") return renderPhoto(canvas, text, style, opts);
    if (style.kind === "art") return renderArt(canvas, text, style, opts);
    if (style.kind === "gel") return renderGel(canvas, text, style, opts);
    if (style.kind === "food") return style.food ? renderFood2(canvas, text, style, opts) : renderFood(canvas, text, style, opts);
    if (style.kind === "scene") return renderScene(canvas, text, style, opts);
    if (style.kind === "dish") return renderDish(canvas, text, style, opts);
    let method = "none";
    for (let attempt = 0; attempt < 3; attempt++) {
      const geo = paint(canvas, text, style, attempt);
      decorate(canvas, style, geo, text);
      if (opts.skipValidation) return { success: true, attempt, unverified: true };
      const v = await verify(canvas, text);
      method = v.method;
      if (v.ok) return { success: true, attempt, method, decoded: text };
    }
    return { success: false, attempt: 2, method, error: "Could not verify this design." };
  }

  /* Synchronous draw without verification (thumbnails). */
  function draw(canvas, text, styleId) {
    const style = getStyle(styleId);
    if (style.kind === "photo") return renderPhoto(canvas, text, style, { skipValidation: true });
    if (style.kind === "art") return renderArt(canvas, text, style, { skipValidation: true });
    if (style.kind === "gel") return renderGel(canvas, text, style, { skipValidation: true });
    if (style.kind === "food") return style.food ? renderFood2(canvas, text, style, { skipValidation: true }) : renderFood(canvas, text, style, { skipValidation: true });
    if (style.kind === "scene") return renderScene(canvas, text, style, { skipValidation: true });
    if (style.kind === "dish") return renderDish(canvas, text, style, { skipValidation: true });
    decorate(canvas, style, paint(canvas, text, style, 0), text);
  }

  global.QromaFloral = { preloadScanner: loadZXing, STYLES: PHOTO_STYLES.map(s => Object.assign({ group: "Flowers" }, s)).concat(ART_STYLES, FOOD2_STYLES) /* GEL_STYLES (Neon) hidden: light-on-dark did not scan on the owner's phone */, VECTOR_STYLES: STYLES, render, draw, verify, getStyle };
})(window);
