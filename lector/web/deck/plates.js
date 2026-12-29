import { Press } from 'archlens:press'
import 'archlens:prints'

/* the moving pictures of the Collage look. A sentence gives a mechanism (a queue, a gate, a scene with steps);
   this press stages it: which engravings play the parts, on what ground, along what kind of line, carried by what
   kind of ticket, with what rhythm and in which two inks. The seed comes from the words, so the same sentence
   always gets the same print and two sentences almost never share one. */
const Plates = (() => {
  const { C, SETS, ICON, n1, cut, box, round, named, figure, rng, hash } = Press,
    W = 480,
    H = 240,
    TAU = Math.PI * 2;
  const XE = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
    mix = (a, b, t) => a + (b - a) * t;
  let K = null; // the print being made: inks, line and paper colours, random source, loop length

  /* ---------- words ---------- */
  const mc = document.createElement('canvas').getContext('2d'),
    WD = new Map();
  const FACE = {
    di: '400 100px Gloock,Georgia,serif',
    gr: '700 100px "Schibsted Grotesk",system-ui,sans-serif',
    it: 'italic 400 100px "Libre Caslon Text",Georgia,serif',
    mo: '600 100px "Spline Sans Mono",ui-monospace,monospace',
  };
  const wid = (t, fs, c = 'gr') => {
    const k = c + t;
    if (!WD.has(k)) {
      mc.font = FACE[c];
      WD.set(k, mc.measureText(t).width / 100);
    }
    return WD.get(k) * fs;
  };
  document.fonts && document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => WD.clear());
  const cutTo = (t, w, fs, c) => {
    t = String(t);
    if (wid(t, fs, c) <= w) return t;
    while (t.length > 2 && wid(t + '…', fs, c) > w) t = t.slice(0, -1);
    return t.trimEnd() + '…';
  };
  /* one line of text; w is the room it has. o: c face, a anchor, max size, min size, fill, halo, at (attributes) */
  function tx(x, y, t, o = {}) {
    t = String(t == null ? '' : t);
    if (!t) return '';
    const c = o.c || 'gr',
      max = o.max || 16,
      min = o.min || 11.5,
      w = o.w || 460;
    let fs = Math.min(max, w / (wid(t, 1, c) || 1));
    if (fs < min) {
      fs = min;
      t = cutTo(t, w, fs, c);
    }
    return `<text x='${n1(x)}' y='${n1(y)}' font-size='${n1(fs)}' dominant-baseline='central' text-anchor='${o.a || 'middle'}' class='tx ${c}${o.halo === false ? '' : ' halo'}' style='${o.fill ? `fill:${o.fill}` : `fill:${K.ln}`}' ${o.at || ''}>${XE(t)}${o.more || ''}</text>`;
  }
  const wrap = (t, w, fs, c) => {
    const o = [];
    let q = '';
    for (const s of String(t).split(/\s+/).filter(Boolean)) {
      if (q && wid(q + ' ' + s, fs, c) > w) {
        o.push(q);
        q = s;
      } else q = q ? q + ' ' + s : s;
    }
    if (q) o.push(q);
    return o;
  };
  /* a name under a figure: one line, or two when it is long */
  function name(x, y, t, w, o = {}) {
    const max = o.max || 15,
      c = o.c || 'gr';
    if (wid(t, max * 0.84, c) > w && /\s/.test(t)) {
      const l = wrap(t, w, max * 0.86, c);
      if (l.length === 2) return tx(x, y - max * 0.1, l[0], { ...o, w, max: max * 0.9 }) + tx(x, y + max * 0.86, l[1], { ...o, w, max: max * 0.9 });
    }
    return tx(x, y, t, { ...o, w, max });
  }

  /* ---------- time: everything on a plate runs on one loop of K.D seconds ---------- */
  function norm(p) {
    const D = K.D;
    p = p.map(([t, v]) => [clamp(t / D, 0, 1), v]).sort((a, b) => a[0] - b[0]);
    if (p[0][0] > 0) p.unshift([0, p[0][1]]);
    if (p[p.length - 1][0] < 1) p.push([1, p[p.length - 1][1]]);
    p[0][0] = 0;
    for (let i = 1; i < p.length; i++) if (p[i][0] <= p[i - 1][0]) p[i][0] = p[i - 1][0] + 0.0008;
    const m = p[p.length - 1][0];
    if (m > 1)
      p.forEach(q => {
        q[0] /= m;
      });
    p[p.length - 1][0] = 1;
    return p;
  }
  const kt = p => p.map(q => q[0].toFixed(4)).join(';');
  /* a value that changes over the loop: pairs of [second, value] */
  function an(attr, pairs, o = {}) {
    if (K.still) return '';
    const p = norm(pairs),
      m = o.mode || 'linear';
    return `<animate attributeName='${attr}' values='${p.map(q => q[1]).join(';')}' keyTimes='${kt(p)}' dur='${n1(K.D)}s'${m !== 'linear' ? ` calcMode='${m}'` : ''}${
      m === 'spline'
        ? ` keySplines='${p
            .slice(1)
            .map(() => '.45 0 .2 1')
            .join(';')}'`
        : ''
    } repeatCount='indefinite'/>`;
  }
  function tr(type, pairs, o = {}) {
    if (K.still) return '';
    const p = norm(pairs),
      m = o.mode || 'spline';
    return `<animateTransform attributeName='transform' type='${type}' values='${p.map(q => q[1]).join(';')}' keyTimes='${kt(p)}' dur='${n1(K.D)}s'${m !== 'linear' ? ` calcMode='${m}'` : ''}${
      m === 'spline'
        ? ` keySplines='${p
            .slice(1)
            .map(() => '.45 0 .2 1')
            .join(';')}'`
        : ''
    }${o.add ? " additive='sum'" : ''} repeatCount='indefinite'/>`;
  }
  /* off, and on in the given spans of time */
  const hold = (attr, base, spans, on) => {
    if (!spans.length) return '';
    const p = [[0, base]];
    spans
      .slice()
      .sort((a, b) => a[0] - b[0])
      .forEach(s => {
        p.push([s[0], s[2] == null ? on : s[2]], [s[1], base]);
      });
    return an(attr, p, { mode: 'discrete' });
  };
  const shown = (spans, body, o = {}) => (K.still ? (o.still === false ? '' : `<g>${body}</g>`) : `<g opacity='0'>${body}${hold('opacity', 0, spans, 1)}</g>`);
  /* a ticket that travels along a path between two moments; the rhythm of the print decides how it moves */
  function go(inner, path, t0, t1, o = {}) {
    if (K.still) return o.still ? `<g transform='translate(${o.still})'>${inner}</g>` : '';
    const end = o.until || t1 + 0.08,
      m = o.rhythm || K.rhythm;
    let p;
    if (m === 'step') {
      const n = Math.max(4, Math.round((t1 - t0) * 9));
      p = [[0, 0]];
      for (let i = 0; i <= n; i++) p.push([t0 + ((t1 - t0) * i) / n, i / n]);
    } else
      p = [
        [0, 0],
        [t0, 0],
        [t1, 1],
        [K.D, 1],
      ];
    const q = norm(p),
      mode = m === 'step' ? 'discrete' : m === 'glide' ? 'spline' : 'linear';
    return `<g opacity='0'><g>${inner}${o.wob !== false && m === 'step' ? `<animateTransform attributeName='transform' type='rotate' values='-3;2.4;-1.6;3' calcMode='discrete' dur='.5s' repeatCount='indefinite'/>` : ''}</g><animateMotion path='${path}' dur='${n1(K.D)}s' keyPoints='${q.map(x => (+x[1]).toFixed(3)).join(';')}' keyTimes='${kt(q)}' calcMode='${mode}'${
      mode === 'spline'
        ? ` keySplines='${q
            .slice(1)
            .map(() => '.5 0 .25 1')
            .join(';')}'`
        : ''
    }${o.turn ? " rotate='auto'" : ''} repeatCount='indefinite'/>${hold('opacity', 0, [[t0, end]], 1)}</g>`;
  }
  const dl = s => ` style='animation-delay:${s.toFixed(2)}s'`;

  /* ---------- drawing ---------- */
  const flat = (d, ink = 'a', more = '', attr = '') => `<path d='${d}' fill='url(#px${{ a: 'g', b: 'b', k: 'k', r: 'r', c: 'c' }[ink]})' ${attr}>${more}</path>`;
  const ln = (d, w = 1.6, o = {}) =>
    `<path d='${d}' fill='${o.fill || 'none'}' stroke='${o.c || K.ln}' stroke-width='${w}'${o.dash ? ` stroke-dasharray='${o.dash}'` : ''}${o.cap === false ? '' : " stroke-linecap='round'"} stroke-linejoin='round' ${o.at || ''}>${o.more || ''}</path>`;
  const dots = '.1 6.5',
    dash = '5 5';
  const hat = (d, o = {}) => `<path d='${d}' fill='url(#px${o.t || 'h'})' opacity='${o.o || 1}' ${o.at || ''}/>`;
  const seed = () => Math.floor(K.R() * 1e6);
  const slab = (x, y, w, h, amp = 0.8) => cut(box(x, y, w, h), seed(), amp, 9);
  const disc = (x, y, r, ry) => cut(round(x, y, r, ry || r, Math.max(24, Math.round(r * 1.2))), seed(), 0.32, 1e3);
  const star = (x, y, r, n = 7, rot = 0.3) => {
    let d = '';
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i * Math.PI) / n,
        q = i % 2 ? r * 0.3 : r;
      d += (i ? 'L' : 'M') + n1(x + Math.cos(a) * q) + ' ' + n1(y + Math.sin(a) * q);
    }
    return d + 'Z';
  };
  const point = (x, y, t, dx = 0, dy = -12) =>
    `<circle cx='${n1(x)}' cy='${n1(y)}' r='3.4' fill='${K.pp}' stroke='${K.ln}' stroke-width='1.5'/>` +
    (t ? `<text x='${n1(x + dx)}' y='${n1(y + dy)}' class='tx ca' font-size='12' text-anchor='middle' dominant-baseline='central' style='fill:${K.ln}'>${t}</text>` : '');
  const ticks = (x0, y, x1, n, h = 5, big = 5) => {
    let d = '';
    for (let i = 0; i <= n; i++) {
      const x = mix(x0, x1, i / n);
      d += `M${n1(x)} ${n1(y)}v${i % big ? h : h * 1.9}`;
    }
    return d;
  };
  /* an engraving in place; stamped = spans of time when its ink is down */
  function fig(f, x, y, s, o = {}) {
    const on = o.on;
    return figure(f, x, y, s, {
      res: K.res,
      line: K.ln,
      color: o.ink || K.A,
      frames: K.still || o.stillfig ? 1 : 8,
      dur: o.dur || 1.4 + (hash(f + n1(x)) % 9) / 10,
      flatAttr: on && !K.still ? "opacity='0'" : o.dry ? "opacity='0'" : '',
      flatAnim: on ? hold('opacity', 0, on, 1) : '',
      noflat: o.noflat,
    });
  }

  /* a line from p to q, bent by b, that stops short of what stands at either end */
  function wire(p, q, b = 0, rp = 0, rq = 0) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
      nx = -(q[1] - p[1]) / L,
      ny = (q[0] - p[0]) / L,
      m = [(p[0] + q[0]) / 2 + nx * b * L, (p[1] + q[1]) / 2 + ny * b * L],
      o = [];
    for (let i = 0; i <= 36; i++) {
      const t = i / 36,
        u = 1 - t;
      o.push([u * u * p[0] + 2 * u * t * m[0] + t * t * q[0], u * u * p[1] + 2 * u * t * m[1] + t * t * q[1]]);
    }
    const k = o.filter(z => Math.hypot(z[0] - p[0], z[1] - p[1]) > rp && Math.hypot(z[0] - q[0], z[1] - q[1]) > rq);
    return k.length > 2 ? k : o.slice(12, 25);
  }
  const D = pts => 'M' + pts.map(p => n1(p[0]) + ' ' + n1(p[1])).join('L');
  function head(pts, s = 8, c = K.ln) {
    const e = pts[pts.length - 1],
      f = pts[Math.max(0, pts.length - 4)],
      a = (Math.atan2(e[1] - f[1], e[0] - f[0]) * 180) / Math.PI;
    return `<path transform='translate(${n1(e[0])} ${n1(e[1])}) rotate(${n1(a)})' d='M0 0L${n1(-s * 1.6)} ${n1(-s * 0.52)}Q${n1(-s * 1.1)} 0 ${n1(-s * 1.6)} ${n1(s * 0.52)}Z' fill='${c}'/>`;
  }
  const ROUTE = {
    dotted: p => ln(D(p), 2.2, { dash: dots }) + head(p),
    ruled: p => ln(D(p), 1.5) + head(p) + `<circle cx='${n1(p[0][0])}' cy='${n1(p[0][1])}' r='3' fill='${K.pp}' stroke='${K.ln}' stroke-width='1.4'/>`,
    rail: p => ln(D(p), 7, { dash: '1.3 7', cap: false }) + ln(D(p), 1.3) + head(p, 9),
    wave: p => {
      const q = p.map((z, i) => {
        const a = p[Math.max(0, i - 1)],
          b = p[Math.min(p.length - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          s = Math.sin(i * 1.15) * 3.6 * (i > p.length - 5 ? 0 : 1);
        return [z[0] - ((b[1] - a[1]) / l) * s, z[1] + ((b[0] - a[0]) / l) * s];
      });
      return ln(D(q), 1.6) + head(p);
    },
    band: p => `<path d='${D(p)}' fill='none' stroke='url(#pxb)' stroke-width='11'/>` + ln(D(p), 1.4) + head(p),
    dashed: p => ln(D(p), 1.7, { dash: '7 5', cap: false }) + head(p),
    twin: p => ln(D(p), 5) + ln(D(p), 2.6, { c: K.pp }) + head(p, 10),
  };

  /* what carries a word along a line */
  function ticket(t, c = 'a', kind) {
    t = String(t || '');
    const ok = t === '✓',
      no = /^✗$/.test(t);
    if (!t || t === '•')
      return {
        s: K.token === 'star' ? `<path d='${star(0, 0, 11, 8)}' fill='${K.ln}'/>` : `${flat(disc(0, 0, 8), c === 'r' ? 'r' : 'a')}${ln(disc(0, 0, 8), 1.8)}`,
        w: 20,
      };
    kind = kind || K.token;
    const fs = 13,
      ww = Math.min(118, wid(t, fs)),
      w = ww + (kind === 'tag' ? 30 : 20),
      h = 24,
      x = -w / 2,
      y = -h / 2,
      dark = c === 'r',
      fill = dark ? 'r' : c === 'g' ? 'k' : c === 'b' ? 'b' : 'a',
      ink = c === 'g' ? C.sheet : dark ? '#fff' : C.ink;
    let d;
    if (kind === 'tag') d = `M${x} ${y + 7}L${x + 9} ${y}H${-x}V${-y}H${x + 9}L${x} ${-y - 7}Z`;
    else if (kind === 'stub') d = `M${x} ${y}H${-x}V-4A4 4 0 0 0 ${-x} 4V${-y}H${x}V4A4 4 0 0 0 ${x} -4Z`;
    else if (kind === 'pill') d = `M${x + 12} ${y}H${-x - 12}A12 12 0 0 1 ${-x - 12} ${-y}H${x + 12}A12 12 0 0 1 ${x + 12} ${y}Z`;
    else if (kind === 'flag') d = `M${x} ${y}H${-x + 5}L${-x - 3} 0L${-x + 5} ${-y}H${x}Z`;
    else d = slab(x, y, w, h, 0.6);
    const s = `<path d='${d}' fill='${C.sheet}'/>${flat(d, fill, '', c === 'g' ? '' : "transform='translate(-2.4 -2)'")}${ln(d, 1.7, { c: C.ink })}${kind === 'tag' ? `<circle cx='${n1(x + 11)}' cy='0' r='2.6' fill='${C.paper}' stroke='${C.ink}' stroke-width='1.2'/>` : ''}${tx(kind === 'tag' ? 5 : 0, 0.5, ok || no ? t : t, { w: ww + 2, max: fs, min: 10, halo: false, fill: ink })}`;
    return { s, w };
  }
  /* the verdict pinned on a part */
  function badge(t, x, y, spans, last) {
    const good = t === '✓',
      bad = /✗/.test(t) && t.length < 3;
    let s;
    if (good || (bad && t === '✗')) {
      const d = disc(0, 0, 11.5);
      s = flat(d, good ? 'k' : 'r') + (good ? ln('M-5 .5L-1.5 4.5L6 -4.5', 2.8, { c: C.sheet }) : ln('M-4.5 -4.5L4.5 4.5M4.5 -4.5L-4.5 4.5', 2.8, { c: '#fff' }));
    } else {
      const w = Math.max(23, Math.min(86, wid(t, 12.5) + 14)),
        d = slab(-w / 2, -11, w, 22, 0.5),
        r = /✗|≠/.test(t);
      s = `${flat(d, r ? 'r' : 'k')}${tx(0, 0.5, t, { w: w - 8, max: 12.5, min: 9.5, halo: false, fill: C.sheet })}`;
      x = Math.min(x, W + 14 - w / 2);
    }
    const g = `<g transform='translate(${n1(x)} ${n1(y)}) rotate(${n1((K.R() - 0.5) * 12)})'>${s}</g>`;
    return K.still ? (last ? g : '') : shown(spans, g);
  }

  /* ---------- grounds: the second ink, drawn before anything else ---------- */
  const drift = (a, b, body) =>
    K.still
      ? body
      : `<g>${body}<animateTransform attributeName='transform' type='translate' values='0 0;${a} ${b};0 0' dur='${7 + Math.floor(K.R() * 5)}s' calcMode='spline' keySplines='.4 0 .6 1;.4 0 .6 1' repeatCount='indefinite'/></g>`;
  const GROUND = {
    none: () => '',
    sun: () => {
      const x = 90 + K.R() * 300,
        r = 66 + K.R() * 34,
        y = 74 + K.R() * 80;
      return (
        drift(0, -8, flat(disc(x, y, r), 'b')) +
        (K.R() < 0.5 ? ln(`M${n1(x - r - 14)} ${n1(y)}A${n1(r + 14)} ${n1(r + 14)} 0 0 1 ${n1(x + r + 14)} ${n1(y)}`, 1.6, { dash: dots }) : '')
      );
    },
    half: () => {
      const x = 120 + K.R() * 240,
        r = 104 + K.R() * 40;
      return drift(0, 7, flat(`M${n1(x - r)} 252A${n1(r)} ${n1(r)} 0 0 1 ${n1(x + r)} 252Z`, 'b'));
    },
    strip: () => {
      const y = 74 + K.R() * 30,
        h = 62 + K.R() * 34;
      return flat(slab(-30, y, 540, h, 2.2), 'b');
    },
    column: () => {
      const w = 92 + K.R() * 60,
        x = K.R() < 0.5 ? 40 + K.R() * 60 : 300 - w / 2 + K.R() * 90;
      return flat(slab(x, -14, w, 268, 1.6), 'b');
    },
    corner: () => {
      const r = 170 + K.R() * 50,
        l = K.R() < 0.5,
        x = l ? -10 : 490;
      return (
        drift(l ? 6 : -6, 0, flat(`M${x} 250V${n1(250 - r)}A${n1(r)} ${n1(r)} 0 0 ${l ? 1 : 0} ${n1(l ? x + r : x - r)} 250Z`, 'b')) +
        ln(`M${x} ${n1(250 - r - 13)}A${n1(r + 13)} ${n1(r + 13)} 0 0 ${l ? 1 : 0} ${n1(l ? x + r + 13 : x - r - 13)} 250`, 1.6, { dash: dots })
      );
    },
    slope: () => {
      const a = 130 + K.R() * 60,
        b = 60 + K.R() * 60,
        f = K.R() < 0.5;
      return flat(
        cut(
          f
            ? [
                [-20, a],
                [500, b],
                [500, 256],
                [-20, 256],
              ]
            : [
                [-20, b],
                [500, a],
                [500, 256],
                [-20, 256],
              ],
          seed(),
          1.6,
          12,
        ),
        'b',
      );
    },
    sea: () => {
      let s = '';
      for (let i = 0; i < 6; i++) {
        const y = 196 + i * 9;
        let d = `M-60 ${y}`;
        for (let x = -60; x < 560; x += 40) d += `q10 ${-5 + i * 0.4} 20 0t20 0`;
        s += ln(d, 1.9 - i * 0.18, {
          dash: `${46 - i * 5} ${7 + i * 5}`,
          cap: false,
          more: K.still
            ? ''
            : `<animateTransform attributeName='transform' type='translate' values='0 0;${i % 2 ? 40 : -40} 0' dur='${4 + i * 0.7}s' repeatCount='indefinite'/>`,
        });
      }
      return flat(slab(-20, 200, 520, 56, 2), 'b') + s;
    },
    sky: () => {
      let s = '';
      const P = [];
      for (let i = 0; i < 15; i++) {
        const x = K.R() * W,
          y = K.R() * H,
          r = 3 + K.R() * 6;
        P.push([x, y]);
        s += `<path d='${star(x, y, r, 6 + (i % 3), K.R())}' fill='${K.ln}'${K.still ? '' : ` class='tw'${dl(K.R() * 2)}`}/>`;
      }
      P.sort((a, b) => a[0] - b[0]);
      return ln(D(P.filter((_, i) => i % 3 === 0)), 1.1, { dash: '4 5' }) + s;
    },
    arcs: () => {
      const x = K.R() < 0.5 ? 0 : W,
        y = K.R() < 0.5 ? -10 : 250;
      let s = '';
      [120, 172, 224, 276, 328].forEach((r, i) => {
        s += `<circle cx='${x}' cy='${y}' r='${r}' fill='none' stroke='${K.ln}' stroke-width='${i % 2 ? 1 : 1.7}'${i % 2 ? '' : ` stroke-dasharray='${dots}' stroke-linecap='round'`}/>`;
      });
      return flat(disc(x, y, 92), 'b') + s;
    },
    hills: () => {
      const y = 176,
        d1 = `M-20 256V${y + 20}Q60 ${y - 46} 150 ${y + 8}T330 ${y - 6}T500 ${y + 14}V256Z`,
        d2 = `M-20 256V${y + 50}Q90 ${y + 4} 210 ${y + 40}T500 ${y + 26}V256Z`;
      return flat(d1, 'b') + ln(d1, 1.7) + `<path d='${d2}' fill='${K.pp}'/>` + hat(d2) + ln(d2, 1.7);
    },
    lattice: () => {
      let d = '';
      for (let x = 24; x < W; x += 36) for (let y = 12; y < H; y += 36) d += `M${x - 3} ${y}h6M${x} ${y - 3}v6`;
      return ln(d, 1, { at: "opacity='.55'" }) + flat(slab(60 + K.R() * 260, 40 + K.R() * 60, 108, 108, 1.6), 'b');
    },
    rays: () => {
      const x = 90 + K.R() * 300,
        y = 120;
      let d = '';
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * TAU;
        d += `M${n1(x + Math.cos(a) * 92)} ${n1(y + Math.sin(a) * 92)}L${n1(x + Math.cos(a) * (i % 2 ? 118 : 150))} ${n1(y + Math.sin(a) * (i % 2 ? 118 : 150))}`;
      }
      return (
        flat(disc(x, y, 80), 'b') +
        `<g>${ln(d, 1.5)}${K.still ? '' : `<animateTransform attributeName='transform' type='rotate' values='${[0, 3, 6, 9].map(a => `${a} ${n1(x)} ${y}`).join(';')}' calcMode='discrete' dur='1.2s' repeatCount='indefinite'/>`}</g>`
      );
    },
    scraps: () => {
      let s = '';
      [
        [36, 40],
        [430, 60],
        [390, 206],
        [70, 200],
      ].forEach(([x, y], i) => {
        const w = 60 + K.R() * 60,
          h = 40 + K.R() * 50,
          d = cut(box(-w / 2, -h / 2, w, h), seed(), 2, 10);
        s += `<g transform='translate(${x} ${y}) rotate(${n1((K.R() - 0.5) * 40)})'>${i % 2 ? hat(d, { t: ['h', 'd', 'l'][Math.floor(K.R() * 3)], o: 0.8 }) : flat(d, 'b')}</g>`;
      });
      return s;
    },
    euclid: () => {
      const x = 80 + K.R() * 260,
        T = [
          [x, 214],
          [x + 176, 214],
          [x + 60, 40],
        ];
      return (
        flat(cut(T, seed(), 0.6, 14), 'b') +
        flat(disc(x + 176, 70, 40), 'c') +
        ln(`M${n1(x)} 214H${n1(x + 236)}M${n1(x + 60)} 40V226`, 1.5) +
        ln(`M${n1(x + 34)} 214A34 34 0 0 0 ${n1(x + 11)} 183`, 1.5)
      );
    },
    arch: () => {
      const x = 90 + K.R() * 300,
        r = 74 + K.R() * 24,
        d = `M${n1(x - r)} 252V${n1(40 + r)}A${n1(r)} ${n1(r)} 0 0 1 ${n1(x + r)} ${n1(40 + r)}V252Z`,
        e = `M${n1(x - r - 12)} 252V${n1(40 + r)}A${n1(r + 12)} ${n1(r + 12)} 0 0 1 ${n1(x + r + 12)} ${n1(40 + r)}V252`;
      return flat(d, 'b') + ln(e, 1.5);
    },
    ruler: () => ln(`M0 226H480`, 1.6) + ln(ticks(4, 226, 476, 59, 5, 5), 1.1, { cap: false }) + flat(disc(60 + K.R() * 360, 60 + K.R() * 40, 40 + K.R() * 26), 'b'),
    ringed: () => {
      const x = 120 + K.R() * 240;
      return (
        drift(6, 0, flat(disc(x, 118, 70), 'b')) +
        `<g transform='rotate(-16 ${n1(x)} 118)'><ellipse cx='${n1(x)}' cy='118' rx='134' ry='26' fill='none' stroke='${K.ln}' stroke-width='1.6'/><ellipse cx='${n1(x)}' cy='118' rx='148' ry='32' fill='none' stroke='${K.ln}' stroke-width='1.6' stroke-dasharray='${dots}' stroke-linecap='round'/></g>`
      );
    },
  };
  const GROUNDS = Object.keys(GROUND),
    CARRY = ['tag', 'stub', 'slip', 'pill', 'flag', 'star'],
    RHYTHM = ['step', 'glide', 'even'],
    ROUTES = Object.keys(ROUTE),
    DRESS = ['bare', 'medal', 'card', 'niche', 'plinth', 'stamp', 'solid'],
    CARD = ['open', 'open', 'open', 'open', 'block', 'label', 'night', 'tile'];

  /* ---------- a part on the stage ---------- */
  /* one thing has one picture: a figure that changes from drawing to drawing is a decoration, one that stays is a name */
  const ALT = { shoal: ['shoal', 'geese'], loupe: ['loupe', 'lens'], dial: ['dial', 'hourglass'], bars: ['bars', 'stairs'] };
  /* the figure of somebody from the cast, also when the label says it in a longer way: "second courier" is the courier */
  function mine(l) {
    const w = String(l).toLowerCase().trim();
    if (!w) return '';
    const last = n =>
        n
          .split(/[^\p{L}]+/u)
          .filter(x => x.length > 3)
          .pop() || '',
      at =
        K.own.find(([n]) => n === w || (w.length > 3 && n.slice(0, 5) === w.slice(0, 5))) ||
        K.own.find(([n]) => {
          const k = last(n);
          return k && w.split(/[^\p{L}]+/u).some(x => x.length > 3 && x.slice(0, 5) === k.slice(0, 5));
        });
    return at ? at[1] : '';
  }
  /* a figure that means something here, or none */
  const known = (l, icon) => mine(l) || (icon && (ICON[icon] || (Press.has(icon) && icon))) || named(l) || '';
  function cast(l, icon, i = 0) {
    const own = mine(l);
    if (own) return own;
    const f = (icon && ICON[icon]) || (icon && Press.has(icon) && icon) || named(l),
      a = f ? ALT[f] || [f] : [Press.mono(l)],
      key = f || 'any ' + l;
    if (K.cast[key]) return K.cast[key];
    const taken = Object.values(K.cast),
      at = f ? K.pick : Press.hash(String(l).toLowerCase().trim());
    for (let q = 0; q < a.length; q++) {
      const c = a[(at + q) % a.length];
      if (!taken.includes(c)) return (K.cast[key] = c);
    }
    return (K.cast[key] = a[at % a.length]);
  }
  /* x, y is the middle of the picture; the name stands under it. on: when the ink is down; bad: when it has failed */
  function part(n) {
    const { x, y, s, l, f } = n,
      r = s / 2,
      dress = n.dress || K.dress,
      w = n.w || s + 40,
      ly = y + r + (n.gap || 9);
    let o = '',
      inner = s;
    const A = { on: n.on, dur: n.dur, ink: n.ink };
    if (dress === 'medal') {
      const d = disc(x, y, r);
      o += `<path d='${d}' fill='${K.sh}'/>${ln(d, 2)}<circle cx='${n1(x)}' cy='${n1(y)}' r='${n1(r + 4)}' fill='none' stroke='${K.ln}' stroke-width='1.1'/>`;
      inner = s * 0.72;
    } else if (dress === 'card') {
      const d = slab(x - r, y - r, s, s, 0.8);
      o += hat(`M${n1(x + r)} ${n1(y - r + 5)}l5 2V${n1(y + r + 6)}H${n1(x - r + 6)}l-2 -6H${n1(x + r)}Z`) + `<path d='${d}' fill='${K.sh}'/>${ln(d, 1.9)}`;
      inner = s * 0.8;
    } else if (dress === 'niche') {
      const e = `M${n1(x - r)} ${n1(y + r)}V${n1(y)}A${n1(r)} ${n1(r)} 0 0 1 ${n1(x + r)} ${n1(y)}V${n1(y + r)}Z`,
        g = `M${n1(x - r - 5)} ${n1(y + r)}V${n1(y)}A${n1(r + 5)} ${n1(r + 5)} 0 0 1 ${n1(x + r + 5)} ${n1(y)}V${n1(y + r)}`;
      o += `<path d='${e}' fill='${K.sh}'/>${ln(e, 1.8)}${ln(g, 1.1)}`;
      inner = s * 0.74;
    } else if (dress === 'plinth') {
      const d = slab(x - r * 0.84, y + r - 9, r * 1.68, 9, 0.5);
      o += `<path d='${d}' fill='${K.sh}'/>${hat(d, { t: 'v' })}${ln(d, 1.6)}`;
      inner = s * 0.86;
    } else if (dress === 'stamp') {
      let d = '';
      const q = 7,
        m = Math.max(5, Math.round(s / q));
      const st = s / m;
      d = `M${n1(x - r)} ${n1(y - r)}`;
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ])
        for (let i = 0; i < m; i++) d += `q${n1((dx * st) / 2 - dy * 3)} ${n1((dy * st) / 2 + dx * 3)} ${n1(dx * st)} ${n1(dy * st)}`;
      o += `<path d='${d}Z' fill='${K.sh}' stroke='${K.ln}' stroke-width='1.3'/>`;
      const e = slab(x - r + 6, y - r + 6, s - 12, s - 12, 0.4);
      o += ln(e, 1.1);
      inner = s * 0.72;
    } else if (dress === 'solid') {
      const k = hash(l || f) % 4,
        d =
          k === 0
            ? disc(x, y, r * 0.94)
            : k === 1
              ? slab(x - r * 0.84, y - r * 0.84, s * 0.84, s * 0.84)
              : k === 2
                ? cut(
                    [
                      [x, y - r],
                      [x + r, y + r * 0.8],
                      [x - r, y + r * 0.8],
                    ],
                    seed(),
                    0.6,
                    12,
                  )
                : cut(round(x, y, r * 0.96, r * 0.96, 6), seed(), 0.5, 12);
      o +=
        `<path d='${d}' fill='${K.sh}'/>` + (n.on ? `<g${K.still ? '' : " opacity='0'"}>${flat(d, 'a')}${hold('opacity', 0, n.on, 1)}</g>` : flat(d, 'a')) + ln(d, 2.2);
      o += `<text x='${n1(x)}' y='${n1(y + (k === 2 ? r * 0.22 : 1))}' class='tx di' font-size='${n1(s * 0.46)}' text-anchor='middle' dominant-baseline='central' style='fill:${K.ln === C.ink ? C.ink : K.ln}'>${XE([...String(l || 'A')][0].toUpperCase())}</text>`;
      inner = 0;
    }
    const oy = dress === 'plinth' ? -5 : dress === 'niche' ? r * 0.1 : 0;
    if (inner) {
      if (n.bad) o += K.still ? flat(disc(x, y + oy, inner * 0.5), 'r') : shown(n.bad, flat(disc(x - 2, y + oy - 2, inner * 0.52), 'r'));
      o += fig(f, x, y + oy, inner, A);
    } else if (n.bad) o += shown(n.bad, flat(disc(x, y, r * 0.9), 'r') + ln(`M${n1(x - 9)} ${n1(y - 9)}l18 18m0 -18l-18 18`, 4, { c: '#fff' }));
    const shake =
      n.bad && !K.still
        ? tr(
            'translate',
            n.bad.flatMap(([a]) => [
              [a - 0.01, '0 0'],
              [a + 0.06, '-4 0'],
              [a + 0.13, '4 0'],
              [a + 0.2, '-3 0'],
              [a + 0.27, '0 0'],
            ]),
            { mode: 'linear' },
          )
        : '';
    return `<g class='pop'${dl(n.delay || 0)}><g>${o}${shake}</g>${l ? name(x, ly, l, w, { max: n.fs || 15 }) : ''}</g>`;
  }

  /* ---------- the stage: parts, lines between them, and steps played in order ---------- */
  function stage(sc, o = {}) {
    const N = sc.n,
      ix = {};
    N.forEach((x, i) => {
      ix[x.id] = i;
    });
    let P = N.map(x => x.xy);
    if (!P[0]) {
      const cs = N.map(x => x.at[0]),
        rs = N.map(x => x.at[1]),
        c0 = Math.min(...cs),
        c1 = Math.max(...cs),
        r0 = Math.min(...rs),
        r1 = Math.max(...rs),
        flip = K.flip && r1 > r0;
      const bow = K.bow && r1 === r0;
      P = N.map(x => [
        c1 > c0 ? 62 + ((x.at[0] - c0) / (c1 - c0)) * 356 : 240,
        r1 > r0 ? 40 + ((flip ? r1 - x.at[1] : x.at[1] - r0) / (r1 - r0)) * 146 : bow ? 112 + (Math.round(x.at[0] / 2) % 2 ? -22 : 20) : 108,
      ]);
    }
    /* how large each may be: as big as its neighbours and the names allow */
    const S = P.map((p, i) => {
        let g = 116;
        P.forEach((q, j) => {
          if (i === j) return;
          const dx = Math.abs(p[0] - q[0]),
            dy = Math.abs(p[1] - q[1]);
          if (dy < 60) g = Math.min(g, dx * 0.62);
          if (dx < 70) g = Math.min(g, dy - 26);
        });
        return clamp(Math.min(g, 2 * (p[1] + 14), 2 * (H - 14 - p[1])), 40, 112);
      }),
      eq = Math.min(...S),
      size = P.map((p, i) => Math.min(S[i], eq * 1.25));
    const room = P.map((p, i) => {
      let g = 150;
      P.forEach((q, j) => {
        if (i !== j && Math.abs(p[1] - q[1]) < 44) g = Math.min(g, Math.abs(p[0] - q[0]) - 8);
      });
      return Math.min(g, 2 * Math.min(p[0] + 26, W + 26 - p[0]));
    });
    /* the clock of the scene */
    const T = [];
    let gs = 0.5,
      ge = 0.5;
    const seg = K.rhythm === 'step' ? 0.95 : 0.88;
    sc.s.forEach(st => {
      const d = st.go ? (st.go.length - 1) * seg * (st.back ? 2 : 1) + 0.12 : st.hit ? 0.55 : 0.5,
        a = st.and ? gs : ge;
      if (!st.and) gs = a;
      T.push([a, a + d]);
      ge = Math.max(ge, a + d);
    });
    K.D = Math.max(3.2, ge + 1.5);
    const end = K.D - 0.12;
    const on = N.map(() => []),
      bad = N.map(() => []),
      marks = N.map(() => []),
      next = i => {
        for (let j = i + 1; j < sc.s.length; j++) if (!sc.s[j].and) return T[j][0];
        return end;
      };
    const G = {},
      edges = [];
    const wireOf = (a, b) => {
      const k = a < b ? a + '-' + b : b + '-' + a;
      if (!G[k]) {
        const [i, j] = a < b ? [a, b] : [b, a],
          dy = P[j][1] - P[i][1],
          dx = P[j][0] - P[i][0];
        let bn = K.route === 'ruled' || K.route === 'rail' ? 0 : (Math.abs(dy) < 8 ? (K.flip ? 0.2 : -0.2) : 0.14 * Math.sign(dy * dx || 1)) * (K.arc || 1);
        if (Math.abs(dy) < 30)
          for (let q = 0; q < P.length; q++)
            if (q !== i && q !== j && Math.abs(P[q][1] - P[i][1]) < 40 && P[q][0] > Math.min(P[i][0], P[j][0]) && P[q][0] < Math.max(P[i][0], P[j][0])) bn = -0.42;
        G[k] = wire(P[i], P[j], bn, size[i] / 2 + 7, size[j] / 2 + 7);
        edges.push(k);
      }
      return a < b ? G[k] : G[k].slice().reverse();
    };
    (sc.e || []).forEach(([a, b]) => wireOf(ix[a], ix[b]));
    let tok = '',
      shownStill = '';
    sc.s.forEach((st, i) => {
      const [a] = T[i];
      if (st.hit) {
        const j = ix[st.hit];
        (st.c === 'r' ? bad : on)[j].push([a, end]);
        return;
      }
      if (st.mark) {
        marks[ix[st.mark]].push([a, st.t]);
        return;
      }
      const run = st.back ? st.go.concat(st.go.slice(0, -1).reverse()) : st.go,
        id = run.map(x => ix[x]);
      on[id[0]].push([Math.max(0, a - 0.32), a + 0.1]);
      const k = ticket(st.t, st.c);
      for (let q = 1; q < id.length; q++) {
        const t0 = a + (q - 1) * seg + 0.06,
          t1 = a + q * seg;
        let w = wireOf(id[q - 1], id[q]);
        const last = q === id.length - 1;
        if (st.wait && last) w = w.slice(0, Math.max(3, Math.round(w.length * 0.6)));
        let until = t1 + 0.04;
        if (st.wait && last) {
          let c = 0,
            j = i + 1;
          for (; j < sc.s.length; j++) if (!sc.s[j].and && ++c >= st.wait) break;
          until = st.wait >= 99 || j >= sc.s.length ? end : T[j][0];
        }
        tok += go(k.s, D(w), t0, t1, { until });
        if (!(st.wait && last)) on[id[q]].push([t1, last ? Math.max(t1 + 0.5, next(i)) : t1 + 0.3]);
        if (i === 0 && q === 1) {
          const m = w[Math.round(w.length / 2)];
          shownStill = `<g transform='translate(${n1(m[0])} ${n1(m[1])})'>${k.s}</g>`;
        }
      }
    });
    const merge = a => {
      a.sort((x, y) => x[0] - y[0]);
      const o = [];
      for (const s of a) {
        const l = o[o.length - 1];
        if (l && s[0] <= l[1] + 0.05) l[1] = Math.max(l[1], s[1]);
        else o.push(s.slice());
      }
      return o;
    };
    let out = edges
      .map((k, i) => {
        const [a, b] = k.split('-').map(Number),
          first = sc.s.find(s => s.go && s.go.some((q, z) => z && ((ix[s.go[z - 1]] === a && ix[q] === b) || (ix[s.go[z - 1]] === b && ix[q] === a)))),
          rev = first && first.go.some((q, z) => z && ix[first.go[z - 1]] === b && ix[q] === a);
        return `<g class='in'${dl(0.1 + i * 0.06)}>${ROUTE[K.route](rev ? G[k].slice().reverse() : G[k])}</g>`;
      })
      .join('');
    N.forEach((x, i) => {
      out += part({
        x: P[i][0],
        y: P[i][1],
        s: size[i],
        w: room[i],
        l: x.l,
        f: cast(x.l, x.i, i),
        on: merge(on[i]),
        bad: bad[i].length ? bad[i] : null,
        delay: i * 0.07,
        dress: o.dress,
        fs: eq < 56 ? 13.5 : 15,
      });
    });
    out += tok || '';
    if (K.still) out += shownStill;
    N.forEach((x, i) =>
      marks[i].forEach(([a, t], j) => {
        out += badge(t, P[i][0] + size[i] * 0.42, P[i][1] - size[i] * 0.4, [[a, j + 1 < marks[i].length ? marks[i][j + 1][0] : end]], j === marks[i].length - 1);
      }),
    );
    return out;
  }
  const steps = (ids, item, back) => [{ go: ids, t: item, c: 'a' }].concat(back ? [{ go: ids.slice().reverse(), t: back, c: 'g' }] : []);
  const line = (labels, icons) => {
    const n = labels.length;
    return labels.map((l, i) => ({ id: 'n' + i, l, i: icons ? icons[i] : '', at: [(i * 4) / (n - 1), 1] }));
  };

  /* ================= stagings: several for every kind of sentence ================= */
  const S = {};
  /* ---- a chain of steps ---- */
  S.flow = {
    line: a => {
      const L = a.map(x => (typeof x === 'string' ? { l: x } : x)),
        n = line(
          L.map(x => x.l),
          L.map(x => x.i),
        );
      return stage({ n, s: [{ go: n.map(x => x.id), t: '', c: 'a' }] });
    },
    stairs: a => {
      const L = a.map(x => (typeof x === 'string' ? { l: x } : x)),
        n = L.length,
        w = 440 / n,
        h = 34;
      K.D = 1 + n * 1.0;
      let s = '';
      L.forEach((x, i) => {
        const X = 20 + i * w,
          y = 208 - i * h * (n > 3 ? 0.8 : 1),
          d = slab(X, y, w, 260 - y, 0.8),
          t0 = 0.4 + i * 0.95;
        s += `<g class='pop'${dl(i * 0.1)}><path d='${d}' fill='${K.sh}'/><g${K.still ? '' : " opacity='0'"}>${flat(d, 'a')}${hold('opacity', 0, [[t0, t0 + 0.95]], 1)}</g>${hat(slab(X, y + 32, w, 230 - y, 0.4), { t: ['h', 'v', 't', 'l'][i % 4], o: 0.8 })}${ln(d, 2)}${name(X + w / 2, y + 17, x.l, w - 12, { max: 17, c: 'di' })}${fig(cast(x.l, x.i, i), X + w / 2, y - 40, Math.min(78, w * 0.7), { on: [[t0, t0 + 0.95]] })}</g>`;
      });
      return s;
    },
  };
  S.scene = { stage: sc => stage(sc) };
  S.graph = {
    level: o => stage(levels(o)),
    stars: o => {
      const g = levels(o),
        E = g.e.map(([a, b]) => [g.n.findIndex(x => x.id === a), g.n.findIndex(x => x.id === b)]),
        cs = g.n.map(x => x.at[0]),
        c1 = Math.max(...cs, 1),
        P = g.n.map(x => [54 + (x.at[0] / c1) * 372, 38 + (x.at[1] / 2) * 158]),
        path = o.path;
      K.D = 1.4 + path.length * 0.8;
      let s = '';
      E.forEach(([a, b], i) => {
        const w = wire(P[a], P[b], 0, 15, 17),
          hot = path.some((q, z) => z && path[z - 1] === a && q === b);
        s += `<g class='in'${dl(0.2 + i * 0.05)}>${hot ? `<path d='${D(w)}' stroke='url(#pxb)' stroke-width='9' fill='none'/>` : ''}${ln(D(w), hot ? 2 : 1.3, hot ? {} : { dash: '4 5' })}${head(w, 7)}</g>`;
      });
      g.n.forEach((x, i) => {
        const [X, Y] = P[i],
          k = path.indexOf(i),
          t = 0.3 + k * 0.8,
          d = star(X, Y, 15, 9, 0.2),
          up = Y < 180;
        s += `<g class='pop'${dl(i * 0.07)}><path d='${disc(X, Y, 15)}' fill='${K.pp}'/>${k >= 0 ? `<g${K.still ? '' : " opacity='0'"}>${flat(disc(X, Y, 21), 'a')}${hold('opacity', 0, [[t, K.D - 0.2]], 1)}</g>` : ''}<path d='${d}' fill='${K.ln}'/><circle cx='${n1(X)}' cy='${n1(Y)}' r='3' fill='${K.pp}'/>${name(X, up ? Y + 29 : Y - 27, x.l, 118)}</g>`;
      });
      if (path.length > 1) for (let i = 1; i < path.length; i++) s += go(ticket('').s, D(wire(P[path[i - 1]], P[path[i]], 0, 8, 8)), 0.3 + (i - 1) * 0.8, 0.3 + i * 0.8);
      return s;
    },
  };
  function levels(o) {
    const n = o.nodes.length,
      E = o.edges,
      lev = Array(n).fill(-1),
      inc = Array(n).fill(0);
    E.forEach(e => inc[e[1]]++);
    for (let i = 0; i < n; i++) if (!inc[i]) lev[i] = 0;
    if (lev.every(l => l < 0)) lev[0] = 0;
    for (let k = 0; k < n; k++)
      E.forEach(([a, b]) => {
        if (lev[a] >= 0 && lev[b] < lev[a] + 1 && lev[a] < 3) lev[b] = lev[a] + 1;
      });
    for (let i = 0; i < n; i++) if (lev[i] < 0) lev[i] = 0;
    const C2 = Math.max(...lev) + 1,
      cols = [...Array(C2)].map(() => []);
    lev.forEach((l, i) => cols[l].push(i));
    const at = [];
    cols.forEach((c, ci) =>
      c.forEach((i, r) => {
        at[i] = [C2 > 1 ? (ci * 4) / (C2 - 1) : 2, c.length > 1 ? (r * 2) / (c.length - 1) : 1];
      }),
    );
    const p = o.path.filter((x, i, a) => !i || x !== a[i - 1]),
      ids = p.map(i => 'n' + i);
    return {
      n: o.nodes.map((l, i) => ({ id: 'n' + i, l, i: '', at: at[i] })),
      e: E.map(([a, b]) => ['n' + a, 'n' + b]),
      s: ids.length > 1 ? [{ go: ids, t: '', c: 'a' }] : E.slice(0, 5).map(([a, b]) => ({ go: ['n' + a, 'n' + b], t: '', c: 'a' })),
    };
  }
  /* ---- one to many ---- */
  S.fan = {
    stage: o => {
      const n = o.to.length,
        N = [{ id: 'f', l: o.from, i: '', at: [o.in ? 4 : 0, 1] }].concat(
          o.to.map((l, i) => ({ id: 't' + i, l, i: '', at: [o.in ? 0 : 4, n > 1 ? (i * 2) / (n - 1) : 1] })),
        );
      if (n === 4)
        N.slice(1).forEach((x, i) => {
          x.at = [(o.in ? 0 : 4) + (i % 2 ? (o.in ? 1.3 : -1.3) : 0), (i * 2) / 3];
        });
      return stage({ n: N, s: o.to.map((_, i) => ({ go: o.in ? ['t' + i, 'f'] : ['f', 't' + i], t: o.item || '', c: 'a', and: i > 0 })) });
    },
    rays: o => {
      const n = o.to.length,
        X = o.in ? 384 : 96,
        dir = o.in ? -1 : 1;
      K.D = 3.4;
      let s = '',
        t = '';
      const f = cast(o.from, '', 0);
      o.to.forEach((l, i) => {
        const y = 30 + (i * 180) / Math.max(1, n - 1),
          x2 = X + dir * 236,
          w = Math.min(150, wid(l, 15) + 30),
          d = `M${X} 116L${n1(x2)} ${n1(y - 15)}V${n1(y + 15)}Z`,
          c = slab(x2 - (dir > 0 ? 6 : w - 6), y - 15, w, 30, 0.7),
          cx = x2 + (dir > 0 ? w / 2 - 6 : 6 - w / 2);
        s += flat(d, i % 2 ? 'c' : 'b') + ln(`M${X} 116L${n1(x2)} ${n1(y)}`, 1.3, { dash: dash });
        t += `<g class='pop'${dl(0.15 + i * 0.1)}><path d='${c}' fill='${K.sh}'/><g${K.still ? '' : " opacity='0'"}>${flat(c, 'a')}${hold('opacity', 0, [[o.in ? 0 : 1.7, o.in ? 0.9 : K.D - 0.2]], 1)}</g>${ln(c, 1.9)}${tx(cx, y, l, { w: w - 14, max: 15, halo: false })}</g>${go(ticket(o.item || '').s, o.in ? `M${n1(x2)} ${n1(y)}L${X} 116` : `M${X} 116L${n1(x2)} ${n1(y)}`, 0.6, 1.7)}`;
      });
      return s + part({ x: X, y: 110, s: 104, w: 150, l: o.from, f, on: [[o.in ? 1.7 : 0.1, o.in ? K.D - 0.2 : 1.1]] }) + t;
    },
    tree: o => {
      const n = o.to.length,
        up = !o.in;
      K.D = 3.6;
      let s = '',
        tk = '';
      const bx = 240,
        by = 214;
      o.to.forEach((l, i) => {
        const x = 62 + (i * 356) / Math.max(1, n - 1),
          y = 66 + Math.abs(i - (n - 1) / 2) * 12,
          p = `M${bx} ${by}C${bx} ${by - 60} ${n1(x)} ${n1(y + 96)} ${n1(x)} ${n1(y + 46)}`,
          rp = `M${n1(x)} ${n1(y + 46)}C${n1(x)} ${n1(y + 96)} ${bx} ${by - 60} ${bx} ${by}`;
        s += `<path d='${p}' fill='none' stroke='url(#px${i % 2 ? 'c' : 'b'})' stroke-width='13'/>` + ln(p, 2);
        for (let q = 1; q < 5; q++) s += ln(`M${n1(mix(bx, x, q / 6) + (i - n / 2) * 3)} ${n1(mix(by - 30, y + 50, q / 5))}l${q % 2 ? 9 : -9} -7`, 1.4);
        tk +=
          part({
            x,
            y: y - 14,
            s: Math.min(62, 300 / n),
            w: 340 / n + 10,
            l,
            f: cast(l, '', i),
            on: [[up ? 1.6 + i * 0.12 : 0, up ? K.D - 0.2 : 0.8]],
            delay: 0.2 + i * 0.1,
            gap: 8,
            dress: 'bare',
          }) + go(ticket(o.item || '').s, up ? p : rp, 0.4 + i * 0.12, 1.6 + i * 0.12);
      });
      const w = Math.min(190, wid(o.from, 20, 'di') + 36),
        d = slab(bx - w / 2, by - 15, w, 34, 0.8);
      return s + tk + `<path d='${d}' fill='${K.sh}'/>${flat(d, 'a')}${ln(d, 2.1)}${tx(bx, by + 2, o.from, { w: w - 20, max: 20, c: 'di', halo: false, fill: C.ink })}`;
    },
  };
  /* ---- stages in a row ---- */
  S.pipe = {
    viaduct: o => {
      const n = o.stages.length,
        g = 420 / n,
        x0 = 30,
        y1 = 206,
        ty = 168,
        back = !!o.back,
        seg = 0.8,
        T1 = 0.4 + (n + 1) * seg * 0.8;
      K.D = back ? T1 * 2 + 0.6 : T1 + 1;
      let s = '',
        t = '';
      const deck = 62;
      s += ln(`M-10 ${deck - 7}H490M-10 ${deck}H490M-10 ${y1}H490`, 1.8) + hat(slab(-10, y1 + 2, 500, 12, 0.4), { t: 'h' });
      o.stages.forEach((l, i) => {
        const cx = x0 + g * (i + 0.5),
          w = Math.min(g * 0.74, 96),
          r = w / 2,
          top = deck + 32,
          d = `M${n1(cx - r)} ${y1}V${n1(top + r * 0.8)}A${n1(r)} ${n1(r * 0.8)} 0 0 1 ${n1(cx + r)} ${n1(top + r * 0.8)}V${y1}Z`,
          tm = 0.4 + ((cx + 40) / 560) * (T1 - 0.4),
          on = [[tm - 0.35, tm + 0.4]].concat(back ? [[T1 + 0.2 + ((440 - cx) / 560) * (T1 - 0.4), T1 + 0.9 + ((440 - cx) / 560) * (T1 - 0.4)]] : []);
        s += `<g class='in'${dl(i * 0.1)}><path d='${d}' fill='${K.sh}'/><g${K.still ? '' : " opacity='0'"}>${flat(d, 'a')}${hold('opacity', 0, [on[0]], 1)}</g>${hat(`M${n1(cx - r)} ${y1}V${n1(top + r * 0.8)}A${n1(r)} ${n1(r * 0.8)} 0 0 1 ${n1(cx - r * 0.3)} ${n1(top + 3)}V${y1}Z`, { t: 'v' })}${ln(d, 2.2)}${ln(`M${n1(cx - r - 6)} ${y1}V${n1(top + r * 0.8)}A${n1(r + 6)} ${n1(r * 0.8 + 6)} 0 0 1 ${n1(cx + r + 6)} ${n1(top + r * 0.8)}V${y1}`, 1.1)}${name(cx, deck + 15, l, g - 8, { max: 16 })}</g>`;
      });
      t = go(ticket(o.item).s, `M-60 ${ty}H540`, 0.4, T1, { still: `${x0 + g * 0.5} ${ty}`, rhythm: K.rhythm === 'glide' ? 'even' : K.rhythm });
      if (back) t += go(ticket(o.back, 'g').s, `M540 ${deck - 22}H-60`, T1 + 0.1, T1 * 2 - 0.2, { rhythm: K.rhythm === 'glide' ? 'even' : K.rhythm });
      return s + t;
    },
    belt: o => {
      const n = o.stages.length,
        y = 176,
        g = 400 / n,
        X = i => 40 + g * (i + 0.5),
        st = 1.05;
      K.D = 0.6 + n * st + (o.back ? 1.9 : 0.9);
      let s = '',
        p = [[0, 0]],
        L = 560,
        at = i => (X(i) + 40) / L;
      o.stages.forEach((l, i) => {
        const a = 0.5 + i * st;
        p.push([a, at(i - 1 < 0 ? 0 : i - 1)]);
        if (!i) p[p.length - 1][1] = 0;
        p.push([a + 0.5, at(i)], [a + st - 0.05, at(i)]);
      });
      const last = 0.5 + n * st;
      p.push([last, at(n - 1)], [last + 0.6, 1], [K.D, 1]);
      s += ln(`M16 ${y}H464A13 13 0 0 1 464 ${y + 26}H16A13 13 0 0 1 16 ${y}Z`, 2.1, { fill: K.sh });
      for (let i = 0; i < 9; i++) {
        const x = 24 + i * 54;
        s += `<g transform='translate(${x} ${y + 13})'><g>${ln(disc(0, 0, 8.5), 1.6)}${ln('M-6 0H6M0 -6V6', 1.4)}${K.still ? '' : `<animateTransform attributeName='transform' type='rotate' values='0;22;45;67;90' calcMode='discrete' dur='.8s' repeatCount='indefinite'/>`}</g></g>`;
      }
      o.stages.forEach((l, i) => {
        const a = 0.5 + i * st + 0.5,
          x = X(i),
          sz = Math.min(84, g * 0.8);
        s += `<g class='pop'${dl(i * 0.1)}><g>${ln(`M${n1(x)} -10V${n1(74 - sz / 2)}`, 5)}${ln(`M${n1(x)} -10V${n1(74 - sz / 2)}`, 2, { c: K.pp })}${fig(cast(l, '', i), x, 72, sz, { on: [[a, a + 0.5]] })}${tr(
          'translate',
          [
            [a - 0.12, '0 0'],
            [a + 0.1, '0 22'],
            [a + 0.32, '0 0'],
          ],
          { mode: 'spline' },
        )}</g>${name(x, 133, l, g - 8, { max: 16 })}</g>`;
      });
      if (!K.still) {
        const q = norm(p);
        s += `<g>${ticket(o.item).s}<animateMotion path='M-40 ${y - 14}H520' dur='${n1(K.D)}s' keyPoints='${q.map(z => z[1].toFixed(3)).join(';')}' keyTimes='${kt(q)}' calcMode='linear' repeatCount='indefinite'/></g>`;
      } else s += `<g transform='translate(${n1(X(0))} ${y - 14})'>${ticket(o.item).s}</g>`;
      if (o.back) s += go(ticket(o.back, 'g').s, `M500 ${y + 44}H-30`, last + 0.5, K.D - 0.1);
      return s;
    },
    stage: o => {
      const N = line(o.stages);
      return stage({
        n: N,
        s: steps(
          N.map(x => x.id),
          o.item,
          o.back,
        ),
      });
    },
  };
  /* ---- waiting in line ---- */
  S.queue = {
    line: o => {
      const n = o.items.length,
        y = 74,
        x0 = 118,
        x1 = 372;
      K.D = n * 1.5;
      let s = ln(`M20 ${y - 26}Q240 ${y - 6} 460 ${y - 26}`, 2) + ln(`M20 ${y + 26}Q240 ${y + 50} 460 ${y + 26}`, 1.2, { dash: '4 5' });
      const each = K.D / n;
      o.items.forEach((t, i) => {
        const k = ticket(t, 'a', 'stub'),
          b = -(n - 1 - i) * each,
          inner = `${ln('M0 -20V-12', 1.6)}<circle cy='-22' r='4.4' fill='${K.pp}' stroke='${K.ln}' stroke-width='1.8'/><g>${k.s}${K.still ? '' : `<animateTransform attributeName='transform' type='rotate' values='-4 0 -20;4 0 -20;-4 0 -20' dur='1.5s' begin='${n1(-i * 0.4)}s' repeatCount='indefinite'/>`}</g>`;
        s += K.still
          ? `<g transform='translate(${n1(x1 - (i * (x1 - x0)) / n)} ${y + 4})'>${inner}</g>`
          : `<g opacity='0'>${inner}<animateMotion path='M${x0} ${y + 2}Q240 ${y + 12} ${x1} ${y + 2}' dur='${n1(K.D)}s' begin='${n1(b)}s' ${K.rhythm === 'step' ? `calcMode='discrete' keyPoints='${Array.from({ length: n * 6 }, (_, q) => (q / (n * 6)).toFixed(3)).join(';')}' keyTimes='${Array.from({ length: n * 6 }, (_, q) => (q / (n * 6)).toFixed(3)).join(';')}'` : ''} repeatCount='indefinite'/><animate attributeName='opacity' values='0;1;1;0' keyTimes='0;.06;.95;1' dur='${n1(K.D)}s' begin='${n1(b)}s' repeatCount='indefinite'/></g>`;
      });
      const beat = Array.from({ length: n }, (_, i) => [i * each, i * each + 0.55]);
      return (
        s +
        part({ x: 60, y: 150, s: 88, w: 120, l: o.in, f: cast(o.in || 'app', '', 1), on: beat }) +
        part({ x: 420, y: 150, s: 94, w: 120, l: o.out, f: cast(o.out || 'worker', '', 2), on: beat }) +
        (n > 2 ? tx(240, 168, String(n), { c: 'di', max: 64, w: 90 }) + ln('M206 200H274', 1.3) + ln(ticks(206, 200, 274, 10, 4), 1) : '')
      );
    },
    belt: o => {
      const n = o.items.length,
        y = 148;
      K.D = n * 1.4;
      const each = K.D / n,
        x0 = 124,
        x1 = 366;
      let s = ln(`M112 ${y + 15}H376A12 12 0 0 1 376 ${y + 39}H112A12 12 0 0 1 112 ${y + 15}Z`, 2, { fill: K.sh });
      for (let i = 0; i < 6; i++)
        s += `<g transform='translate(${120 + i * 50} ${y + 27})'><g>${ln(disc(0, 0, 7.5), 1.5)}${ln('M-5 0H5M0 -5V5', 1.3)}${K.still ? '' : `<animateTransform attributeName='transform' type='rotate' values='0;22;45;67;90' calcMode='discrete' dur='.8s' repeatCount='indefinite'/>`}</g></g>`;
      o.items.forEach((t, i) => {
        const k = ticket(t, i % 2 ? 'b' : 'a'),
          b = -(n - 1 - i) * each;
        s += K.still
          ? `<g transform='translate(${n1(x1 - ((i + 0.4) * (x1 - x0)) / n)} ${y})'>${k.s}</g>`
          : `<g opacity='0'>${k.s}<animateMotion path='M${x0} ${y}H${x1}' dur='${n1(K.D)}s' begin='${n1(b)}s' repeatCount='indefinite'/><animate attributeName='opacity' values='0;1;1;0' keyTimes='0;.06;.95;1' dur='${n1(K.D)}s' begin='${n1(b)}s' repeatCount='indefinite'/></g>`;
      });
      const beat = Array.from({ length: n }, (_, i) => [i * each, i * each + 0.55]);
      return (
        part({ x: 56, y: 96, s: 100, w: 120, l: o.in, f: cast(o.in || 'app', '', 1), on: beat }) +
        part({ x: 424, y: 96, s: 100, w: 120, l: o.out, f: cast(o.out || 'worker', '', 2), on: beat }) +
        fig('shoal', 240, 66, 92, { ink: K.B }) +
        s
      );
    },
    stairs: o => {
      const n = o.items.length,
        w = 250 / n;
      K.D = n * 1.3 + 0.8;
      let s = '';
      o.items.forEach((t, i) => {
        const x = 108 + i * w,
          y = 92 + i * 22,
          d = slab(x, y, w, 250 - y, 0.7),
          a = 0.3 + (n - 1 - i) * 1.3;
        s += `<g class='pop'${dl(i * 0.1)}><path d='${d}' fill='${K.sh}'/>${hat(d, { t: i % 2 ? 'h' : 'v', o: 0.85 })}${ln(d, 2)}</g>`;
        s += K.still
          ? `<g transform='translate(${n1(x + w / 2)} ${y - 14})'>${ticket(t).s}</g>`
          : `<g>${ticket(t).s}<animateMotion path='M${n1(x + w / 2)} ${y - 14}${Array.from({ length: n - i }, (_, q) => `q${n1(w * 0.5)} -34 ${n1(w)} 22`).join('')}' dur='${n1(K.D)}s' keyPoints='0;0;1;1' keyTimes='0;${(a / K.D).toFixed(3)};${((a + 0.5 + 0.22 * (n - i)) / K.D).toFixed(3)};1' calcMode='linear' repeatCount='indefinite'/>${an(
              'opacity',
              [
                [0, 1],
                [a + 0.5 + 0.22 * (n - i), 1],
                [a + 0.55 + 0.22 * (n - i), 0],
                [K.D - 0.15, 0],
                [K.D, 1],
              ],
              { mode: 'discrete' },
            )}</g>`;
      });
      return (
        s +
        part({ x: 54, y: 66, s: 86, w: 110, l: o.in, f: cast(o.in || 'app', '', 1), on: [[0, 0.4]] }) +
        part({ x: 418, y: 146, s: 100, w: 120, l: o.out, f: cast(o.out || 'worker', '', 2), on: Array.from({ length: n }, (_, i) => [1 + i * 1.3, 1.7 + i * 1.3]) })
      );
    },
  };
  /* ---- a stack of layers ---- */
  S.layers = {
    strata: o => {
      const n = o.items.length,
        h = 208 / n,
        y0 = 18,
        x1 = 330;
      K.D = 1 + n * 1.1;
      const px = 396,
        cy = i => y0 + h * (i + 0.5),
        wv = (i, x) => y0 + i * h + (i && i < n ? 5 * Math.sin(x / 34 + i * 1.7) + 3 * Math.sin(x / 15 + i) : 0);
      let s = '';
      const tex = ['d', 'l', 'h', 't', 'v'];
      o.items.forEach((l, i) => {
        let d = 'M';
        for (let x = 20; x <= x1; x += 10) d += (x > 20 ? 'L' : '') + x + ' ' + n1(wv(i, x));
        for (let x = x1; x >= 20; x -= 10) d += 'L' + x + ' ' + n1(wv(i + 1, x));
        d += 'Z';
        const a = 0.4 + i * 0.5,
          b = 0.4 + (2 * n - 2 - i) * 0.5,
          w = Math.min(230, wid(l, 18, 'di') + 26),
          hh = Math.min(28, h - 8);
        s += `<g class='in'${dl(i * 0.1)}><path d='${d}' fill='${K.sh}'/>${i === o.on ? flat(d, 'b') : hat(d, { t: tex[(i + K.pick) % 5], o: 0.85 })}<g${K.still ? '' : " opacity='0'"}>${K.still ? '' : flat(d, 'a')}${hold(
          'opacity',
          0,
          i === n - 1
            ? [[a, a + 0.5]]
            : [
                [a, a + 0.5],
                [b, b + 0.5],
              ],
          1,
        )}</g>${ln(d, 2)}<path d='${slab(38, cy(i) - hh / 2, w, hh, 0.5)}' fill='${K.sh}' stroke='${K.ln}' stroke-width='1.3'/>${tx(38 + w / 2, cy(i), l, { c: 'di', max: 18, w: w - 14, halo: false })}${ln(`M${x1 + 6} ${n1(cy(i))}H${px - 12}`, 1.1, { dash: '3 5' })}</g>`;
      });
      const pts = [];
      const k = ticket(o.item || '', 'a', 'stub');
      s += ln(`M${px} ${y0 - 6}V${n1(cy(n - 1) + 14)}`, 1.4);
      for (let i = 0; i < n; i++) s += ln(`M${px - 5} ${n1(cy(i))}h10`, 1.4);
      const T2 = 0.4 + (2 * n - 1) * 0.5;
      pts.push([0, `${px} ${n1(cy(0))}`]);
      for (let i = 0; i < 2 * n - 1; i++) {
        const q = i < n ? i : 2 * n - 2 - i;
        pts.push([0.4 + i * 0.5 + 0.15, `${px} ${n1(cy(q))}`], [0.4 + (i + 1) * 0.5, `${px} ${n1(cy(q))}`]);
      }
      K.D = Math.max(K.D, T2 + 0.8);
      s += `<g transform='translate(${px} ${n1(cy(0))})'>${k.s}${tr('translate', pts)}</g>`;
      return s;
    },
    tower: o => {
      const n = o.items.length,
        h = Math.min(50, 204 / n),
        W2 = 250,
        x = 122,
        y0 = 222 - n * h;
      K.D = 0.8 + 2 * n * 0.5;
      const cy = i => y0 + h * (i + 0.5);
      let s =
        ln(`M${x - 14} ${n1(y0)}L${x + W2 / 2} ${n1(Math.max(4, y0 - 26))}L${x + W2 + 14} ${n1(y0)}Z`, 2, { fill: K.sh }) +
        flat(`M${x - 14} ${n1(y0)}L${x + W2 / 2} ${n1(Math.max(4, y0 - 26))}V${n1(y0)}Z`, 'b') +
        ln(`M60 222H440`, 2.2);
      o.items.forEach((l, i) => {
        const y = y0 + i * h,
          d = slab(x, y, W2, h, 0.5),
          a = 0.4 + i * 0.5,
          b = 0.4 + (2 * n - 2 - i) * 0.5;
        let wins = '';
        for (let q = 0; q < 3; q++)
          for (const X of [x + 8 + q * 15, x + W2 - 20 - q * 15]) wins += `M${X} ${n1(y + h - 7)}V${n1(y + 14)}a5.5 5.5 0 0 1 11 0V${n1(y + h - 7)}Z`;
        s += `<g class='in'${dl((n - i) * 0.1)}><path d='${d}' fill='${K.sh}'/>${i === o.on ? flat(d, 'b') : ''}<g${K.still ? '' : " opacity='0'"}>${K.still ? '' : flat(d, 'a')}${hold(
          'opacity',
          0,
          i === n - 1
            ? [[a, a + 0.5]]
            : [
                [a, a + 0.5],
                [b, b + 0.5],
              ],
          1,
        )}</g><path d='${wins}' fill='${K.ln}'/>${ln(d, 2)}${tx(x + W2 / 2, y + h / 2, l, { c: 'di', max: 18, w: W2 - 106, halo: false })}</g>`;
      });
      const px = x + W2 + 44,
        pts = [[0, `${px} ${n1(cy(0))}`]];
      for (let i = 0; i < 2 * n - 1; i++) {
        const q = i < n ? i : 2 * n - 2 - i;
        pts.push([0.4 + i * 0.5 + 0.15, `${px} ${n1(cy(q))}`], [0.4 + (i + 1) * 0.5, `${px} ${n1(cy(q))}`]);
      }
      s += ln(`M${px} ${n1(y0 - 8)}V222`, 1.3, { dash: '2 5' });
      return (
        s +
        fig(K.pick % 2 ? 'cloud' : 'balloon', 58, 58, 74, { ink: K.B }) +
        `<g transform='translate(${px} ${n1(cy(0))})'>${ticket(o.item || '').s}${tr('translate', pts)}</g>`
      );
    },
    depth: o => {
      const n = o.items.length,
        h = 200 / n,
        y0 = 30,
        cy = i => y0 + h * (i + 0.5) - 4;
      K.D = 0.8 + 2 * n * 0.55;
      let s =
        flat(slab(-20, y0, 520, 240, 2), 'b') +
        ln(`M-10 ${y0}q12 -7 24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0`, 2.2);
      for (let i = 0; i < 30; i++) {
        const y = y0 + 12 + i * 7;
        s += ln(`M${-10 + (i % 3) * 7} ${y}H490`, 0.4 + i * 0.055, { dash: `${60 - i} ${26 - i * 0.7}`, cap: false, at: "opacity='.7'" });
      }
      const px = 366;
      s += fig('boat', px, 8, 62, { noflat: true });
      const pts = [[0, `${px} ${n1(cy(0))}`]];
      for (let i = 0; i < 2 * n - 1; i++) {
        const q = i < n ? i : 2 * n - 2 - i;
        pts.push([0.4 + i * 0.55 + 0.2, `${px} ${n1(cy(q))}`], [0.4 + (i + 1) * 0.55, `${px} ${n1(cy(q))}`]);
      }
      s += ln(`M${px} 34V${n1(cy(n - 1))}`, 1.6, { dash: '3 4' });
      o.items.forEach((l, i) => {
        const w = Math.min(230, wid(l, 18, 'di') + 30),
          a = 0.4 + i * 0.55,
          b = 0.4 + (2 * n - 2 - i) * 0.55,
          d = slab(34, cy(i) - 14, w, Math.min(28, h - 6), 0.7);
        s += `<g class='in'${dl(i * 0.1)}><path d='${d}' fill='${K.sh}'/><g${K.still ? '' : " opacity='0'"}>${flat(d, 'a')}${hold(
          'opacity',
          0,
          i === n - 1
            ? [[a, a + 0.55]]
            : [
                [a, a + 0.55],
                [b, b + 0.55],
              ],
          1,
        )}</g>${ln(d, i === o.on ? 3.4 : 1.8)}${tx(34 + w / 2, cy(i) - 14 + Math.min(28, h - 6) / 2, l, { c: 'di', max: 18, w: w - 16, halo: false, fill: C.ink })}</g>`;
      });
      return s + `<g transform='translate(${px} ${n1(cy(0))})'>${ticket(o.item || '').s}${tr('translate', pts)}</g>`;
    },
  };
  /* ---- round and round ---- */
  S.loop = {
    orbit: o => {
      const n = o.steps.length,
        ex = !!o.exit,
        cx = ex ? 168 : 240,
        cy = 122,
        rx = 118,
        ry = 84,
        a0 = n === 4 ? -135 : -90,
        N = ex ? o.n : 1,
        lap = n * 0.8;
      K.D = 0.4 + lap * N + (ex ? 1.7 : 0.2);
      const P = a => [cx + rx * Math.cos((a * Math.PI) / 180), cy + ry * Math.sin((a * Math.PI) / 180)];
      let s =
        `<ellipse cx='${cx}' cy='${cy}' rx='${rx}' ry='${ry}' fill='none' stroke='${K.ln}' stroke-width='1.7'/><ellipse cx='${cx}' cy='${cy}' rx='${rx + 9}' ry='${ry + 9}' fill='none' stroke='${K.ln}' stroke-width='1.6' stroke-dasharray='${dots}' stroke-linecap='round'/>` +
        fig(['orrery', 'cog', 'dial', 'rose'][K.pick % 4], cx, cy, 92, { ink: K.B });
      const st = P(a0),
        op = P(a0 + 180);
      let path = `M${n1(st[0])} ${n1(st[1])}`;
      for (let i = 0; i < N; i++) path += `A${rx} ${ry} 0 0 1 ${n1(op[0])} ${n1(op[1])}A${rx} ${ry} 0 0 1 ${n1(st[0])} ${n1(st[1])}`;
      const stamps = o.steps.map((_, i) =>
        Array.from({ length: N }, (_, k) => {
          const t = 0.4 + lap * (k + i / n);
          return [t - 0.12, t + 0.55];
        }),
      );
      if (ex) {
        const e = P(0),
          w = Math.min(140, wid(o.exit, 20, 'di') + 34),
          X = 330,
          d = slab(X, cy - 22, w, 44, 0.8);
        s +=
          ln(`M${n1(e[0] + 10)} ${cy}H${X - 4}`, 2) +
          head([
            [X - 20, cy],
            [X - 14, cy],
            [X - 8, cy],
            [X - 4, cy],
          ]) +
          `<path d='${d}' fill='${K.sh}'/><g${K.still ? '' : " opacity='0'"}>${flat(d, 'a')}${hold('opacity', 0, [[K.D - 1.1, K.D - 0.05]], 1)}</g>${ln(d, 2.2)}${tx(X + w / 2, cy, o.exit, { c: 'di', max: 21, w: w - 18, halo: false })}` +
          (N > 1 ? tx(X + w / 2, cy - 48, N + '×', { c: 'it', max: 24 }) : '') +
          go(ticket('').s, `M${n1(e[0])} ${cy}H${X - 6}`, 0.4 + lap * N + 0.1, K.D - 1.1);
      }
      s += go(ticket('').s, path, 0.4, 0.4 + lap * N, { rhythm: K.rhythm === 'step' ? 'step' : 'even', still: `${n1(st[0])} ${n1(st[1])}` });
      o.steps.forEach((l, i) => {
        const [x, y] = P(a0 + (360 * i) / n),
          w = Math.min(120, wid(l, 15) + 24),
          d = slab(x - w / 2, y - 15, w, 30, 0.7);
        s += `<g class='pop'${dl(i * 0.1)}><path d='${d}' fill='${K.sh}'/><g${K.still ? '' : " opacity='0'"}>${flat(d, 'a')}${hold('opacity', 0, stamps[i], 1)}</g>${ln(d, 2)}${tx(x, y, l, { w: w - 12, max: 15, halo: false })}</g>`;
      });
      return s;
    },
    clock: o => {
      const n = o.steps.length,
        ex = !!o.exit,
        cx = ex ? 176 : 240,
        cy = 120,
        r = 74,
        N = ex ? o.n : 1,
        lap = n * 0.85;
      K.D = 0.4 + lap * N + (ex ? 1.4 : 0.2);
      const a0 = n === 4 ? 45 : 0;
      let s = `<path d='${disc(cx, cy, r)}' fill='${K.sh}'/>`;
      o.steps.forEach((l, i) => {
        const a = ((a0 + (i * 360) / n - 180 / n - 90) * Math.PI) / 180,
          b = a + TAU / n,
          d = `M${cx} ${cy}L${n1(cx + Math.cos(a) * r)} ${n1(cy + Math.sin(a) * r)}A${r} ${r} 0 0 1 ${n1(cx + Math.cos(b) * r)} ${n1(cy + Math.sin(b) * r)}Z`;
        s += `<g${K.still ? (i ? " opacity='0'" : '') : " opacity='0'"}>${flat(d, 'a')}${hold(
          'opacity',
          0,
          Array.from({ length: N }, (_, k) => {
            const t = 0.4 + lap * (k + (i - 0.5) / n);
            return [Math.max(0, t), t + lap / n];
          }),
          1,
        )}</g>`;
        const m = (a + b) / 2,
          X = cx + Math.cos(m) * (r + 14),
          Y = cy + Math.sin(m) * (r + 16),
          an2 = Math.cos(m) > 0.3 ? 'start' : Math.cos(m) < -0.3 ? 'end' : 'middle';
        s += tx(X, Y, l, { a: an2, w: an2 === 'middle' ? 150 : an2 === 'end' ? X - 4 : ex ? 90 : W - X - 4, max: 17 });
      });
      let t = '';
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU,
          q = i % 5 ? 5 : 10;
        t += `M${n1(cx + Math.cos(a) * r)} ${n1(cy + Math.sin(a) * r)}L${n1(cx + Math.cos(a) * (r - q))} ${n1(cy + Math.sin(a) * (r - q))}`;
      }
      s += ln(disc(cx, cy, r), 2.4) + `<circle cx='${cx}' cy='${cy}' r='${r + 5}' fill='none' stroke='${K.ln}' stroke-width='1.1'/>` + ln(t, 1.3, { cap: false });
      s += `<g transform='rotate(${a0} ${cx} ${cy})'><path d='M${cx - 5} ${cy + 14}L${cx - 2} ${cy - 56}L${cx} ${cy - 66}L${cx + 2} ${cy - 56}L${cx + 5} ${cy + 14}Z' fill='${K.ln}'/>${tr(
        'rotate',
        [
          [0, `${a0} ${cx} ${cy}`],
          [0.4, `${a0} ${cx} ${cy}`],
          [0.4 + lap * N, `${a0 + 360 * N} ${cx} ${cy}`],
        ],
        { mode: K.rhythm === 'step' ? 'linear' : 'linear' },
      )}</g><circle cx='${cx}' cy='${cy}' r='7' fill='${K.ln}'/><circle cx='${cx}' cy='${cy}' r='2.4' fill='${K.pp}'/>`;
      if (ex)
        s +=
          ln(`M${cx + r + 92} ${cy}h20`, 2) +
          head([
            [360, cy],
            [364, cy],
            [367, cy],
            [cx + r + 118, cy],
          ]) +
          part({ x: 420, y: cy - 8, s: 82, w: 120, l: o.exit, f: cast(o.exit, '', 2), on: [[0.4 + lap * N, K.D - 0.05]] }) +
          (N > 1 ? tx(420, 32, N + '×', { c: 'it', max: 24 }) : '');
      return s;
    },
    ring: o => {
      const n = o.steps.length,
        ex = !!o.exit,
        cx = ex ? 176 : 240,
        rx = ex ? 124 : 158,
        a0 = n === 2 ? 180 : n === 4 ? 180 : -90,
        N = o.steps.map((l, i) => {
          const a = ((a0 + (i * 360) / n) * Math.PI) / 180;
          return { id: 'n' + i, l, i: '', xy: [cx + rx * Math.cos(a), 106 + (n === 2 ? 0 : 66) * Math.sin(a) + (n === 3 ? 10 : 0)] };
        }),
        s = [];
      const ring = N.map(x => x.id).concat('n0');
      for (let k = 0; k < (ex ? Math.min(2, o.n) : 1); k++) s.push({ go: k === 0 ? ring : ring, t: k ? String(k + 1) : '', c: 'a' });
      if (ex) {
        N.push({ id: 'x', l: o.exit, i: '', xy: [426, 106] });
        s.push({ go: ['n' + (n === 4 ? 2 : n === 3 ? 1 : 1), 'x'], t: '✓', c: 'g' });
      }
      return stage({ n: N, s });
    },
  };
  /* ---- some pass, some do not ---- */
  S.funnel = {
    hopper: o => {
      const n = o.in.length,
        cw = Math.min(74, 440 / n - 8),
        pos = i => 240 + (i - (n - 1) / 2) * (cw + 8),
        k = o.keep.length;
      K.D = 1.8 + k * 0.5 + 1.6;
      const hop = 'M96 62H384L276 140V170H204V140Z',
        out = j => 240 + (j - (k - 1) / 2) * (cw + 8);
      let s = '';
      const sl = (t, c) => {
        const w = cw,
          d = slab(-w / 2, -12, w, 24, 0.5);
        return `<path d='${d}' fill='${C.sheet}'/>${c === 'b' ? '' : flat(d, c, '', "transform='translate(-2 -2)'")}${ln(d, 1.7, { c: C.ink })}${tx(0, 0.5, t, { w: w - 8, max: 13, min: 10, halo: false, fill: C.ink })}`;
      };
      o.in.forEach((t, i) => {
        const j = o.keep.indexOf(i);
        if (K.still) {
          s +=
            `<g transform='translate(${n1(pos(i))} 34)' opacity='${j < 0 ? 1 : 0.5}'>${sl(t, 'b')}</g>` +
            (j < 0 ? ln(`M${n1(pos(i) - cw / 2 + 4)} 40L${n1(pos(i) + cw / 2 - 4)} 28`, 2.6, { c: C.red }) : '');
          return;
        }
        const a = 1.1 + (j < 0 ? 0 : j * 0.5);
        s +=
          j < 0
            ? `<g><g transform='translate(${n1(pos(i))} 34)'><g class='pop'${dl(i * 0.06)}>${sl(t, 'b')}</g></g>${tr('translate', [
                [0, '0 0'],
                [a, '0 0'],
                [a + 0.25, '0 8'],
                [a + 0.9, `${n1((pos(i) < 240 ? -1 : 1) * (60 + 20 * (i % 3)))} 190`],
                [K.D - 0.02, `${n1((pos(i) < 240 ? -1 : 1) * (60 + 20 * (i % 3)))} 230`],
                [K.D, '0 0'],
              ])}${shown([[a - 0.5, a + 0.9]], ln(`M${n1(pos(i) - cw / 2 + 4)} 40L${n1(pos(i) + cw / 2 - 4)} 28`, 2.8, { c: C.red }), { still: false })}</g>`
            : `<g transform='translate(${n1(pos(i))} 34)'><g class='pop'${dl(i * 0.06)}>${sl(t, 'b')}</g>${an(
                'opacity',
                [
                  [0, 1],
                  [a, 0],
                  [K.D - 0.05, 0],
                  [K.D, 1],
                ],
                { mode: 'discrete' },
              )}</g>`;
      });
      o.keep.forEach((i, j) => {
        const a = 1.1 + j * 0.5;
        s += K.still
          ? `<g transform='translate(${n1(out(j))} 212)'>${sl(o.in[i], 'a')}</g>`
          : go(sl(o.in[i], 'a'), `M${n1(pos(i))} 34C${n1(pos(i))} 92 240 84 240 146S${n1(out(j))} 180 ${n1(out(j))} 212`, a, a + 1.0, { until: K.D - 0.15, wob: false });
      });
      return (
        s +
        `<path d='${hop}' fill='${K.sh}' opacity='.97'/>` +
        flat(hop, 'b') +
        hat('M240 62H384L276 140V170H240Z') +
        ln(hop, 2.4) +
        ln('M96 62Q240 88 384 62', 1.4) +
        (o.by
          ? (() => {
              const w = Math.min(190, wid(o.by, 17, 'it') + 24),
                d = slab(240 - w / 2, 88, w, 28, 0.5);
              return `<path d='${d}' fill='${K.sh}' stroke='${K.ln}' stroke-width='1.4'/>${tx(240, 102, o.by, { c: 'it', max: 17, w: w - 14, halo: false })}`;
            })()
          : '')
      );
    },
    comb: o => {
      const n = o.in.length,
        gx = 262,
        y0 = 26,
        st = 192 / n;
      K.D = 1.4 + n * 0.55 + 1.4;
      let s = '';
      for (let i = 0; i < 6; i++) {
        const y = 18 + i * 36;
        s += ln(`M${gx - 7} ${y}h14v${26}h-14Z`, 2, { fill: K.sh }) + hat(`M${gx - 7} ${y}h14v26h-14Z`, { t: 'v' });
      }
      s = flat(slab(gx + 20, -14, 250, 270, 1.4), 'b') + ln(`M${gx - 14} 6V236M${gx + 14} 6V236`, 2.4) + s;
      if (o.by) {
        s += tx(gx - 24, 234, o.by, { c: 'it', max: 18, w: 230, a: 'end' });
      }
      const m = o.keep.length;
      o.in.forEach((t, i) => {
        const j = o.keep.indexOf(i),
          y = y0 + i * st + 6,
          a = 0.6 + i * 0.5,
          tk = ticket(t, j < 0 ? 'b' : 'a', 'slip').s,
          y2 = 120 + (j - (m - 1) / 2) * 44;
        s += K.still
          ? `<g transform='translate(${j < 0 ? 196 : 380} ${n1(j < 0 ? y : y2)})'>${tk}</g>`
          : j < 0
            ? `<g transform='translate(74 ${n1(y)})'>${tk}${tr('translate', [
                [0, `74 ${n1(y)}`],
                [a, `74 ${n1(y)}`],
                [a + 0.55, `${gx - 64} ${n1(y)}`],
                [a + 0.75, `${gx - 92} ${n1(y + 4)}`],
                [a + 1.4, `${gx - 104} 290`],
                [K.D - 0.01, `${gx - 104} 290`],
                [K.D, `74 ${n1(y)}`],
              ])}</g>`
            : `<g transform='translate(74 ${n1(y)})'>${tk}${tr('translate', [
                [0, `74 ${n1(y)}`],
                [a, `74 ${n1(y)}`],
                [a + 1.1, `384 ${n1(y2)}`],
                [K.D - 0.01, `384 ${n1(y2)}`],
                [K.D, `74 ${n1(y)}`],
              ])}</g>`;
      });
      return s;
    },
  };
  /* ---- one into pieces, pieces into one ---- */
  S.split = {
    strip: o => {
      const n = o.parts.length,
        X = 40,
        WW = 400,
        gap = 12,
        pw = (WW - (n - 1) * gap) / n,
        sw = WW / n,
        y1 = 60,
        y2 = 158,
        h = 52,
        j = !!o.join;
      K.D = 5.2;
      const b = 1.1;
      let s = '';
      const whole = slab(X, y1 - h / 2, WW, h, 1),
        wv = j
          ? [
              [0, 0],
              [b + 1.6, 1],
              [K.D - 0.1, 1],
              [K.D, 0],
            ]
          : [
              [0, 1],
              [b + 0.3, 0],
              [K.D - 0.1, 0],
              [K.D, 1],
            ];
      s += `<g${K.still ? '' : ''}><path d='${whole}' fill='${K.sh}'/>${flat(whole, 'b')}${ln(whole, 2.2)}${tx(240, y1, o.whole, { c: 'di', max: 25, w: 360, halo: false, fill: C.ink })}${an('opacity', wv, { mode: 'discrete' })}</g>`;
      o.parts.forEach((t, i) => {
        const px = X + i * (pw + gap),
          sx = X + i * sw + (sw - pw) / 2,
          d = cut(box(0, -h / 2, pw, h), hash(t + i), 1.2, 8),
          dx = sx - px,
          body = `<path d='${d}' fill='${K.sh}'/>${flat(d, 'a', '', "transform='translate(-3 -3)'")}${ln(d, 2)}${tx(pw / 2, 0, t, { w: pw - 12, max: 18, halo: false, fill: C.ink })}`,
          up = `${n1(px + dx)} ${y1}`,
          dn = `${n1(px)} ${y2 + (i % 2 ? 10 : -4)}`;
        s += K.still
          ? `<g transform='translate(${dn})'>${body}</g>`
          : `<g transform='translate(${j ? dn : up})'>${body}${tr(
              'translate',
              j
                ? [
                    [0, dn],
                    [b + i * 0.1, dn],
                    [b + 0.9 + i * 0.1, up],
                    [K.D - 0.1, up],
                    [K.D, dn],
                  ]
                : [
                    [0, up],
                    [b + 0.3 + i * 0.08, up],
                    [b + 1.2 + i * 0.08, dn],
                    [K.D - 0.1, dn],
                    [K.D, up],
                  ],
            )}${an(
              'opacity',
              j
                ? [
                    [0, 1],
                    [b + 1.6, 0],
                    [K.D - 0.1, 0],
                    [K.D, 1],
                  ]
                : [
                    [0, 0],
                    [b + 0.3, 1],
                    [K.D - 0.1, 1],
                    [K.D, 0],
                  ],
              { mode: 'discrete' },
            )}</g>`;
        if (i) {
          const cx = X + i * sw;
          s += shown(
            [[0.3 + i * 0.12, b + 0.5]],
            ln(`M${n1(cx)} ${y1 - 40}L${n1(cx - 4)} ${y1 + 40}`, 1.8, { dash: '5 4', cap: false }) +
              (j
                ? ''
                : `<g transform='translate(${n1(cx)} ${y1 - 44})'>${ln('M-6 -6L4 12M6 -6L-4 12', 2)}${ln('M-6 -6m-4 -3a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M6 -6m-4 -3a4 4 0 1 0 8 0a4 4 0 1 0 -8 0', 1.7)}</g>`),
            { still: false },
          );
        }
      });
      return s + ln(`M${X} 214H${X + WW}`, 1.3) + ln(ticks(X, 214, X + WW, n * 4, 4, 4), 1.1, { cap: false });
    },
    wheel: o => {
      const n = o.parts.length,
        cx = 240,
        cy = 118,
        r = 82,
        j = !!o.join;
      K.D = 4.8;
      let s = '';
      o.parts.forEach((t, i) => {
        const a = -Math.PI / 2 + (i / n) * TAU,
          b = a + TAU / n,
          m = (a + b) / 2,
          d = `M${cx} ${cy}L${n1(cx + Math.cos(a) * r)} ${n1(cy + Math.sin(a) * r)}A${r} ${r} 0 0 1 ${n1(cx + Math.cos(b) * r)} ${n1(cy + Math.sin(b) * r)}Z`,
          off = `${n1(Math.cos(m) * 17)} ${n1(Math.sin(m) * 15)}`,
          lx = cx + Math.cos(m) * (r + 34),
          anc = Math.cos(m) > 0.25 ? 'start' : Math.cos(m) < -0.25 ? 'end' : 'middle';
        s +=
          `<g${K.still ? ` transform='translate(${off})'` : ''}><path d='${d}' fill='${K.sh}'/>${i % 3 === 0 ? flat(d, 'a') : i % 3 === 1 ? flat(d, 'b') : hat(d)}${ln(d, 2.2)}${tr(
            'translate',
            j
              ? [
                  [0, off],
                  [1.6, off],
                  [2.4, '0 0'],
                  [K.D - 0.5, '0 0'],
                  [K.D, off],
                ]
              : [
                  [0, '0 0'],
                  [1.2, '0 0'],
                  [2, off],
                  [K.D - 0.5, off],
                  [K.D, '0 0'],
                ],
          )}</g>` + tx(lx, cy + Math.sin(m) * (r + 30), t, { a: anc, w: anc === 'middle' ? 140 : anc === 'end' ? lx - 6 : W - lx - 6, max: 17 });
      });
      const w = Math.min(150, wid(o.whole, 19, 'di') + 22),
        d = slab(cx - w / 2, cy - 15, w, 30, 0.6);
      return s + `<path d='${d}' fill='${K.sh}' stroke='${K.ln}' stroke-width='1.8'/>${tx(cx, cy, o.whole, { c: 'di', max: 19, w: w - 12, halo: false })}`;
    },
  };
  /* ---- how long things take ---- */
  S.race = {
    runners: a => {
      const n = a.length,
        tm = Math.max(...a.map(x => x.t)) || 1,
        h = 214 / n,
        x0 = 112,
        x1 = 396;
      K.D = 5;
      const rank = a
          .map((x, i) => [x.t, i])
          .sort((p, q) => p[0] - q[0])
          .map(x => x[1]),
        F = [
          ['comet', 'geese', 'moth'],
          ['balloon', 'boat', 'moth'],
          ['shell', 'jelly', 'boat'],
        ];
      let s = '';
      let fl = '';
      for (let i = 0; i < Math.floor(212 / 9); i++) for (let k = 0; k < 2; k++) if ((i + k) % 2) fl += `M${x1 + 26 + k * 9} ${12 + i * 9}h9v9h-9Z`;
      s += `<path d='${fl}' fill='${K.ln}'/>` + ln(`M${x1 + 26} 12V${12 + Math.floor(212 / 9) * 9}M${x1 + 44} 12V${12 + Math.floor(212 / 9) * 9}`, 1.4);
      a.forEach((x, i) => {
        const y = 14 + h * (i + 0.5),
          r = rank.indexOf(i),
          k = n === 2 && r === 1 ? 2 : r,
          f = known(x.l, x.i) || F[k][K.pick % 3],
          sz = Math.min(76, h * 0.92),
          t = 0.3 + Math.max(0.3, (3.3 * x.t) / tm),
          lab = nf(x.t) + (x.u ? ' ' + x.u : '');
        s +=
          ln(`M${x0 - 6} ${n1(y + sz * 0.44)}H${x1 + 20}`, 1.3, { dash: '1 7' }) +
          tx(100, y, x.l, { a: 'end', w: 94, max: 18, c: 'di' }) +
          `<g${K.still ? ` transform='translate(${x1} ${n1(y)})'` : ` transform='translate(${x0 + 20} ${n1(y)})'`}>${fig(f, 0, 0, sz, { ink: r ? K.B : K.A })}${tr(
            'translate',
            [
              [0, `${x0 + 20} ${n1(y)}`],
              [0.3, `${x0 + 20} ${n1(y)}`],
              [t, `${x1} ${n1(y)}`],
            ],
            { mode: 'linear' },
          )}</g>` +
          shown(
            [[t, K.D]],
            (() => {
              const w = wid(lab, 15) + 16;
              return `<g transform='translate(${n1(W - 26)} ${n1(y - sz * 0.1)}) rotate(-4)'>${flat(slab(-w / 2, -13, w, 26, 0.5), 'k')}${tx(0, 0, lab, { max: 15, halo: false, fill: C.sheet, w })}</g>`;
            })(),
          );
      });
      return s;
    },
    tracks: a => {
      const n = a.length,
        tm = Math.max(...a.map(x => x.t)) || 1,
        h = 200 / n;
      K.D = 4.6;
      let s = '';
      a.forEach((x, i) => {
        const y = 22 + h * (i + 0.5),
          L = Math.max(16, (356 * x.t) / tm),
          t = 0.3 + Math.max(0.25, (3 * x.t) / tm),
          lab = nf(x.t) + (x.u ? ' ' + x.u : ''),
          d = `M40 ${n1(y)}H${n1(40 + L)}`;
        s +=
          tx(40, y - 22, x.l, { a: 'start', c: 'di', max: 19, w: 300 }) +
          ln(`M40 ${n1(y + 14)}H396`, 1.2) +
          ln(ticks(40, y + 14, 396, 40, 4, 5), 1, { cap: false }) +
          `<path d='${d}' stroke='url(#px${i % 2 ? 'b' : 'g'})' stroke-width='20' fill='none' pathLength='100' stroke-dasharray='100 100'>${an('stroke-dashoffset', [
            [0, 100],
            [0.3, 100],
            [t, 0],
            [K.D, 0],
          ])}</path>` +
          (K.still
            ? ''
            : `<g transform='translate(40 ${n1(y)})'><path d='${star(0, 0, 14, 9)}' fill='${K.ln}'/><circle r='3' fill='${K.pp}'/>${tr(
                'translate',
                [
                  [0, `40 ${n1(y)}`],
                  [0.3, `40 ${n1(y)}`],
                  [t, `${n1(40 + L)} ${n1(y)}`],
                ],
                { mode: 'linear' },
              )}</g>`) +
          shown([[t, K.D]], tx(Math.min(40 + L + 20, 412), y, lab, { a: 'start', max: 19, w: 66, c: 'gr' }));
      });
      return s;
    },
  };
  const nf = v => (+v).toLocaleString(K.lang === 'pl' ? 'pl-PL' : 'en-US', { maximumFractionDigits: 2 });
  /* ---- things in time ---- */
  S.time = {
    ruler: o => {
      const ev = o.ev,
        n = ev.length,
        t0 = ev[0].t,
        sp = ev[n - 1].t - t0 || 1,
        x0 = 54,
        x1 = 426,
        y = 146,
        X = t => x0 + ((t - t0) / sp) * (x1 - x0);
      K.D = 5;
      const T2 = 3.9;
      let s =
        ln(`M14 ${y}H466`, 2) +
        ln(ticks(x0, y, x1, 30, 6, 5), 1.1, { cap: false }) +
        ln(`M${x0} ${y - 6}A${(x1 - x0) / 2} 104 0 0 1 ${x1} ${y - 6}`, 1.6, { dash: dots });
      const arc = `M${x0} ${y - 6}A${(x1 - x0) / 2} 104 0 0 1 ${x1} ${y - 6}`;
      s += K.still
        ? flat(disc(X(ev[0].t), y - 6, 20), 'b')
        : `<g>${flat(disc(0, 0, 22), 'b')}${ln(star(0, 0, 32, 12), 1)}<animateMotion path='${arc}' dur='${K.D}s' keyPoints='0;1;1' keyTimes='0;${(T2 / K.D).toFixed(3)};1' calcMode='linear' repeatCount='indefinite'/></g>`;
      ev.forEach((e, i) => {
        const x = X(e.t),
          a = (Math.acos(clamp(1 - (2 * (x - x0)) / (x1 - x0), -1, 1)) / Math.PI) * T2,
          lo = i % 2,
          wd = Math.max(50, Math.min(150, ((x1 - x0) / Math.max(1, n - 1)) * (n > 3 ? 1.7 : 1) - 8, 2 * Math.min(x + 20, W + 20 - x)));
        s +=
          ln(`M${n1(x)} ${y - 9}V${y + 12 + (lo && n > 3 ? 34 : 0)}`, 2) +
          `<g${K.still ? '' : " opacity='0'"}>${flat(disc(x, y, 13), 'a')}${hold('opacity', 0, [[a, K.D - 0.15]], 1)}</g><circle cx='${n1(x)}' cy='${y}' r='6' fill='${K.ln}'/>` +
          tx(x, y + 24 + (lo && n > 3 ? 34 : 0), e.l, { w: wd, max: 17 }) +
          tx(x, y + 41 + (lo && n > 3 ? 34 : 0), nf(e.t) + (o.u ? ' ' + o.u : ''), { c: 'it', max: 14, w: wd });
      });
      return s;
    },
    moons: o => {
      const ev = o.ev,
        n = ev.length,
        t0 = ev[0].t,
        sp = ev[n - 1].t - t0 || 1,
        x0 = 48,
        x1 = 432,
        y = 104;
      let X = ev.map(e => x0 + ((e.t - t0) / sp) * (x1 - x0));
      const mn = Math.min(66, 384 / (n - 1 || 1)),
        gp = Math.min(86, 384 / (n - 1 || 1));
      for (let i = 1; i < n; i++) X[i] = Math.max(X[i], X[i - 1] + gp);
      X[n - 1] = Math.min(X[n - 1], x1);
      for (let i = n - 2; i >= 0; i--) X[i] = Math.min(X[i], X[i + 1] - gp);
      const r = Math.min(30, mn * 0.42);
      K.D = 1 + n * 0.75;
      let s = ln(`M10 ${y}H470`, 1.5, { dash: dots });
      ev.forEach((e, i) => {
        const x = X[i],
          a = 0.4 + i * 0.75,
          ph = n > 1 ? i / (n - 1) : 1,
          k = r * (1 - 2 * ph),
          d = `M${n1(x)} ${n1(y - r)}A${n1(r)} ${n1(r)} 0 0 1 ${n1(x)} ${n1(y + r)}A${n1(Math.abs(k))} ${n1(r)} 0 0 ${k > 0 ? 0 : 1} ${n1(x)} ${n1(y - r)}Z`;
        s += `<g class='pop'${dl(i * 0.08)}><path d='${disc(x, y, r)}' fill='${K.sh}'/>${hat(disc(x, y, r), { t: 'l' })}<path d='${d}' fill='${K.sh}'/><g${K.still ? '' : " opacity='0'"}>${flat(d, 'a')}${hold('opacity', 0, [[a, K.D - 0.15]], 1)}</g>${ln(disc(x, y, r), 2)}${ln(`M${n1(x)} ${n1(y + r + 6)}v12`, 1.5)}${name(x, y + r + 30, e.l, Math.min(mn + 26, Math.min(i ? x - X[i - 1] : 99, i < n - 1 ? X[i + 1] - x : 99) - 8), { max: 16 })}${tx(x, y - r - 16, nf(e.t) + (o.u ? ' ' + o.u : ''), { c: 'it', max: 16, w: mn + 10 })}</g>`;
      });
      return s;
    },
    dial: o => {
      const ev = o.ev,
        n = ev.length,
        t0 = ev[0].t,
        sp = ev[n - 1].t - t0 || 1,
        cx = 240,
        cy = 126,
        r = 76,
        A = t => -200 + ((t - t0) / sp) * 220;
      K.D = 4.6;
      const T2 = 3.6;
      let s = ln(
          `M${n1(cx + Math.cos((A(t0) * Math.PI) / 180) * r)} ${n1(cy + Math.sin((A(t0) * Math.PI) / 180) * r)}A${r} ${r} 0 1 1 ${n1(cx + Math.cos((20 * Math.PI) / 180) * r)} ${n1(cy + Math.sin((20 * Math.PI) / 180) * r)}`,
          2.4,
        ),
        t = '';
      for (let i = 0; i <= 44; i++) {
        const a = ((-200 + i * 5) * Math.PI) / 180,
          q = i % 4 ? 6 : 12;
        t += `M${n1(cx + Math.cos(a) * r)} ${n1(cy + Math.sin(a) * r)}L${n1(cx + Math.cos(a) * (r - q))} ${n1(cy + Math.sin(a) * (r - q))}`;
      }
      s = flat(disc(cx, cy, r - 18), 'b') + s + ln(t, 1.3, { cap: false });
      ev.forEach((e, i) => {
        const a = (A(e.t) * Math.PI) / 180,
          x = cx + Math.cos(a) * r,
          y = cy + Math.sin(a) * r,
          lx = cx + Math.cos(a) * (r + 22),
          ly = cy + Math.sin(a) * (r + 24),
          anc = Math.cos(a) > 0.3 ? 'start' : Math.cos(a) < -0.3 ? 'end' : 'middle',
          w = anc === 'end' ? lx - 4 : anc === 'start' ? W - lx - 4 : 120,
          on = ((e.t - t0) / sp) * T2 + 0.2;
        s += `<g${K.still ? '' : " opacity='0'"}>${flat(disc(x, y, 13), 'a')}${hold('opacity', 0, [[on, K.D - 0.15]], 1)}</g><circle cx='${n1(x)}' cy='${n1(y)}' r='6' fill='${K.ln}'/>${tx(lx, ly - 7, e.l, { a: anc, w, max: 17 })}${tx(lx, ly + 10, nf(e.t) + (o.u ? ' ' + o.u : ''), { a: anc, c: 'it', max: 14, w })}`;
      });
      return (
        s +
        `<g transform='rotate(${K.still ? 20 : -200} ${cx} ${cy})'><path d='M${cx - 14} ${cy - 5}L${cx + 58} ${cy - 1.5}L${cx + 66} ${cy}L${cx + 58} ${cy + 1.5}L${cx - 14} ${cy + 5}Z' fill='${K.ln}'/>${tr(
          'rotate',
          [
            [0, `-200 ${cx} ${cy}`],
            [0.2, `-200 ${cx} ${cy}`],
            [0.2 + T2, `20 ${cx} ${cy}`],
          ],
          { mode: 'linear' },
        )}</g><circle cx='${cx}' cy='${cy}' r='8' fill='${K.ln}'/><circle cx='${cx}' cy='${cy}' r='2.6' fill='${K.pp}'/>`
      );
    },
  };
  /* ---- a check ---- */
  const verdict = (ok, x, y, t0, t1) =>
    shown(
      [[t0, t1]],
      `<g transform='translate(${x} ${y})'><g class='wob'>${flat(disc(0, 0, 20), ok ? 'k' : 'r')}${ok ? ln('M-9 1L-3 8L10 -8', 4.6, { c: C.sheet }) : ln('M-7.5 -7.5L7.5 7.5M7.5 -7.5L-7.5 7.5', 4.6, { c: '#fff' })}</g></g>`,
    );
  S.gate = {
    arch: o => {
      const x = 270,
        y = 210,
        ok = o.ok;
      K.D = 4.4;
      const tk = ticket(o.item),
        stop = x - 58 - tk.w / 2,
        ty = 176;
      let s = ln(`M0 ${y}H480`, 2.2) + hat(slab(-10, y + 2, 500, 12, 0.4));
      const a = (w, t) => `M${x - w} ${y}V${t + w}A${w} ${w} 0 0 1 ${x + w} ${t + w}V${y}`;
      let vo = '';
      for (let i = 0; i <= 10; i++) {
        const q = Math.PI + (i / 10) * Math.PI;
        vo += `M${n1(x + Math.cos(q) * 44)} ${n1(118 + Math.sin(q) * 44)}L${n1(x + Math.cos(q) * 66)} ${n1(118 + Math.sin(q) * 66)}`;
      }
      for (let i = 0; i < 4; i++) for (const m of [-1, 1]) vo += `M${x + m * 44} ${128 + i * 22}H${x + m * 66}`;
      s += `<path d='${a(66, 52)}Z' fill='${K.sh}'/>${flat(a(44, 74) + 'Z', 'b')}<g${K.still ? (ok ? '' : " opacity='0'") : " opacity='0'"}>${flat(a(44, 74) + 'Z', ok ? 'a' : 'r')}${hold('opacity', 0, [[1.5, 3.9]], 1)}</g>`;
      const bars = `<clipPath id='gt${K.id}'><path d='${a(44, 74)}Z'/></clipPath><g clip-path='url(#gt${K.id})'><g${K.still && ok ? " transform='translate(0 -92)'" : ''}>${ln([-30, -15, 0, 15, 30].map(q => `M${x + q} 60V${y - 8}`).join('') + [96, 122, 148, 174].map(q => `M${x - 44} ${q}H${x + 44}`).join(''), 3.4, { cap: false })}<path d='${[-30, -15, 0, 15, 30].map(q => `M${x + q - 4} ${y - 10}h8l-4 9Z`).join('')}' fill='${K.ln}'/>${
        ok
          ? tr('translate', [
              [0, '0 0'],
              [1.3, '0 0'],
              [1.8, '0 -96'],
              [3.4, '0 -96'],
              [3.9, '0 0'],
            ])
          : tr(
              'translate',
              [
                [1.5, '0 0'],
                [1.55, '0 -3'],
                [1.62, '0 0'],
              ],
              { mode: 'linear' },
            )
      }</g></g>`;
      s += `${ln(a(66, 52), 2.4)}${ln(a(44, 74), 2.4)}${ln(vo, 1.5)}`;
      const mv = ok
        ? [
            [0, `-50 ${ty}`],
            [1.2, `${n1(stop)} ${ty}`],
            [1.7, `${n1(stop)} ${ty}`],
            [3.2, `540 ${ty}`],
          ]
        : [
            [0, `-50 ${ty}`],
            [1.5, `${n1(stop)} ${ty}`],
            [1.62, `${n1(stop - 16)} ${ty}`],
            [2.6, `${n1(stop - 16)} ${ty}`],
            [3.8, `-70 ${ty}`],
          ];
      const tg = `<g transform='translate(${n1(stop)} ${ty})'>${tk.s}${tr('translate', mv, { mode: 'linear' })}</g>`;
      return (
        s +
        (ok ? bars + tg : bars + tg) +
        name(x, 26, o.rule, 420, { c: 'di', max: 24 }) +
        verdict(ok, x + 104, 96, 1.6, 3.9) +
        (known(o.item) ? fig(known(o.item), 74, 96, 92, { ink: K.B }) : '')
      );
    },
    lock: o => {
      const ok = o.ok;
      K.D = 4.2;
      const y = 128,
        tk = ticket(o.item),
        stop = 300 - 62 - tk.w / 2;
      let s = ln(`M0 ${y + 66}H480`, 1.6) + ln(ticks(6, y + 66, 474, 52, 5), 1, { cap: false });
      s +=
        fig('key', 70, 92, 96, { ink: K.B }) +
        (K.still || ok
          ? fig('padlock', 300, y - 6, 132, { on: ok ? [[1.4, 3.9]] : null, dry: !ok })
          : `<g>${shown([[1.4, 3.6]], flat(disc(296, y + 4, 60), 'r'))}${fig('padlock', 300, y - 6, 132, { stillfig: true, dry: true })}${tr(
              'translate',
              [
                [1.4, '0 0'],
                [1.46, '-5 0'],
                [1.53, '5 0'],
                [1.6, '-4 0'],
                [1.67, '0 0'],
              ],
              { mode: 'linear' },
            )}</g>`);
      s += `<g transform='translate(${n1(stop)} ${y + 40})'>${tk.s}${tr(
        'translate',
        ok
          ? [
              [0, `-50 ${y + 40}`],
              [1.3, `${n1(stop)} ${y + 40}`],
              [1.8, `${n1(stop)} ${y + 40}`],
              [3.2, `540 ${y + 40}`],
            ]
          : [
              [0, `-50 ${y + 40}`],
              [1.4, `${n1(stop)} ${y + 40}`],
              [1.55, `${n1(stop - 14)} ${y + 40}`],
              [2.6, `${n1(stop - 14)} ${y + 40}`],
              [3.7, `-70 ${y + 40}`],
            ],
        { mode: 'linear' },
      )}</g>`;
      return s + name(240, 22, o.rule, 440, { c: 'di', max: 24 }) + verdict(ok, 402, y - 20, 1.5, 3.8);
    },
    boom: o => {
      const ok = o.ok,
        x = 282,
        y = 196;
      K.D = 4.4;
      const tk = ticket(o.item),
        stop = x - 40 - tk.w / 2,
        ty = y - 22;
      let s = ln(`M0 ${y}H480M0 ${y + 14}H480`, 2) + ln(`M0 ${y + 7}H480`, 2, { dash: '16 12', cap: false });
      const arm = `<path d='${slab(-10, -6, 152, 12, 0.4)}' fill='${K.sh}' stroke='${K.ln}' stroke-width='1.8'/>${Array.from({ length: 5 }, (_, i) => `<path d='M${6 + i * 28} -6h13l-6 12h-13Z' fill='${ok ? K.ln : 'url(#pxr)'}'/>`).join('')}`;
      s += `<path d='${slab(x - 14, y - 78, 28, 78, 0.6)}' fill='${K.sh}'/>${flat(slab(x - 14, y - 78, 28, 78, 0.6), 'b')}${hat(`M${x + 2} ${y - 78}h12v78h-12Z`, { t: 'v' })}${ln(slab(x - 14, y - 78, 28, 78, 0.6), 2.1)}`;
      s += `<g transform='translate(${x} ${y - 62})'><g transform='rotate(${ok && K.still ? 98 : 180})'>${arm}${
        ok
          ? tr('rotate', [
              [0, '180'],
              [1.3, '180'],
              [1.8, '262'],
              [3.3, '262'],
              [3.9, '180'],
            ])
          : tr(
              'rotate',
              [
                [1.5, '180'],
                [1.56, '184'],
                [1.64, '178'],
                [1.7, '180'],
              ],
              { mode: 'linear' },
            )
      }</g><circle r='7' fill='${K.ln}'/></g>`;
      s += `<g transform='translate(${n1(stop)} ${ty})'>${tk.s}${tr(
        'translate',
        ok
          ? [
              [0, `-50 ${ty}`],
              [1.2, `${n1(stop - 90)} ${ty}`],
              [1.75, `${n1(stop - 90)} ${ty}`],
              [3.2, `540 ${ty}`],
            ]
          : [
              [0, `-50 ${ty}`],
              [1.5, `${n1(stop - 86)} ${ty}`],
              [2.7, `${n1(stop - 86)} ${ty}`],
              [3.8, `-70 ${ty}`],
            ],
        { mode: 'linear' },
      )}</g>`;
      return (
        s +
        name(240, 24, o.rule, 440, { c: 'di', max: 24 }) +
        verdict(ok, x + 86, y - 92, 1.6, 3.9) +
        (known(o.item) ? fig(known(o.item), 420, y - 40, 74, { ink: K.B }) : '')
      );
    },
  };
  /* ---- one form into another ---- */
  S.morph = {
    lens: o => {
      K.D = 4;
      const c = 118;
      let s =
        flat(`M240 ${c - 86}Q286 ${c} 240 ${c + 86}Q194 ${c} 240 ${c - 86}Z`, 'b') +
        ln(`M240 ${c - 86}Q286 ${c} 240 ${c + 86}Q194 ${c} 240 ${c - 86}Z`, 2.4) +
        ln(`M0 ${c}H480`, 1.1, { dash: '6 5' });
      for (const d of [-44, -22, 22, 44]) s += ln(`M96 ${c + d}H240L384 ${c - d * 0.62}`, 1.4);
      s += point(240, c, 'O', 14, 14);
      return (
        s +
        part({ x: 62, y: c - 8, s: 104, w: 140, l: o.from, f: cast(o.from, '', 1), on: [[0, 1]] }) +
        part({ x: 418, y: c - 8, s: 104, w: 140, l: o.to, f: cast(o.to, '', 4), on: [[2.2, 3.9]] }) +
        (o.via ? tx(240, 222, o.via, { c: 'it', max: 20, w: 200 }) : '') +
        go(ticket('').s, `M116 ${c}H362`, 0.9, 2.2)
      );
    },
    moth: o => {
      K.D = 4.4;
      const f1 = K.pick % 2 ? 'pod' : 'shell';
      return (
        part({ x: 84, y: 104, s: 136, w: 170, l: o.from, f: f1, on: [[0, 1.4]], dress: 'bare', fs: 18 }) +
        part({ x: 394, y: 100, s: 148, w: 170, l: o.to, f: 'moth', on: [[2.2, 4.3]], dress: 'bare', fs: 18 }) +
        ROUTE[K.route](wire([84, 104], [394, 104], -0.18, 78, 84)) +
        (o.via
          ? (() => {
              const w = Math.min(130, wid(o.via, 17, 'it') + 24),
                d = slab(240 - w / 2, 58, w, 30, 0.6);
              return `<path d='${d}' fill='${K.sh}'/>${ln(d, 1.6)}${tx(240, 73, o.via, { c: 'it', max: 17, w: w - 14, halo: false })}`;
            })()
          : '') +
        go(ticket('').s, D(wire([84, 104], [394, 104], -0.18, 78, 84)), 1.2, 2.3)
      );
    },
    press: o => {
      K.D = 4.4;
      const y = 150,
        cx = 240,
        sh = (fill, inner) => `<path d='${slab(-62, -20, 124, 40, 0.7)}' fill='${C.sheet}'/>${fill}${ln(slab(-62, -20, 124, 40, 0.7), 2, { c: C.ink })}${inner}`;
      let s =
        ln(`M0 ${y + 24}H480`, 2.4) +
        hat(slab(-10, y + 26, 500, 12, 0.4)) +
        ln(`M${cx - 58} ${y + 24}V20H${cx + 58}V${y + 24}`, 5) +
        ln(`M${cx - 58} ${y + 24}V20H${cx + 58}V${y + 24}`, 2, { c: K.pp });
      let gr = '';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        gr += `M${n1(Math.cos(a) * 22)} ${n1(Math.sin(a) * 22)}L${n1(Math.cos(a) * 40)} ${n1(Math.sin(a) * 40)}`;
      }
      s += `<g transform='translate(${cx} ${y - 66})'><path d='${disc(0, 0, 44)}' fill='${K.sh}'/>${flat(disc(0, 0, 44), 'b')}${ln(disc(0, 0, 44), 2.6)}<g>${ln(gr, 2)}${K.still ? '' : `<animateTransform attributeName='transform' type='rotate' values='0;360' dur='3s' repeatCount='indefinite'/>`}</g><path d='${disc(0, 0, 20)}' fill='${K.pp}' stroke='${K.ln}' stroke-width='2'/></g>`;
      const A = sh('', tx(0, 0, o.from, { w: 108, max: 17, halo: false, fill: C.ink })),
        B2 = sh(flat(slab(-62, -20, 124, 40, 0.7), 'a', '', "transform='translate(-3 -3)'"), tx(0, 0, o.to, { w: 108, max: 18, halo: false, fill: C.ink, c: 'di' }));
      s =
        (K.still
          ? `<g transform='translate(80 ${y})'>${A}</g><g transform='translate(400 ${y})'>${B2}</g>`
          : go(A, `M-70 ${y}H${cx}`, 0.1, 1.9, { rhythm: 'even', wob: false }) + go(B2, `M${cx} ${y}H550`, 1.9, 4.2, { rhythm: 'even', wob: false })) + s;
      return (
        s + (o.via ? tx(cx, 222, o.via, { c: 'it', max: 21, w: 220 }) : '') + fig(cast(o.from, '', 1), 66, 58, 86, { ink: K.B }) + fig(cast(o.to, '', 4), 416, 58, 86)
      );
    },
  };
  /* ---- amounts ---- */
  const val = x => nf(x.v) + (x.u ? ' ' + x.u : '');
  S.vs = {
    bars: a => {
      const n = a.length,
        mx = Math.max(...a.map(x => x.v)) || 1,
        h = 216 / n;
      K.D = 4;
      return (
        a
          .map((x, i) => {
            const y = 12 + h * i,
              w = Math.max(6, (330 * x.v) / mx),
              bh = Math.min(44, h - 32),
              d = slab(24, y + 25, w, bh, 0.8);
            return `<g class='in'${dl(i * 0.15)}>${tx(24, y + 11, x.l, { a: 'start', c: 'di', max: 20, w: 330 })}<g class='grow'${dl(0.2 + i * 0.2)}><path d='${d}' fill='${K.sh}'/>${i % 3 === 0 ? flat(d, 'a') : i % 3 === 1 ? hat(d, { t: 'h' }) : flat(d, 'b')}${ln(d, 2.2)}</g>${tx(34 + w, y + 25 + bh / 2, val(x), { a: 'start', max: 23, c: 'di', w: W - 38 - w })}</g>`;
          })
          .join('') + ln('M24 12V228', 2)
      );
    },
    columns: a => {
      const n = a.length,
        mx = Math.max(...a.map(x => x.v)) || 1,
        g = 420 / n;
      K.D = 4;
      return (
        ln('M10 196H470', 2.4) +
        hat(slab(6, 198, 468, 10, 0.4)) +
        a
          .map((x, i) => {
            const h = Math.max(8, (142 * x.v) / mx),
              w = Math.min(92, g * 0.56),
              cx = 30 + g * (i + 0.5),
              d = slab(cx - w / 2, 196 - h, w, h, 0.8);
            let fl = '';
            for (let q = 1; q < 6; q++) fl += `M${n1(cx - w / 2 + (q * w) / 6)} ${n1(196 - h + 8)}V192`;
            return `<g class='in'${dl(i * 0.15)}><g class='rise'${dl(0.15 + i * 0.2)}><path d='${d}' fill='${K.sh}'/>${flat(d, i % 2 ? 'b' : 'a')}${h > 24 ? ln(fl, 1.4) : ''}${ln(d, 2.2)}${ln(`M${n1(cx - w / 2 - 6)} ${n1(196 - h)}h${n1(w + 12)}`, 5)}</g>${tx(cx, 180 - h - 4, val(x), { c: 'di', max: 24, w: g })}${name(cx, 221, x.l, g - 8, { max: 17 })}</g>`;
          })
          .join('')
      );
    },
    discs: a => {
      const n = a.length,
        mx = Math.max(...a.map(x => x.v)) || 1,
        R = Math.min(82, 210 / n),
        rs = a.map(x => Math.max(4, R * Math.sqrt(x.v / mx))),
        g = 460 / n;
      K.D = 4;
      return (
        ln('M14 190H466', 1.8) +
        ln(ticks(20, 190, 460, 44, 5), 1, { cap: false }) +
        a
          .map((x, i) => {
            const r = rs[i],
              cx = 10 + g * (i + 0.5),
              cy = 190 - r,
              inn = r > 44;
            return `<g class='pop'${dl(i * 0.2)}><path d='${disc(cx, cy, r)}' fill='${K.sh}'/>${flat(disc(cx, cy, r), i % 2 ? 'b' : 'a')}${ln(disc(cx, cy, r), 2.2)}${r > 24 ? ln(`M${n1(cx - r - 8)} ${n1(cy)}A${n1(r + 8)} ${n1(r + 8)} 0 0 1 ${n1(cx + r + 8)} ${n1(cy)}`, 1.5, { dash: dots }) : ''}${tx(cx, inn ? cy : cy - r - 20, val(x), { c: 'di', max: 28, w: inn ? r * 1.7 : g - 8, halo: !inn, fill: inn ? C.ink : null })}${name(cx, 214, x.l, g - 8, { max: 17 })}</g>`;
          })
          .join('')
      );
    },
    spiral: a => {
      const mx = Math.max(...a.map(x => x.v)) || 1,
        cx = 262,
        cy = 122;
      K.D = 4;
      return a
        .map((x, i) => {
          const r = 98 - i * 30,
            th = Math.max(0.12, (1.5 * Math.PI * x.v) / mx),
            a0 = -Math.PI / 2,
            ex = cx + Math.cos(a0 + th) * r,
            ey = cy + Math.sin(a0 + th) * r,
            d = `M${cx} ${cy - r}A${r} ${r} 0 ${th > Math.PI ? 1 : 0} 1 ${n1(ex)} ${n1(ey)}`;
          return `<g class='in'${dl(i * 0.15)}><path d='${d}' stroke='${K.ln}' stroke-width='25' fill='none' pathLength='100' class='sweep'${dl(0.2 + i * 0.2)}/><path d='${d}' stroke='url(#px${i % 3 === 1 ? 'b' : i % 3 ? 'c' : 'g'})' stroke-width='20.5' fill='none' pathLength='100' class='sweep'${dl(0.2 + i * 0.2)}/>${ln(`M${cx - 6} ${cy - r}H${cx - 26}`, 1.3)}${tx(cx - 32, cy - r, x.l, { a: 'end', c: 'di', max: 18, w: 210 })}${tx(clamp(ex + (Math.cos(a0 + th) >= 0 ? 18 : -18), 40, 430), ey + (Math.sin(a0 + th) > 0 ? 18 : -14), val(x), { max: 17, w: 110, a: Math.cos(a0 + th) >= 0 ? 'start' : 'end' })}</g>`;
        })
        .join('');
    },
    marks: a => {
      const n = a.length,
        mx = Math.max(...a.map(x => x.v)) || 1,
        unit = mx <= 14 && a.every(x => x.v === Math.round(x.v)) ? 1 : mx / 12,
        h = 216 / n;
      K.D = 4;
      return a
        .map((x, i) => {
          const m = x.v ? Math.max(1, Math.round(x.v / unit)) : 0,
            y = 14 + h * i,
            f = cast(x.l, '', i),
            sz = Math.min(38, h - 32);
          let s = '';
          const s2 = Math.min(sz, 296 / Math.max(1, m) - 2);
          for (let q = 0; q < m; q++)
            s += `<g class='pop'${dl(0.1 + i * 0.15 + q * 0.05)}>${fig(f, 40 + q * (s2 + 3), y + 24 + sz / 2, s2, { ink: i % 2 ? K.B : K.A, stillfig: m > 6 })}</g>`;
          return `${tx(24, y + 9, x.l, { a: 'start', c: 'di', max: 19, w: 300 })}${s}${tx(456, y + 24 + sz / 2, val(x), { a: 'end', c: 'di', max: 25, w: 100 })}${ln(`M24 ${n1(y + 30 + sz)}H456`, 1.2)}`;
        })
        .join('');
    },
  };
  const count = v => {
    const m = /^(\d{1,9})(\D.*)?$/.exec(v);
    return m ? `data-count='${m[1]}' data-suf='${XE(m[2] || '')}'` : '';
  };
  S.num = {
    sun: o => {
      K.D = 4;
      let d = '';
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU;
        d += `M${n1(240 + Math.cos(a) * 104)} ${n1(108 + Math.sin(a) * 104)}L${n1(240 + Math.cos(a) * (i % 2 ? 122 : 146))} ${n1(108 + Math.sin(a) * (i % 2 ? 122 : 146))}`;
      }
      return (
        flat(disc(240, 108, 92), 'a') +
        `<g>${ln(d, 1.7)}${K.still ? '' : `<animateTransform attributeName='transform' type='rotate' values='0 240 108;3 240 108;6 240 108' calcMode='discrete' dur='1.2s' repeatCount='indefinite'/>`}</g>` +
        `<g class='in'>${tx(240, 108, o.v, { c: 'di', max: 104, w: 400, halo: false, fill: C.ink, at: count(o.v) })}</g>` +
        tx(240, 218, o.l, { c: 'it', max: 21, w: 440 })
      );
    },
    span: o => {
      K.D = 4;
      const w = Math.min(400, wid(o.v, 116, 'di') + 40),
        x0 = 240 - w / 2,
        x1 = 240 + w / 2;
      return (
        flat(slab(x0 + 14, 118, w - 28, 44, 1.4), 'b') +
        `<g class='in'>${tx(240, 100, o.v, { c: 'di', max: 116, w: 400, halo: false, at: count(o.v) })}</g>` +
        `<g class='grow'>${ln(`M${n1(x0)} 178H${n1(x1)}`, 2)}${head(
          [
            [x1 - 9, 178],
            [x1 - 6, 178],
            [x1 - 3, 178],
            [x1, 178],
          ],
          10,
        )}${head(
          [
            [x0 + 9, 178],
            [x0 + 6, 178],
            [x0 + 3, 178],
            [x0, 178],
          ],
          10,
        )}</g>` +
        ln(`M${n1(x0)} 162V194M${n1(x1)} 162V194`, 2) +
        ln(ticks(x0, 178, x1, 30, 5), 1, { cap: false }) +
        tx(240, 214, o.l, { c: 'it', max: 21, w: 440 })
      );
    },
    gauge: o => {
      K.D = 4;
      const cx = 240,
        cy = 150,
        r = 116;
      let t = '';
      for (let i = 0; i <= 50; i++) {
        const a = Math.PI + (i / 50) * Math.PI,
          q = i % 5 ? 8 : 17;
        t += `M${n1(cx + Math.cos(a) * r)} ${n1(cy + Math.sin(a) * r)}L${n1(cx + Math.cos(a) * (r - q))} ${n1(cy + Math.sin(a) * (r - q))}`;
      }
      const e = Math.PI * 1.78;
      return (
        flat(`M${cx} ${cy}L${cx - r + 22} ${cy}A${r - 22} ${r - 22} 0 0 1 ${n1(cx + Math.cos(e) * (r - 22))} ${n1(cy + Math.sin(e) * (r - 22))}Z`, 'a') +
        ln(`M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}Z`, 2.6) +
        ln(t, 1.6, { cap: false }) +
        `<g transform='rotate(140 ${cx} ${cy})'><path d='M${cx + 14} ${cy - 6}L${cx - 92} ${cy - 1}V${cy + 1}L${cx + 14} ${cy + 6}Z' fill='${K.ln}'/>${tr('rotate', [
          [0, `0 ${cx} ${cy}`],
          [1, `146 ${cx} ${cy}`],
          [1.3, `138 ${cx} ${cy}`],
          [1.6, `142 ${cx} ${cy}`],
          [2.6, `139 ${cx} ${cy}`],
          [K.D - 0.4, `141 ${cx} ${cy}`],
          [K.D, `0 ${cx} ${cy}`],
        ])}</g><circle cx='${cx}' cy='${cy}' r='11' fill='${K.ln}'/>` +
        `<g>${tx(cx, 190, o.v, { c: 'di', max: 56, w: 400, at: count(o.v) })}</g>` +
        tx(cx, 228, o.l, { c: 'it', max: 17, w: 440 })
      );
    },
    plate: o => {
      K.D = 4;
      const l = K.flip,
        fx = l ? 108 : 372,
        x = l ? 338 : 142;
      return (
        fig(cast(o.l || o.v, '', 0), fx, 116, 190) +
        `<g class='in'>${tx(x, 98, o.v, { c: 'di', max: 92, w: 262, at: count(o.v) })}</g>` +
        ln(`M${x - 110} 150H${x + 110}`, 2) +
        ln(ticks(x - 110, 150, x + 110, 22, 5), 1.1, { cap: false }) +
        wrap(o.l || '', 250, 21, 'it')
          .slice(0, 2)
          .map((t, i) => tx(x, 182 + i * 25, t, { c: 'it', max: 21, w: 260 }))
          .join('')
      );
    },
    crowd: o => {
      K.D = 4;
      const m = /\d[\d.,\s]*/.exec(o.v),
        v = m ? +m[0].replace(/[\s,]/g, '') : 40,
        n = v > 0 && v <= 60 && v === Math.round(v) ? v : 60,
        cols = n > 24 ? 12 : 8;
      let s = '';
      for (let i = 0; i < n; i++) {
        const c = i % cols,
          r = Math.floor(i / cols),
          q = 200 / cols,
          x = 262 + c * q,
          y = 30 + r * q;
        s += `<g class='pop'${dl(i * 0.012)}>${i % 7 === K.pick % 7 ? flat(disc(x, y, q * 0.4), 'a') : i % 3 ? ln(disc(x, y, q * 0.36), 1.6) : `<path d='${disc(x, y, q * 0.36)}' fill='${K.ln}'/>`}</g>`;
      }
      return (
        s +
        `<g class='in'>${tx(128, 98, o.v, { c: 'di', max: 92, w: 226, at: count(o.v) })}</g>` +
        ln('M30 146H226', 2) +
        wrap(o.l || '', 210, 20, 'it')
          .slice(0, 3)
          .map((t, i) => tx(128, 170 + i * 23, t, { c: 'it', max: 20, w: 226 }))
          .join('')
      );
    },
  };
  /* ---- a list ---- */
  S.seq = {
    sorts: a => {
      const fs = 24,
        cw = t => Math.min(210, wid(t, fs, 'di') + 26),
        rows = [[]];
      let w = 0;
      a.forEach((t, i) => {
        const c = cw(t);
        if (w && w + c > 450) {
          rows.push([]);
          w = 0;
        }
        rows[rows.length - 1].push([t, i, c]);
        w += c + 6;
      });
      const rh = Math.min(74, 220 / rows.length),
        h = Math.min(56, rh - 14),
        top = 120 - (rows.length * rh) / 2;
      K.D = 4;
      let s = '';
      rows.forEach((r, ri) => {
        let x = 240 - (r.reduce((q, z) => q + z[2] + 6, 0) - 6) / 2;
        const y = top + ri * rh + 6;
        r.forEach(([t, i, c]) => {
          const hot = i === K.on,
            d = slab(x, y, c, h, 0.6);
          s += `<g class='drop'${dl(i * 0.12)}>${hat(`M${n1(x + c)} ${n1(y + 4)}l5 4V${n1(y + h + 6)}H${n1(x + 5)}l-4 -6H${n1(x + c)}Z`)}<path d='${d}' fill='${K.sh}'/>${hot ? flat(d, 'a') : ''}${ln(d, 2)}${ln(`M${n1(x + 5)} ${n1(y + h - 7)}h${n1(c - 10)}`, 1)}${tx(x + c / 2, y + h / 2 - 2, t, { c: 'di', max: fs, w: c - 14, halo: false, fill: hot ? C.ink : null })}</g>`;
          x += c + 6;
        });
      });
      return s;
    },
    pegs: a => {
      const n = a.length,
        two = n > 4,
        rows = two ? [a.slice(0, Math.ceil(n / 2)), a.slice(Math.ceil(n / 2))] : [a];
      K.D = 4;
      let s = '',
        k = 0;
      rows.forEach((r, ri) => {
        const y = two ? 34 + ri * 104 : 62,
          g = 440 / r.length;
        s += ln(`M-10 ${y - 8}Q240 ${y + 16} 490 ${y - 8}`, 2);
        r.forEach((t, i) => {
          const x = 20 + g * (i + 0.5),
            yy = y + 4 - Math.pow((x - 240) / 250, 2) * 12 + 2,
            w = Math.min(g - 12, wid(t, 18) + 28),
            hot = k === K.on,
            d = slab(-w / 2, 8, w, two ? 42 : 60, 1);
          s += `<g transform='translate(${n1(x)} ${n1(yy)})'><g class='sway'${dl(-(k * 0.37))}><path d='${d}' fill='${K.sh}'/>${hot ? flat(d, 'a') : k % 3 === 1 ? flat(d, 'b') : ''}${ln(d, 2)}<path d='M-4 -5h8l2 20h-12Z' fill='${K.ln}'/>${tx(0, two ? 32 : 40, t, { w: w - 12, max: 19, halo: false, fill: hot || k % 3 === 1 ? C.ink : null })}</g></g>`;
          k++;
        });
      });
      return s;
    },
    beads: a => {
      const n = a.length,
        X = i => 36 + (n > 1 ? (i * 408) / (n - 1) : 204),
        Y = i => 118 + Math.sin(i * 1.5) * 30;
      K.D = 4;
      let p = `M-10 118`;
      for (let x = -10; x <= 490; x += 8) p += `L${x} ${n1(118 + Math.sin(((x - 36) / (408 / Math.max(1, n - 1))) * 1.5) * 30)}`;
      let s = ln(p, 1.8);
      a.forEach((t, i) => {
        const r = Math.min(26, 190 / n),
          hot = i === K.on,
          up = i % 2 ? 1 : -1,
          x = X(i),
          y = Y(i);
        s += `<g class='pop'${dl(i * 0.1)}><path d='${disc(x, y, r)}' fill='${K.sh}'/>${hot ? flat(disc(x, y, r), 'a') : i % 3 === 0 ? hat(disc(x, y, r), { t: 'l' }) : i % 3 === 1 ? flat(disc(x, y, r), 'b') : ''}${ln(disc(x, y, r), hot ? 3 : 2)}${ln(`M${n1(x)} ${n1(y + up * (r + 3))}v${up * 9}`, 1.3)}${tx(x, y + up * (r + 23), t, { w: Math.min(120, (2 * 408) / Math.max(1, n - 1) - 8, 2 * Math.min(x + 24, W + 24 - x)), max: 17 })}</g>`;
      });
      return s;
    },
  };
  /* ---- points on a plane ---- */
  S.map = {
    chart: a =>
      plane(a, () => {
        let s = '';
        for (let i = 1; i < 8; i++) s += ln(`M${i * 60} 8V232`, 0.8, { dash: '2 6' });
        for (let i = 1; i < 5; i++) s += ln(`M10 ${i * 48}H470`, 0.8, { dash: '2 6' });
        return s + ln('M10 8H470V232H10Z', 1.8) + ln(ticks(10, 232, 470, 46, 5), 1, { cap: false });
      }),
    island: a =>
      plane(a, P => {
        let s = '';
        for (const [m, w] of [
          [62, 1.2],
          [44, 1.2],
          [27, 1.6],
        ])
          for (const [x, y] of P) s += `<path d='${disc(x, y, m * 1.15, m * 0.82)}' fill='${m === 27 ? 'url(#pxb)' : K.pp}' stroke='${K.ln}' stroke-width='${w}'/>`;
        return s;
      }),
  };
  function plane(a, bg) {
    K.D = 4.4;
    const P = a.map(p => [50 + p.x * 372, 206 - p.y * 170]),
      q = K.on;
    let s = bg(P);
    if (q >= 0 && a[q]) {
      a.map((_, i) => [i, Math.hypot(P[i][0] - P[q][0], P[i][1] - P[q][1])])
        .filter(x => x[0] !== q)
        .sort((x, y) => x[1] - y[1])
        .slice(0, 2)
        .forEach(([i], j) => {
          const w = wire(P[q], P[i], 0, 14, 10);
          s += `<g class='in'${dl(0.5 + j * 0.3)}>${`<path d='${D(w)}' stroke='url(#pxg)' stroke-width='8' fill='none'/>`}${ln(D(w), 2)}</g>`;
        });
      s += `<circle cx='${n1(P[q][0])}' cy='${n1(P[q][1])}' r='14' fill='none' stroke='${K.ln}' stroke-width='1.6'>${K.still ? '' : `<animate attributeName='r' values='12;17;22;27;32' calcMode='discrete' dur='1.4s' repeatCount='indefinite'/><animate attributeName='opacity' values='1;.8;.6;.4;.2' calcMode='discrete' dur='1.4s' repeatCount='indefinite'/>`}</circle>`;
    }
    const taken = P.map(([x, y]) => [x - 11, y - 11, x + 11, y + 11]);
    a.forEach((p, i) => {
      const [x, y] = P[i],
        lw = Math.min(150, wid(p.l, 18, 'di')),
        at = (p.x < 0.72 ? [0, 1, 2, 3] : [1, 0, 2, 3])
          .map(
            k =>
              [
                [x + 17, y, 'start'],
                [x - 17, y, 'end'],
                [x, y + 22, 'middle'],
                [x, y - 22, 'middle'],
              ][k],
          )
          .map(([X, Y, an2]) => {
            const l = an2 === 'start' ? X : an2 === 'end' ? X - lw : X - lw / 2;
            return [X, Y, an2, [l, Y - 9, l + lw, Y + 9]];
          }),
        free = at.find(([, , , b]) => b[0] > -10 && b[2] < W + 10 && !taken.some((t, j) => j !== i && b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) || at[0];
      taken.push(free[3]);
      const ks = {
        a: () => flat(disc(x, y, 9), 'a') + ln(disc(x, y, 9), 2),
        b: () => `<path d='${disc(x, y, 8)}' fill='${K.sh}'/>` + ln(disc(x, y, 8), 2) + `<circle cx='${n1(x)}' cy='${n1(y)}' r='2.4' fill='${K.ln}'/>`,
        g: () => `<path d='${star(x, y, 12, 8)}' fill='${K.ln}'/>`,
        r: () =>
          flat(
            cut(
              [
                [x, y - 11],
                [x + 10, y + 7],
                [x - 10, y + 7],
              ],
              5,
              0.3,
              20,
            ),
            'r',
          ) + ln(`M${n1(x)} ${n1(y - 11)}l10 18h-20Z`, 1.6),
      };
      s += `<g class='pop'${dl(i * 0.14)}>${(ks[p.c] || ks.b)()}${tx(free[0], free[1], p.l, { a: free[2], max: 18, w: 150, c: 'di' })}</g>`;
    });
    return s;
  }
  /* ---- a word ---- */
  S.term = {
    specimen: o => {
      K.D = 4;
      const l = K.flip,
        fx = l ? 372 : 104,
        x = l ? 24 : 216,
        w = 246,
        big = Math.min(54, w / wid(o.w, 1, 'di')),
        two = big < 27 && /\s/.test(o.w) ? wrap(o.w, w, 38, 'di').slice(0, 2) : [o.w],
        fs = two.length > 1 ? Math.min(...two.map(t => Math.min(40, w / wid(t, 1, 'di')))) : big,
        D2 = wrap(o.d || '', w, 18, 'it').slice(0, 3),
        H2 = two.length * fs * 1.05 + 20 + D2.length * 25;
      let y = 118 - H2 / 2 + fs * 0.5,
        s = fig(K.art, fx, 118, 200);
      two.forEach(t => {
        s += `<g class='in'>${tx(x, y, t, { a: 'start', c: 'di', max: fs, w })}</g>`;
        y += fs * 1.05;
      });
      y += 2 - fs * 0.42;
      s += `<g class='grow'>${ln(`M${x} ${n1(y)}h${w}`, 2.2)}</g>` + ln(ticks(x, y, x + w, 26, 4), 1, { cap: false });
      y += 28;
      D2.forEach((t, i) => {
        s += `<g class='in'${dl(0.25 + i * 0.1)}>${tx(x, y + i * 25, t, { a: 'start', c: 'it', max: 18, w })}</g>`;
      });
      return s;
    },
    initial: o => {
      K.D = 4;
      const ch = [...o.w][0].toUpperCase(),
        D2 = wrap(o.d || '', 250, 19, 'it').slice(0, 3);
      return (
        `<text x='116' y='216' font-size='270' text-anchor='middle' class='di' fill='url(#pxb)'>${XE(ch)}</text><text x='121' y='220' font-size='270' text-anchor='middle' class='di' fill='none' stroke='${K.ln}' stroke-width='1.8'>${XE(ch)}</text>` +
        fig(K.art, 408, 62, 104) +
        `<g class='in'>${tx(218, 124, o.w, { a: 'start', c: 'di', max: 44, w: 250 })}</g>` +
        D2.map((t, i) => `<g class='in'${dl(0.25 + i * 0.1)}>${tx(218, 162 + i * 25, t, { a: 'start', c: 'it', max: 19, w: 250 })}</g>`).join('')
      );
    },
    label: o => {
      K.D = 4;
      const d = 'M52 8H428V232H52Z',
        w = Math.min(330, wid(o.w, 34, 'di') + 40),
        D2 = wrap(o.d || '', 340, 16, 'it').slice(0, 2);
      return (
        flat(slab(52, 8, 376, 224, 1), 'b') +
        ln(d, 3) +
        ln('M60 16H420V224H60Z', 1.2) +
        [
          [60, 16],
          [420, 16],
          [60, 224],
          [420, 224],
        ]
          .map(([x, y]) => `<path d='${star(x, y, 9, 6)}' fill='${K.ln}'/>`)
          .join('') +
        fig(K.art, 240, 82, 128) +
        `<path d='${slab(240 - w / 2, 142, w, 42, 0.8)}' fill='${C.ink}'/>` +
        `<g class='in'>${tx(240, 163, o.w, { c: 'di', max: 34, w: w - 28, halo: false, fill: C.sheet })}</g>` +
        D2.map((t, i) => tx(240, 196 + i * 17 + (D2.length > 1 ? 0 : 6), t, { c: 'it', max: 16, w: 340, halo: false, fill: C.ink })).join('')
      );
    },
    between: o => {
      K.D = 4;
      const D2 = wrap(o.d || '', 300, 20, 'it').slice(0, 2);
      return (
        fig(K.art, 60, 120, 124) +
        fig(K.art2, 420, 120, 124, { ink: K.B }) +
        `<g class='in'>${tx(240, D2.length ? 92 : 118, o.w, { c: 'di', max: 50, w: 236 })}</g><g class='grow'>${ln('M136 126H344', 2)}</g>` +
        `<path d='${star(240, 126, 9, 8)}' fill='${K.ln}'/>` +
        D2.map((t, i) => tx(240, 158 + i * 25, t, { c: 'it', max: 20, w: 240 })).join('')
      );
    },
  };
  /* ---- the values a program holds now ---- */
  S.vars = {
    ledger: a => {
      const n = a.length,
        h = Math.min(44, 220 / n),
        y0 = 120 - (n * h) / 2,
        c = 186;
      K.D = 3;
      return (
        `<path d='${slab(20, y0, 440, n * h, 0.8)}' fill='${K.sh}'/>` +
        a
          .map((x, i) => {
            const y = y0 + i * h,
              d = slab(20, y + 1, 440, h - 2, 0.5);
            return `<g class='in'${dl(i * 0.07)}>${x.c ? `<g class='beat'>${flat(d, 'a')}</g>` : ''}${ln(`M20 ${n1(y + h)}H460`, 1.4)}${tx(34, y + h / 2, x.n, { a: 'start', c: 'it', max: 17, w: c - 46, halo: false, fill: x.c ? C.ink : null })}${tx(c + 14, y + h / 2, x.v || '—', { a: 'start', c: 'mo', max: 17, w: 460 - c - 26, halo: false, fill: x.c ? C.ink : null })}</g>`;
          })
          .join('') +
        ln(slab(20, y0, 440, n * h, 0.8), 2.4) +
        ln(`M${c} ${n1(y0)}V${n1(y0 + n * h)}`, 1.4)
      );
    },
    tags: a => {
      const n = a.length,
        h = Math.min(46, 224 / n),
        y0 = 120 - (n * h) / 2;
      K.D = 3;
      return (
        ln(`M24 ${n1(y0 - 4)}V${n1(y0 + n * h)}`, 2.2) +
        a
          .map((x, i) => {
            const y = y0 + (i + 0.5) * h,
              w = clamp(wid(x.v || '—', 17, 'mo') + 46, 90, 268),
              hh = Math.min(34, h - 8),
              d = `M196 ${n1(y)}L${n1(196 + 12)} ${n1(y - hh / 2)}H${n1(196 + w)}V${n1(y + hh / 2)}H208Z`;
            return `<g class='in'${dl(i * 0.07)}>${ln(`M24 ${n1(y)}H196`, 1.4, { dash: '3 4' })}${tx(38, y - 1, x.n, { a: 'start', c: 'it', max: 18, w: 146 })}<path d='${d}' fill='${K.sh}'/>${x.c ? `<g class='beat'>${flat(d, 'a', '', "transform='translate(-3 -3)'")}</g>` : i % 2 ? flat(d, 'b') : ''}${ln(d, 2)}<circle cx='210' cy='${n1(y)}' r='3' fill='${K.pp}' stroke='${K.ln}' stroke-width='1.4'/>${tx(222, y, x.v || '—', { a: 'start', c: 'mo', max: 17, w: w - 36, halo: false, fill: x.c || i % 2 ? C.ink : null })}</g>`;
          })
          .join('')
      );
    },
  };

  /* ================= the choice: a seed from the words picks one print out of all of them ================= */
  const KINDS = Object.keys(S),
    kindOf = v => KINDS.find(k => v && v[k]);
  /* a full ground would fight a picture that already has one */
  const QUIET = {
    strata: 1,
    depth: 1,
    tower: 1,
    sun: 1,
    label: 1,
    initial: 1,
    island: 1,
    chart: 1,
    comb: 1,
    viaduct: 0,
    wheel: 1,
    clock: 1,
    spiral: 1,
    ledger: 1,
    span: 1,
    dial: 1,
    gauge: 1,
    rays: 1,
    bars: 1,
    columns: 1,
    marks: 1,
    crowd: 1,
    stairs: 1,
    hopper: 1,
    specimen: 1,
    between: 1,
    plate: 1,
    tags: 1,
    strip: 1,
    beads: 0,
    press: 1,
  };
  function setup(v, o) {
    const kind = kindOf(v),
      ev = kind === 'time' && v.time.ev,
      /* moments close together only have room for their names as moons */ tight =
        ev && ev.some((e, i) => i && e.t - ev[i - 1].t < 0.24 * (ev[ev.length - 1].t - ev[0].t)),
      names = tight ? ['moons'] : Object.keys(S[kind]),
      sd = hash(JSON.stringify(v[kind]) + '|' + (o.salt || 0)),
      R = rng(sd),
      pick = a => a[Math.floor(R() * a.length)],
      how = o.how && S[kind][o.how] ? o.how : names[(sd >>> 3) % names.length],
      words = JSON.stringify(v[kind]),
      hasBad = /"c":"r"|"ok":false/.test(words);
    let inks = o.inks || SETS[Math.floor(R() * SETS.length)];
    if (o.salt) inks = SETS[Math.floor(R() * SETS.length)];
    let card = pick(CARD),
      ground = pick(GROUNDS);
    if (o.bleed) card = 'bleed';
    if (QUIET[how]) {
      ground = 'none';
      if (card !== 'night' && card !== 'bleed') card = 'open';
    }
    if (card === 'block' || card === 'label') ground = 'none';
    if (card === 'night' && ground !== 'sky') ground = R() < 0.5 ? 'none' : 'sky';
    if (card === 'tile' && ground === 'lattice') ground = 'none';
    if (card !== 'bleed' && ['strata', 'depth', 'label', 'island', 'ledger', 'bars', 'columns'].includes(how)) card = 'open';
    const night = card === 'night',
      art = Press.pick(words, null, sd),
      art2 = Press.fig(words, { not: [art] });
    return {
      kind,
      how,
      R,
      pick: Math.floor(R() * 97),
      A: inks[0],
      B: card === 'block' && R() < 0.5 ? inks[1] : inks[1],
      ln: night ? C.sheet : C.ink,
      pp: night ? C.ink : card === 'block' || card === 'bleed' ? inks[1] : C.paper,
      sh: night ? '#2a2826' : C.sheet,
      card,
      ground,
      rhythm: pick(RHYTHM),
      route: pick(ROUTES),
      token: pick(CARRY),
      dress: pick(DRESS),
      flip: R() < 0.5,
      bow: R() < 0.5,
      arc: 0.7 + R() * 0.7,
      res: o.res || 1.1,
      still: !!o.still,
      lang: o.lang,
      cast: {},
      own: o.own || [],
      D: 4,
      id: (o.id || '') + sd.toString(36),
      on: v.on == null ? (v.q == null ? -1 : v.q) : v.on,
      art,
      art2,
      hasBad,
    };
  }
  /* paper, frame and marks round the picture */
  function card() {
    const c = K.card;
    if (c === 'block') return flat(slab(-14, -12, 508, 264, 1.6), 'b');
    if (c === 'night') return flat(slab(-14, -12, 508, 264, 1.6), 'k');
    if (c === 'label')
      return (
        `<path d='${slab(-12, -10, 504, 260, 0.8)}' fill='${C.sheet}'/>` +
        `<path d='M-12 -10H492V250H-12Z' fill='none' stroke='url(#pxb)' stroke-width='11'/>` +
        ln('M-18 -15H498V255H-18Z', 1.2) +
        ln('M-6 -4H486V244H-6Z', 2.4)
      );
    if (c === 'tile') {
      let d = '';
      for (let x = 6; x < W; x += 24) for (let y = 0; y < H + 6; y += 24) d += `M${x} ${y}h.1`;
      return ln(d, 1.6, { at: "opacity='.45'" }) + `<rect x='-12' y='-10' width='504' height='260' rx='16' fill='none' stroke='${K.ln}' stroke-width='1.2'/>`;
    }
    return '';
  }
  /* o: inks, salt (another print of the same sentence), how (a staging by name), res, still, lang,
     bleed (no paper under it), own (names that already have a figure, as [name, figure]) */
  function draw(v, o = {}) {
    K = setup(v, o);
    const k = K,
      g = GROUND[K.ground](),
      c = card(),
      body = S[K.kind][K.how](v[K.kind]);
    K = null;
    return { svg: `<svg viewBox='-16 -14 512 268' class='px plate' xmlns='http://www.w3.org/2000/svg' style='--pp:${k.pp};--ln:${k.ln}'>${c}${g}${body}</svg>`, k };
  }
  const styles = [GROUNDS.length, CARRY.length, RHYTHM.length, ROUTES.length, DRESS.length, SETS.length].reduce((a, b) => a * b, 1);
  const css = `.plate{display:block;width:100%;height:100%;overflow:visible}.plate .halo{stroke:var(--pp)}.ca{font-family:'Libre Caslon Text',Georgia,serif;font-weight:700}
.in{animation:in .4s ease-out both}@keyframes in{from{opacity:0;transform:translateY(5px)}}
.pop{transform-box:fill-box;transform-origin:center;animation:pop .42s cubic-bezier(.3,1.5,.5,1) both}@keyframes pop{from{opacity:0;transform:scale(.6) rotate(-4deg)}}
.drop{animation:dropin .4s cubic-bezier(.3,1.4,.5,1) both}@keyframes dropin{from{opacity:0;transform:translateY(-34px) rotate(-3deg)}}
.grow{transform-box:fill-box;transform-origin:0 50%;animation:grow .8s steps(9) both}@keyframes grow{from{transform:scaleX(0)}}
.rise{transform-box:fill-box;transform-origin:50% 100%;animation:rise .8s steps(9) both}@keyframes rise{from{transform:scaleY(0)}}
.sweep{stroke-dasharray:100 100;animation:sweep 1.1s steps(14) both}@keyframes sweep{from{stroke-dashoffset:100}}
.beat{animation:beat 1.6s steps(4) infinite}@keyframes beat{50%{opacity:.45}}.tw{transform-box:fill-box;transform-origin:center;animation:tw 1.8s steps(3) infinite}@keyframes tw{50%{transform:scale(.45)}}
.sway{animation:sway 2.4s ease-in-out infinite}@keyframes sway{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}.wob{animation:wob .6s steps(3) infinite}@keyframes wob{0%{transform:rotate(-5deg)}50%{transform:rotate(4deg)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
  return { S, KINDS, draw, kindOf, css, styles, W, H, stagings: KINDS.reduce((a, k) => a + Object.keys(S[k]).length, 0) };
})();

export { Plates }
