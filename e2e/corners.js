/* What is wrong with the page as it stands, found without knowing the page: raw signs, words of the other language, buttons without a
   name or under something else, text that is cut or cannot be read, a page wider than the window. */
([lang, skip]) => {
  const bad = [], seen = new Set(), say = (what, e, more = '') => { const at = e && e.nodeType === 1 ? (e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) : ''; const line = `${what} ${at} ${more}`.trim().slice(0, 230); if (!seen.has(line)) { seen.add(line); bad.push(line); } };
  const shown = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? r : null; };
  const inWin = r => r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  // the part of an element that its scrolling parents let through
  const seenPart = e => { const r = e.getBoundingClientRect(), b = { left: Math.max(0, r.left), top: Math.max(0, r.top), right: Math.min(innerWidth, r.right), bottom: Math.min(innerHeight, r.bottom) }; for (let p = e.parentElement, s = getComputedStyle(e); p && s.position !== 'fixed'; s = getComputedStyle(p), p = p.parentElement) { const q = getComputedStyle(p); if (q.overflowX === 'visible' && q.overflowY === 'visible') continue; const c = p.getBoundingClientRect(); b.left = Math.max(b.left, c.left); b.top = Math.max(b.top, c.top); b.right = Math.min(b.right, c.right); b.bottom = Math.min(b.bottom, c.bottom); } return b; };
  const over = [...document.querySelectorAll('[role=dialog],[aria-modal],.modal,#sets,[role=menu],#woMenu,#searchPop,#viewPop' + (innerWidth <= 900 ? ',#wo,#right,.side,#left.open,#scrim' : ''))].filter(shown);
  if (document.documentElement.scrollWidth > innerWidth + 1) say('wider than the window', document.documentElement, document.documentElement.scrollWidth + ' > ' + innerWidth);
  // what people and code have said is not the page's own text
  const own = e => !e.closest(skip);
  const lum = c => { const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const px = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgba = s => { px.clearRect(0, 0, 1, 1); px.fillStyle = s; px.fillRect(0, 0, 1, 1); return [...px.getImageData(0, 0, 1, 1).data]; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement, t = n.textContent.trim(); if (!t || !e || /^(SCRIPT|STYLE|TEMPLATE|TEXTAREA|OPTION|NOSCRIPT)$/.test(e.tagName) || !shown(e)) continue;
    if (/\bundefined\b|\[object |\bNaN\b|\{\d\}/.test(t) && !e.closest('pre,code')) say('raw value', e, t);
    if (!e.closest('pre,code,.tk-u,[data-raw]') && /\*\*\S|(^|\s)`[^`]+`/.test(t)) say('raw marks', e, t);
    if (own(e)) {
      if (lang === 'pl' && /\b(the|and|with|your|from|this|click|settings|open|close|show|again|loading|nothing)\b/i.test(t)) say('English word', e, t);
      if (lang === 'en' && /[ąćęłńśźż]/i.test(t)) say('Polish word', e, t);
    }
    if (t.length < 2 || e.closest('#lift')) continue; const range = document.createRange(); range.selectNodeContents(n); const r = range.getBoundingClientRect(); if (!inWin(r) || r.width < 2) continue;
    const st = getComputedStyle(e); let k = e, back = null, art = false;
    for (; k && !back; k = k.parentElement) { const s = getComputedStyle(k); if (s.backgroundImage !== 'none' || k.tagName === 'svg') art = true; const c = rgba(s.backgroundColor); if (c[3] > 200) back = c; }
    if (back && !art && !e.closest('svg,[disabled],[aria-disabled=true]')) { let o = 1; for (let q = e; q; q = q.parentElement) o *= +getComputedStyle(q).opacity; const c = rgba(st.color), a = c[3] / 255 * o, mix = c.slice(0, 3).map((v, i) => v * a + back[i] * (1 - a)), x = lum(mix), y = lum(back), ratio = (Math.max(x, y) + .05) / (Math.min(x, y) + .05); if (ratio < 2.6) say('hard to read ' + ratio.toFixed(1), e, t.slice(0, 60)); }
  }
  for (const b of document.querySelectorAll('button,a[href],input,select,textarea,summary')) {
    const r = shown(b); if (!r || b.closest('[inert],[aria-hidden=true]')) continue;
    const name = (b.getAttribute('aria-label') || b.title || b.innerText || b.placeholder || (b.labels && b.labels[0] && b.labels[0].innerText) || b.getAttribute('data-tip') || (b.getAttribute('aria-labelledby') && 'x') || '').trim(); if (!name) say('no name', b, b.outerHTML.slice(0, 90));
    if (b.tagName === 'BUTTON') { const s = getComputedStyle(b); if (b.scrollWidth > b.clientWidth + 2 && s.overflowX !== 'visible' && s.textOverflow !== 'ellipsis') say('cut', b, name); }
    const v = seenPart(b), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; if (b.disabled || x < v.left + 2 || y < v.top + 2 || x > v.right - 2 || y > v.bottom - 2) continue;
    const top = document.elementFromPoint(x, y); if (top && !over.some(o => o.contains(top) && !o.contains(b)) && !b.contains(top) && !top.contains(b) && !(b.labels && [...b.labels].some(l => l.contains(top)))) say('under something', b, `"${name.slice(0, 40)}" under ${top.id ? '#' + top.id : top.tagName.toLowerCase() + '.' + (top.className.baseVal ?? top.className)}`);
  }
  return bad;
}
