// The code runs from Chrome 87, Safari 15 and Firefox 100 on (notes: CONTRACT). The build puts newer words of the language into older ones; what they only lack are these.
const lend = (to: object, name: string, value: unknown) => { if (!(name in to)) Object.defineProperty(to, name, { value, configurable: true, writable: true }) }
const copy = (v: any): any => Array.isArray(v) ? v.map(copy) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v
lend(Object, 'hasOwn', (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k))
for (const list of [Array, String, Object.getPrototypeOf(Int8Array)]) lend(list.prototype, 'at', function (this: ArrayLike<unknown>, i: number) { i = Math.trunc(i) || 0; return this[i < 0 ? i + this.length : i] })
lend(Array.prototype, 'findLast', function (this: unknown[], is: (x: unknown, i: number, all: unknown[]) => unknown) { for (let i = this.length - 1; i >= 0; i--) if (is(this[i], i, this)) return this[i]; return undefined })
/** Plain data, which is all that is copied here. */ lend(globalThis, 'structuredClone', copy)
