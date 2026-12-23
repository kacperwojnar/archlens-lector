"""Every engraving is really printed: something flat, something black, inside its field, and moving from frame to frame."""

PRINT = """() => {
  const count = d => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; return n; }, px = 110, bad = [], still = [];
  for (const [name, draw] of Object.entries(Press.FIG)) {
    const one = t => { const [G, K] = [0, 1].map(() => Press.canvas(px * 1.12, px * 1.12)), [g, k] = [G, K].map(c => { const q = c.getContext('2d', { willReadFrequently: true }); q.setTransform(px / 400, 0, 0, px / 400, px * .06, px * .06); q.fillStyle = q.strokeStyle = '#000'; return q; });
      draw({ g, k, s: px / 400, R: Press.rng(name), t }); return [g, k].map(q => q.getImageData(0, 0, G.width, G.height).data); };
    try {
      const [flat, line] = one(0), a = count(flat), b = count(line), all = line.length / 4;
      if (a < all * .015 || b < all * .01 || b > all * .75) bad.push([name, a / all, b / all]);
      const moved = [1, 2, 3, 5].some(i => { const [f, l] = one(i / 8); return l.some((v, j) => Math.abs(v - line[j]) > 90) || f.some((v, j) => Math.abs(v - flat[j]) > 90); });
      if (!moved) still.push(name);
    } catch (e) { bad.push([name, e.message]); }
  }
  return { n: Object.keys(Press.FIG).length, bad, still };
}"""


def test_every_engraving_prints_and_moves(apps, visit):
    page = visit(apps.archlens + "/")
    got = page.evaluate(PRINT)
    assert got["n"] >= 155 and got["bad"] == []
    assert got["still"] == [], "these stand still"
