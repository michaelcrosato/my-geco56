// Math functions that give the same bits in every browser. The language only promises "an approximation" for sin, pow and
// friends, and Chrome, Safari and Firefox differ in the last digit, which is enough to pull two copies of a game apart.
// Ports of fdlibm (Copyright (C) 1993 by Sun Microsystems, Inc. Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice is preserved): plain +, -, *, / and sqrt, which are exact everywhere.
const F = new Float64Array(1), I = new Int32Array(F.buffer), HI = new Uint8Array(new Uint16Array([1]).buffer)[0] ? 1 : 0, LO = 1 - HI
const high = (x: number) => { F[0] = x; return I[HI] }
const low = (x: number) => { F[0] = x; return I[LO] }
const join = (h: number, l: number) => { I[HI] = h; I[LO] = l; return F[0] }
/** The same number with the lower half of its digits cleared. */
const head = (x: number) => { F[0] = x; I[LO] = 0; return F[0] }
const { sqrt, abs, floor } = Math
const PIO2 = 1.57079632679489655800, PIO2_LO = 6.12323399573676603587e-17, PIO4 = 7.85398163397448278999e-01, PI = 3.1415926535897931160, PI_LO = 1.2246467991473531772e-16
const LN2_HI = 6.93147180369123816490e-01, LN2_LO = 1.90821492927058770002e-10, INV_LN2 = 1.44269504088896338700

