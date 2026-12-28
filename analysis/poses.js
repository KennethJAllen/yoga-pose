// Run with node analysis/poses.js. No external data needed.
import { Vector3 } from 'three'
import { canonical as poses, synthetic } from '../src/data.js'
import { region, regions, names, contributions, distance2 } from '../src/rig.js'
import { embed } from '../src/mds.js'
import { cluster } from '../src/cluster.js'

const unit = [1, 1, 1, 1]
const pairs = poses.flatMap((a, i) => poses.slice(i + 1).map((b) => [a, b]))
const sum = (a) => a.reduce((s, x) => s + x, 0)
const rank = (a, b) => 1 + poses.filter((p) => p !== a && d(a, p) < d(a, b) - 1e-8).length
function median(values) {
  const sorted = values.toSorted((a, b) => a - b)
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
}
const mean = (a) => sum(a) / a.length
const pct = (x) => +(x * 100).toFixed(2)
const value = (x) => +x.toFixed(3)
const d = (a, b, w = unit) => Math.sqrt(distance2(a.q, b.q, w))
const nearest = (f) =>
  poses.map((a) => poses.filter((b) => b !== a).sort((b, c) => f(a, b) - f(a, c))[0])
const same = (a, b) => a.filter((p, i) => p === b[i]).length
const exact = nearest(d)
const g = (a) => new Vector3(0, 1, 0).applyQuaternion(a.q[0].clone().invert())
const tilt = (a, b) => g(a).angleTo(g(b))
const addTilt = (a, b) => Math.hypot(d(a, b), tilt(a, b))
const withGravity = nearest(addTilt)
const terms = pairs.map(([a, b]) => contributions(a.q, b.q, unit))
const pooled = names.map((_, i) => sum(terms.map((row) => row[i])))
console.log('Authored poses', poses.length, 'pairs', pairs.length)
console.table(
  Object.fromEntries(
    regions.map((name, i) => {
      const shares = terms.map((row) => sum(row.filter((_, j) => region[j] === i)) / sum(row))
      return [
        name,
        {
          pooledPercent: pct(sum(pooled.filter((_, j) => region[j] === i)) / sum(pooled)),
          meanPairPercent: pct(mean(shares)),
          zeroToOneDecimal: shares.filter((x) => x < 0.0005).length,
        },
      ]
    }),
  ),
)
console.log(
  'Largest shares',
  names
    .map((name, j) => [name, pct(pooled[j] / sum(pooled))])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6),
)
console.log(
  'Constant joints',
  names.filter((_, i) => i && pooled[i] < 1e-9),
)
const samples = synthetic()
const radii = samples.map((p) => d(p, poses[p.index]))
const separation = poses.map((a, i) => d(a, exact[i]))
console.log(
  'Max synthetic radius, min center distance',
  value(Math.max(...radii)),
  value(Math.min(...separation)),
)
const pca = embed(poses, unit, null, true).points
const mds = embed(poses, unit).points
const metric = (points) => (a, b) =>
  Math.hypot(...points[poses.indexOf(a)].map((x, i) => x - points[poses.indexOf(b)][i]))
const chord = (a, b) => Math.sqrt(sum(a.q.slice(1).map((q, i) => 8 * (1 - q.dot(b.q[i + 1]) ** 2))))
const scatter = (f) => sum(pairs.map(([a, b]) => f(a, b) ** 2))
console.log(
  'PCA retained dimensions, variance %, first two %',
  pca[0].length,
  pct(scatter(metric(pca)) / scatter(chord)),
  pct(scatter(metric(pca.map((row) => row.slice(0, 2)))) / scatter(chord)),
)
const maps = {
  angular: d,
  tiltIncluded: addTilt,
  armsHalf: (a, b) => d(a, b, [0.5, 1, 1, 1]),
  armsDouble: (a, b) => d(a, b, [2, 1, 1, 1]),
  spineTriple: (a, b) => d(a, b, [1, 1, 3, 1]),
  MDS: metric(mds),
  matrix: chord,
  PCA: metric(pca),
  PCA2D: metric(pca.map((row) => row.slice(0, 2))),
}
console.table(
  Object.fromEntries(
    Object.entries(maps).map(([name, f]) => {
      const nn = nearest(f)
      return [
        name,
        {
          sameNeighbor: same(nn, exact),
          sameFamily: nn.filter((p, i) => p.family === poses[i].family).length,
          medianTrueRank: median(nn.map((p, i) => rank(poses[i], p))),
        },
      ]
    }),
  ),
)
const nn = nearest(maps.MDS)
console.table(
  poses.map((a, i) => ({
    pose: a.name,
    nearest: exact[i].name,
    gap: value(d(a, exact[i])),
    tiltDegrees: Math.round((tilt(a, exact[i]) * 180) / Math.PI),
    withGravity: withGravity[i].name,
    MDS: nn[i].name,
    rank: rank(a, nn[i]),
  })),
)
// Stability under removing a single named example. Compare pair membership,
// so arbitrary cluster numbers or PCA signs cannot affect the result.
const labels = (points) => points.map(cluster(points, 4))
const full = labels(pca)
const records = pairs.map(([a, b]) => ({
  a,
  b,
  together: full[poses.indexOf(a)] === full[poses.indexOf(b)],
  count: 0,
}))
for (const drop of poses) {
  const rest = poses.filter((p) => p !== drop)
  const refit = labels(embed(rest, unit, null, true).points)
  for (const r of records) {
    if (r.a === drop || r.b === drop) continue
    if (refit[rest.indexOf(r.a)] === refit[rest.indexOf(r.b)]) r.count++
  }
}
const runs = poses.length - 2
const within = records.filter((r) => r.together)
console.log(
  'Co-clustered, always together, split at least once, split in >=half',
  within.length,
  within.filter((r) => r.count === runs).length,
  within.filter((r) => r.count < runs).length,
  within.filter((r) => r.count <= runs / 2).length,
)
console.log(
  'Unstable',
  within
    .toSorted((a, b) => a.count - b.count)
    .slice(0, 6)
    .map((r) => [r.a.name, r.b.name, r.count]),
)
console.log(
  'Stable mutual nearest',
  within
    .filter(
      (r) =>
        r.count === runs && exact[poses.indexOf(r.a)] === r.b && exact[poses.indexOf(r.b)] === r.a,
    )
    .map((r) => [r.a.name, r.b.name]),
)
