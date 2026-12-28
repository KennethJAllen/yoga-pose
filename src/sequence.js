import { distance2 } from './rig.js'
import { distance2 as bodyDistance2 } from './geometry.js'

// Each path visits both sequences in order. A repeated index holds one
// observation while the other sequence advances. Never synthesize a pose.
export function compareSequences(a, b, weights, flexible = true, metric) {
  const m = a.length,
    n = b.length
  if (m < 2 || n < 2) throw Error('Choose at least two poses per sequence.')
  const measure = metric ? bodyDistance2 : distance2
  const cost = (i, j) => measure(a[i].q, b[j].q, weights, metric)
  const path = []
  function add(i, j) {
    path.push({ i, j, distance: Math.sqrt(cost(i, j)) })
  }
  if (flexible) {
    // DTW with fixed endpoints. Prefer a diagonal step on ties.
    const sums = Array.from({ length: m + 1 }, () => new Float64Array(n + 1).fill(Infinity))
    sums[0][0] = 0
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        sums[i][j] =
          cost(i - 1, j - 1) + Math.min(sums[i - 1][j - 1], sums[i - 1][j], sums[i][j - 1])
      }
    }
    let i = m,
      j = n
    while (i && j) {
      add(i - 1, j - 1)
      const diag = sums[i - 1][j - 1],
        up = sums[i - 1][j],
        left = sums[i][j - 1]
      if (diag <= Math.min(up, left)) {
        i--
        j--
      } else if (up <= left) i--
      else j--
    }
    path.reverse()
  } else {
    const count = Math.max(m, n)
    for (let k = 0; k < count; k++) {
      add(Math.round((k * (m - 1)) / (count - 1)), Math.round((k * (n - 1)) / (count - 1)))
    }
  }
  const rms = Math.sqrt(path.reduce((sum, p) => sum + p.distance ** 2, 0) / path.length)
  const peak = path.reduce((best, p, k) => (p.distance > path[best].distance ? k : best), 0)
  return { path, rms, peak }
}
