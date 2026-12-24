/* ==========================================================================
   METFS sıkıştırma: UKMO model dosyası (kayıpsız), canlı Türkiye analizi,
   30 m arazi blokları
   Tarayıcı işçisi (çözme) ve Node betikleri (paketleme) aynı dosyayı kullanır;
   böylece iki taraf her zaman aynı olasılık modelini kurar.
   ========================================================================== */
(function (root) {
  'use strict';

  /* ---------- İkili aralık kodlayıcı (16 bit olasılık, LZMA tarzı taşıma) ---------- */
  function decoder(b, pos) {
    const S = new Uint32Array(2); // [aralık, kod]
    let p = pos + 1;
    S[0] = 0xFFFFFFFF;
    for (let i = 0; i < 4; i++) S[1] = (S[1] << 8) | b[p++];
    return {
      bit(p1) {
        const bound = (S[0] >>> 16) * p1;
        let v;
        if (S[1] < bound) { S[0] = bound; v = 1; } else { S[1] -= bound; S[0] -= bound; v = 0; }
        while (S[0] < 16777216) { S[0] <<= 8; S[1] = (S[1] << 8) | (p < b.length ? b[p] : 0); p++; }
        return v;
      },
      end: () => p
    };
  }

  function encoder() {
    const out = [];
    let low = 0, range = 0xFFFFFFFF, cache = 0, pend = 1;
    const shift = () => {
      if (low < 0xFF000000 || low >= 4294967296) {
        const carry = low >= 4294967296 ? 1 : 0;
        do { out.push((cache + carry) & 255); cache = 255; } while (--pend);
        cache = Math.floor(low / 16777216) & 255;
      }
      pend++;
      low = (low % 16777216) * 256;
    };
    return {
      bit(p1, v) {
        const bound = (range >>> 16) * p1;
        if (v) range = bound; else { low += bound; range -= bound; }
        while (range < 16777216) { range *= 256; shift(); }
        return v;
      },
      finish() { for (let i = 0; i < 5; i++) shift(); return Uint8Array.from(out); }
    };
  }

  /* ---------- Uyarlanır olasılık durumları ---------- */
  // Örnek sayısına göre yavaşlayan öğrenme: ilk birkaç bitte hızlı, sonra kararlı
  function rates(limit) {
    const t = new Uint16Array(256);
    for (let i = 0; i < 256; i++) t[i] = Math.round(65536 / (Math.min(i, limit) + 1.6));
    return t;
  }

  /** Üç bağlamlı kodlayıcı: bağlamların tahmini, örnek sayısı ve kararlılığına göre ağırlıklı ortalanır. */
  function mixer(io, sizes, limit, floor) {
    const RT = rates(limit), WT = new Uint16Array(256), top = 65536 - floor;
    for (let i = 0; i < 256; i++) { const m = Math.min(i, limit); WT[i] = Math.round((16 * m) / (m + 4)) + 1; }
    const P = sizes.map(n => new Uint16Array(n).fill(32768)), K = sizes.map(n => new Uint8Array(n));
    const [Pa, Pb, Pc] = P, [Ka, Kb, Kc] = K;
    function code(ia, ib, ic, v) {
      const a = Pa[ia], b = Pb[ib], c = Pc[ic], ka = Ka[ia], kb = Kb[ib], kc = Kc[ic];
      const wa = WT[ka] * (1 + (Math.abs(a - 32768) >> 11));
      const wb = WT[kb] * (1 + (Math.abs(b - 32768) >> 11));
      const wc = WT[kc] * (1 + (Math.abs(c - 32768) >> 11));
      let p = ((a * wa + b * wb + c * wc) / (wa + wb + wc)) | 0;
      p = p < floor ? floor : p > top ? top : p;
      const bit = io.bit(p, v);
      if (bit) {
        Pa[ia] = a + (((65535 - a) * RT[ka]) >> 16);
        Pb[ib] = b + (((65535 - b) * RT[kb]) >> 16);
        Pc[ic] = c + (((65535 - c) * RT[kc]) >> 16);
      } else {
        Pa[ia] = a + ((-a * RT[ka]) >> 16);
        Pb[ib] = b + ((-b * RT[kb]) >> 16);
        Pc[ic] = c + ((-c * RT[kc]) >> 16);
      }
      if (ka < limit) Ka[ia] = ka + 1;
      if (kb < limit) Kb[ib] = kb + 1;
      if (kc < limit) Kc[ic] = kc + 1;
      return bit;
    }
    /** Önceki değişkenden kalan istatistik yalnızca ön bilgi sayılır. */
    code.soften = m => { for (const k of K) for (let i = 0; i < k.length; i++) if (k[i] > m) k[i] = m; };
    return code;
  }

  /* ==========================================================================
     UKMO model dosyası
     Her değişken: [ad, adım adayları, seçenekler]. Adım = [çarpan, ondalık].
     Kodlayıcı her değeri birebir geri veren ilk adımı seçer.
     ========================================================================== */
  const STEP = [[0.1, 1], [1, 0], [20, 0], [10, 0], [1.2, 1], [0.36, 1], [0.36, 2], [5, 0], [0.07, 2], [0.01, 2]];
  const PCT = [0, 100], POS = [0, 1e9];
  const T1 = [0, 9], I1 = [1, 0, 9], W1 = [4, 5, 6, 0, 9];
  const VARS = [
    ['pressure_msl', T1, {}],
    ['temperature_2m', T1, { x: ['pressure_msl'] }],
    ['relative_humidity_2m', I1, { x: ['temperature_2m'], lim: PCT }],
    ['dew_point_2m', T1, { x: ['temperature_2m', 'relative_humidity_2m'], level: 'dew' }],
    ['temperature_925hPa', T1, { x: ['temperature_2m', 'dew_point_2m'] }],
    ['geopotential_height_925hPa', I1, { x: ['pressure_msl', 'temperature_925hPa', 'temperature_2m'] }],
    ['temperature_850hPa', T1, { x: ['temperature_925hPa'] }],
    ['geopotential_height_850hPa', I1, { x: ['geopotential_height_925hPa', 'temperature_925hPa', 'temperature_850hPa'] }],
    ['temperature_700hPa', T1, { x: ['temperature_850hPa'] }],
    ['geopotential_height_700hPa', I1, { x: ['geopotential_height_850hPa', 'temperature_700hPa', 'temperature_850hPa'] }],
    ['temperature_500hPa', T1, { x: ['temperature_700hPa', 'geopotential_height_700hPa'] }],
    ['relative_humidity_925hPa', I1, { x: ['relative_humidity_2m', 'temperature_925hPa', 'dew_point_2m'], lim: PCT }],
    ['relative_humidity_850hPa', I1, { x: ['relative_humidity_925hPa', 'temperature_850hPa'], lim: PCT }],
    ['relative_humidity_700hPa', I1, { x: ['relative_humidity_850hPa', 'temperature_700hPa'], lim: PCT }],
    ['cloud_cover_low', I1, { x: ['relative_humidity_925hPa', 'relative_humidity_2m', 'relative_humidity_850hPa'], lim: PCT }],
    ['cloud_cover_mid', I1, { x: ['relative_humidity_700hPa'], lim: PCT }],
    ['cloud_cover_high', I1, { x: ['cloud_cover_mid'], lim: PCT }],
    ['cloud_cover', I1, { level: 'cloud', lim: PCT }],
    ['visibility', [2, 3, 1, 0], { x: ['relative_humidity_2m', 'dew_point_2m', 'temperature_2m'], lim: POS }],
    ['wind_speed_10m', W1, { x: ['temperature_2m'], lim: POS }],
    ['wind_gusts_10m', W1, { x: ['wind_speed_10m', 'temperature_2m'], lim: POS }],
    ['wind_direction_10m', [7, 1], { circ: 1 }],
    ['wind_speed_500hPa', W1, { lim: POS }],
    ['wind_direction_500hPa', [7, 1], { circ: 1 }],
    ['precipitation', T1, { x: ['cloud_cover', 'relative_humidity_700hPa'], lim: POS }],
    ['snowfall', [8, 0, 9], { x: ['precipitation'], lim: POS }],
    ['cape', [3, 1, 0], { x: ['dew_point_2m', 'temperature_2m'], lim: POS }]
  ];
  const VAR_INDEX = {};
  VARS.forEach((v, i) => { VAR_INDEX[v[0]] = i; });

  const stepValue = (q, s) => { const m = Math.pow(10, STEP[s][1]); return Math.round(q * STEP[s][0] * m) / m; };

  // Yalnızca + − × ÷ kullanan logaritma: her tarayıcıda bit bit aynı sonuç
  function lnSafe(x) {
    let n = 0;
    while (x < 0.7) { x *= 2; n++; }
    while (x > 1.4) { x /= 2; n--; }
    const y = (x - 1) / (x + 1), z = y * y;
    return 2 * y * (1 + z * (1 / 3 + z * (1 / 5 + z * (1 / 7 + z / 9)))) - n * 0.6931471805599453;
  }

  // 0..15 büyüklük sınıfı: x<3 → x, sonra her √2 katta bir sınıf (tamsayı karşılaştırmayla)
  const QL = new Uint8Array(256);
  for (let x = 0; x < 256; x++) {
    let k = 0;
    if (x >= 3) while (k < 12 && x * x >= 9 * Math.pow(2, k + 1)) k++;
    QL[x] = x < 3 ? x : 3 + k;
  }
  const ql = x => (x > 255 ? 15 : QL[x]);

  const UN = 6, TAGS = 80;
  const TAG_M = 1, TAG_G = 1 + UN, TAG_H = 26;

  function solveLsq(A, b, n) {
    const M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      if (Math.abs(M[c][c]) < 1e-9) { for (let k = 0; k <= n; k++) M[c][k] = k === c ? 1 : 0; }
      const dv = M[c][c];
      for (let k = c; k <= n; k++) M[c][k] /= dv;
      for (let r = 0; r < n; r++) {
        const f = r === c ? 0 : M[r][c];
        if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map(r => r[n]);
  }

  /** Ortak model: io.bit çözerken biti okur, paketlerken verilen biti yazar. X[v] = tamsayı değerler [saat*nokta]. */
  function runUkmo(io, enc, g, X, steps, weights) {
    const { R, C, H } = g, N = R * C;
    const code = mixer(io, [TAGS * 96 + 9, TAGS * 486 + 9, TAGS * 256 + 3], 40, 236);
    const f = new Int32Array(24), res = new Int32Array(H * N);
    for (let vi = 0; vi < VARS.length; vi++) {
      const [, , opt] = VARS[vi], a = X[vi];
      const cross = (opt.x || []).map(k => X[VAR_INDEX[k]]), nx = cross.length;
      const mod = opt.circ ? 360 / STEP[steps[vi]][0] : 0, half = mod / 2;
      const lim = opt.lim, l0 = lim ? 0 : 0, l1 = lim ? (lim[1] < 1e8 ? lim[1] / STEP[steps[vi]][0] : 1e9) : 0;
      const n = 12 + nx + (opt.level ? 1 : 0);
      const wrap = d => {
        if (!mod) return d;
        d = ((d % mod) + mod) % mod;
        return d > half ? d - mod : d;
      };

      let level = null;
      if (opt.level === 'dew') {
        const T = X[VAR_INDEX.temperature_2m], U = X[VAR_INDEX.relative_humidity_2m];
        const sT = STEP[steps[VAR_INDEX.temperature_2m]][0], sU = STEP[steps[VAR_INDEX.relative_humidity_2m]][0], sD = STEP[steps[vi]][0];
        level = o => {
          const t = T[o] * sT, gm = lnSafe(Math.max(1, U[o] * sU) / 100) + (17.625 * t) / (243.04 + t);
          return Math.round((243.04 * gm) / (17.625 - gm) / sD);
        };
      } else if (opt.level === 'cloud') {
        const v = ['cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high'].map(k => [X[VAR_INDEX[k]], STEP[steps[VAR_INDEX[k]]][0]]);
        const sD = STEP[steps[vi]][0];
        level = o => {
          let clear = 1;
          for (const [q, s] of v) clear *= (100 - q[o] * s) / 100;
          return Math.round((100 - 100 * clear) / sD);
        };
      }

      // Önceki saate göre değişimi açıklayan öznitelikler (komşular, eğilim, taşınım, ilgili değişkenler)
      const feats = (h, j, i) => {
        const o = h * N + j * C + i, p = o - N, v = a[p];
        const dW = i ? wrap(a[o - 1] - a[p - 1]) : 0, dN = j ? wrap(a[o - C] - a[p - C]) : 0;
        const W = i ? dW : j ? dN : 0, Nn = j ? dN : W;
        f[0] = W; f[1] = Nn;
        f[2] = j && i < C - 1 ? wrap(a[o - C + 1] - a[p - C + 1]) : Nn;
        f[3] = j && i ? wrap(a[o - C - 1] - a[p - C - 1]) : Nn;
        f[4] = h > 1 ? wrap(v - a[p - N]) : 0;
        f[5] = i < C - 1 ? wrap(a[p + 1] - v) : 0;
        f[6] = i ? wrap(a[p - 1] - v) : 0;
        f[7] = j < R - 1 ? wrap(a[p + C] - v) : 0;
        f[8] = j ? wrap(a[p - C] - v) : 0;
        f[9] = i ? wrap(a[o - 1] - v) : 0;
        f[10] = j ? wrap(a[o - C] - v) : 0;
        let k = 11;
        for (let c = 0; c < nx; c++) f[k++] = cross[c][o] - cross[c][p];
        if (level) f[k++] = level(o) - v;
        f[k] = 1;
        return o;
      };

      let w = weights[vi];
      if (enc && !w) {
        const A = Array.from({ length: n }, () => new Float64Array(n)), b = new Float64Array(n);
        for (let h = 1; h < H; h++) for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
          const o = feats(h, j, i), y = wrap(a[o] - a[o - N]);
          for (let r = 0; r < n; r++) { b[r] += f[r] * y; for (let c = 0; c < n; c++) A[r][c] += f[r] * f[c]; }
        }
        for (let r = 0; r < n; r++) A[r][r] += 1e-3 * A[r][r] + 1;
        w = weights[vi] = Int16Array.from(solveLsq(A, b, n), x => Math.max(-32000, Math.min(32000, Math.round(x * 1024))));
      }

      code.soften(4);
      const cl = x => (x === l0 ? 1 : x === l1 ? 2 : 0);

      for (let h = 0; h < H; h++) for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
        const o = h * N + j * C + i;
        let pr, frac = 0;
        if (h) {
          feats(h, j, i);
          let s = 512;
          for (let r = 0; r < n; r++) s += w[r] * f[r];
          pr = a[o - N] + (s >> 10);
          frac = ((s & 1023) * 3) >> 10;
        } else pr = i && j ? a[o - 1] + a[o - C] - a[o - C - 1] : i ? a[o - 1] : j ? a[o - C] : 0;
        if (lim) pr = pr < l0 ? l0 : pr > l1 ? l1 : pr;

        const back = h ? Math.abs(res[o - N]) : 0;
        const rW = i ? Math.abs(res[o - 1]) : back, rN = j ? Math.abs(res[o - C]) : back;
        const rNE = j && i < C - 1 ? Math.abs(res[o - C + 1]) : rN, rNW = j && i ? Math.abs(res[o - C - 1]) : rW;
        const rE = h && i < C - 1 ? Math.abs(res[o - N + 1]) : back, rS = h && j < R - 1 ? Math.abs(res[o - N + C]) : back;
        const q = ql(2 * (rW + rN + back) + rNE + rNW + rE + rS);
        let sat = 0;
        if (lim && h) {
          const v = a[o - N];
          sat = cl(v) * 27 + cl(i ? a[o - 1] : v) * 9 + cl(j ? a[o - C] : v) * 3 + cl(pr);
        }
        const ca = q * 6 + (h ? 0 : 3) + frac, cb = sat * 6 + (q < 5 ? q : 5), cc = ql(rW + rN) * 16 + ql(2 * back + rE + rS);

        const r = enc ? wrap(a[o] - pr) : 0;
        let val = 0;
        if (code(ca, cb, cc, r ? 1 : 0)) {
          let neg;
          if (lim && pr === l0) neg = 0;
          else if (lim && pr === l1) neg = 1;
          else {
            const sW = i ? Math.sign(res[o - 1]) : 0, sN = j ? Math.sign(res[o - C]) : 0, sP = h ? Math.sign(res[o - N]) : 0;
            neg = code(TAGS * 96 + (sW + 1) * 3 + sN + 1, TAGS * 486 + (sP + 1) * 3 + frac, TAGS * 256 + frac, r < 0 ? 1 : 0);
          }
          const m = Math.abs(r) - 1;
          let k = 0;
          while (k < UN) {
            const t = TAG_M + k;
            if (!code(t * 96 + ca, t * 486 + cb, t * 256 + cc, m > k ? 1 : 0)) break;
            k++;
          }
          if (k === UN) { // nadir büyük fark: üst + iki bit modellenir, kalanı düz
            const x = m - UN + 1, nbE = enc ? 31 - Math.clz32(x) : 0;
            let nb = 0;
            for (;;) {
              const t = TAG_G + Math.min(nb, 18);
              if (!code(t * 96 + ca, t * 486 + cb, t * 256 + cc, nb < nbE ? 1 : 0)) break;
              nb++;
            }
            let y = 1;
            for (let t = nb - 1; t >= 0; t--) {
              const bt = (x >> t) & 1;
              if (t >= nb - 2) {
                const g3 = TAG_H + Math.min(nb, 17) * 3 + (t === nb - 1 ? 0 : 1 + (y & 1));
                y = y * 2 + code(g3 * 96 + ca, g3 * 486 + cb, g3 * 256 + cc, bt);
              } else y = y * 2 + io.bit(32768, bt);
            }
            k = y + UN - 1;
          }
          val = neg ? -k - 1 : k + 1;
        }
        res[o] = val;
        if (!enc) { let v = pr + val; if (mod) v = ((v % mod) + mod) % mod; a[o] = v; }
      }
    }
  }

  const HEAD = 24;
  /** Dosya başlığı: sürüm denetimi için ilk 24 bayt yeterli. */
  function ukmoHead(buf) {
    const d = new DataView(buf.buffer || buf, buf.byteOffset || 0);
    if (d.getUint32(0, true) !== 0x314D4B55) throw new Error('UKMO dosyası tanınmadı');
    return {
      rows: d.getUint8(4), cols: d.getUint8(5), hours: d.getUint16(6, true), t0: d.getUint32(8, true),
      runInitSec: d.getUint32(12, true), runAvailSec: d.getUint32(16, true), updatedEpochSec: d.getUint32(20, true)
    };
  }

  /** src: {rows, cols, time[], elevation[], runInitSec, runAvailSec, updatedEpochSec, hourly: {ad: [nokta][saat]}} */
  function packUkmo(src) {
    const R = src.rows, C = src.cols, N = R * C, H = src.time.length;
    for (let h = 1; h < H; h++) if (src.time[h] - src.time[h - 1] !== 3600) throw new Error('saatler ardışık değil');
    const steps = [], X = [], masks = [];
    for (const [name, cand, opt] of VARS) {
      const src2 = src.hourly[name];
      const ok = s => { for (const p of src2) for (let h = 0; h < H; h++) { const v = p[h]; if (v != null && Math.abs(stepValue(Math.round(v / STEP[s][0]), s) - v) > 1e-9) return false; } return true; };
      const s = cand.find(ok) ?? cand[cand.length - 1], a = new Int32Array(H * N), mod = opt.circ ? 360 / STEP[s][0] : 0;
      let mask = null;
      for (let p = 0; p < N; p++) {
        let last = 0;
        for (let h = 0; h < H; h++) { const v = src2[p][h]; if (v != null) { last = v; break; } }
        for (let h = 0; h < H; h++) {
          let v = src2[p][h];
          if (v == null) { mask = mask || new Uint8Array(H * N); mask[h * N + p] = 1; v = last; }
          last = v;
          let q = Math.round(v / STEP[s][0]);
          if (mod) q = ((q % mod) + mod) % mod;
          if (opt.lim) q = Math.max(0, opt.lim[1] < 1e8 ? Math.min(q, opt.lim[1] / STEP[s][0]) : q);
          a[h * N + p] = q;
        }
      }
      steps.push(s); X.push(a); masks.push(mask);
    }
    const io = encoder(), weights = [];
    runUkmo(io, true, { R, C, H }, X, steps, weights);
    codeMasks(io, masks, { N, H });
    const body = io.finish();
    let len = HEAD + 2 * N;
    for (const w of weights) len += 2 + 2 * w.length;
    const out = new Uint8Array(len + body.length), d = new DataView(out.buffer);
    d.setUint32(0, 0x314D4B55, true); out[4] = R; out[5] = C; d.setUint16(6, H, true);
    d.setUint32(8, src.time[0], true); d.setUint32(12, src.runInitSec || 0, true); d.setUint32(16, src.runAvailSec || 0, true); d.setUint32(20, src.updatedEpochSec || 0, true);
    let o = HEAD;
    for (const e of src.elevation) { d.setInt16(o, Math.round(e * 10), true); o += 2; }
    VARS.forEach((v, i) => { out[o++] = steps[i]; out[o++] = masks[i] ? 1 : 0; for (const w of weights[i]) { d.setInt16(o, w, true); o += 2; } });
    out.set(body, o);
    return out;
  }

  function codeMasks(io, masks, { N, H }) {
    const RT = rates(60);
    for (const m of masks) {
      if (!m) continue;
      const p = new Uint16Array(4).fill(32768), k = new Uint8Array(4);
      for (let o = 0; o < H * N; o++) {
        const c = (o >= N ? m[o - N] : 1) * 2 + (o ? m[o - 1] : 1);
        const b = io.bit(Math.max(64, Math.min(65472, p[c])), m[o]);
        p[c] += ((b ? 65535 - p[c] : -p[c]) * RT[k[c]]) >> 16;
        if (k[c] < 60) k[c]++;
        m[o] = b;
      }
    }
  }

  /** → {rows, cols, hours, t0, …, elev: Float32Array, v: {ad: Float32Array[saat*nokta]}} (eksik değer = NaN) */
  function unpackUkmo(buf) {
    const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf), d = new DataView(b.buffer, b.byteOffset);
    const head = ukmoHead(b), R = head.rows, C = head.cols, H = head.hours, N = R * C;
    let o = HEAD;
    const elev = new Float32Array(N), steps = [], weights = [], masks = [];
    for (let i = 0; i < N; i++, o += 2) elev[i] = d.getInt16(o, true) / 10;
    for (const [, , opt] of VARS) {
      steps.push(b[o++]); masks.push(b[o++] ? new Uint8Array(H * N) : null);
      const w = new Int16Array(12 + (opt.x ? opt.x.length : 0) + (opt.level ? 1 : 0));
      for (let i = 0; i < w.length; i++, o += 2) w[i] = d.getInt16(o, true);
      weights.push(w);
    }
    const X = VARS.map(() => new Int32Array(H * N)), io = decoder(b, o), v = {};
    runUkmo(io, false, { R, C, H }, X, steps, weights);
    codeMasks(io, masks, { N, H });
    VARS.forEach(([name], i) => {
      const s = STEP[steps[i]][0], m = Math.pow(10, STEP[steps[i]][1]), q = X[i], out = new Float32Array(H * N);
      for (let k = 0; k < q.length; k++) out[k] = masks[i] && masks[i][k] ? NaN : Math.round(q[k] * s * m) / m;
      v[name] = out;
    });
    return { ...head, elev, v };
  }

  /* ==========================================================================
     Canlı Türkiye analizi (180×96 nokta, 18 alan). Sunucuda hesaplanır, tarayıcı yalnızca açar.
     [ad, adım, logaritmik taban (0 = doğrusal), tahminde kullanılan önceki alanlar]
     Adımlar haritada gösterilen hassasiyetin altındadır (ör. sıcaklık ±0,02 °C).
     ========================================================================== */
  const NOW = [
    ['T_LAPSE', 2e-5, 0, []], ['ELEV', 10, 0, []], ['T_SL', 0.04, 0, ['T_LAPSE', 'ELEV']],
    ['TD_LAPSE', 2e-5, 0, ['T_LAPSE', 'T_SL']], ['TD_SL', 0.04, 0, ['T_SL', 'TD_LAPSE', 'ELEV']],
    ['SST', 0.1, 0, ['T_SL']], ['MSLP', 0.05, 0, ['T_SL']],
    ['WIND_SCALAR', 0.1, 0, ['ELEV', 'T_LAPSE']], ['WIND_U', 0.2, 0, ['WIND_SCALAR']], ['WIND_V', 0.2, 0, ['WIND_SCALAR', 'WIND_U']],
    ['CLOUD_COVER', 0.5, 0, []], ['FOG', 0.01, 100, ['CLOUD_COVER']],
    ['LIVE_PRECIP', 0.02, 1, []], ['LIGHTNING', 0.005, 0, []], ['RAIN_24H', 0.01, 1, []],
    ['SNOW_DEPTH', 0.02, 5, []], ['SNOW_W', 0.05, 0.1, ['SNOW_DEPTH']], ['SNOW_LINE', 10, 0, ['SNOW_W', 'ELEV']]
  ];
  const NOW_INDEX = {};
  NOW.forEach((v, i) => { NOW_INDEX[v[0]] = i; });

  /** Q[v] = tamsayı değerler [ny*nx]; her değer sol/üst komşulardan ve önceki alanlardan doğrusal tahmin edilir. */
  function runNow(io, enc, nx, ny, Q, weights) {
    const n = nx * ny, G = 32 * 256, code = mixer(io, [G, G, G], 60, 100);
    const res = new Int32Array(n), prev = new Uint8Array(n), f = new Float64Array(18); // prev: önceki alanların aynı yerdeki sapma sınıfı
    NOW.forEach(([, , , cross], vi) => {
      const a = Q[vi], X = cross.map(k => Q[NOW_INDEX[k]]), nf = 6 + 4 * X.length;
      code.soften(6);
      const feats = (i, j) => {
        const o = j * nx + i, w = i ? o - 1 : o - nx, N = j ? o - nx : w, NW = i && j ? N - 1 : N, e = i < nx - 1 ? o + 1 : o, W = a[w];
        f[0] = a[N] - W; f[1] = a[NW] - W; f[2] = a[j && i < nx - 1 ? N + 1 : N] - W;
        f[3] = a[i > 1 ? o - 2 : w] - W; f[4] = a[j > 1 ? N - nx : N] - W; f[5] = 1;
        let k = 6;
        for (const c of X) { const cw = c[w]; f[k++] = c[o] - cw; f[k++] = c[N] - cw; f[k++] = c[NW] - cw; f[k++] = c[e] - c[o]; }
        return W;
      };
      let w = weights[vi];
      if (enc) { // en küçük mutlak sapma: istasyon kümesinin değiştiği sıçramalar ağırlıkları bozmasın
        const A = Array.from({ length: nf }, () => new Float64Array(nf)), b = new Float64Array(nf);
        let sol = null;
        for (let it = 0; it < 4; it++) {
          A.forEach(r => r.fill(0)); b.fill(0);
          for (let o = 1; o < n; o++) {
            const y = a[o] - feats(o % nx, (o / nx) | 0);
            let q = 1;
            if (sol) { let p = 0; for (let r = 0; r < nf; r++) p += sol[r] * f[r]; q = 1 / (Math.abs(y - p) + 0.7); }
            for (let r = 0; r < nf; r++) { b[r] += q * f[r] * y; for (let c = 0; c < nf; c++) A[r][c] += q * f[r] * f[c]; }
          }
          for (let r = 0; r < nf; r++) A[r][r] += 1e-4 * A[r][r] + 0.01;
          sol = solveLsq(A, b, nf);
        }
        w = weights[vi] = Int16Array.from(sol, x => Math.max(-32000, Math.min(32000, Math.round(x * 4096))));
      }
      for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) {
        let pr = 0;
        if (o) { const W = feats(i, j); let s = 2048; for (let r = 0; r < nf; r++) s += w[r] * f[r]; pr = W + Math.floor(s / 4096); }
        const sW = i ? res[o - 1] : 0, sN = j ? res[o - nx] : 0, rW = Math.abs(sW), rN = j ? Math.abs(sN) : rW;
        const rNW = i && j ? Math.abs(res[o - nx - 1]) : rN, rNE = j && i < nx - 1 ? Math.abs(res[o - nx + 1]) : rN;
        const pv = prev[o], near = (prev[i < nx - 1 ? o + 1 : o] + prev[j < ny - 1 ? o + nx : o] + 1) >> 1;
        const q = ql(2 * (rW + rN) + rNW + rNE), ca = q * 16 + near, cb = ql(rW) * 16 + ql(rN), cc = q * 16 + pv, r = enc ? a[o] - pr : 0;
        let val = 0;
        if (code(ca, cb, cc, r ? 1 : 0)) {
          const sg = 256 + Math.sign(sW) * 3 + Math.sign(sN) + 4, neg = code(sg, sg, sg, r < 0 ? 1 : 0);
          const x = Math.abs(r), nE = enc ? 31 - Math.clz32(x) : 0;
          let nb = 0, y = 1;
          while (nb < 18 && code((2 + nb) * 256 + ca, (2 + nb) * 256 + cb, (2 + nb) * 256 + cc, nb < nE ? 1 : 0)) nb++;
          for (let t = nb - 1; t >= 0; t--) {
            const bt = (x >> t) & 1, d = nb - 1 - t;
            if (d < 2) { const c = (Math.min(nb, 5) * 2 + d + 20) * 256, u = c + (d && y & 1 ? 16 : 0); y = y * 2 + code(c + q, u + q, u + pv, bt); } else y = y * 2 + io.bit(32768, bt);
          }
          val = neg ? -y : y;
        }
        res[o] = val;
        if (!enc) a[o] = pr + val;
      }
      for (let o = 0; o < n; o++) { const q = ql(Math.abs(res[o])); prev[o] = vi ? (prev[o] + 2 * q + 1) / 3 : q; }
    });
  }

  const NOW_HEAD = 14;
  /** Sürüm denetimi için ilk 8 bayt yeterli. */
  function nowHead(b) {
    const d = new DataView(b.buffer, b.byteOffset);
    if (d.getUint32(0, true) !== 0x31574F4E) throw new Error('Analiz dosyası tanınmadı');
    return { updatedEpochSec: d.getUint32(4, true) };
  }

  /** data: analyseStations çıktısı; meta: { updatedEpochSec, radars } */
  function packNow({ nx, ny, t0Col, f }, { updatedEpochSec, radars }) {
    const all = { ...f, SNOW_LINE: f.SNOW_ELEV.map((e, i) => (f.SNOW_W[i] > 0 ? e / f.SNOW_W[i] : 0)) };
    const Q = NOW.map(([k, s, l]) => Int32Array.from(all[k], v => (l ? Math.round(Math.log1p(v / l) / s) : Math.round(v / s))));
    const io = encoder(), weights = [], info = new TextEncoder().encode(JSON.stringify({ radars }));
    runNow(io, true, nx, ny, Q, weights);
    const body = io.finish(), w = weights.flatMap(a => [...a]), out = new Uint8Array(NOW_HEAD + info.length + 2 * w.length + body.length), d = new DataView(out.buffer);
    d.setUint32(0, 0x31574F4E, true); d.setUint32(4, updatedEpochSec, true);
    out[8] = nx; out[9] = ny; d.setUint16(10, Math.round(t0Col * 100), true); d.setUint16(12, info.length, true);
    let o = NOW_HEAD;
    out.set(info, o); o += info.length;
    for (const x of w) { d.setInt16(o, x, true); o += 2; }
    out.set(body, o);
    return out;
  }

  /** → { nx, ny, t0Col, f: {alan: Float32Array}, meta: { updatedEpochSec, radars } } */
  function unpackNow(b) {
    const meta = nowHead(b), d = new DataView(b.buffer, b.byteOffset), nx = b[8], ny = b[9], n = nx * ny;
    let o = NOW_HEAD + d.getUint16(12, true);
    Object.assign(meta, JSON.parse(new TextDecoder().decode(b.subarray(NOW_HEAD, o))));
    const weights = NOW.map(v => { const w = new Int16Array(6 + 4 * v[3].length); for (let i = 0; i < w.length; i++, o += 2) w[i] = d.getInt16(o, true); return w; });
    const Q = NOW.map(() => new Int32Array(n)), f = {};
    runNow(decoder(b, o), false, nx, ny, Q, weights);
    NOW.forEach(([k, s, l], i) => { f[k] = Float32Array.from(Q[i], q => (l ? l * Math.expm1(q * s) : q * s)); });
    f.SNOW_ELEV = f.SNOW_LINE.map((z, i) => z * f.SNOW_W[i]);
    delete f.SNOW_LINE;
    return { nx, ny, t0Col: d.getUint16(10, true) / 100, f, meta };
  }

  /* ==========================================================================
     Arazi blokları: n×n hücre, hücre hizalı (2,8) dalgacık.
     Kaba düzey = hücrelerin tam ortalaması; bu yüzden uzak görünüm için bloğun
     yalnızca ilk düzeyleri çözülür. Kıyı çizgisi ayrı ve kayıpsızdır.
     Çıktı: Uint16, 0,1 m birim; 0 = deniz, kara ≥ 6 (0,6 m).
     ========================================================================== */
  const LV = 5;
  const bandStep = (st, l, b) => st * Math.pow(0.5, l - 1) * (b === 2 ? 2 : 1);
  const llStep = st => st / 16;

  const CLS = new Uint8Array(512);
  for (let c = 0; c < 512; c++) { let k = 0; while (k < 15 && (1 + c) * (1 + c) >= Math.pow(2, k + 1)) k++; CLS[c] = k; }

  function bandCoder(io) {
    const RT = rates(250), UNZ = 14;
    const nz = 15 * 16 * 64, P = new Uint16Array(nz).fill(32768), K = new Uint8Array(nz);
    const Pm = new Uint16Array(15 * 16 * 16).fill(24000), Km = new Uint8Array(15 * 16 * 16);
    const Ps = new Uint16Array(27 + 64).fill(32768), Ks = new Uint8Array(27 + 64);
    const bit = (Q, N, i, v) => {
      const p = Q[i], b = io.bit(p < 48 ? 48 : p > 65488 ? 65488 : p, v);
      Q[i] = p + (((b ? 65535 - p : -p) * RT[N[i]]) >> 16);
      if (N[i] < 250) N[i]++;
      return b;
    };
    /** q: Int16Array(s*s) düzey l, bant b; par: bir üst (kaba) düzeyin aynı bandı ya da null */
    return function band(q, s, l, b, par, enc) {
      const T = 16, nt = s / T, zero = new Uint8Array((nt + 1) * (nt + 1)), set = (l - 1) * 3 + b, s2 = s >> 1;
      for (let ty = 0; ty < nt; ty++) for (let tx = 0; tx < nt; tx++) {
        let any = 0;
        if (enc) for (let y = ty * T; y < ty * T + T && !any; y++) for (let x = tx * T; x < tx * T + T; x++) if (q[y * s + x]) { any = 1; break; }
        const zi = (ty + 1) * (nt + 1) + tx + 1;
        zero[zi] = bit(Ps, Ks, 27 + Math.min(l, 4) * 4 + zero[zi - 1] + zero[zi - nt - 1], any);
      }
      for (let y = 0; y < s; y++) for (let tx = 0; tx < nt; tx++) {
        if (!zero[((y >> 4) + 1) * (nt + 1) + tx + 1]) continue;
        for (let x = tx * T, e = x + T, o = y * s + x; x < e; x++, o++) {
          const W = x ? q[o - 1] : 0, N = y ? q[o - s] : 0, NW = x && y ? q[o - s - 1] : 0, NE = y && x < s - 1 ? q[o - s + 1] : 0;
          const aW = W < 0 ? -W : W, aN = N < 0 ? -N : N, pp = par ? par[(y >> 1) * s2 + (x >> 1)] : 0, aP = pp < 0 ? -pp : pp;
          const c = 2 * (aW + aN + aP) + (NW < 0 ? -NW : NW) + (NE < 0 ? -NE : NE), k = CLS[c > 511 ? 511 : c];
          const base = set * 16 + k, v = enc ? q[o] : 0;
          const fine = (aW > 1 ? 2 : aW) * 9 + (aN > 1 ? 2 : aN) * 3 + (aP > 1 ? 2 : aP);
          if (!bit(P, K, base * 64 + fine, v ? 1 : 0)) { if (!enc) q[o] = 0; continue; }
          const neg = bit(Ps, Ks, b * 9 + (W > 0 ? 2 : W < 0 ? 1 : 0) * 3 + (N > 0 ? 2 : N < 0 ? 1 : 0), v < 0 ? 1 : 0);
          const m = (v < 0 ? -v : v) - 1;
          let j = 0;
          while (j < UNZ && bit(Pm, Km, base * 16 + j, m > j ? 1 : 0)) j++;
          if (j === UNZ) {
            const X = m - UNZ + 1, nE = enc ? 31 - Math.clz32(X) : 0;
            let nb = 0, z = 1;
            while (io.bit(32768, nb < nE ? 1 : 0)) nb++;
            for (let t = nb - 1; t >= 0; t--) z = z * 2 + io.bit(32768, (X >> t) & 1);
            j = z + UNZ - 1;
          }
          if (!enc) q[o] = neg ? -j - 1 : j + 1;
        }
      }
    };
  }

  /** Kaba ortalama (32×32): komşu tahmini + uyarlanır fark */
  function codeLL(io, q, s, enc) {
    const RT = rates(60), P = new Uint16Array(12 * 24).fill(32768), K = new Uint8Array(12 * 24);
    const bit = (i, v) => { const p = P[i], b = io.bit(p < 200 ? 200 : p > 65336 ? 65336 : p, v); P[i] = p + (((b ? 65535 - p : -p) * RT[K[i]]) >> 16); if (K[i] < 60) K[i]++; return b; };
    const e = new Int32Array(s * s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const o = y * s + x, W = x ? q[o - 1] : 0, N = y ? q[o - s] : 0, NW = x && y ? q[o - s - 1] : 0;
      const pr = x && y ? (NW >= Math.max(W, N) ? Math.min(W, N) : NW <= Math.min(W, N) ? Math.max(W, N) : W + N - NW) : x ? W : N;
      const mg = (x ? e[o - 1] : 0) + (y ? e[o - s] : 0), c = Math.min(11, mg ? 32 - Math.clz32(mg) : 0) * 24;
      const r = enc ? q[o] - pr : 0, u = r > 0 ? 2 * r - 1 : -2 * r, x1 = u + 1, nE = enc ? 31 - Math.clz32(x1) : 0;
      let nb = 0, z = 1;
      while (nb < 22 && bit(c + nb, nb < nE ? 1 : 0)) nb++;
      for (let t = nb - 1; t >= 0; t--) z = z * 2 + io.bit(32768, (x1 >> t) & 1);
      const w = z - 1, val = w & 1 ? (w + 1) >> 1 : -(w >> 1);
      e[o] = Math.abs(val);
      if (!enc) q[o] = pr + val;
    }
  }

  /** Kara/deniz maskesi (1 = kara): 16×16 tek renk bayrakları + kıyıda 10 komşulu bağlam */
  function codeMask(io, m, n, enc) {
    const RT = rates(200), P = new Uint16Array(1024 + 27).fill(32768), K = new Uint8Array(1024 + 27);
    const bit = (i, v) => { const p = P[i], b = io.bit(p < 64 ? 64 : p > 65472 ? 65472 : p, v); P[i] = p + (((b ? 65535 - p : -p) * RT[K[i]]) >> 16); if (K[i] < 200) K[i]++; return b; };
    const T = 16, nt = n / T, kind = new Uint8Array((nt + 1) * (nt + 1)); // 0 deniz, 1 kara, 2 karışık
    for (let ty = 0; ty < nt; ty++) for (let tx = 0; tx < nt; tx++) {
      let v = 0;
      if (enc) { let c = 0; for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) c += m[(ty * T + y) * n + tx * T + x]; v = c === 0 ? 0 : c === T * T ? 1 : 2; }
      const zi = (ty + 1) * (nt + 1) + tx + 1, c = 1024 + kind[zi - 1] * 9 + kind[zi - nt - 1] * 3;
      kind[zi] = bit(c, v === 2 ? 1 : 0) ? 2 : bit(c + 1, v);
    }
    const at = (y, x) => (y < 0 || x < 0 || x >= n ? 0 : m[y * n + x]);
    for (let y = 0; y < n; y++) for (let tx = 0; tx < nt; tx++) {
      const kd = kind[((y >> 4) + 1) * (nt + 1) + tx + 1];
      if (kd < 2) { if (!enc && kd) m.fill(1, y * n + tx * T, y * n + tx * T + T); continue; }
      for (let x = tx * T; x < tx * T + T; x++) {
        const c = at(y, x - 1) | at(y, x - 2) << 1 | at(y, x - 3) << 2 | at(y - 1, x - 2) << 3 | at(y - 1, x - 1) << 4 | at(y - 1, x) << 5 | at(y - 1, x + 1) << 6 | at(y - 1, x + 2) << 7 | at(y - 2, x) << 8 | at(y - 2, x + 1) << 9;
        m[y * n + x] = bit(c, m[y * n + x]);
      }
    }
  }

  // (2,8) dalgacık: fark, komşu ortalamalardan tahmin edilir; kenarda son hücre tekrarlanır
  const pred = (a, b, c, d, e, f) => (201 * (d - c) - 44 * (e - b) + 5 * (f - a)) / 512;

  /** Bir düzey geri birleştirme: LL(s×s) + bantlar → 2s×2s */
  function merge(LL, bands, s, st, l) {
    const n = 2 * s, out = new Float32Array(n * n), row = new Float32Array(s + 6), lo = new Float32Array(s * n), hi = new Float32Array(s * n);
    const w = [0, 1, 2].map(b => bandStep(st, l, b));
    const horiz = (dst, y, getLow, q, wq) => {
      for (let x = 0; x < s; x++) row[x + 3] = getLow(y * s + x);
      row[0] = row[1] = row[2] = row[3]; row[s + 3] = row[s + 4] = row[s + 5] = row[s + 2];
      for (let x = 0, o = y * s, p = y * n; x < s; x++, o++, p += 2) {
        const v = q[o], d = (v ? (v > 0 ? v - 0.05 : v + 0.05) * wq : 0) + pred(row[x], row[x + 1], row[x + 2], row[x + 4], row[x + 5], row[x + 6]);
        dst[p] = row[x + 3] - d / 2; dst[p + 1] = row[x + 3] + d / 2;
      }
    };
    const lh = bands[1], hh = bands[2], fromLL = o => LL[o], fromLH = o => { const v = lh[o]; return v ? (v > 0 ? v - 0.05 : v + 0.05) * w[1] : 0; };
    for (let y = 0; y < s; y++) { horiz(lo, y, fromLL, bands[0], w[0]); horiz(hi, y, fromLH, hh, w[2]); }
    const cl = y => (y < 0 ? 0 : y >= s ? s - 1 : y) * n;
    for (let y = 0; y < s; y++) {
      const a = cl(y - 3), b = cl(y - 2), c = cl(y - 1), m = y * n, d = cl(y + 1), e = cl(y + 2), f = cl(y + 3), p = 2 * y * n;
      for (let x = 0; x < n; x++) {
        const v = lo[m + x], dd = (hi[m + x] + pred(lo[a + x], lo[b + x], lo[c + x], lo[d + x], lo[e + x], lo[f + x])) / 2;
        out[p + x] = v - dd; out[p + n + x] = v + dd;
      }
    }
    return out;
  }

  /** Başlık: 'T' , log2(n), adım×4 (u16), bayraklar. drop: atlanacak ince düzey sayısı (0 = tam çözünürlük) */
  function unpackTerrain(buf, drop) {
    const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (b[0] !== 84) throw new Error('arazi bloğu tanınmadı');
    const n = 1 << b[1], st = (b[2] | b[3] << 8) / 4, kind = b[4], out0 = n >> drop;
    if (kind === 0) return { n: out0, z: new Uint16Array(out0 * out0) }; // tamamı deniz
    const io = decoder(b, 5);
    let mask = null;
    if (kind === 2) { mask = new Uint8Array(n * n); codeMask(io, mask, n, false); }
    let s = n >> LV;
    const ll = new Int32Array(s * s);
    codeLL(io, ll, s, false);
    let cur = Float32Array.from(ll, v => v * llStep(st));
    const band = bandCoder(io);
    let par = [null, null, null];
    for (let l = LV; l > drop; l--) {
      const q = [0, 1, 2].map(k => { const a = new Int16Array(s * s); band(a, s, l, k, par[k], false); return a; });
      cur = merge(cur, q, s, st, l);
      par = q; s *= 2;
    }
    const z = new Uint16Array(s * s), f = 1 << drop, half = (f * f) / 2;
    for (let y = 0, o = 0; y < s; y++) for (let x = 0; x < s; x++, o++) {
      if (mask) {
        let c = 0;
        for (let yy = y * f; yy < y * f + f; yy++) for (let xx = x * f; xx < x * f + f; xx++) c += mask[yy * n + xx];
        if (c < half || !c) continue;
      }
      const v = cur[o] * 10 + 0.5;
      z[o] = v < 6 ? 6 : v;
    }
    return { n: s, z };
  }

  /** z: Float32Array(n*n) metre (0 = deniz) */
  function packTerrain(z, n, st, quantize) {
    const head = [84, Math.log2(n), (st * 4) & 255, (st * 4) >> 8];
    let land = 0;
    const mask = new Uint8Array(n * n);
    for (let i = 0; i < z.length; i++) if (z[i] > 0) { mask[i] = 1; land++; }
    if (!land) return Uint8Array.from([...head, 0]);
    const io = encoder();
    if (land < n * n) codeMask(io, mask, n, true);
    const { ll, bands } = quantize(z, n, st);
    codeLL(io, ll, n >> LV, true);
    const band = bandCoder(io);
    let par = [null, null, null];
    for (let l = LV; l >= 1; l--) { for (let k = 0; k < 3; k++) band(bands[l][k], n >> l, l, k, par[k], true); par = bands[l]; }
    const body = io.finish(), out = new Uint8Array(5 + body.length);
    out.set([...head, land < n * n ? 2 : 1]); out.set(body, 5);
    return out;
  }

  const api = { packUkmo, unpackUkmo, ukmoHead, packNow, unpackNow, nowHead, unpackTerrain, packTerrain, terrain: { LV, bandStep, llStep, pred }, UKMO_VARS: VARS.map(v => v[0]) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.METFS_CODEC = api;
})(typeof self !== 'undefined' ? self : this);
