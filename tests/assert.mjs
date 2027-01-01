// In a bare game, even a ray hit can lead to the entire scene. Node's assertion diff
// follows objects to depth 1000 with getters enabled. Compare the real values, but
// give both the diff and the test runner a small, detached record of a failure.
import strict from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'

// As Node has them: part.mjs puts those below in their place, for tests that import node:assert/strict.
const plain = { ...strict }
const object = (v) => v !== null && (typeof v === 'object' || typeof v === 'function')
function report(value) {
  const seen = new WeakSet()
  let left = 128
  function copy(v, depth) {
    if (typeof v === 'string' && v.length > 512) return v.slice(0, 512) + '…'
    if (!object(v)) return v
    if (seen.has(v)) return '[Repeated]'
    const proto = Object.getPrototypeOf(v), array = Array.isArray(v)
    if (!depth || (!array && proto !== null && proto !== Object.prototype)) {
      const type = proto && Object.getOwnPropertyDescriptor(proto, 'constructor')?.value?.name
      const id = Object.getOwnPropertyDescriptor(v, 'id')?.value
      return `[${type || 'Object'}${typeof id === 'number' ? ' #' + id : ''}]`
    }
    seen.add(v)
    const out = array ? [] : Object.create(null)
    // Limit sparse arrays too. A single high index would give the diff a huge length.
    const keys = array ? Array.from({ length: Math.min(v.length, left) }, (_, i) => i) : Object.keys(v)
    for (const key of keys) {
      if (!left) { out['…'] = 'more'; break }
      left--
      const d = Object.getOwnPropertyDescriptor(v, key)
      if (d) out[key] = 'value' in d ? copy(d.value, depth - 1) : '[Accessor]'
    }
    if (array && v.length > keys.length) out.push(`… (${v.length} entries)`)
    return out
  }
  return copy(value, 6)
}

function comparison(operator, same, want) {
  return function compare(actual, expected, message) {
    if (arguments.length < 2 || (!object(actual) && !object(expected))) return plain[operator](...arguments)
    if (same(actual, expected) === want) return
    if (message instanceof Error) throw message
    throw new plain.AssertionError({ actual: report(actual), expected: report(expected), operator, message, stackStartFn: compare })
  }
}

const equal = comparison('strictEqual', Object.is, true), notEqual = comparison('notStrictEqual', Object.is, false)
const deepEqual = comparison('deepStrictEqual', isDeepStrictEqual, true), notDeepEqual = comparison('notDeepStrictEqual', isDeepStrictEqual, false)
const assert = Object.assign(strict.bind(null), strict, {
  equal, strictEqual: equal, notEqual, notStrictEqual: notEqual,
  deepEqual, deepStrictEqual: deepEqual, notDeepEqual, notDeepStrictEqual: notDeepEqual,
})
assert.strict = assert
export default assert
/** From here on whoever imports node:assert/strict has these as well. */
export const everywhere = () => { for (const k of ['equal', 'strictEqual', 'notEqual', 'notStrictEqual', 'deepEqual', 'deepStrictEqual', 'notDeepEqual', 'notDeepStrictEqual']) strict[k] = assert[k] }
