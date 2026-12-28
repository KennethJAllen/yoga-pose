// Deterministic k-means in the retained PCA coordinates. No pose labels
// or synthetic samples participate in choosing the centers.
function squared(a, b) {
  return a.reduce((sum, x, i) => sum + (x - b[i]) ** 2, 0)
}

function centroid(points) {
  return points[0].map((_, i) => points.reduce((s, p) => s + p[i], 0) / points.length)
}

export function cluster(points, k) {
  const centers = []
  function nearest(p) {
    return centers.reduce((best, c, i) => (squared(p, c) < squared(p, centers[best]) ? i : best), 0)
  }
  const mean = centroid(points)
  // Start far from the mean, then pick the point farthest from any seed.
  while (centers.length < k) {
    const distances = points.map((p) => squared(p, centers.length ? centers[nearest(p)] : mean))
    const max = Math.max(...distances)
    if (max < 1e-12 && centers.length) break
    centers.push(points[distances.indexOf(max)])
  }
  let labels = []
  for (let step = 0; step < 50; step++) {
    const next = points.map(nearest)
    if (next.every((v, i) => v === labels[i])) break
    labels = next
    centers.forEach((_, i) => {
      const members = points.filter((_, j) => labels[j] === i)
      if (members.length) centers[i] = centroid(members)
    })
  }
  return nearest
}
