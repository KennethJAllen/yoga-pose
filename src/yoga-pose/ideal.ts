import { MathUtils, Quaternion, Vector3 } from 'three'
import { buildPose, skeleton, type PoseRotations, type Vec3Tuple } from './rig'
import type { FlowFrame, Recording } from './recordings'

/**
 * An idealized Sun Salutation, choreographed from key poses rather than recorded.
 *
 * Each key states where the pelvis is, how the spine and head pitch, and where the feet and
 * hands rest. Those quantities, not joint angles, are interpolated; arms and legs are then
 * solved to reach their contacts, so planted hands and feet stay put on the mat throughout.
 *
 * Metres and degrees: y is up, z runs along the mat, pitch is positive leaning forward.
 */
interface Key {
  t: number
  name?: string
  /** Pelvis position [z, y]. */
  pelvis: readonly [number, number]
  /** Pitch of the pelvis, chest and head. */
  spine: readonly [number, number, number]
  /** Left and right foot: [toe position along the mat, foot pitch]. */
  feet: readonly [readonly [number, number], readonly [number, number]]
  /** Direction of free arms (0 down, 90 forward, 180 up), or planted hands. */
  arms: number | 'planted'
  /** Legs held straight, left and right; other knees bend as needed. */
  straight?: readonly [number, number]
}

const THIGH = 0.432
const SHIN = 0.422
const UPPER_ARM = 0.305
const FOREARM = 0.258
const LEG = (THIGH + SHIN) * 0.9985
const ARM = (UPPER_ARM + FOREARM) * 0.9985

const HANDS: Vec3Tuple = [0.2, 0.024, 0.3]
const FRONT = [0.168, 0] as const
const BACK = -0.95

const mountain = { pelvis: [0, 0.925], spine: [0, 0, 0], feet: [FRONT, FRONT], arms: 4 } as const
const reach = { pelvis: [0.015, 0.925], spine: [-2, -10, -20], feet: [FRONT, FRONT], arms: 183 } as const
const fold = { pelvis: [-0.07, 0.9], spine: [118, 166, 176], feet: [FRONT, FRONT], arms: 'planted' } as const
const lunge = { pelvis: [-0.17, 0.42], spine: [66, 74, 48], arms: 'planted' } as const
const back = (pitch: number) =>
  ({ feet: [[BACK, pitch], [BACK, pitch]], straight: [1, 1] }) as const

const KEYS: readonly Key[] = [
  { t: 0, ...mountain },
  { t: 0.5, ...mountain },
  { t: 2.4, name: 'Reach', ...reach },
  { t: 2.9, ...reach },
  { t: 5.0, name: 'Fold', ...fold },
  { t: 5.4, ...fold },
  { t: 6.7, ...lunge, feet: [FRONT, [BACK, 66]], straight: [0, 1] },
  { t: 7.9, pelvis: [-0.154, 0.44], spine: [73, 73, 62], ...back(67), arms: 'planted' },
  { t: 9.3, name: 'Low plank', pelvis: [-0.055, 0.235], spine: [87, 87, 68], ...back(86), arms: 'planted' },
  { t: 9.6, pelvis: [-0.055, 0.235], spine: [87, 87, 68], ...back(86), arms: 'planted' },
  { t: 11.3, name: 'Backbend', pelvis: [0.02, 0.22], spine: [60, 0, -22], ...back(108), arms: 'planted' },
  { t: 11.8, pelvis: [0.02, 0.22], spine: [60, 0, -22], ...back(108), arms: 'planted' },
  { t: 13.6, name: 'Down dog', pelvis: [-0.53, 0.74], spine: [124, 131, 142], ...back(14), arms: 'planted' },
  { t: 14.8, pelvis: [-0.53, 0.74], spine: [124, 131, 142], ...back(14), arms: 'planted' },
  { t: 16.2, ...lunge, feet: [FRONT, [BACK, 66]], straight: [0, 1] },
  { t: 17.6, ...fold },
  { t: 18.0, ...fold },
  { t: 20.1, ...reach },
  { t: 20.6, ...reach },
  { t: 22.5, ...mountain },
  { t: 23, ...mountain },
]

