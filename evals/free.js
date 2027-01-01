/* A drawing that a model has made with no list to choose from, printed in Collage, and measured.

   The model decides what is drawn and where. This page decides how it is printed: every ink becomes the grainy ink of the press, laid a little beside its
   black line, and every edge is cut by hand. So two drawings have nothing in common but the hand that printed them.

   Free.show(answer)   puts the svg of an answer on the page; what may stand in it is settled by Shot.picture, as in the apps
   Free.faults()       what can be seen to be wrong without any taste: cut off, lying on each other, too small to read */
const Free = (() => {
  'use strict';
  const { C, INK } = Press, FLAT = { [C.ink]: 1, [C.sheet]: 1, [C.paper]: 1, [C.shade]: 1 }, SHAPE = 'rect,circle,ellipse,polygon,polyline,path,line', NS = 'http://www.w3.org/2000/svg';
  const rgb = c => { const m = /^#([\da-f]{6})$/i.exec(c) || (/^#[\da-f]{3}$/i.test(c) && [0, c.slice(1).replace(/./g, '$&$&')]); return m ? [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)) : null; };
  /* the nearest thing that the press has */
  const near = c => { const a = rgb(String(c).trim() === 'white' ? C.sheet : String(c).trim() === 'black' ? C.ink : c); if (!a) return ''; let best = '', d = 1e9; for (const k of [...Object.keys(FLAT), ...Object.values(INK)]) { const b = rgb(k), e = a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0); if (e < d) { d = e; best = k; } } return best; };
  /* what an element takes from the groups around it */
  const own = (e, k) => { for (let x = e; x && x.getAttribute; x = x.parentNode) { const v = x.getAttribute(k); if (v != null) return v; } return ''; };
  let svg = null;

  function print() {
    const box = svg.viewBox.baseVal, defs = document.createElementNS(NS, 'defs'), used = new Map(); svg.prepend(defs);
    defs.innerHTML = `<filter id='cut' filterUnits='userSpaceOnUse' x='${box.x - 20}' y='${box.y - 20}' width='${box.width + 40}' height='${box.height + 40}'><feTurbulence type='fractalNoise' baseFrequency='.035' numOctaves='2' seed='${Press.hash(svg.textContent) % 97}'/><feDisplacementMap in='SourceGraphic' scale='3.2' xChannelSelector='R' yChannelSelector='G'/></filter><pattern id='hatch' patternUnits='userSpaceOnUse' width='6' height='6' patternTransform='rotate(-45)'><rect width='6' height='1.6' fill='${C.ink}'/></pattern>`;
    const ink = c => { if (!used.has(c)) { const id = 'ink' + used.size; used.set(c, id); defs.insertAdjacentHTML('beforeend', `<pattern id='${id}' patternUnits='userSpaceOnUse' width='170' height='170'><image href='${Press.tile(c)}' width='170' height='170'/></pattern>`); } return `url(#${used.get(c)})`; };
    for (const e of [...svg.querySelectorAll(SHAPE)]) {
      if (e.closest('defs,marker')) continue;
      const fill = own(e, 'fill') || (e.localName === 'line' ? 'none' : C.ink), line = own(e, 'stroke'); if (line && line !== 'none') e.setAttribute('stroke', near(line) || C.ink);
      e.setAttribute('filter', 'url(#cut)'); if (fill === 'none' || e.localName === 'line') { e.setAttribute('fill', 'none'); continue; }
      const c = near(fill), put = (f, by) => { const k = e.cloneNode(); for (const a of ['id', 'marker-end', 'marker-start', 'stroke-dasharray']) k.removeAttribute(a); k.setAttribute('fill', f); k.setAttribute('stroke', 'none'); if (by) k.setAttribute('transform', `translate(${by}) ${e.getAttribute('transform') || ''}`); k.dataset.print = '1'; e.before(k); };
      if (fill === 'hatch') { put(C.sheet); put('url(#hatch)'); e.setAttribute('fill', 'none'); e.dataset.full = '1'; }
      else if (FLAT[c]) e.setAttribute('fill', c);
      else { put(C.sheet); put(ink(c), '2.4 2'); e.setAttribute('fill', 'none'); e.dataset.full = '1'; }
    }
    for (const t of svg.querySelectorAll('text,tspan')) { const c = t.getAttribute('fill'); if (c) t.setAttribute('fill', near(c) || C.ink); }
  }

  function show(answer) {
    const host = document.querySelector('#art'); svg = null; if (!Shot.picture(host, answer, '')) return false;
    svg = host.querySelector('svg'); print(); return true;
  }

  function faults() {
    const out = [], V = svg.viewBox.baseVal, to = svg.getScreenCTM().inverse(), at = e => { const r = e.getBoundingClientRect(), p = (x, y) => new DOMPoint(x, y).matrixTransform(to), a = p(r.left, r.top), b = p(r.right, r.bottom); return { l: a.x, t: a.y, r: b.x, b: b.y }; };
    const texts = [...svg.querySelectorAll('text')].filter(t => t.textContent.trim()).map(e => ({ e, s: e.textContent.trim().slice(0, 50), ...at(e) })), say = (t, how) => out.push(`"${t.s}" ${how}`), n = Math.round;
    for (const t of texts) {
      if (t.l < V.x - 1 || t.r > V.x + V.width + 1 || t.t < V.y - 2 || t.b > V.y + V.height + 2) say(t, `is cut off by the edge of the picture (it takes x ${n(t.l)} to ${n(t.r)}, y ${n(t.t)} to ${n(t.b)})`);
      const size = parseFloat(getComputedStyle(t.e).fontSize); if (size < 14.5) say(t, `is set in ${size}, too small to read`);
    }
    for (let i = 0; i < texts.length; i++) for (let k = i + 1; k < texts.length; k++) { const a = texts[i], b = texts[k], w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (w > 3 && h > 6) say(a, `lies on "${b.s}"`); }
    /* lines that go through letters, when nothing opaque lies between the two */
    const all = [...svg.querySelectorAll(SHAPE)].filter(e => !e.closest('defs,marker')), order = [...svg.querySelectorAll('*')], full = all.filter(e => e.getAttribute('fill') !== 'none');
    for (const e of all) {
      if (e.dataset.print || !own(e, 'stroke') || own(e, 'stroke') === 'none') { } else {
        const len = e.getTotalLength(), m = e.getCTM(), hit = new Set(), me = order.indexOf(e);
        for (let d = 0; d <= len; d += 4) { const q = e.getPointAtLength(d), p = new DOMPoint(q.x, q.y).matrixTransform(e.getScreenCTM()).matrixTransform(to);
          for (const t of texts) if (!hit.has(t) && p.x > t.l + 3 && p.x < t.r - 3 && p.y > t.t + 5 && p.y < t.b - 5) { const mine = order.indexOf(t.e); if (!full.some(f => { const i = order.indexOf(f); if (i <= me || i >= mine && mine > me) return false; const z = new DOMPoint(p.x, p.y).matrixTransform(svg.getScreenCTM()).matrixTransform(f.getScreenCTM().inverse()); return f.isPointInFill(z); })) hit.add(t); } }
        hit.forEach(t => say(t, 'has a line going through it'));
      }
      const r = e.dataset.print ? null : at(e); if (r && (r.r > V.x + V.width + 6 || r.l < V.x - 6 || r.b > V.y + V.height + 6 || r.t < V.y - 6)) out.push(`a ${e.localName} is cut off by the edge (it takes x ${n(r.l)} to ${n(r.r)}, y ${n(r.t)} to ${n(r.b)}; the picture is ${V.width} by ${V.height})`);
    }
    return [...new Set(out)].slice(0, 14);
  }
  return { show, faults };
})();