// ---- sin, cos, tan ----
/** What is left of an angle after taking out quarter turns, as a sum of two numbers. */
let y0 = 0, y1 = 0
let TWO_OVER_PI = 0n, HALF_PI = 0n
const P64 = 18446744073709551616, UP = 8.98846567431158e307, DOWN = 2.004168360008973e-292 // 2^64, 2^1023, 2^-969
/** Quarter turns in huge angles, worked out with whole numbers of 1300 bits. */
function reduceHuge(x: number): number {
  if (!TWO_OVER_PI) {
    const one = 1n << 1400n, atan = (k: bigint) => { let t = one / k, sum = t, n = 1n; while (t) { t /= -(k * k); n += 2n; sum += t / n } return sum }
    const pi = 4n * (4n * atan(5n) - atan(239n)); TWO_OVER_PI = (one * (1n << 1301n)) / pi; HALF_PI = pi >> 1273n // scaled by 2^1300 and 2^128
  }
  const h = high(x), e = (h >>> 20 & 0x7ff) - 1075, m = BigInt(h & 0xfffff | 0x100000) * 4294967296n + BigInt(low(x) >>> 0), t = m * TWO_OVER_PI, s = BigInt(1300 - e), one = 1n << 128n
  let n = Number(t >> s & 3n), f = (t & (1n << s) - 1n) >> s - 128n; if (f >> 127n) { f -= one; n++ }
  const r = f * HALF_PI >> 128n, a = Number(r); y0 = a / P64 / P64; y1 = Number(r - BigInt(a)) / P64 / P64
  if (h < 0) { y0 = -y0; y1 = -y1; return -n & 3 } return n & 3
}
function reduce(x: number): number {
  const ix = high(x) & 0x7fffffff
  if (ix >= 0x413921fb) return reduceHuge(x)
  const t = abs(x), n = floor(t * 6.36619772367581382433e-01 + 0.5); let r = t - n * 1.57079632673412561417, w = n * 6.07710050650619224932e-11
  const j = ix >> 20; y0 = r - w
  if (j - (high(y0) >> 20 & 0x7ff) > 16) {
    let u = r; w = n * 6.07710050630396597660e-11; r = u - w; w = n * 2.02226624879595063154e-21 - (u - r - w); y0 = r - w
    if (j - (high(y0) >> 20 & 0x7ff) > 49) { u = r; w = n * 2.02226624871116645580e-21; r = u - w; w = n * 8.47842766036889956997e-32 - (u - r - w); y0 = r - w }
  }
  y1 = r - y0 - w; if (x < 0) { y0 = -y0; y1 = -y1; return -n & 3 } return n & 3
}
function kSin(x: number, y: number) {
  const z = x * x, v = z * x, r = 8.33333333332248946124e-03 + z * (-1.98412698298579493134e-04 + z * (2.75573137070700676789e-06 + z * (-2.50507602534068634195e-08 + z * 1.58969099521155010221e-10)))
  return y === 0 ? x + v * (-1.66666666666666324348e-01 + z * r) : x - (z * (0.5 * y - v * r) - y - v * -1.66666666666666324348e-01)
}
function kCos(x: number, y: number) {
  const ix = high(x) & 0x7fffffff; if (ix < 0x3e400000) return 1
  const z = x * x, r = z * (4.16666666666666019037e-02 + z * (-1.38888888888741095749e-03 + z * (2.48015872894767294178e-05 + z * (-2.75573143513906633035e-07 + z * (2.08757232129817482790e-09 + z * -1.13596475577881948265e-11)))))
  if (ix < 0x3fd33333) return 1 - (0.5 * z - (z * r - x * y))
  const q = ix > 0x3fe90000 ? 0.28125 : join(ix - 0x00200000, 0), h = 0.5 * z - q; return 1 - q - (h - (z * r - x * y))
}
function kTan(x: number, y: number, odd: boolean) {
  const hx = high(x), ix = hx & 0x7fffffff, big = ix >= 0x3fe59428
  if (ix < 0x3e300000) { if (!odd) return x; if (x + y === 0) return Infinity; const w = x + y, z = head(w), v = y - (z - x), a = -1 / w, t = head(a), s = 1 + t * z; return t + a * (s + t * v) }
  if (big) { if (hx < 0) { x = -x; y = -y } x = PIO4 - x + (3.06161699786838301793e-17 - y); y = 0 }
  const z = x * x, w = z * z
  let r = 1.33333333333201242699e-01 + w * (2.18694882948595424599e-02 + w * (3.59207910759131235356e-03 + w * (5.88041240820264096874e-04 + w * (7.81794442939557092300e-05 + w * -1.85586374855275456654e-05))))
  const v = z * (5.39682539762260521377e-02 + w * (8.86323982359930005737e-03 + w * (1.45620945432529025516e-03 + w * (2.46463134818469906812e-04 + w * (7.14072491382608190305e-05 + w * 2.59073051863633712884e-05))))), s = z * x
  r = y + z * (s * (r + v) + y); r += 3.33333333333334091986e-01 * s; const u = x + r
  if (big) { const k = odd ? -1 : 1; return (hx < 0 ? -1 : 1) * (k - 2 * (x - (u * u / (u + k) - r))) }
  if (!odd) return u
  const zz = head(u), vv = r - (zz - x), a = -1 / u, t = head(a); return t + a * (1 + t * zz + t * vv)
}
function sin(x: number): number {
  x = +x; const ix = high(x) & 0x7fffffff
  if (ix <= 0x3fe921fb) return ix < 0x3e400000 ? x : kSin(x, 0)
  if (ix >= 0x7ff00000) return NaN
  const n = reduce(x), a = y0, b = y1; return n === 0 ? kSin(a, b) : n === 1 ? kCos(a, b) : n === 2 ? -kSin(a, b) : -kCos(a, b)
}
function cos(x: number): number {
  x = +x; const ix = high(x) & 0x7fffffff
  if (ix <= 0x3fe921fb) return kCos(x, 0)
  if (ix >= 0x7ff00000) return NaN
  const n = reduce(x), a = y0, b = y1; return n === 0 ? kCos(a, b) : n === 1 ? -kSin(a, b) : n === 2 ? -kCos(a, b) : kSin(a, b)
}
function tan(x: number): number {
  x = +x; const ix = high(x) & 0x7fffffff
  if (ix <= 0x3fe921fb) return ix < 0x3e400000 ? x : kTan(x, 0, false)
  if (ix >= 0x7ff00000) return NaN
  const n = reduce(x); return kTan(y0, y1, (n & 1) === 1)
}

// ---- asin, acos, atan ----
const arc = (t: number) => t * (1.66666666666666657415e-01 + t * (-3.25565818622400915405e-01 + t * (2.01212532134862925881e-01 + t * (-4.00555345006794114027e-02 + t * (7.91534994289814532176e-04 + t * 3.47933107596021167570e-05)))))
  / (1 + t * (-2.40339491173441421878 + t * (2.02094576023350569471 + t * (-6.88283971605453293030e-01 + t * 7.70381505559019352791e-02))))
