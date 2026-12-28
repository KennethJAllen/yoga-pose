import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { circles, lift, shrink } from '../analysis/loops/math.js'

test('turns cancel joint by joint, even when prepended to another flow', () => {
  const once = circles(1, 0)
  assert.deepEqual(once.odd, [16])
  assert.deepEqual(circles(2, 0).odd, [])
  assert.deepEqual(circles(1, 1).odd, [16, 17])
  assert.deepEqual(circles(1, 0, once).odd, [])
  assert.deepEqual(circles(1, 0, circles(2, 0)).odd, [16])
  const changed = once.frames.map((frame, i) =>
    frame.map((q) => (i % 3 ? q : new Quaternion(-q.x, -q.y, -q.z, -q.w))),
  )
  assert.deepEqual(lift(changed).odd, [16])
})

test('the double turn shrinks with its endpoints fixed and no sign jumps', () => {
  const { frames } = circles(2, 0)
  const start = frames[0][16]
  for (const s of [0, 0.25, 0.5, 0.75, 1]) {
    const path = frames.map((row) => shrink(row[16], start, s, true))
    assert.ok(path[0].dot(start) > 1 - 1e-10)
    assert.ok(path.at(-1).dot(start) > 1 - 1e-10)
    path.forEach((q, i) => {
      assert.ok(Math.abs(q.lengthSq() - 1) < 1e-10)
      if (i) assert.ok(q.dot(path[i - 1]) > 0.99)
      if (s === 0) assert.ok(q.dot(frames[i][16]) > 1 - 1e-10)
      if (s === 1) assert.ok(q.dot(start) > 1 - 1e-10)
    })
  }
})

test('a lift can cross 180 degrees smoothly, but a single half-turn step is ambiguous', () => {
  const sample = (a) => [
    new Quaternion(),
    new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (a * Math.PI) / 180),
  ]
  assert.throws(() => lift([sample(0), sample(180)]), /Ambiguous/)
  const { frames, odd } = lift([0, 90, 179, 182, 179, 90].map(sample))
  assert.deepEqual(odd, [])
  const path = frames.map((row) => shrink(row[1], frames[0][1], 0.5, false))
  assert.ok(path[2].dot(path[3]) > 0.999)
  assert.ok(path[0].dot(path.at(-1)) > 1 - 1e-10)
})
