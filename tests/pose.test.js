import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { canonical, synthetic, imported } from '../src/data.js'
import { skeleton, pose, contributions, distance2, interpolate } from '../src/rig.js'
import { embed } from '../src/mds.js'

const unit = [1, 1, 1, 1]
function close(x, y, tol = 1e-7) {
  assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y)
}

test('24 named poses and 480 reproducible samples on the same skeleton', () => {
  const samples = synthetic()
  assert.equal(new Set(canonical.map((p) => p.name)).size, 24)
  assert.equal(samples.length, 480)
  assert.deepEqual(samples, synthetic())
  for (const p of [...canonical, ...samples]) {
    assert.equal(p.q.length, 22)
    p.q.forEach((q) => close(q.length(), 1))
    if (p.index == null) continue
    const original = canonical[p.index].q
    const { p: base } = skeleton(original)
    const { p: next } = skeleton(p.q)
    const floor = Math.min(...base.map((v) => v.y))
    assert.ok(next.every((v) => v.y >= floor - 1e-6))
    base.forEach((v, i) => {
      if (v.y <= floor + 0.1) close(v.distanceTo(next[i]), 0)
    })
    assert.ok(distance2(original, p.q, unit) > 1e-8)
  }
})

test('root orientation excluded, sign invariant and weights applied to squared angles', () => {
  const a = pose({}),
    b = pose({})
  b[0].setFromAxisAngle(new Vector3(1, 0, 0), 1)
  b[2].set(0, 0, 0, -1)
  close(distance2(a, b, unit), 0)
  b[4].setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)
  close(distance2(a, b, [1, 2, 1, 1]), Math.PI ** 2 / 2)
  close(contributions(a, b, unit)[4], Math.PI ** 2 / 4)
})

test('geodesic endpoints and constant weighted speed', () => {
  const weights = [1.2, 0.6, 2, 1]
  for (let i = 1; i < canonical.length; i++) {
    const a = canonical[i - 1].q,
      b = canonical[i].q
    const d = distance2(a, b, weights)
    close(distance2(b, a, weights), d)
    for (const t of [0, 0.25, 0.5, 1]) {
      const q = interpolate(a, b, t)
      close(distance2(a, q, weights), d * t * t)
      close(distance2(b, q, weights), d * (1 - t) ** 2)
    }
  }
})

test('landmark projection recovers the anchors', () => {
  const { points, project } = embed(canonical, unit)
  canonical.forEach(({ q }, i) => project(q).forEach((v, j) => close(v, points[i][j])))
})

test('2D MDS recovers a flat two-joint rectangle', () => {
  const anchors = [
    [0, 0],
    [0, 1],
    [2, 0],
    [2, 1],
  ].map(([x, y]) => {
    const q = pose({})
    q[4].setFromAxisAngle(new Vector3(1, 0, 0), x)
    q[5].setFromAxisAngle(new Vector3(1, 0, 0), y)
    return { q }
  })
  const { points } = embed(anchors, unit)
  for (const [i, [x, y]] of points.entries())
    for (const [j, [u, v]] of points.entries()) {
      close((x - u) ** 2 + (y - v) ** 2, distance2(anchors[i].q, anchors[j].q, unit))
    }
})

test('local import validates rotations and converts vertical axes', () => {
  const data = {
    format: 'yoga-pose-v1',
    up: 'z',
    poses: [{ name: 'example', rotations: Array(22).fill([0, 0, 0]) }],
  }
  const [{ q }] = imported(data)
  close(new Vector3(0, 0, 1).applyQuaternion(q[0]).y, 1)
  data.poses[0].rotations.pop()
  assert.throws(() => imported(data))
})

test('free feet follow the shins and planted feet keep their heading', () => {
  function check(name, side, expected, minDot) {
    const { world } = skeleton(canonical.find((p) => p.name === name).q)
    const toes = new Vector3(0, 0, 1).applyQuaternion(world[7 + side])
    assert.ok(toes.dot(new Vector3(...expected)) > minDot, name + ' foot ' + side)
  }
  check('Warrior III', 0, [0, -1, 0], 0.99)
  check('Tree', 0, [0, -1, 0], 0.95)
  check('Half Moon', 1, [0, 0, 1], 0.99)
  check('Dancer', 0, [0, 0, -1], 0.8)
  for (const side of [0, 1]) {
    for (const name of ['Tabletop', 'Thunderbolt', 'Cobra', 'Locust']) {
      check(name, side, [0, 0, -1], 0.75)
    }
    for (const name of ['Staff', 'Seated Fold', 'Boat']) check(name, side, [0, 1, 0], 0.95)
    check('Mountain', side, [0, 0, 1], 0.99)
  }
  for (const name of ['Warrior II', 'Reverse Warrior', 'Triangle', 'Half Moon']) {
    check(name, 0, [1, 0, 0], 0.99)
  }
})

test('authored knees bend about their hinge and ankle rotations stay below a quarter turn', () => {
  for (const { name, q } of canonical) {
    for (const k of [0, 1]) {
      close(q[4 + k].y, 0)
      close(q[4 + k].z, 0)
      assert.ok(Math.abs(q[7 + k].w) > Math.SQRT1_2, name)
    }
  }
})
