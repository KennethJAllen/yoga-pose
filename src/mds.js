import { distance2 } from './rig.js'

// Symmetric Jacobi sweeps. Columns of V accumulate the plane rotations.
// We need the two largest positive eigenvalues, not largest absolute values.
function eigenpairs(a) {
  const n = a.length
  const v = a.map((row, i) => row.map((_, j) => Number(i === j)))
  for (let sweep = 0; sweep < 40; sweep++) {
    let done = true
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const b = a[i][j]
        if (Math.abs(b) < 1e-10) continue
        done = false
        const angle = 0.5 * Math.atan2(2 * b, a[j][j] - a[i][i])
        const c = Math.cos(angle),
          s = Math.sin(angle)
        const x = a[i][i],
          y = a[j][j]
        a[i][i] = c * c * x + s * s * y - 2 * c * s * b
        a[j][j] = s * s * x + c * c * y + 2 * c * s * b
        a[i][j] = a[j][i] = 0
        for (let k = 0; k < n; k++) {
          if (k !== i && k !== j) {
            const u = a[k][i],
              w = a[k][j]
            a[k][i] = a[i][k] = c * u - s * w
            a[k][j] = a[j][k] = s * u + c * w
          }
          const u = v[k][i],
            w = v[k][j]
          v[k][i] = c * u - s * w
          v[k][j] = s * u + c * w
        }
      }
    if (done) break
  }
  return a
    .map((row, i) => ({ value: row[i], vector: v.map((r) => r[i]) }))
    .sort((a, b) => b.value - a.value)
}

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length
export function embed(anchors, weights, previous) {
  const distances = (q) => anchors.map((a) => distance2(q, a.q, weights))
  const d = anchors.map((a) => distances(a.q))
  const means = d.map(mean),
    grand = mean(means)
  const center = (row, m) => row.map((x, i) => (means[i] + m - grand - x) / 2)
  const gram = d.map((row, i) => center(row, means[i]))
  const axes = eigenpairs(gram).slice(0, 2)
  for (const [axis, { vector }] of axes.entries()) {
    const alignment = previous ? vector.reduce((s, v, i) => s + v * previous[i][axis], 0) : vector[0]
    if (alignment < 0) for (let i = 0; i < vector.length; i++) vector[i] *= -1
  }
  const points = anchors.map((_, i) =>
    axes.map(({ value, vector }) => Math.sqrt(Math.max(value, 0)) * vector[i]),
  )
  // Project additional poses into the fixed landmark coordinate system.
  function project(q) {
    const row = distances(q)
    const dots = center(row, mean(row))
    return axes.map(({ value, vector }) =>
      value < 1e-9 ? 0 : vector.reduce((s, v, i) => s + v * dots[i], 0) / Math.sqrt(value),
    )
  }
  return { points, project }
}