function asin(x: number): number {
  x = +x; const a = abs(x); if (!(a <= 1)) return NaN; if (a === 1) return x * PIO2 + x * PIO2_LO
  if (a < 0.5) return a < 7.450580596923828e-9 ? x : x + x * arc(x * x)
  const t = (1 - a) * 0.5, r = arc(t), s = sqrt(t); let out: number
  if (high(a) >= 0x3fef3333) out = PIO2 - (2 * (s + s * r) - PIO2_LO)
  else { const w = head(s), c = (t - w * w) / (s + w); out = PIO4 - (2 * s * r - (PIO2_LO - 2 * c) - (PIO4 - 2 * w)) }
  return x > 0 ? out : -out
}
function acos(x: number): number {
  x = +x; const a = abs(x); if (!(a <= 1)) return NaN; if (a === 1) return x > 0 ? 0 : PI + 2 * PIO2_LO
  if (a < 0.5) return a < 6.9e-18 ? PIO2 + PIO2_LO : PIO2 - (x - (PIO2_LO - x * arc(x * x)))
  if (x < 0) { const z = (1 + x) * 0.5, s = sqrt(z); return PI - 2 * (s + (arc(z) * s - PIO2_LO)) }
  const z = (1 - x) * 0.5, s = sqrt(z), d = head(s), c = (z - d * d) / (s + d); return 2 * (d + (arc(z) * s + c))
}
const AT_HI = [4.63647609000806093515e-01, PIO4, 9.82793723247329054082e-01, PIO2], AT_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, PIO2_LO]
function atan(x: number): number {
  x = +x; const a = abs(x), neg = x < 0; if (a !== a) return NaN
  if (a >= 7.378697629483821e19) return neg ? -PIO2 - PIO2_LO : PIO2 + PIO2_LO
  let id = -1
  if (a < 0.4375) { if (a < 7.450580596923828e-9) return x }
  else if (a < 1.1875) { if (a < 0.6875) { id = 0; x = (2 * a - 1) / (2 + a) } else { id = 1; x = (a - 1) / (a + 1) } }
  else if (a < 2.4375) { id = 2; x = (a - 1.5) / (1 + 1.5 * a) } else { id = 3; x = -1 / a }
  const z = x * x, w = z * z
  const s1 = z * (3.33333333333329318027e-01 + w * (1.42857142725034663711e-01 + w * (9.09088713343650656196e-02 + w * (6.66107313738753120669e-02 + w * (4.97687799461593236017e-02 + w * 1.62858201153657823623e-02)))))
  const s2 = w * (-1.99999999998764832476e-01 + w * (-1.11111104054623557880e-01 + w * (-7.69187620504482999495e-02 + w * (-5.83357013379057348645e-02 + w * -3.65315727442169155270e-02))))
  if (id < 0) return x - x * (s1 + s2)
  const r = AT_HI[id] - (x * (s1 + s2) - AT_LO[id] - x); return neg ? -r : r
}
function atan2(y: number, x: number): number {
  y = +y; x = +x; if (x !== x || y !== y) return NaN
  if (x === 1) return atan(y)
  const hx = high(x), hy = high(y), m = hy >>> 31 | hx >>> 30 & 2
  if (y === 0) return m < 2 ? y : m === 2 ? PI : -PI
  if (x === 0) return hy < 0 ? -PIO2 : PIO2
  if (abs(x) === Infinity) return abs(y) === Infinity ? [PIO4, -PIO4, 3 * PIO4, -3 * PIO4][m] : [0, -0, PI, -PI][m]
  if (abs(y) === Infinity) return hy < 0 ? -PIO2 : PIO2
  const k = ((hy & 0x7fffffff) - (hx & 0x7fffffff)) >> 20
  if (k > 60) return m & 1 ? -(PIO2 + 0.5 * PI_LO) : PIO2 + 0.5 * PI_LO
  const z = hx < 0 && k < -60 ? 0 : atan(abs(y / x))
  return m === 0 ? z : m === 1 ? -z : m === 2 ? PI - (z - PI_LO) : z - PI_LO - PI
}

