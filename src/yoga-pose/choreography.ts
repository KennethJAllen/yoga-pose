import { MathUtils, Vector3 } from 'three'
import { buildPose, skeleton, type Hand, type PoseRotations, type Vec3Tuple } from './rig'
import type { FlowFrame } from './flows'

/**
 * Turns a short list of key poses into a smooth flow.
 *
 * Each key states where the pelvis is, how the spine and head pitch, and where the feet and
 * hands rest. Those quantities, not joint angles, are interpolated; arms and legs are then
 * solved to reach their contacts, so planted hands and feet stay put on the mat throughout.
 *
 * Metres and degrees: y is up, z runs along the mat, pitch is positive leaning forward.
 */
/** Toe position along the mat, foot pitch, and how far the toes turn out. */
export type Foot = readonly [z: number, pitch: number, out?: number]

export interface Key {
  t: number
  /** Labels this moment on the path. */
  name?: string
  /** Pelvis position [z, y]. */
  pelvis: readonly [number, number]
  /** Pitch of the pelvis, chest and head. */
  spine: readonly [number, number, number]
  /** How far the pelvis turns to the left; the chest always faces forward. */
  turn?: number
  /** Left and right foot. */
  feet: readonly [Foot, Foot]
  /** Direction of free arms (0 down, 90 forward, 180 up), or hands planted on the mat. */
  arms: number | 'planted'
  /** Free palms face in unless they are turned to the front. */
  palms?: 'forward'
  /** Legs held straight, left and right; other knees bend as needed. */
  straight?: readonly [number, number]
}

const THIGH = 0.432
const SHIN = 0.422
const UPPER_ARM = 0.305
const FOREARM = 0.258
const LEG = (THIGH + SHIN) * 0.9985
const ARM = (UPPER_ARM + FOREARM) * 0.9985
const UP = new Vector3(0, 1, 0)

/** Where the hands rest when planted; the right hand mirrors the left. */
export const HANDS: Vec3Tuple = [0.2, 0.024, 0.3]
/** A foot flat at the front of the mat, and how far back feet step. */
export const FRONT = [0.168, 0] as const
export const BACK = -0.95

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

/** Ankle position for a foot resting on its toes at `z`, raised by `lift`. It pitches and turns about the toes. */
function ankleAt(side: number, [z, pitch, out = 0]: Foot, lift = 0): Vector3 {
  const toe = new Vector3(0, -0.06, 0.168)
    .applyAxisAngle(new Vector3(1, 0, 0), MathUtils.degToRad(pitch))
    .applyAxisAngle(UP, MathUtils.degToRad(side * out))
  return new Vector3(side * 0.1 - toe.x, 0.013 + lift - toe.y, z - toe.z)
}

function trunk([base, torso]: readonly number[], turn: number) {
  const { p } = skeleton(buildPose({ base: [base, turn], torso: [torso] }))
  return { hips: [p[1], p[2]], shoulders: [p[16], p[17]] }
}

const sides = [1, -1] as const
const hand = (s: number) => new Vector3(s * HANDS[0], HANDS[1], HANDS[2])

