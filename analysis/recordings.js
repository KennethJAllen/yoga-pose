import { landmarks } from '../src/data.js'
import { embed } from '../src/mds.js'
import { recording, sample } from './cmu.js'
import { compareSequences } from '../src/sequence.js'
import { distance2, contributions, region, regions, names, interpolate } from '../src/rig.js'
import { Quaternion } from 'three'
import assert from 'node:assert/strict'

const unit = [1, 1, 1, 1]
const pairs = [
  [0, 1],
  [0, 2],
  [1, 2],
]
const ids = [30, 31, 32]
assert(
  process.argv[2],
  'Supply a directory containing the three CMU BVH files. See analysis/README.md.',
)
const clips = ids.map((id) => recording(process.argv[2], id))
const sum = (xs) => xs.reduce((s, x) => s + x, 0)
const mean = (xs) => sum(xs) / xs.length
const fmt = (n) => +n.toFixed(3)
const deg = (x) => (x * 180) / Math.PI
const d = (a, b) => Math.sqrt(distance2(a.q, b.q, unit))
const length = (frames) => sum(frames.slice(1).map((f, i) => d(f, frames[i])))
const reversedSides = [0, 2, 1, 3, 5, 4, 6, 8, 7, 9, 11, 10, 12, 14, 13, 15, 17, 16, 19, 18, 21, 20]
function reflect({ q }) {
  // Conjugation of the rotation matrix by a left/right reflection.
  return { q: reversedSides.map((k) => new Quaternion(q[k].x, -q[k].y, -q[k].z, q[k].w)) }
}
function score(a, b, flexible = true) {
  return fmt(compareSequences(a, b, unit, flexible).rms)
}
for (const clip of clips) {
  assert(d(clip[0], reflect(reflect(clip[0]))) < 1e-6)
  assert(Math.abs(d(clip[0], clip.at(-1)) - d(reflect(clip[0]), reflect(clip.at(-1)))) < 1e-6)
}
const table = []
const details = []
for (const n of [48, 90, 180, 360, 720]) {
  const traces = clips.map((c) => sample(c, n))
  for (const [i, j] of pairs) {
    const a = traces[i],
      b = traces[j]
    const { path, rms, peak } = compareSequences(a, b, unit)
    const event = path[peak]
    assert.equal(path[0].i + path[0].j, 0)
    assert.equal(path.at(-1).i + path.at(-1).j, 2 * n - 2)
    table.push({
      samples: n,
      pair: ids[i] + '–' + ids[j],
      equal: score(a, b, false),
      dtw: fmt(rms),
      peak: fmt(event.distance),
      timeA: fmt(a[event.i].time),
      timeB: fmt(b[event.j].time),
    })
    if (n === 180) {
      const cost = contributions(a[event.i].q, b[event.j].q, unit)
      const peakJoint = names[cost.indexOf(Math.max(...cost))]
      const trim = (x) => x.slice(0, -Math.round(n * 0.05))
      const noEnd = compareSequences(trim(a), trim(b), unit)
      details.push({
        pair: ids[i] + '–' + ids[j],
        normal: fmt(rms),
        reverse: score(a, b.toReversed()),
        mirrored: score(a, b.map(reflect)),
        trim: fmt(noEnd.rms),
        trimPeak: fmt(noEnd.path[noEnd.peak].distance),
        sumCostDropPct: fmt(
          100 * (1 - sum(path.map((p) => p.distance ** 2)) / sum(a.map((f, k) => d(f, b[k]) ** 2))),
        ),
        pairs: path.length,
        peakJoint,
        share: fmt(Math.max(...cost) / sum(cost)),
      })
    }
  }
}
console.table(table)
console.table(details)
console.table(
  clips.map((c, i) => ({
    take: ids[i],
    frames: c.length,
    duration: fmt(c.at(-1).time),
    ...Object.fromEntries(
      [48, 90, 180, 360, 720, c.length].map((n) => [
        n === c.length ? 'full' : n,
        fmt(length(sample(c, n))),
      ]),
    ),
  })),
)

