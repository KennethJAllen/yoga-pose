import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canonical } from '../src/data.js'
import { distance2, features, metrics } from '../src/geometry.js'
import { embed } from '../src/mds.js'
import { compareSequences } from '../src/sequence.js'
import { pose } from '../src/rig.js'

const weights = [0.5, 2, 1.5, 1]
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b)
const euclidean2 = (a, b) => a.reduce((s, x, k) => s + (x - b[k]) ** 2, 0)

for (const metric of Object.keys(metrics)) {
  test(metric + ' produces weighted MDS distances and PCA feature distances', () => {
    const pair = canonical.slice(0, 2)
    const [a, b] = pair.map((p) => p.q)
    for (const pca of [false, true]) {
      const { points, project } = embed(pair, weights, null, pca, metric)
      const desired = pca
        ? euclidean2(features(a, weights, metric), features(b, weights, metric))
        : distance2(a, b, weights, metric)
      close(euclidean2(...points), desired)
      close(euclidean2(points[0], project(b)), desired)
    }
  })
  test(metric + ' drives both sequence comparisons including repeated steps', () => {
    const [start, salute, chair] = canonical
    const a = [start, salute, chair, start]
    const b = [start, salute, salute, chair, start]
    for (const flexible of [false, true]) {
      const { path, rms } = compareSequences(a, b, weights, flexible, metric)
      for (const { i, j, distance } of path)
        close(distance ** 2, distance2(a[i].q, b[j].q, weights, metric))
      if (flexible) close(rms, 0)
      else assert.ok(rms > 0)
    }
  })
}

test('absolute orientation and position change when bend remains unchanged', () => {
  const a = { q: pose({}) },
    b = { q: a.q.map((r) => r.clone()) }
  b.q[0].set(0, 1, 0, 0)
  const gap = (metric) => compareSequences([a, a], [b, b], weights, true, metric).rms
  close(gap('bend'), 0)
  assert.ok(gap('orientation') > 1)
  assert.ok(gap('position') > 0)
})