/** Monotone cubic (Fritsch–Carlson) through the keys: smooth, and never overshoots a pose. */
function curve(times: readonly number[], values: readonly number[]): (t: number) => number {
  const n = times.length
  const h = times.slice(1).map((t, i) => t - times[i])
  const d = h.map((dt, i) => (values[i + 1] - values[i]) / dt)
  const m = values.map((_, i) => {
    if (i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0) return 0
    const [a, b] = [2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]]
    return (a + b) / (a / d[i - 1] + b / d[i])
  })
  return (t) => {
    let i = 0
    while (i < n - 2 && t > times[i + 1]) i++
    const s = MathUtils.clamp((t - times[i]) / h[i], 0, 1)
    const [s2, s3] = [s * s, s * s * s]
    return (
      (2 * s3 - 3 * s2 + 1) * values[i] +
      (s3 - 2 * s2 + s) * h[i] * m[i] +
      (3 * s2 - 2 * s3) * values[i + 1] +
      (s3 - s2) * h[i] * m[i + 1]
    )
  }
}

/** Directions of a two-bone limb reaching from `from` to `to`, bending toward `pole`. */
function reachTo(from: Vector3, to: Vector3, a: number, b: number, pole: Vector3): [Vec3Tuple, Vec3Tuple] {
  const line = to.clone().sub(from)
  const dist = MathUtils.clamp(line.length(), Math.abs(a - b) + 0.01, (a + b) * 0.9995)
  line.normalize()
  const side = pole.clone().addScaledVector(line, -pole.dot(line)).normalize()
  const cos = (a * a + dist * dist - b * b) / (2 * a * dist)
  const joint = line
    .clone()
    .multiplyScalar(a * cos)
    .addScaledVector(side, a * Math.sqrt(Math.max(0, 1 - cos * cos)))
  const rest = line.multiplyScalar(dist).sub(joint)
  return [joint.toArray(), rest.toArray()]
}

/** Ankle position for a foot resting on its toes at `z`, pitched by `pitch`, raised by `lift`. */
function ankleAt(side: number, z: number, pitch: number, lift: number): Vector3 {
  const toe = new Vector3(0, -0.06, 0.168).applyAxisAngle(new Vector3(1, 0, 0), MathUtils.degToRad(pitch))
  return new Vector3(side * 0.1, 0.013 + lift - toe.y, z - toe.z)
}

function trunk(spine: readonly number[]) {
  const [base, torso] = spine
  const { p } = skeleton(buildPose({ base: [base], torso: [torso] }))
  return { hips: [p[1], p[2]], shoulders: [p[16], p[17]] }
}

const sides = [1, -1] as const
const hand = (s: number) => new Vector3(s * HANDS[0], HANDS[1], HANDS[2])

/** Nudge the pelvis so that every planted limb can reach its contact, and straight legs are straight. */
function settle(
  root: Vector3,
  spine: readonly number[],
  ankles: readonly Vector3[],
  planted: number,
  straight: readonly number[] = [0, 0],
) {
  const { hips, shoulders } = trunk(spine)
  const pull = (joint: Vector3, target: Vector3, max: number, min = 0) => {
    const gap = target.clone().sub(joint).sub(root)
    const length = gap.length()
    root.addScaledVector(gap.normalize(), length - MathUtils.clamp(length, min, max))
  }
  // Limits tighten gradually: hands tether the body as they land, legs straighten as feet arrive.
  const tether = ARM + 2.5 * (1 - planted)
  for (let i = 0; i < 40; i++) {
    sides.forEach((s, k) => {
      pull(hips[k], ankles[k], LEG, LEG - 1.2 * (1 - straight[k]))
      pull(shoulders[k], hand(s), tether)
    })
    root.x = 0
  }
  return shoulders.map((x) => x.clone().add(root))
}

const times = KEYS.map((k) => k.t)
const channel = (pick: (k: Key) => number) => curve(times, KEYS.map(pick))

