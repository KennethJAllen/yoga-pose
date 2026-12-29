import { describe, expect, it } from 'vitest'
import { type Quaternion, Vector3 } from 'three'
import { catalog, poseByName } from '../data'
import { flows } from '../flows'
import { skeleton, type PoseRotations } from '../rig'

// What teachers treat as essential to each pose, checked on the authored models.

const L = 0
const R = 1
const flat = (v: Vector3) => new Vector3(v.x, 0, v.z).normalize()
const degrees = (a: Vector3, b: Vector3) => (a.angleTo(b) * 180) / Math.PI

function body(name: string) {
  const { p, world } = skeleton(poseByName(name).q)
  const at = (j: number, x: number, y: number, z: number) =>
    new Vector3(x, y, z).applyQuaternion(world[j]).add(p[j])
  const facing = (j: number) => new Vector3(0, 0, 1).applyQuaternion(world[j])
  const heel = [L, R].map((k) => at(7 + k, 0, -0.061, -0.05))
  const toe = [L, R].map((k) => at(10 + k, 0, -0.018, 0.054))
  const palm = [L, R].map((k) => at(20 + k, k ? -0.07 : 0.07, 0, 0))
  const crown = new Vector3(0, 1, 0).applyQuaternion(world[15])
  const palmFaces = [L, R].map((k) => new Vector3(0, -1, 0).applyQuaternion(world[20 + k]))
  const fingers = [L, R].map((k) => new Vector3(k ? -1 : 1, 0, 0).applyQuaternion(world[20 + k]))
  return { p, at, facing, heel, toe, palm, crown, palmFaces, fingers }
}

/** Distance from a point to the segment between two joints. */
function toBone(point: Vector3, a: Vector3, b: Vector3) {
  const d = b.clone().sub(a)
  const t = Math.min(1, Math.max(0, point.clone().sub(a).dot(d) / d.lengthSq()))
  return point.distanceTo(a.clone().addScaledVector(d, t))
}

describe('pose alignment', () => {
  it('keeps both feet flat in two-footed standing poses', () => {
    const standing = ['Mountain', 'Chair', 'Warrior I', 'Warrior II', 'Reverse Warrior', 'Triangle', 'Star']
    for (const name of standing) {
      const { heel, toe } = body(name)
      const heights = [...heel, ...toe].map((v) => v.y)
      expect(Math.max(...heights) - Math.min(...heights), name).toBeLessThan(0.015)
    }
  })

  it('squares the pelvis to the front foot in Warrior I and opens it in Warrior II', () => {
    const turn = (name: string, joint: number) => {
      const { facing } = body(name)
      return degrees(flat(facing(joint)), flat(facing(7)))
    }
    expect(turn('Warrior I', 0)).toBeLessThan(25)
    expect(turn('Warrior I', 9)).toBeLessThan(5)
    // Open, but yielding to the front thigh rather than flat to the side.
    expect(turn('Warrior II', 0)).toBeGreaterThan(60)
    expect(turn('Warrior II', 0)).toBeLessThan(85)
    expect(turn('Warrior II', 9)).toBeCloseTo(90, 0)
  })

  it('turns the back foot out 45° in Warrior I, and slightly in from square in Warrior II', () => {
    const angle = (name: string) => {
      const { facing } = body(name)
      return degrees(flat(facing(7)), flat(facing(8)))
    }
    expect(angle('Warrior I')).toBeCloseTo(45, 0)
    expect(angle('Warrior II')).toBeCloseTo(80, 0)
  })

  it('stacks the front knee over the ankle in the Warriors', () => {
    for (const name of ['Warrior I', 'Warrior II', 'Reverse Warrior']) {
      const { p } = body(name)
      expect(Math.hypot(p[4].x - p[7].x, p[4].z - p[7].z), name).toBeLessThan(0.02)
    }
  })

  it('puts hands and feet where the pose holds them', () => {
    const tree = body('Tree')
    expect(toBone(tree.at(7, 0, -0.05, 0.05), tree.p[2], tree.p[5])).toBeLessThan(0.09)

    const dancer = body('Dancer')
    expect(toBone(dancer.palm[L], dancer.p[7], dancer.p[10])).toBeLessThan(0.05)

    const reverse = body('Reverse Warrior')
    expect(toBone(reverse.palm[R], reverse.p[2], reverse.p[8])).toBeLessThan(0.09)

    const triangle = body('Triangle')
    expect(toBone(triangle.palm[L], triangle.p[4], triangle.p[7])).toBeLessThan(0.09)

    const fold = body('Seated Fold')
    for (const k of [L, R]) expect(toBone(fold.palm[k], fold.p[7 + k], fold.p[10 + k])).toBeLessThan(0.05)
  })

  it('rests Cobra on the pelvis and legs, and Staff on the seat and palms', () => {
    const cobra = body('Cobra')
    // Height of each surface: joint centre less the body radius there.
    const down = [cobra.p[0].y - 0.092, cobra.p[4].y - 0.045, cobra.p[7].y - 0.026, cobra.palm[L].y - 0.02]
    expect(Math.max(...down) - Math.min(...down)).toBeLessThan(0.03)

    const staff = body('Staff')
    expect(Math.abs(staff.palm[L].y - 0.02 - (staff.p[0].y - 0.092))).toBeLessThan(0.03)
  })
})

