import { Matrix3, Matrix4, Vector3 } from 'three'
import { offsets, parents, region as jointRegion, skeleton } from './rig.js'

export const metrics = {
  position: {
    label: 'Position',
    unit: 'm',
    description: 'How far apart are points when the pelvis centers coincide?',
  },
  orientation: {
    label: 'Orientation',
    unit: 'rad',
    description: 'How differently does each body segment point and twist in space?',
  },
  bend: {
    label: 'Bend & twist',
    unit: 'rad/m',
    description: 'How much does each local bend or twist differ per metre?',
  },
}

const unit = [1, 1, 1, 1]
// A frame describes the segments leaving its joint. The pelvis supports
// the two hip connectors and the first spine segment, grouped with Spine.
export const region = jointRegion.map((r, j) => (j === 0 ? 2 : r))
const branches = parents.map(() => [])
parents.forEach((parent, j) => {
  if (parent >= 0) branches[parent].push(offsets[j])
})
// Extend the five leaf frames to the tips shown by the display rig, in metres.
branches[10].push(new Vector3(0, 0, 0.054))
branches[11].push(new Vector3(0, 0, 0.054))
branches[15].push(new Vector3(0, 0.179, 0))
branches[20].push(new Vector3(0.155, 0, 0))
branches[21].push(new Vector3(-0.155, 0, 0))

export const lengths = branches.map((edges) => edges.reduce((s, v) => s + v.length(), 0))
export const bodyLength = lengths.reduce((s, l) => s + l, 0)
const angularScale = {
  orientation: lengths.map((l) => l / bodyLength),
  // Approximate a local change in bend/twist by the shortest relative
  // rotation vector spread uniformly over its outgoing length l. Integrating
  // |log(A^-1 B)/l|² over l gives angle² / l. This avoids subtracting two
  // separate rotation logs, which would jump near the half-turn cut.
  bend: lengths.map((l, j) => (j === 0 ? 0 : 1 / (l * bodyLength))),
}

// Along a straight segment, displacement is linear in the arc parameter.
// Two-point Gauss quadrature integrates its squared norm exactly. Folding
// the square root of the quadrature weights into the coordinates also gives
// a Euclidean feature vector for PCA with exactly the same position metric.
const gauss = [0.5 - Math.sqrt(3) / 6, 0.5 + Math.sqrt(3) / 6]
function positionFeatures({ p, world }) {
  return branches.map((edges, j) => {
    const coords = []
    for (const edge of edges) {
      const delta = edge.clone().applyQuaternion(world[j])
      const scale = Math.sqrt(edge.length() / (2 * bodyLength))
      for (const t of gauss) {
        coords.push(
          (p[j].x + t * delta.x) * scale,
          (p[j].y + t * delta.y) * scale,
          (p[j].z + t * delta.z) * scale,
        )
      }
    }
    return coords
  })
}

// Inputs are immutable pose samples. DTW, map projection and weight changes
// reuse these unweighted transforms. Weak keys let discarded clips be freed.
const cache = new WeakMap()
function field(q, metric) {
  if (metric === 'bend') return q
  let sample = cache.get(q)
  if (!sample) {
    sample = skeleton(q)
    for (const r of sample.world) r.normalize()
    cache.set(q, sample)
  }
  if (metric === 'position') return (sample.position ??= positionFeatures(sample))
  if (metric === 'orientation') return sample.world
  throw Error('Unknown metric ' + metric)
}

function squared(a, b, weights, metric, out) {
  const x = field(a, metric)
  const y = field(b, metric)
  const scale = angularScale[metric]
  let sum = 0
  for (let j = 0; j < x.length; j++) {
    let value = 0
    if (metric === 'position') {
      for (let k = 0; k < x[j].length; k++) value += (x[j][k] - y[j][k]) ** 2
    } else {
      const dot = Math.abs(x[j].dot(y[j]))
      if (dot < 1 - 1e-15) value = scale[j] * (2 * Math.acos(dot)) ** 2
    }
    value *= weights[region[j]]
    if (out) out[j] = value
    sum += value
  }
  return sum
}

export function contributions(a, b, weights = unit, metric = 'orientation') {
  const out = new Array(parents.length)
  squared(a, b, weights, metric, out)
  return out
}

export function distance2(a, b, weights = unit, metric = 'orientation') {
  return squared(a, b, weights, metric)
}

export function features(q, weights = unit, metric = 'orientation') {
  const rows = field(q, metric)
  const result = []
  const matrix = new Matrix4()
  const rotation = new Matrix3()
  for (let j = 0; j < rows.length; j++) {
    const weight = weights[region[j]]
    if (metric === 'position') {
      const scale = Math.sqrt(weight)
      for (const x of rows[j]) result.push(scale * x)
    } else {
      // Rotation matrices scaled by 1/√2 give chord length 2 sin(angle/2)
      // in feature space. Close rotations have almost equal chord and arc.
      const scale = Math.sqrt((weight * angularScale[metric][j]) / 2)
      rotation.setFromMatrix4(matrix.makeRotationFromQuaternion(rows[j]))
      for (const x of rotation.elements) result.push(scale * x)
    }
  }
  return result
}
