// Run after downloading the original BVH files as described in analysis/README.md.
import { Quaternion, Vector3 } from 'three'
import { writeFileSync } from 'node:fs'
import { parents } from '../src/rig.js'
import { recording } from './cmu.js'

// CMU's relaxed rest legs point outward by 20 degrees. Change local frames
// to match the straight leg bones in the display rig.
const z = new Vector3(0, 0, 1)
const basis = parents.map((_, j) =>
  new Quaternion().setFromAxisAngle(
    z,
    [1, 4, 7, 10].includes(j) ? Math.PI / 9 : [2, 5, 8, 11].includes(j) ? -Math.PI / 9 : 0,
  ),
)
function pack(frame) {
  return frame.q.flatMap((r, j) => {
    const local = j ? basis[parents[j]].clone().invert().multiply(r).multiply(basis[j]) : r
    return local.toArray().map((x) => Math.round(x * 32767))
  })
}

// Approximate returns to standing, using native sample indices from the
// original six-excerpt analysis. Keep both endpoints without closing the gap.
for (const [id, mid, end] of [
  [30, 2887, 4706],
  [31, 2749, 4772],
  [32, 2865, 4933],
]) {
  const clips = []
  const frames = recording('local-data/cmu', id)
  for (const [start, stop] of [
    [0, mid],
    [mid, end],
  ]) {
    const count = Math.round((stop - start) / 5)
    const samples = Array.from({ length: count + 1 }, (_, k) =>
      pack(frames[start + Math.round((k * (stop - start)) / count)]),
    )
    // Store a full first frame and small integer increments thereafter.
    // Quantize before differencing so decoding never accumulates drift.
    const deltas = samples.map((row, k) => (k ? row.map((x, j) => x - samples[k - 1][j]) : row))
    clips.push({ id, start, stop, deltas })
  }
  writeFileSync('src/cmu-' + id + '.json', JSON.stringify(clips) + '\n')
}
