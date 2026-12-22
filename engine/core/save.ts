/** An object that keeps itself in the browser. Falls back to memory where storage is blocked. */
export function makeSave(title: string, defaults: Record<string, any>): Record<string, any> {
  const key = 'geco:' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  let data: Record<string, any> = structuredClone(defaults)
  try { Object.assign(data, JSON.parse(localStorage.getItem(key) ?? '{}')) } catch { /* private window */ }
  let due = false
  const flush = () => { due = false; try { localStorage.setItem(key, JSON.stringify(data)) } catch { /* full or blocked */ } }
  const later = () => { if (!due) { due = true; setTimeout(flush, 200) } }
  addEventListener('pagehide', () => { if (due) flush() })
  const wrap = (o: any): any => new Proxy(o, {
    get: (t, k) => { const v = t[k]; return v && typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) ? wrap(v) : v },
    set: (t, k, v) => { t[k] = v; later(); return true },
    deleteProperty: (t, k) => { delete t[k]; later(); return true },
  })
  return wrap(data)
}
