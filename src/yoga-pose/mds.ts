export type Point2D = [number, number]

interface Eigenpair {
  value: number
  vector: number[]
}

function eigenpairs(matrix: number[][]): Eigenpair[] {
  const n = matrix.length
  const a = matrix.map((r) => [...r])
  const v = a.map((row, i) => row.map((_, j) => Number(i === j)))
  for (let sweep = 0; sweep < 40; sweep++) {
    let done = true
    for (let i = 0; i < n; i++) {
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
    }
    if (done) break
  }
  return a
    .map((row, i) => ({ value: row[i], vector: v.map((r) => r[i]) }))
    .sort((x, y) => y.value - x.value)
}

const mean = (values: readonly number[]): number =>
  values.reduce((s, x) => s + x, 0) / values.length

// Orthogonal 2D Procrustes alignment onto a previous layout so toggling modes
// morphs smoothly without arbitrary rotations or reflections.
function align2D(points: Point2D[], previous: readonly Point2D[] | null): Point2D[] {
  if (!previous || previous.length !== points.length) return points
  let best = points
  let bestErr = Infinity
  for (const flip of [1, -1]) {
    let a = 0,
      b = 0
    for (let i = 0; i < points.length; i++) {
      const x = points[i][0]
      const y = points[i][1] * flip
      const [u, v] = previous[i]
      a += x * u + y * v
      b += x * v - y * u
    }
    const theta = Math.atan2(b, a)
    const c = Math.cos(theta),
      s = Math.sin(theta)
    let err = 0
    const candidate: Point2D[] = points.map(([px, py], i) => {
      const x = px,
        y = py * flip
      const rx = c * x - s * y
      const ry = s * x + c * y
      err += (rx - previous[i][0]) ** 2 + (ry - previous[i][1]) ** 2
      return [rx, ry]
    })
    if (err < bestErr) {
      bestErr = err
      best = candidate
    }
  }
  return best
}

export interface MdsEmbedding {
  points: Point2D[]
  project: (d2ToAnchors: readonly number[]) => Point2D
}

/** Classical MDS from any symmetric N x N squared-distance matrix. */
export function embedDistances(
  d2: readonly (readonly number[])[],
  previous: readonly Point2D[] | null = null,
): MdsEmbedding {
  const means = d2.map(mean)
  const grand = mean(means)
  const center = (row: readonly number[], rowMean: number): number[] =>
    row.map((x, i) => (means[i] + rowMean - grand - x) / 2)
  const gram = d2.map((row, i) => center(row, means[i]))
  const axes = eigenpairs(gram).slice(0, 2)
  for (const { vector } of axes) {
    if (vector[0] < 0) for (let i = 0; i < vector.length; i++) vector[i] *= -1
  }
  const raw: Point2D[] = d2.map((_, i) => [
    Math.sqrt(Math.max(axes[0].value, 0)) * axes[0].vector[i],
    Math.sqrt(Math.max(axes[1].value, 0)) * axes[1].vector[i],
  ])
  const points = align2D(raw, previous)

  function project(row: readonly number[]): Point2D {
    const dots = center(row, mean(row))
    const p0 =
      axes[0].value < 1e-9
        ? 0
        : axes[0].vector.reduce((s, v, i) => s + v * dots[i], 0) / Math.sqrt(axes[0].value)
    const p1 =
      axes[1].value < 1e-9
        ? 0
        : axes[1].vector.reduce((s, v, i) => s + v * dots[i], 0) / Math.sqrt(axes[1].value)
    return [p0, p1]
  }

  return { points, project }
}
