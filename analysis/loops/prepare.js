// Run from the repo root after downloading the three CMU files in analysis/README.md.
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { recording } from '../cmu.js'
import { lift } from './math.js'
import { parents, distance2 } from '../../src/rig.js'
import { Quaternion, Vector3 } from 'three'

const Z = new Vector3(0, 0, 1)
// The source's rest legs angle outward. A constant change of local frames
// makes them line up with the straight legs of the display skeleton.
const basis = parents.map((_, j) =>
  new Quaternion().setFromAxisAngle(
    Z,
    [1, 4, 7, 10].includes(j) ? Math.PI / 9 : [2, 5, 8, 11].includes(j) ? -Math.PI / 9 : 0,
  ),
)
function display(q) {
  return q.map((r, j) =>
    j ? basis[parents[j]].clone().invert().multiply(r).multiply(basis[j]) : r,
  )
}
const output = []
for (const id of [30, 31, 32]) {
  const frames = recording('local-data/cmu', id)
  // Same return windows as the 720-sample homology experiment.
  const indices = Array.from({ length: 720 }, (_, i) => Math.round((i * (frames.length - 1)) / 719))
  const d = (i) => distance2(frames[0].q, frames[i].q, [1, 1, 1, 1])
  const near = (start, end) => indices.slice(start, end).reduce((a, b) => (d(a) < d(b) ? a : b))
  const mid = near(288, 432),
    end = near(612, 720)
  for (const [a, b] of [
    [0, mid],
    [mid, end],
  ]) {
    const source = frames.slice(a, b + 1).map((f) => f.q)
    const full = lift(source)
    assert.deepEqual(full.odd, [])
    const samples = source.filter((_, k) => k % 4 === 0 || k === b - a).map(display)
    const packed = samples.map((frame) =>
      frame.flatMap((q) => q.toArray().map((x) => +x.toFixed(6))),
    )
    const decoded = packed.map((row) =>
      parents.map((_, j) => new Quaternion().fromArray(row, j * 4).normalize()),
    )
    const reduced = lift(decoded)
    assert.deepEqual(reduced.odd, full.odd)
    // All lifts stay away from their antipodal starting point, including
    // the pelvis, whose orientation is used only to display the motion.
    for (const motion of [full, reduced]) {
      assert(
        motion.frames.every((frame) => frame.every((r, j) => r.dot(motion.frames[0][j]) > -0.1)),
      )
    }
    const peak = Math.min(...full.frames.map((row) => row[16].dot(full.frames[0][16])))
    console.log(
      id,
      a,
      b,
      'peak left shoulder lift angle',
      (2 * Math.acos(peak) * 180) / Math.PI,
      'odd',
      full.odd,
    )
    output.push({ name: 'Take ' + id + ' · ' + (a ? 'Second' : 'First') + ' flow', packed })
  }
}
mkdirSync('local-data', { recursive: true })
writeFileSync('local-data/loops.json', JSON.stringify(output))
