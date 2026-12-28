import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { canonical } from '../src/data.js'
import { parents } from '../src/rig.js'
import {
  bodyLength,
  contributions,
  distance2,
  features,
  lengths,
  metrics,
  region,
} from '../src/geometry.js'

const rest = () => parents.map(() => new Quaternion())
const z = new Vector3(0, 0, 1)
const weights = [1.2, 0.7, 1.8, 0.4]

function close(x, y, tol = 1e-10) {
  assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y)
}

function featureDistance2(a, b, metric) {
  const x = features(a, weights, metric)
  const y = features(b, weights, metric)
  return x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0)
}

test('body metrics are symmetric, insensitive to quaternion signs, and split into weighted regions', () => {
  const a = canonical[4].q,
    b = canonical[16].q
  const same = b.map((q) => new Quaternion(-q.x, -q.y, -q.z, -q.w))
  assert.ok(lengths.every((l) => l > 0))
  assert.equal(region[0], 2)
  for (const metric of Object.keys(metrics)) {
    const raw = contributions(a, b, undefined, metric)
    const result = contributions(a, b, weights, metric)
    const sum = result.reduce((s, v) => s + v, 0)
    assert.ok(sum > 0)
    assert.equal(result.length, 22)
    result.forEach((v, i) => close(v, raw[i] * weights[region[i]]))
    close(sum, distance2(a, b, weights, metric))
    close(sum, distance2(b, a, weights, metric))
    close(sum, distance2(a, same, weights, metric))
    close(0, distance2(b, same, weights, metric))
    close(0, featureDistance2(b, same, metric))
    if (metric === 'position') close(sum, featureDistance2(a, b, metric))
  }
})

test('a global turn rotates all segments equally while preserving bends', () => {
  const a = rest(),
    b = rest(),
    turn = 1.35
  b[0].setFromAxisAngle(z, turn)
  close(distance2(a, b), turn ** 2)
  assert.ok(distance2(a, b, undefined, 'position') > 0)
  close(distance2(a, b, undefined, 'bend'), 0)
  contributions(a, b).forEach((v, j) => close(v, (turn ** 2 * lengths[j]) / bodyLength))
})

test('a hand turned through a right angle integrates 2s² over the full segment, including its tip', () => {
  const a = rest(),
    b = rest(),
    j = 20
  b[j].setFromAxisAngle(z, Math.PI / 2)
  close(distance2(a, b, weights, 'position'), (weights[0] * 2 * lengths[j] ** 3) / (3 * bodyLength))
  close(distance2(a, b, weights), (weights[0] * (Math.PI / 2) ** 2 * lengths[j]) / bodyLength)
  close(featureDistance2(a, b, 'orientation'), (weights[0] * 2 * lengths[j]) / bodyLength)
  close(featureDistance2(a, b, 'bend'), (weights[0] * 2) / (lengths[j] * bodyLength))
})

test('a uniform bend distributed over unequal lengths matches the unsplit bend integral', () => {
  const a = rest(),
    b = rest()
  const pieces = [3, 6, 9]
  const span = pieces.reduce((s, j) => s + lengths[j], 0)
  const angle = Math.PI / 2
  for (const j of pieces) b[j].setFromAxisAngle(z, (angle * lengths[j]) / span)
  const unsplit = span * (angle / span) ** 2
  close(distance2(a, b, undefined, 'bend'), unsplit / bodyLength)
})

test('bend comparisons stay small across the principal rotation vector cut', () => {
  const a = rest(),
    b = rest(),
    j = 16
  a[j].setFromAxisAngle(z, Math.PI - 0.01)
  b[j].setFromAxisAngle(z, -Math.PI + 0.01)
  close(distance2(a, b, undefined, 'bend'), 0.02 ** 2 / (bodyLength * lengths[j]))
})
