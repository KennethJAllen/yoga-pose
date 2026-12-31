import { Quaternion, Vector3, Matrix4, Euler, MathUtils } from 'three'

// SMPL 22-joint body order. X is the model's left, Y is up, Z is forward.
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
] as const

export const parents: readonly number[] = [
  -1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19,
]

export const offsets: readonly Vector3[] = [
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
].map(([x, y, z]) => new Vector3(x, y, z))

export interface BodyEdge {
  from: number
  to: number
  length: number
  direction: Vector3
}

export interface BodyTree {
  vertices: readonly string[]
  edges: readonly BodyEdge[]
  length: number
}

// A branch carries its parent's frame. Tips complete the five terminal segments.
const tips = [
  [10, 'Left toes', new Vector3(0, 0, 0.054)],
  [11, 'Right toes', new Vector3(0, 0, 0.054)],
  [15, 'Crown', new Vector3(0, 0.179, 0)],
  [20, 'Left fingertips', new Vector3(0.155, 0, 0)],
  [21, 'Right fingertips', new Vector3(-0.155, 0, 0)],
] as const

function edge(from: number, to: number, offset: Vector3): BodyEdge {
  return { from, to, length: offset.length(), direction: offset.clone().normalize() }
}

const edges = [
  ...parents.slice(1).map((from, i) => edge(from, i + 1, offsets[i + 1])),
  ...tips.map(([from, , offset], i) => edge(from, names.length + i, offset)),
]
export const bodyTree: BodyTree = {
  vertices: [...names, ...tips.map(([, name]) => name)],
  edges,
  length: edges.reduce((s, e) => s + e.length, 0),
}

export type PoseRotations = readonly Quaternion[]

export interface SkeletonState {
  p: Vector3[]
  world: Quaternion[]
}

export function skeleton(q: PoseRotations): SkeletonState {
  const p = [new Vector3()]
  const world = [q[0].clone().normalize()]
  for (const e of bodyTree.edges) {
    if (e.to >= names.length) break
    world.push(world[e.from].clone().multiply(q[e.to]).normalize())
    p.push(endpoint(p, world, e))
  }
  return { p, world }
}

function endpoint(p: Vector3[], world: Quaternion[], e: BodyEdge) {
  return e.direction.clone().multiplyScalar(e.length).applyQuaternion(world[e.from]).add(p[e.from])
}

export interface FramedPose extends SkeletonState {
  segments: { edge: BodyEdge; start: Vector3; end: Vector3; frame: Quaternion }[]
}

export function framedPose(q: PoseRotations): FramedPose {
  const { p, world } = skeleton(q)
  const segments = bodyTree.edges.map((edge) => {
    p[edge.to] ??= endpoint(p, world, edge)
    return { edge, start: p[edge.from], end: p[edge.to], frame: world[edge.from] }
  })
  return { p, world, segments }
}

export type Vec3Tuple = readonly [number, number, number]
export type EulerTuple = readonly number[]

export interface Hand {
  /** Direction the palm faces. */
  palm: Vec3Tuple
  /** Direction the fingers point, if the wrist is bent; otherwise they follow the forearm. */
  fingers?: Vec3Tuple
}

/** Directions are in world coordinates, and pairs are left then right. */
export interface PoseSpec {
  /** Pitch, yaw and roll of the pelvis, and of the chest if it differs. */
  base?: EulerTuple
  torso?: EulerTuple
  /** Nod, then turn about the neck, then tilt with the trunk. */
  head?: EulerTuple
  legs?: readonly [readonly Vec3Tuple[], readonly Vec3Tuple[]]
  /** Upper arm, and forearm if the elbow is bent. */
  arms?: readonly [readonly Vec3Tuple[], readonly Vec3Tuple[]]
  /**
   * Direction the inner elbow faces when the arm is straight. By default the forearm is neither
   * pronated nor supinated, so it follows from the palm. A bent elbow always faces its bend.
   */
  elbows?: readonly [Vec3Tuple, Vec3Tuple]
  /** By default the palms face in, toward the body. */
  hands?: readonly [Hand, Hand]
  feet?: readonly [EulerTuple?, EulerTuple?]
  ankleFlex?: readonly [(number | null)?, (number | null)?]
}

