import { Quaternion, Vector3 } from 'three'
import { pose } from '../../src/rig.js'

const X = new Vector3(1, 0, 0)
const identity = new Quaternion()
const sideways = new Quaternion(0, 1, 0, 0)

function blend(a, b, s) {
  const q = new Quaternion(
    a.x * (1 - s) + b.x * s,
    a.y * (1 - s) + b.y * s,
    a.z * (1 - s) + b.z * s,
    a.w * (1 - s) + b.w * s,
  )
  if (q.lengthSq() < 1e-10) throw Error('The chosen contraction crosses the origin.')
  return q.normalize()
}

// Track the continuous lift. Append the starting orientation, picking its
// sign by continuity, to close small residual gaps in captured motion.
export function lift(samples) {
  const frames = []
  for (const frame of [...samples, samples[0]]) {
    frames.push(
      frame.map((r, j) => {
        const dot = frames.length ? frames.at(-1)[j].dot(r) : 1
        if (Math.abs(dot) < 1e-7) throw Error('Ambiguous half-turn between samples')
        return dot < 0 ? new Quaternion(-r.x, -r.y, -r.z, -r.w) : r.clone()
      }),
    )
  }
  const odd = frames[0].flatMap((q, j) => (j && q.dot(frames.at(-1)[j]) < 0 ? [j] : []))
  return { frames, odd }
}

export function circles(left, right, flow) {
  const rest = flow?.frames[0] ?? pose({})
  const count = flow ? 120 : 240
  const turnsAtStart = Array.from({ length: count }, (_, k) =>
    rest.map((r, j) => {
      const turns = j === 16 ? left : j === 17 ? right : 0
      return new Quaternion().setFromAxisAngle(X, (-2 * Math.PI * turns * k) / count).multiply(r)
    }),
  )
  // lift appends the closure itself, so skip the existing duplicate endpoint.
  return lift(turnsAtStart.concat(flow ? flow.frames.slice(0, -1) : []))
}

// Q(t) in coordinates relative to the initial pose. For two circles Q
// reaches -1, so direct interpolation to +1 would fail. Contract toward
// a perpendicular quaternion and undo the motion of the base point.
export function shrink(q, start, s, detour) {
  if (s === 0) return q.clone()
  if (!detour) return blend(q, start, s)
  const relative = q.clone().multiply(start.clone().invert())
  return blend(identity, sideways, s)
    .invert()
    .multiply(blend(relative, sideways, s))
    .multiply(start)
}