/** Degrees the forearm is turned from neutral: positive toward palm down, negative toward palm up. */
function forearmTurn(q: PoseRotations, k: number) {
  const { x, w }: Quaternion = q[20 + k]
  const turn = (2 * Math.atan2(x, w) * 180) / Math.PI
  return turn > 180 ? turn - 360 : turn < -180 ? turn + 360 : turn
}

describe('rotation along the limbs', () => {
  it('turns each forearm no further than a forearm can turn', () => {
    for (const { name, q } of catalog) {
      for (const k of [L, R]) expect(Math.abs(forearmTurn(q, k)), name).toBeLessThan(90)
    }
    for (const { name, frames } of flows) {
      for (const { q, time } of frames) {
        for (const k of [L, R]) expect(Math.abs(forearmTurn(q, k)), `${name} at ${time}`).toBeLessThan(95)
      }
    }
  })

  it('bends each elbow as a hinge, toward the inner elbow', () => {
    for (const { name, q } of catalog) {
      for (const k of [L, R]) {
        const elbow = q[18 + k]
        expect(Math.hypot(elbow.x, elbow.z), name).toBeCloseTo(0, 6)
        expect(elbow.y * elbow.w * (k ? 1 : -1), name).toBeGreaterThan(-1e-6)
      }
    }
  })

  it('faces the palms toward each other when the arms reach up', () => {
    for (const name of ['Upward Salute', 'Chair', 'Warrior I', 'Staff, Arms Up', 'Seated Salute', 'Warrior III']) {
      const { palmFaces } = body(name)
      expect(palmFaces[L].x, name).toBeLessThan(-0.95)
      expect(palmFaces[R].x, name).toBeGreaterThan(0.95)
    }
  })

  it('presses the palms down with the fingers forward when the hands bear weight', () => {
    for (const name of ['Downward Dog', 'Handstand', 'Tabletop', 'Plank', 'Cobra', 'Staff']) {
      const { palmFaces, fingers } = body(name)
      for (const k of [L, R]) {
        expect(palmFaces[k].y, name).toBeCloseTo(-1, 3)
        expect(fingers[k].z, name).toBeCloseTo(1, 3)
      }
    }
  })

  it('presses the palms together in Tree, and rests them on the legs when seated', () => {
    const tree = body('Tree')
    expect(tree.palm[L].distanceTo(tree.palm[R])).toBeLessThan(0.06)
    expect(tree.palmFaces[L].x).toBeLessThan(-0.95)
    for (const name of ['Easy Seat', 'Thunderbolt']) {
      const { p, palm } = body(name)
      expect(toBone(palm[L], p[1], p[4]), name).toBeLessThan(0.09)
    }
  })

  it('opens the palms forward in Mountain, in the catalog and in the flows', () => {
    const poses = [poseByName('Mountain').q, ...flows.flatMap(({ frames }) => [frames[0].q, frames.at(-1)!.q])]
    for (const q of poses) {
      const { world } = skeleton(q)
      for (const k of [L, R]) expect(new Vector3(0, -1, 0).applyQuaternion(world[20 + k]).z).toBeGreaterThan(0.95)
    }
  })

  it('turns the palms to the floor in Locust', () => {
    for (const palm of body('Locust').palmFaces) expect(palm.y).toBeLessThan(-0.95)
  })

  it('turns the inner elbows up and the palms down when the arms stretch wide', () => {
    for (const name of ['Warrior II', 'Star', 'Knee Lift']) {
      const { palmFaces, facing } = body(name)
      for (const k of [L, R]) {
        expect(palmFaces[k].y, name).toBeLessThan(-0.9)
        expect(facing(16 + k).y, name).toBeGreaterThan(0.75)
      }
    }
  })

  it('holds the ankle in Triangle with the palm against it', () => {
    const { p, palm, palmFaces } = body('Triangle')
    expect(toBone(palm[L], p[4], p[7])).toBeLessThan(0.07)
    expect(degrees(palmFaces[L], p[7].clone().sub(palm[L]))).toBeLessThan(25)
  })

  it('gazes at the top hand in Half Moon', () => {
    expect(body('Half Moon').facing(15).y).toBeGreaterThan(0.95)
  })

  it('looks up in Triangle and Half Moon with the head in line with the spine', () => {
    for (const name of ['Triangle', 'Half Moon']) {
      const { p, crown, facing } = body(name)
      expect(facing(15).y, name).toBeGreaterThan(0.6)
      expect(degrees(crown, p[12].clone().sub(p[9])), name).toBeLessThan(25)
    }
  })
})
