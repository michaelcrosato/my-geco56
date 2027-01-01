import test from './part.mjs'
import check from 'node:assert/strict'
import assert from './assert.mjs'

test('a missing passenger and an unexpected ray hit report the entity without inspecting its game', () => {
  let reads = 0
  class Character { id = 7; g = { get scene() { reads++; throw Error('inspected the scene') } } }
  const hero = new Character()
  hero.g.player = hero
  for (const [a, b] of [[undefined, hero], [{ dist: 0, entity: hero }, null], [[hero], [undefined]]]) {
    const compare = Array.isArray(a) ? assert.deepEqual : assert.equal
    check.throws(() => compare(a, b, 'on the wall'), (e) => {
      check.ok(e instanceof check.AssertionError)
      check.match(e.message, /on the wall/)
      const record = JSON.stringify([e.actual, e.expected])
      check.match(record, /Character #7/)
      check.ok(record.length < 100)
      return true
    })
  }
  check.equal(reads, 0)
})

test('only the failure report is shortened, never the comparison', () => {
  const a = Array(1000).fill(0), b = a.slice()
  assert.equal(a, a); assert.notEqual(a, b); assert.deepEqual(a, b)
  check.throws(() => assert.equal(a, b), check.AssertionError)
  check.throws(() => assert.notDeepEqual(a, b), check.AssertionError)
  b[999] = 1
  assert.notDeepEqual(a, b)
  check.throws(() => assert.deepEqual(a, b), (e) => e.code === 'ERR_ASSERTION' && e.actual.length < 150)
  const e = Error('original')
  check.throws(() => assert.notStrictEqual(a, a, e), (err) => err === e)
  assert.equal(NaN, NaN); check.throws(() => assert.equal(-0, 0), check.AssertionError)
})

test('shared records, cycles and getters stay out of the failure report', () => {
  let reads = 0
  const root = { get data() { reads++; return this } }
  root.self = root
  let tree = root
  for (let i = 0; i < 6; i++) tree = [tree, tree, tree]
  check.throws(() => assert.equal({ tree, root }, undefined), (e) => {
    const record = JSON.stringify(e.actual)
    return e.code === 'ERR_ASSERTION' && record.length < 512 && record.includes('[Repeated]') && record.includes('[Accessor]')
  })
  check.equal(reads, 0)
})
