// Zwevingsmeter. Klinken twee snaren samen, dan bevat elke deeltoon twee frequenties vlak bij elkaar.
// Per deeltoon: verschuif naar 0 Hz, filter, en pas twee uitstervende trillingen op het signaal.
const Beat = (() => {
  const { N, partials, cents } = Engine;

  // laatste aanslag: niveau dat binnen 20 ms omhoog springt (zweving stijgt langzamer)
  function onset(x, sr) {
    const h = Math.round(sr / 100), n = Math.floor(x.length / h), r = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = i * h; j < (i + 1) * h; j++) s += x[j] * x[j]; r[i] = Math.sqrt(s / h); }
    const top = Math.max(...r);
    for (let i = n - 12; i > 2; i--) {
      const next = Math.max(...r.subarray(i, i + 10));
      if (next > top * .15 && r[i - 2] < next * .4 && Math.max(r[i], r[i + 1]) > next * .75) return i * h;
    }
    return r[0] > top * .02 ? 0 : -1;
  }
  // complexe omhullende rond frequentie f
  function envelope(x, sr, from, f, f1) {
    const st = .59 / Math.min(f1 * .9, 120), blk = Math.round(sr / 500), n = Math.floor((x.length - from) / blk);
    const br = new Float64Array(n), bi = new Float64Array(n), w = 2 * Math.PI * f / sr, cw = Math.cos(w), sw = Math.sin(w);
    let c = 1, s = 0;
    for (let i = 0, k = from; i < n; i++) {
      let a = 0, b = 0;
      for (let j = 0; j < blk; j++, k++) { a += x[k] * c; b -= x[k] * s; const t = c * cw - s * sw; s = s * cw + c * sw; c = t; }
      br[i] = a; bi[i] = b;
      const g = Math.hypot(c, s); c /= g; s /= g;
    }
    const dt = blk / sr, half = Math.ceil(3 * st / dt), ker = [];
    for (let j = -half; j <= half; j++) ker.push(Math.exp(-.5 * (j * dt / st) ** 2));
    const step = Math.max(1, Math.round(1.2 * st / dt)), re = [], im = [];
    for (let i = half; i < n - half; i += step) {
      let a = 0, b = 0;
      for (let j = -half; j <= half; j++) { a += br[i + j] * ker[j + half]; b += bi[i + j] * ker[j + half]; }
      re.push(a); im.push(b);
    }
    return { re, im, hop: step * dt, max: .3 / st };
  }
  // restfout (0..1) bij twee trillingen q = [f1, f2, demping1, demping2]
  function solve({ re, im, hop }, E, q, full) {
    const n = re.length;
    let g11 = 0, g22 = 0, gr = 0, gi = 0, y1r = 0, y1i = 0, y2r = 0, y2i = 0;
    const m1 = Math.exp(-q[2] * hop), m2 = Math.exp(-q[3] * hop), a1 = 2 * Math.PI * q[0] * hop, a2 = 2 * Math.PI * q[1] * hop;
    const c1 = m1 * Math.cos(a1), s1 = m1 * Math.sin(a1), c2 = m2 * Math.cos(a2), s2 = m2 * Math.sin(a2);
    let ar = 1, ai = 0, br = 1, bi = 0;
    for (let k = 0; k < n; k++) {
      const x = re[k], y = im[k];
      g11 += ar * ar + ai * ai; g22 += br * br + bi * bi; gr += ar * br + ai * bi; gi += ar * bi - ai * br;
      y1r += ar * x + ai * y; y1i += ar * y - ai * x; y2r += br * x + bi * y; y2i += br * y - bi * x;
      let t = ar * c1 - ai * s1; ai = ar * s1 + ai * c1; ar = t;
      t = br * c2 - bi * s2; bi = br * s2 + bi * c2; br = t;
    }
    const G1 = g11 * 1.0005, G2 = g22 * 1.0005, det = G1 * G2 - gr * gr - gi * gi;
    const Ar = (G2 * y1r - gr * y2r + gi * y2i) / det, Ai = (G2 * y1i - gr * y2i - gi * y2r) / det;
    const Br = (G1 * y2r - gr * y1r - gi * y1i) / det, Bi = (G1 * y2i - gr * y1i + gi * y1r) / det;
    let e = 1 - (Ar * y1r + Ai * y1i + Br * y2r + Bi * y2i) / E;
    for (const d of [q[2], q[3]]) if (d < 0) e += -d; else if (d > 25) e += (d - 25) * .1;
    return full ? { e, a: Math.sqrt((Ar * Ar + Ai * Ai) * g11), b: Math.sqrt((Br * Br + Bi * Bi) * g22) } : e;
  }
  function simplex(f, x0, d, it) {
    const n = x0.length, S = [x0, ...d.map((v, i) => x0.map((y, j) => j === i ? y + v : y))].map(x => ({ x, y: f(x) }));
    for (let k = 0; k < it; k++) {
      S.sort((a, b) => a.y - b.y);
      const w = S[n], c = x0.map((_, j) => S.slice(0, n).reduce((s, p) => s + p.x[j], 0) / n);
      const at = t => { const x = c.map((v, j) => v + t * (w.x[j] - v)); return { x, y: f(x) }; };
      const r = at(-1);
      if (r.y < S[0].y) { const e = at(-2); S[n] = e.y < r.y ? e : r; }
      else if (r.y < S[n - 1].y) S[n] = r;
      else { const h = at(r.y < w.y ? -.5 : .5); if (h.y < Math.min(w.y, r.y)) S[n] = h; else for (let i = 1; i <= n; i++) { const x = S[i].x.map((v, j) => (v + S[0].x[j]) / 2); S[i] = { x, y: f(x) }; } }
    }
    return S.sort((a, b) => a.y - b.y)[0];
  }
  function split(env) {
    const { re, im, hop, max } = env, n = re.length, T = n * hop;
    let E = 0; for (let k = 0; k < n; k++) E += re[k] ** 2 + im[k] ** 2;
    const third = n / 3 | 0, en = (a, b) => { let s = 1e-30; for (let k = a; k < b; k++) s += re[k] ** 2 + im[k] ** 2; return s; };
    const d0 = Math.min(15, Math.max(.1, Math.log(en(0, third) / en(n - third, n)) / (2 * T * 2 / 3)));
    // één trilling
    const one = q => solve(env, E, [q[0], q[0], q[1], q[1]]);
    let b1 = { y: 9 };
    for (let f = -max; f <= max; f += .4 / T) { const y = one([f, d0]); if (y < b1.y) b1 = { x: [f, d0], y }; }
    b1 = simplex(one, b1.x, [.2 / T, d0 * .3], 40);
    const c = b1.x[0];
    if (b1.y < .004) return { d: 0, f: c, e: b1.y, T };
    const f2 = q => solve(env, E, q), starts = [];
    for (let D = .15 / T; D < 1.6 * max; D *= 1.35) for (const o of [-1, -.5, 0]) { const q = [c + o * D, c + (o + 1) * D, d0, d0 * 1.1]; starts.push({ q, y: f2(q) }); }
    starts.sort((a, b) => a.y - b.y);
    let best = null;
    for (const s of starts.slice(0, 3)) { const r = simplex(f2, s.q, [.15 / T, -.15 / T, d0 * .3, d0 * .3], 110); if (!best || r.y < best.y) best = r; }
    const r = solve(env, E, best.x, true), weak = Math.min(r.a, r.b) / Math.max(r.a, r.b);
    if (weak < .08) return { d: 0, f: r.a > r.b ? best.x[0] : best.x[1], e: r.e, T };
    return { d: best.x[1] - best.x[0], fa: best.x[0], fb: best.x[1], e: r.e, T };
  }
  const wmed = a => { a.sort((x, y) => x.c - y.c); const h = a.reduce((s, x) => s + x.w, 0) / 2; let s = 0; for (const x of a) if ((s += x.w) >= h) return x.c; };

  // x: laatste seconden geluid, ref: deeltonen van de snaar die al goed staat (of null)
  // cent: verschil van de andere snaar, sure: of de richting bekend is, rate: zwevingen per seconde, line: hoorbare golf
  function analyse(x, sr, m, f1, ref) {
    const on = onset(x, sr);
    if (on < 0) return { wait: true };
    const from = on + Math.round(.12 * sr), sec = (x.length - from) / sr;
    if (sec < 1.1) return { wait: true, sec, on };
    const now = partials(x.subarray(from, from + N), sr, m, f1), res = [];
    if (!Object.keys(now).length) return { wait: true };
    const use = Object.entries(now).filter(([p, q]) => q.w > .25 && q.f < 5000).sort((a, b) => b[1].w - a[1].w).slice(0, 4);
    let line = null;
    for (const [p, q] of use) {
      const env = envelope(x, sr, from, q.f, f1), s = split(env);
      if (!line || (s.d && !line.d)) line = { d: s.d, y: env.re.map((r, i) => Math.hypot(r, env.im[i])) };
      if (s.e > .12) continue;
      let w = q.w * Math.sqrt(p) * (1 - 6 * s.e), c = 0, sure = false;
      if (s.d) {
        let lo = q.f + s.fa, hi = q.f + s.fb;
        c = Math.abs(cents(hi, lo));
        if (ref?.[p]) {
          const a = cents(lo, ref[p].f), b = cents(hi, ref[p].f), [near, far] = Math.abs(a) < Math.abs(b) ? [a, b] : [b, a];
          if (Math.abs(near) < .35 * Math.abs(far)) { sure = true; c = far - near; }
        }
      }
      // korte meting van een lage deeltoon kan kleine verschillen niet zien
      if (Math.abs(c) < 1) w *= Math.min(1, q.f * 5.8e-4 * s.T * 3);
      res.push({ c, w, sure });
    }
    if (!res.length) return { unclear: true, on, sec, line: line?.y };
    const size = wmed(res.map(r => ({ c: Math.abs(r.c), w: r.w })));
    const dir = res.reduce((s, r) => s + (r.sure ? Math.sign(r.c) * r.w : 0), 0), all = res.reduce((s, r) => s + r.w, 0);
    const sure = Math.abs(dir) > .5 * all;
    return { cent: sure && dir < 0 ? -size : size, sure, rate: f1 * (2 ** (size / 1200) - 1), sec, on, line: line.y };
  }
  return { analyse };
})();