function shares(frames) {
  const terms = Array(22).fill(0)
  frames.forEach((f, i) => {
    for (let j = 0; j < i; j++) {
      contributions(f.q, frames[j].q, unit).forEach((e, k) => (terms[k] += e))
    }
  })
  return Object.fromEntries(
    regions.map((name, r) => [
      name,
      fmt((100 * sum(terms.filter((_, j) => region[j] === r))) / sum(terms)),
    ]),
  )
}
console.table(clips.map((c, i) => ({ take: ids[i], ...shares(sample(c, 180)) })))

// Descriptive anchors only. A low pelvis height is not evidence of contact.
function descents(c, threshold = 0.4) {
  const baseline = mean(c.slice(0, 120).map((f) => f.height))
  const hits = c.filter(
    (f, i) => i && f.height < threshold * baseline && c[i - 1].height >= threshold * baseline,
  )
  assert.equal(hits.length, 2)
  return hits.map((f) => f.time)
}
const hipDelta = (c, f) => deg(f.q[1].angleTo(c[0].q[1]) - f.q[2].angleTo(c[0].q[2]))
const windowAt = (c, t, start, end) =>
  c.slice(Math.round(120 * (t + start)), Math.round(120 * (t + end)))
function maxDelta(c, t) {
  const deltas = windowAt(c, t, -3, 0).map((f) => hipDelta(c, f))
  return deltas.reduce((a, b) => (Math.abs(a) > Math.abs(b) ? a : b))
}
const events = clips.map((c) => descents(c))
console.table(
  clips.flatMap((c, i) =>
    events[i].map((t, k) => {
      const deltas = windowAt(c, t, -3, 0).map((f) => hipDelta(c, f))
      const peaks = [0.35, 0.4, 0.45].map((th) => maxDelta(c, descents(c, th)[k]))
      const a = windowAt(c, t, -3, 0)
      const spine = [3, 6, 9].map((j) => Math.max(...a.map((f) => deg(f.q[j].angleTo(c[0].q[j])))))
      return {
        take: ids[i],
        event: k + 1,
        time: fmt(t),
        peak: fmt(peaks[1]),
        mean: fmt(mean(deltas)),
        over60s: fmt(deltas.filter((x) => Math.abs(x) > 60).length / 120),
        minPeak: fmt(Math.min(...peaks)),
        maxPeak: fmt(Math.max(...peaks)),
        spine: spine.map((x) => x.toFixed(1)).join('/'),
      }
    }),
  ),
)
console.table(
  pairs.flatMap(([i, j]) =>
    [0, 1].map((k) => {
      const [a, b] = [i, j].map((l) => sample(windowAt(clips[l], events[l][k], -3, 1), 120))
      const hipOnly = (v) => v.map((f) => ({ q: f.q.slice(0, 3) }))
      return {
        pair: ids[i] + '–' + ids[j],
        event: k + 1,
        normal: score(a, b),
        mirrored: score(a, b.map(reflect)),
        hip: score(hipOnly(a), hipOnly(b)),
        hipMirror: score(hipOnly(a), hipOnly(b.map(reflect))),
      }
    }),
  ),
)
// Compare the observed route against the *whole* shortest arc. The nearest
// point can have any progress, so a pure change of speed cannot explain a gap.
console.table(
  clips.flatMap((c, i) =>
    events[i].map((t, k) => {
      const frames = sample(windowAt(c, t, -3, 1), 120)
      const a = frames[0],
        b = frames.at(-1)
      const arc = Array.from({ length: 201 }, (_, i) => ({ q: interpolate(a.q, b.q, i / 200) }))
      const misses = frames.map((f) => Math.min(...arc.map((p) => d(f, p))))
      const worst = Math.max(...misses)
      const mid = frames[misses.indexOf(worst)]
      const excess = d(a, mid) + d(mid, b) - d(a, b)
      assert(excess > 0)
      return {
        take: ids[i],
        event: k + 1,
        direct: fmt(d(a, b)),
        length: fmt(length(frames)),
        worst: fmt(worst),
        gridBound: fmt(d(a, b) / 400),
        excess: fmt(excess),
        time: fmt(mid.time),
      }
    }),
  ),
)
// Hold sample density approximately constant across local and full comparisons.
console.table(
  [180, 720, 1200].map((n) => {
    const a = sample(clips[1], n),
      b = sample(clips[2], n)
    const dec = (k) => {
      const [u, v] = [a, b].map((x, i) =>
        x.filter((f) => f.time >= events[i + 1][k] - 3 && f.time < events[i + 1][k] + 1),
      )
      return [score(u, v), score(u, v.map(reflect))]
    }
    return {
      n,
      full: [score(a, b), score(a, b.map(reflect))].join('/'),
      first: dec(0).join('/'),
      second: dec(1).join('/'),
    }
  }),
)

