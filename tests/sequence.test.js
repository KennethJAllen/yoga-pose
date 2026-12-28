import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { canonical, importedSequences, landmarks } from '../src/data.js'
import { compareSequences } from '../src/sequence.js'
import { cluster } from '../src/cluster.js'
import { embed } from '../src/mds.js'
import { pose } from '../src/rig.js'

const unit = [1, 1, 1, 1]
const [start, salute, chair] = canonical

test('flexible alignment accounts for a hold but preserves order and endpoints', () => {
  const a = [start, salute, chair, start]
  const b = [start, salute, salute, chair, start]
  const aligned = compareSequences(a, b, unit)
  assert.deepEqual(
    aligned.path.map(({ i, j }) => [i, j]),
    [
      [0, 0],
      [1, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  )
  assert.ok(aligned.rms < 1e-6)
  assert.ok(compareSequences(a, b, unit, false).rms > 0.1)
  assert.ok(compareSequences(a, a.toReversed(), unit).rms > 0.1)
  assert.throws(() => compareSequences([], b, unit))
})

test('both alignments report weighted RMS and largest gap on actual observations', () => {
  const x = { q: pose({}) },
    y = { q: pose({}) }
  y.q[4].setFromAxisAngle(new Vector3(1, 0, 0), 1)
  for (const flexible of [true, false]) {
    const { path, peak, rms } = compareSequences([x, x, x], [x, y, x], [1, 3, 1, 1], flexible)
    assert.equal(path.length, 3)
    assert.equal(peak, 1)
    assert.ok(Math.abs(rms - 1) < 1e-7)
  }
})

test('sampled imports preserve source indices and rotations, rejecting malformed clips', () => {
  const frame = () => Array.from({ length: 22 }, () => [0, 0, 0])
  const clip = { name: 'clip', indices: [0, 7], rotations: [frame(), frame()] }
  clip.rotations[1][3][0] = 0.5
  const data = { format: 'yoga-sequence-v1', up: 'z', sequences: [clip] }
  const [{ frames }] = importedSequences(data)
  assert.equal(frames[1].name, 'Frame 7')
  assert.ok(Math.abs(frames[0].q[3].angleTo(frames[1].q[3]) - 0.5) < 1e-7)
  assert.ok(new Vector3(0, 0, 1).applyQuaternion(frames[0].q[0]).y > 0.999)
  for (const indices of [[1], [0, 0], [2, 1], [1, 2.5], [-1, 2]]) {
    assert.throws(() => importedSequences({ ...data, sequences: [{ ...clip, indices }] }))
  }
  clip.rotations[0][3][2] = Infinity
  assert.throws(() => importedSequences(data))
})

test('recording landmarks are bounded and span each clip', () => {
  const frames = Array.from({ length: 180 }, (_, i) => ({ name: 'Frame ' + i }))
  const points = landmarks([{ frames }, { frames }])
  assert.equal(points.length, 48)
  assert.equal(points[0].name, 'Clip 1 · Frame 0')
  assert.equal(points[23].name, 'Clip 1 · Frame 179')
  assert.equal(points.at(-1).name, 'Clip 2 · Frame 179')
})

test('PCA ignores family labels, quaternion signs and global orientation', () => {
  const { points, project } = embed(canonical, unit, null, true)
  assert.ok(points[0].length > 2)
  const assign = cluster(points, 4)
  const labels = points.map(assign)
  assert.equal(new Set(labels).size, 4)
  const changed = canonical.map(({ q }) => ({
    family: 'uncharted',
    q: q.map((r, i) => (i ? r.clone().set(-r.x, -r.y, -r.z, -r.w) : r.clone().identity())),
  }))
  assert.deepEqual(embed(changed, unit, null, true).points, points)
  changed.forEach(({ q }, i) =>
    project(q).forEach((v, j) => assert.ok(Math.abs(v - points[i][j]) < 1e-7)),
  )
})

test('matrix PCA reproduces weighted chordal distances on a single hinge', () => {
  const anchors = [0, 0.1, 1.6, 1.7].map((angle) => {
    const q = pose({})
    q[4].setFromAxisAngle(new Vector3(1, 0, 0), angle)
    return { q }
  })
  const { points } = embed(anchors, [1, 2, 1, 1], null, true)
  const d2 = points[0].reduce((s, v, j) => s + (v - points[2][j]) ** 2, 0)
  assert.ok(Math.abs(d2 - 16 * Math.sin(0.8) ** 2) < 1e-7)
  const group = cluster(points, 2)
  assert.equal(group(points[0]), group(points[1]))
  assert.notEqual(group(points[0]), group(points[2]))
  assert.equal(group(points[2]), group(points[3]))
  assert.equal(
    cluster(
      [
        [0, 0],
        [0, 0],
      ],
      4,
    )([0, 0]),
    0,
  )
})
