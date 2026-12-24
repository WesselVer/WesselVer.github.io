// Toonherkenning. Eén snaar: deeltonen f_p = p*F*sqrt(1+B*p^2), B is de stijfheid van de snaar.
const Engine = (() => {
  const N = 32768;
  const lerp = (tab, m) => {
    for (let i = 1; i < tab.length; i++) if (m <= tab[i][0]) {
      const [a, y] = tab[i - 1], [b, z] = tab[i];
      return y + (z - y) * (m - a) / (b - a);
    }
    return tab[tab.length - 1][1];
  };
  // gemiddelde stijfheid (log) en gemiddelde octaafrek in cent (Railsback) per toets
  const LB = [[21, 3.5e-4], [40, 1.5e-4], [60, 4e-4], [72, 1.1e-3], [84, 3e-3], [96, 8e-3], [108, 1.5e-2]].map(([m, b]) => [m, Math.log(b)]);
  const ST = [[21, -20], [28, -13], [33, -9], [40, -5], [48, -2.5], [57, -1], [69, 0], [76, 1], [84, 4], [93, 10], [100, 17], [108, 28]];
  const stiff = m => Math.exp(lerp(LB, m));
  const target = (m, offset = 0) => 440 * 2 ** ((m - 69) / 12 + (lerp(ST, m) + offset) / 1200);
  const part = (f1, B, p) => p * f1 * Math.sqrt((1 + B * p * p) / (1 + B));
  const cents = (a, b) => 1200 * Math.log2(a / b);
  const tol = m => m < 36 ? 4 : m < 48 ? 3 : m <= 84 ? 2 : m <= 96 ? 3 : 4;

  const win = Float64Array.from({ length: N }, (_, i) => Math.exp(-0.5 * ((i - (N - 1) / 2) / (N / 2) * 3) ** 2));
  const cs = new Float64Array(N / 2), sn = new Float64Array(N / 2);
  for (let i = 0; i < N / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / N); sn[i] = Math.sin(2 * Math.PI * i / N); }
  const re = new Float64Array(N), im = new Float64Array(N), db = new Float64Array(N / 2);
  function fft() {
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; }
    }
    for (let len = 2; len <= N; len <<= 1) {
      const h = len >> 1, st = N / len;
      for (let i = 0; i < N; i += len) for (let k = 0, w = 0; k < h; k++, w += st) {
        const a = i + k, b = a + h, x = re[b] * cs[w] + im[b] * sn[w], y = im[b] * cs[w] - re[b] * sn[w];
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
  }
  function peaks(x, sr) {
    let mean = 0, e = 0;
    for (let i = 0; i < N; i++) mean += x[i];
    mean /= N;
    for (let i = 0; i < N; i++) { const v = x[i] - mean; e += v * v; re[i] = v * win[i]; im[i] = 0; }
    if (Math.sqrt(e / N) < 2e-4) return null;
    fft();
    const hz = sr / N, lo = Math.floor(24 / hz), hi = Math.min(N / 2 - 3, Math.ceil(5200 / hz));
    let top = -999;
    for (let i = lo - 2; i <= hi + 2; i++) { db[i] = 10 * Math.log10(re[i] * re[i] + im[i] * im[i] + 1e-20); if (db[i] > top) top = db[i]; }
    // ruisvloer per band: een telefoonmicrofoon ruist laag veel meer dan hoog
    const out = [];
    for (let s = lo; s < hi;) {
      const t = Math.min(hi, Math.max(s + 60, Math.floor(s * 1.6)));
      const floor = Array.from(db.subarray(s, t)).sort((a, b) => a - b)[Math.floor((t - s) * .4)];
      for (let i = s; i < t; i++) {
        if (db[i] <= db[i - 1] || db[i] < db[i + 1] || db[i] < floor + 16 || db[i] < top - 50) continue;
        const d = db[i - 1] - 2 * db[i] + db[i + 1], q = d ? .5 * (db[i - 1] - db[i + 1]) / d : 0;
        out.push({ f: (i + q) * hz, a: db[i] });
      }
      s = t;
    }
    if (!out.length) return null;
    const max = Math.max(...out.map(p => p.a));
    const keep = out.sort((a, b) => b.a - a.a).slice(0, 28).sort((a, b) => a.f - b.f);
    keep.forEach(p => p.w = (p.a - max + 50) / 50);
    return keep;
  }
  function near(pk, f) {
    let l = 0, h = pk.length - 1;
    while (l < h) { const m = (l + h) >> 1; pk[m].f < f ? l = m + 1 : h = m; }
    return l && f / pk[l - 1].f < pk[l].f / f ? l - 1 : l;
  }
  function score(pk, f0, B, tot) {
    const fmax = pk[pk.length - 1].f, n = Math.min(24, Math.max(1, Math.round(fmax / f0)));
    const k = Math.min(n, 8), seen = new Set();
    let hit = 0, miss = 0;
    for (let p = 1; p <= n; p++) {
      const f = part(f0, B, p), i = near(pk, f), d = cents(pk[i].f, f) / (9 + 1.4 * p), g = Math.exp(-d * d);
      if (g > .1 && !seen.has(i)) { seen.add(i); hit += g * pk[i].w; }
      if (p <= k) miss += 1 - g;
    }
    return hit / tot - .5 * miss / k;
  }
  function fit(pk, m, f0) {
    const max = Math.max(...pk.map(p => p.a)), B0 = stiff(m);
    const i1 = near(pk, f0);
    if (m >= 48 && Math.abs(cents(pk[i1].f, f0)) < 25 && pk[i1].a > max - 35) return pk[i1].f;
    const P = m < 40 ? 12 : m < 52 ? 8 : 6;
    let pts = [];
    for (let p = 1; p <= P; p++) {
      const f = part(f0, B0, p), q = pk[near(pk, f)];
      if (Math.abs(cents(q.f, f)) < 14 + 1.5 * p) pts.push({ x: p * p, y: (q.f / p) ** 2, w: q.w * p * p });
    }
    let r = null;
    for (let pass = 0; pass < 2 && pts.length; pass++) {
      let s = 0, sx = 0, sy = 0, xx = 0, xy = 0;
      for (const { x, y, w } of pts) { s += w; sx += w * x; sy += w * y; xx += w * x * x; xy += w * x * y; }
      const det = s * xx - sx * sx;
      let b = pts.length > 3 && det > 0 ? (s * xy - sx * sy) / det : null, a = b === null ? 0 : (sy - b * sx) / s;
      if (b === null || b / a < B0 / 5 || b / a > B0 * 5) { a = sy / (s + B0 * sx); b = a * B0; }
      r = { a, B: b / a };
      if (!pass) pts = pts.filter(({ x, y }) => Math.abs(600 * Math.log2(y / (a + b * x))) < 5);
    }
    return r && pts.length ? Math.sqrt(r.a * (1 + r.B)) : null;
  }
  // geeft { m, f } of null. lock: alleen rond deze toets zoeken
  function analyse(x, sr, offset = 0, lock = null) {
    const pk = peaks(x, sr);
    if (!pk) return null;
    const tot = pk.reduce((s, p) => s + p.w, 0);
    let best = { s: -9 };
    const lo = lock ?? 21, hi = lock ?? 108, span = lock ? 150 : 50;
    for (let m = lo; m <= hi; m++) for (let o = -span; o <= span; o += 6) {
      const f0 = target(m, offset + o);
      // snaren verschillen in stijfheid: probeer er een paar
      for (const k of [.55, 1, 1.6, 2.5]) {
        const s = score(pk, f0, stiff(m) * k, tot);
        if (s > best.s) best = { s, f0, m };
      }
    }
    if (best.s < .38) return null;
    const f = fit(pk, best.m, best.f0);
    return f ? { m: best.m, f, s: best.s } : null;
  }
  // gemeten deeltonen van een klinkende snaar: { 1: Hz, 2: Hz, ... }
  function partials(x, sr, m, f1) {
    const pk = peaks(x, sr), out = {};
    if (pk) for (let p = 1; p <= 8; p++) {
      const f = part(f1, stiff(m), p);
      const c = pk.filter(q => Math.abs(cents(q.f, f)) < 25 + 3 * p).sort((a, b) => b.a - a.a)[0];
      if (c) out[p] = { f: c.f, w: c.w };
    }
    return out;
  }
  return { N, partials, analyse, target, stiff, part, cents, tol };
})();