// ---- exp, log, pow ----
const expP = (t: number) => t * (1.66666666666666019037e-01 + t * (-2.77777777770155933842e-03 + t * (6.61375632143793436117e-05 + t * (-1.65339022054652515390e-06 + t * 4.13813679705723846039e-08))))
/** x times two to the power n. */
function scale(x: number, n: number): number {
  if (n > 1023) { x *= UP; n -= 1023; if (n > 1023) { x *= UP; n = n - 1023 > 1023 ? 1023 : n - 1023 } }
  else if (n < -1022) { x *= DOWN; n += 969; if (n < -1022) { x *= DOWN; n = n + 969 < -1022 ? -1022 : n + 969 } }
  return x * join(0x3ff + n << 20, 0)
}
function exp(x: number): number {
  x = +x; if (x !== x) return NaN; if (x > 7.09782712893383973096e+02) return Infinity; if (x < -7.45133219101941108420e+02) return 0
  const a = abs(x); let hi = 0, lo = 0, k = 0
  if (a > 0.34657359027997264) {
    if (x === 1) return Math.E
    if (a < 1.0397207708399179) { if (x > 0) { hi = x - LN2_HI; lo = LN2_LO; k = 1 } else { hi = x + LN2_HI; lo = -LN2_LO; k = -1 } }
    else { k = INV_LN2 * x + (x < 0 ? -0.5 : 0.5) | 0; hi = x - k * LN2_HI; lo = k * LN2_LO }
    x = hi - lo
  } else if (a < 3.725290298461914e-9) return 1 + x
  const c = x - expP(x * x); if (k === 0) return 1 - (x * c / (c - 2) - x)
  const y = 1 - (lo - x * c / (2 - c) - hi); return k > 1023 || k < -1021 ? scale(y, k) : y * join(0x3ff + k << 20, 0)
}
/** Splits x into m * 2^k with m near 1, and gives log(m); k goes to y0. */
function logParts(x: number, whole: boolean): number {
  let k = 0, hx = high(x); if (hx < 0x00100000) { k = -54; x *= 18014398509481984; hx = high(x) }
  k += (hx >> 20) - 1023; hx &= 0xfffff; const i = hx + 0x95f64 & 0x100000; x = join(hx | i ^ 0x3ff00000, low(x)); k += i >> 20; const f = x - 1; y0 = k; if (!whole) k = 0
  if ((0xfffff & 2 + hx) < 3) { if (f === 0) return k ? k * LN2_HI + k * LN2_LO : 0; const R = f * f * (0.5 - 0.33333333333333333 * f); return k ? k * LN2_HI - (R - k * LN2_LO - f) : f - R }
  const s = f / (2 + f), z = s * s, w = z * z
  const R = z * (6.666666666666735130e-01 + w * (2.857142874366239149e-01 + w * (1.818357216161805012e-01 + w * 1.479819860511658591e-01))) + w * (3.999999999940941908e-01 + w * (2.222219843214978396e-01 + w * 1.531383769920937332e-01))
  if ((hx - 0x6147a | 0x6b851 - hx) > 0) { const h = 0.5 * f * f; return k ? k * LN2_HI - (h - (s * (h + R) + k * LN2_LO) - f) : f - (h - s * (h + R)) }
  return k ? k * LN2_HI - (s * (f - R) - k * LN2_LO - f) : f - s * (f - R)
}
function log(x: number): number { x = +x; return x > 0 ? x === Infinity ? x : logParts(x, true) : x === 0 ? -Infinity : NaN }
function log2(x: number): number { x = +x; if (!(x > 0) || x === Infinity) return log(x); const m = logParts(x, false); return y0 + m * INV_LN2 }
function log10(x: number): number { x = +x; if (!(x > 0) || x === Infinity) return log(x); const m = logParts(x, false), r = y0 * 3.69423907715893078616e-13 + 4.34294481903251816668e-01 * m + y0 * 3.01029995663611771306e-01, n = Math.round(r); return n !== r && abs(r - n) < 1e-12 && pow(10, n) === x ? n : r }
function log1p(x: number): number { x = +x; const u = 1 + x; return u === 1 || x === Infinity ? x : log(u) * (x / (u - 1)) }
function expm1(x: number): number { x = +x; const a = abs(x); if (a < 1e-5) return x + x * x * (0.5 + x / 6); const u = exp(x); if (a > 0.7 || u === 0) return u - 1; return (u - 1) * (x / log(u)) }
function pow(x: number, y: number): number {
  x = +x; y = +y; if (y === 0) return 1; if (x !== x || y !== y) return NaN
  const hx = high(x), hy = high(y), ly = low(y), iy = hy & 0x7fffffff; let ix = hx & 0x7fffffff, odd = 0, ax = abs(x) // odd: 0 y is not whole, 1 odd, 2 even
  if (hx < 0) { if (iy >= 0x43400000) odd = 2; else if (iy >= 0x3ff00000 && floor(y) === y) odd = y % 2 === 0 ? 2 : 1 }
  if (iy === 0x7ff00000) return ax === 1 ? NaN : ax > 1 === hy > 0 ? Infinity : 0
  if (y === 1) return x; if (y === -1) return 1 / x; if (y === 2) return x * x; if (y === 3) return x * x * x; if (y === 0.5 && hx >= 0) return sqrt(x)
  if (ax === Infinity || ax === 0 || ax === 1) { const z = hy < 0 ? 1 / ax : ax; return hx < 0 ? ax === 1 && !odd ? NaN : odd === 1 ? -z : z : z }
  if (hx < 0 && !odd) return NaN
  const s = hx < 0 && odd === 1 ? -1 : 1; let t1: number, t2: number
  if (iy > 0x41e00000) {
    if (ix < 0x3fefffff || iy > 0x43f00000 && ix < 0x3ff00000) return hy < 0 ? s * Infinity : s * 0
    if (ix > 0x3ff00000 || iy > 0x43f00000) return hy > 0 ? s * Infinity : s * 0
    const t = ax - 1, w = t * t * (0.5 - t * (0.3333333333333333333333 - t * 0.25)), u = 1.44269502162933349609 * t, v = t * 1.92596299112661746887e-08 - w * INV_LN2; t1 = head(u + v); t2 = v - (t1 - u)
  } else {
    let n = 0; if (ix < 0x00100000) { ax *= 9007199254740992; n = -53; ix = high(ax) }
    n += (ix >> 20) - 0x3ff; const j = ix & 0xfffff; ix = j | 0x3ff00000; let k = 0; if (j > 0x3988e) { if (j < 0xbb67a) k = 1; else { n++; ix -= 0x00100000 } }
    ax = join(ix, low(ax)); const bp = k ? 1.5 : 1, u = ax - bp, v = 1 / (ax + bp), ss = u * v, sh = head(ss); let th = join((ix >> 1 | 0x20000000) + 0x00080000 + (k << 18), 0), tl = ax - (th - bp); const sl = v * (u - sh * th - sh * tl)
    let s2 = ss * ss, r = s2 * s2 * (5.99999999999994648725e-01 + s2 * (4.28571428578550184252e-01 + s2 * (3.33333329818377432918e-01 + s2 * (2.72728123808534006489e-01 + s2 * (2.30660745775561754067e-01 + s2 * 2.06975017800338417784e-01)))))
    r += sl * (sh + ss); s2 = sh * sh; th = head(3 + s2 + r); tl = r - (th - 3 - s2); const uu = sh * th, vv = sl * th + tl * ss, ph = head(uu + vv), pl = vv - (ph - uu)
    const zh = 9.61796700954437255859e-01 * ph, zl = -7.02846165095275826516e-09 * ph + pl * 9.61796693925975554329e-01 + (k ? 1.35003920212974897128e-08 : 0), dh = k ? 5.84962487220764160156e-01 : 0; t1 = head(zh + zl + dh + n); t2 = zl - (t1 - n - dh - zh)
  }
  const yh = head(y), pl = (y - yh) * t1 + y * t2; let ph = yh * t1, z = pl + ph; const j = high(z), l = low(z)
  if (j >= 0x40900000) { if (j - 0x40900000 | l || pl + 8.0085662595372944372e-17 > z - ph) return s * Infinity }
  else if ((j & 0x7fffffff) >= 0x4090cc00 && (j - (0xc090cc00 | 0) | l || pl <= z - ph)) return s * 0
  const i = j & 0x7fffffff; let n = 0, t: number
  if (i > 0x3fe00000) { n = j + (0x00100000 >> (i >> 20) - 0x3ff + 1); const k = ((n & 0x7fffffff) >> 20) - 0x3ff; t = join(n & ~(0xfffff >> k), 0); n = (n & 0xfffff | 0x00100000) >> 20 - k; if (j < 0) n = -n; ph -= t }
  t = head(pl + ph); const u = t * 6.93147182464599609375e-01, v = (pl - (t - ph)) * 6.93147180559945286227e-01 + t * -1.90465429995776804525e-09; z = u + v; const w = v - (z - u), c = z - expP(z * z)
  z = 1 - (z * c / (c - 2) - (w + z * w) - z); const h = high(z) + (n << 20); return s * (h >> 20 <= 0 ? scale(z, n) : join(h, low(z)))
}