const pelvisZ = channel((k) => k.pelvis[0])
const pelvisY = channel((k) => k.pelvis[1])
const spineAt = [0, 1, 2].map((i) => channel((k) => k.spine[i]))
const toeAt = [0, 1].map((i) => channel((k) => k.feet[i][0]))
const footAt = [0, 1].map((i) => channel((k) => k.feet[i][1]))
const straightAt = [0, 1].map((i) => channel((k) => k.straight?.[i] ?? 0))
const plantedAt = channel((k) => (k.arms === 'planted' ? 1 : 0))

// Arms swing in polar coordinates about the shoulder: angle, reach and sideways offset.
const swings = KEYS.map((k) => {
  if (k.arms !== 'planted') return [k.arms, ARM, 0.03 + 0.05 * Math.cos(MathUtils.degToRad(k.arms))]
  const root = new Vector3(0, k.pelvis[1], k.pelvis[0])
  const ankles = sides.map((s, i) => ankleAt(s, k.feet[i][0], k.feet[i][1], 0))
  const d = hand(1).sub(settle(root, k.spine, ankles, 1, k.straight)[0])
  return [MathUtils.radToDeg(Math.atan2(d.z, -d.y)), Math.hypot(d.y, d.z), d.x]
})
const swingAt = [0, 1, 2].map((i) => curve(times, swings.map((s) => s[i])))

function moment(t: number): { q: PoseRotations; root: Vector3 } {
  const spine = spineAt.map((f) => f(t))
  const planted = plantedAt(t)
  const ankles = sides.map((s, i) => {
    const z = toeAt[i](t)
    // A stepping foot clears the mat in a low arc.
    const travel = MathUtils.clamp((z - BACK) / (FRONT[0] - BACK), 0, 1)
    return ankleAt(s, z, footAt[i](t), 0.36 * travel * (1 - travel))
  })
  const root = new Vector3(0, pelvisY(t), pelvisZ(t))
  const shoulders = settle(root, spine, ankles, planted, straightAt.map((f) => f(t)))
  const { hips } = trunk(spine)

  const legs = sides.map((_, i) => {
    const hip = hips[i].clone().add(root)
    // The knee bends square to the leg: forward when standing, toward the mat in plank.
    const { y, z } = ankles[i].clone().sub(hip).normalize()
    return reachTo(hip, ankles[i], THIGH, SHIN, new Vector3(0, z, -y))
  })
  const [angle, length, out] = swingAt.map((f) => f(t))
  const rad = MathUtils.degToRad(angle)
  const arms = sides.map((s, i) => {
    const free = shoulders[i]
      .clone()
      .add(new Vector3(s * out, -length * Math.cos(rad), length * Math.sin(rad)))
    // The swing already ends at the mat; the last stretch only locks the hand in place.
    const target = free.lerp(hand(s), MathUtils.smoothstep(planted, 0.98, 1))
    // The elbow bends square to the arm: back when it hangs, down when it points forward.
    const { y, z } = target.clone().sub(shoulders[i]).normalize()
    return reachTo(shoulders[i], target, UPPER_ARM, FOREARM, new Vector3(s * 0.25, -z, y))
  })

  const q = buildPose({
    base: [spine[0]],
    torso: [spine[1]],
    head: [spine[2]],
    legs: [legs[0], legs[1]],
    arms: [arms[0], arms[1]],
    feet: [[footAt[0](t)], [footAt[1](t)]],
    hands: [[0, -90], [0, 90]],
  })
  // Hands follow the forearm in the air and lie flat when planted.
  for (const j of [20, 21]) q[j] = new Quaternion().slerp(q[j], planted)
  return { q, root }
}

const RATE = 30

function choreograph(): Recording {
  const duration = times[times.length - 1]
  const frames: FlowFrame[] = Array.from({ length: Math.round(duration * RATE) + 1 }, (_, i) => {
    const time = i / RATE
    return { ...moment(time), time, name: time.toFixed(2) + ' s' }
  })
  for (const { t, name } of KEYS) {
    if (!name) continue
    const frame = frames[Math.round(t * RATE)]
    frame.landmark = name
    frame.name = name + ' · ' + frame.name
  }
  return { name: 'Idealized flow', frames }
}

export const idealFlow: Recording = choreograph()