/** Nudge the pelvis so that every planted limb can reach its contact, and straight legs are straight. */
function settle(
  root: Vector3,
  { hips, shoulders }: ReturnType<typeof trunk>,
  ankles: readonly Vector3[],
  planted: number,
  straight: readonly number[] = [0, 0],
) {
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

const RATE = 30

/** Sample the flow through `keys` at 30 frames per second. */
export function choreograph(keys: readonly Key[]): FlowFrame[] {
  const times = keys.map((k) => k.t)
  const channel = (pick: (k: Key) => number) => curve(times, keys.map(pick))

  const pelvisZ = channel((k) => k.pelvis[0])
  const pelvisY = channel((k) => k.pelvis[1])
  const spineAt = [0, 1, 2].map((i) => channel((k) => k.spine[i]))
  const toeAt = [0, 1].map((i) => channel((k) => k.feet[i][0]))
  const footAt = [0, 1].map((i) => channel((k) => k.feet[i][1]))
  const outAt = [0, 1].map((i) => channel((k) => k.feet[i][2] ?? 0))
  const turnAt = channel((k) => k.turn ?? 0)
  const straightAt = [0, 1].map((i) => channel((k) => k.straight?.[i] ?? 0))
  const openAt = channel((k) => (k.palms === 'forward' ? 1 : 0))
  const plantedAt = channel((k) => (k.arms === 'planted' ? 1 : 0))

  // Arms swing in polar coordinates about the shoulder: angle, reach and sideways offset.
  const swings = keys.map((k) => {
    if (k.arms !== 'planted') return [k.arms, ARM, 0.03 + 0.05 * Math.cos(MathUtils.degToRad(k.arms))]
    const root = new Vector3(0, k.pelvis[1], k.pelvis[0])
    const ankles = sides.map((s, i) => ankleAt(s, k.feet[i]))
    const d = hand(1).sub(settle(root, trunk(k.spine, k.turn ?? 0), ankles, 1, k.straight)[0])
    return [MathUtils.radToDeg(Math.atan2(d.z, -d.y)), Math.hypot(d.y, d.z), d.x]
  })
  const swingAt = [0, 1, 2].map((i) => curve(times, swings.map((s) => s[i])))

  function moment(t: number): { q: PoseRotations; root: Vector3 } {
    const spine = spineAt.map((f) => f(t))
    const planted = plantedAt(t)
    const open = openAt(t)
    const ankles = sides.map((s, i) => {
      const z = toeAt[i](t)
      // A stepping foot clears the mat in a low arc.
      const travel = MathUtils.clamp((z - BACK) / (FRONT[0] - BACK), 0, 1)
      return ankleAt(s, [z, footAt[i](t), outAt[i](t)], 0.36 * travel * (1 - travel))
    })
    const root = new Vector3(0, pelvisY(t), pelvisZ(t))
    const body = trunk(spine, turnAt(t))
    const shoulders = settle(root, body, ankles, planted, straightAt.map((f) => f(t)))

    const legs = sides.map((s, i) => {
      const hip = body.hips[i].clone().add(root)
      // The knee bends square to the leg, forward when standing and toward the mat in plank,
      // and follows the toes as they turn out.
      const { y, z } = ankles[i].clone().sub(hip).normalize()
      const pole = new Vector3(0, z, -y).applyAxisAngle(UP, MathUtils.degToRad(s * outAt[i](t)))
      return reachTo(hip, ankles[i], THIGH, SHIN, pole)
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
      // It draws in as the palms open, so the shoulder shares the turn with the forearm.
      const { y, z } = target.clone().sub(shoulders[i]).normalize()
      return reachTo(shoulders[i], target, UPPER_ARM, FOREARM, new Vector3(s * MathUtils.lerp(0.25, -0.58, open), -z, y))
    })

    // Free palms face in, or forward when open, and the hand follows the forearm; planted, they press down, fingers forward.
    const hands = sides.map((s, i): Hand => ({
      palm: new Vector3(-s, 0, 0).lerp(new Vector3(0, 0, 1), open).lerp(new Vector3(0, -1, 0), planted).toArray(),
      fingers: new Vector3(...arms[i][1]).normalize().lerp(new Vector3(0, 0, 1), planted).toArray(),
    }))

    const q = buildPose({
      base: [spine[0], turnAt(t)],
      torso: [spine[1]],
      head: [spine[2]],
      legs: [legs[0], legs[1]],
      arms: [arms[0], arms[1]],
      feet: [
        [footAt[0](t), outAt[0](t)],
        [footAt[1](t), -outAt[1](t)],
      ],
      hands: [hands[0], hands[1]],
    })
    return { q, root }
  }

  const frames: FlowFrame[] = Array.from(
    { length: Math.round(times[times.length - 1] * RATE) + 1 },
    (_, i) => ({ ...moment(i / RATE), time: i / RATE }),
  )
  for (const { t, name } of keys) if (name) frames[Math.round(t * RATE)].landmark = name
  return frames
}
