/**
 * Deterministic agglomerative Ward clustering directly on an N x N pairwise
 * distance matrix. Works on non-Euclidean quotient spaces like P / SO(3).
 */
export function clusterDistances(dist: readonly (readonly number[])[], k = 4): number[] {
  const n = dist.length
  const groups: number[][] = Array.from({ length: n }, (_, i) => [i])
  const sse = (group: readonly number[]): number => {
    let s = 0
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const d = dist[group[i]][group[j]]
        s += d * d
      }
    }
    return s / group.length
  }

  while (groups.length > k) {
    let bestI = 0,
      bestJ = 1,
      bestDelta = Infinity
    for (let i = 0; i < groups.length; i++) {
      const si = sse(groups[i])
      for (let j = i + 1; j < groups.length; j++) {
        const delta = sse(groups[i].concat(groups[j])) - si - sse(groups[j])
        if (delta < bestDelta) {
          bestDelta = delta
          bestI = i
          bestJ = j
        }
      }
    }
    groups[bestI] = groups[bestI].concat(groups[bestJ])
    groups.splice(bestJ, 1)
  }

  groups.sort((a, b) => b.length - a.length || Math.min(...a) - Math.min(...b))
  const labels = new Array<number>(n)
  groups.forEach((members, c) => {
    for (const i of members) labels[i] = c
  })
  return labels
}
