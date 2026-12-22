/* press: the Collage look prints its pictures instead of colouring them.
   One flat ink with grain, black engraving, paper left bare. Every figure is drawn here from code, none is a copy.
   The same block lives in lector/index.html between the PRESS marks; a test keeps the two identical. */
const Press = (() => {
  const C = { ink: '#1a1917', paper: '#f7f4ed', sheet: '#fffdf7', shade: '#e9e4d7', green: '#34aa45', red: '#e2562f', yellow: '#f5d364', blue: '#6d9dd3', clay: '#dba887', mint: '#bcd3c9' };
  /* the inks. Every picture takes two of them: the first lands on what is being explained, the second is the ground.
     Vermilion is never a first ink, it is kept for what went wrong */
  const INK = { green: '#34aa45', yellow: '#f3c93f', blue: '#5b8fd6', clay: '#d98a62', mint: '#9fcdbb', rose: '#dd7f9c', lilac: '#a9a4dc', orange: '#f0913a', olive: '#9bb05f', sky: '#8fc3e6', kraft: '#d9b88f', red: '#e2562f' };
  const SETS = ['green yellow', 'yellow blue', 'orange sky', 'blue kraft', 'green rose', 'clay mint', 'lilac yellow', 'rose olive', 'yellow clay', 'sky orange', 'green lilac', 'orange mint', 'blue yellow', 'mint clay', 'olive rose', 'lilac orange', 'yellow mint', 'clay sky'].map(x => x.split(' ').map(k => INK[k]));
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = typeof seed === 'number' ? seed >>> 0 : hash(seed); return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* noise that wraps every 256 px: white, and smoothed at two sizes */
  const NS = 256, M = NS - 1; let NZ = null;
  function noise() {
    if (NZ) return NZ;
    const R = rng(7), white = new Float32Array(NS * NS); for (let i = 0; i < white.length; i++) white[i] = R();
    const soft = cell => { const n = NS / cell, g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = R(); const o = new Float32Array(NS * NS);
      for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) { const u = x / cell, v = y / cell, i = u | 0, j = v | 0, a = smooth(0, 1, u - i), b = smooth(0, 1, v - j), i1 = (i + 1) % n, j1 = (j + 1) % n;
        o[y * NS + x] = mix(mix(g[j * n + i], g[j * n + i1], a), mix(g[j1 * n + i], g[j1 * n + i1], a), b); } return o; };
    return NZ = { white, fine: soft(2), mid: soft(8), big: soft(64) };
  }
  const at = (n, x, y) => n[((y | 0) & M) * NS + ((x | 0) & M)];
  const lerpAt = (n, x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; return mix(mix(at(n, i, j), at(n, i + 1, j), a), mix(at(n, i, j + 1), at(n, i + 1, j + 1), a), b); };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  /* the ink pass: a drawn mask becomes a print: edge eaten by the paper, specks where the ink did not take */
  function ink(cv, color, o = {}) {
    const N = noise(), g = cv.getContext('2d'), w = cv.width, h = cv.height, im = g.getImageData(0, 0, w, h), d = im.data, [r0, g0, b0] = rgb(color), s = o.scale || 1, rough = o.rough == null ? .55 : o.rough, holes = o.holes == null ? .05 : o.holes, tone = o.tone == null ? 18 : o.tone;
    for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const a = d[i]; if (!a) continue;
      const X = x / s, Y = y / s, k = ((Y | 0) & M) * NS + ((X | 0) & M), wn = N.white[k];
      let c = a / 255 + (N.fine[k] - .5) * rough + (N.mid[k] - .5) * rough * .5; c = c <= .4 ? 0 : c >= .6 ? 1 : (c - .4) * 5;
      const m = N.mid[k]; if (holes && wn < holes * (.25 + 5 * m * m * m)) c *= .12;
      const t = (wn - .5) * tone; d[i - 3] = r0 + t; d[i - 2] = g0 + t; d[i - 1] = b0 + t; d[i] = c * 255;
    }
    g.putImageData(im, 0, 0); return cv;
  }

  /* engraving: parallel lines that swell where the subject is dark; dots do the same as a halftone; sand scatters grains */
  function burin(P, x0, y0, w, h, dark, o = {}) {
    const N = noise(), s = P.s, W = Math.round(w * s), H = Math.round(h * s); if (W < 2 || H < 2) return;
    const cv = canvas(W, H), g = cv.getContext('2d'), im = g.createImageData(W, H), d = im.data, step = Math.max(o.step || 5, o.warp && (o.step || 5) < 2 ? 0 : PW * 2.7), an = o.ang == null ? .5 : o.ang, ca = Math.cos(an), sa = Math.sin(an), mode = o.mode || 'line', warp = o.warp, soft = step * s / 2;
    for (let j = 0, i = 3; j < H; j++) for (let q = 0; q < W; q++, i += 4) {
      const x = x0 + q / s, y = y0 + j / s, k = dark(x, y); if (!(k > .02)) continue;
      let c;
      if (mode === 'sand') c = at(N.white, x * 1.25 + 31, y * 1.25 + 7) < k * .62 ? 1 : 0;
      else if (mode === 'dots') { const u = (x * ca + y * sa) / step, v = (-x * sa + y * ca) / step, a = u - Math.floor(u) - .5, b = v - Math.floor(v) - .5; c = clamp((Math.sqrt(k) * .62 - Math.hypot(a, b)) * soft * 2 + .5, 0, 1); }
      else { let u = (warp ? warp(x, y) : -x * sa + y * ca) / step + (lerpAt(N.big, x * .6, y * .6) - .5) * (o.wob == null ? .7 : o.wob); u -= Math.floor(u); c = clamp((k * .98 - Math.abs(u - .5) * 2) * soft + .35, 0, 1); }
      if (c) d[i] = c * 255;
    }
    g.putImageData(im, 0, 0); P.k.drawImage(cv, x0, y0, w, h);
  }

  /* small drawing helpers; P.g is the flat ink layer, P.k the black one, both in the figure's own 400 x 400 units */
  const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  const poly = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
  const line = (g, x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  let PW = 0; // the thinnest line the current size can carry
  const pen = (g, w, dash) => { g.lineWidth = Math.max(w, PW); g.setLineDash(dash || []); g.lineCap = dash ? 'round' : 'butt'; g.lineJoin = 'round'; };
  const erase = (g, f) => { g.save(); g.globalCompositeOperation = 'destination-out'; f(g); g.restore(); };
  function star(g, x, y, r, n = 7, rot = .3) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, q = i % 2 ? r * .3 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
  function letter(P, t, x, y, fs = 19, it = false) { const g = P.k; g.font = `${it ? 'italic 400' : '700'} ${fs}px "Libre Caslon Text",Georgia,serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); }
  function point(P, x, y, t, dx = 14, dy = 0) { const g = P.k; erase(g, q => { circle(q, x, y, 5); q.fill(); }); pen(g, 1.6); circle(g, x, y, 3.6); g.stroke(); if (t) letter(P, t, x + dx, y + dy); }
  function arrow(g, x1, y1, x2, y2, s = 11) { const a = Math.atan2(y2 - y1, x2 - x1); line(g, x1, y1, x2 - Math.cos(a) * s * .7, y2 - Math.sin(a) * s * .7); g.save(); g.translate(x2, y2); g.rotate(a); poly(g, [[0, 0], [-s * 1.35, -s * .42], [-s * .9, 0], [-s * 1.35, s * .42]]); g.fill(); g.restore(); }
  /* a line cut by hand: straight, but never quite */
  function cutPts(pts, R, amp = 2, seg = 26) { const o = []; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / seg)); for (let k = 0; k < n; k++) { const t = k / n; o.push([mix(p[0], q[0], t) + (R() - .5) * amp, mix(p[1], q[1], t) + (R() - .5) * amp]); } }); return o; }
  const ball = (cx, cy, r, lx = -.5, ly = -.6) => (x, y) => { const u = (x - cx) / r, v = (y - cy) / r, q = u * u + v * v; if (q > 1) return 0; const z = Math.sqrt(1 - q), l = -(u * lx + v * ly) * -1; return clamp(.62 - (l * .75 + z * .42), .05, 1); };

  /* every figure can move: t runs from 0 to 1 and closes the loop, 0 is the still print */
  const wv1 = (P, k = 0) => Math.sin(((P.t || 0) + k) * TAU);
  const FIG = {
    /* rays through a lens: archlens, a definition, one thing turned into another */
    lens(P) {
      const { g, k } = P, cx = 188, cy = 200, H = 168, bow = 300;
      g.beginPath(); const a = Math.asin(H / bow); g.arc(cx + Math.cos(a) * bow - 0, cy, bow, Math.PI - a, Math.PI + a); g.arc(cx - Math.cos(a) * bow, cy, bow, -a, a); g.closePath(); g.fill();
      pen(k, 1.8); line(k, -40, cy, 440, cy);
      pen(k, 1.5, [.1, 6]); k.beginPath(); k.arc(cx + 150, cy, 205, 2.15, 4.13); k.stroke(); k.beginPath(); k.arc(cx - 150, cy, 205, -.99, .99); k.stroke();
      const F = [334 + wv1(P) * 34, cy]; [-126, -84, -42, 42, 84, 126].forEach((d, i) => { if (P.t) { const q = (P.t + i * .37) % 1; circle(k, -40 + q * (cx + 40), cy + d, 5); k.fill(); } pen(k, 1.7); line(k, -40, cy + d, cx, cy + d); const sl = (F[1] - cy - d) / (F[0] - cx); arrow(k, cx, cy + d, 440, cy + d + sl * (440 - cx), 10); });
      pen(k, 1.6); line(k, cx, cy - H - 22, cx, cy + H + 22);
      pen(k, 1.2); for (let i = 0; i < 9; i++) line(k, cx - 60 + i * 15, cy + H + 14, cx - 60 + i * 15, cy + H + (i % 4 ? 20 : 27));
      point(P, F[0], F[1], 'F', 2, -20); point(P, cx, cy, 'O', 14, 16); point(P, 60, cy, 'F′', 0, -18); letter(P, 'A', cx, cy - H - 34); letter(P, 'B', cx + 1, cy + H + 40); letter(P, 'a', 22, cy - 140, 17, true); letter(P, 'b', 22, cy + 112, 17, true);
    },
    /* a fern: things that branch, trees, recursion */
    fern(P) {
      const { g, k } = P, sw = wv1(P) * 20, Q = t => { const u = 1 - t; return [u * u * u * 150 + 3 * u * u * t * 120 + 3 * u * t * t * (190 + sw * .5) + t * t * t * (318 + sw), u * u * u * 430 + 3 * u * u * t * 270 + 3 * u * t * t * 60 + t * t * t * 34]; };
      const leaf = (x, y, a, L, W) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .25, -W, L * .7, -W * .8, L, 0); g.bezierCurveTo(L * .7, W * .55, L * .25, W * .7, 0, 0); g.fill(); g.restore(); };
      const n = 21; for (let i = 1; i < n; i++) { const t = i / n, [x, y] = Q(t), [x2, y2] = Q(t + .01), a = Math.atan2(y2 - y, x2 - x), L = 150 * Math.pow(Math.sin(Math.PI * Math.min(.98, t * .82 + .2)), .85) * (1 - t * .35);
        for (const sd of [-1, 1]) { const b = a + sd * (1.22 - t * .35), m = Math.max(4, Math.round(L / 11)); for (let j = 0; j < m; j++) { const q = j / m, dx = x + Math.cos(b + sd * -q * .22) * L * q, dy = y + Math.sin(b + sd * -q * .22) * L * q, l = (1 - q * .8) * (17 + L * .13); leaf(dx, dy, b + .95, l, l * .42); leaf(dx, dy, b - .95, l, l * .42); }
          erase(g, q => { q.lineWidth = 1.3; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + Math.cos(b) * L * .5, y + Math.sin(b) * L * .5, x + Math.cos(b - sd * .2) * L * .94, y + Math.sin(b - sd * .2) * L * .94); q.stroke(); }); } }
      pen(k, 2.6); k.beginPath(); for (let i = 0; i <= 40; i++) { const [x, y] = Q(i / 40); i ? k.lineTo(x + 3, y + 2) : k.moveTo(x + 3, y + 2); } k.stroke();
      const [px, py] = Q(.42); pen(k, 1.3, [5, 5]); line(k, px, py, 372, py + 52); point(P, 372, py + 52, 'a', 15, 0); const [rx, ry] = Q(.8); pen(k, 1.3, [5, 5]); line(k, rx, ry, 92, 40); point(P, 92, 40, 'b', -14, 0);
    },
    /* a moon with its craters */
    moon(P) {
      const { g, R } = P, cx = 200, cy = 200, r = 172, la = .53 + (P.t || 0) * TAU, lx = Math.cos(la), ly = Math.sin(la); circle(g, cx - 10, cy - 8, r); g.fill();
      const cr = Array.from({ length: 34 }, () => { const a = R() * TAU, q = Math.sqrt(R()) * r * .93; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q, 5 + Math.pow(R(), 3) * 34]; });
      const N = noise(); burin(P, cx - r, cy - r, r * 2, r * 2, (x, y) => { const u = (x - cx) / r, v = (y - cy) / r, q = u * u + v * v; if (q > 1) return 0; let d = smooth(-.35, 1, u * lx + v * ly) * 1.05 + (lerpAt(N.big, x * .8, y * .8) - .55) * .5; for (const [a, b, c] of cr) { const dx = x - a, dy = y - b, l = Math.hypot(dx, dy) / c; if (l < 1.25) { const s = -(dx * lx + dy * ly) / (c * Math.max(l, .2)); d += l < 1 ? s * .55 * smooth(.2, .95, l) : -s * .3 * (1.25 - l) * 4; } } return clamp(d, 0, .97); }, { step: 5.2, ang: -.5 });
      const k = P.k; pen(k, 1.4, [.1, 6]); k.beginPath(); k.arc(cx, cy, r + 17, -2.6, .9); k.stroke();
    },
    /* phases: anything measured in time */
    phases(P) {
      const { g, k } = P, n = 5; pen(k, 1.5, [.1, 6.5]); k.beginPath(); k.arc(200, 560, 390, -2.1, -1.04); k.stroke();
      circle(g, 200, 172, 78); g.fill();
      for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i - 2) * .235, x = 200 + Math.cos(a) * 390, y = 560 + Math.sin(a) * 390, r = i === 2 ? 66 : 37 - Math.abs(i - 2) * 3, ph = ((i / 4 + (P.t || 0)) % 1.0001) * 2 - 1;
        erase(k, q => { circle(q, x, y, r + 5); q.fill(); }); pen(k, 1.7); circle(k, x, y, r); k.stroke();
        if (i !== 2) { k.save(); circle(k, x, y, r); k.clip(); burin(P, x - r, y - r, r * 2, r * 2, (X, Y) => { const u = (X - x) / r, v = (Y - y) / r; if (u * u + v * v > 1) return 0; const e = Math.sqrt(1 - v * v) * (1 - Math.abs(ph) * 1.6); return (ph < 0 ? u < e : u > -e) ? .84 : .06; }, { step: 4, ang: 0 }); k.restore(); }
        else burin(P, x - r, y - r, r * 2, r * 2, (X, Y) => { const q = Math.hypot(X - x, Y - y) / r; return q > 1 ? 0 : smooth(.3, 1.1, q) * .8; }, { step: 4.4, ang: .7 });
        letter(P, 'I II III IV V'.split(' ')[i], x, y - r - 20, 17); pen(k, 1.3); line(k, x, y + r + 6, x, y + r + 17); }
      pen(k, 1.8); line(k, 10, 320, 390, 320); pen(k, 1.2); for (let i = 0; i <= 38; i++) line(k, 10 + i * 10, 320, 10 + i * 10, 320 + (i % 5 ? 7 : 14)); letter(P, 'E', 6, 346, 18); letter(P, 'W', 394, 346, 18);
    },
    /* growth rings: history, versions, a cache that grows */
    rings(P) {
      const { g, k } = P, N = noise(), cx = 186, cy = 208; const wob = a => 1 + .07 * Math.sin(a * 2 + 1) + .05 * Math.sin(a * 3 + 2) + .025 * Math.sin(a * 7);
      g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU, r = 186 * wob(a); g.lineTo(200 + Math.cos(a) * r, 194 + Math.sin(a) * r); } g.fill();
      const w = [0]; const R = P.R; while (w[w.length - 1] < 178) w.push(w[w.length - 1] + 3.8 + R() * 6.4);
      const ex = cx + 258 * Math.cos(-.61 + wv1(P) * .3), ey = cy + 258 * Math.sin(-.61 + wv1(P) * .3);
      const s = P.s, cv = canvas(400 * s, 400 * s), c2 = cv.getContext('2d'), im = c2.createImageData(cv.width, cv.height), d = im.data;
      for (let j = 0, i = 3; j < cv.height; j++) for (let q = 0; q < cv.width; q++, i += 4) { const x = q / s - cx, y = j / s - cy, a = Math.atan2(y, x), f = wob(a), r = Math.hypot(x, y) / f + (lerpAt(N.big, x * .5 + 90, y * .5 + 40) - .5) * 11; if (r > 180) continue; let c = 0;
        if (r > 172) c = 1; else { let lo = 0, hi = w.length - 1; while (hi - lo > 1) { const m = lo + hi >> 1; if (w[m] > r) hi = m; else lo = m; } const e = w[hi] - r, th = .7 + 1.7 * lerpAt(N.mid, a * 26 + hi * 7, hi * 3.1); c = clamp((th - e) * s + .5, 0, 1); }
        const ck = Math.abs(((a * 1.0 + 7.2 + (lerpAt(N.big, r * 1.6, 9) - .5) * .12) % (TAU / 3)) - 1.05); if (ck * r < (r - 24) * .02 && r > 24) c = 1; d[i] = c * 255; }
      c2.putImageData(im, 0, 0); k.drawImage(cv, 0, 0, 400, 400);
      pen(k, 1.5, [6, 5]); erase(k, q => { q.lineWidth = 7; q.setLineDash([]); line(q, cx, cy, ex, ey); }); line(k, cx, cy, ex, ey); point(P, ex, ey, 'c', 0, -18);
    },
    /* a height map: embeddings, distance, search space */
    contour(P) {
      const { g, k } = P, N = noise(), o = P.R() * 180 + 9 * wv1(P), o2 = 20 + 9 * (1 - wv1(P, .25)), f = (x, y) => lerpAt(N.big, x * .33 + o, y * .33 + o2) * .75 + lerpAt(N.big, x * .8 + o, y * .8 + 90) * .22 + .12 * Math.exp(-(((x - 236) ** 2 + (y - 168) ** 2) / 7000)) * 3, s = P.s, cv = canvas(400 * s, 400 * s), c2 = cv.getContext('2d'), im = c2.createImageData(cv.width, cv.height), d = im.data, cg = canvas(400 * s, 400 * s), c3 = cg.getContext('2d'), ig = c3.createImageData(cg.width, cg.height);
      for (let j = 0, i = 3; j < cv.height; j++) for (let q = 0; q < cv.width; q++, i += 4) { const x = q / s, y = j / s; if (x < 26 || y < 20 || x > 378 || y > 380) continue; const h = f(x, y), gx = f(x + 1, y) - h, gy = f(x, y + 1) - h, sl = Math.hypot(gx, gy) + 1e-4, u = h * 17, t = Math.abs(u - Math.round(u)) / 17 / sl, big = Math.round(u) % 4 === 0; d[i] = clamp(((big ? 1.35 : .62) - t) * s + .5, 0, 1) * 255; ig.data[i] = h > .74 ? 255 : 0; }
      c2.putImageData(im, 0, 0); c3.putImageData(ig, 0, 0); g.drawImage(cg, -7, -5, 400, 400); k.drawImage(cv, 0, 0, 400, 400);
      pen(k, 1.8); k.strokeRect(26, 20, 352, 360); pen(k, 1.2); for (let i = 1; i < 9; i++) { line(k, 26 + i * 39, 380, 26 + i * 39, 388); line(k, 18, 20 + i * 40, 26, 20 + i * 40); }
      erase(k, q => { circle(q, 236, 168, 17); q.fill(); }); star(k, 236, 168, 13); 'A B C D'.split(' ').forEach((t, i) => letter(P, t, 66 + i * 88, 399, 15));
    },
    /* an arcade in elevation: structure, services, gates */
    arcade(P) {
      const { g, k } = P, sun = .5 - .5 * Math.cos((P.t || 0) * TAU); g.fillRect(212 - 126 * Math.min(2, Math.floor((P.t || 0) * 3)), 6, 104, 388);
      const arch = (x, y, w, h) => { k.beginPath(); k.moveTo(x, y + h); k.lineTo(x, y + w / 2); k.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); k.lineTo(x + w, y + h); };
      const tier = (y, n, w, gap, h) => { const W = n * w + (n - 1) * gap, x0 = 200 - W / 2; for (let i = 0; i < n; i++) { const x = x0 + i * (w + gap); erase(P.g, q => { q.beginPath(); q.moveTo(x, y + h); q.lineTo(x, y + w / 2); q.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); q.lineTo(x + w, y + h); q.fill(); });
          k.save(); arch(x, y, w, h); k.clip(); burin(P, x, y, w, h, (X, Y) => clamp(.93 - mix((X - x) / w, 1 - (X - x) / w, sun) * .8 - (Y - y) / h * .12, .05, .95), { step: 4.6, ang: Math.PI / 2 }); k.restore(); pen(k, 2); arch(x, y, w, h); k.stroke(); pen(k, 1.1); k.beginPath(); k.arc(x + w / 2, y + w / 2, w / 2 + 9, Math.PI, 0); k.stroke(); for (let q = 0; q <= 8; q++) { const a = Math.PI + q / 8 * Math.PI; line(k, x + w / 2 + Math.cos(a) * w / 2, y + w / 2 + Math.sin(a) * w / 2, x + w / 2 + Math.cos(a) * (w / 2 + 9), y + w / 2 + Math.sin(a) * (w / 2 + 9)); } } };
      const slab = (y, h, m = 0) => { pen(k, 1.8); k.strokeRect(12 + m, y, 376 - 2 * m, h); pen(k, 1); line(k, 12 + m, y + h * .55, 388 - m, y + h * .55); };
      slab(26, 13); tier(56, 7, 34, 18, 62); slab(118, 12); tier(152, 3, 92, 34, 196); slab(348, 14); pen(k, 1.6); line(k, 0, 376, 400, 376);
      pen(k, 1.1); line(k, 37, 390, 129, 390); for (const x of [37, 129]) { line(k, x, 384, x, 396); } erase(k, q => q.fillRect(72, 380, 22, 20)); letter(P, 'm', 83, 389, 15, true); letter(P, 'A', 4, 124, 17); letter(P, 'B', 398, 355, 17);
    },
    /* an eye: a model, attention, something looked at closely */
    eye(P) {
      const { g, k } = P, N = noise(), tt = P.t || 0, cx = 200 + wv1(P) * 38, cy = 204, r = 92, op = 1 - .96 * Math.max(0, 1 - Math.abs(tt - .5) * 9), ly1 = 214 - 146 * op, ly2 = 214 - 168 * op; const lid = q => { q.beginPath(); q.moveTo(8, 214); q.bezierCurveTo(90, ly1, 250, ly2, 392, 236); };
      const almond = q => { q.beginPath(); q.moveTo(8, 214); q.bezierCurveTo(90, ly1, 250, ly2, 392, 236); q.bezierCurveTo(290, 330, 110, 350, 8, 214); q.closePath(); };
      g.save(); g.translate(-9, -9); almond(g); g.fill(); g.restore(); erase(g, q => { q.save(); almond(q); q.clip(); circle(q, cx, cy, r + 2); q.fill(); q.restore(); });
      k.save(); almond(k); k.clip(); burin(P, cx - r, cy - r, r * 2, r * 2, (x, y) => { const dx = x - cx, dy = y - cy, q = Math.hypot(dx, dy) / r; if (q > 1) return 0; if (q < .4) return 1; const a = Math.atan2(dy, dx); return clamp(.36 + .55 * smooth(.7, 1, q) + .4 * smooth(.62, .4, q) - .2 * lerpAt(N.big, a * 60, q * 50) + (dy < -r * .3 ? .3 : 0), 0, .97); }, { step: 1, wob: 0, warp: (x, y) => Math.atan2(y - cy, x - cx) * 96 / TAU });
      circle(k, cx, cy, r * .4); k.fill(); pen(k, 3); circle(k, cx, cy, r); k.stroke(); burin(P, 8, 100, 384, 210, (x, y) => { const q = Math.hypot(x - cx, y - cy) / r; return q < 1.02 ? 0 : clamp(.75 - Math.min(x - 8, 392 - x) / 105, 0, .7); }, { step: 5, ang: .15 }); k.restore();
      if (op > .6) erase(k, q => { circle(q, cx + 24, cy - 30, 13); q.fill(); });
      pen(k, 5); lid(k); k.stroke(); pen(k, 2.4); k.beginPath(); k.moveTo(8, 214); k.bezierCurveTo(110, 350, 290, 330, 392, 236); k.stroke(); pen(k, 1.8); k.beginPath(); k.moveTo(14, 170); k.bezierCurveTo(100, 34, 250, 14, 386, 182); k.stroke();
      for (let i = 0; i < 25; i++) { const t = .1 + i * .035, u = 1 - t, x = u * u * u * 8 + 3 * u * u * t * 90 + 3 * u * t * t * 250 + t * t * t * 392, y = u * u * u * 214 + 3 * u * u * t * ly1 + 3 * u * t * t * ly2 + t * t * t * 236, a = -Math.PI / 2 + (t - .5) * 1.5, L = 40 + 14 * Math.sin(i * 2.1); pen(k, 2); k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + Math.cos(a) * L * .6, y + Math.sin(a) * L * .6, x + Math.cos(a + .3) * L, y + Math.sin(a + .3) * L); k.stroke(); }
      pen(k, 1.3, [5, 5]); line(k, cx + 30, cy + 8, 372, 366); point(P, 372, 366, 'p', 15, 0);
    },
    /* a moth: one form becoming another */
    moth(P) {
      const { g, k } = P, fl = .7 + .3 * Math.cos((P.t || 0) * TAU); for (const m of [1, -1]) {
        const T = q => { q.save(); q.translate(200, 0); q.scale(m * fl, 1); }; const up = q => { q.beginPath(); q.moveTo(8, 150); q.bezierCurveTo(40, 70, 120, 30, 190, 44); q.bezierCurveTo(196, 100, 170, 170, 116, 206); q.bezierCurveTo(70, 214, 30, 200, 8, 176); q.closePath(); }, lo = q => { q.beginPath(); q.moveTo(8, 184); q.bezierCurveTo(50, 200, 100, 206, 138, 222); q.bezierCurveTo(158, 270, 130, 330, 92, 344); q.bezierCurveTo(50, 330, 18, 270, 8, 206); q.closePath(); };
        T(g); up(g); g.fill(); lo(g); g.fill(); erase(g, q => { circle(q, 122, 112, 20); q.fill(); circle(q, 86, 272, 17); q.fill(); }); g.restore();
        for (const [w, ex, ey, er] of [[up, 122, 112, 20], [lo, 86, 272, 17]]) { T(k); w(k); k.clip(); pen(k, 1.3); for (let i = 0; i < 13; i++) { const a = -1.1 + i * .19; k.beginPath(); k.moveTo(8, 176); k.quadraticCurveTo(8 + Math.cos(a) * 90, 176 + Math.sin(a) * 90 + 6, 8 + Math.cos(a + .06) * 240, 176 + Math.sin(a + .06) * 240); k.stroke(); } k.restore();
          T(k); w(k); k.clip(); pen(k, 17); w(k); k.stroke(); erase(k, q => { q.lineWidth = 2.4; q.setLineDash([2.5, 8]); q.save(); q.translate(-6, 4); q.scale(.955, .965); w(q); q.stroke(); q.restore(); }); erase(k, q => { circle(q, ex, ey, er + 4); q.fill(); }); pen(k, 3); circle(k, ex, ey, er); k.stroke(); circle(k, ex + 3, ey - 2, er * .48); k.fill(); k.restore(); T(k); pen(k, 2.2); w(k); k.stroke(); k.restore(); }
        T(k); pen(k, 2); k.beginPath(); k.moveTo(3, 116); k.bezierCurveTo(16, 80, 36, 60, 58, 52); k.stroke(); for (let i = 0; i < 9; i++) { const t = i / 9; line(k, 10 + t * 44, 98 - t * 44, 18 + t * 46, 106 - t * 42); } k.restore(); }
      erase(g, q => { q.beginPath(); q.ellipse(200, 210, 17, 96, 0, 0, TAU); q.fill(); }); k.save(); k.beginPath(); k.ellipse(200, 210, 16, 95, 0, 0, TAU); erase(k, q => { q.beginPath(); q.ellipse(200, 210, 18, 97, 0, 0, TAU); q.fill(); }); k.beginPath(); k.ellipse(200, 210, 16, 95, 0, 0, TAU); pen(k, 2.2); k.stroke(); k.clip(); burin(P, 184, 115, 32, 190, (x, y) => clamp(.3 + Math.abs(x - 198) / 15, 0, 1), { step: 7, ang: 0 }); k.restore(); circle(k, 200, 112, 13); k.fill();
      pen(k, 1.4); line(k, 10, 372, 390, 372); for (const x of [10, 200, 390]) line(k, x, 364, x, 380); letter(P, 'a', 105, 386, 17, true); letter(P, 'a′', 295, 386, 17, true);
    },
    /* a shoal: messages, queues, many of the same thing */
    shoal(P) {
      const { g, k, R } = P, body = (q, L) => { q.beginPath(); q.moveTo(L * .5, 0); q.bezierCurveTo(L * .3, -L * .24, -L * .12, -L * .22, -L * .33, -L * .035); q.lineTo(-L * .52, -L * .17); q.quadraticCurveTo(-L * .43, 0, -L * .52, L * .16); q.lineTo(-L * .33, L * .035); q.bezierCurveTo(-L * .12, L * .2, L * .3, L * .2, L * .5, 0); q.closePath(); };
      const fish = (x, y, L, a, main) => { if (main) { g.save(); g.translate(x - 5, y - 4); g.rotate(a); body(g, L); g.fill(); g.restore(); }
        const c = Math.cos(a), s = Math.sin(a), T = q => { q.save(); q.translate(x, y); q.rotate(a); }; erase(k, q => { T(q); body(q, L); q.fill(); q.restore(); }); if (!main) { erase(g, q => { T(q); body(q, L); q.fill(); q.restore(); }); }
        k.save(); k.translate(x, y); k.rotate(a); body(k, L); k.rotate(-a); k.translate(-x, -y); k.clip(); burin(P, x - L * .6, y - L * .5, L * 1.2, L, (X, Y) => { const u = (X - x) * c + (Y - y) * s, v = -(X - x) * s + (Y - y) * c; if (u < -L * .32) return .7; if (u > L * .27) return .22 + v / L * .8; return clamp(.42 - v / L * 2.6 + .3 * Math.sin(u / L * 60 + Math.floor(v / L * 26) * Math.PI) * .5, .04, .95); }, { step: Math.max(3.2, L / 34), ang: a, wob: .2 }); k.restore();
        T(k); pen(k, main ? 2.6 : 1.7); body(k, L); k.stroke(); pen(k, 1.5); k.beginPath(); k.arc(L * .15, 0, L * .15, -.8, .8); k.stroke(); erase(k, q => { circle(q, L * .355, -L * .045, L * .036); q.fill(); }); circle(k, L * .36, -L * .045, L * .021); k.fill(); k.restore(); };
      const spots = [[74, 74, 96], [204, 46, 82], [326, 92, 98], [70, 312, 108], [212, 352, 84], [338, 300, 92], [38, 190, 66]]; spots.forEach(([x, y, L], i) => fish(x + (R() - .5) * 10 + wv1(P, i / 7) * 13, y + (R() - .5) * 10 + wv1(P, i / 5) * 4, L, (R() - .5) * .22 + wv1(P, i / 3) * .06, false)); fish(212 + wv1(P) * 9, 196 + wv1(P, .25) * 5, 236, -.06 + wv1(P) * .05, true);
      pen(k, 1.3, [.1, 7]); for (const y of [134, 262]) { k.beginPath(); k.moveTo(0, y); k.bezierCurveTo(100, y - 20, 290, y + 22, 400, y); k.stroke(); }
    },
    /* an orrery: loops, schedules, agents */
    orrery(P) {
      const { g, k } = P, cx = 196, cy = 204, tn = (P.t || 0) * TAU; circle(g, cx + 139 * Math.cos(-.69 + tn), cy + 139 * Math.sin(-.69 + tn), 62); g.fill();
      pen(k, 1.6); circle(k, cx, cy, 186); k.stroke(); circle(k, cx, cy, 174); k.stroke(); pen(k, 1.1); for (let i = 0; i < 120; i++) { const a = i / 120 * TAU, r = i % 10 ? 180 : 193; line(k, cx + Math.cos(a) * 174, cy + Math.sin(a) * 174, cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      const orb = (r, dash) => { pen(k, 1.5, dash ? [.1, 6] : null); circle(k, cx, cy, r); k.stroke(); }; orb(138); orb(98, true); orb(62);
      const body = (r, a, s, t) => { const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; erase(k, q => { circle(q, x, y, s + 5); q.fill(); }); if (t === 'solid') { circle(k, x, y, s); k.fill(); } else { burin(P, x - s, y - s, s * 2, s * 2, ball(x, y, s), { step: 4, ang: .6 }); pen(k, 1.8); circle(k, x, y, s); k.stroke(); } return [x, y]; };
      const [ax, ay] = body(138, -.69 + tn, 36); pen(k, 1.6); k.beginPath(); k.ellipse(ax, ay, 58, 13, -.35, .25, Math.PI - .25); k.stroke(); k.beginPath(); k.ellipse(ax, ay, 64, 17, -.35, .3, Math.PI - .3); k.stroke();
      const [bx, by] = body(98, 2.3 + 2 * tn, 17, 'solid'); body(62, .8 + 3 * tn, 11); body(138, 2.5 + tn, 13, 'solid'); pen(k, 1.3, [5, 5]); line(k, cx, cy, ax, ay); line(k, cx, cy, bx, by);
      erase(k, q => { circle(q, cx, cy, 30); q.fill(); }); circle(k, cx, cy, 14); k.fill(); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; pen(k, i % 2 ? 1.2 : 2.4); line(k, cx + Math.cos(a) * 18, cy + Math.sin(a) * 18, cx + Math.cos(a) * (i % 2 ? 27 : 34), cy + Math.sin(a) * (i % 2 ? 27 : 34)); }
      letter(P, 'S', cx + 44, cy + 12, 17); letter(P, 'A', ax - 46, ay - 34, 18); letter(P, 'B', bx - 30, by + 4, 18);
    },
    /* sand on a sounding plate: narration, streams, events */
    sound(P) {
      const { g, k } = P, m = 2 + (P.R() * 3 | 0), n = m + 2 + (P.R() * 2 | 0), f = (x, y) => { const u = (x - 200) / 176 * Math.PI, v = (y - 200) / 176 * Math.PI; const w = .5 - .5 * Math.cos((P.t || 0) * TAU), A = (a, b) => Math.cos(a * u / 2) * Math.cos(b * v / 2) + Math.cos(b * u / 2) * Math.cos(a * v / 2); return A(n, m) * (1 - w) + (w ? A(m + 1, n + 2) * w : 0); };
      circle(g, 190, 192, 184); g.fill(); burin(P, 16, 16, 368, 368, (x, y) => { const q = Math.hypot(x - 200, y - 200); if (q > 180) return 0; const v = Math.abs(f(x, y)); return clamp(1.5 * Math.exp(-v * v * 26) + .035, 0, 1.5); }, { mode: 'sand' });
      pen(k, 2.2); circle(k, 200, 200, 184); k.stroke(); pen(k, 1.2); circle(k, 200, 200, 190); k.stroke(); erase(k, q => { circle(q, 200, 200, 9); q.fill(); }); circle(k, 200, 200, 5); k.fill(); pen(k, 1.3); line(k, 200, 4, 200, -8); letter(P, 'm', 372, 48, 17, true); letter(P, 'n', 28, 352, 17, true);
    },
    /* strata: layers, storage, depth */
    strata(P) {
      const { g, k } = P, wv = (i, x) => 40 + i * 54 + 13 * Math.sin(x / 74 + i * .9 - (P.t || 0) * TAU) + 7 * Math.sin(x / 31 + i * 2.2 - (P.t || 0) * TAU) + (x > 236 ? 22 : 0), band = (q, i) => { q.beginPath(); for (let x = 14; x <= 386; x += 4) q.lineTo(x, wv(i, x)); for (let x = 386; x >= 14; x -= 4) q.lineTo(x, Math.min(384, wv(i + 1, x))); q.closePath(); };
      band(g, 2); g.fill();
      const tex = [(x, y) => .2 + .1 * Math.sin(x), () => .52, () => 0, () => .5, () => .9, () => .34], opt = [{ mode: 'dots', step: 9, ang: .5 }, { step: 6, ang: .06 }, null, { step: 7, ang: -.8 }, { mode: 'sand' }, { step: 9, ang: 0 }];
      for (let i = 0; i < 6; i++) { if (opt[i]) { k.save(); band(k, i); k.clip(); burin(P, 14, 20, 372, 366, (x, y) => tex[i](x, y), opt[i]); if (i === 3) burin(P, 14, 20, 372, 366, () => .3, { step: 7, ang: .8 }); if (i === 5) { pen(k, 1.2); for (let y = 0; y < 6; y++) for (let x = 0; x < 12; x++) line(k, 14 + x * 36 + (y % 2) * 18, 300 + y * 9, 14 + x * 36 + (y % 2) * 18, 309 + y * 9); } k.restore(); } pen(k, 2); k.beginPath(); for (let x = 14; x <= 386; x += 4) k.lineTo(x, wv(i, x)); k.stroke(); }
      k.save(); band(k, 2); k.clip(); for (let i = 0; i < 9; i++) { const x = 34 + i * 43, y = wv(2, x) + 28; pen(k, 1.5); k.beginPath(); for (let a = 0; a < 13; a += .25) k.lineTo(x + Math.cos(a) * a * .85, y + Math.sin(a) * a * .85); k.stroke(); } k.restore();
      erase(k, q => { q.fillRect(-20, 384, 440, 40); }); pen(k, 2.2); line(k, 14, 384, 386, 384); line(k, 14, wv(0, 14), 14, 384); line(k, 386, wv(0, 386), 386, 384); pen(k, 3); line(k, 250, 20, 226, 384);
      'a b c d e f'.split(' ').forEach((t, i) => letter(P, t, 400, wv(i, 386) + 26, 17, true)); pen(k, 1.5); for (let i = 0; i < 12; i++) { const x = 40 + i * 28 + (i % 3) * 5, y = wv(0, x); line(k, x, y, x - 3, y - 13); line(k, x, y, x + 4, y - 10); }
    },
    /* a dandelion clock: one to many */
    clock(P) {
      const { g, k, R } = P, cx = 178, cy = 168; circle(g, cx + 14, cy + 6, 126); g.fill(); const tuft = (x, y, a, s) => { pen(k, 1.15); for (let j = -4; j <= 4; j++) line(k, x, y, x + Math.cos(a + j * .24) * s, y + Math.sin(a + j * .24) * s); };
      pen(k, 5); k.beginPath(); k.moveTo(cx, cy + 14); k.bezierCurveTo(cx + 8, 280, cx - 34, 340, cx - 20, 420); k.stroke(); erase(k, q => { q.lineWidth = 1.4; q.beginPath(); q.moveTo(cx + 1, cy + 18); q.bezierCurveTo(cx + 9, 280, cx - 33, 340, cx - 19, 420); q.stroke(); });
      for (let i = 0; i < 74; i++) { const a = i * 2.39996, q = .42 + .58 * Math.sqrt((i + 6) / 80); if (Math.cos(a - .1) > .62 && q > .7) continue; const L = 138 * q; pen(k, 1.1); line(k, cx + Math.cos(a) * 14, cy + Math.sin(a) * 14, cx + Math.cos(a) * L, cy + Math.sin(a) * L); tuft(cx + Math.cos(a) * L, cy + Math.sin(a) * L, a, 19); }
      circle(k, cx, cy, 17); k.fill(); erase(k, q => { for (let i = 0; i < 40; i++) { const a = i * 2.4, r = Math.sqrt(i) * 2.5; circle(q, cx + Math.cos(a) * r, cy + Math.sin(a) * r, .9); q.fill(); } });
      for (let i = 0; i < 6; i++) { const dr = (P.t || 0) ? ((i * .29 + P.t) % 1) : .5, x = 318 + (i % 3) * 34 + R() * 10 + (dr - .5) * 90, y = 40 + i * 42 + R() * 12 - (dr - .5) * 46, a = -.5 + R() * .5; pen(k, 1.3); line(k, x, y, x - Math.cos(a) * 34, y - Math.sin(a) * 34); k.save(); k.translate(x - Math.cos(a) * 36, y - Math.sin(a) * 36); k.rotate(a); k.beginPath(); k.ellipse(0, 0, 6, 2.2, 0, 0, TAU); k.fill(); k.restore(); tuft(x, y, a, 17); }
    },
    /* a comet: speed, latency, a race */
    comet(P) {
      const { g, k, R } = P, hx = 306, hy = 104; g.beginPath(); g.moveTo(hx + 12, hy - 26); g.lineTo(-20, 300); g.lineTo(40, 420); g.lineTo(hx + 26, hy + 14); g.closePath(); g.fill();
      for (let i = 0; i < 46; i++) { const t = (i - 22.5) / 22.5, a = 2.42 + t * .3, L = (330 - Math.abs(t) * 150) * (.72 + R() * .5) + ((P.t || 0) ? 34 * wv1(P, i * .37) : 0), w = 3.4 - Math.abs(t) * 2; k.beginPath(); k.moveTo(hx + Math.cos(a - 1.57) * w * .5 + Math.cos(a) * 24, hy + Math.sin(a - 1.57) * w * .5 + Math.sin(a) * 24); k.lineTo(hx + Math.cos(a) * L, hy + Math.sin(a) * L); k.lineTo(hx + Math.cos(a + 1.57) * w * .5 + Math.cos(a) * 24, hy + Math.sin(a + 1.57) * w * .5 + Math.sin(a) * 24); k.fill(); }
      erase(k, q => { circle(q, hx, hy, 40); q.fill(); }); erase(g, q => { circle(q, hx, hy, 40); q.fill(); }); star(k, hx, hy, 37, 9); erase(k, q => { circle(q, hx, hy, 8); q.fill(); });
      pen(k, 1.4, [.1, 6.5]); k.beginPath(); k.arc(60, 40, 320, -.1, 1.5); k.stroke(); for (let i = 0; i < 15; i++) star(k, R() * 400, R() * 400, (3 + R() * 5) * (1 + ((P.t || 0) ? .5 * wv1(P, i * .21) : 0))); point(P, 376, 96, 'P', 0, -18);
    },
    /* a pod: tokens, items, chunks */
    pod(P) {
      const { g, k } = P, C1 = t => [32 + t * 336, 292 - t * 150 - Math.sin(t * Math.PI) * -46]; const out = (q, w) => { q.beginPath(); for (let i = 0; i <= 50; i++) { const t = i / 50, [x, y] = C1(t), s = Math.pow(Math.sin(Math.PI * clamp(t, .0, 1)), .55) * w; q.lineTo(x - s * .42, y - s * .92); } for (let i = 50; i >= 0; i--) { const t = i / 50, [x, y] = C1(t), s = Math.pow(Math.sin(Math.PI * t), .55) * w; q.lineTo(x + s * .42, y + s * .92); } q.closePath(); };
      out(g, 74); g.fill(); erase(g, q => { out(q, 47); q.fill(); }); pen(k, 2.2); k.save(); k.translate(6, 5); out(k, 74); k.stroke(); pen(k, 1.5); out(k, 47); k.stroke(); k.restore();
      for (let i = 0; i < 7; i++) { const t = .14 + i * .12, [x, y] = C1(t), r = (17 + 19 * Math.sin(Math.PI * t)) * (1 + ((P.t || 0) ? .13 * wv1(P, i / 7) : 0)); erase(k, q => { circle(q, x + 6, y + 5, r); q.fill(); }); erase(g, q => { circle(q, x + 6, y + 5, r); q.fill(); }); burin(P, x + 6 - r, y + 5 - r, r * 2, r * 2, ball(x + 6, y + 5, r), { step: 4.4, ang: -.45 }); pen(k, 2); circle(k, x + 6, y + 5, r); k.stroke(); }
      pen(k, 6); k.beginPath(); k.moveTo(36, 296); k.quadraticCurveTo(8, 306, -20, 352); k.stroke(); pen(k, 2.2); k.beginPath(); k.moveTo(370, 146); k.quadraticCurveTo(396, 128, 390, 98); k.stroke();
      pen(k, 1.3); k.beginPath(); k.moveTo(60, 372); k.lineTo(388, 236); k.stroke(); for (let i = 0; i < 8; i++) { const t = i / 7; line(k, 60 + t * 328, 372 - t * 136, 64 + t * 328, 382 - t * 136); }
    },
    /* a key: access, secrets, checks */
    key(P) {
      const { g, k } = P; circle(g, 126, 132, 98); g.fill(); k.save(); k.translate(126, 132); k.rotate(.72 + wv1(P) * .14);
      const bow = (q, r, w) => { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; q.beginPath(); q.arc(Math.cos(a) * r * .62, Math.sin(a) * r * .62, r * .5, 0, TAU); q.lineWidth = w; q.stroke(); } }; bow(k, 68, 15); erase(k, q => bow(q, 68, 2.2));
      k.fillRect(64, -11, 238, 22); k.fillRect(66, -18, 12, 36); k.fillRect(88, -16, 8, 32); k.fillRect(226, 8, 66, 58); erase(k, q => { q.fillRect(238, 28, 9, 40); q.fillRect(260, 22, 8, 26); q.fillRect(274, 42, 20, 8); q.fillRect(100, -5, 196, 1.8); q.fillRect(100, 0, 196, 1.5); }); circle(k, 302, 0, 11); k.fill(); k.restore();
      pen(k, 1.4); line(k, 300, 60, 300, 150); circle(k, 300, 48, 24); k.stroke(); burin(P, 276, 24, 48, 48, ball(300, 48, 24), { step: 4, ang: 0 }); pen(k, 1.3, [.1, 6]); k.beginPath(); k.arc(126, 132, 168, .1, 1.5); k.stroke(); letter(P, 'K', 336, 30, 18);
    },
    /* cells: partitions, shards, a store */
    comb(P) {
      const { g, k, R } = P, r = 37, hex = (q, x, y, s) => { q.beginPath(); for (let i = 0; i < 6; i++) q.lineTo(x + Math.cos(i * Math.PI / 3 + Math.PI / 6) * s, y + Math.sin(i * Math.PI / 3 + Math.PI / 6) * s); q.closePath(); };
      for (let j = -1; j < 8; j++) for (let i = -1; i < 7; i++) { const x = 20 + i * r * 1.78 + (j % 2 ? r * .89 : 0), y = 18 + j * r * 1.54, d = Math.hypot(x - 170, y - 190) + R() * 50; if (d > 196) continue; const t = (R() + (P.t || 0)) % 1;
        if (t < .3) { hex(g, x - 3, y - 3, r - 1); g.fill(); } else if (t < .52) { k.save(); hex(k, x, y, r - 5); k.clip(); burin(P, x - r, y - r, r * 2, r * 2, (X, Y) => clamp(.75 - (Y - y + r) / (r * 2) * .7, .05, .9), { step: 4.4, ang: 1.05 }); k.restore(); } else if (t < .64) { hex(k, x, y, r - 6); k.fill(); }
        pen(k, 2.4); hex(k, x, y, r); k.stroke(); pen(k, 1.1); hex(k, x, y, r - 5); k.stroke(); }
      pen(k, 1.4, [5, 5]); line(k, 236, 118, 384, 40); point(P, 384, 40, 'q', 0, -17);
    }
  };
  /* small figures: the things a diagram names. They stand where other looks draw a pictogram */
  const shadeX = (x0, w, a = .06, b = .92, lit = .3) => X => { const u = (X - x0) / w; return clamp(mix(a, b, Math.pow(Math.abs(u - lit) / Math.max(lit, 1 - lit), 1.5)), 0, 1); };
  const rr = (q, x, y, w, h, r = 0) => { q.beginPath(); if (r) q.roundRect(x, y, w, h, r); else q.rect(x, y, w, h); };
  const clip = (P, path, f) => { P.k.save(); path(P.k); P.k.clip(); f(); P.k.restore(); };
  const both = (P, path, w = 7) => { P.g.save(); P.g.translate(-9, -8); path(P.g); P.g.fill(); P.g.restore(); pen(P.k, w); path(P.k); P.k.stroke(); };
  Object.assign(FIG, {
    drum(P) { const { g, k } = P; g.save(); g.translate(-10, -8); g.beginPath(); g.ellipse(200, 96, 128, 44, 0, Math.PI, 0); g.lineTo(328, 316); g.ellipse(200, 316, 128, 44, 0, 0, Math.PI); g.closePath(); g.fill(); g.restore();
      const side = q => { q.beginPath(); q.moveTo(72, 96); q.lineTo(72, 316); q.ellipse(200, 316, 128, 44, 0, Math.PI, 0, true); q.lineTo(328, 96); q.ellipse(200, 96, 128, 44, 0, 0, Math.PI); q.closePath(); }; const sh = shadeX(72, 256); clip(P, side, () => burin(P, 72, 60, 256, 310, sh, { step: 10, ang: 0, wob: .2, warp: (x, y) => y - 44 * Math.sqrt(Math.max(0, 1 - ((x - 200) / 128) ** 2)) }));
      pen(k, 7); side(k); k.stroke(); k.beginPath(); k.ellipse(200, 96, 128, 44, 0, 0, TAU); k.stroke(); for (const y of [96, 170, 244].map(q => q + 74 * (P.t || 0))) { if (y < 100 || y > 306) continue; erase(k, q => { q.lineWidth = 15; q.beginPath(); q.ellipse(200, y, 126, 44, 0, .04, Math.PI - .04); q.stroke(); }); pen(k, 5); k.beginPath(); k.ellipse(200, y, 128, 44, 0, 0, Math.PI); k.stroke(); } },
    cabinet(P) { const { k } = P; const box = q => rr(q, 74, 44, 252, 312); both(P, box); for (let i = 0; i < 4; i++) { const y = 62 + i * 72; burin(P, 92, y, 216, 58, (X, Y) => clamp((X - 92) / 216 * .7 - .05 + (Y - y > 48 ? .35 : 0), .03, .9), { step: 9, ang: 0 }); pen(k, 4); rr(k, 92, y, 216, 58); k.stroke(); erase(k, q => { rr(q, 164, y + 16, 72, 26); q.fill(); }); pen(k, 3.4); rr(k, 164, y + 16, 72, 26); k.stroke(); if ((P.t || 0) && Math.floor(P.t * 4) === i) { k.fillRect(164, y + 16, 72, 26); } circle(k, 200, y + 29, 6); k.fill(); } k.fillRect(86, 356, 26, 20); k.fillRect(288, 356, 26, 20); },
    page(P) { const { k } = P; const sh = q => { q.beginPath(); q.moveTo(94, 36); q.lineTo(250, 36); q.lineTo(312, 98); q.lineTo(312, 364); q.lineTo(94, 364); q.closePath(); }; both(P, sh); k.beginPath(); k.moveTo(250, 36); k.lineTo(250, 98); k.lineTo(312, 98); k.closePath(); k.fill(); k.fillRect(122, 78, 86, 15); for (let i = 0; i < 9; i++) if (!(P.t || 0) || i < P.t * 11) k.fillRect(122, 130 + i * 23, i % 4 === 3 ? 92 : 162, 6); },
    person(P) { const { g, k } = P; circle(g, 188, 178, 150 + wv1(P) * 9); g.fill(); const head = q => { q.beginPath(); q.moveTo(176, 62); q.bezierCurveTo(246, 48, 288, 92, 280, 146); q.bezierCurveTo(282, 160, 302, 180, 304, 190); q.bezierCurveTo(304, 200, 288, 200, 286, 206); q.bezierCurveTo(290, 214, 290, 222, 283, 226); q.bezierCurveTo(290, 236, 284, 242, 280, 246); q.bezierCurveTo(284, 268, 262, 274, 236, 268); q.bezierCurveTo(230, 296, 240, 316, 306, 340); q.lineTo(320, 384); q.lineTo(60, 384); q.bezierCurveTo(70, 340, 108, 322, 134, 306); q.bezierCurveTo(146, 280, 138, 256, 120, 228); q.bezierCurveTo(84, 160, 106, 78, 176, 62); q.closePath(); }; head(k); k.fill(); erase(k, q => { q.save(); head(q); q.clip(); q.lineWidth = 3.2; for (let i = 0; i < 9; i++) { q.beginPath(); q.moveTo(108 + i * 3, 128 + i * 15); q.bezierCurveTo(130, 86 + i * 11, 180 + i * 4, 72 + i * 7, 234 - i * 4, 84 + i * 6); q.stroke(); } for (let i = 0; i < 6; i++) { q.beginPath(); q.moveTo(76 + i * 6, 372 - i * 10); q.quadraticCurveTo(180, 340 - i * 9, 306, 364 - i * 6); q.stroke(); } q.restore(); circle(q, 262, 158, 6); q.fill(); }); },
    window(P) { const { g, k } = P; g.fillRect(40, 108, 306, 214); const f = q => rr(q, 50, 70, 300, 260, 6); pen(k, 7); f(k); k.stroke(); k.fillRect(50, 70, 300, 42); erase(k, q => { for (let i = 0; i < 3; i++) { circle(q, 76 + i * 28, 91, 7); q.fill(); } }); erase(g, q => { q.beginPath(); q.moveTo(54, 300); q.lineTo(140, 196); q.lineTo(196, 252); q.lineTo(262, 170); q.lineTo(346, 270); q.lineTo(346, 326); q.lineTo(54, 326); q.fill(); }); const hill = q => { q.beginPath(); q.moveTo(54, 300); q.lineTo(140, 196); q.lineTo(196, 252); q.lineTo(262, 170); q.lineTo(346, 270); q.lineTo(346, 326); q.lineTo(54, 326); q.closePath(); }; clip(P, hill, () => burin(P, 50, 160, 300, 170, (X, Y) => clamp((X < 140 || (X > 196 && X < 262) ? .22 : .82) - (Y - 170) / 400, .05, .9), { step: 9, ang: 1.0 })); pen(k, 4); hill(k); k.stroke(); erase(g, q => { circle(q, 296, 146 + wv1(P) * 20, 17); q.fill(); }); pen(k, 4); circle(k, 296, 146 + wv1(P) * 20, 17); k.stroke(); },
    gateway(P) { const { g, k } = P; const a = (q, w, y) => { q.beginPath(); q.moveTo(200 - w, 356); q.lineTo(200 - w, y + w); q.arc(200, y + w, w, Math.PI, 0); q.lineTo(200 + w, 356); q.closePath(); }; a(g, 82, 118); g.fill(); pen(k, 7); a(k, 138, 38); k.stroke(); pen(k, 5); for (let i = 0; i <= 10; i++) { const t = Math.PI + i / 10 * Math.PI; line(k, 200 + Math.cos(t) * 86, 176 + Math.sin(t) * 86, 200 + Math.cos(t) * 138, 176 + Math.sin(t) * 138); } for (let i = 0; i < 4; i++) for (const s of [-1, 1]) line(k, 200 + s * 86, 220 + i * 44, 200 + s * 138, 220 + i * 44); clip(P, q => { q.beginPath(); a(q, 138, 38); }, () => burin(P, 286, 176, 54, 180, () => .62, { step: 8, ang: .8 })); erase(k, q => { a(q, 82, 96); q.fill(); }); pen(k, 7); a(k, 84, 92); k.stroke(); clip(P, q => a(q, 82, 96), () => burin(P, 116, 90, 170, 270, X => clamp(1 - (X - 116) / 62, 0, .95), { step: 8, ang: Math.PI / 2 })); if (P.t) { k.save(); a(k, 82, 96); k.clip(); const gy = 84 + 262 * (.5 - .5 * Math.cos(P.t * TAU)); pen(k, 9); for (let i = 0; i < 6; i++) { line(k, 130 + i * 28, 80, 130 + i * 28, gy); poly(k, [[122 + i * 28, gy], [138 + i * 28, gy], [130 + i * 28, gy + 16]]); k.fill(); } for (let y = gy - 26; y > 90; y -= 40) line(k, 110, y, 290, y); k.restore(); } line(k, 40, 356, 360, 356); },
    jar(P) { const { g, k } = P; const b = q => { q.beginPath(); q.moveTo(128, 104); q.bezierCurveTo(84, 128, 80, 150, 80, 180); q.lineTo(80, 330); q.quadraticCurveTo(80, 362, 112, 362); q.lineTo(288, 362); q.quadraticCurveTo(320, 362, 320, 330); q.lineTo(320, 180); q.bezierCurveTo(320, 150, 316, 128, 272, 104); q.closePath(); }; g.save(); b(g); g.clip(); const lv = 196 + wv1(P) * 16; g.fillRect(60, lv, 280, 180); g.restore(); clip(P, b, () => burin(P, 80, 104, 240, 258, X => clamp((X - 220) / 100 * .95, 0, .9), { step: 9, ang: 0 })); pen(k, 7); b(k); k.stroke(); k.fillRect(116, 48, 168, 46); erase(k, q => { for (let i = 0; i < 9; i++) q.fillRect(130 + i * 18, 54, 3.5, 34); }); k.beginPath(); k.ellipse(200, lv, 118, 17, 0, 0, TAU); pen(k, 4); k.stroke(); for (const [x, y] of [[132, 318], [186, 328], [158, 276], [218, 290], [244, 334], [120, 250]].map(([x, y], i) => [x, y + (P.t ? 7 * wv1(P, i * .3) : 0)])) { erase(k, q => { circle(q, x, y, 22); q.fill(); }); erase(g, q => { circle(q, x, y, 22); q.fill(); }); burin(P, x - 22, y - 22, 44, 44, ball(x, y, 22), { step: 7, ang: .5 }); pen(k, 4); circle(k, x, y, 22); k.stroke(); } erase(k, q => { q.lineWidth = 8; q.beginPath(); q.moveTo(100, 180); q.lineTo(100, 300); q.stroke(); }); },
    padlock(P) { const { k } = P; const up = 34 * (.5 - .5 * Math.cos((P.t || 0) * TAU)); pen(k, 30); k.beginPath(); k.moveTo(130, 200); k.lineTo(130, 126 - up); k.arc(200, 126 - up, 70, Math.PI, 0); k.lineTo(270, 200 - up * 1.6); k.stroke(); erase(k, q => { q.lineWidth = 6; q.beginPath(); q.moveTo(124, 200); q.lineTo(124, 126 - up); q.arc(200, 126 - up, 76, Math.PI, -.6); q.stroke(); }); const b = q => rr(q, 76, 180, 248, 182, 18); erase(k, q => { b(q); q.fill(); }); clip(P, b, () => burin(P, 76, 180, 248, 182, shadeX(76, 248, .05, .85, .3), { step: 9, ang: 0 })); both(P, b); erase(k, q => { circle(q, 200, 256, 44); q.fill(); }); circle(k, 200, 246, 21); k.fill(); poly(k, [[190, 250], [210, 250], [219, 306], [181, 306]]); k.fill(); },
    dial(P) { const { g, k } = P; circle(g, 190, 190, 158); g.fill(); erase(g, q => { circle(q, 200, 200, 112); q.fill(); }); pen(k, 7); circle(k, 200, 200, 160); k.stroke(); pen(k, 4); circle(k, 200, 200, 112); k.stroke(); for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; pen(k, i % 5 ? 3 : 11); line(k, 200 + Math.cos(a) * 124, 200 + Math.sin(a) * 124, 200 + Math.cos(a) * (i % 5 ? 134 : 148), 200 + Math.sin(a) * (i % 5 ? 134 : 148)); } k.save(); k.translate(200, 200); k.rotate((P.t || 0) * TAU); poly(k, [[-10, 6], [-4, -104], [0, -120], [4, -104], [10, 6]]); k.fill(); k.restore(); k.save(); k.translate(200, 200); k.rotate(1.98); poly(k, [[-10, 8], [-6, -66], [0, -84], [6, -66], [10, 8]]); k.fill(); k.restore(); circle(k, 200, 200, 15); k.fill(); erase(k, q => { circle(q, 200, 200, 5); q.fill(); }); },
    cloud(P) { const { g, k } = P; const c = q => { q.beginPath(); q.arc(124, 236, 62, Math.PI * .5, Math.PI * 1.45); q.arc(172, 156, 74, Math.PI * 1.02, Math.PI * 1.78); q.arc(262, 172, 62, Math.PI * 1.3, Math.PI * 1.95); q.arc(300, 242, 56, Math.PI * 1.45, Math.PI * .5); q.closePath(); }; circle(g, 262, 132, 88); g.fill(); erase(g, q => { c(q); q.fill(); }); clip(P, c, () => burin(P, 50, 70, 320, 236, (X, Y) => clamp((Y - 130) / 175 + .22 * Math.sin(X / 27) * smooth(130, 220, Y), 0, .92), { step: 10, ang: 0, wob: 1.3 })); pen(k, 7); c(k); k.stroke(); pen(k, 5); const dx = wv1(P) * 22; line(k, 120 + dx, 326, 280 + dx, 326); line(k, 160 - dx, 346, 326 - dx, 346); },
    loupe(P) { const { g, k } = P; k.save(); k.translate(258, 262); k.rotate(.785); k.fillRect(0, -17, 142, 34); erase(k, q => { q.fillRect(26, -9, 104, 4); q.fillRect(26, 0, 104, 3); }); k.restore(); circle(g, 160, 164, 108); g.fill(); pen(k, 17); circle(k, 168, 172, 118); k.stroke(); erase(k, q => { q.lineWidth = 4; circle(q, 168, 172, 118); q.stroke(); }); clip(P, q => circle(q, 168, 172, 108), () => burin(P, 60, 64, 216, 216, (X, Y) => { const d = Math.hypot(X - 150, Y - 150) / 128; return smooth(.55, 1, d) * .8; }, { step: 8, ang: .78 })); erase(k, q => { q.lineWidth = 11; q.beginPath(); q.arc(168, 172, 82, 3.5, 4.5); q.stroke(); }); },
    cog(P) { const { g, k } = P; const c = (q, r) => { q.beginPath(); const n = 12; for (let i = 0; i < n; i++) { const a = i / n * TAU + (P.t || 0) * TAU / 6, w = .15; q.lineTo(200 + Math.cos(a - w * 1.25) * r * .8, 200 + Math.sin(a - w * 1.25) * r * .8); q.lineTo(200 + Math.cos(a - w * .8) * r, 200 + Math.sin(a - w * .8) * r); q.lineTo(200 + Math.cos(a + w * .8) * r, 200 + Math.sin(a + w * .8) * r); q.lineTo(200 + Math.cos(a + w * 1.25) * r * .8, 200 + Math.sin(a + w * 1.25) * r * .8); } q.closePath(); }; g.save(); g.translate(-9, -8); c(g, 168); g.fill(); g.restore(); clip(P, q => c(q, 168), () => burin(P, 30, 30, 340, 340, (X, Y) => { const d = Math.hypot(X - 200, Y - 200); return d < 104 ? 0 : clamp(.42 + ((X - 200) * .7 + (Y - 200) * .7) / 240, .04, .9); }, { step: 9, ang: -.7 })); pen(k, 7); c(k, 168); k.stroke(); erase(k, q => { circle(q, 200, 200, 104); q.fill(); }); circle(k, 200, 200, 104); k.stroke(); erase(g, q => { circle(q, 200, 200, 40); q.fill(); }); circle(k, 200, 200, 42); k.stroke(); for (let i = 0; i < 6; i++) { const a = (i + (P.t || 0)) / 6 * TAU; pen(k, 13); line(k, 200 + Math.cos(a) * 42, 200 + Math.sin(a) * 42, 200 + Math.cos(a) * 104, 200 + Math.sin(a) * 104); } },
    card(P) { const { k, R } = P; const c = q => { q.beginPath(); q.moveTo(80, 84); q.lineTo(364, 84); q.lineTo(364, 316); q.lineTo(36, 316); q.lineTo(36, 128); q.closePath(); }; both(P, c); for (let j = 0; j < 6; j++) for (let i = 0; i < 13; i++) { const x = 66 + i * 22, y = 126 + j * 30; if ((R() + (P.t || 0)) % 1 < .4) k.fillRect(x, y, 10, 21); else { pen(k, 2); k.strokeRect(x + 1, y + 1, 8, 19); } } },
    talk(P) { const { g, k } = P; const b = (q, x, y, w, h, s) => { q.beginPath(); q.moveTo(x + 24, y); q.lineTo(x + w - 24, y); q.quadraticCurveTo(x + w, y, x + w, y + 24); q.lineTo(x + w, y + h - 24); q.quadraticCurveTo(x + w, y + h, x + w - 24, y + h); if (s > 0) { q.lineTo(x + 96, y + h); q.lineTo(x + 44, y + h + 50); q.lineTo(x + 54, y + h); } else { q.lineTo(x + w - 54, y + h); q.lineTo(x + w - 44, y + h + 50); q.lineTo(x + w - 96, y + h); } q.lineTo(x + 24, y + h); q.quadraticCurveTo(x, y + h, x, y + h - 24); q.lineTo(x, y + 24); q.quadraticCurveTo(x, y, x + 24, y); q.closePath(); }; b(g, 36, 54, 220, 146, 1); g.fill(); pen(k, 7); b(k, 44, 62, 220, 146, 1); k.stroke(); for (let i = 0; i < 3; i++) if (!P.t || P.t * 4 > i) k.fillRect(74, 100 + i * 28, i === 2 ? 90 : 156, 8); erase(k, q => { b(q, 156, 164, 206, 138, -1); q.fill(); }); erase(g, q => { b(q, 156, 164, 206, 138, -1); q.fill(); }); clip(P, q => b(q, 156, 164, 206, 138, -1), () => burin(P, 150, 160, 220, 200, () => .5, { step: 9, ang: -.7 })); pen(k, 7); b(k, 156, 164, 206, 138, -1); k.stroke(); },
    envelope(P) { const { g, k } = P; g.fillRect(36, 88, 316, 216); erase(g, q => { q.beginPath(); q.moveTo(48, 100); q.lineTo(200, 224); q.lineTo(352, 100); q.closePath(); q.fill(); }); clip(P, q => { q.beginPath(); q.moveTo(48, 308); q.lineTo(170, 200); q.lineTo(230, 200); q.lineTo(352, 308); q.closePath(); }, () => burin(P, 48, 196, 304, 116, (X, Y) => .28 + (Y - 200) / 260, { step: 9, ang: 0 })); pen(k, 7); rr(k, 48, 96, 304, 214); k.stroke(); k.beginPath(); k.moveTo(48, 98); k.lineTo(200, 226); k.lineTo(352, 98); k.stroke(); pen(k, 4); line(k, 48, 308, 166, 200); line(k, 352, 308, 234, 200); erase(k, q => { circle(q, 200, 226, 40); q.fill(); }); star(k, 200, 226, 39, 11, .3 + (P.t || 0) * TAU / 11); circle(k, 200, 226, 27); k.fill(); erase(k, q => star(q, 200, 226, 17, 5, -1.57)); },
    folder(P) { const { k } = P; const f = q => { q.beginPath(); q.moveTo(44, 330); q.lineTo(44, 92); q.lineTo(150, 92); q.lineTo(178, 126); q.lineTo(356, 126); q.lineTo(356, 330); q.closePath(); }; k.fillRect(86, 56, 226, 80); erase(k, q => { q.fillRect(94, 64, 210, 80); }); for (let i = 0; i < 3; i++) k.fillRect(188, 78 + i * 15, 96, 5); erase(k, q => { f(q); q.fill(); }); clip(P, f, () => burin(P, 44, 90, 312, 240, (X, Y) => clamp((X + Y - 250) / 500, 0, .8), { step: 9, ang: -.75 })); both(P, f); line(k, 44, 160, 356, 160); },
    bars(P) { const { g, k } = P; const h = [96, 158, 128, 236].map((v, i) => P.t ? v * (.8 + .2 * Math.cos((P.t - i * .25) * TAU)) + 0 : v); h.forEach((v, i) => { const x = 66 + i * 74; if (i === 3) { g.fillRect(x - 8, 322 - v, 56, v); } else burin(P, x, 330 - v, 56, v, () => [.3, .55, .85][i], { step: 8, ang: [0, .8, -.8][i] }); pen(k, 6); k.strokeRect(x, 330 - v, 56, v); }); pen(k, 7); line(k, 40, 330, 372, 330); pen(k, 5); line(k, 46, 60, 46, 340); for (let i = 0; i < 8; i++) line(k, 46, 84 + i * 31, i % 2 ? 34 : 28, 84 + i * 31); },
    ledger(P) { const { g, k } = P; g.fillRect(48, 98 + 48 * (P.t ? Math.floor(P.t * 5) : 1) - 12, 296, 48); g.fillRect(48, 60, 84, 280); pen(k, 7); k.strokeRect(56, 66, 296, 280); k.fillRect(56, 66, 296, 40); pen(k, 4); for (let i = 1; i < 5; i++) line(k, 56, 106 + i * 48, 352, 106 + i * 48); line(k, 140, 106, 140, 346); line(k, 246, 106, 246, 346); for (let i = 0; i < 5; i++) { k.fillRect(74, 126 + i * 48, 44, 9); k.fillRect(160, 126 + i * 48, [60, 44, 66, 38, 56][i], 9); k.fillRect(266, 126 + i * 48, [40, 58, 30, 60, 48][i], 9); } },
    bell(P) { const { g, k } = P, sg = wv1(P) * .17; for (const q of [g, k]) { q.save(); q.translate(200, 46); q.rotate(sg); q.translate(-200, -46); } const b = q => { q.beginPath(); q.moveTo(200, 62); q.bezierCurveTo(286, 66, 284, 150, 292, 220); q.bezierCurveTo(296, 262, 322, 280, 336, 308); q.lineTo(64, 308); q.bezierCurveTo(78, 280, 104, 262, 108, 220); q.bezierCurveTo(116, 150, 114, 66, 200, 62); q.closePath(); }; clip(P, b, () => burin(P, 60, 60, 280, 250, shadeX(80, 240, .04, .95, .3), { step: 9, ang: 0 })); both(P, b); circle(k, 200 - wv1(P) * 26, 332, 26); k.fill(); pen(k, 11); circle(k, 200, 46, 17); k.stroke(); g.restore(); k.restore(); pen(k, 5); for (const s of [-1, 1]) for (const r of [26, 50]) { k.beginPath(); k.arc(200 + s * 128, 150, r, s > 0 ? -.8 : Math.PI - .8, s > 0 ? .8 : Math.PI + .8); k.stroke(); } },
    target(P) { const { g, k } = P; circle(g, 184, 200, 132); g.fill(); erase(g, q => { circle(q, 192, 206, 92); q.fill(); }); pen(k, 7); circle(k, 192, 206, 140); k.stroke(); pen(k, 4); circle(k, 192, 206, 92); k.stroke(); burin(P, 100, 114, 184, 184, (X, Y) => { const d = Math.hypot(X - 192, Y - 206); return d > 92 || d < 44 ? 0 : .5; }, { step: 8, ang: .7 }); circle(k, 192, 206, 40); k.fill(); erase(k, q => { q.lineWidth = 26; line(q, 200, 198, 360, 38); }); const ar = P.t > .5 ? (1 - P.t) * 300 : 0; k.save(); k.translate(ar, -ar); pen(k, 11); line(k, 204, 194, 342, 56); poly(k, [[192, 206], [240, 186], [212, 158]]); k.fill(); poly(k, [[330, 68], [336, 26], [366, 0], [366, 34], [398, 34], [372, 62]]); k.fill(); k.restore(); },
    sieve(P) { const { g, k } = P; const b = q => { q.beginPath(); q.moveTo(48, 92); q.lineTo(352, 92); q.lineTo(236, 236); q.lineTo(236, 330); q.lineTo(164, 356); q.lineTo(164, 236); q.closePath(); }; clip(P, b, () => burin(P, 48, 90, 304, 270, (X, Y) => clamp(.1 + (X - 130) / 210 + (Y > 236 ? .1 : 0), .04, .95), { step: 9, ang: 1.1 })); both(P, b); erase(k, q => { q.beginPath(); q.ellipse(200, 92, 152, 30, 0, 0, TAU); q.fill(); }); pen(k, 7); k.beginPath(); k.ellipse(200, 92, 152, 30, 0, 0, TAU); k.stroke(); [[130, 44, 17], [192, 28, 21], [262, 48, 15]].forEach(([x, y, r], i) => { circle(k, x, y + (P.t ? 34 * Math.abs(wv1(P, i / 3) * .7) : 0), r); k.fill(); }); circle(g, 200, 384 - (P.t ? 24 * (1 - P.t) : 0), 15); g.fill(); },
    geese(P) { const { g, k } = P; circle(g, 264, 130, 92); g.fill(); const b = (x, y, s, f) => { f *= P.t ? Math.cos((P.t + x / 170) * TAU) * .6 + .5 : 1; k.save(); k.translate(x + wv1(P, y / 400) * 8, y); k.scale(s, s); k.rotate(-.16); k.beginPath(); k.moveTo(62, -4); k.bezierCurveTo(40, -10, 24, -8, 10, -10); k.bezierCurveTo(-2, -44 * f, -30, -62 * f, -62, -62 * f); k.bezierCurveTo(-46, -36 * f, -34, -20 * f, -26, -6); k.lineTo(-58, 4); k.bezierCurveTo(-30, 12, 10, 12, 30, 4); k.bezierCurveTo(44, 2, 54, 2, 62, -4); k.closePath(); k.fill(); k.beginPath(); k.moveTo(6, 0); k.bezierCurveTo(10, 30 * f, -6, 52 * f, -26, 60 * f); k.bezierCurveTo(-24, 36 * f, -26, 20 * f, -30, 4); k.closePath(); k.fill(); k.restore(); }; b(290, 104, 1.3, 1); b(196, 170, 1.12, .8); b(286, 226, 1.05, 1.1); b(104, 234, 1, 1); b(196, 312, .95, .7); b(60, 330, .7, 1); },
    flask(P) { const { g, k } = P; const b = q => { q.beginPath(); q.moveTo(160, 52); q.lineTo(160, 162); q.lineTo(74, 318); q.quadraticCurveTo(60, 356, 100, 358); q.lineTo(300, 358); q.quadraticCurveTo(340, 356, 326, 318); q.lineTo(240, 162); q.lineTo(240, 52); q.closePath(); }; g.save(); b(g); g.clip(); g.fillRect(40, 238, 320, 130); g.restore(); clip(P, b, () => burin(P, 60, 60, 280, 300, (X, Y) => clamp((X - 200 - (Y - 160) * .18) / 90, 0, .85), { step: 9, ang: 0 })); pen(k, 7); b(k); k.stroke(); k.fillRect(144, 38, 112, 18); pen(k, 4); line(k, 118, 238, 282, 238); for (let i = 0; i < 5; i++) line(k, 124 - i * 12, 262 + i * 19, 146 - i * 12, 262 + i * 19); for (const [x, y, r] of [[176, 300, 13], [214, 272, 9], [206, 324, 8], [196, 206, 8], [208, 180, 5]].map(([x, y, r], i) => P.t ? [x, 340 - ((340 - y) / 175 + P.t) % 1 * 175, r] : [x, y, r])) { erase(k, q => { circle(q, x, y, r); q.fill(); }); circle(k, x, y, r); pen(k, 3.4); k.stroke(); } },
    tick(P) { const { g, k } = P; circle(g, 192, 192, 158); g.fill(); poly(k, [[82, 214], [122, 168], [176, 226], [288, 92], [330, 128], [180, 312]]); k.fill(); },
    cross(P) { const { g, k } = P; circle(g, 192, 192, 158); g.fill(); poly(k, [[104, 144], [146, 102], [202, 158], [262, 98], [302, 140], [246, 200], [304, 258], [260, 302], [202, 246], [142, 306], [98, 262], [158, 202]]); k.fill(); }
  });
  /* a second folio: more large figures, all of them moving */
  Object.assign(FIG, {
    /* a nautilus: growth that keeps its form */
    shell(P) {
      const { g, k } = P, cx = 184, cy = 224, B = Math.log(2.9) / TAU, tm = TAU * 2.62, r0 = 176 / Math.exp(B * tm), rad = t => r0 * Math.exp(B * t), at2 = (t, r) => [cx + Math.cos(t) * r, cy + Math.sin(t) * r], t0 = P.t || 0, STEP = .3;
      const spiral = (q, a, b) => { for (let t = a; b > a ? t <= b : t >= b; t += b > a ? .06 : -.06) q.lineTo(...at2(t, rad(t))); };
      g.save(); g.translate(-8, -7); g.beginPath(); spiral(g, tm - TAU, tm); g.closePath(); g.fill(); g.restore();
      const inv = (x, y) => { const r = Math.hypot(x - cx, y - cy); let t = Math.atan2(y - cy, x - cx); while (t < 0) t += TAU; let n = t; while (n < tm - TAU + .001 && rad(n) < r) n += TAU; if (rad(n) < r) n += TAU; return [n, r]; };
      burin(P, 0, 30, 392, 364, (x, y) => { const [n, r] = inv(x, y); if (n > tm || r < 5) return 0; const ro = rad(n), ri = rad(n - TAU), f = (r - ri) / (ro - ri); return n > tm - 1.0 ? clamp(.95 - f * 1.1 - (tm - n) * .2, 0, .9) : clamp(.62 - f * .75 + .24 * Math.sin((n - t0 * STEP) / STEP * TAU), .02, .9); }, { step: 5, ang: .9 });
      pen(k, 3); k.beginPath(); spiral(k, TAU * .3, tm); k.stroke(); pen(k, 2.2); k.beginPath(); k.moveTo(...at2(tm, rad(tm))); k.quadraticCurveTo(...at2(tm - .16, (rad(tm) + rad(tm - TAU)) / 2), ...at2(tm, rad(tm - TAU))); k.stroke();
      for (let t = tm - 1.02 + t0 * STEP; t > 3; t -= STEP) { if (t > tm - .95) continue; const a = at2(t, rad(t)), b = at2(t - .1, rad(t - TAU)), c = at2(t - .3, (rad(t) + rad(t - TAU)) / 2); pen(k, 1.9); k.beginPath(); k.moveTo(...a); k.quadraticCurveTo(...c, ...b); k.stroke(); }
      pen(k, 1.3, [5, 5]); line(k, cx, cy, 384, 78); point(P, 384, 78, 'r', 0, -17); point(P, cx, cy, '', 0, 0);
    },
    /* a double helix: pairs, two things kept in step */
    helix(P) {
      const { g, k } = P, ph = (P.t || 0) * TAU, A = 92, X = (y, s) => 200 + s * A * Math.sin(y / 51 + ph), Z = (y, s) => s * Math.cos(y / 51 + ph), W = 24; g.fillRect(58, 128, 284, 138);
      for (let y = 14; y < 392; y += 15) { const a = X(y, 1), b = X(y, -1); if (Math.abs(a - b) < 34) continue; pen(k, 2.2); line(k, a, y, b, y); const m = (a + b) / 2; pen(k, 6); line(k, m - Math.abs(a - b) * .22, y, m, y); }
      const strand = (s, front) => { for (let y = 4; y < 396; y += 2) { const z = Z(y, s); if (front ? z <= 0 : z > 0) continue; const x = X(y, s), w = W * (.72 + .28 * Math.abs(z)); erase(k, q => q.fillRect(x - w / 2 - 4, y, w + 8, 2.4)); erase(g, q => q.fillRect(x - w / 2 - 4, y, w + 8, 2.4)); if (s > 0) k.fillRect(x - w / 2, y, w, 2.4); else { k.fillRect(x - w / 2, y, 3, 2.4); k.fillRect(x + w / 2 - 3, y, 3, 2.4); if (y % 8 < 3) k.fillRect(x - w / 2, y, w * .72, 2); } } }; strand(1, false); strand(-1, false); strand(1, true); strand(-1, true);
      pen(k, 1.4); line(k, 338, 60, 338, 60 + 51 * TAU); for (const y of [60, 60 + 51 * TAU]) line(k, 330, y, 346, y); letter(P, 'p', 356, 220, 18, true);
    },
    /* a suspension bridge: a connection, an integration */
    bridge(P) {
      const { g, k } = P, D = 246, T1 = 104, T2 = 296, top = 56, cab = x => x < T1 ? D - 14 - (D - 14 - top) * Math.pow((x + 40) / (T1 + 40), 1.7) : x > T2 ? D - 14 - (D - 14 - top) * Math.pow((440 - x) / (440 - T2), 1.7) : top + (D - 34 - top) * (1 - Math.pow((x - 200) / 96, 2)); circle(g, 200, 176, 122); g.fill(); erase(g, q => q.fillRect(0, D + 14, 400, 200));
      pen(k, 1.3); for (let x = -8; x <= 408; x += 12) if (Math.abs(x - T1) > 8 && Math.abs(x - T2) > 8) line(k, x, cab(x), x, D); pen(k, 3.4); k.beginPath(); for (let x = -20; x <= 420; x += 4) k.lineTo(x, cab(x)); k.stroke();
      for (const x of [T1, T2]) { erase(k, q => q.fillRect(x - 13, top - 14, 26, 290)); pen(k, 2.4); k.strokeRect(x - 11, top - 10, 22, D + 74 - top); burin(P, x - 11, top - 10, 22, D + 74 - top, X => (X - x + 11) / 22 * .9, { step: 4, ang: 0 }); erase(k, q => { for (const y of [top + 14, top + 74, top + 134]) q.fillRect(x - 5, y, 10, 40); }); pen(k, 1.6); for (const y of [top + 14, top + 74, top + 134]) k.strokeRect(x - 5, y, 10, 40); }
      k.fillRect(-20, D, 440, 7); k.fillRect(-20, D + 13, 440, 3); pen(k, 1.3); for (let x = -20; x < 420; x += 13) { line(k, x, D + 7, x + 6.5, D + 13); line(k, x + 6.5, D + 13, x + 13, D + 7); }
      for (let i = 0; i < 3; i++) { const x = -20 + ((i / 3 + (P.t || .1)) % 1) * 440; k.fillRect(x, D - 13, 26, 12); erase(k, q => q.fillRect(x + 4, D - 10, 5, 4)); }
      burin(P, -20, D + 66, 440, 74, (x, y) => clamp(.62 + .3 * Math.sin(x / 26 + y / 9 - (P.t || 0) * TAU) - (y - D - 66) / 130, .04, .9), { step: 6, ang: 0, wob: 1.4 });
    },
    /* a balance: a trade-off, a comparison */
    scales(P) {
      const { g, k } = P, a = -.13 + wv1(P) * .16, cx = 200, cy = 82, L = 142, E = s => [cx + s * Math.cos(a) * L, cy + s * Math.sin(a) * L]; circle(g, 290, 208, 84); g.fill();
      pen(k, 2.2); k.beginPath(); k.moveTo(192, 92); k.lineTo(186, 330); k.lineTo(214, 330); k.lineTo(208, 92); k.stroke(); burin(P, 188, 92, 24, 240, x => (x - 186) / 26, { step: 4.6, ang: 0 }); k.beginPath(); k.moveTo(110, 366); k.quadraticCurveTo(170, 352, 180, 330); k.lineTo(220, 330); k.quadraticCurveTo(230, 352, 290, 366); k.closePath(); k.fill();
      k.save(); k.translate(cx, cy); k.rotate(a); k.beginPath(); k.moveTo(-L - 6, -3); k.quadraticCurveTo(-60, -10, 0, -17); k.quadraticCurveTo(60, -10, L + 6, -3); k.lineTo(L + 6, 4); k.quadraticCurveTo(0, 9, -L - 6, 4); k.closePath(); k.fill(); poly(k, [[-5, -14], [0, -58], [5, -14]]); k.fill(); k.restore(); erase(k, q => { circle(q, cx, cy, 6); q.fill(); }); circle(k, cx, cy, 3); k.fill();
      pen(k, 1.3); k.beginPath(); k.arc(cx, cy, 64, -2.1, -1.04); k.stroke(); for (let i = -6; i <= 6; i++) { const q = -Math.PI / 2 + i * .085; line(k, cx + Math.cos(q) * 64, cy + Math.sin(q) * 64, cx + Math.cos(q) * (i % 3 ? 70 : 76), cy + Math.sin(q) * (i % 3 ? 70 : 76)); }
      for (const s of [-1, 1]) { const [x, y] = E(s); pen(k, 1.5); line(k, x, y, x - 50, y + 136); line(k, x, y, x + 50, y + 136); line(k, x, y, x, y + 134); k.beginPath(); k.moveTo(x - 58, y + 136); k.lineTo(x + 58, y + 136); k.bezierCurveTo(x + 44, y + 172, x - 44, y + 172, x - 58, y + 136); k.closePath(); erase(k, q => { q.beginPath(); q.moveTo(x - 58, y + 136); q.lineTo(x + 58, y + 136); q.bezierCurveTo(x + 44, y + 172, x - 44, y + 172, x - 58, y + 136); q.fill(); }); k.save(); k.clip(); burin(P, x - 60, y + 134, 120, 40, X => clamp((X - x + 40) / 90, .06, .95), { step: 4.6, ang: 0 }); k.restore(); pen(k, 2.4); k.stroke();
        if (s < 0) { for (const [dx, h, w] of [[-26, 40, 26], [6, 26, 22]]) { k.fillRect(x + dx, y + 136 - h, w, h); k.fillRect(x + dx + w / 2 - 4, y + 128 - h, 8, 9); } } else { burin(P, x - 26, y + 84, 52, 52, ball(x, y + 110, 26), { step: 4.4, ang: .6 }); pen(k, 2); circle(k, x, y + 110, 26); k.stroke(); } letter(P, s < 0 ? 'A' : 'B', x, y + 192, 18); }
    },
    /* an hourglass: a limit, a timeout */
    hourglass(P) {
      const { g, k } = P, q0 = ((P.t || 0) + .42) % 1, w = y => { const u = Math.abs(y - 200) / 146; return 9 + 88 * Math.pow(Math.sin(Math.min(1, u) * Math.PI / 2), 1.5); }, side = q => { q.beginPath(); for (let y = 54; y <= 346; y += 4) q.lineTo(200 - w(y), y); for (let y = 346; y >= 54; y -= 4) q.lineTo(200 + w(y), y); q.closePath(); };
      const yu = 80 + 112 * q0, yl = 346 - 108 * Math.sqrt(q0); g.save(); g.translate(-6, -4); side(g); g.clip(); g.beginPath(); g.moveTo(90, yu); g.quadraticCurveTo(200, yu + 18, 310, yu); g.lineTo(310, 200); g.lineTo(90, 200); g.fill(); g.beginPath(); g.moveTo(80, 356); g.quadraticCurveTo(170, yl + 26, 200, yl); g.quadraticCurveTo(230, yl + 26, 320, 356); g.fill(); g.restore();
      clip(P, side, () => { burin(P, 100, 54, 200, 292, (x, y) => clamp((x - 200) / w(y) * .9 - .1, 0, .85), { step: 6, ang: 0 }); burin(P, 100, 54, 200, 292, (x, y) => (y < 200 && y > yu + 8) || (y > yl + Math.abs(x - 200) * .9 && y > 200) ? .5 : 0, { mode: 'sand' }); }); pen(k, 3); side(k); k.stroke(); pen(k, 3.4, [3, 5]); line(k, 200, 196, 200, yl); pen(k, 2);
      for (const y of [34, 346]) { k.fillRect(82, y, 236, 20); erase(k, q => q.fillRect(88, y + 8, 224, 2)); } for (const x of [98, 302]) { pen(k, 2.2); for (let i = 0; i < 9; i++) { k.beginPath(); k.ellipse(x, 71 + i * 32.2, 7, 14.5, 0, 0, TAU); k.stroke(); } } erase(k, q => { q.lineWidth = 5; q.setLineDash([]); q.beginPath(); for (let y = 82; y < 160; y += 4) q.lineTo(200 - w(y) + 15, y); q.stroke(); });
    },
    /* a lighthouse: monitoring, a health check, a signal that repeats */
    beacon(P) {
      const { g, k } = P, c = Math.cos((P.t || 0) * TAU), s = Math.abs(c) < .16 ? .16 * Math.sign(c || 1) : c; g.beginPath(); g.moveTo(206, 84); g.lineTo(206 + s * 260, 84 - 66 * Math.abs(s) - 14); g.lineTo(206 + s * 260, 84 + 84 * Math.abs(s) + 14); g.closePath(); g.fill(); if (Math.abs(c) < .3) { circle(g, 200, 84, 54); g.fill(); }
      const tw = q => { q.beginPath(); q.moveTo(172, 116); q.lineTo(228, 116); q.lineTo(250, 330); q.lineTo(150, 330); q.closePath(); }; erase(k, q => { tw(q); q.fill(); }); clip(P, tw, () => { burin(P, 148, 110, 104, 224, (x, y) => (Math.floor((y - 116) / 43) % 2 ? .97 : clamp((x - 196) / 60, .02, .8)), { step: 4.6, ang: 0 }); }); pen(k, 2.6); tw(k); k.stroke(); k.fillRect(158, 108, 84, 9); pen(k, 2.2); k.strokeRect(178, 62, 44, 46); line(k, 200, 62, 200, 108); k.beginPath(); k.moveTo(170, 62); k.quadraticCurveTo(200, 20, 230, 62); k.closePath(); k.fill(); k.fillRect(198, 18, 4, 22); erase(k, q => { circle(q, 200, 84, 12); q.fill(); }); circle(k, 200, 84, 8); k.fill(); erase(k, q => { q.beginPath(); q.roundRect(191, 292, 18, 40, 9); q.fill(); });
      pen(k, 1.5, [.1, 7]); for (const r of [120, 150]) { k.beginPath(); k.arc(200, 84, r, s > 0 ? -.4 : Math.PI - .4, s > 0 ? .4 : Math.PI + .4); k.stroke(); }
      const rk = q => { q.beginPath(); q.moveTo(88, 366); q.lineTo(122, 330); q.lineTo(160, 336); q.lineTo(196, 322); q.lineTo(262, 332); q.lineTo(296, 344); q.lineTo(330, 366); q.closePath(); }; erase(k, q => { rk(q); q.fill(); }); clip(P, rk, () => burin(P, 80, 320, 260, 50, (x, y) => .45 + .4 * Math.sin(x / 17), { step: 5, ang: 1.1 })); pen(k, 2.2); rk(k); k.stroke(); burin(P, 0, 364, 400, 36, (x, y) => clamp(.6 + .35 * Math.sin(x / 21 - (P.t || 0) * TAU) - (y - 364) / 70, 0, .9), { step: 6, ang: 0, wob: 1.2 });
    },
    /* a balloon: scaling up, a release */
    balloon(P) {
      const { g, k } = P, by = wv1(P) * 9, cx = 200, cy = 156 + by, r = 126, n = 9, env = q => { q.beginPath(); q.moveTo(cx - 26, cy + 158); q.bezierCurveTo(cx - 58, cy + 112, cx - r, cy + 70, cx - r, cy); q.arc(cx, cy, r, Math.PI, 0); q.bezierCurveTo(cx + r, cy + 70, cx + 58, cy + 112, cx + 26, cy + 158); q.closePath(); }, gore = (q, i) => { const a = Math.sin((i / n - .5) * Math.PI), b = Math.sin(((i + 1) / n - .5) * Math.PI); q.beginPath(); q.moveTo(cx, cy - r); q.bezierCurveTo(cx + a * r * 1.05, cy - r * .95, cx + a * r * 1.25, cy + 40, cx + a * 28, cy + 158); q.lineTo(cx + b * 28, cy + 158); q.bezierCurveTo(cx + b * r * 1.25, cy + 40, cx + b * r * 1.05, cy - r * .95, cx, cy - r); q.closePath(); };
      g.save(); env(g); g.clip(); for (let i = 0; i < n; i += 2) { gore(g, i); g.fill(); } g.restore(); clip(P, env, () => { burin(P, cx - r, cy - r, r * 2, 290, (x, y) => { const u = (x - cx) / (r * (y > cy ? 1 - (y - cy) / 240 : 1)); return clamp(.08 + Math.pow(Math.max(0, u + .15), 1.6) * .85, 0, .92); }, { step: 5.4, ang: 0, warp: (x, y) => y - 22 * Math.sqrt(Math.max(0, 1 - ((x - cx) / r) ** 2)) }); pen(k, 1.8); for (let i = 1; i < n; i++) { gore(k, i); k.stroke(); } }); pen(k, 3); env(k); k.stroke(); k.fillRect(cx - 27, cy + 154, 54, 7);
      pen(k, 1.4); for (const x of [-24, -9, 9, 24]) line(k, cx + x, cy + 160, cx + x * .8, cy + 202); const b = q => { q.beginPath(); q.moveTo(cx - 24, cy + 202); q.lineTo(cx + 24, cy + 202); q.lineTo(cx + 19, cy + 236); q.lineTo(cx - 19, cy + 236); q.closePath(); }; clip(P, b, () => { burin(P, cx - 26, cy + 200, 52, 40, () => .4, { step: 5, ang: .78 }); burin(P, cx - 26, cy + 200, 52, 40, () => .4, { step: 5, ang: -.78 }); }); pen(k, 2.4); b(k); k.stroke(); pen(k, 1.4); k.beginPath(); k.moveTo(cx + 24, cy + 210); k.quadraticCurveTo(cx + 74, cy + 206, cx + 92, 398); k.stroke();
      pen(k, 1.4); for (const [x, y, w] of [[30, 74, 58], [330, 268, 60], [22, 300, 74]]) { const d = wv1(P, x / 400) * 12; line(k, x + d, y, x + w + d, y); line(k, x + 14 + d, y + 9, x + w + 16 + d, y + 9); }
    },
    /* a compass rose: routing, direction, configuration */
    rose(P) {
      const { g, k } = P, cx = 200, cy = 204; circle(g, cx - 8, cy - 8, 122); g.fill(); pen(k, 2); for (const r of [172, 158, 122]) { circle(k, cx, cy, r); k.stroke(); } for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; pen(k, i % 6 ? 1.1 : 3); line(k, cx + Math.cos(a) * 158, cy + Math.sin(a) * 158, cx + Math.cos(a) * (i % 2 ? 165 : 172), cy + Math.sin(a) * (i % 2 ? 165 : 172)); }
      const ray = (a, L, w) => { const c = Math.cos(a), s = Math.sin(a), T = [cx + c * L, cy + s * L]; for (const m of [-1, 1]) { const B = [cx + Math.cos(a + m * .7854) * w, cy + Math.sin(a + m * .7854) * w]; erase(k, q => { poly(q, [[cx, cy], T, B]); q.fill(); }); erase(g, q => { poly(q, [[cx, cy], T, B]); q.fill(); }); poly(k, [[cx, cy], T, B]); if (m > 0) k.fill(); else { k.save(); k.clip(); burin(P, cx - 160, cy - 160, 320, 320, () => .26, { step: 4.4, ang: a }); k.restore(); } pen(k, 1.8); poly(k, [[cx, cy], T, B]); k.stroke(); } };
      for (let i = 0; i < 4; i++) ray(i * Math.PI / 2 + Math.PI / 4, 112, 26); for (let i = 0; i < 4; i++) ray(i * Math.PI / 2, 154, 34); 'E S W N'.split(' ').forEach((t, i) => letter(P, t, cx + Math.cos(i * Math.PI / 2) * 188, cy + Math.sin(i * Math.PI / 2) * 188, 20));
      const a = -.9 + wv1(P) * .5 + wv1(P, .1) * .12; k.save(); k.translate(cx, cy); k.rotate(a); erase(k, q => { q.beginPath(); q.ellipse(0, 0, 128, 15, 0, 0, TAU); q.fill(); }); poly(k, [[0, -9], [122, 0], [0, 9]]); k.fill(); pen(k, 2); poly(k, [[0, -9], [-122, 0], [0, 9]]); k.stroke(); k.restore(); erase(k, q => { circle(q, cx, cy, 7); q.fill(); }); pen(k, 2); circle(k, cx, cy, 6); k.stroke();
    },
    /* a ship: containers, a deployment, something under way */
    boat(P) {
      const { g, k } = P, a = wv1(P) * .045; circle(g, 286, 122, 78); g.fill(); k.save(); k.translate(200, 280); k.rotate(a); k.translate(-200, -280 + wv1(P, .25) * 5);
      const hull = q => { q.beginPath(); q.moveTo(58, 262); q.lineTo(348, 262); q.quadraticCurveTo(332, 318, 292, 332); q.lineTo(112, 332); q.quadraticCurveTo(74, 312, 58, 262); q.closePath(); }, sail = (x, y, w, h, b) => q => { q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + b, y + h / 2, x + 4, y + h); q.lineTo(x + w + 8, y + h); q.quadraticCurveTo(x + w + b + 8, y + h / 2, x + w, y); q.closePath(); };
      for (const [x, y, h] of [[132, 60, 204], [214, 36, 228], [292, 84, 180]]) k.fillRect(x, y, 5, h); pen(k, 1.2); line(k, 216, 36, 40, 256); line(k, 216, 36, 372, 250); line(k, 134, 60, 24, 236);
      for (const [x, y, w, h] of [[98, 78, 66, 62], [92, 148, 78, 82], [176, 56, 74, 70], [168, 134, 90, 96], [264, 104, 56, 58], [258, 168, 68, 66]]) { const f = sail(x, y, w, h, 15); erase(k, q => { f(q); q.fill(); }); clip(P, f, () => burin(P, x, y, w + 30, h, X => clamp((X - x) / (w + 14) * .95 - .12, .02, .9), { step: 4.8, ang: Math.PI / 2, warp: X => X })); pen(k, 2); f(k); k.stroke(); }
      erase(k, q => { hull(q); q.fill(); }); clip(P, hull, () => burin(P, 56, 260, 296, 76, (x, y) => clamp(.4 + (y - 262) / 110, 0, .95), { step: 5, ang: .03 })); pen(k, 2.8); hull(k); k.stroke(); erase(k, q => { for (let i = 0; i < 8; i++) { circle(q, 106 + i * 26, 283, 5.5); q.fill(); } }); pen(k, 1.5); for (let i = 0; i < 8; i++) { circle(k, 106 + i * 26, 283, 5.5); k.stroke(); } poly(k, [[217, 36], [258, 26], [217, 16]]); k.fill(); k.restore();
      erase(k, q => q.fillRect(-20, 322, 440, 90)); erase(g, q => q.fillRect(-20, 322, 440, 90)); burin(P, -10, 318, 420, 82, (x, y) => clamp(.6 + .42 * Math.sin(x / 24 + Math.sin(y / 11) * 1.6 - (P.t || 0) * TAU) - (y - 318) / 150, 0, .95), { step: 7, ang: 0, wob: 1.6 });
    },
    /* a snow crystal: a hash, uniqueness, one rule repeated */
    flake(P) {
      const { g, k } = P, rot = (P.t || 0) * TAU / 6 + .12, cx = 200, cy = 200, hx = (q, r, a = 0) => { q.beginPath(); for (let i = 0; i < 6; i++) q.lineTo(cx + Math.cos(i * TAU / 6 + a) * r, cy + Math.sin(i * TAU / 6 + a) * r); q.closePath(); }; hx(g, 128, rot); g.fill(); erase(g, q => { hx(q, 56, rot + TAU / 12); q.fill(); });
      k.save(); k.translate(cx, cy); k.rotate(rot); for (let i = 0; i < 6; i++) { k.save(); k.rotate(i * TAU / 6); pen(k, 7); line(k, 26, 0, 178, 0); poly(k, [[170, -9], [194, 0], [170, 9]]); k.fill(); for (const [r, L, w] of [[58, 34, 5], [88, 58, 5.5], [118, 46, 5], [146, 26, 4]]) for (const s of [-1, 1]) { pen(k, w); line(k, r, 0, r + Math.cos(1.047) * L, s * Math.sin(1.047) * L); pen(k, w * .6); if (L > 40) { const x = r + Math.cos(1.047) * L * .6, y = s * Math.sin(1.047) * L * .6; line(k, x, y, x + 17, y); } } erase(k, q => { q.lineWidth = 1.5; q.setLineDash([]); line(q, 34, 0, 172, 0); }); k.restore(); } k.restore();
      erase(k, q => { hx(q, 38, rot); q.fill(); }); pen(k, 3); hx(k, 38, rot); k.stroke(); k.save(); hx(k, 32, rot); k.clip(); burin(P, 160, 160, 80, 80, () => .45, { step: 5, ang: .5 }); k.restore(); pen(k, 1.4, [.1, 6.5]); circle(k, cx, cy, 196); k.stroke();
    },
    /* a cut stone: immutability, a type, a value */
    gem(P) {
      const { g, k } = P, V = { a: [96, 104], b: [160, 82], c: [244, 82], d: [306, 104], e: [48, 168], f: [134, 168], h: [200, 176], i: [268, 168], j: [354, 168], z: [200, 366] }, F = ['a b f', 'b c h', 'c d i', 'a e f', 'b f h', 'c h i', 'd i j', 'e f z', 'f h z', 'h i z', 'i j z']; [3, 1, 8, 6].forEach(i => { poly(g, F[i].split(' ').map(q => [V[q][0] - 6, V[q][1] - 5])); g.fill(); });
      F.forEach((f, i) => { const p = f.split(' ').map(q => V[q]), l = .5 + .46 * Math.sin(i * 1.9 + .6 + (P.t || 0) * TAU), x0 = Math.min(...p.map(q => q[0])), y0 = Math.min(...p.map(q => q[1])), x1 = Math.max(...p.map(q => q[0])), y1 = Math.max(...p.map(q => q[1])); k.save(); poly(k, p); k.clip(); burin(P, x0, y0, x1 - x0, y1 - y0, () => clamp(l, .06, .9), { step: 5, ang: [.4, 1.3, -.6, .9, -1.1, .15, 1.0, -.35, .7, -.9, 1.2][i], wob: .25 }); k.restore(); pen(k, 2.4); poly(k, p); k.stroke(); });
      pen(k, 1.6); for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * .3, r = 150 + (i % 2) * 14 + wv1(P, i / 4) * 5; line(k, 200 + Math.cos(a) * r, 196 + Math.sin(a) * r, 200 + Math.cos(a) * (r + 24), 196 + Math.sin(a) * (r + 24)); } letter(P, 'A', 30, 168, 18); letter(P, 'B', 374, 168, 18); letter(P, 'C', 200, 388, 18);
    },
    /* a jellyfish: something asynchronous, drifting on its own time */
    jelly(P) {
      const { g, k } = P, pu = wv1(P), W = 118 + pu * 12, H = 116 - pu * 12, cx = 200, cy = 168, bell = q => { q.beginPath(); q.moveTo(cx - W, cy); q.bezierCurveTo(cx - W, cy - H * 1.34, cx + W, cy - H * 1.34, cx + W, cy); for (let i = 0; i < 8; i++) { const x = cx + W - i * W / 4; q.quadraticCurveTo(x - W / 8, cy + 24, x - W / 4, cy); } q.closePath(); };
      const ten = i => t => [cx + (i - 3.5) * W * .235 + Math.sin(t * 5 + i * 1.1 - (P.t || 0) * TAU) * (8 + 22 * t), cy + 8 + t * (170 + 40 * Math.sin(i * 2.4))]; for (let i = 0; i < 8; i++) { const f = ten(i); pen(k, i % 2 ? 1.6 : 3); k.beginPath(); for (let t = 0; t <= 1.001; t += .04) k.lineTo(...f(t)); k.stroke(); if (i % 2 === 0) for (let t = .12; t < 1; t += .09) { const [x, y] = f(t); circle(k, x, y, 3.6); k.fill(); } }
      for (const s of [-1, 1]) { const f = t => [cx + s * 20 + Math.sin(t * 7 - (P.t || 0) * TAU) * 15, cy + t * 150]; pen(g, 15); g.beginPath(); for (let t = 0; t <= 1; t += .05) g.lineTo(...f(t)); g.stroke(); }
      erase(k, q => { bell(q); q.fill(); }); erase(g, q => { bell(q); q.fill(); }); g.save(); g.translate(-7, -7); bell(g); g.fill(); g.restore(); clip(P, bell, () => burin(P, cx - W, cy - H - 10, W * 2, H + 40, (x, y) => { const u = (x - cx) / W; return clamp(.12 + Math.pow(Math.abs(u + .2), 1.7) * .85 + (y > cy - 14 ? .25 : 0), 0, .95); }, { step: 6, ang: 0, warp: (x, y) => { const u = (x - cx) / (W * .5 + (cy - y) * .35 + 30); return x - cx > -400 ? Math.atan(u) * 100 : 0; } })); pen(k, 3); bell(k); k.stroke(); for (const s of [-1, 1]) for (const d of [22, 52]) { pen(k, 1.8); k.beginPath(); k.ellipse(cx + s * d, cy - 46, 11, 20, s * .3, 0, TAU); k.stroke(); }
      for (const [x, y, r] of [[56, 70, 7], [344, 226, 9], [70, 300, 5], [330, 60, 5]]) { pen(k, 1.6); circle(k, x, y + pu * 8, r); k.stroke(); }
    },
    /* a spiral of stars: scale, a cluster, a population */
    galaxy(P) {
      const { g, k, R } = P, cx = 200, cy = 200, ro = (P.t || 0) * Math.PI; g.save(); g.translate(cx - 6, cy - 6); g.rotate(-.4); g.beginPath(); g.ellipse(0, 0, 92, 52, 0, 0, TAU); g.fill(); g.restore();
      const cs = Math.cos(-.4), sn = Math.sin(-.4); burin(P, 6, 26, 388, 348, (x, y) => { const X = (x - cx) * cs + (y - cy) * sn, Y = (-(x - cx) * sn + (y - cy) * cs) * 1.75, r = Math.hypot(X, Y); if (r > 196) return 0; const a = Math.atan2(Y, X), arm = Math.cos(2 * (a - Math.log(r + 8) * 2.5 + ro)); return clamp((r < 26 ? 1.5 : 0) + Math.pow(Math.max(0, arm), 2.4) * 1.5 * (1 - r / 205) + .05, 0, 1.55); }, { mode: 'sand' });
      for (let i = 0; i < 22; i++) star(k, R() * 400, R() * 400, (2.4 + R() * 6) * (P.t ? 1 + .5 * wv1(P, i * .17) : 1)); pen(k, 1.4, [.1, 6.5]); k.save(); k.translate(cx, cy); k.rotate(-.4); k.beginPath(); k.ellipse(0, 0, 192, 110, 0, 0, TAU); k.stroke(); k.restore(); pen(k, 1.4, [5, 5]); line(k, cx, cy, 366, 58); point(P, 366, 58, 'M', 0, -18);
    },
    /* a weave: threads, concurrency, interleaving */
    weave(P) {
      const { g, k } = P, n = 6, w = 40, gap = 16, o = 200 - (n * w + (n - 1) * gap) / 2, act = P.t ? Math.floor(P.t * n) : 2, sh = P.t ? (P.t * n) % 1 : 1;
      for (let i = 0; i < n; i++) { const x = o + i * (w + gap); pen(k, 2.2); line(k, x, 14, x, 386); line(k, x + w, 14, x + w, 386); burin(P, x, 14, w, 372, X => clamp((X - x) / w * .8 - .1, .03, .8), { step: 5, ang: 0 }); }
      for (let j = 0; j < n; j++) { const y = o + j * (w + gap), x1 = j === act ? 14 + 372 * sh : 386; const run = (f) => { for (let i = 0; i < n; i++) { if ((i + j) % 2) continue; const x = o + i * (w + gap); f(Math.max(14, x - gap - 1), Math.min(x1, x + w + gap + 1)); } if (j % 2) f(14, Math.min(x1, o - 1)); else f(Math.min(x1, o + n * (w + gap) - gap), x1); }; const seg = (a, b) => { if (b <= a) return; erase(k, q => q.fillRect(a, y - 3, b - a, w + 6)); if (j === act) { g.fillRect(a - 3, y - 3, b - a, w); } else if (j % 2) k.fillRect(a, y, b - a, w); else burin(P, a, y, b - a, w, () => .34, { step: 6, ang: .8 }); pen(k, 2.4); line(k, a, y, b, y); line(k, a, y + w, b, y + w); }; run(seg); }
      const y = o + act * (w + gap) + w / 2, x = 14 + 372 * sh; if (P.t) { erase(k, q => { q.beginPath(); q.ellipse(x, y, 34, 13, 0, 0, TAU); q.fill(); }); k.beginPath(); k.ellipse(x, y, 30, 10, 0, 0, TAU); k.fill(); }
    },
    /* a knot: coupling, dependencies, a cycle you cannot pull apart */
    knot(P) {
      const { g, k } = P, F = t => [200 + 58 * (Math.sin(t) + 2 * Math.sin(2 * t)), 214 - 58 * (Math.cos(t) - 2 * Math.cos(2 * t)), -Math.sin(3 * t)], N = 180, W = 44, seg = []; for (let i = 0; i < N; i++) { const t = i / N * TAU; seg.push([t, F(t + Math.PI / N)[2]]); } seg.sort((a, b) => a[1] - b[1]); const hot = (P.t || .08) * TAU;
      const st = (q, t, w, a = .5, b = 1.6) => { const d = TAU / N; q.lineWidth = w; q.lineCap = 'butt'; q.beginPath(); for (let i = -a; i <= b; i += .5) q.lineTo(...F(t + i * d).slice(0, 2)); q.stroke(); };
      k.setLineDash([]); g.setLineDash([]); for (const [t] of seg) { const on = ((t - hot) % TAU + TAU) % TAU < 1.35; erase(k, q => st(q, t, W + 11, 0, 1.05)); erase(g, q => st(q, t, W + 4, 0, 1.05)); st(k, t, W); erase(k, q => st(q, t, W - 6, .8, 1.9)); if (on) st(g, t, W - 4); const [x, y] = F(t), [x2, y2] = F(t + .01), a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2; pen(k, 1.5); const c = Math.cos(a), s = Math.sin(a), h = W / 2 - 3; k.beginPath(); k.moveTo(x + c * h, y + s * h); k.quadraticCurveTo(x + c * h * .5 + s * 7, y + s * h * .5 - c * 7, x + c * h * .12, y + s * h * .12); k.stroke(); }
    },
    /* an iceberg: what an abstraction hides */
    berg(P) {
      const { g, k } = P, WL = 142, b = wv1(P) * 5, T = [[150, WL + b], [174, 76 + b], [206, 38 + b], [232, 82 + b], [262, 96 + b], [282, WL + b]], U = [[108, WL + b], [312, WL + b], [342, 206 + b], [300, 284 + b], [226, 372 + b], [184, 344 + b], [112, 262 + b], [82, 192 + b]]; g.fillRect(14, WL + 6, 372, 236); erase(g, q => { poly(q, U); q.fill(); });
      const face = (p, d, a) => { const x0 = Math.min(...p.map(q => q[0])), y0 = Math.min(...p.map(q => q[1])), x1 = Math.max(...p.map(q => q[0])), y1 = Math.max(...p.map(q => q[1])); k.save(); poly(k, p); k.clip(); burin(P, x0, y0, x1 - x0, y1 - y0, () => d, { step: 5.4, ang: a, wob: .4 }); k.restore(); pen(k, 1.8); poly(k, p); k.stroke(); };
      face([T[0], T[1], T[2], [196, WL + b]], .1, .9); face([T[2], T[3], T[4], T[5], [196, WL + b]], .55, 1.1); const M = [206, 232 + b]; const O = U.map((_, i) => [U[i], U[(i + 1) % U.length], M]); [.12, .5, .7, .86, .7, .46, .3, .1].forEach((d, i) => face(O[i], d, [.2, .9, 1.2, -.8, .5, 1.0, -.5, .1][i])); pen(k, 3); poly(k, U); k.stroke(); pen(k, 2.6); poly(k, T); k.stroke();
      pen(k, 2.4); k.beginPath(); for (let x = 8; x <= 392; x += 4) k.lineTo(x, WL + 5 * Math.sin(x / 17 - (P.t || 0) * TAU)); k.stroke(); pen(k, 1.3); for (const x of [366]) { line(k, x, WL + 8, x, 372); for (let y = WL + 12; y < 372; y += 22) line(k, x - 5, y, x + 5, y); } letter(P, 'd', 384, 262, 18, true); letter(P, 'A', 128, 66, 18); letter(P, 'B', 62, 300, 18);
    },
    /* dominoes: a chain reaction, a cascade */
    domino(P) {
      const { g, k } = P, q0 = ((P.t || 0) + .5) % 1, n = 8, gy = 322; circle(g, 300, 150, 96); g.fill(); pen(k, 3); line(k, 4, gy, 396, gy); burin(P, 4, gy + 3, 392, 44, (x, y) => .5 - (y - gy) / 100, { step: 6, ang: .8 });
      for (let i = n - 1; i >= 0; i--) { const x = 34 + i * 42, a = i === n - 1 ? smooth(0, 1, q0 * 1.6 * 3.4 - i * .55) * 1.42 : smooth(0, 1, q0 * 1.6 * 3.4 - i * .55) * 1.12, H = 116, W = 24; k.save(); k.translate(x + W, gy); k.rotate(a); erase(k, q => q.fillRect(-W - 3, -H - 3, W + 6, H + 3)); if (i % 3 === 1) k.fillRect(-W, -H, W, H); else { pen(k, 2.6); k.strokeRect(-W, -H, W, H); pen(k, 1.6); line(k, -W, -H / 2, 0, -H / 2); for (const [px, py] of [[-12, -88], [-12, -34], [-17, -20], [-7, -48]].slice(0, 2 + i % 3)) { circle(k, px, py, 3); k.fill(); } for (let y = 8; y < H; y += 6) line(k, -6, -y, 0, -y); } k.restore(); }
      pen(k, 1.4, [.1, 6.5]); k.beginPath(); k.arc(120, gy, 168, -2.3, -.5); k.stroke(); arrow(k, 252, 226, 268, 250, 12);
    },
    /* a match: energy, cost, something used once */
    match(P) {
      const { g, k } = P, f = wv1(P), f2 = wv1(P, .3), fl = (q, s) => { q.beginPath(); q.moveTo(250, 196); q.bezierCurveTo(250 - 74 * s, 180, 250 - 66 * s, 112, 250 - 16 + f * 8, 90 + (1 - s) * 60); q.bezierCurveTo(250 - 6 + f2 * 6, 62 + (1 - s) * 96, 250 + 8 + f * 14, 36 + (1 - s) * 122 - f2 * 6, 250 + 6 + f2 * 16, 14 + (1 - s) * 130); q.bezierCurveTo(250 + 40 * s + f * 8, 60 + (1 - s) * 90, 250 + 78 * s, 120, 250 + 56 * s, 164); q.bezierCurveTo(250 + 40 * s, 190, 262, 196, 250, 196); q.closePath(); };
      fl(g, 1); g.fill(); pen(k, 2.6); fl(k, 1); k.stroke(); erase(g, q => { fl(q, .5); q.fill(); }); pen(k, 1.8); fl(k, .5); k.stroke(); clip(P, q => fl(q, 1), () => burin(P, 170, 10, 170, 190, (x, y) => clamp((x - 256) / 90, 0, .6), { step: 5, ang: -1.1 }));
      k.save(); k.translate(248, 176); k.rotate(2.36); erase(k, q => { q.beginPath(); q.ellipse(0, 0, 30, 21, 0, 0, TAU); q.fill(); }); k.beginPath(); k.ellipse(0, 0, 25, 16, 0, 0, TAU); k.fill(); pen(k, 2.4); k.strokeRect(22, -10, 236, 20); for (let i = 0; i < 4; i++) line(k, 26 + (i % 2) * 18, -5 + i * 4, 252 - i * 12, -5 + i * 4); k.fillRect(22, -10, 44, 20); k.restore();
      for (let i = 0; i < 11; i++) { const a = -Math.PI + i / 10 * Math.PI, r = 172 + (i % 2) * 14 + wv1(P, i / 5) * 6; pen(k, 1.7); line(k, 254 + Math.cos(a) * r * .8, 140 + Math.sin(a) * r * .74, 254 + Math.cos(a) * (r + 22) * .8, 140 + Math.sin(a) * (r + 22) * .74); }
    },
    /* an umbrella: a guard, a fallback, protection */
    umbrella(P) {
      const { g, k } = P, cx = 200, cy = 214, W = 160, n = 6, X = i => cx + W * Math.sin((i / n - .5) * Math.PI), can = q => { q.beginPath(); q.moveTo(cx - W, cy); q.bezierCurveTo(cx - W + 6, 40, cx + W - 6, 40, cx + W, cy); for (let i = n; i > 0; i--) q.quadraticCurveTo((X(i) + X(i - 1)) / 2, cy - 26, X(i - 1), cy); q.closePath(); }, pan = (q, i) => { q.beginPath(); q.moveTo(cx, 78); q.quadraticCurveTo(cx + (X(i) - cx) * .96, 96, X(i), cy); q.quadraticCurveTo((X(i) + X(i + 1)) / 2, cy - 26, X(i + 1), cy); q.quadraticCurveTo(cx + (X(i + 1) - cx) * .96, 96, cx, 78); q.closePath(); };
      for (let i = 0; i < 26; i++) { const x = 8 + (i * 61) % 388, y = ((i * 37 / 210 + (P.t || 0)) % 1) * 200 - 10, u = (x - cx) / W, top = Math.abs(u) < 1 ? cy - 136 * Math.pow(1 - u * u, .62) - 8 : 392; if (y > top - 22 && Math.abs(u) < 1) continue; pen(k, 2); line(k, x, y, x - 6, y + 20); } for (const x of [14, 386]) for (let i = 0; i < 5; i++) { const y = 200 + ((i / 5 + (P.t || 0)) % 1) * 180; pen(k, 2); line(k, x, y, x - 6, y + 20); }
      g.save(); g.translate(-6, -6); for (let i = 1; i < n; i += 2) { pan(g, i); g.fill(); } g.restore(); clip(P, can, () => burin(P, cx - W, 60, W * 2, 170, x => clamp(((x - cx) / W + .3) * .7, .04, .85), { step: 5, ang: 1.2 })); pen(k, 2); for (let i = 0; i < n; i++) { pan(k, i); k.stroke(); } pen(k, 3); can(k); k.stroke(); k.fillRect(cx - 3, 52, 6, 28); pen(k, 7); k.beginPath(); k.moveTo(cx, cy - 14); k.lineTo(cx, 344); k.arc(cx + 23, 344, 23, Math.PI, .2, true); k.stroke();
    },
    /* a flight of steps: levels, progress, a pipeline of stages */
    stairs(P) {
      const { g, k } = P, n = 6, w = 56, h = 46, x0 = 32, y0 = 372, q0 = ((P.t || 0) * n + 2.5) % n, st = Math.floor(q0), fr = q0 - st, bx = x0 + (st + fr) * w + w / 2 - w / 2 * 0, by = y0 - Math.min(n, st + 1) * h - Math.sin(fr * Math.PI) * 58 - fr * (st < n - 1 ? h : 0) - 17;
      for (let i = 0; i < n; i++) { const x = x0 + i * w, y = y0 - (i + 1) * h; if (i === st) g.fillRect(x - 5, y - 5, w, y0 - y + 3); burin(P, x, y, w, y0 - y, (X, Y) => clamp(.12 + (X - x) / w * .5 + (i % 2 ? .22 : 0), 0, .9), { step: 5.2, ang: i % 2 ? .8 : 0 }); erase(k, q => q.fillRect(x, y, w, 11)); pen(k, 2.6); k.strokeRect(x, y, w, y0 - y); line(k, x, y + 11, x + w, y + 11); letter(P, 'I II III IV V VI'.split(' ')[i], x + w / 2, y0 + 16, 15); }
      erase(k, q => { circle(q, bx, by, 19); q.fill(); }); burin(P, bx - 16, by - 16, 32, 32, ball(bx, by, 16), { step: 4.4, ang: .5 }); pen(k, 2.4); circle(k, bx, by, 16); k.stroke(); pen(k, 1.5, [.1, 6.5]); k.beginPath(); for (let i = 0; i < n - 1; i++) { for (let j = 0; j <= 8; j++) { const f = j / 8; k.lineTo(x0 + (i + f) * w + w * .5, y0 - (i + 1) * h - Math.sin(f * Math.PI) * 58 - f * h - 17); } } k.stroke();
    }
  });
  const ICON = { db: 'drum', server: 'cabinet', doc: 'page', user: 'person', browser: 'window', api: 'gateway', queue: 'shoal', model: 'eye', vector: 'contour', cache: 'jar', lock: 'padlock', key: 'key', clock: 'dial', cloud: 'cloud', search: 'loupe', gear: 'cog', code: 'card', chat: 'talk', msg: 'envelope', check: 'tick', cross: 'cross', warn: 'bell', folder: 'folder', chart: 'bars', table: 'ledger', endpoint: 'target', consumer: 'sieve', migration: 'geese', test: 'flask' };

  /* what each figure is for: the lesson model picks by these words, and so does the page when the model did not */
  const ART = {
    lens: ['a definition, focus, one thing seen through another, an overview', /\b(what|overview|lens|focus|definition|summary|picture|czym|co to|podsum|przegl|definic)/i],
    fern: ['branching, a tree, recursion, inheritance', /\b(tree|branch|recurs|inherit|fork|merge|git|drzew|gałę|rekur|dziedzicz)/i],
    moon: ['a hidden side, a result, a state seen in part', /\b(result|state|answer|wynik|stan|odpowied)/i],
    phases: ['time, schedules, order of events, retries', /\b(time|schedul|retry|timeout|cron|interval|backoff|async|await|czas|harmonogram|ponow|kolejno)/i],
    rings: ['history, versions, growth, a cache', /\b(cache|version|histor|migrat|log|event sourc|wersj|pamięć podr|dziennik)/i],
    contour: ['a space, distance, embeddings, search', /\b(vector|embed|distance|similar|search|space|cluster|rag|wektor|podobie|wyszuk|odległo|przestrze)/i],
    arcade: ['structure, architecture, services, modules', /\b(architect|structure|service|module|compon|api|endpoint|micro|system|usług|moduł|struktur|architekt)/i],
    eye: ['a model, attention, something that looks and decides', /\b(model|attention|llm|gpt|claude|neural|vision|agent|network|uwag|sieć neur)/i],
    moth: ['one form turned into another: parsing, mapping, serialization', /\b(transform|convert|pars|serializ|map|encod|refactor|przekszt|konwer|mapow|zamian)/i],
    shoal: ['messages, a queue, workers, many of the same thing', /\b(queue|message|worker|consum|publish|batch|broker|bus|stream|kolejk|wiadomo|konsum)/i],
    orrery: ['a loop, a cycle, scheduling, things that circle one centre', /\b(loop|cycle|iterat|repeat|orchestrat|poll|pętl|cykl|powtarz|orkiestr)/i],
    sound: ['a signal, events, voice, patterns that appear', /\b(signal|sound|voice|audio|pattern|frequen|event|sygnał|głos|dźwięk|wzorz|zdarze)/i],
    strata: ['layers, storage, depth, a database', /\b(layer|database|storage|sql|table|index|stack|entity|ef core|warstw|baz[ay]|tabel|indeks)/i],
    clock: ['one to many: broadcast, fan-out, publish and subscribe', /\b(broadcast|fan|subscri|spread|notif|distribut|rozsył|subskry|rozpros)/i],
    comet: ['speed, latency, a race, performance', /\b(fast|speed|latenc|perform|race|slow|throughput|szybk|wydajn|opóźn|wyścig)/i],
    pod: ['tokens, items in a list, chunks', /\b(token|item|list|chunk|array|sequence|collection|linq|element|fragment|lista|kolekcj|sekwenc)/i],
    key: ['access, secrets, checks, validation', /\b(auth|token valid|secret|password|permission|jwt|valid|check|guard|secur|lock|dostęp|hasł|uprawn|walid|bezpiecz)/i],
    comb: ['cells, partitions, shards, a store of parts', /\b(shard|partition|cell|split|pool|memory|heap|block|partycj|podział|pamię|blok)/i],
    shell: ['growth that keeps its form, scaling, recursion', /\b(grow|scal|recurs|spiral|expand|wzrost|skalow|rośnie|rekur)/i],
    helix: ['two things kept in step: pairs, replication, sync', /\b(pair|sync|replic|mirror|copy|backup|encod|synchron|replik|kopi|par[ay])/i],
    bridge: ['a connection, an adapter, an integration', /\b(connect|adapter|bridge|integrat|client|protocol|http|request|połącz|adapter|integrac|protok|żądan)/i],
    scales: ['a trade-off, a comparison, a balance of load', /\b(trade|compar|balanc|versus|vs|choose|load balanc|porówn|równoważ|wybór|kompromis)/i],
    hourglass: ['a limit, a timeout, waiting', /\b(timeout|limit|wait|expire|ttl|deadline|delay|limit|czeka|wygas|opóźn)/i],
    beacon: ['monitoring, health checks, a signal that repeats', /\b(monitor|health|observ|alert|log|trace|metric|poll|heartbeat|obserw|monitor|metryk)/i],
    balloon: ['a release, scaling up, a deployment', /\b(deploy|release|cloud|scale up|launch|rollout|wdroż|chmur|wydani)/i],
    rose: ['routing, direction, configuration, a choice of path', /\b(rout|direct|navigat|config|path|option|setting|trasow|konfigur|kierun|ścież)/i],
    boat: ['containers, transport, something under way', /\b(container|docker|ship|kubernet|transport|deliver|payload|kontener|dostar|przesył)/i],
    flake: ['a hash, uniqueness, one rule repeated', /\b(hash|unique|guid|uuid|id\b|identity|checksum|unikaln|skrót|tożsamo)/i],
    gem: ['immutability, a type, a value object', /\b(immutab|type|value|record|struct|object|class|entity|niezmien|typ|wartoś|obiekt|klas)/i],
    jelly: ['something asynchronous that drifts on its own time', /\b(async|await|task|background|promise|future|event loop|asynchron|zadani|w tle)/i],
    galaxy: ['scale, a cluster, many points around one centre', /\b(cluster|scale|million|big data|distribut|population|training|dataset|klast|rozprosz|milion|dane)/i],
    weave: ['threads, concurrency, interleaving', /\b(thread|concurren|parallel|interleav|lock|race|deadlock|wątk|współbież|równoleg|zakleszcz)/i],
    knot: ['coupling, dependencies, a cycle that will not come apart', /\b(depend|coupl|circular|inject|tangle|legacy|spaghetti|zależno|wstrzyk|sprzęż)/i],
    berg: ['what an abstraction hides, complexity under the surface', /\b(abstract|hidden|interface|complex|encapsul|leaky|under the hood|abstrak|ukryt|interfejs|złożon)/i],
    domino: ['a chain reaction, a cascade, a failure that spreads', /\b(cascad|chain|failure|crash|propagat|break|circuit|kaskad|łańcuch|awari|błęd|błąd)/i],
    match: ['energy, cost, something used once', /\b(cost|energy|once|dispos|garbage|token usage|burn|free|koszt|jednoraz|odśmiec|zużyc)/i],
    umbrella: ['a guard, a fallback, protection', /\b(guard|protect|fallback|safe|secur|exception|try|catch|resilien|ochron|zabezp|wyjąt|bezpiecz)/i],
    stairs: ['levels, progress, stages one after another', /\b(level|stage|step|progress|pipeline|phase|middleware|curriculum|poziom|etap|krok|postęp)/i]
  };
  const NAMES = Object.keys(ART);
  /* which figure tells this slide: the model's own pick, then the kind of live pictures it uses, then its words */
  const BYKIND = { loop: 'orrery', fan: 'clock', queue: 'shoal', layers: 'strata', split: 'comb', race: 'comet', time: 'phases', gate: 'key', graph: 'arcade', morph: 'moth', map: 'contour', seq: 'pod', funnel: 'contour', pipe: 'arcade' };
  function pick(text, kinds, seed, not) {
    const t = String(text || ''), sc = {}; for (const n of NAMES) { const m = t.match(new RegExp(ART[n][1].source, 'gi')); if (m) sc[n] = m.length; }
    (kinds || []).forEach(x => { const n = BYKIND[x]; if (n) sc[n] = (sc[n] || 0) + 1.6; });
    (not || []).forEach(n => { if (sc[n]) sc[n] *= .2; });
    const best = Object.entries(sc).sort((a, b) => b[1] - a[1])[0]; if (best && best[1] >= 1) return best[0];
    const free = NAMES.filter(n => !(not || []).includes(n)); return free[hash(seed || t) % free.length];
  }

  /* one figure printed into a canvas: x, y, size in the canvas's css pixels */
  function print(cv, list, o = {}) {
    const s = o.dpr || 1, W = cv.width, H = cv.height, out = cv.getContext('2d'); if (o.clear !== false) out.clearRect(0, 0, W, H);
    for (const it of list) {
      const G = canvas(W, H), K = canvas(W, H), g = G.getContext('2d'), k = K.getContext('2d'), z = (it.size || 400) / 400 * s;
      for (const q of [g, k]) { q.setTransform(z, 0, 0, z, it.x * s, it.y * s); if (it.rot) { q.translate(200, 200); q.rotate(it.rot); q.translate(-200, -200); } q.fillStyle = q.strokeStyle = '#000'; }
      PW = .95 * s / z;
      if (it.draw) it.draw({ g, k, s: z, R: rng(it.seed || 1) }); else FIG[it.fig]({ g, k, s: z, R: rng(it.seed || it.fig) });
      const gs = o.grain || s; out.drawImage(ink(G, it.color || C.green, { scale: gs, holes: it.holes }), 0, 0); out.drawImage(ink(K, it.ink || C.ink, { scale: gs, rough: .3, holes: .008, tone: 6 }), 0, 0);
    }
    return cv;
  }
  /* loose marks that tie a collage together: stars on a dashed line */
  const sky = (seed, pts, link) => ({ fig: 'sky', seed, draw: P => { const { k, R } = P; pts.forEach(p => star(k, p[0], p[1], p[2] || 6, 7, R() * 2)); if (link) { pen(k, 1.5, [7, 6]); k.lineCap = 'butt'; for (let i = 1; i < link.length; i++) { const a = pts[link[i - 1]], b = pts[link[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / L, v = (b[1] - a[1]) / L; line(k, a[0] + u * 13, a[1] + v * 13, b[0] - u * 13, b[1] - v * 13); } } for (let i = 0; i < 26; i++) { circle(k, R() * 400, R() * 400, .5 + R() * .9); k.fill(); } } });

  /* ---------- prints inside SVG: tiles of ink, stamps of figures, and the diagram press ---------- */
  const TILE = {};
  function tile(color, o = {}) { const key = color + (o.holes || ''); if (TILE[key]) return TILE[key]; const cv = canvas(256, 256), g = cv.getContext('2d'); g.fillRect(0, 0, 256, 256); ink(cv, color, { scale: 1.5, rough: .1, holes: o.holes == null ? .05 : o.holes, tone: 12 });
    const im = g.getImageData(0, 0, 256, 256), d = im.data; for (let i = 0; i < d.length; i += 4) { for (let c = 0; c < 3; c++) d[i + c] &= 252; d[i + 3] = d[i + 3] > 128 ? 255 : 40; } g.putImageData(im, 0, 0); return TILE[key] = cv.toDataURL('image/png'); }
  /* patterns every printed SVG can use; z is how many of its units make one css pixel */
  function defs(z = 1, A = C.green, B = INK.yellow) { const p = (id, c, o) => `<pattern id='${id}' patternUnits='userSpaceOnUse' width='${170 * z}' height='${170 * z}'><image href='${tile(c, o)}' width='${170 * z}' height='${170 * z}'/></pattern>`, st = 5 * z, L = (id, a, w, gap, c = C.ink) => `<pattern id='${id}' patternUnits='userSpaceOnUse' width='${gap * z}' height='${gap * z}' patternTransform='rotate(${a})'><rect width='${gap * z}' height='${w * z}' fill='${c}'/></pattern>`;
    return `<svg class='pxdefs' aria-hidden='true' width='0' height='0' style='position:absolute'><defs>${p('pxg', A)}${p('pxk', C.ink, { holes: .012 })}${p('pxr', C.red)}${p('pxb', B)}${p('pxc', C.shade, { holes: .02 })}${L('pxh', -45, 1.5, 4.6)}${L('pxl', 0, 1.3, 4)}${L('pxv', 90, 1.4, 4.4)}${L('pxt', 38, .9, 5.6)}<pattern id='pxd' patternUnits='userSpaceOnUse' width='${st * 1.3}' height='${st * 1.3}' patternTransform='rotate(32)'><circle cx='${st * .65}' cy='${st * .65}' r='${st * .3}' fill='${C.ink}'/></pattern>${['A', 'R'].map((n, i) => `<marker id='px${n}' viewBox='0 0 24 14' refX='19' refY='7' markerWidth='${21 * z}' markerHeight='${12.5 * z}' markerUnits='userSpaceOnUse' orient='auto-start-reverse'><path d='M24 7L1 .8Q7 4.5 7.6 7Q7 9.5 1 13.2Z' fill='${i ? C.red : C.ink}'/></marker>`).join('')}</defs></svg>`; }

  /* a figure as two transparent pictures: the flat ink and the line, so the ink can arrive on its own.
     With more than one frame both are strips, and the figure moves the way a flip book does */
  const STAMP = new Map();
  function stamp(fig, px, color, frames = 1, lc = C.ink) { const size = Math.max(36, Math.ceil(px / 16) * 16), key = fig + '|' + size + '|' + (color || '') + '|' + frames + '|' + lc; if (STAMP.has(key)) return STAMP.get(key);
    const dpr = size > 260 ? 1.5 : 2, W = Math.round(size * 1.12 * dpr), G = canvas(W * frames, W), K = canvas(W * frames, W), z = size / 400 * dpr, off = size * .06 * dpr; PW = 1.05 * dpr / z;
    for (let i = 0; i < frames; i++) { const g0 = frames > 1 ? canvas(W, W) : G, k0 = frames > 1 ? canvas(W, W) : K, g = g0.getContext('2d'), k = k0.getContext('2d'); for (const q of [g, k]) { q.setTransform(z, 0, 0, z, off, off); q.fillStyle = q.strokeStyle = '#000'; } FIG[fig]({ g, k, s: z, R: rng(fig), t: i / frames }); if (frames > 1) { G.getContext('2d').drawImage(g0, i * W, 0); K.getContext('2d').drawImage(k0, i * W, 0); } }
    const o = { flat: ink(G, color || C.green, { scale: 1.5, holes: size < 70 ? .03 : .05 }).toDataURL(), line: ink(K, lc, { scale: 1.5, rough: .25, holes: .006, tone: 6 }).toDataURL(), n: frames }; if (STAMP.size > 420) STAMP.delete(STAMP.keys().next().value); STAMP.set(key, o); return o; }
  const n1 = v => (+v).toFixed(1);
  /* svg text for a figure centred on x, y; the flat part carries class pl, the line part class kl.
     o: color, res (css pixels per unit), frames and dur for a moving one, flat (attributes and animation of the ink), noflat */
  function figure(fig, x, y, size, o = {}) { const N = o.frames || 1, s = stamp(fig, size * (o.res || 1), o.color, N, o.line), q = size * 1.12, X = n1(x - q / 2), Y = n1(y - q / 2), Q = n1(q), run = N > 1 ? `<animate attributeName='x' values='${Array.from({ length: N }, (_, i) => n1(-i * q)).join(';')}' calcMode='discrete' dur='${o.dur || 1.6}s'${o.begin ? ` begin='${o.begin}s'` : ''} repeatCount='indefinite'/>` : '',
      im = (href, cls, more = '', attr = '') => N > 1 ? `<g class='${cls}' ${attr}><svg x='${X}' y='${Y}' width='${Q}' height='${Q}' overflow='hidden'><image href='${href}' x='0' y='0' width='${n1(q * N)}' height='${Q}' preserveAspectRatio='none'>${run}</image></svg>${more}</g>` : `<image class='${cls}' href='${href}' x='${X}' y='${Y}' width='${Q}' height='${Q}' ${attr}>${more}</image>`;
    return `<g class='fig'>${o.noflat ? '' : im(s.flat, 'pl', o.flatAnim || '', o.flatAttr || '')}${im(s.line, 'kl')}</g>`; }

  /* a shape cut by hand: corners off by a little, edges with the tooth of the paper */
  function cut(pts, seed, amp = 1.1, seg = 8) { const R = rng(seed), q = pts.map(p => [p[0] + (R() - .5) * amp * 3, p[1] + (R() - .5) * amp * 3]); return 'M' + cutPts(q, R, amp, seg).map(p => n1(p[0]) + ' ' + n1(p[1])).join('L') + 'Z'; }
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const round = (cx, cy, rx, ry = rx, n = Math.max(20, Math.round((rx + ry) * .8))) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * rx, cy + Math.sin(i / n * TAU) * ry]);

  /* names in a diagram and the figure that shows them */
  const WORD = [
    [/\b(users?|clients?|customers?|people|person|human|viewer|you|użytkown\w*|klient\w*|człowiek\w*|osob\w*)\b/i, 'person'], [/\b(browser|web ?page|frontend|website|ui|przeglądark\w*|strona)\b/i, 'window'],
    [/\b(vector db|databases?|db|sql|postgres|orders db|store|storage|baz[ay]|tabel\w*)\b/i, 'drum'], [/\b(tables?|rows?|ledger|records?|dataset|wiersz\w*|rekord\w*)\b/i, 'ledger'], [/\b(cache|redis|memory|pamięć)\b/i, 'jar'],
    [/\b(queue|broker|bus|rabbitmq|kafka|stream|kolejk\w*)\b/i, 'shoal'], [/\b(loop|cycle|retry|pętl\w*|cykl\w*)\b/i, 'orrery'], [/\b(models?|llm|gpt|claude|agents?|ai|neural\w*|attention|sieć)\b/i, 'eye'], [/\b(vectors?|embeddings?|space|wektor\w*|przestrze\w*)\b/i, 'contour'],
    [/\b(search|retriev\w*|find|query|judge|review|evaluat\w*|inspect|szuk\w*|wyszuk\w*|zapytani\w*|oce\w*)\b/i, 'loupe'], [/\b(tools?|functions?|workers?|jobs?|engine|process\w*|handler|narzędzi\w*|funkcj\w*|silnik)\b/i, 'cog'], [/\b(goal|target|result|output|answer|cel|wynik\w*|odpowied\w*)\b/i, 'target'],
    [/\b(api|endpoint|gateway|route\w*|proxy|controller|kontroler\w*|bramk\w*)\b/i, 'gateway'], [/\b(server|host|backend|service|app|application|serwer\w*|usług\w*|aplikacj\w*)\b/i, 'cabinet'], [/\b(token|auth\w*|login|jwt|key|klucz\w*)\b/i, 'key'], [/\b(lock|secret|mutex|private|blokad\w*|sekret\w*)\b/i, 'padlock'],
    [/\b(messages?|e?mails?|events?|request|notification|wiadomoś\w*|zdarzen\w*|żądani\w*)\b/i, 'envelope'], [/\b(chat|prompt|conversation|question|dialog\w*|rozmow\w*|pytani\w*)\b/i, 'talk'], [/\b(code|class|method|compiler|kod\w*|klas\w*|metod\w*)\b/i, 'card'], [/\b(documents?|docs?|files?|text|page|plan|report|json|pdf|dokument\w*|plik\w*|tekst\w*)\b/i, 'page'],
    [/\b(time|timer|schedule|clock|latency|timeout|czas\w*|zegar\w*)\b/i, 'dial'], [/\b(cloud|azure|aws|cdn|internet|chmur\w*)\b/i, 'cloud'], [/\b(filter|valid\w*|guard|rerank\w*|filtr\w*|walidacj\w*)\b/i, 'sieve'], [/\b(chart|metrics?|score|stats?|loss|wykres\w*|metryk\w*)\b/i, 'bars'], [/\b(folder|repo\w*|project|katalog\w*|projekt\w*)\b/i, 'folder'],
    [/\b(tests?|experiment|testy?)\b/i, 'flask'], [/\b(error|warning|alert|alarm|risk|failure|błęd\w*|błąd|ryzyk\w*)\b/i, 'bell'], [/\b(chunks?|tokens|items?|elements?|fragment\w*|element\w*)\b/i, 'pod'], [/\b(tree|branch\w*|graph|drzew\w*|gałę\w*)\b/i, 'fern'], [/\b(layers?|warstw\w*)\b/i, 'strata']];
  const plain = t => String(t || '').replace(/([a-ząćęłńóśźż])([A-ZĄĆĘŁŃÓŚŹŻ])/g, '$1 $2').replace(/[_./()-]+/g, ' ');
  /* JS word boundaries are ASCII only, so Polish endings are matched on a copy padded with spaces */
  const B0 = '(?<![\\p{L}\\p{N}])', B1 = '(?![\\p{L}\\p{N}])';
  const uni = re => new RegExp(re.source.replace(/^\\b/, B0).replace(/\\b$/, B1).replace(/\\w\*/g, '\\p{L}*'), 'iu');
  WORD.forEach(w => { w[0] = uni(w[0]); });
  const named = t => { const q = plain(t), h = WORD.find(w => w[0].test(q)); return h ? h[1] : ''; };

  const NSV = 'http://www.w3.org/2000/svg';
  const mk = (tag, a, p) => { const e = document.createElementNS(NSV, tag); for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]); if (p) p.append(e); return e; };
  /* what a colour means in the lessons' shared palette: a main, b part, g good, r bad, n quiet, w text, d dark ground */
  const KIND = { '#ffb400': 'a', '#ffd36b': 'a', '#4d8dff': 'b', '#6ea8ff': 'b', '#19c37d': 'g', '#3ad69a': 'g', '#ff5a4f': 'r', '#ff9e94': 'r', '#ffffff': 'w', '#e8ebf0': 'w', '#d7dce3': 'w', '#c9d1db': 'w', '#a3acb9': 'n', '#8b95a5': 'n', '#7d8694': 'n', '#5d6675': 'n', '#454d5a': 'n', '#2f3846': 'n', '#3a4352': 'n', '#232a35': 'n', '#1b212b': 'n', '#161b24': 'd', '#11151c': 'd', '#0f141c': 'd', '#0b0e13': 'd', '#000000': 'd', '#2a2108': 'A', '#3a2d08': 'A', '#2b2208': 'A', '#0f1a2e': 'B', '#0d2a1d': 'G', '#2a1214': 'R' };
  function kindOf(c) { if (!c || c === 'none' || c === 'transparent') return ''; let h = String(c).trim().toLowerCase(); if (h === 'white') return 'w'; if (h === 'black') return 'd'; if (/^#[0-9a-f]{3}$/.test(h)) h = '#' + [...h.slice(1)].map(x => x + x).join(''); if (KIND[h]) return KIND[h]; if (!/^#[0-9a-f]{6}/.test(h)) return 'n';
    const [r, g, b] = rgb(h), mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx < 60) return 'd'; if (mx - mn < 40) return mx > 200 ? 'w' : 'n'; return r === mx ? (g > b + 40 ? 'a' : 'r') : g === mx ? 'g' : 'b'; }

  /* the diagram press: takes any drawing made in the shared palette and prints it.
     Boxes become cut paper, strokes become engraved lines, names get their figure, and every part keeps its data-s group,
     so the flat green can land exactly on the part the narrator is explaining */
  function diagram(svg, o = {}) {
    if (!svg || svg.dataset.px) return; svg.dataset.px = '1'; svg.classList.add('px');
    const vb = (svg.getAttribute('viewBox') || '0 0 800 450').split(/[\s,]+/).map(Number), VW = vb[2] || 800, VH = vb[3] || 450, z = VW / 800, inv0 = svg.getScreenCTM(); if (!inv0) return; const inv = inv0.inverse();
    const bb = e => { let b; try { b = e.getBBox(); } catch (_) { return null; } const m = e.getScreenCTM(); if (!m || !b) return null; const c = inv.multiply(m), P = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => [c.a * x + c.c * y + c.e, c.b * x + c.d * y + c.f]), xs = P.map(p => p[0]), ys = P.map(p => p[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; };
    const inside = (a, b, pad = 2) => a.x + a.w / 2 > b.x - pad && a.x + a.w / 2 < b.x + b.w + pad && a.y + a.h / 2 > b.y - pad && a.y + a.h / 2 < b.y + b.h + pad;
    const all = [...svg.querySelectorAll('rect,circle,ellipse,line,path,polyline,polygon,use,text')].filter(e => !e.closest('defs,marker,symbol,pattern,clipPath'));
    const nodes = [], solid = [], busy = []; let id = 0;
    const attr = (e, k) => { for (let q = e; q && q !== svg.parentNode; q = q.parentNode) { const v = q.getAttribute && q.getAttribute(k); if (v) return v; } return null; };
    for (const e of all) { const tag = e.tagName.toLowerCase(); if (tag === 'text' || tag === 'use') continue;
      const b = bb(e); if (!b) continue; const f = kindOf(attr(e, 'fill') || (tag === 'line' || tag === 'polyline' ? 'none' : '#000')), st = kindOf(attr(e, 'stroke')), sw = +attr(e, 'stroke-width') || 1, seed = Math.round(b.x * 7 + b.y * 13 + id++), g = mk('g', { class: 'pr' });
      const dash = attr(e, 'stroke-dasharray'), hasDash = dash && dash !== 'none', keep = [...e.children].filter(c => /^(animate|animateMotion|animateTransform|title)$/i.test(c.tagName)), tr = e.getAttribute('transform'); if (tr) g.setAttribute('transform', tr); if (e.getAttribute('opacity')) g.setAttribute('opacity', e.getAttribute('opacity'));
      if (tag === 'rect' && b.w > VW * .93 && b.h > VH * .9) { e.remove(); continue; }
      if (tag === 'rect' || tag === 'circle' || tag === 'ellipse') {
        const L = e.getBBox(); if (L.width < .5 || L.height < .5) { e.remove(); continue; }
        const small = Math.min(b.w, b.h) < 26 * z, amp = (small ? .5 : 1) * z, pts = tag === 'rect' ? box(L.x, L.y, L.width, L.height) : round(L.x + L.width / 2, L.y + L.height / 2, L.width / 2, L.height / 2), d = cut(pts, seed, amp, (tag === 'rect' ? 8 : 1e3) * z);
        let kind = st && st !== 'd' ? st : f; kind = { w: st ? 'a' : 'n', A: 'a', B: 'b', G: 'g', R: 'r', d: 'n' }[kind] || kind || 'n'; const bare = !st && f !== 'd';
        if (!st && f === 'd') { mk('path', { d, class: 'pp', fill: C.paper }, g); }
        else if (f === '' ) { mk('path', { d, class: 'pl band', fill: 'none', stroke: 'url(#pxg)', 'stroke-width': 9 * z }, g); mk('path', { d, class: 'kl', fill: 'none', stroke: kind === 'r' ? C.red : C.ink, 'stroke-width': (kind === 'n' ? 1.4 : 2.3) * z, 'stroke-dasharray': hasDash ? `${7 * z} ${5 * z}` : null }, g); }
        else { const off = small ? 1.6 * z : 5 * z; g.classList.add('k' + kind); mk('path', { d, class: 'ps', fill: C.sheet }, g); if (kind === 'b' && !small && !bare) mk('path', { d: tag === 'rect' ? `M${n1(L.x + L.width)} ${n1(L.y + 7 * z)}l${n1(8 * z)} ${n1(2 * z)}V${n1(L.y + L.height + 9 * z)}H${n1(L.x + 8 * z)}l${n1(-3 * z)} ${n1(-8 * z)}H${n1(L.x + L.width)}Z` : `M${n1(L.x + L.width * .94)} ${n1(L.y + L.height * .3)}A${n1(L.width / 2)} ${n1(L.height / 2)} 0 0 1 ${n1(L.x + L.width * .24)} ${n1(L.y + L.height * .95)}A${n1(L.width * .56)} ${n1(L.height * .56)} 0 0 0 ${n1(L.x + L.width * .94)} ${n1(L.y + L.height * .3)}Z`, class: 'hs', fill: 'url(#pxh)' }, g);
          mk('path', { d, class: 'pl', fill: `url(#px${kind === 'r' ? 'r' : 'g'})`, transform: `translate(${n1(-off)} ${n1(-off * .85)})` }, g); if (kind === 'b' || (kind === 'n' && bare)) mk('path', { d, class: 'pb', fill: `url(#px${kind === 'b' ? 'b' : 'c'})`, transform: `translate(${n1(-off)} ${n1(-off * .85)})` }, g); if (kind === 'g') mk('path', { d, class: 'pk', fill: 'url(#pxk)' }, g);
          if (!bare || kind === 'n') mk('path', { d, class: 'kl', fill: 'none', stroke: C.ink, 'stroke-width': (kind === 'n' ? 1.3 : small ? 1.7 : 2.4) * z, 'stroke-dasharray': hasDash ? `${7 * z} ${5 * z}` : null }, g);
          if (tag !== 'rect' && L.width > 110 * z) { const cx = L.x + L.width / 2, cy = L.y + L.height / 2, r = L.width / 2; let t = ''; for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, r1 = r + 7 * z, r2 = r + (i % 6 ? 11 : 17) * z; t += `M${n1(cx + Math.cos(a) * r1)} ${n1(cy + Math.sin(a) * r1 * L.height / L.width)}L${n1(cx + Math.cos(a) * r2)} ${n1(cy + Math.sin(a) * r2 * L.height / L.width)}`; } mk('path', { d: t, class: 'tk', stroke: C.ink, 'stroke-width': 1.1 * z, fill: 'none' }, g); } }
        keep.forEach(c => { if (/^title$/i.test(c.tagName)) g.append(c); }); e.replaceWith(g); if (b.w > 34 * z && b.h > 22 * z) { const it = { g, b, kind, bare: bare || f === '', round: tag !== 'rect', texts: [], icon: '' }; nodes.push(it); } else busy.push(b); if (!(f === '')) solid.push({ g, b, kind }); continue; }
      /* strokes and free shapes */
      const filled = f && !(tag === 'line'), seedR = rng(seed), src = tag === 'path' ? e.getAttribute('d') || '' : ''; let d = '';
      let len = 0; try { len = e.getTotalLength ? e.getTotalLength() : 0; } catch (_) { len = 0; }
      const one = tag !== 'path' || (src.match(/m/gi) || []).length === 1; if (len > 18 * z && one && len < 6000 * z) { const n = Math.max(2, Math.round(len / (9 * z))), P = []; for (let i = 0; i <= n; i++) { const p = e.getPointAtLength(len * i / n), end = i < 1 || i >= n - 1; P.push([p.x + (end ? 0 : (seedR() - .5) * .9 * z), p.y + (end ? 0 : (seedR() - .5) * .9 * z)]); } d = 'M' + P.map(p => n1(p[0]) + ' ' + n1(p[1])).join('L') + (filled || /z\s*$/i.test(src) || tag === 'polygon' ? 'Z' : ''); }
      else d = tag === 'path' ? src : tag === 'line' ? `M${attr(e, 'x1') || 0} ${attr(e, 'y1') || 0}L${attr(e, 'x2') || 0} ${attr(e, 'y2') || 0}` : 'M' + (e.getAttribute('points') || '').trim().replace(/\s+/g, 'L') + (tag === 'polygon' ? 'Z' : '');
      if (filled) { const k2 = { A: 'a', B: 'b', G: 'g', R: 'r', w: 'n' }[f] || f; if (k2 === 'd') { mk('path', { d, fill: C.sheet, class: 'ps' }, g); g.classList.add('kb'); mk('path', { d, class: 'pl', fill: 'url(#pxg)', transform: `translate(${-4 * z} ${-3 * z})` }, g); } else { mk('path', { d, class: 'pf', fill: `url(#px${{ a: 'g', r: 'r' }[k2] || 'k'})` }, g); } }
      if (st || !filled) { const quiet = st === 'n' || st === 'd', w = clamp(sw / z * .5, 1.3, 3) * z; const ms = e.getAttribute('marker-start'), me = e.getAttribute('marker-end'), mm = e.getAttribute('marker-mid'), M = st === 'r' ? 'url(#pxR)' : 'url(#pxA)';
        mk('path', { d, class: 'pl band', fill: 'none', stroke: 'url(#pxg)', 'stroke-width': w + 9 * z, 'stroke-linecap': 'butt', transform: `translate(0 ${2 * z})` }, g);
        mk('path', { d, class: 'kl', fill: 'none', stroke: st === 'r' ? C.red : C.ink, 'stroke-width': quiet ? 1.4 * z : w, 'stroke-dasharray': hasDash || (quiet && !me) ? `.1 ${6 * z}` : null, 'stroke-linecap': hasDash || quiet ? 'round' : 'butt', 'marker-start': ms ? M : null, 'marker-end': me ? M : null, 'marker-mid': mm ? M : null }, g);
        if (me && !ms && len > 46 * z && one) { const p = e.getPointAtLength(0); mk('circle', { cx: n1(p.x), cy: n1(p.y), r: 3.4 * z, fill: C.paper, stroke: st === 'r' ? C.red : C.ink, 'stroke-width': 1.5 * z, class: 'kl' }, g); } }
      e.replaceWith(g); if (len && !filled) { const n = Math.max(1, Math.ceil(len / (20 * z))); const m = g.querySelector('.kl'); if (m && one) for (let i = 0; i <= n; i++) { let p; try { p = m.getPointAtLength(len * i / n); } catch (_) { break; } busy.push({ x: p.x - 7 * z, y: p.y - 7 * z, w: 14 * z, h: 14 * z }); } else busy.push(b); } else busy.push(b); }
    /* words */
    const owner = b => { let best = null; for (const n of nodes) if (inside(b, n.b) && (!best || n.b.w * n.b.h < best.b.w * best.b.h)) best = n; return best; }, dark = b => { let best = null; for (const n of solid) if (inside(b, n.b) && (!best || n.b.w * n.b.h <= best.b.w * best.b.h)) best = n; return best; };
    for (const e of all) { if (e.tagName.toLowerCase() !== 'text' || !e.isConnected) continue; const t = e.textContent.trim(), k = kindOf(attr(e, 'fill') || '#fff'), fs = (+attr(e, 'font-size') || parseFloat(attr(e, 'font-size')) || 20) / z, wt = +attr(e, 'font-weight') || (attr(e, 'font-weight') === 'bold' ? 700 : 400), code = /\w\(|=>|::|[a-z][A-Z]\w|\w\.\w+\(|^\/[\w{]|_\w|<\w|[{};]/.test(t);
      e.classList.add('tx', code ? 'mo' : k === 'n' || k === 'd' && !wt ? 'it' : wt >= 600 && fs >= 22 ? 'di' : 'gr'); if (k === 'n') e.classList.add('q'); if (k === 'r') e.classList.add('bad'); if (code) e.setAttribute('font-size', n1(fs * .84 * z)); else if (e.classList.contains('it')) e.setAttribute('font-size', n1(Math.max(fs, 17) * z)); e.removeAttribute('fill'); e.removeAttribute('font-weight');
      const b = bb(e); if (!b) continue; const own = owner(b), dk = dark(b); if (dk && dk.kind === 'g') { e.classList.add('inv'); } if (!own || own.bare) e.classList.add('halo');
      if (own && !own.bare) { own.texts.push([t, e]); if (b.w > own.b.w - 14 * z) { const f = clamp((own.b.w - 16 * z) / b.w, .55, 1), was = +e.getAttribute('font-size') || fs * z; e.setAttribute('font-size', n1(was * f)); } own.free = Math.min(own.free == null ? 1e9 : own.free, 0); } busy.push(bb(e) || b); }
    /* pictograms become figures */
    const used = new Set();
    for (const e of all) { if (e.tagName.toLowerCase() !== 'use' || !e.isConnected) continue; const name = (e.getAttribute('href') || e.getAttribute('xlink:href') || '').replace(/^.*#/, ''), fig = ICON[name]; const x = +e.getAttribute('x') || 0, y = +e.getAttribute('y') || 0, w = +e.getAttribute('width') || 64 * z, h = +e.getAttribute('height') || w, b = bb(e) || { x, y, w, h }; if (!fig) { e.remove(); continue; }
      const own = owner(b); if (own) own.icon = fig; used.add(fig); const g = mk('g', { class: 'pr ic' }), q = Math.min(w, h) * 1.22; g.innerHTML = figure(fig, x + w / 2, y + h / 2, q / 1.0, { res: 1 / z, color: kindOf(attr(e, 'stroke')) === 'r' ? C.red : o.A, frames: o.frames, dur: 2.2 }); const tr = e.getAttribute('transform'); if (tr) g.setAttribute('transform', tr); if (e.children.length) g.append(...e.children); e.replaceWith(g); busy.push(b); }
    /* room for a figure beside its name: inside a tall box, else on the free side, tucked behind the paper's edge */
    if (o.figures !== false) { const hit = (r, skip) => busy.some(b => r.x < b.x + b.w + 5 * z && r.x + r.w > b.x - 5 * z && r.y < b.y + b.h + 5 * z && r.y + r.h > b.y - 5 * z) || nodes.some(n => n !== skip && r.x < n.b.x + n.b.w + 7 * z && r.x + r.w > n.b.x - 7 * z && r.y < n.b.y + n.b.h + 7 * z && r.y + r.h > n.b.y - 7 * z);
      const X0 = vb[0] - 34 * z, Y0 = vb[1] - 34 * z, X1 = vb[0] + VW + 34 * z, Y1 = vb[1] + VH + 34 * z; let left = 5;
      for (const n of nodes) { if (!left || n.bare || n.icon || !n.texts.length || n.b.w < 70 * z || n.b.h < 34 * z) continue; const lab = n.texts.map(t => t[0]).join(' '); let fig = named(n.texts[0][0]) || named(lab); if (!fig || used.has(fig)) continue;
        let put = null; for (let S = 190; S >= 74 && !put; S -= 8) { const s = S * z, { x, y, w, h } = n.b, tuck = 10 * z; const C2 = []; if (w > s + 14 * z && h > s + 14 * z) for (const f of [.62, .5, .74, .38]) C2.push([x + w / 2 - s / 2, y + (h - s) * f, 1]);
            C2.push([x + w / 2 - s / 2, y - s + tuck], [x + w / 2 - s / 2, y + h - tuck], [x - s + tuck, y + h / 2 - s / 2], [x + w - tuck, y + h / 2 - s / 2], [x + 4 * z, y - s + tuck], [x + w - s - 4 * z, y - s + tuck], [x + 4 * z, y + h - tuck], [x + w - s - 4 * z, y + h - tuck]);
            for (const [px, py, own] of C2) { if (px < X0 || py < Y0 || px + s > X1 || py + s > Y1) continue; const r = { x: px + s * .06, y: py + s * .06, w: s * .88, h: s * .88 }; if (own ? !hit(r, n) : !hit(r, n)) { put = [px + s / 2, py + s / 2, s, own]; break; } } }
        if (!put) continue; used.add(fig); left--; const g = mk('g', { class: 'pr nf' }); g.innerHTML = figure(fig, put[0], put[1], put[2], { res: 1 / z, color: used.size % 2 ? o.A : o.B, frames: o.frames, dur: 2.6 }); const m = n.g.getCTM(), r = svg.getCTM(); if (m && r) { const q = m.inverse().multiply(r); if (Math.abs(q.a - 1) + Math.abs(q.d - 1) + Math.abs(q.e) + Math.abs(q.f) > .5) g.setAttribute('transform', `matrix(${q.a} ${q.b} ${q.c} ${q.d} ${q.e} ${q.f})`); }
        if (put[3]) n.g.after(g); else n.g.before(g); busy.push({ x: put[0] - put[2] / 2, y: put[1] - put[2] / 2, w: put[2], h: put[2] }); } }
    return { busy, nodes, used: [...used], vb };
  }
  const css = `.px{overflow:visible}.px text{cursor:pointer;text-rendering:geometricPrecision}.tx{fill:${C.ink};font-family:'Schibsted Grotesk',system-ui,sans-serif}.di{font-family:Gloock,Georgia,serif;font-weight:400}.gr{font-weight:700}.it{font-family:'Libre Caslon Text',Georgia,serif;font-style:italic}.mo{font-family:'Spline Sans Mono',ui-monospace,monospace;font-weight:600}.inv{fill:${C.sheet}}.bad{fill:#b23a1a}.halo{paint-order:stroke;stroke:${C.paper};stroke-width:.3em;stroke-linejoin:round}
.pl,.pb,.pk,.kl,.hs,.ps,.tx{transition:opacity .3s,fill .3s}.pr>.pl{opacity:0}.ka>.pl,.kr>.pl{opacity:1}.pr>.band{opacity:0}.ic .pl,.nf .pl{opacity:1}
[data-s].on .pl{opacity:1;animation:inkin .5s cubic-bezier(.2,1.4,.4,1)}[data-s].on .pb,[data-s].on .pk{opacity:0}[data-s].on .inv{fill:${C.ink}}
[data-s].past .pl,[data-s].past .pb,[data-s].fut .pl,[data-s].fut .pb{opacity:0}[data-s].fut .pk{opacity:.12}[data-s].fut .kl,[data-s].fut .hs{opacity:.28}[data-s].fut .tx{opacity:.4}[data-s].fut .inv{fill:${C.ink}}[data-s].past .hs{opacity:.55}
@keyframes inkin{0%{opacity:0;translate:-9px -7px}55%{opacity:1;translate:2px 1px}100%{opacity:1;translate:0 0}}@media (prefers-reduced-motion:reduce){[data-s].on .pl{animation:none}.pl,.pb,.pk,.kl,.hs,.ps,.tx{transition:none}}`;

  return { C, INK, SETS, FIG, ART, ICON, NAMES, defs, tile, stamp, figure, cut, box, round, named, diagram, css, n1, pick, print, ink, canvas, rng, hash, sky, noise, cutPts, star };
})();
