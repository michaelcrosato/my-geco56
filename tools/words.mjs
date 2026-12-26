/** Names close to a misspelt word. far: how many letters may be wrong. */
export function closest(word, names, max = 2, far = (n) => Math.max(2, n.length / 3)) {
  const d = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = r } return p[b.length] }
  return names.map((n) => [d(word, n), n]).filter(([x, n]) => x <= far(n)).sort((a, b) => a[0] - b[0]).slice(0, max).map((x) => x[1])
}
