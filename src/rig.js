import { Quaternion, Vector3, Matrix4, Euler, MathUtils } from 'three'

// SMPL body order. X is the model's left, Y is up, Z is forward.
export const names = [
  'Pelvis',
  'Left hip',
  'Right hip',
  'Lower spine',
  'Left knee',
  'Right knee',
  'Mid spine',
  'Left ankle',
  'Right ankle',
  'Upper spine',
  'Left foot',
  'Right foot',
  'Neck',
  'Left collar',
  'Right collar',
  'Head',
  'Left shoulder',
  'Right shoulder',
  'Left elbow',
  'Right elbow',
  'Left wrist',
  'Right wrist',
]
export const parents = [-1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19]
export const offsets = [
  [0, 0, 0],
  [0.095, 0, 0],
  [-0.095, 0, 0],
  [0, 0.14, 0],
  [0, -0.432, 0],
  [0, -0.432, 0],
  [0, 0.15, 0],
  [0, -0.422, 0],
  [0, -0.422, 0],
  [0, 0.155, 0],
  [0, -0.043, 0.135],
  [0, -0.043, 0.135],
  [0, 0.115, 0],
  [0.07, 0.032, 0],
  [-0.07, 0.032, 0],
  [0, 0.092, 0],
  [0.137, 0, 0],
  [-0.137, 0, 0],
  [0.305, 0, 0],
  [-0.305, 0, 0],
  [0.258, 0, 0],
  [-0.258, 0, 0],
].map((v) => new Vector3(...v))
export const regions = ['Arms', 'Legs', 'Spine', 'Head']
export const region = [-1, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1, 3, 0, 0, 3, 0, 0, 0, 0, 0, 0]

export function skeleton(q) {
  const p = [],
    world = []
  parents.forEach((parent, i) => {
    world.push(i ? world[parent].clone().multiply(q[i]) : q[0].clone())
    const offset = offsets[i].clone()
    p.push(i ? offset.applyQuaternion(world[parent]).add(p[parent]) : offset)
  })
  return { p, world }
}

function rotation([pitch = 0, yaw = 0, roll = 0] = []) {
  return new Quaternion().setFromEuler(new Euler(...[pitch, yaw, roll].map(MathUtils.degToRad), 'YXZ'))
}

// Specify limb directions in world coordinates. A missing lower direction
// continues the upper segment. Solve back into parent-relative rotations.
export function pose({ base, torso, head, legs, arms, feet, ankleFlex, hands }) {
  const q = names.map(() => new Quaternion())
  const root = (q[0] = rotation(base))
  const chest = torso ? rotation(torso) : root
  const bend = new Quaternion().slerp(root.clone().invert().multiply(chest), 1 / 3)
  for (const j of [3, 6, 9]) q[j].copy(bend)
  if (head) {
    q[12].slerp(chest.clone().invert().multiply(rotation(head)), 0.65)
    q[15].copy(chest).multiply(q[12]).invert().multiply(rotation(head))
  }
  function point(j, child, frame, dir) {
    const local = new Vector3(...dir).normalize().applyQuaternion(frame.clone().invert())
    q[j].setFromUnitVectors(offsets[child].clone().normalize(), local)
    return frame.clone().multiply(q[j])
  }
  for (let k = 0; k < 2; k++) {
    const s = k === 0 ? 1 : -1
    const [thigh, shin = thigh] = legs?.[k] ?? [[0, -1, 0]]
    const upperLeg = new Vector3(...thigh).normalize()
    const lowerLeg = new Vector3(...shin).normalize()
    const foot = rotation(feet?.[k])
    const flex = ankleFlex?.[k]
    // Orient the hip so the knee bends about its local X axis. A straight
    // leg has no bend plane, so use the planted toes to resolve its twist.
    const hinge = new Vector3().crossVectors(upperLeg, lowerLeg)
    const up = upperLeg.clone().negate()
    if (hinge.lengthSq() < 1e-10 && flex == null) {
      hinge.crossVectors(up, new Vector3(0, 0, 1).applyQuaternion(foot))
    }
    if (hinge.lengthSq() > 1e-10) {
      hinge.normalize()
      const basis = new Matrix4().makeBasis(hinge, up, new Vector3().crossVectors(hinge, up))
      q[1 + k].setFromRotationMatrix(basis).premultiply(root.clone().invert())
    } else {
      point(1 + k, 4 + k, root, thigh)
    }
    q[4 + k].setFromAxisAngle(new Vector3(1, 0, 0), upperLeg.angleTo(lowerLeg))
    // Free feet follow the shin. Planted feet have a world-space target.
    if (flex != null) q[7 + k].copy(rotation([flex]))
    else {
      const knee = root
        .clone()
        .multiply(q[1 + k])
        .multiply(q[4 + k])
      q[7 + k].copy(knee).invert().multiply(foot)
    }
    const [upper, lower = upper] = arms?.[k] ?? [[s * 0.12, -1, 0]]
    const shoulder = point(16 + k, 18 + k, chest, upper)
    const elbow = point(18 + k, 20 + k, shoulder, lower)
    if (hands?.[k]) q[20 + k].copy(elbow).invert().multiply(rotation(hands[k]))
  }
  return q
}