// Does the mirror effect depend on default region weights?
const weights = [
  unit,
  ...[0.5, 2].flatMap((scale) => regions.map((_, r) => unit.map((x, i) => (i === r ? scale : x)))),
]
const repeated = clips.slice(1).map((c) => sample(c, 180))
console.table(
  ['whole', 'first', 'second'].map((scope, k) => {
    const [a, b] =
      k === 0
        ? repeated
        : [1, 2].map((i) => sample(windowAt(clips[i], events[i][k - 1], -3, 1), 120))
    const mirror = b.map(reflect)
    const ratios = weights.map(
      (w) => compareSequences(a, mirror, w).rms / compareSequences(a, b, w).rms,
    )
    return {
      scope,
      minRatio: fmt(Math.min(...ratios)),
      maxRatio: fmt(Math.max(...ratios)),
      improved: ratios.filter((x) => x < 1).length,
    }
  }),
)

// Compare each observed peak with its reflection, and compare actual peaks
// from the two takes. All distances here use PCA's rotation matrix geometry.
const peaks = clips.map((c, i) =>
  events[i].map((t) =>
    windowAt(c, t, -3, 0).reduce((p, f) =>
      Math.abs(hipDelta(c, f)) > Math.abs(hipDelta(c, p)) ? f : p,
    ),
  ),
)
const traces = clips.map((c) => sample(c, 180))
const fits = {
  atlas: landmarks(traces.map((frames) => ({ frames }))),
  dense: traces.flatMap((c) => sample(c, 48)),
  local: clips.flatMap((c, i) => events[i].flatMap((t) => sample(windowAt(c, t, -3, 1), 8))),
}
// Fit only one occurrence and measure the other within the same recordings.
for (const k of [0, 1]) {
  fits['train' + (k + 1)] = clips.flatMap((c, i) => sample(windowAt(c, events[i][k], -3, 1), 16))
}
for (const [name, points] of Object.entries(fits)) {
  const model = embed(points, unit, null, true)
  console.log('PCA fit, anchors and components', name, points.length, model.points[0].length)
  function retained(p, q) {
    const a = model.project(p.q),
      b = model.project(q.q)
    const squared = a.map((x, j) => (x - b[j]) ** 2)
    const total = sum(p.q.slice(1).map((r, j) => 8 * (1 - r.dot(q.q[j + 1]) ** 2)))
    assert(sum(squared) < total + 1e-6)
    return {
      firstTwoPct: fmt((100 * sum(squared.slice(0, 2))) / total),
      firstThreePct: fmt((100 * sum(squared.slice(0, 3))) / total),
      allRetainedPct: fmt((100 * sum(squared)) / total),
    }
  }
  console.table(
    [0, 1].flatMap((k) => {
      const a = peaks[1][k],
        b = peaks[2][k]
      return [
        { comparison: '31 vs 32', event: k + 1, ...retained(a, b) },
        { comparison: '31 vs reflection', event: k + 1, ...retained(a, reflect(a)) },
        { comparison: '32 vs reflection', event: k + 1, ...retained(b, reflect(b)) },
      ]
    }),
  )
}