function rotation([pitch = 0, yaw = 0, roll = 0]: EulerTuple = [], order: 'YXZ' | 'ZYX' = 'YXZ'): Quaternion {
  return new Quaternion().setFromEuler(
    new Euler(MathUtils.degToRad(pitch), MathUtils.degToRad(yaw), MathUtils.degToRad(roll), order),
  )
}

/** The rotation taking X to `x` and Z to `z`, once `z` is made square to `x`. */
function frameOf(x: Vector3, z: Vector3): Quaternion {
  const front = z.clone().addScaledVector(x, -z.dot(x))
  if (front.lengthSq() < 1e-4) throw new Error('A limb cannot face along its own length')
  front.normalize()
  const up = new Vector3().crossVectors(front, x)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, up, front))
}

// Specify limb directions in world coordinates; solve back into parent-relative quaternions.
export function buildPose({
  base,
  torso,
  head,
  legs,
  arms,
  elbows,
  hands,
  feet,
  ankleFlex,
}: PoseSpec): Quaternion[] {
  const q = names.map(() => new Quaternion())
  const root = (q[0] = rotation(base))
  const chest = torso ? rotation(torso) : root
  const bend = new Quaternion().slerp(root.clone().invert().multiply(chest), 1 / 3)
  for (const j of [3, 6, 9]) q[j].copy(bend)
  if (head) {
    const skull = rotation(head, 'ZYX')
    q[12].slerp(chest.clone().invert().multiply(skull), 0.65)
    q[15].copy(chest).multiply(q[12]).invert().multiply(skull)
  }

  function point(j: number, child: number, frame: Quaternion, dir: Vec3Tuple): Quaternion {
    const local = new Vector3(...dir).normalize().applyQuaternion(frame.clone().invert())
    q[j].setFromUnitVectors(offsets[child].clone().normalize(), local)
    return frame.clone().multiply(q[j])
  }

  for (let k = 0; k < 2; k++) {
    const s = k === 0 ? 1 : -1
    const legSpec = legs?.[k]
    const thigh: Vec3Tuple = legSpec?.[0] ?? [0, -1, 0]
    const shin: Vec3Tuple = legSpec?.[1] ?? thigh
    const upperLeg = new Vector3(...thigh).normalize()
    const lowerLeg = new Vector3(...shin).normalize()
    const foot = rotation(feet?.[k])
    const flex = ankleFlex?.[k]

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
    if (flex != null) {
      q[7 + k].copy(rotation([flex]))
    } else {
      const knee = root
        .clone()
        .multiply(q[1 + k])
        .multiply(q[4 + k])
      q[7 + k].copy(knee).invert().multiply(foot)
    }

    const armSpec = arms?.[k]
    const upper: Vec3Tuple = armSpec?.[0] ?? [s * 0.12, -1, 0]
    const lower: Vec3Tuple = armSpec?.[1] ?? upper
    const upperArm = new Vector3(...upper).normalize()
    const forearm = new Vector3(...lower).normalize()
    const palm = new Vector3(...(hands?.[k].palm ?? [-s, 0, 0]))
    // At rest the arm points out along X, palm down and inner elbow forward along Z.
    const outward = (bone: Vector3) => bone.clone().multiplyScalar(s)
    const bent = new Vector3().crossVectors(upperArm, forearm).lengthSq() > 1e-6
    const inner = bent
      ? forearm
      : elbows
        ? new Vector3(...elbows[k])
        : new Vector3().crossVectors(palm, outward(upperArm))
    const shoulder = frameOf(outward(upperArm), inner)
    q[16 + k].copy(chest).invert().multiply(shoulder)
    // The elbow is a hinge, so any turn of the forearm shows at the hand.
    q[18 + k].setFromAxisAngle(new Vector3(0, -s, 0), bent ? upperArm.angleTo(forearm) : 0)
    const fingers = outward(new Vector3(...(hands?.[k].fingers ?? lower)).normalize())
    const wrist = frameOf(fingers, new Vector3().crossVectors(palm, fingers))
    q[20 + k]
      .copy(shoulder)
      .multiply(q[18 + k])
      .invert()
      .multiply(wrist)
  }
  return q
}