// ---- the rest ----
function sinh(x: number): number { x = +x; const a = abs(x), h = x < 0 ? -0.5 : 0.5; if (a < 3.7e-9) return x; if (a < 22) { const t = expm1(a); return h * (t + t / (t + 1)) } if (a < 709) return h * exp(a); const w = exp(0.5 * a); return h * w * w }
function cosh(x: number): number { const a = abs(+x); if (a < 22) { const e = exp(a); return 0.5 * e + 0.5 / e } if (a < 709) return 0.5 * exp(a); const w = exp(0.5 * a); return 0.5 * w * w }
function tanh(x: number): number { x = +x; const a = abs(x); if (a < 3.7e-9 || x !== x) return x; let z = 1; if (a < 22) { if (a >= 1) z = 1 - 2 / (expm1(2 * a) + 2); else { const t = expm1(-2 * a); z = -t / (t + 2) } } return x < 0 ? -z : z }
function asinh(x: number): number { x = +x; const a = abs(x); if (a < 3.7e-9 || a === Infinity || x !== x) return x; const w = a > 268435456 ? log(a) + 0.6931471805599453 : a > 2 ? log(2 * a + 1 / (sqrt(x * x + 1) + a)) : log1p(a + x * x / (1 + sqrt(1 + x * x))); return x < 0 ? -w : w }
function acosh(x: number): number { x = +x; if (!(x >= 1)) return NaN; if (x > 268435456) return log(x) + 0.6931471805599453; if (x > 2) return log(2 * x - 1 / (x + sqrt(x * x - 1))); const t = x - 1; return log1p(t + sqrt(2 * t + t * t)) }
function atanh(x: number): number { x = +x; const a = abs(x); if (!(a <= 1)) return NaN; if (a < 3.7e-9) return x; const t = 0.5 * log1p(2 * a / (1 - a)); return x < 0 ? -t : t }
function cbrt(x: number): number {
  x = +x; const hx = high(x), ix = hx & 0x7fffffff; if (ix >= 0x7ff00000 || x === 0) return x
  let t = ix < 0x00100000 ? join(hx & 0x80000000 | ((high(x * 18014398509481984) & 0x7fffffff) / 3 | 0) + 696219795, 0) : join(hx & 0x80000000 | (ix / 3 | 0) + 715094163, 0)
  let r = t * t * (t / x); t = t * (1.87595182427177009643 + r * (-1.88497979543377169875 + r * 1.621429720105354466140) + r * r * r * (-0.758397934778766047437 + r * 0.145996192886612446982))
  F[0] = t; const l = (I[LO] >>> 0) + 0x80000000; I[HI] += l > 4294967295 ? 1 : 0; I[LO] = l & 0xc0000000; t = F[0]
  r = x / (t * t); return t + t * ((r - t) / (t + t + r))
}
function hypot(a: number = 0, b: number = 0, c: number = 0, ...more: number[]): number {
  a = +a; b = +b; c = +c; let s = a * a + b * b + c * c; for (const v of more) s += v * v
  if (s > 1e-280 && s < 1e280) return sqrt(s)
  const all = [a, b, c, ...more].map((v) => abs(+v)); if (all.includes(Infinity)) return Infinity; const m = all.reduce((p, q) => q > p || q !== q ? q : p, 0); if (!(m > 0)) return m
  s = 0; for (const v of all) s += v / m * (v / m); return sqrt(s) * m
}

/** The same bits in every browser. */
export const exact = { sin, cos, tan, asin, acos, atan, atan2, exp, expm1, log, log1p, log2, log10, pow, sinh, cosh, tanh, asinh, acosh, atanh, cbrt, hypot }
// The build has already put a detour into Math.pow; behind it lies the browser's own.
const native = { ...Object.fromEntries(Object.keys(exact).map((k) => [k, (Math as any)[k]])), pow: (globalThis as any).__gecoPow ?? Math.pow }
/**
 * Swaps the browser's own functions for the exact ones, for all code on the page, or puts them back.
 * a ** b goes through Math.pow as well: the build turns it into __gecoPow, which this sets.
 */
export function exactMath(on: boolean) { Object.assign(Math, on ? exact : native); (globalThis as any).__gecoPow = on ? pow : native.pow }
// On from the start, so that constants worked out while the page loads match as well. The net plugin switches it off for games
// that are not played online.
exactMath(true)