export function contributions(a, b, weights) {
  return a.map((r, i) => (i ? weights[region[i]] * r.angleTo(b[i]) ** 2 : 0))
}

export function distance2(a, b, weights) {
  let sum = 0
  for (let i = 1; i < a.length; i++) sum += weights[region[i]] * a[i].angleTo(b[i]) ** 2
  return sum
}

export function interpolate(a, b, t) {
  // Follow the shortest SO(3) arc even for small angles, where Three.js
  // switches to normalized linear interpolation.
  return a.map((r, i) => {
    const delta = r.clone().invert().multiply(b[i]).normalize()
    const sign = delta.w < 0 ? -1 : 1
    const axis = new Vector3(delta.x, delta.y, delta.z).multiplyScalar(sign)
    const angle = 2 * Math.atan2(axis.length(), Math.abs(delta.w))
    return r
      .clone()
      .multiply(delta.setFromAxisAngle(axis.normalize(), t * angle))
      .normalize()
  })
}

// Samples for the atlas, not a model of natural motion. Move free limbs
// only. Preserve support chains and reject new ground or segment collisions.
const chains = [
  [1, 4, 7],
  [2, 5, 8],
  [16, 18, 20],
  [17, 19, 21],
]
const segments = chains
  .flatMap(([a, b, c]) => [
    [a, b],
    [b, c],
  ])
  .concat([
    [0, 6],
    [6, 12],
  ])
function clearances(p) {
  const samples = segments.map(([a, b]) =>
    [0, 0.25, 0.5, 0.75, 1].map((t) => p[a].clone().lerp(p[b], t)),
  )
  const gaps = []
  for (let i = 0; i < 8; i++) {
    for (let j = i + 1; j < 10; j++) {
      if (i >> 1 === j >> 1 || (i < 4 && j === 8)) continue
      let d = Infinity
      for (const a of samples[i]) for (const b of samples[j]) d = Math.min(d, a.distanceToSquared(b))
      gaps.push(Math.min(d, j >= 8 ? 0.024 : 0.011))
    }
  }
  return gaps
}

export function variations(q, count, seed) {
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  const { p } = skeleton(q)
  const floor = Math.min(...p.map((v) => v.y))
  const gaps = clearances(p)
  const free = chains.filter(
    ([a, b, c]) => Math.min(p[b].y, p[c].y, c < 10 ? p[c + 3].y : Infinity) > floor + 0.16,
  )
  const samples = []
  for (let attempt = 0; attempt < 80 * count && samples.length < count; attempt++) {
    const sample = q.map((r) => r.clone())
    function perturb(i, limit) {
      const axis = new Vector3().setFromSphericalCoords(
        1,
        Math.acos(random() * 2 - 1),
        random() * Math.PI * 2,
      )
      sample[i].multiply(new Quaternion().setFromAxisAngle(axis, limit * random()))
    }
    for (const [a, b, c] of free) {
      perturb(a, a < 4 ? 0.12 : 0.23)
      perturb(c, 0.09)
    }
    if (p[15].y > floor + 0.18) perturb(12, 0.13)
    const next = skeleton(sample).p
    if (next.some((v) => v.y < floor - 1e-6)) continue
    if (clearances(next).some((gap, i) => gap < gaps[i] - 1e-8)) continue
    if (distance2(q, sample, [1, 1, 1, 1]) > 1e-8) samples.push(sample)
  }
  return samples
}
